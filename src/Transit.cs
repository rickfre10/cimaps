using System.Collections.Generic;
using UnityEngine;

namespace ModernCSL
{
    /// <summary>Quem está esperando em cada parada: [total, turistas, criança, adolescente, jovem, adulto, idoso].</summary>
    public static class Waiting
    {
        public const int Total = 0, Tourists = 1, AgeBase = 2;

        public static Dictionary<ushort, int[]> Count()
        {
            Dictionary<ushort, int[]> map = new Dictionary<ushort, int[]>();
            CitizenManager cm = CitizenManager.instance;
            PathManager pm = PathManager.instance;
            NetManager nm = NetManager.instance;
            CitizenInstance.Flags need = CitizenInstance.Flags.Created | CitizenInstance.Flags.WaitingTransport;

            for (int i = 1; i < cm.m_instances.m_size; i++)
            {
                CitizenInstance inst = cm.m_instances.m_buffer[i];
                if ((inst.m_flags & need) != need || inst.m_path == 0) continue;

                ushort stop = StopOf(pm, nm, inst.m_path, inst.m_pathPositionIndex >> 1);
                if (stop == 0) continue;

                int[] c;
                if (!map.TryGetValue(stop, out c)) { c = new int[7]; map[stop] = c; }
                c[Total]++;
                if (inst.m_citizen != 0)
                {
                    Citizen z = cm.m_citizens.m_buffer[inst.m_citizen];
                    if ((z.m_flags & Citizen.Flags.Tourist) != 0) c[Tourists]++;
                    int g = (int)Citizen.GetAgeGroup(z.Age);
                    if (g >= 0 && g < 5) c[AgeBase + g]++;
                }
            }
            return map;
        }

        // Quem espera já está, no caminho, sobre o segmento da linha que sai da parada: o nó inicial é a parada.
        // (Olhar o próximo trecho primeiro atribuía a pessoa à parada seguinte.)
        private static ushort StopOf(PathManager pm, NetManager nm, uint unit, int index)
        {
            PathUnit pu = pm.m_pathUnits.m_buffer[unit];
            PathUnit.Position pos;
            if (pu.GetPosition(index, out pos))
            {
                ushort s = LineStop(nm, pos.m_segment);
                if (s != 0) return s;
            }
            if (pu.GetNextPosition(index, out pos))
            {
                ushort s = LineStop(nm, pos.m_segment);
                if (s != 0) return s;
            }
            else if (pu.m_nextPathUnit != 0 && pm.m_pathUnits.m_buffer[pu.m_nextPathUnit].GetPosition(0, out pos))
            {
                ushort s = LineStop(nm, pos.m_segment);
                if (s != 0) return s;
            }
            return 0;
        }

        private static ushort LineStop(NetManager nm, ushort seg)
        {
            if (seg == 0) return 0;
            ushort start = nm.m_segments.m_buffer[seg].m_startNode;
            return nm.m_nodes.m_buffer[start].m_transportLine != 0 ? start : (ushort)0;
        }
    }

    /// <summary>
    /// Amostrador que roda enquanto o jogo está despausado: a cada poucos segundos mede a fila de cada parada
    /// e a lotação de cada veículo, atribuída ao trecho que termina na parada para onde ele vai.
    /// </summary>
    public static class Sampler
    {
        public class Acc
        {
            public long samples, waiting, tourists;          // fila na parada
            public long loadSamples, passengers, capacity;   // lotação no trecho que CHEGA nesta parada
        }

        public static readonly Dictionary<ushort, Acc> Stops = new Dictionary<ushort, Acc>();
        public static int SampleCount;
        public static string FirstGameTime, LastGameTime;
        // intervalo entre amostras (Opções → Cimaps); em cidades grandes, intervalos maiores pesam menos
        public static readonly int[] Opcoes = { 5, 10, 15, 30, 60 };
        private static float intervalo = -1f;
        public static float IntervalSeconds
        {
            get { if (intervalo < 0f) intervalo = Mathf.Max(1f, PlayerPrefs.GetFloat("ModernCSL.intervalo", 5f)); return intervalo; }
            set { intervalo = value; PlayerPrefs.SetFloat("ModernCSL.intervalo", value); PlayerPrefs.Save(); }
        }
        private static float timer;

        public static void Reset()
        {
            Stops.Clear();
            SampleCount = 0;
            FirstGameTime = LastGameTime = null;
            timer = 0f;
            Traffic.Reset();
            Trips.Reset();
        }

        public static Acc Get(ushort stop)
        {
            Acc a;
            if (!Stops.TryGetValue(stop, out a)) { a = new Acc(); Stops[stop] = a; }
            return a;
        }

        public static void Tick(float realTimeDelta)
        {
            if (SimulationManager.instance.SimulationPaused) return;
            timer += realTimeDelta;
            if (timer < IntervalSeconds) return;
            timer = 0f;
            try { Sample(); } catch (System.Exception e) { Debug.LogException(e); }
        }

        private static void Sample()
        {
            TransportManager tm = TransportManager.instance;
            VehicleManager vm = VehicleManager.instance;

            Dictionary<ushort, int[]> w = Waiting.Count();
            for (ushort id = 1; id < tm.m_lines.m_size; id++)
            {
                TransportLine line = tm.m_lines.m_buffer[id];
                if ((line.m_flags & TransportLine.Flags.Created) == 0 || (line.m_flags & TransportLine.Flags.Temporary) != 0) continue;

                ushort first = line.m_stops, stop = first;
                int guard = 0;
                while (stop != 0 && guard++ < 1000)
                {
                    Acc a = Get(stop);
                    int[] c;
                    a.samples++;
                    if (w.TryGetValue(stop, out c)) { a.waiting += c[Waiting.Total]; a.tourists += c[Waiting.Tourists]; }
                    stop = Exporter.NextStop(stop);
                    if (stop == first) break;
                }

                ushort v = line.m_vehicles;
                guard = 0;
                while (v != 0 && guard++ < 1000)
                {
                    int cur, max;
                    Exporter.VehicleLoad(vm, v, out cur, out max);
                    ushort target = vm.m_vehicles.m_buffer[v].m_targetBuilding;
                    if (target != 0 && max > 0)
                    {
                        Acc a = Get(target);
                        a.loadSamples++;
                        a.passengers += cur;
                        a.capacity += max;
                    }
                    v = vm.m_vehicles.m_buffer[v].m_nextLineVehicle;
                }
            }

            try { Traffic.Sample(); } catch (System.Exception e) { Debug.LogException(e); }
            try { Trips.Sample(); } catch (System.Exception e) { Debug.LogException(e); }

            string t = SimulationManager.instance.m_currentGameTime.ToString("yyyy-MM-ddTHH:mm:ss");
            if (FirstGameTime == null) FirstGameTime = t;
            LastGameTime = t;
            SampleCount++;
        }
    }
}
