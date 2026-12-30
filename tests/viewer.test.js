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

test('unidades: métrico por padrão, imperial converte só o texto', () => {
  require('../viewer/js/config.js');
  const C = globalThis.Config;
  assert.equal(C.get('unidades'), 'metrico');
  assert.deepEqual([C.fmt('dist', 850), C.fmt('dist', 1500), C.fmt('curto', -0.2), C.fmt('area', 1000)], ['850 m', '1.5 km', '0 m', '1,000 m²']);
  assert.deepEqual(C.escala(0.05, 110), { px: 100, txt: '2 km' });
  C.set('unidades', 'imperial');
  assert.deepEqual([C.fmt('dist', 100), C.fmt('dist', 1609.344), C.fmt('longo', 804.672), C.fmt('area', 100)], ['328 ft', '1.0 mi', '0.5 mi', '1,076 ft²']);
  assert.equal(C.escala(0.05, 110).txt, '1 mi');
  assert.match(C.html('curto', 8), /data-u="curto" data-v="8">26 ft</);
  C.set('unidades', 'invalido'); assert.equal(C.get('unidades'), 'imperial');
  C.set('unidades', 'metrico');
});

test('idioma: a escolha nas configurações vale mais que o idioma enviado pelo jogo', () => {
  const abrir = (escolha, url) => { const g = { 'moderncsl:langEscolhido': escolha, 'moderncsl:lang': 'es' }, w = {};
    vm.runInNewContext(ler('js/i18n.js'), { window: w, URLSearchParams, location: { search: url }, navigator: { language: 'en-US' }, localStorage: { getItem: k => g[k] ?? null, setItem: (k, v) => { g[k] = v; } } });
    for (const l of ['pt', 'en', 'es']) w.I18N.add(l, {}); return w.I18N.lang; };
  assert.equal(abrir('pt', '?lang=en'), 'pt');
  assert.equal(abrir(null, '?lang=en'), 'en');
  assert.equal(abrir(null, ''), 'es');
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

// parser.js só precisa do navegador para desenhar; a leitura do arquivo roda aqui
const CSL = (() => { const w = {}; vm.runInNewContext(ler('js/parser.js'), { window: w, atob, Uint8Array, Float32Array, DataView }); return w.CSL; })();
const bin16 = v => Buffer.from(new Uint16Array(v).buffer).toString('base64');

test('DLC Campus: prédios aparecem; partes e decoração não ganham pino', () => {
  const c = (srv, name, prntb = '') => CSL.classificarBuilding({ srv, name, prntb });
  assert.deepEqual([...c('PlayerEducation', 'School of Law 01')].slice(0, 2), ['svc', 'edu']);
  assert.equal(c('PlayerEducation', 'School of Law 01')[4], false);
  assert.equal(c('PlayerEducation', 'School of Law 01 A', '21786')[4], true);
  assert.equal(c('PlayerEducation', 'University Fountain 01')[4], true);
  assert.equal(c('VarsitySports', 'Aquatics Center 01')[1], 'mon');
});

test('teleférico e canal têm tipo próprio; a ligação reta do teleférico fica fora', () => {
  assert.equal(CSL.classificarSeg('CableCar Path', 'CableCar Path')[0], 'cable');
  assert.equal(CSL.classificarSeg('CableCar Line', 'CableCar Line')[0], null);
  assert.equal(CSL.classificarSeg('Landscaping Canal', 'Canal2')[0], 'canal');
  assert.equal(CSL.classificarSeg('Metro Track', 'Metro Track Elevated 01')[0], 'metro');
  assert.equal(CSL.classificarSeg('Metro Track Tunnel', 'Metro Track')[0], null);
  assert.equal(CSL.classificarSeg('Airplane Runway', 'Airplane Taxiway')[0], 'pista');
});

test('cada prédio de transporte leva o seu modo, com nome e ícone', () => {
  const m = (sub, name, icls) => CSL.modoTransporte({ srv: 'PublicTransport', subsrv: 'PublicTransport' + sub, name, icls });
  const casos = [['metro', 'Metro'], ['train', 'Train'], ['tram', 'Tram'], ['monorail', 'Monorail'], ['bus', 'Bus'], ['trolleybus', 'Trolleybus'], ['taxi', 'Taxi'],
    ['ship', 'Ship', 'Harbor'], ['ferry', 'Ship', 'Ferry Depot'], ['ferry', 'Ship', 'Asset', 'Ferry Facility'], ['plane', 'Plane', 'Airport'], ['blimp', 'Plane', 'Blimp Depot'],
    ['helicopter', 'Plane', 'Helicopter Stop'], ['plane', 'Concourse'], ['cablecar', 'CableCar'], ['tours', 'Tours'], ['post', 'Post'], ['bus', 'Bus', 'FerryBusHub']];
  const app = ler('js/app.js'), icones = vm.runInNewContext('(' + /const ICON_MODO = (\{[^}]+\})/.exec(app)[1] + ')');
  const cx = {}; cx.window = cx; vm.runInNewContext(ler('js/vendor/icons.js'), cx);
  for (const [modo, ...a] of casos) {
    assert.equal(m(...a), modo, a.join(' '));
    assert.ok(cx.Icons.has(icones[modo]), `ícone de ${modo}`);
    for (const l of idiomas) assert.ok(cat[l]['mode.' + modo], `${l}: ${modo}`);
  }
  assert.equal(m('None'), null);
  assert.equal(CSL.modoTransporte({ srv: 'Education', subsrv: 'None' }), null);
});

test('nível do mar 0 é respeitado, e a água simulada é lida em metros', () => {
  const ler3 = m => CSL.fonteDoModern({ map: { terrain: { size: 3, u16le: bin16(Array(9).fill(6400)) }, nets: [], ...m } });
  assert.equal(ler3({ seaLevel: 0 }).sea, 0);
  assert.equal(ler3({}).sea, 190);
  assert.equal(ler3({ seaLevel: 0 }).agua, null);
  assert.equal(ler3({ seaLevel: 0, water: { size: 3, scale: 64, u16le: bin16([0, 0, 0, 0, 320, 0, 0, 0, 0]) } }).agua[4], 5);
});

test('a água do canal sai da grade, a do rio e a de fora do canal ficam', () => {
  const N = 1081, a = new Float32Array(N * N), at = (x, y) => (540 + y) * N + 540 + x;
  for (let y = -30; y <= 30; y++) for (let x = -10; x < 0; x++) a[at(x, y)] = 9;    // rio
  for (let y = -1; y <= 1; y++) for (let x = 0; x <= 30; x++) a[at(x, y)] = 9;      // canal
  const b = CSL.semCanais(a, N, [['canal', 48, 0, [-16, 0, 480, 0]]]);
  assert.equal(b[at(15, 0)], 0); assert.equal(b[at(15, 1)], 0);
  assert.equal(b[at(-1, 0)], 9); assert.equal(b[at(-5, 20)], 9);
  assert.equal(CSL.semCanais(a, N, []), a);
});

test('rio acima do nível do mar é água; terra seca abaixo dele, não', () => {
  const H = new Float32Array([50, 50, 40, 50, 50]), linha = a => { const h = new Float32Array(25), w = new Float32Array(25);
    for (let i = 0; i < 25; i++) { h[i] = H[i % 5]; w[i] = a[i % 5]; } return [h, w]; };
  const [h, w] = linha([0, 0, 5, 0, 0]);
  const e = CSL.alturaSobreAgua(h, 5, 0, w);
  assert.ok(e[12] < 0 && e[11] > 0 && e[10] > 0);
  assert.ok(CSL.alturaSobreAgua(h, 5, 190, w)[10] > 0);
  assert.ok(CSL.alturaSobreAgua(h, 5, 190, null)[10] < 0);
});

test('todo prédio aparece, menos peças do jogo e pedras', () => {
  const c = (srv, name, ai, m = {}) => CSL.classificarBuilding({ srv, subsrv: 'None', name, ai, ...m });
  const v = (...a) => [...c(...a).slice(0, 2)];
  assert.deepEqual(v('Beautification', '10thAnniversary Park', 'ParkAI'), ['park', null]);
  assert.deepEqual(v('Beautification', 'Decoration Concrete Parking Lot 02'), ['park', null]);
  assert.deepEqual(v('Beautification', '123456.Rock Garden_Data', 'ParkAI'), ['park', null]);
  assert.deepEqual(v('Beautification', 'Abandoned Lighthouse 01', 'DecorationBuildingAI'), ['park', null]);
  assert.deepEqual(v('Fishing', 'Fish Market', 'MarketAI'), ['in', null]);
  assert.deepEqual(v('Hotel', 'Ocean Resort', 'HotelAI'), ['svc', 'mon']);
  assert.deepEqual(v('Race', 'Race Stand', 'RaceStandAI'), ['svc', 'mon']);
  assert.deepEqual(v('Disaster', 'Radio Mast Short', 'RadioMastAI'), ['svc', 'svc']);
  assert.deepEqual(v('Road', 'Snowdump', 'SnowDumpAI'), ['svc', 'svc']);
  assert.deepEqual(v('TipoDeUmaDlcFutura', 'Prédio novo', 'NovaAI'), ['svc', 'svc']);
  for (const n of ['Caterpillar Museum', '1234567.Caterpillar_Data', '1234567.Pillars College_Data']) for (const ai of ['', 'MonumentAI']) assert.deepEqual(v('Monument', n, ai), ['svc', 'mon'], n);
  assert.equal(c('Disaster', 'Disaster Response Unit Backyard', 'DummyBuildingAI', { prntb: '7' })[4], true);
  for (const a of [['Road', 'RoundaboutL', 'IntersectionAI'], ['Road', 'RoundaboutL', '', { icls: 'Highway' }], ['Road', 'HighwayBridgePillar', 'BuildingAI'], ['Road', 'HighwayBridgePillar'], ['PublicTransport', '1234567.Concrete Pillar 2_Data'], ['Beautification', 'Wooden Footbridge Pillar 12'],
    ['Disaster', 'Radio Mast Tall - Wire Anchor', 'BuildingAI'], ['Beautification', 'Boulder 01', 'DecorationBuildingAI'], ['Beautification', 'Cave 01'],
    ['Beautification', 'Wildlife Spawn Point', 'WildlifeSpawnPointAI']]) assert.equal(c(...a)[0], null, a.join(' '));
});
