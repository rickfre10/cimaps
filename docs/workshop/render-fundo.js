// Gera o fundo da capa (só o mapa, sem cartão) em PNG 2x e SVG. Uso: node render-fundo.js [pasta do playwright-core]
const path = require('path'), fs = require('fs'), { chromium } = require(process.argv[2] || 'playwright-core');
(async () => {
  const br = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  await Promise.all([[1920, 1080, '', 'fundo-16x9'], [1024, 1024, '&x=200&y=-125&vw=1330&bx=1400&by=1105' + '&rota=[[-2,-5],[-1,-5],[-1,-3],[3,-3],[3,-1]]&bairros=' + encodeURIComponent('[[425,72,"WESTSIDE"],[905,440,"DOWNTOWN"],[668,1022,"SOUTH END"]]'), 'fundo-quadrado']].map(async ([w, h, q, nome]) => {
    const pg = await br.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); const erros = []; pg.on('pageerror', e => erros.push(e.message));
    await pg.goto('file:///' + path.join(__dirname, 'fundo.html').replace(/\\/g, '/') + `?w=${w}&h=${h}${q}`);
    try { await pg.waitForFunction(() => document.title === 'pronto', null, { timeout: 8000 }); } catch (e) { erros.push('não terminou'); }
    await pg.screenshot({ path: path.join(__dirname, nome + '.png') });
    fs.writeFileSync(path.join(__dirname, nome + '.svg'), await pg.evaluate(() => { const s = document.getElementById('mapa'); return s ? new XMLSerializer().serializeToString(s) : ''; }));
    console.log(nome, erros);
  }));
  await br.close();
})();
