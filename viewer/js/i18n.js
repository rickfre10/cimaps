/* i18n do Cimaps.
 * - Catálogos por idioma em js/lang/<código>.js, registrados com I18N.add('<código>', { chave: 'texto', ... }).
 *   Para um idioma novo: copie js/lang/en.js, traduza os valores e inclua o <script> no index.html.
 * - No código: I18N.t('chave', { variavel: valor }) -> texto com {variavel} substituído.
 *   Chave ausente no idioma atual cai no inglês, e depois na própria chave.
 * - No HTML: data-i18n="chave" (texto), data-i18n-html, data-i18n-title, data-i18n-placeholder.
 * - Nomes gravados nos mapas (categorias e tipos de prédio são salvos em português na importação):
 *   I18N.label(texto) usa o bloco `labels` do catálogo (português -> idioma atual).
 * Idioma: escolha da pessoa nas configurações > ?lang= na URL (o mod manda o idioma do jogo) > último usado > navegador > inglês. */
(function (g) {
  'use strict';
  const CHAVE = 'moderncsl:lang', ESCOLHA = 'moderncsl:langEscolhido', PADRAO = 'en';
  const cat = {};
  let pedido = null, escolha = null;
  try {
    const q = (new URLSearchParams(location.search).get('lang') || '').toLowerCase();
    if (q) { pedido = q; localStorage.setItem(CHAVE, q); }
    if (!pedido) pedido = localStorage.getItem(CHAVE);
    escolha = localStorage.getItem(ESCOLHA);
  } catch (e) { /* sem localStorage */ }
  const nav = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''])
    .map(l => String(l).toLowerCase().split('-')[0]);

  const I = {
    lang: PADRAO, LOC: 'en-US',
    LOCALES: { pt: 'pt-BR', en: 'en-US', es: 'es-ES' },
    NOMES: { pt: 'Português', en: 'English', es: 'Español' },
    add(l, dict) { cat[l] = Object.assign(cat[l] || {}, dict); I._escolher(); },
    escolhido() { return cat[escolha] ? escolha : ''; },   // '' = automático
    idiomas() { return Object.keys(cat); },
    _escolher() {
      const ok = l => l && cat[l];
      I.lang = ok(escolha) ? escolha : ok(pedido) ? pedido : (nav.find(ok) || (cat[PADRAO] ? PADRAO : Object.keys(cat)[0] || PADRAO));
      I.LOC = I.LOCALES[I.lang] || I.lang;
    },
    t(k, v) {
      let s = (cat[I.lang] && cat[I.lang][k]) ?? (cat[PADRAO] && cat[PADRAO][k]) ?? k;
      if (v) s = s.replace(/\{(\w+)\}/g, (m, n) => v[n] != null ? v[n] : m);
      return s;
    },
    // "Residencial · baixa densidade · nível 2" -> "Residential · low density · level 2"
    label(s) {
      const L = cat[I.lang] && cat[I.lang].labels;
      if (!L || s == null || s === '') return s;
      if (L[s] != null) return L[s];
      if (s.includes(' · ')) return s.split(' · ').map(p => { if (L[p] != null) return L[p]; const m = /^nível (\d)$/.exec(p); return m ? I.t('label.level', { n: m[1] }) : p; }).join(' · ');
      return s;
    },
    num(n) { return Number(n).toLocaleString(I.LOC); },
    apply(root) {
      root = root || document;
      document.documentElement.lang = I.LOC;
      root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = I.t(el.dataset.i18n); });
      root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = I.t(el.dataset.i18nHtml); });
      root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = I.t(el.dataset.i18nTitle); });
      root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = I.t(el.dataset.i18nPlaceholder); });
      document.title = I.t('app.title');
    },
    trocar(l) {   // '' volta ao automático
      try { if (l) localStorage.setItem(ESCOLHA, l); else localStorage.removeItem(ESCOLHA); } catch (e) { /* */ }
      const u = new URL(location.href); u.searchParams.delete('lang');
      if (u.toString() === location.href) location.reload(); else location.replace(u.toString());
    },
  };
  g.I18N = I;
})(typeof window !== 'undefined' ? window : globalThis);
