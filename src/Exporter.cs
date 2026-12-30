using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using ColossalFramework.Math;
using UnityEngine;

namespace ModernCSL
{
    /// <summary>
    /// Gera o JSON "moderncsl". IDs de segmento/prédio/nó são os mesmos do .cslmap,
    /// então o app pode cruzar os dois arquivos.
    /// </summary>
    public static class Exporter
    {
        public const int SchemaVersion = 3;
        public static string LastSummary = "";
        public static string LastCity = "";

        private static readonly object Trava = new object();

        /// <summary>Um export por vez (o save e o botão podem coincidir).</summary>
        public static string Export(string dir) { lock (Trava) return ExportUm(dir); }

        private static string ExportUm(string dir)
        {
            Directory.CreateDirectory(dir);
            SimulationManager sim = SimulationManager.instance;
            string city = sim.m_metaData != null ? sim.m_metaData.m_CityName : "cidade";
            if (string.IsNullOrEmpty(city)) city = "cidade";
            LastCity = city;

            Json j = new Json();
            List<string> errors = new List<string>();
            int nLines = 0, nBuildings = 0, nSegments = 0;

            j.Obj();
            j.Prop("schema", "moderncsl");
            j.Prop("version", SchemaVersion);
            j.Prop("generated", DateTime.Now.ToString("yyyy-MM-ddTHH:mm:ss"));
            j.Prop("gameTime", sim.m_currentGameTime.ToString("yyyy-MM-ddTHH:mm:ss"));
            j.Prop("city", city);
            try
            {
                // o distrito 0 guarda os totais da cidade inteira
                District all = DistrictManager.instance.m_districts.m_buffer[0];
                j.Prop("population", all.m_populationData.m_finalCount);
            }
            catch (Exception e) { errors.Add("population: " + e); }
            j.Key("sampler").Obj()
                .Prop("samples", Sampler.SampleCount)
                .Prop("intervalSeconds", Sampler.IntervalSeconds)
                .Prop("fromGameTime", Sampler.FirstGameTime)
                .Prop("toGameTime", Sampler.LastGameTime).EndObj();

            j.Key("lines").Arr();
            try { nLines = WriteLines(j); } catch (Exception e) { errors.Add("lines: " + e); }
            j.EndArr();

            j.Key("buildings").Arr();
            try { nBuildings = WriteBuildings(j); } catch (Exception e) { errors.Add("buildings: " + e); }
            j.EndArr();

            Dictionary<string, NetInfo> prefabs = new Dictionary<string, NetInfo>();
            j.Key("segments").Arr();
            try { nSegments = WriteSegments(j, prefabs); } catch (Exception e) { errors.Add("segments: " + e); }
            j.EndArr();

            j.Key("netPrefabs").Obj();
            try { WritePrefabs(j, prefabs); } catch (Exception e) { errors.Add("netPrefabs: " + e); }
            j.EndObj();

            j.Key("districts").Arr();
            try { WriteAreas(j, false); } catch (Exception e) { errors.Add("districts: " + e); }
            j.EndArr();

            j.Key("parks").Arr();
            try { WriteAreas(j, true); } catch (Exception e) { errors.Add("parks: " + e); }
            j.EndArr();

            j.Key("districtGrid");
            try { WriteGrid(j, false); }
            catch (Exception e) { j.Val((string)null); errors.Add("districtGrid: " + e); }

            j.Key("parkGrid");
            try { WriteGrid(j, true); }
            catch (Exception e) { j.Val((string)null); errors.Add("parkGrid: " + e); }

            j.Key("trafficLights").Arr();   // [nó, x, z, personalizado 0/1]
            try { WriteLights(j); } catch (Exception e) { errors.Add("trafficLights: " + e); }
            j.EndArr();

            j.Key("trips");
            try { Trips.Write(j); } catch (Exception e) { j.Val((string)null); errors.Add("trips: " + e); }

            MapExport.Write(j, errors);   // relevo, matas, vias, contornos dos prédios (dispensa o .cslmap)

            j.Key("errors").Arr();
            foreach (string err in errors) j.Val(err);
            j.EndArr();
            j.EndObj();

            string safe = city;
            foreach (char c in Path.GetInvalidFileNameChars()) safe = safe.Replace(c, '_');
            string file = Path.Combine(dir, safe + "_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".moderncsl.json");
            byte[] bytes = new UTF8Encoding(false).GetBytes(j.ToString());
            string tmp = file + ".gz." + Guid.NewGuid().ToString("N").Substring(0, 8) + ".tmp";
            try
            {
                // comprimido (~3x menor); o app abre .gz
                using (FileStream fs = new FileStream(tmp, FileMode.Create, FileAccess.Write))
                using (System.IO.Compression.GZipStream gz = new System.IO.Compression.GZipStream(fs, System.IO.Compression.CompressionMode.Compress))
                    gz.Write(bytes, 0, bytes.Length);
                if (File.Exists(file + ".gz")) File.Delete(file + ".gz");
                File.Move(tmp, file + ".gz");
                file += ".gz";
            }
            catch (Exception e)
            {
                Debug.Log("[Cimaps] gzip indisponível, gravando sem compressão: " + e.Message);
                try { if (File.Exists(tmp)) File.Delete(tmp); } catch (Exception) { }
                File.WriteAllBytes(file, bytes);
            }

            LastSummary = Txt.T("sum.counts", nLines, nBuildings, nSegments) + "\n" + Txt.T("sum.samples", Sampler.SampleCount)
                + (errors.Count > 0 ? "\n" + Txt.T("sum.errors", errors.Count) : "");
            Limpeza.Limpar(dir, safe);   // só os últimos 5 desta cidade
            return file;
        }

        // ---------------------------------------------------------------- linhas

        public static ushort NextStop(ushort stop)
        {
            NetManager nm = NetManager.instance;
            NetNode node = nm.m_nodes.m_buffer[stop];
            for (int i = 0; i < 8; i++)
            {
                ushort seg = node.GetSegment(i);
                if (seg != 0 && nm.m_segments.m_buffer[seg].m_startNode == stop)
                    return nm.m_segments.m_buffer[seg].m_endNode;
            }
            return 0;
        }

        /// <summary>Passageiros/capacidade do veículo somando os vagões (trens, VLT).</summary>
        public static void VehicleLoad(VehicleManager vm, ushort v, out int cur, out int max)
        {
            cur = 0; max = 0;
            ushort t = v;
            int guard = 0;
            while (t != 0 && guard++ < 100)
            {
                VehicleInfo vi = vm.m_vehicles.m_buffer[t].Info;
                if (vi != null && vi.m_vehicleAI != null)
                {
                    string key; int a, b;
                    vi.m_vehicleAI.GetBufferStatus(t, ref vm.m_vehicles.m_buffer[t], out key, out a, out b);
                    cur += a; max += b;
                }
                t = vm.m_vehicles.m_buffer[t].m_trailingVehicle;
            }
        }

        private static void WriteGroup(Json j, string key, TransportPassengerData.GroupData g)
        {
            // final = última semana fechada; avg = média móvel do jogo
            j.Key(key).Obj().Prop("final", g.m_finalCount).Prop("avg", g.m_averageCount).EndObj();
        }

        private static int WriteLines(Json j)
        {
            TransportManager tm = TransportManager.instance;
            NetManager nm = NetManager.instance;
            VehicleManager vm = VehicleManager.instance;
            DistrictManager dm = DistrictManager.instance;
            Dictionary<ushort, int[]> waitingNow = Waiting.Count();
            int count = 0;

            for (ushort id = 1; id < tm.m_lines.m_size; id++)
            {
                TransportLine line = tm.m_lines.m_buffer[id];
                if ((line.m_flags & TransportLine.Flags.Created) == 0) continue;
                if ((line.m_flags & TransportLine.Flags.Temporary) != 0) continue;
                TransportInfo info = line.Info;
                count++;

                bool day, night;
                tm.m_lines.m_buffer[id].GetActive(out day, out night);

                j.Obj();
                j.Prop("id", id);
                j.Prop("number", line.m_lineNumber);
                j.Prop("name", tm.GetLineName(id));
                j.Prop("type", info != null ? info.m_transportType.ToString() : "");
                Color32 c = line.m_color;
                j.Prop("color", string.Format("#{0:x2}{1:x2}{2:x2}", c.r, c.g, c.b));
                j.Prop("complete", (line.m_flags & TransportLine.Flags.Complete) != 0);
                j.Prop("activeDay", day);
                j.Prop("activeNight", night);
                j.Prop("budget", line.m_budget);
                j.Prop("ticketPrice", line.m_ticketPrice);
                j.Prop("averageInterval", line.m_averageInterval);
                j.Prop("length", line.m_totalLength);
                j.Prop("targetVehicles", tm.m_lines.m_buffer[id].CalculateTargetVehicleCount());

                TransportPassengerData p = line.m_passengers;
                j.Key("passengers").Obj();
                WriteGroup(j, "residents", p.m_residentPassengers);
                WriteGroup(j, "tourists", p.m_touristPassengers);
                WriteGroup(j, "children", p.m_childPassengers);
                WriteGroup(j, "teens", p.m_teenPassengers);
                WriteGroup(j, "youngs", p.m_youngPassengers);
                WriteGroup(j, "adults", p.m_adultPassengers);
                WriteGroup(j, "seniors", p.m_seniorPassengers);
                WriteGroup(j, "carOwning", p.m_carOwningPassengers);
                j.EndObj();

                // veículos: lotação no momento da exportação
                j.Key("vehicles").Arr();
                ushort v = line.m_vehicles;
                int guard = 0;
                while (v != 0 && guard++ < 1000)
                {
                    int cur, max;
                    VehicleLoad(vm, v, out cur, out max);
                    Vector3 pos = vm.m_vehicles.m_buffer[v].GetLastFramePosition();
                    j.Obj().Prop("id", v).Prop("passengers", cur).Prop("capacity", max)
                        .Prop("nextStop", vm.m_vehicles.m_buffer[v].m_targetBuilding)
                        .Key("pos").Arr().Val(pos.x).Val(pos.z).EndArr().EndObj();
                    v = vm.m_vehicles.m_buffer[v].m_nextLineVehicle;
                }
                j.EndArr();

                // paradas na ordem + trecho até a próxima parada (curvas Bézier do próprio jogo)
                Bezier3[] curves = (tm.m_lineCurves != null && id < tm.m_lineCurves.Length) ? tm.m_lineCurves[id] : null;
                TransportManager.LineSegment[] segs = (tm.m_lineSegments != null && id < tm.m_lineSegments.Length) ? tm.m_lineSegments[id] : null;

                j.Key("stops").Arr();
                ushort first = line.m_stops;
                ushort stop = first;
                int idx = 0;
                while (stop != 0 && idx < 1000)
                {
                    Vector3 sp = nm.m_nodes.m_buffer[stop].m_position;
                    byte district = dm.GetDistrict(sp);
                    ushort next = NextStop(stop);

                    j.Obj();
                    j.Prop("node", stop);
                    j.Key("pos").Arr().Val(sp.x).Val(sp.y).Val(sp.z).EndArr();
                    j.Prop("district", district != 0 ? dm.GetDistrictName(district) : null);
                    j.Prop("waiting", tm.m_lines.m_buffer[id].CalculatePassengerCount(stop));

                    int[] wc;
                    if (waitingNow.TryGetValue(stop, out wc))
                    {
                        j.Key("waitingNow").Obj()
                            .Prop("total", wc[Waiting.Total])
                            .Prop("tourists", wc[Waiting.Tourists])
                            .Prop("residents", wc[Waiting.Total] - wc[Waiting.Tourists])
                            .Prop("children", wc[Waiting.AgeBase]).Prop("teens", wc[Waiting.AgeBase + 1])
                            .Prop("youngs", wc[Waiting.AgeBase + 2]).Prop("adults", wc[Waiting.AgeBase + 3])
                            .Prop("seniors", wc[Waiting.AgeBase + 4]).EndObj();
                    }

                    // médias do amostrador: fila nesta parada e lotação no trecho que sai dela
                    Sampler.Acc here, seg;
                    if (Sampler.Stops.TryGetValue(stop, out here) && here.samples > 0)
                    {
                        j.Key("avgWaiting").Obj()
                            .Prop("total", (float)here.waiting / here.samples)
                            .Prop("tourists", (float)here.tourists / here.samples)
                            .Prop("samples", here.samples).EndObj();
                    }
                    if (next != 0 && Sampler.Stops.TryGetValue(next, out seg) && seg.loadSamples > 0)
                    {
                        j.Key("avgLoadToNext").Obj()
                            .Prop("passengers", (float)seg.passengers / seg.loadSamples)
                            .Prop("capacity", (float)seg.capacity / seg.loadSamples)
                            .Prop("occupancy", seg.capacity > 0 ? (float)seg.passengers * 100f / seg.capacity : 0f)
                            .Prop("samples", seg.loadSamples).EndObj();
                    }

                    // caminho até a próxima parada: lista de Bézier [ax,az,bx,bz,cx,cz,dx,dz]
                    j.Key("path").Arr();
                    if (curves != null && segs != null && idx < segs.Length)
                    {
                        int a = Math.Max(0, segs[idx].m_curveStart);
                        int b = Math.Min(curves.Length, segs[idx].m_curveEnd);
                        for (int k = a; k < b; k++)
                        {
                            Bezier3 z = curves[k];
                            j.Arr().Val(z.a.x).Val(z.a.z).Val(z.b.x).Val(z.b.z)
                                   .Val(z.c.x).Val(z.c.z).Val(z.d.x).Val(z.d.z).EndArr();
                        }
                    }
                    j.EndArr();
                    j.EndObj();

                    stop = next;
                    idx++;
                    if (stop == first) break;
                }
                j.EndArr();
                j.EndObj();
            }
            return count;
        }

        // --------------------------------------------------------------- prédios

        // conta como o jogo: vivo e já instalado (não "mudando-se")
        private static int Alive(CitizenManager cm, uint c)
        {
            if (c == 0) return 0;
            Citizen.Flags f = cm.m_citizens.m_buffer[c].m_flags;
            if ((f & Citizen.Flags.Created) == 0) return 0;
            if ((f & (Citizen.Flags.Dead | Citizen.Flags.MovingIn)) != 0) return 0;
            return 1;
        }

        private static int WriteBuildings(Json j)
        {
            BuildingManager bm = BuildingManager.instance;
            CitizenManager cm = CitizenManager.instance;
            int count = 0;

            for (ushort id = 1; id < bm.m_buildings.m_size; id++)
            {
                Building b = bm.m_buildings.m_buffer[id];
                if ((b.m_flags & Building.Flags.Created) == 0) continue;
                bool custom = (b.m_flags & Building.Flags.CustomName) != 0;
                if (b.m_citizenUnits == 0 && !custom) continue;

                int homes = 0, residents = 0, jobs = 0, workers = 0, studentSlots = 0, students = 0, visitSlots = 0, visitors = 0, hotel = 0;
                uint u = b.m_citizenUnits;
                int guard = 0;
                while (u != 0 && guard++ < 100000)
                {
                    CitizenUnit cu = cm.m_units.m_buffer[u];
                    int n = Alive(cm, cu.m_citizen0) + Alive(cm, cu.m_citizen1) + Alive(cm, cu.m_citizen2)
                          + Alive(cm, cu.m_citizen3) + Alive(cm, cu.m_citizen4);
                    CitizenUnit.Flags f = cu.m_flags;
                    if ((f & CitizenUnit.Flags.Home) != 0) { homes++; residents += n; }
                    if ((f & CitizenUnit.Flags.Work) != 0) { jobs += 5; workers += n; }
                    if ((f & CitizenUnit.Flags.Student) != 0) { studentSlots += 5; students += n; }
                    if ((f & CitizenUnit.Flags.Visit) != 0) { visitSlots += 5; visitors += n; }
                    if ((f & CitizenUnit.Flags.Hotel) != 0) { hotel += n; }
                    u = cu.m_nextUnit;
                }

                BuildingInfo info = b.Info;
                count++;
                j.Obj();
                j.Prop("id", id);
                if (custom) j.Prop("name", bm.GetBuildingName(id, InstanceID.Empty));
                j.Prop("prefab", info != null ? info.name : "");
                if (info != null && info.m_class != null)
                {
                    j.Prop("service", info.m_class.m_service.ToString());
                    j.Prop("subService", info.m_class.m_subService.ToString());
                    j.Prop("level", (int)info.m_class.m_level + 1);
                }
                j.Key("pos").Arr().Val(b.m_position.x).Val(b.m_position.z).EndArr();
                if (homes > 0) j.Prop("households", homes).Prop("residents", residents);
                if (jobs > 0) j.Prop("jobSlots", jobs).Prop("workers", workers);
                if (studentSlots > 0) j.Prop("studentSlots", studentSlots).Prop("students", students);
                if (visitSlots > 0) j.Prop("visitSlots", visitSlots).Prop("visitors", visitors);
                if (hotel > 0) j.Prop("hotelGuests", hotel);
                if ((b.m_flags & Building.Flags.Abandoned) != 0) j.Prop("abandoned", true);
                j.EndObj();
            }
            return count;
        }

        // ------------------------------------------------------------- distritos

        private static void WriteAreas(Json j, bool parks)
        {
            DistrictManager dm = DistrictManager.instance;
            int n = parks ? (int)dm.m_parks.m_size : (int)dm.m_districts.m_size;
            for (int i = 1; i < n; i++)
            {
                Vector3 loc;
                if (parks)
                {
                    if ((dm.m_parks.m_buffer[i].m_flags & DistrictPark.Flags.Created) == 0) continue;
                    loc = dm.m_parks.m_buffer[i].m_nameLocation;
                }
                else
                {
                    if ((dm.m_districts.m_buffer[i].m_flags & District.Flags.Created) == 0) continue;
                    loc = dm.m_districts.m_buffer[i].m_nameLocation;
                }
                j.Obj();
                j.Prop("id", i);
                j.Prop("name", parks ? dm.GetParkName(i) : dm.GetDistrictName(i));
                j.Key("label").Arr().Val(loc.x).Val(loc.z).EndArr();
                if (!parks) j.Prop("population", dm.m_districts.m_buffer[i].m_populationData.m_finalCount);
                j.EndObj();
            }
        }

        /// <summary>
        /// Grade do jogo (512x512 células de 19,2 m; origem -4915,2 m) com o distrito dominante de cada célula,
        /// uma linha por z, codificada em pares [id, repetições]. id 0 = sem distrito.
        /// </summary>
        private static void WriteGrid(Json j, bool parks)
        {
            // Lê pela API do jogo (centro de cada célula): a leitura direta de m_districtGrid veio zerada.
            DistrictManager dm = DistrictManager.instance;
            const int res = 512;
            const float size = 19.2f;
            j.Obj();
            j.Prop("resolution", res);
            j.Prop("cellSize", size);
            j.Key("origin").Arr().Val(-res / 2 * size).Val(-res / 2 * size).EndArr();
            j.Key("rows").Arr();
            for (int z = 0; z < res; z++)
            {
                j.Arr();
                int run = 0, cur = -1;
                for (int x = 0; x < res; x++)
                {
                    Vector3 p = new Vector3((x - res / 2 + 0.5f) * size, 0f, (z - res / 2 + 0.5f) * size);
                    int best = parks ? dm.GetPark(p) : dm.GetDistrict(p);
                    if (best == cur) run++;
                    else
                    {
                        if (run > 0) j.Val(cur).Val(run);
                        cur = best;
                        run = 1;
                    }
                }
                j.Val(cur).Val(run);
                j.EndArr();
            }
            j.EndArr();
            j.EndObj();
        }

        // ------------------------------------------------------------------ vias

        private static bool IsCarLane(NetInfo.Lane l)
        {
            return (l.m_laneType & (NetInfo.LaneType.Vehicle | NetInfo.LaneType.TransportVehicle)) != 0
                && (l.m_vehicleType & VehicleInfo.VehicleType.Car) != 0;
        }

        private static void WriteLights(Json j)
        {
            NetManager nm = NetManager.instance;
            for (ushort id = 1; id < nm.m_nodes.m_size; id++)
            {
                NetNode n = nm.m_nodes.m_buffer[id];
                if ((n.m_flags & NetNode.Flags.Created) == 0 || (n.m_flags & NetNode.Flags.TrafficLights) == 0) continue;
                j.Arr().Val(id).Val(n.m_position.x).Val(n.m_position.z)
                 .Val((n.m_flags & NetNode.Flags.CustomTrafficLights) != 0 ? 1 : 0).EndArr();
            }
        }

        private static int WriteSegments(Json j, Dictionary<string, NetInfo> prefabs)
        {
            NetManager nm = NetManager.instance;
            int count = 0;

            for (ushort id = 1; id < nm.m_segments.m_size; id++)
            {
                NetSegment s = nm.m_segments.m_buffer[id];
                if ((s.m_flags & NetSegment.Flags.Created) == 0) continue;
                NetInfo info = s.Info;
                if (info == null) continue;
                if (!prefabs.ContainsKey(info.name)) prefabs[info.name] = info;

                bool invert = (s.m_flags & NetSegment.Flags.Invert) != 0;
                int fwd = 0, bwd = 0; // faixas de carro no sentido sn->en e en->sn
                if (info.m_lanes != null)
                {
                    foreach (NetInfo.Lane l in info.m_lanes)
                    {
                        if (!IsCarLane(l)) continue;
                        bool f = (l.m_finalDirection & NetInfo.Direction.Forward) != 0;
                        bool b = (l.m_finalDirection & NetInfo.Direction.Backward) != 0;
                        if (invert) { bool t = f; f = b; b = t; }
                        if (f) fwd++;
                        if (b) bwd++;
                    }
                }

                count++;
                j.Obj();
                j.Prop("id", id);
                j.Prop("prefab", info.name);
                j.Prop("sn", s.m_startNode);
                j.Prop("en", s.m_endNode);
                j.Prop("carFwd", fwd);
                j.Prop("carBwd", bwd);
                if (fwd + bwd > 0 && (fwd == 0 || bwd == 0)) j.Prop("oneway", true);
                if (invert) j.Prop("invert", true);
                if ((s.m_flags & NetSegment.Flags.CarBan) != 0) j.Prop("carBan", true);
                if ((s.m_flags & NetSegment.Flags.HeavyBan) != 0) j.Prop("heavyBan", true);
                j.Prop("traffic", s.m_trafficDensity);
                if (id < Traffic.Count.Length && Traffic.Count[id] > 0)
                {
                    j.Prop("trafficAvg", (float)Traffic.Sum[id] / Traffic.Count[id]);
                    j.Prop("trafficMax", Traffic.Max[id]);
                }
                if ((s.m_flags & NetSegment.Flags.CustomName) != 0) j.Prop("name", nm.GetSegmentName(id));
                j.EndObj();
            }
            return count;
        }

        private static void WritePrefabs(Json j, Dictionary<string, NetInfo> prefabs)
        {
            foreach (KeyValuePair<string, NetInfo> kv in prefabs)
            {
                NetInfo info = kv.Value;
                j.Key(kv.Key).Obj();
                j.Prop("service", info.m_class != null ? info.m_class.m_service.ToString() : "");
                j.Prop("subService", info.m_class != null ? info.m_class.m_subService.ToString() : "");
                j.Prop("halfWidth", info.m_halfWidth);
                j.Key("lanes").Arr();
                if (info.m_lanes != null)
                {
                    foreach (NetInfo.Lane l in info.m_lanes)
                    {
                        j.Obj()
                            .Prop("type", l.m_laneType.ToString())
                            .Prop("vehicles", l.m_vehicleType.ToString())
                            .Prop("dir", l.m_finalDirection.ToString())
                            .Prop("pos", l.m_position)
                            .Prop("speed", l.m_speedLimit * 50f) // 1 unidade = 50 km/h no CS1
                            .EndObj();
                    }
                }
                j.EndArr();
                j.EndObj();
            }
        }
    }
}
