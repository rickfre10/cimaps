// Gera os PNGs do logo (botão do jogo, UnifiedUI e ícones do app). Uso: node icones/render.js [pasta do playwright-core]
const path = require('path'), fs = require('fs'), { chromium } = require(process.argv[2] || 'playwright-core');
const logo = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(__dirname, 'logo.svg')).toString('base64');
const APP = path.join(__dirname, '../viewer/icons');
// contorno branco: o pino escuro some em fundo escuro (menu do UnifiedUI, barra de tarefas)
const contorno = (n, e) => `<filter id="c" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="${e}"/><feGaussianBlur stdDeviation="${e * .25}"/><feComponentTransfer result="m"><feFuncA type="linear" slope="3" intercept="-.6"/></feComponentTransfer><feFlood flood-color="#fff"/><feComposite in2="m" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
const solto = (n, f, e) => { const m = n * f; return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}">${e ? contorno(n, e) : ''}<image href="${logo}" x="${m}" y="${m}" width="${n - 2 * m}" height="${n - 2 * m}"${e ? ' filter="url(#c)"' : ''}/></svg>`; };
// botão do jogo: fundo cinza com borda verde, como os botões do próprio jogo, e o logo colorido (contorno branco para o pino aparecer)
const redondo = (n, claro, escuro, aro) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 100 100">${contorno(100, 2.2)}<linearGradient id="g" x2="0" y2="1"><stop stop-color="${claro}"/><stop offset="1" stop-color="${escuro}"/></linearGradient><circle cx="50" cy="50" r="46" fill="url(#g)" stroke="#2c3236" stroke-width="7"/><circle cx="50" cy="50" r="45.5" fill="none" stroke="${aro}" stroke-width="4.5"/><image href="${logo}" x="19" y="15.500" width="62" height="62" filter="url(#c)"/></svg>`;
const SAIDAS = [
  [path.join(__dirname, 'botao.png'), 80, redondo(80, '#8b959b', '#5d666c', '#7ed957')],
  [path.join(__dirname, 'botao-hover.png'), 80, redondo(80, '#b3bdc3', '#838e95', '#a8f27f')],
  [path.join(__dirname, 'botao-press.png'), 80, redondo(80, '#555e64', '#40484d', '#5cb338')],
  [path.join(__dirname, 'uui.png'), 64, solto(64, .06, 2)],
  [path.join(APP, 'icon-32.png'), 32, solto(32, .03, 1)],
  [path.join(APP, 'icon-192.png'), 192, solto(192, .06, 5)],
  [path.join(APP, 'icon-512.png'), 512, solto(512, .06, 13)]];
(async () => {
  const br = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  await Promise.all(SAIDAS.map(async ([arq, n, svg]) => {
    const pg = await br.newPage({ viewport: { width: n, height: n } });
    await pg.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`, { waitUntil: 'load' }); await pg.waitForTimeout(200);
    await pg.screenshot({ path: arq, omitBackground: true }); }));
  // folha de conferência: tamanhos reais e ampliados, em fundos claro e escuro
  if (process.argv[3]) { const im = f => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`, pg = await br.newPage({ viewport: { width: 1000, height: 560 } });
    const fila = z => SAIDAS.map(([f, n]) => `<img src="${im(f)}" width="${z || Math.min(n, 130)}" style="margin:8px">`).join('');
    await pg.setContent(['#3d5a3a', '#2b2f36', '#fff'].map(c => `<div style="background:${c};padding:4px">${fila(40)}<br>${fila(100)}</div>`).join('')); await pg.screenshot({ path: process.argv[3] }); }
  await br.close();
})();
