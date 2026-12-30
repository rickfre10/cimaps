using System;
using System.Collections.Generic;
using ColossalFramework.Globalization;

namespace ModernCSL
{
    /// <summary>
    /// i18n do mod: um catálogo por idioma (código do jogo: "pt", "en", "de"...), T("chave", args) com {0}, {1}...
    /// Chave ausente no idioma do jogo cai no inglês. Para um idioma novo, acrescente um catálogo em Catalogos.
    /// </summary>
    public static class Txt
    {
        private static readonly Dictionary<string, Dictionary<string, string>> Catalogos = new Dictionary<string, Dictionary<string, string>>
        {
            { "en", new Dictionary<string, string> {
                { "mod.description", "Exports the city (map, transit lines, traffic and trips) and opens the map in your browser. Shortcut: Ctrl+Shift+E." },
                { "opt.seconds", "{0} seconds" }, { "opt.minute", "{0} minute" },
                { "opt.interval", "Sampling interval (queues, crowding, traffic, trips)" },
                { "opt.exportOnSave", "Export automatically when saving the city" },
                { "opt.uui", "Map button inside UnifiedUI (when installed)" },
                { "opt.overlay", "Open the map inside the game (Steam overlay browser)" },
                { "opt.openMap", "Open map in browser (exports the open city first)" },
                { "opt.exportNow", "Export now (a city must be open)" },
                { "opt.openFolder", "Open export folder" },
                { "msg.noViewer", "The viewer is missing from the mod folder ({0}\\viewer). Reinstall the mod." },
                { "msg.openFail", "Could not open the map:\n{0}" },
                { "msg.noPort", "No free port between {0} and {1}. Close other programs and try again." },
                { "msg.openCity", "Open a city before exporting." },
                { "msg.exported", "Exported:\n{0}\n\n{1}\n\nOpen it in Cimaps with the map button, or drag this file into the app." },
                { "msg.exportFail", "Export failed:\n{0}" },
                { "sum.counts", "{0} lines, {1} buildings, {2} segments" }, { "sum.samples", "Samples collected: {0}" },
                { "sum.errors", "ERRORS: {0} (see the \"errors\" field in the JSON)" },
                { "btn.tooltip", "Cimaps: exports the city and opens the map in your browser.\nDrag to move this button." },
                { "btn.uuiTooltip", "Cimaps: export the city and open the map in your browser" },
            } },
            { "pt", new Dictionary<string, string> {
                { "mod.description", "Exporta a cidade (mapa, linhas, trânsito e viagens) e abre o mapa no navegador. Atalho: Ctrl+Shift+E." },
                { "opt.seconds", "{0} segundos" }, { "opt.minute", "{0} minuto" },
                { "opt.interval", "Intervalo entre amostras (filas, lotação, trânsito, viagens)" },
                { "opt.exportOnSave", "Exportar automaticamente ao salvar a cidade" },
                { "opt.uui", "Botão do mapa dentro do UnifiedUI (quando instalado)" },
                { "opt.overlay", "Abrir o mapa dentro do jogo (navegador do overlay da Steam)" },
                { "opt.openMap", "Abrir mapa no navegador (exporta a cidade aberta antes)" },
                { "opt.exportNow", "Exportar agora (precisa estar com a cidade aberta)" },
                { "opt.openFolder", "Abrir pasta de exportação" },
                { "msg.noViewer", "O visualizador não está na pasta do mod ({0}\\viewer). Reinstale o mod." },
                { "msg.openFail", "Não consegui abrir o mapa:\n{0}" },
                { "msg.noPort", "Nenhuma porta livre entre {0} e {1}. Feche outros programas e tente de novo." },
                { "msg.openCity", "Abra uma cidade antes de exportar." },
                { "msg.exported", "Exportado:\n{0}\n\n{1}\n\nAbra no Cimaps pelo botão do mapa, ou arraste este arquivo para o app." },
                { "msg.exportFail", "Falha ao exportar:\n{0}" },
                { "sum.counts", "{0} linhas, {1} prédios, {2} segmentos" }, { "sum.samples", "Amostras coletadas: {0}" },
                { "sum.errors", "ERROS: {0} (ver campo \"errors\" no JSON)" },
                { "btn.tooltip", "Cimaps: exporta a cidade e abre o mapa no navegador.\nArraste para mudar de lugar." },
                { "btn.uuiTooltip", "Cimaps: exporta a cidade e abre o mapa no navegador" },
            } },
            { "es", new Dictionary<string, string> {
                { "mod.description", "Exporta la ciudad (mapa, líneas, tráfico y viajes) y abre el mapa en el navegador. Atajo: Ctrl+Shift+E." },
                { "opt.seconds", "{0} segundos" }, { "opt.minute", "{0} minuto" },
                { "opt.interval", "Intervalo entre muestras (colas, ocupación, tráfico, viajes)" },
                { "opt.exportOnSave", "Exportar automáticamente al guardar la ciudad" },
                { "opt.uui", "Botón del mapa dentro de UnifiedUI (si está instalado)" },
                { "opt.overlay", "Abrir el mapa dentro del juego (navegador del overlay de Steam)" },
                { "opt.openMap", "Abrir el mapa en el navegador (antes exporta la ciudad abierta)" },
                { "opt.exportNow", "Exportar ahora (debe haber una ciudad abierta)" },
                { "opt.openFolder", "Abrir carpeta de exportación" },
                { "msg.noViewer", "El visor no está en la carpeta del mod ({0}\\viewer). Reinstala el mod." },
                { "msg.openFail", "No se pudo abrir el mapa:\n{0}" },
                { "msg.noPort", "No hay ningún puerto libre entre {0} y {1}. Cierra otros programas e inténtalo de nuevo." },
                { "msg.openCity", "Abre una ciudad antes de exportar." },
                { "msg.exported", "Exportado:\n{0}\n\n{1}\n\nÁbrelo en Cimaps con el botón del mapa o arrastra este archivo a la aplicación." },
                { "msg.exportFail", "Error al exportar:\n{0}" },
                { "sum.counts", "{0} líneas, {1} edificios, {2} segmentos" }, { "sum.samples", "Muestras recogidas: {0}" },
                { "sum.errors", "ERRORES: {0} (consulta el campo \"errors\" del JSON)" },
                { "btn.tooltip", "Cimaps: exporta la ciudad y abre el mapa en el navegador.\nArrastra para mover este botón." },
                { "btn.uuiTooltip", "Cimaps: exporta la ciudad y abre el mapa en el navegador" },
            } },
        };

        /// <summary>Código do idioma do jogo ("pt", "en", "de"...); "en" se não der para ler.</summary>
        public static string Idioma
        {
            get
            {
                try
                {
                    string l = LocaleManager.exists ? LocaleManager.instance.language : null;
                    if (string.IsNullOrEmpty(l)) return "en";
                    l = l.ToLowerInvariant(); int i = l.IndexOfAny(new[] { '-', '_' });
                    return i > 0 ? l.Substring(0, i) : l;
                }
                catch (Exception) { return "en"; }
            }
        }

        public static string T(string chave, params object[] args)
        {
            Dictionary<string, string> c; string s;
            if (!(Catalogos.TryGetValue(Idioma, out c) && c.TryGetValue(chave, out s)) && !Catalogos["en"].TryGetValue(chave, out s)) s = chave;
            if (args == null || args.Length == 0) return s;
            try { return string.Format(s, args); } catch (FormatException) { return s; }
        }
    }
}
