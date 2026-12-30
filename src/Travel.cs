using System.Collections.Generic;
using ColossalFramework;
using UnityEngine;

namespace ModernCSL
{
    /// <summary>Trânsito médio e pico por segmento (m_trafficDensity, 0-100), amostrado com o resto.</summary>
    public static class Traffic
    {
        public static long[] Sum = new long[NetManager.MAX_SEGMENT_COUNT];
        public static int[] Count = new int[NetManager.MAX_SEGMENT_COUNT];
        public static byte[] Max = new byte[NetManager.MAX_SEGMENT_COUNT];

        public static void Reset()
        {
            System.Array.Clear(Sum, 0, Sum.Length);
            System.Array.Clear(Count, 0, Count.Length);
            System.Array.Clear(Max, 0, Max.Length);
        }

        public static void Sample()
        {
            NetManager nm = NetManager.instance;
            int n = Mathf.Min((int)nm.m_segments.m_size, Sum.Length);
            for (int id = 1; id < n; id++)
            {
                NetSegment s = nm.m_segments.m_buffer[id];
                if ((s.m_flags & NetSegment.Flags.Created) == 0) continue;
                byte t = s.m_trafficDensity;
                Sum[id] += t;
                Count[id]++;
                if (t > Max[id]) Max[id] = t;
            }
        }
    }

    /// <summary>
    /// Origem e destino das viagens, por amostragem dos cidadãos em deslocamento. Cada viagem
    /// (instância + cidadão + origem + destino) conta uma vez; os modos usados ao longo dela são acumulados.
    /// </summary>
    public static class Trips
    {
        public const float Cell = 960f, Origin = -8640f;
        public const int GridN = 18;

        public static readonly List<string> Modes = new List<string>();
        public static readonly string[] Purposes = { "home", "work", "school", "shopping", "leisure", "visit", "other" };

        private class Trip
        {
            public uint citizen; public ushort src, tgt;
            public int from, to, gFrom, gTo, purpose; public bool tourist;
            public uint modes;   // bits de Modes
        }

        private static readonly Dictionary<int, Trip> active = new Dictionary<int, Trip>();
        // chave: from|to|modes|purpose|tourist -> contagem
        public static readonly Dictionary<string, int> Districts = new Dictionary<string, int>();
        public static readonly Dictionary<string, int> Grid = new Dictionary<string, int>();
        public static int Completed, Seen;

        public static void Reset()
        {
            active.Clear(); Districts.Clear(); Grid.Clear(); Modes.Clear();
            Completed = Seen = 0;
        }

        private static int ModeBit(string m)
        {
            int i = Modes.IndexOf(m);
            if (i < 0) { if (Modes.Count >= 31) return 30; Modes.Add(m); i = Modes.Count - 1; }
            return i;
        }

        public static void Sample()
        {
            CitizenManager cm = CitizenManager.instance;
            VehicleManager vm = VehicleManager.instance;
            BuildingManager bm = BuildingManager.instance;
            HashSet<int> now = new HashSet<int>();

            for (int i = 1; i < cm.m_instances.m_size; i++)
            {
                CitizenInstance inst = cm.m_instances.m_buffer[i];
                if ((inst.m_flags & CitizenInstance.Flags.Created) == 0 || (inst.m_flags & CitizenInstance.Flags.Deleted) != 0) continue;
                if (inst.m_citizen == 0 || inst.m_sourceBuilding == 0 || inst.m_targetBuilding == 0) continue;
                if ((inst.m_flags & CitizenInstance.Flags.TargetIsNode) != 0) continue;
                if (inst.m_sourceBuilding == inst.m_targetBuilding) continue;

                Citizen z = cm.m_citizens.m_buffer[inst.m_citizen];
                Trip t;
                if (active.TryGetValue(i, out t) && (t.citizen != inst.m_citizen || t.src != inst.m_sourceBuilding || t.tgt != inst.m_targetBuilding))
                {
                    Commit(t); active.Remove(i); t = null;
                }
                if (t == null)
                {
                    t = New(bm, inst, z);
                    if (t == null) continue;
                    active[i] = t; Seen++;
                }
                t.modes |= 1u << ModeBit(ModeOf(vm, inst, z));
                now.Add(i);
            }

            List<int> gone = new List<int>();
            foreach (KeyValuePair<int, Trip> kv in active) if (!now.Contains(kv.Key)) gone.Add(kv.Key);
            foreach (int k in gone) { Commit(active[k]); active.Remove(k); }
        }

        private static Trip New(BuildingManager bm, CitizenInstance inst, Citizen z)
        {
            Trip t = new Trip();
            t.citizen = inst.m_citizen; t.src = inst.m_sourceBuilding; t.tgt = inst.m_targetBuilding;
            if (!Place(bm, t.src, out t.from, out t.gFrom) | !Place(bm, t.tgt, out t.to, out t.gTo)) return null;
            t.tourist = (z.m_flags & Citizen.Flags.Tourist) != 0;
            t.purpose = PurposeOf(bm, t.tgt, z);
            return t;
        }

        // distrito (0 = sem distrito, -1 = fora da cidade) e célula da grade (-1 = fora)
        private static bool Place(BuildingManager bm, ushort b, out int district, out int cell)
        {
            district = 0; cell = -1;
            Building bd = bm.m_buildings.m_buffer[b];
            if ((bd.m_flags & Building.Flags.Created) == 0) return false;
            BuildingInfo info = bd.Info;
            if (info != null && info.m_buildingAI is OutsideConnectionAI) { district = -1; return true; }
            Vector3 p = bd.m_position;
            district = DistrictManager.instance.GetDistrict(p);
            int gx = Mathf.FloorToInt((p.x - Origin) / Cell), gz = Mathf.FloorToInt((p.z - Origin) / Cell);
            if (gx >= 0 && gz >= 0 && gx < GridN && gz < GridN) cell = gz * GridN + gx;
            return true;
        }

        private static int PurposeOf(BuildingManager bm, ushort tgt, Citizen z)
        {
            BuildingInfo info = bm.m_buildings.m_buffer[tgt].Info;
            ItemClass.Service sv = info != null && info.m_class != null ? info.m_class.m_service : ItemClass.Service.None;
            if (tgt == z.m_homeBuilding) return 0;
            if (tgt == z.m_workBuilding) return sv == ItemClass.Service.Education ? 2 : 1;
            switch (sv)
            {
                case ItemClass.Service.Commercial: return 3;
                case ItemClass.Service.Beautification:
                case ItemClass.Service.Monument:
                case ItemClass.Service.Tourism: return 4;
                case ItemClass.Service.Residential: return 5;
                default: return 6;
            }
        }

        private static string ModeOf(VehicleManager vm, CitizenInstance inst, Citizen z)
        {
            if (z.m_vehicle != 0)
            {
                VehicleInfo vi = vm.m_vehicles.m_buffer[z.m_vehicle].Info;
                if (vi != null)
                {
                    if (vi.m_vehicleType == VehicleInfo.VehicleType.Bicycle) return "bike";
                    if (vi.m_class != null && vi.m_class.m_service == ItemClass.Service.PublicTransport)
                        return vi.m_class.m_subService.ToString().Replace("PublicTransport", "").ToLower();
                    if (vi.m_vehicleType == VehicleInfo.VehicleType.Car) return "car";
                    return vi.m_vehicleType.ToString().ToLower();
                }
            }
            if ((inst.m_flags & CitizenInstance.Flags.RidingBicycle) != 0) return "bike";
            if ((inst.m_flags & CitizenInstance.Flags.WaitingTransport) != 0) return "transit";
            if ((inst.m_flags & CitizenInstance.Flags.WaitingTaxi) != 0) return "taxi";
            return "walk";
        }

        private static uint Clean(uint m)
        {
            // "walk" e "transit" genérico só contam se a viagem não teve modo mais específico
            int walk = Modes.IndexOf("walk"), tr = Modes.IndexOf("transit");
            uint r = m;
            if (walk >= 0 && (r & ~(1u << walk)) != 0) r &= ~(1u << walk);
            if (tr >= 0 && (r & ~(1u << tr)) != 0 && (r & ~(1u << tr)) != (walk >= 0 ? 1u << walk : 0u)) r &= ~(1u << tr);
            return r;
        }

        private static void Add(Dictionary<string, int> d, string k, int n)
        {
            int c; d.TryGetValue(k, out c); d[k] = c + n;
        }

        private static void Commit(Trip t)
        {
            uint m = Clean(t.modes);
            Add(Districts, t.from + "|" + t.to + "|" + m + "|" + t.purpose + "|" + (t.tourist ? 1 : 0), 1);
            if (t.gFrom >= 0 || t.gTo >= 0) Add(Grid, t.gFrom + "|" + t.gTo + "|" + m, 1);
            Completed++;
        }

        /// <summary>Concluídas + em andamento (sem alterar o estado).</summary>
        public static void Write(Json j)
        {
            Dictionary<string, int> dd = new Dictionary<string, int>(Districts), gg = new Dictionary<string, int>(Grid);
            foreach (Trip t in active.Values)
            {
                uint m = Clean(t.modes);
                Add(dd, t.from + "|" + t.to + "|" + m + "|" + t.purpose + "|" + (t.tourist ? 1 : 0), 1);
                if (t.gFrom >= 0 || t.gTo >= 0) Add(gg, t.gFrom + "|" + t.gTo + "|" + m, 1);
            }
            j.Obj();
            j.Prop("completed", Completed).Prop("ongoing", active.Count);
            j.Key("modes").Arr(); foreach (string s in Modes) j.Val(s); j.EndArr();
            j.Key("purposes").Arr(); foreach (string s in Purposes) j.Val(s); j.EndArr();
            j.Key("districtNote").Val("from/to: id do distrito; 0 = sem distrito; -1 = fora da cidade. modes: bits do array modes");
            j.Key("districts").Arr();   // [from, to, modesBits, purpose, tourist, count]
            foreach (KeyValuePair<string, int> kv in dd)
            {
                string[] p = kv.Key.Split('|');
                j.Arr().Val(long.Parse(p[0])).Val(long.Parse(p[1])).Val(long.Parse(p[2])).Val(long.Parse(p[3])).Val(long.Parse(p[4])).Val(kv.Value).EndArr();
            }
            j.EndArr();
            j.Key("grid").Obj().Prop("cell", Cell).Prop("origin", Origin).Prop("n", GridN);
            j.Key("rows").Arr();   // [fromCell, toCell, modesBits, count]; célula = gz*n+gx; -1 = fora
            foreach (KeyValuePair<string, int> kv in gg)
            {
                string[] p = kv.Key.Split('|');
                j.Arr().Val(long.Parse(p[0])).Val(long.Parse(p[1])).Val(long.Parse(p[2])).Val(kv.Value).EndArr();
            }
            j.EndArr().EndObj();
            j.EndObj();
        }
    }
}
