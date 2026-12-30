// Testes do visualizador que não dependem do navegador. Uso: node --test "tests/*.test.js"
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const V = path.join(__dirname, '..', 'viewer');
const ler = f => fs.readFileSync(path.join(V, f), 'utf8');
const idiomas = fs.readdirSync(path.join(V, 'js/lang')).map(f => path.basename(f, '.js'));
const cat = {};
vm.runInNewContext(idiomas.map(l => ler(`js/lang/${l}.js`)).join('\n'), { I18N: { add: (l, d) => { cat[l] = d; } } });
const html = ler('index.html');
const vars = s => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();

test('catálogos: mesmas chaves e mesmas {variáveis} que o inglês', () => {
  for (const l of idiomas) {
    assert.ok(cat[l], `${l}.js precisa registrar o idioma "${l}"`);
    assert.ok(html.includes(`js/lang/${l}.js`), `${l}.js fora do index.html`);
    assert.deepEqual(Object.keys(cat.en).filter(k => k !== 'labels' && !(k in cat[l])), [], `chaves faltando em ${l}`);
    assert.deepEqual(Object.keys(cat[l]).filter(k => !(k in cat.en)), [], `chaves a mais em ${l}`);
    for (const k in cat.en) if (k !== 'labels') assert.equal(vars(cat[l][k]), vars(cat.en[k]), `${l}: ${k}`);
    if (l !== 'pt') assert.deepEqual(Object.keys(cat[l].labels).sort(), Object.keys(cat.en.labels).sort(), `labels de ${l}`);
  }
});

test('todo texto usado no código e no HTML existe no catálogo', () => {
  const usadas = [...html.matchAll(/data-i18n(?:-\w+)?="([^"]+)"/g)].map(m => m[1]);
  for (const f of ['app.js', 'parser.js', 'store.js']) for (const m of ler('js/' + f).matchAll(/\b(?:tx|I18N\.t)\('([^']+)'\s*[,)]/g)) usadas.push(m[1]);
  assert.ok(usadas.length > 100);
  assert.deepEqual([...new Set(usadas)].filter(k => !(k in cat.en)), []);
});

test('arquivos citados no index.html e no manifesto existem', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]).concat(JSON.parse(ler('manifest.webmanifest')).icons.map(i => i.src));
  for (const r of refs) assert.ok(fs.existsSync(path.join(V, r.split('?')[0])), r);
});

const Rotas = require('../viewer/js/rotas.js') && globalThis.Rotas;
// quadrado de 2 km: A(0,0) B(2000,0) C(2000,2000) D(0,2000); o lado A-B é mão única de A para B
const via = (p, faixas) => ['medium', 16, 0, p, -1, 0, faixas];
const quadra = [via([0, 0, 2000, 0], [2, 0]), via([2000, 0, 2000, 2000], [1, 1]), via([2000, 2000, 0, 2000], [1, 1]), via([0, 2000, 0, 0], [1, 1])];

test('rota de carro respeita a mão única; a pé, não', () => {
  const G = Rotas.build(quadra), a = { x: 100, y: 0 }, b = { x: 1900, y: 0 };
  const compr = (m, p, q) => Math.round(Rotas.route(G, m, p, q).metros);
  assert.equal(compr('car', a, b), 1800);
  assert.equal(compr('car', b, a), 6200);
  assert.equal(compr('walk', b, a), 1800);
});

test('números da linha: trecho mais cheio e lotação média', () => {
  require('../viewer/js/linhas.js');
  const lot = (passengers, capacity) => ({ lot: { passengers, capacity, occupancy: 100 * passengers / capacity, samples: 1 }, espera: 0 });
  const r = globalThis.Linhas.calc({ paradas: [[0, 0], [1, 0], [2, 0]], info: { veic: 2, alvo: 2, cap: 60, intervalo: 4 }, pinfo: [lot(10, 30), lot(30, 30), lot(5, 30)] });
  assert.equal(r.cheio, 1); assert.equal(r.usoMax, 100); assert.equal(r.uso, 50); assert.equal(r.lug, 30); assert.equal(r.capSemana, 120);
});

test('exports: nome do arquivo e ordem do mais novo para o mais antigo', () => {
  require('../viewer/js/pasta.js');
  const { lerNome, ordenar } = globalThis.Pasta;
  assert.deepEqual(lerNome('Vila_Nova _20261229_224737.moderncsl.json.gz'), { city: 'Vila_Nova ', quando: '20261229224737' });
  assert.equal(lerNome('Vila_20261229_224737.moderncsl.json.gz.ab12.tmp'), null);
  assert.equal(lerNome(undefined), null);
  const f = ['A_20250101_000000.moderncsl.json', 'B_20261229_100000.moderncsl.json.gz', 'A_20261229_090000.moderncsl.json.gz'].map(file => ({ file }));
  assert.deepEqual(ordenar(f).map(a => a.file[0] + a.file.slice(2, 6)), ['B2026', 'A2026', 'A2025']);
});
