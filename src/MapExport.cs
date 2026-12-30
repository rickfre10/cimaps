using System;
using System.Collections.Generic;
using ColossalFramework.Math;
using UnityEngine;

namespace ModernCSL
{
    /// <summary>
    /// Seção "map" (schema v3): tudo o que o app usava do .cslmap do CSL Map View — relevo, matas, vias, contornos
    /// dos prédios e tipo dos parques —, para o ModernCSL bastar sozinho. Ver docs/mapa-proprio.md.
    /// </summary>
    public static class MapExport
    {
        public static void Write(Json j, List<string> errors)
        {
            j.Key("map").Obj();

            try
            {
                TerrainManager tm = TerrainManager.instance;
                float sea = tm.WaterSimulation != null ? tm.WaterSimulation.m_currentSeaLevel : 0f;
                j.Prop("seaLevel", sea);
            }
            catch (Exception e) { errors.Add("map.seaLevel: " + e); }

            j.Key("terrain");
            try { Terrain(j); } catch (Exception e) { j.Val((string)null); errors.Add("map.terrain: " + e); }

            j.Key("water");
            try { Water(j); } catch (Exception e) { j.Val((string)null); errors.Add("map.water: " + e); }

            j.Key("forest");
            try { Forest(j); } catch (Exception e) { j.Val((string)null); errors.Add("map.forest: " + e); }

            j.Key("nets").Arr();
            try { Nets(j); } catch (Exception e) { errors.Add("map.nets: " + e); }
            j.EndArr();

            j.Key("buildings").Arr();
            try { Buildings(j); } catch (Exception e) { errors.Add("map.buildings: " + e); }
            j.EndArr();

            j.Key("buildingPrefabs").Obj();   // para o 3D: tamanho e perfil de alturas de cada modelo usado
            try { Prefabs3D(j); } catch (Exception e) { errors.Add("map.buildingPrefabs: " + e); }
            j.EndObj();

            j.Key("parks").Arr();
            try { Parks(j); } catch (Exception e) { errors.Add("map.parks: " + e); }
            j.EndArr();

            j.EndObj();
        }

        // Relevo: alturas brutas do jogo (metros = valor / 64), 1081 x 1081, ushort little-endian em base64.
        private static void Terrain(Json j)
        {
            ushort[] h = TerrainManager.instance.RawHeights2;
            ushort[] h1 = TerrainManager.instance.RawHeights;
            int n = (int)Math.Round(Math.Sqrt(h.Length));
            byte[] b = new byte[h.Length * 2];
            int dif = 0;
            for (int i = 0; i < h.Length; i++)
            {
                b[2 * i] = (byte)(h[i] & 0xFF); b[2 * i + 1] = (byte)(h[i] >> 8);
                if (h1 != null && i < h1.Length && h1[i] != h[i]) dif++;
            }
            j.Obj().Prop("size", n).Prop("scale", 64).Prop("src", "RawHeights2").Prop("difRawHeights", dif)
             .Prop("u16le", Convert.ToBase64String(b)).EndObj();
        }

        // Água simulada: profundidade em cada ponto da grade do relevo (metros = valor / 64). Rios, lagos e canais
        // podem ficar acima do nível do mar, que em alguns mapas é 0: só o relevo não basta para desenhá-los.
        private static void Water(Json j)
        {
            WaterSimulation ws = TerrainManager.instance.WaterSimulation;
            byte[] b;
            WaterSimulation.Cell[] cells = ws.BeginRead();
            try
            {
                b = new byte[cells.Length * 2];
                for (int i = 0; i < cells.Length; i++)
                {
                    ushort h = cells[i].m_height;
                    b[2 * i] = (byte)(h & 0xFF); b[2 * i + 1] = (byte)(h >> 8);
                }
            }
            finally { ws.EndRead(); }   // sempre solta: a simulação da água espera por isto
            int n = (int)Math.Round(Math.Sqrt(b.Length / 2));
            j.Obj().Prop("size", n).Prop("scale", 64).Prop("u16le", Convert.ToBase64String(b)).EndObj();
        }

        // Matas: grade de recursos naturais 512 x 512 (0-255), base64.
        private static void Forest(Json j)
        {
            NaturalResourceManager.ResourceCell[] cells = NaturalResourceManager.instance.m_naturalResources;
            int n = (int)Math.Round(Math.Sqrt(cells.Length));
            byte[] b = new byte[cells.Length];
            int dif = 0;
            for (int i = 0; i < cells.Length; i++) { b[i] = cells[i].m_tree; if (cells[i].m_forest != cells[i].m_tree) dif++; }
            j.Obj().Prop("size", n).Prop("src", "m_tree").Prop("difForest", dif).Prop("u8", Convert.ToBase64String(b)).EndObj();
        }

        private static void Prefabs3D(Json j)
        {
            BuildingManager bm = BuildingManager.instance;
            Dictionary<string, BuildingInfo> used = new Dictionary<string, BuildingInfo>();
            for (ushort id = 1; id < bm.m_buildings.m_size; id++)
            {
                Building b = bm.m_buildings.m_buffer[id];
                if ((b.m_flags & Building.Flags.Created) == 0) continue;
                BuildingInfo info = b.Info;
                if (info != null && !used.ContainsKey(info.name)) used[info.name] = info;
            }
            foreach (KeyValuePair<string, BuildingInfo> kv in used)
            {
                BuildingInfo info = kv.Value;
                j.Key(kv.Key).Obj();
                j.Prop("cw", info.m_cellWidth).Prop("cl", info.m_cellLength);
                j.Key("size").Arr(); P3(j, info.m_size); j.EndArr();
                BuildingInfoGen g = info.m_generatedInfo;
                if (g != null)
                {
                    j.Key("min").Arr(); P3(j, g.m_min); j.EndArr();
                    j.Key("max").Arr(); P3(j, g.m_max); j.EndArr();
                    if (g.m_heights != null && g.m_heights.Length > 0)
                    {
                        j.Key("heights").Arr();   // grade de alturas do modelo (como o jogo calcula)
                        foreach (float h in g.m_heights) j.Val(h);
                        j.EndArr();
                    }
                }
                j.EndObj();
            }
        }

        private static void P3(Json j, Vector3 v) { j.Val(v.x).Val(v.y).Val(v.z); }

        // Vias: 2 pontos se reta, 5 se curva (Bézier do jogo em t = 0, .25, .5, .75, 1), como o .cslmap.
        private static void Nets(Json j)
        {
            NetManager nm = NetManager.instance;
            for (ushort id = 1; id < nm.m_segments.m_size; id++)
            {
                NetSegment s = nm.m_segments.m_buffer[id];
                if ((s.m_flags & NetSegment.Flags.Created) == 0 || (s.m_flags & NetSegment.Flags.Deleted) != 0) continue;
                NetInfo info = s.Info;
                if (info == null) continue;
                string icls = info.m_class != null ? info.m_class.name : "";
                if (icls == "Ship Path" || icls == "Airplane Path" || icls == "Water Pipe" || icls == "Transport Connection") continue;
                Vector3 a = nm.m_nodes.m_buffer[s.m_startNode].m_position;
                Vector3 d = nm.m_nodes.m_buffer[s.m_endNode].m_position;

                j.Obj();
                j.Prop("id", id).Prop("sn", s.m_startNode).Prop("en", s.m_endNode);
                j.Prop("icls", icls);
                j.Prop("prefab", info.name);
                j.Prop("w", info.m_halfWidth * 2f);
                if ((s.m_flags & NetSegment.Flags.CustomName) != 0) j.Prop("name", nm.GetSegmentName(id));
                j.Key("pts").Arr();
                if (NetSegment.IsStraight(a, s.m_startDirection, d, s.m_endDirection))
                {
                    P3(j, a); P3(j, d);
                }
                else
                {
                    Vector3 b, c;
                    NetSegment.CalculateMiddlePoints(a, s.m_startDirection, d, s.m_endDirection, true, true, out b, out c);
                    Bezier3 z = new Bezier3(a, b, c, d);
                    for (int k = 0; k <= 4; k++) P3(j, z.Position(k * 0.25f));
                }
                j.EndArr();
                j.EndObj();
            }
        }

        // Prédios: 4 cantos do lote (Width x Length células de 8 m) + dados brutos para conferência
        // (posição, ângulo, lote e tamanho do modelo), já que o .cslmap pode usar o tamanho do modelo.
        private static void Buildings(Json j)
        {
            BuildingManager bm = BuildingManager.instance;
            for (ushort id = 1; id < bm.m_buildings.m_size; id++)
            {
                Building b = bm.m_buildings.m_buffer[id];
                if ((b.m_flags & Building.Flags.Created) == 0 || (b.m_flags & Building.Flags.Deleted) != 0) continue;
                BuildingInfo info = b.Info;
                if (info == null) continue;
                float hw = b.Width * 4f, hl = b.Length * 4f;

                j.Obj();
                j.Prop("id", id);
                j.Prop("prefab", info.name);
                if (info.m_class != null)
                {
                    j.Prop("srv", info.m_class.m_service.ToString());
                    j.Prop("sub", info.m_class.m_subService.ToString());
                    j.Prop("icls", info.m_class.name);
                }
                if (b.m_parentBuilding != 0) j.Prop("parent", b.m_parentBuilding);
                if (b.m_subBuilding != 0) j.Prop("subb", b.m_subBuilding);
                j.Prop("fl", (long)(uint)b.m_flags);
                j.Prop("h", info.m_size.y);   // altura do modelo 3D, em metros (para extrusão)
                if (info.m_buildingAI != null) j.Prop("ai", info.m_buildingAI.GetType().Name);
                j.Key("pts").Arr();
                P3(j, b.CalculatePosition(new Vector3(hw, 0f, hl)));
                P3(j, b.CalculatePosition(new Vector3(hw, 0f, -hl)));
                P3(j, b.CalculatePosition(new Vector3(-hw, 0f, -hl)));
                P3(j, b.CalculatePosition(new Vector3(-hw, 0f, hl)));
                j.EndArr();
                j.Key("raw").Arr().Val(b.m_position.x).Val(b.m_position.y).Val(b.m_position.z)
                    .Val((float)Math.Round(b.m_angle, 4) * 1000f).Val(b.Width).Val(b.Length)
                    .Val(info.m_size.x).Val(info.m_size.z).EndArr();
                j.EndObj();
            }
        }

        private static void Parks(Json j)
        {
            DistrictManager dm = DistrictManager.instance;
            for (int i = 1; i < dm.m_parks.m_size; i++)
            {
                if ((dm.m_parks.m_buffer[i].m_flags & DistrictPark.Flags.Created) == 0) continue;
                j.Obj().Prop("id", i).Prop("type", dm.m_parks.m_buffer[i].m_parkType.ToString()).EndObj();
            }
        }
    }
}
