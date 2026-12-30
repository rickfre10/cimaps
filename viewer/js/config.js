/* Preferências do visualizador (unidades e tema), guardadas no navegador. Carregado no <head>, para o tema valer antes do primeiro desenho.
 * Os dados do mapa e os arquivos exportados ficam sempre em metros: a conversão acontece só ao mostrar o texto. */
(function (g) {
  'use strict';
  const PE = 0.3048, MILHA = 1609.344;
  const OPCOES = { unidades: ['metrico', 'imperial'], tema: ['auto', 'claro', 'escuro'] };   // o primeiro é o padrão
  const val = {}, chave = k => 'moderncsl:' + k;
  for (const k in OPCOES) { let v = null; try { v = localStorage.getItem(chave(k)); } catch (e) { /* sem localStorage */ } val[k] = OPCOES[k].includes(v) ? v : OPCOES[k][0]; }

  const imp = () => val.unidades === 'imperial', loc = () => (g.I18N ? g.I18N.LOC : 'en-US');
  const int = v => (Math.round(v) || 0).toLocaleString(loc()), dec = v => v.toLocaleString(loc(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // cada formato recebe metros (ou m²) e devolve o texto na unidade escolhida
  const FORMATOS = {
    dist: m => imp() ? (m / PE < 1000 ? int(m / PE) + ' ft' : dec(m / MILHA) + ' mi') : m < 1000 ? int(m) + ' m' : dec(m / 1000) + ' km',
    longo: m => imp() ? dec(m / MILHA) + ' mi' : dec(m / 1000) + ' km',
    curto: m => imp() ? int(m / PE) + ' ft' : int(m) + ' m',
    area: m2 => imp() ? int(m2 / (PE * PE)) + ' ft²' : int(m2) + ' m²',
  };
  // barra de escala: o maior passo redondo que cabe em maxPx
  const PASSOS = {
    metrico: [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map(v => [v, v < 1000 ? v + ' m' : v / 1000 + ' km']),
    imperial: [20, 50, 100, 200, 500, 1000, 2000].map(v => [v * PE, v + ' ft']).concat([1, 2, 3].map(v => [v * MILHA, v + ' mi'])),
  };
  function escala(pxPorMetro, maxPx) {
    const ps = PASSOS[val.unidades]; let r = ps[0]; for (const p of ps) if (p[0] * pxPorMetro <= maxPx) r = p;
    return { px: r[0] * pxPorMetro, txt: r[1] };
  }

  const escuroSis = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  function aplicarTema() {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.tema = val.tema === 'auto' ? (escuroSis && escuroSis.matches ? 'escuro' : 'claro') : val.tema;
  }
  if (escuroSis && escuroSis.addEventListener) escuroSis.addEventListener('change', aplicarTema);
  aplicarTema();

  g.Config = {
    OPCOES, escala,
    get: k => val[k],
    set(k, v) { if (!OPCOES[k].includes(v)) return; val[k] = v; try { localStorage.setItem(chave(k), v); } catch (e) { /* */ } if (k === 'tema') aplicarTema(); },
    fmt: (tipo, v) => FORMATOS[tipo](v),
    // versão em HTML: guarda o valor original, para o texto aberto na tela mudar junto com a unidade
    html: (tipo, v) => `<span data-u="${tipo}" data-v="${+v}">${FORMATOS[tipo](+v)}</span>`,
    atualizar(raiz) { raiz.querySelectorAll('[data-u]').forEach(el => { el.textContent = FORMATOS[el.dataset.u](+el.dataset.v); }); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
