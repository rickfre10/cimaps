using System;
using System.IO;
using ColossalFramework.IO;
using ColossalFramework.PlatformServices;
using ColossalFramework.UI;
using ICities;
using UnityEngine;

namespace ModernCSL
{
    public class Mod : IUserMod
    {
        public string Name { get { return "Cimaps"; } }

        public string Description
        {
            get { return Txt.T("mod.description"); }
        }

        private static readonly object TravaPasta = new object();
        private static string pasta;

        /// <summary>
        /// Pasta dos exports. No Windows é "Saved Games\Cimaps": o navegador não deixa um site ler nada dentro de AppData,
        /// e o app precisa ler esta pasta com o jogo fechado (botão Atualizar). Nos outros sistemas, ou se não der para usar, a antiga.
        /// </summary>
        public static string OutputDir
        {
            get
            {
                lock (TravaPasta)
                {
                    if (pasta != null) return pasta;
                    string antiga = Path.Combine(DataLocation.localApplicationData, "ModernCSL");
                    string perfil = Environment.GetEnvironmentVariable("USERPROFILE");
                    if (Path.DirectorySeparatorChar != '\\' || string.IsNullOrEmpty(perfil)) return pasta = antiga;
                    return pasta = Preparar(antiga, Path.Combine(Path.Combine(perfil, "Saved Games"), "Cimaps"));
                }
            }
        }

        /// <summary>Cria a pasta nova e traz os exports da antiga. Devolve a pasta que deve ser usada.</summary>
        private static string Preparar(string antiga, string nova)
        {
            try
            {
                Directory.CreateDirectory(nova);
                string teste = Path.Combine(nova, ".teste");   // alguma proteção do sistema pode impedir a gravação
                File.WriteAllText(teste, ""); File.Delete(teste);
            }
            catch (Exception e) { Debug.LogWarning("[Cimaps] não consegui usar " + nova + ": " + e.Message); return antiga; }
            if (Directory.Exists(antiga))
                foreach (string f in Directory.GetFiles(antiga, "*.moderncsl.*"))
                {
                    try { string d = Path.Combine(nova, Path.GetFileName(f)); if (!File.Exists(d)) File.Move(f, d); }
                    catch (Exception e) { Debug.LogWarning("[Cimaps] não movi " + f + ": " + e.Message); }
                }
            return nova;
        }

        public void OnSettingsUI(UIHelperBase helper)
        {
            UIHelperBase group = helper.AddGroup("Cimaps");
            string[] rot = new string[Sampler.Opcoes.Length]; int atual = 0;
            for (int i = 0; i < rot.Length; i++) { int v = Sampler.Opcoes[i]; rot[i] = v < 60 ? Txt.T("opt.seconds", v) : Txt.T("opt.minute", v / 60); if (Mathf.Approximately(v, Sampler.IntervalSeconds)) atual = i; }
            group.AddDropdown(Txt.T("opt.interval"), rot, atual, delegate (int sel) { Sampler.IntervalSeconds = Sampler.Opcoes[sel]; });
            group.AddCheckbox(Txt.T("opt.exportOnSave"), SaveHook.Ativo, delegate (bool on) { SaveHook.Ativo = on; });
            group.AddCheckbox(Txt.T("opt.uui"), BotaoMapa.UsarUui, delegate (bool on) { BotaoMapa.UsarUui = on; if (Loading.InGame) BotaoMapa.Criar(); });
            group.AddCheckbox(Txt.T("opt.overlay"), Loading.UsarOverlay, delegate (bool on) { Loading.UsarOverlay = on; });
            group.AddButton(Txt.T("opt.openMap"), delegate { Loading.AbrirMapa(); });
            group.AddButton(Txt.T("opt.exportNow"), delegate { Loading.RunExport(); });
            group.AddButton(Txt.T("opt.openFolder"), delegate
            {
                Directory.CreateDirectory(OutputDir);
                Application.OpenURL("file:///" + OutputDir.Replace('\\', '/'));
            });
        }
    }

    public class Loading : LoadingExtensionBase
    {
        public static bool InGame;

        public override void OnLevelLoaded(LoadMode mode)
        {
            Sampler.Reset();
            bool _ = SaveHook.Ativo;   // lê a opção aqui, na thread principal
            InGame = mode == LoadMode.LoadGame || mode == LoadMode.NewGame || mode == LoadMode.NewGameFromScenario;
            if (InGame) BotaoMapa.Criar();
        }

        public override void OnLevelUnloading()
        {
            InGame = false;
            BotaoMapa.Remover();
        }

        /// <summary>Opção: abrir o mapa no navegador do overlay da Steam em vez do navegador do computador (padrão: não).</summary>
        public static bool UsarOverlay
        {
            get { return PlayerPrefs.GetInt("ModernCSL.usarOverlay", 0) == 1; }
            set { PlayerPrefs.SetInt("ModernCSL.usarOverlay", value ? 1 : 0); PlayerPrefs.Save(); }
        }

        /// <summary>false se o overlay estiver desligado ou não existir (jogo fora da Steam); aí vale o navegador normal.</summary>
        private static bool AbrirNoOverlay(string url)
        {
            try
            {
                if (!PlatformService.IsOverlayEnabled()) { Debug.Log("[Cimaps] overlay da Steam desligado; abrindo no navegador normal"); return false; }
                PlatformService.ActivateGameOverlayToWebPage(url);
                return true;
            }
            catch (Exception e) { Debug.LogException(e); return false; }
        }

        /// <summary>Exporta (se houver cidade aberta), liga o servidor local e abre o visualizador no navegador.</summary>
        public static void AbrirMapa()
        {
            try
            {
                string cidade = null;
                if (InGame) { Exporter.Export(Mod.OutputDir); cidade = Exporter.LastCity; }
                LocalServer.Start();
                if (!File.Exists(Path.Combine(Path.Combine(LocalServer.ModPath(), "viewer"), "index.html")))
                {
                    Notify("Cimaps", Txt.T("msg.noViewer", LocalServer.ModPath()), true);
                    return;
                }
                string url = "http://127.0.0.1:" + LocalServer.Porta + "/?lang=" + Txt.Idioma + (cidade != null ? "#/jogo/" + Uri.EscapeDataString(cidade) : "");
                if (!(UsarOverlay && AbrirNoOverlay(url))) Application.OpenURL(url);
            }
            catch (Exception e)
            {
                Debug.LogException(e);
                Notify("Cimaps", Txt.T("msg.openFail", e.Message), true);
            }
        }

        public static void RunExport()
        {
            if (!InGame)
            {
                Notify("Cimaps", Txt.T("msg.openCity"), true);
                return;
            }
            try
            {
                string file = Exporter.Export(Mod.OutputDir);
                Notify("Cimaps", Txt.T("msg.exported", file, Exporter.LastSummary), false);
            }
            catch (Exception e)
            {
                Debug.LogException(e);
                Notify("Cimaps", Txt.T("msg.exportFail", e), true);
            }
        }

        public static void Notify(string title, string msg, bool error)
        {
            Debug.Log("[Cimaps] " + msg);
            try
            {
                ExceptionPanel panel = UIView.library.ShowModal<ExceptionPanel>("ExceptionPanel");
                panel.SetMessage(title, msg, error);
            }
            catch (Exception) { }
        }
    }

    public class Hotkey : ThreadingExtensionBase
    {
        public override void OnUpdate(float realTimeDelta, float simulationTimeDelta)
        {
            if (!Loading.InGame) return;
            Sampler.Tick(realTimeDelta);
            bool ctrl = Input.GetKey(KeyCode.LeftControl) || Input.GetKey(KeyCode.RightControl);
            bool shift = Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift);
            if (ctrl && shift && Input.GetKeyDown(KeyCode.E))
                Loading.RunExport();
        }
    }

    /// <summary>Exporta ao salvar a cidade.</summary>
    public class SaveHook : SerializableDataExtensionBase
    {
        private static DateTime ultimo = DateTime.MinValue;

        /// <summary>Desligável: se o export no save der problema, dá para exportar só pelo botão/atalho.</summary>
        /// (Guardado em memória: OnSaveData pode rodar fora da thread principal, onde PlayerPrefs não pode ser usado.)
        private static int ativo = -1;
        public static bool Ativo
        {
            get { if (ativo < 0) ativo = PlayerPrefs.GetInt("ModernCSL.exportarNoSave", 1); return ativo == 1; }
            set { ativo = value ? 1 : 0; PlayerPrefs.SetInt("ModernCSL.exportarNoSave", ativo); PlayerPrefs.Save(); }
        }

        public override void OnSaveData()
        {
            if (!Loading.InGame || !Ativo) return;
            // o jogo pode chamar OnSaveData mais de uma vez no mesmo save: um export basta
            lock (typeof(SaveHook))
            {
                if ((DateTime.UtcNow - ultimo).TotalSeconds < 5) return;
                ultimo = DateTime.UtcNow;
            }
            try
            {
                string json = Exporter.Export(Mod.OutputDir);
                Debug.Log("[Cimaps] Exportado no save: " + json);
            }
            catch (Exception e) { Debug.LogException(e); }
        }
    }
}
