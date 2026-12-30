using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using ColossalFramework.Plugins;
using ColossalFramework.UI;
using UnityEngine;

namespace ModernCSL
{
    /// <summary>Guarda só os últimos exports de cada cidade.</summary>
    public static class Limpeza
    {
        public const int Manter = 5;

        public static void Limpar(string dir, string safeCity)
        {
            try
            {
                Regex re = new Regex("^" + Regex.Escape(safeCity) + @"_\d{8}_\d{6}\.moderncsl\.(json|json\.gz|zip)$", RegexOptions.IgnoreCase);
                List<FileInfo> arqs = new List<FileInfo>();
                foreach (FileInfo f in new DirectoryInfo(dir).GetFiles("*.moderncsl.*"))
                    if (re.IsMatch(f.Name)) arqs.Add(f);
                // o nome traz a data/hora: ordem alfabética decrescente = mais novo primeiro
                arqs.Sort((a, b) => string.Compare(b.Name, a.Name, StringComparison.OrdinalIgnoreCase));
                for (int i = Manter; i < arqs.Count; i++)
                {
                    try { arqs[i].Delete(); } catch (Exception e) { Debug.LogWarning("[Cimaps] não apaguei " + arqs[i].Name + ": " + e.Message); }
                }
            }
            catch (Exception e) { Debug.LogException(e); }
        }
    }

    /// <summary>
    /// Servidor HTTP mínimo, só em 127.0.0.1: serve o visualizador (pasta viewer/ do mod) e os arquivos exportados,
    /// para o botão do jogo abrir o mapa no navegador sem internet nem configuração.
    /// </summary>
    public static class LocalServer
    {
        public const int PortaBase = 8746;
        public static int Porta;
        private static TcpListener listener;
        private static string viewerDir, dadosDir;

        public static bool Ativo { get { return listener != null; } }

        public static void Start()
        {
            if (listener != null) return;
            viewerDir = Path.Combine(ModPath(), "viewer");
            dadosDir = Mod.OutputDir;
            for (int p = PortaBase; p < PortaBase + 10; p++)
            {
                try
                {
                    TcpListener l = new TcpListener(IPAddress.Loopback, p);
                    l.Start();
                    listener = l; Porta = p;
                    break;
                }
                catch (SocketException) { }
            }
            if (listener == null) throw new Exception(Txt.T("msg.noPort", PortaBase, PortaBase + 9));
            Thread t = new Thread(Loop); t.IsBackground = true; t.Name = "ModernCSL HTTP"; t.Start();
            Debug.Log("[Cimaps] visualizador em http://127.0.0.1:" + Porta + "/ (pasta " + viewerDir + ")");
        }

        public static void Stop()
        {
            try { if (listener != null) listener.Stop(); } catch { }
            listener = null;
        }

        public static string ModPath()
        {
            foreach (PluginManager.PluginInfo p in PluginManager.instance.GetPluginsInfo())
                if (p.userModInstance is Mod) return p.modPath;
            return Path.Combine(ColossalFramework.IO.DataLocation.modsPath, "ModernCSL");
        }

        private static void Loop()
        {
            TcpListener l = listener;
            while (l != null && listener == l)
            {
                TcpClient c;
                try { c = l.AcceptTcpClient(); } catch { break; }
                ThreadPool.QueueUserWorkItem(delegate { Atender(c); });
            }
        }

        private static readonly Dictionary<string, string> Tipos = new Dictionary<string, string>
        {
            { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
            { ".json", "application/json" }, { ".svg", "image/svg+xml" }, { ".png", "image/png" }, { ".ico", "image/x-icon" }, { ".webmanifest", "application/manifest+json" }, { ".woff2", "font/woff2" },
            { ".gz", "application/gzip" }, { ".zip", "application/zip" }
        };

        private static void Atender(TcpClient c)
        {
            try
            {
                c.ReceiveTimeout = 10000; c.SendTimeout = 30000;
                using (NetworkStream ns = c.GetStream())
                {
                    string cab = LerCabecalho(ns);
                    if (cab == null) return;
                    string[] linhas = cab.Split(new[] { "\r\n" }, StringSplitOptions.None);
                    string[] req = linhas[0].Split(' ');
                    if (req.Length < 2) return;
                    string host = "";
                    foreach (string h in linhas) if (h.StartsWith("Host:", StringComparison.OrdinalIgnoreCase)) host = h.Substring(5).Trim();
                    // só aceita o próprio endereço (evita DNS rebinding de sites externos)
                    if (host != "127.0.0.1:" + Porta && host != "localhost:" + Porta) { Responder(ns, 403, "text/plain", Encoding.UTF8.GetBytes("forbidden")); return; }
                    if (req[0] != "GET" && req[0] != "HEAD") { Responder(ns, 405, "text/plain", Encoding.UTF8.GetBytes("method")); return; }
                    string caminho = req[1]; int q = caminho.IndexOf('?'); if (q >= 0) caminho = caminho.Substring(0, q);
                    caminho = Uri.UnescapeDataString(caminho);
                    bool head = req[0] == "HEAD";

                    if (caminho == "/mod/maps.json") { Responder(ns, 200, "application/json", Encoding.UTF8.GetBytes(Lista()), head); return; }
                    if (caminho == "/mod/info.json") { Responder(ns, 200, "application/json", Encoding.UTF8.GetBytes(new Json().Obj().Prop("folder", dadosDir).EndObj().ToString()), head); return; }
                    if (caminho.StartsWith("/mod/file/"))
                    {
                        string nome = caminho.Substring(10);
                        if (nome.IndexOfAny(new[] { '/', '\\', ':' }) >= 0 || nome.Contains("..") || !nome.Contains(".moderncsl.")) { Responder(ns, 404, "text/plain", Encoding.UTF8.GetBytes("404")); return; }
                        string f = Path.Combine(dadosDir, nome);
                        if (!File.Exists(f)) { Responder(ns, 404, "text/plain", Encoding.UTF8.GetBytes("404")); return; }
                        Responder(ns, 200, "application/octet-stream", File.ReadAllBytes(f), head); return;
                    }

                    if (caminho == "/" || caminho == "") caminho = "/index.html";
                    // ':' barra caminhos absolutos (/C:/...), que o Path.Combine aceitaria no lugar da pasta do visualizador
                    if (caminho.Contains("..") || caminho.IndexOfAny(new[] { '\\', ':' }) >= 0) { Responder(ns, 404, "text/plain", Encoding.UTF8.GetBytes("404")); return; }
                    string arq = Path.Combine(viewerDir, caminho.TrimStart('/').Replace('/', Path.DirectorySeparatorChar));
                    if (!File.Exists(arq)) { Responder(ns, 404, "text/plain", Encoding.UTF8.GetBytes("404")); return; }
                    string tipo; if (!Tipos.TryGetValue(Path.GetExtension(arq).ToLower(), out tipo)) tipo = "application/octet-stream";
                    Responder(ns, 200, tipo, File.ReadAllBytes(arq), head);
                }
            }
            catch (Exception) { }
            finally { try { c.Close(); } catch { } }
        }

        private static string LerCabecalho(NetworkStream ns)
        {
            byte[] buf = new byte[1]; StringBuilder sb = new StringBuilder();
            while (sb.Length < 16384)
            {
                int n = ns.Read(buf, 0, 1); if (n <= 0) return null;
                sb.Append((char)buf[0]);
                if (sb.Length >= 4 && sb[sb.Length - 1] == '\n' && sb[sb.Length - 2] == '\r' && sb[sb.Length - 3] == '\n' && sb[sb.Length - 4] == '\r')
                    return sb.ToString(0, sb.Length - 4);
            }
            return null;
        }

        private static void Responder(NetworkStream ns, int cod, string tipo, byte[] corpo) { Responder(ns, cod, tipo, corpo, false); }
        private static void Responder(NetworkStream ns, int cod, string tipo, byte[] corpo, bool head)
        {
            string st = cod == 200 ? "OK" : cod == 403 ? "Forbidden" : cod == 405 ? "Method Not Allowed" : "Not Found";
            string h = "HTTP/1.1 " + cod + " " + st + "\r\nContent-Type: " + tipo + "\r\nContent-Length: " + corpo.Length
                + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
            byte[] hb = Encoding.ASCII.GetBytes(h);
            ns.Write(hb, 0, hb.Length);
            if (!head) ns.Write(corpo, 0, corpo.Length);
            ns.Flush();
        }

        // [{file, city, time, size}] dos exports (.moderncsl.json / .json.gz), mais novo primeiro
        private static string Lista()
        {
            Regex re = new Regex(@"^(.*)_(\d{8})_(\d{6})\.moderncsl\.json(\.gz)?$");
            List<FileInfo> arqs = new List<FileInfo>();
            if (Directory.Exists(dadosDir))
                foreach (FileInfo f in new DirectoryInfo(dadosDir).GetFiles("*.moderncsl.json*"))
                    if (re.IsMatch(f.Name)) arqs.Add(f);
            arqs.Sort((a, b) => string.Compare(re.Match(b.Name).Groups[2].Value + re.Match(b.Name).Groups[3].Value,
                                               re.Match(a.Name).Groups[2].Value + re.Match(a.Name).Groups[3].Value, StringComparison.Ordinal));
            Json j = new Json();
            j.Arr();
            foreach (FileInfo f in arqs)
            {
                Match m = re.Match(f.Name);
                string d = m.Groups[2].Value, t = m.Groups[3].Value;
                j.Obj().Prop("file", f.Name).Prop("city", m.Groups[1].Value)
                 .Prop("time", d.Substring(0, 4) + "-" + d.Substring(4, 2) + "-" + d.Substring(6, 2) + "T" + t.Substring(0, 2) + ":" + t.Substring(2, 2) + ":" + t.Substring(4, 2))
                 .Prop("size", f.Length).EndObj();
            }
            j.EndArr();
            return j.ToString();
        }
    }

    /// <summary>
    /// Botão redondo do mapa (mesmo estilo dos ícones dos outros mods). Se o UnifiedUI estiver
    /// disponível (o mod ou a biblioteca embutida em outros mods) e a opção ligada, o botão entra no menu dele.
    /// </summary>
    public static class BotaoMapa
    {
        private static UIButton botao;
        private static object botaoUui;
        private static UITextureAtlas atlas;

        public static bool UsarUui
        {
            get { return PlayerPrefs.GetInt("ModernCSL.usarUUI", 1) == 1; }
            set { PlayerPrefs.SetInt("ModernCSL.usarUUI", value ? 1 : 0); PlayerPrefs.Save(); }
        }

        public static void Criar()
        {
            Remover();
            if (UsarUui)
            {
                try { botaoUui = Uui.Registrar(Icone("uui.png")); }
                catch (Exception e) { Debug.Log("Cimaps: UnifiedUI indisponível (" + e.GetType().Name + ")"); botaoUui = null; }
                if (botaoUui != null) return;
            }
            try { CriarProprio(); }
            catch (Exception e) { Debug.LogException(e); }
        }

        private static void CriarProprio()
        {
            UIView v = UIView.GetAView();
            botao = (UIButton)v.AddUIComponent(typeof(UIButton));
            botao.name = "ModernCSLMapa";
            botao.atlas = Atlas();
            botao.normalBgSprite = "MCMapa"; botao.hoveredBgSprite = "MCMapaHover";
            botao.pressedBgSprite = "MCMapaPress"; botao.focusedBgSprite = "MCMapa";
            botao.width = 40; botao.height = 40;
            botao.tooltip = Txt.T("btn.tooltip");
            botao.absolutePosition = Arrasto.Limitar(v, botao, new Vector2(PlayerPrefs.GetFloat("ModernCSL.botaoX", 10f), PlayerPrefs.GetFloat("ModernCSL.botaoY", 120f)));
            botao.eventClick += delegate (UIComponent c, UIMouseEventParameter p) { c.Unfocus(); if (!Arrasto.Recente && (p.buttons & UIMouseButton.Left) != 0) Loading.AbrirMapa(); };
            botao.gameObject.AddComponent<Arrasto>();
        }

        public static void Remover()
        {
            if (botao != null) { UnityEngine.Object.Destroy(botao.gameObject); botao = null; }
            if (botaoUui != null)
            {
                try { Uui.Remover(botaoUui); } catch (Exception e) { Debug.LogException(e); }
                botaoUui = null;
            }
        }

        private static UITextureAtlas Atlas()
        {
            if (atlas != null) return atlas;
            Texture2D[] t = { Icone("botao.png"), Icone("botao-hover.png"), Icone("botao-press.png") };
            t[0].name = "MCMapa"; t[1].name = "MCMapaHover"; t[2].name = "MCMapaPress";
            atlas = ScriptableObject.CreateInstance<UITextureAtlas>();
            atlas.name = "ModernCSLAtlas";
            Material m = UnityEngine.Object.Instantiate(UIView.GetAView().defaultAtlas.material);
            m.mainTexture = new Texture2D(1, 1, TextureFormat.ARGB32, false);
            atlas.material = m;
            atlas.AddTextures(t);
            return atlas;
        }

        /// <summary>PNG embutido na DLL (pasta icones/, gerados do logo.svg por icones/render.js; ver build.ps1).</summary>
        private static Texture2D Icone(string nome)
        {
            using (Stream st = typeof(BotaoMapa).Assembly.GetManifestResourceStream(nome))
            {
                if (st == null) throw new FileNotFoundException("Ícone ausente na DLL: " + nome);
                byte[] b = new byte[st.Length]; int lido = 0, k;
                while (lido < b.Length && (k = st.Read(b, lido, b.Length - lido)) > 0) lido += k;
                Texture2D tex = new Texture2D(2, 2, TextureFormat.ARGB32, false);
                tex.LoadImage(b);
                tex.filterMode = FilterMode.Bilinear; tex.wrapMode = TextureWrapMode.Clamp;
                return tex;
            }
        }
    }

    /// <summary>
    /// Arrasta o botão com o esquerdo ou o direito. Lê o mouse direto a cada quadro, sem depender dos eventos
    /// da interface do jogo. Movimento curto conta como clique.
    /// </summary>
    public class Arrasto : MonoBehaviour
    {
        private const float Folga = 5f;
        private static int fim = -100;
        private static bool movendo;
        private UIComponent alvo;
        private int tecla = -1;
        private Vector2 inicio, desvio;

        /// <summary>true durante o arrasto e logo depois de soltar (o clique dessa soltura não deve abrir o mapa).</summary>
        public static bool Recente { get { return movendo || Time.frameCount - fim <= 2; } }

        private static Vector2 Mouse(UIView v) { return v.ScreenPointToGUI((Vector2)Input.mousePosition / v.inputScale); }

        public void Awake() { alvo = GetComponent<UIComponent>(); movendo = false; }
        public void OnDestroy() { movendo = false; }

        public void Update()
        {
            if (alvo == null) return;
            UIView v = alvo.GetUIView(); if (v == null) return;
            if (tecla < 0)
            {
                int t = Input.GetMouseButtonDown(0) ? 0 : Input.GetMouseButtonDown(1) ? 1 : -1;
                if (t < 0 || !alvo.isVisible || !alvo.containsMouse) return;
                tecla = t; inicio = Mouse(v); desvio = (Vector2)alvo.absolutePosition - inicio;
                return;
            }
            Vector2 m = Mouse(v);
            if (Input.GetMouseButton(tecla))
            {
                if (!movendo && (m - inicio).magnitude > Folga) { movendo = true; if (alvo.tooltipBox != null) alvo.tooltipBox.Hide(); }
                if (movendo) alvo.absolutePosition = Limitar(v, alvo, m + desvio);
                return;
            }
            tecla = -1;
            if (!movendo) return;
            movendo = false; fim = Time.frameCount;
            PlayerPrefs.SetFloat("ModernCSL.botaoX", alvo.absolutePosition.x); PlayerPrefs.SetFloat("ModernCSL.botaoY", alvo.absolutePosition.y); PlayerPrefs.Save();
        }

        /// <summary>Mantém o botão inteiro dentro da tela.</summary>
        public static Vector3 Limitar(UIView v, UIComponent c, Vector2 p)
        {
            Vector2 tela = v.GetScreenResolution();
            return new Vector3(Mathf.Round(Mathf.Clamp(p.x, 0f, tela.x - c.width)), Mathf.Round(Mathf.Clamp(p.y, 0f, tela.y - c.height)));
        }
    }

    /// <summary>Integração com o UnifiedUI, isolada para que a falta da DLL não quebre o resto.</summary>
    internal static class Uui
    {
        public static object Registrar(Texture2D icone)
        {
            UnifiedUI.Helpers.UUICustomButton b = null;
            b = UnifiedUI.Helpers.UUIHelpers.RegisterCustomButton(
                "ModernCSLMapa", null,
                Txt.T("btn.uuiTooltip"),
                icone,
                delegate (bool ligado)
                {
                    if (!ligado) return;
                    Loading.AbrirMapa();
                    if (b != null) b.IsPressed = false; // é uma ação, não uma ferramenta: solta o botão
                },
                null, null);
            return b;
        }

        public static void Remover(object o)
        {
            UnifiedUI.Helpers.UUICustomButton b = o as UnifiedUI.Helpers.UUICustomButton;
            if (b != null) b.Release();
        }
    }
}
