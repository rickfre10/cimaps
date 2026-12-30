// Gera a capa 16:9 da galeria (capa-16x9.png). A quadrada, preview.png, vem do Canva e não é gerada aqui.
// Uso: node render.js [pasta do playwright-core]
const path = require('path'), { chromium } = require(process.argv[2] || 'playwright-core');
(async () => {
  const br = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const pg = await br.newPage({ viewport: { width: 1920, height: 1080 } });
  await pg.goto('file:///' + path.join(__dirname, 'capa.html').replace(/\\/g, '/'), { waitUntil: 'load' });
  await pg.waitForFunction(() => document.title === 'pronto', null, { timeout: 10000 });
  await pg.screenshot({ path: path.join(__dirname, 'capa-16x9.png') });
  await br.close();
})();
