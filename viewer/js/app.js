/* Cimaps — biblioteca + visualizador de mapas do Cities: Skylines. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LAST = 'spmaps:ultimo';   // nome antigo, mantido de propósito (ver store.js)
  const ICON_CAT = { edu: 'graduation-cap', hea: 'cross', fire: 'flame', pol: 'shield', gar: 'trash-2', fun: 'flower-2', wat: 'droplet', ene: 'zap', trn: 'bus', mon: 'landmark', svc: 'building-2' };
  const ICON_MODO = { metro: 'train-front', train: 'train-front', monorail: 'train-front', tram: 'tram-front', bus: 'bus', trolleybus: 'bus', tours: 'bus', taxi: 'car-taxi-front',
    ship: 'ship', ferry: 'ship', plane: 'plane', blimp: 'plane', helicopter: 'helicopter', cablecar: 'cable-car', post: 'mail' };
  const iconeTipo = l => ICON_MODO[String(l.tipo).toLowerCase()] || 'train-front';
  const iconePoi = p => ICON_MODO[p[6]] || ICON_CAT[p[0]] || 'building-2';   // p[6] = modo de transporte (metrô, trem...)
  const nomeModo = m => { const s = tx('mode.' + m); return s[0].toUpperCase() + s.slice(1); };
  const PRIO = ['hea', 'edu', 'pol', 'fire', 'trn', 'mon', 'fun', 'wat', 'gar', 'svc', 'ene'];
  const ic = (n, o) => Icons.svg(n, o);
  const tx = I18N.t, lbl = I18N.label, LOC = I18N.LOC;
  I18N.apply(document);
  const dotIcon = g => Icons.has(g) ? ic(g, { size: 13, color: '#fff' }) : esc(g);
  Icons.hydrate(document);

  // bandeiras simplificadas em SVG: o Windows não desenha os emojis de bandeira
  const bandeira = d => `<svg class="ic flag" viewBox="0 0 60 42" width="21" height="15" aria-hidden="true">${d}</svg>`;
  const BANDEIRAS = {
    pt: bandeira('<rect width="60" height="42" rx="5" fill="#009c3b"/><path d="M6 21 30 5l24 16-24 16Z" fill="#ffdf00"/><circle cx="30" cy="21" r="9.5" fill="#002776"/><path d="M20.9 18.7q9.5-2.5 18.5 4" fill="none" stroke="#fff" stroke-width="2"/>'),
    en: bandeira('<rect width="60" height="42" fill="#012169"/><path d="M0 0 60 42M60 0 0 42" stroke="#fff" stroke-width="9"/><path d="M0 0 60 42M60 0 0 42" stroke="#c8102e" stroke-width="3.5"/><path d="M30 0V42M0 21H60" stroke="#fff" stroke-width="14"/><path d="M30 0V42M0 21H60" stroke="#c8102e" stroke-width="8"/>'),
    es: bandeira('<rect width="60" height="42" fill="#aa151b"/><rect y="10.5" width="60" height="21" fill="#f1bf00"/><path d="M13 16h9v7a4.5 4.5 0 0 1-9 0Z" fill="#aa151b"/>'),
  };

  /* =============================== estado do mapa =============================== */
  let D = null, imgs = {}, urls = [], curId = null;
  let WORLD = 17280, HALF = WORLD / 2;
  const cvs = $('map'), ctx = cvs.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  const view = { cx: 0, cy: 0, s: 0.05 };
  let base = 'terreno', dirty = true, sel = null, anim = null, groupList = [], labelRoads = [];
  const layers = { predios: true, vias: true, trilhos: true, linhas: true, pois: true, energia: false, rotulos: false, nomes: true, ruas: true, distritos: true, lotacao: false, transito: false, semaforos: false, desejos: false };
  let corModo = 'tipo';   // cor dos edifícios: tipo | mor (moradores) | emp (empregos) — os dois últimos exigem dados do mod
  let lineOn = {}, poiOn = {};
  const BCOL = { rl: '#f6d9bd', rh: '#eeb08e', cl: '#a9c8ef', ch: '#7fa9e6', of: '#8e9fe0', in: '#c7b8da', oil: '#b8a79c', ore: '#a9a49a', park: '#b6e29b' };
  const catColor = k => BCOL[k] || (D.cats[k] && D.cats[k][1]) || '#999';
  const KIND_PT = new Proxy({}, { get: (o, k) => ['hwy', 'large', 'medium', 'small', 'gravel', 'ped', 'calc', 'busv', 'quay', 'canal', 'pista'].includes(k) ? tx('road.' + k) : undefined });

  /* =============================== telas =============================== */
  function mostrar(tela) {
    $('library').hidden = tela !== 'lib';
    $('mapview').hidden = tela !== 'map';
    if (tela === 'map') { resize(); }
  }

  /* =============================== biblioteca =============================== */
  const fmtData = t => new Date(t).toLocaleDateString(LOC, { day: '2-digit', month: 'short', year: 'numeric' });
  async function renderBiblioteca() {
    const lista = await Store.listar();
    $('empty').hidden = lista.length > 0;
    const grid = $('grid'); grid.innerHTML = '';
    for (const m of lista) {
      const el = document.createElement('div'); el.className = 'card mapcard';
      const url = m.thumb ? URL.createObjectURL(m.thumb) : '';
      el.innerHTML = `<div class="th" style="background-image:url('${url}')"></div>
        <div class="bd"><h3>${esc(m.nome)}</h3>
        <p>${tx('lib.card.stats', { roads: m.stats.vias.toLocaleString(LOC), buildings: m.stats.edificios.toLocaleString(LOC), lines: m.stats.linhas })}</p>
        <p>${m.stats.ruasNomeadas ? tx('lib.card.streets', { n: m.stats.ruasNomeadas }) : tx('lib.card.noStreets')} · ${tx('lib.card.saved', { date: fmtData(m.criado) })}</p>${m.stats.mod ? '<p>' + tx('lib.card.mod') + '</p>' : ''}${m.jogo ? '<p class="mut">' + tx('lib.card.game') + '</p>' : ''}</div>
        <div class="ac"><button class="btn primary" data-a="abrir">${tx('lib.open')}</button><button class="btn" data-a="ren">${ic('pencil', { size: 14 })} ${tx('lib.rename')}</button><button class="btn danger" data-a="del">${ic('trash-2', { size: 14 })} ${tx('lib.delete')}</button></div>`;
      el.addEventListener('click', async e => {
        const a = e.target.dataset.a;
        if (a === 'ren') { e.stopPropagation(); const n = prompt(tx('lib.rename.prompt'), m.nome); if (n && n.trim()) { try { await Store.renomear(m.id, n.trim()); } catch (er) { alert(er.message); } renderBiblioteca(); } }
        else if (a === 'del') { e.stopPropagation(); if (confirm(tx('lib.delete.confirm', { name: m.nome }))) { try { await Store.excluir(m.id); } catch (er) { alert(er.message); return; } if (localStorage.getItem(LAST) === m.id) localStorage.removeItem(LAST); renderBiblioteca(); } }
        else abrirMapa(m.id);
      });
      grid.append(el);
    }
  }
  function irBiblioteca() { history.replaceState(null, '', '#/biblioteca'); mostrar('lib'); renderBiblioteca(); }

  /* =============================== apoio ao mod =============================== */
  const APOIO = { steam: 'https://steamcommunity.com/sharedfiles/filedetails/?id=3864874473',
    doar: [['sup.kofi', 'https://ko-fi.com/rickfre', ic('globe', { size: 17, color: 'var(--marca-tx)' })], ['sup.mp', 'https://link.mercadopago.com.br/rickfre', BANDEIRAS.pt]] };
  { const FECHADO = 'moderncsl:apoioFechado';
    let fechado = false; try { fechado = localStorage.getItem(FECHADO) === '1'; } catch (e) { /* sem localStorage */ }
    const ver = f => { $('apoio').hidden = f; $('apoioBtn').hidden = !f; try { localStorage.setItem(FECHADO, f ? '1' : '0'); } catch (e) { /* */ } };
    $('apoioSteam').href = APOIO.steam; $('apoioX').onclick = () => ver(true); $('apoioBtn').onclick = () => ver(false); ver(fechado);
    $('doar').innerHTML = APOIO.doar.map(([k, u, simbolo]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">${simbolo} ${tx(k)}</a>`).join('');
  }

  /* =============================== importação =============================== */
  // aceita o .cslmap, o .moderncsl.json do mod, ou os dois juntos
  async function importar(files, idAlvo) {
    files = Array.from(files || []).filter(Boolean); if (!files.length) return;
    const ov = $('importOv'); ov.hidden = false; $('impErr').hidden = true; $('impClose').hidden = true;
    try {   // pacote .zip do mod (ou feito à mão): abre e usa o que tiver dentro
      const zips = files.filter(f => /\.zip$/i.test(f.name));
      for (const z of zips) files = files.filter(f => f !== z).concat(await CSL.abrirZip(z));
    } catch (err) { $('impTitle').textContent = tx('imp.fail'); $('impMsg').textContent = ''; $('impErr').hidden = false; $('impErr').textContent = err.message; $('impClose').hidden = false; return; }
    const ehJson = f => /\.json(\.gz)?$/i.test(f.name);
    const fj = files.find(ehJson), fc = files.find(f => !ehJson(f) && (/\.cslmap(\.gz)?$/i.test(f.name) || /\.gz$/i.test(f.name)));
    if (!fj && !fc) { $('impTitle').textContent = tx('imp.fail'); $('impMsg').textContent = ''; $('impErr').hidden = false; $('impErr').textContent = tx('imp.noFiles'); $('impClose').hidden = false; return; }
    $('impTitle').textContent = fc ? tx('imp.title') : tx('imp.addData'); $('impBar').style.width = '0'; $('impMsg').textContent = tx('imp.reading');
    try {
      const mod = fj ? CSL.lerModern(await CSL.lerTexto(fj)) : null;
      const prog = (p, msg) => { $('impBar').style.width = Math.round(p * 100) + '%'; $('impMsg').textContent = msg; };
      // só o .json: com a seção "map" (Cimaps v3+) é um mapa completo; sem ela, só dados por cima do mapa salvo
      if (!fc && !mod.map) { await aplicarModern(mod, idAlvo); return; }
      $('impTitle').textContent = tx('imp.title');
      const r = fc ? await CSL.converter(fc, prog) : await CSL.converterModern(mod, prog);
      if (fc && mod) { $('impMsg').textContent = tx('imp.merging'); CSL.mesclarModern(r.dados, mod); r.stats.mod = true; }
      $('impTitle').textContent = tx('imp.toBrowser');
      $('impMsg').textContent = tx('imp.saving');
      const id = 'm' + Date.now().toString(36); let nome = r.cidade;
      const igual = (await Store.listar()).find(m => m.cidade === r.cidade);
      let apagar = null;
      if (igual && confirm(tx('imp.replace', { city: r.cidade }))) { apagar = igual.id; nome = igual.nome; }
      else if (igual) nome = r.cidade + ' (' + fmtData(Date.now()) + ')';
      await Store.salvar(id, { nome, cidade: r.cidade, gerado: r.gerado, criado: Date.now(), stats: r.stats, thumb: r.thumb },
        { dados: r.dados, terreno: r.terreno, claro: r.claro });
      if (apagar) { try { await Store.excluir(apagar); } catch (e) { /* mantém o antigo */ } }
      ov.hidden = true;
      abrirMapa(id);
    } catch (err) {
      console.error(err);
      $('impTitle').textContent = tx('imp.fail');
      $('impMsg').textContent = ''; $('impErr').hidden = false; $('impErr').textContent = err.message || String(err);
      $('impClose').hidden = false;
    }
  }
  // só o .json: aplica no mapa salvo (o aberto ou o da mesma cidade) e salva como nova versão
  async function aplicarModern(mod, idAlvo) {
    const lista = await Store.listar(), cid = (mod.city || '').trim();
    const alvo = (idAlvo && lista.find(m => m.id === idAlvo)) || lista.find(m => (m.cidade || '').trim() === cid);
    if (!alvo) throw new Error(tx('imp.noMap', { city: cid }));
    $('impMsg').textContent = tx('imp.opening', { name: alvo.nome });
    const row = await Store.abrir(alvo.id), meta = await Store.meta(alvo.id);
    const res = CSL.mesclarModern(row.dados, mod);
    const id = 'm' + Date.now().toString(36);
    $('impMsg').textContent = tx('imp.saving');
    await Store.salvar(id, { nome: meta.nome, cidade: meta.cidade, gerado: meta.gerado, criado: Date.now(), stats: { ...meta.stats, mod: true }, thumb: meta.thumb },
      { dados: row.dados, terreno: row.terreno, claro: row.claro });
    try { await Store.excluir(alvo.id); } catch (e) { /* fica a cópia antiga */ }
    $('importOv').hidden = true;
    await abrirMapa(id);
    if (!res.vias) setTimeout(() => alert(tx('imp.oldVersion')), 400);
  }
  $('impClose').onclick = () => { $('importOv').hidden = true; };
  $('fileIn').addEventListener('change', e => { const fs = Array.from(e.target.files); e.target.value = ''; importar(fs); });
  $('modIn').addEventListener('change', e => { const fs = Array.from(e.target.files); e.target.value = ''; importar(fs, curId); });
  $('modBtn').onclick = () => $('modIn').click();
  let dragN = 0;
  addEventListener('dragenter', e => { if (!$('library').hidden) { dragN++; $('dropHint').hidden = false; e.preventDefault(); } });
  addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('dropHint').hidden = true; } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('dropHint').hidden = true; if (!$('library').hidden) importar(e.dataTransfer.files); });

  /* =============================== abrir mapa =============================== */
  async function abrirMapa(id) {
    const ov = $('importOv'); let row, meta;
    try { row = await Store.abrir(id); meta = await Store.meta(id); }
    catch (e) { $('impTitle').textContent = tx('open.fail'); $('impBar').style.width = '0'; $('impMsg').textContent = ''; $('impErr').hidden = false; $('impErr').textContent = e.message; $('impClose').hidden = false; ov.hidden = false; mostrar('lib'); renderBiblioteca(); return; }
    ov.hidden = true;
    if (!row) { irBiblioteca(); return; }
    urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    D = row.dados; curId = id; WORLD = D.tam; HALF = WORLD / 2;
    imgs = {};
    [['terreno', row.terreno], ['claro', row.claro]].forEach(([k, blob]) => {
      const u = URL.createObjectURL(blob); urls.push(u);
      const im = new Image(); im.onload = () => { dirty = true; }; im.src = u; imgs[k] = im;
    });
    preparar();
    $('tCity').textContent = meta ? meta.nome : D.cidade;
    $('tGen').textContent = D.gerado ? tx('map.exported', { date: D.gerado }) : '';
    document.title = (meta ? meta.nome : D.cidade) + ' — Cimaps';
    localStorage.setItem(LAST, id); history.replaceState(null, '', '#/mapa/' + id);
    fecharRota(); closeInfo(); $('q').value = ''; $('results').style.display = 'none'; $('clear').style.display = 'none';
    base = 'claro'; document.querySelectorAll('#panel [data-base]').forEach(x => x.classList.toggle('on', x.dataset.base === base));
    mostrar('map'); goHome(false); dirty = true;
  }

  function bboxOf(p) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < p.length; i += 2) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; }
    return [x0, y0, x1, y1]; }

  // faz a linha passar por todas as paradas: se uma parada está longe do traçado, insere um desvio até ela
  const chave = (ax, ay, bx, by) => { const a = Math.round(ax) + ',' + Math.round(ay), b = Math.round(bx) + ',' + Math.round(by); return a < b ? a + '|' + b : b + '|' + a; };
  function garantirParadas(l) {
    l._leg = new Set(); const rl = l.retasLeg || [];
    for (let k = 0; k + 1 < rl.length; k += 2) l._leg.add(chave(rl[k][0], rl[k][1], rl[k + 1][0], rl[k + 1][1]));
    const f = l.trajeto; if (!f || f.length < 4) return;
    const t = l.real ? Array.from(f) : CSL.limparEspigoes(Array.from(f));   // [x0,y0,x1,y1,...]; traçado real do jogo não precisa de limpeza
    for (const st of l.paradas) {
      let bd = 1e18, bx = 0, by = 0;
      for (let i = 0; i + 3 < t.length; i += 2) {
        const ax = t[i], ay = t[i + 1], dx = t[i + 2] - ax, dy = t[i + 3] - ay, L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, ((st[0] - ax) * dx + (st[1] - ay) * dy) / L)) : 0;
        const px = ax + dx * u, py = ay + dy * u, d = (px - st[0]) ** 2 + (py - st[1]) ** 2;
        if (d < bd) { bd = d; bx = px; by = py; }
      }
      st.vis = [bx, by];   // o marcador da parada fica sobre a linha (nunca faz desvio fora das vias)
    }
    l.trajeto = t;
  }
  // assets do Workshop vêm como "2014274886.Nome do Asset_Data": fica só "Nome do Asset"
  const nomeAsset = s => typeof s === 'string' && /^\d{5,}\./.test(s) ? (s.replace(/^\d{5,}\./, '').replace(/[_ ]?Data$/, '').trim() || s) : s;
  function preparar() {
    D.pois.forEach(p => { p[1] = nomeAsset(p[1]); p[5] = nomeAsset(p[5]); });
    ['labels', 'bnames'].forEach(k => { if (D[k]) D[k] = D[k].map(nomeAsset); });
    D.estradas.forEach(r => { r.bb = bboxOf(r[3]); });
    D.predios.forEach(b => { const p = b[2]; b.bb = bboxOf(p); let sx_ = 0, sy_ = 0; for (let i = 0; i < p.length; i += 2) { sx_ += p[i]; sy_ += p[i + 1]; } b.c = [sx_ / (p.length / 2), sy_ / (p.length / 2)]; });
    const groups = {};
    D.estradas.forEach(r => { const key = r[0] + '|' + r[2] + '|' + r[1]; (groups[key] = groups[key] || []).push(r); });
    groupList = Object.entries(groups).map(([k, v]) => { const [kind, fl, w] = k.split('|'); return { kind, fl: +fl, w: +w, list: v }; });
    D.linhas.forEach(garantirParadas);
    D._grafo = null; D._byId = new Map();
    D.predios.forEach(b => { if (b[5]) D._byId.set(b[5], b); });
    // centro da área construída (mediana, ignora construções isoladas)
    const med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    D.centro = [med(D.predios.map(b => b.c[0])), med(D.predios.map(b => b.c[1]))];
    // rótulos de rua: ponto médio + ângulo
    labelRoads = [];
    const rank = { hwy: 4, large: 3, medium: 2, small: 1, gravel: 0, ped: 0, calc: 0, busv: 3 };
    for (const r of D.estradas) {
      if (r[4] < 0) continue;
      const p = r[3], cum = [0]; let L = 0;
      for (let i = 2; i < p.length; i += 2) { L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); cum.push(L); }
      if (L < 30) continue;
      const at = d => { let j = 1; while (j < cum.length - 1 && cum[j] < d) j++; const t = (d - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
        return [p[2 * (j - 1)] + (p[2 * j] - p[2 * (j - 1)]) * t, p[2 * (j - 1) + 1] + (p[2 * j + 1] - p[2 * (j - 1) + 1]) * t]; };
      const a = at(L * .4), b = at(L * .6), m = at(L * .5);
      r.len = L; r.lab = [m[0], m[1], Math.atan2(b[1] - a[1], b[0] - a[0])];
      labelRoads.push(r);
    }
    labelRoads.sort((a, b) => (rank[b[0]] - rank[a[0]]) || (b.len - a.len));
    prepararMod();
    // painéis e busca
    lineOn = {}; D.linhas.forEach((l, i) => lineOn[i] = true);
    poiOn = {}; Object.keys(D.cats).forEach(k => poiOn[k] = k !== 'ene');
    layers.energia = false; layers.lotacao = false; layers.transito = false; layers.semaforos = false; layers.desejos = false;
    D._od = null; $('odBtn').hidden = !D.od; $('dadosH').hidden = !D.od;
    if (!D.mod && corModo !== 'tipo') corModo = 'tipo';
    construirPainel(); construirBusca();
  }

  /* =============================== dados do mod Cimaps =============================== */
  const PALETA = [[66, 133, 244], [52, 168, 83], [251, 188, 5], [234, 67, 53], [171, 71, 188], [0, 172, 193], [255, 112, 67], [124, 179, 66], [240, 98, 146], [121, 134, 203]];
  // grade do jogo (512x512, RLE por linha) -> ids, contornos e uma imagem com a cor de cada área
  function gradeAreas(g) {
    if (!g || !g.rows) return null;
    const n = g.resolution, ids = new Uint8Array(n * n); let algum = false;
    g.rows.forEach((row, z) => { let x = 0; for (let i = 0; i < row.length; i += 2) { if (row[i]) { ids.fill(row[i], z * n + x, z * n + x + row[i + 1]); algum = true; } x += row[i + 1]; } });
    if (!algum) return null;
    const c = g.cellSize, ox = g.origin[0], oz = g.origin[1];
    // arestas orientadas em volta de cada área (área à esquerda), encadeadas em anéis
    const V = n + 1, porId = new Map();
    const id = (x, z) => x < 0 || z < 0 || x >= n || z >= n ? 0 : ids[z * n + x];
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
      const k = ids[z * n + x]; if (!k) continue;
      let m = porId.get(k); if (!m) { m = new Map(); porId.set(k, m); }
      const add = (x0, z0, x1, z1) => { const a0 = z0 * V + x0; let l = m.get(a0); if (!l) m.set(a0, l = []); l.push(z1 * V + x1); };
      if (id(x, z - 1) !== k) add(x, z, x + 1, z);
      if (id(x + 1, z) !== k) add(x + 1, z, x + 1, z + 1);
      if (id(x, z + 1) !== k) add(x + 1, z + 1, x, z + 1);
      if (id(x - 1, z) !== k) add(x, z + 1, x, z);
    }
    // suaviza: pontos médios das arestas (degrau de 1 célula vira diagonal), tira colineares e 2 passos de Chaikin
    const suavizar = pts => {
      let p = []; for (let i = 0; i < pts.length; i += 2) { const j = (i + 2) % pts.length; p.push((pts[i] + pts[j]) / 2, (pts[i + 1] + pts[j + 1]) / 2); }
      const q = []; const L = p.length / 2;
      for (let i = 0; i < L; i++) { const a = (i + L - 1) % L, b = (i + 1) % L;
        const cr = (p[2 * i] - p[2 * a]) * (p[2 * b + 1] - p[2 * a + 1]) - (p[2 * i + 1] - p[2 * a + 1]) * (p[2 * b] - p[2 * a]);
        if (Math.abs(cr) > 1e-6) q.push(p[2 * i], p[2 * i + 1]); }
      p = q.length >= 6 ? q : p;
      for (let it = 0; it < 2; it++) { const r = [], M = p.length / 2;
        for (let i = 0; i < M; i++) { const j = (i + 1) % M, x0 = p[2 * i], y0 = p[2 * i + 1], x1 = p[2 * j], y1 = p[2 * j + 1];
          r.push(.75 * x0 + .25 * x1, .75 * y0 + .25 * y1, .25 * x0 + .75 * x1, .25 * y0 + .75 * y1); }
        p = r; }
      return p;
    };
    const paths = new Map(), rings = new Map(), contorno = new Path2D();
    for (const [k, m] of porId) {
      const path = new Path2D(), rs = []; rings.set(k, rs);
      for (const [ini] of m) {
        while (m.has(ini) && m.get(ini).length) {
          const pts = []; let v = ini, guarda = 0;
          do { const l = m.get(v); const w = l.pop(); if (!l.length) m.delete(v); pts.push(ox + (v % V) * c, oz + Math.floor(v / V) * c); v = w; }
          while (v !== ini && m.has(v) && guarda++ < 1e6);
          if (pts.length < 6) continue;
          const sp = suavizar(pts); rs.push(sp); const sub = new Path2D();
          sub.moveTo(sp[0], sp[1]); for (let i = 2; i < sp.length; i += 2) sub.lineTo(sp[i], sp[i + 1]); sub.closePath();
          path.addPath(sub); contorno.addPath(sub);
        }
      }
      paths.set(k, path);
    }
    return { n, c, ox, oz, ids, paths, rings, contorno };
  }
  function areaEm(G, x, y) { if (!G) return 0; const i = Math.floor((x - G.ox) / G.c), k = Math.floor((y - G.oz) / G.c); return i < 0 || k < 0 || i >= G.n || k >= G.n ? 0 : G.ids[k * G.n + i]; }
  function prepararMod() {
    D._dist = gradeAreas(D.dgrid); D._park = gradeAreas(D.pgrid);
    D._setas = [];   // setas de mão única: [x, y, ângulo, bbox]
    for (const r of D.estradas) {
      const m = r[6]; if (!m || !(m[0] + m[1]) || (m[0] && m[1])) continue;
      const p = r[3]; let L = 0; const cum = [0];
      for (let i = 2; i < p.length; i += 2) { L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); cum.push(L); }
      if (L < 25) continue;
      let j = 1; while (j < cum.length - 1 && cum[j] < L / 2) j++;
      const t = (L / 2 - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1), ax = p[2 * j - 2], ay = p[2 * j - 1], bx = p[2 * j], by = p[2 * j + 1];
      let ang = Math.atan2(by - ay, bx - ax); if (m[0] === 0) ang += Math.PI;
      D._setas.push([ax + (bx - ax) * t, ay + (by - ay) * t, ang]);
    }
    $('densBox').hidden = !D.mod; document.querySelectorAll('#corModo button').forEach(b => b.classList.toggle('on', b.dataset.c === corModo)); legendaDens();
  }
  const FAIXAS = [1, 10, 25, 50, 100, 200];
  const RAMPA = { mor: ['#eef0fb', '#c5cae9', '#9fa8da', '#7986cb', '#5c6bc0', '#3949ab', '#1a237e'], emp: ['#fff3e0', '#ffe0b2', '#ffcc80', '#ffa726', '#fb8c00', '#e65100', '#a33a00'] };
  function corDens(b) {
    const m = b[8]; if (!m) return '#e6e6e6';
    const v = corModo === 'mor' ? m[0] : m[2]; if (!v) return '#ededed';
    let i = 0; while (i < FAIXAS.length && v >= FAIXAS[i]) i++; return RAMPA[corModo][i];
  }
  function legendaDens() {
    const el = $('legenda'); if (corModo === 'tipo' || !D.mod) { el.innerHTML = ''; return; }
    const rot = ['1–9', '10–24', '25–49', '50–99', '100–199', '200+'];
    el.innerHTML = `<div class="leg">${rot.map((t, i) => `<span><b style="background:${RAMPA[corModo][i + 1]}"></b>${t}</span>`).join('')}</div>
      <p class="mut" style="font-size:11px;margin:4px 0 0">${tx('leg.perBuilding', { what: corModo === 'mor' ? tx('leg.residents') : tx('leg.workers'), n: (corModo === 'mor' ? D.mod.tot.moradores : D.mod.tot.trabalhadores).toLocaleString(LOC) })}</p>`;
  }
  function legendaLot() {
    const el = $('legLot'); if (!el) return;
    el.innerHTML = layers.lotacao ? `<div class="leg">${[['< 40%', 20], ['40–69%', 50], ['70–89%', 80], ['90%+', 95]].map(([t, o]) => `<span><b style="background:${corOcup(o)}"></b>${t}</span>`).join('')}</div>` : '';
  }
  const corTraf = v => v < 25 ? '#1e8e3e' : v < 50 ? '#f9ab00' : v < 75 ? '#e8710a' : '#d93025';
  function legendaExtra() {
    let h = '';
    if (layers.transito) h += `<div class="leg">${[['< 25%', 10], ['25–49%', 30], ['50–74%', 60], ['75%+', 90]].map(([t, v]) => `<span><b style="background:${corTraf(v)}"></b>${t}</span>`).join('')}</div>`;
    $('legExtra').innerHTML = h;
  }
  const corOcup = o => o == null ? '#9aa0a6' : o < 40 ? '#1e8e3e' : o < 70 ? '#f9ab00' : o < 90 ? '#e8710a' : '#d93025';
  function drawDistricts() {
    const G = D._dist; if (!G || !layers.distritos) return;
    ctx.save();
    ctx.setTransform(DPR * view.s, 0, 0, -DPR * view.s, DPR * (W / 2 - view.cx * view.s), DPR * (H / 2 + view.cy * view.s));
    ctx.globalAlpha = .13;
    for (const [k, p] of G.paths) { const col = PALETA[k % PALETA.length]; ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; ctx.fill(p); }
    ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(95,99,104,.6)'; ctx.lineWidth = 1.3 / view.s; ctx.setLineDash([6 / view.s, 4 / view.s]); ctx.lineJoin = 'round';
    ctx.stroke(G.contorno);
    ctx.restore();
  }
  function drawTransito() {
    if (!layers.transito) return;
    const cores = {}; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    for (const r of D.estradas) {
      const m = r[6]; if (!m || m[5] == null || !(m[0] + m[1]) || !visible(r.bb, 10)) continue;
      const c = corTraf(m[5]); (cores[c] = cores[c] || []).push(r);
    }
    for (const c in cores) {
      ctx.strokeStyle = c;
      for (const r of cores[c]) { const p = r[3]; ctx.lineWidth = Math.max(2, r[1] * view.s * .4); ctx.beginPath(); ctx.moveTo(sx(p[0]), sy(p[1])); for (let i = 2; i < p.length; i += 2) ctx.lineTo(sx(p[i]), sy(p[i + 1])); ctx.stroke(); }
    }
    ctx.lineCap = 'round';
  }
  function drawSemaforos() {
    if (!layers.semaforos || !D.semaforos || view.s < .15) return;
    const r = Math.min(6, 2.5 + view.s * 3);
    for (const [x, y] of D.semaforos) {
      const X = sx(x), Y = sy(y); if (X < -10 || Y < -10 || X > W + 10 || Y > H + 10) continue;
      ctx.beginPath(); ctx.arc(X, Y, r, 0, 7); ctx.fillStyle = '#3c4043'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.beginPath(); ctx.arc(X, Y, r * .42, 0, 7); ctx.fillStyle = '#fbbc04'; ctx.fill();
    }
  }
  // origem/destino agregado por par de bairros (só bairros com nome e posição no mapa)
  function odBairros() {
    if (D._od || !D.od) return D._od;
    const pos = {}; D.areas.forEach(a => { if (a[0] === 'dist') pos[a[1]] = [a[2], a[3]]; });
    const nome = id => id === -1 ? tx('od.outside') : id === 0 ? tx('od.noDistrict') : (D.dnomes && D.dnomes[id]) || tx('od.districtN', { n: id });
    const pares = new Map();
    for (const [f, t, , , , n] of D.od.districts) { const k = f + '|' + t; pares.set(k, (pares.get(k) || 0) + n); }
    const lst = []; let max = 1;
    for (const [k, n] of pares) { const [f, t] = k.split('|').map(Number); const a = pos[nome(f)], b = pos[nome(t)];
      lst.push({ f, t, n, a, b }); if (a && b) max = Math.max(max, n); }
    D._od = { lst, max, nome };
    return D._od;
  }
  function drawDesejos() {
    if (!layers.desejos) return; const O = odBairros(); if (!O) return;
    ctx.save(); ctx.lineCap = 'round';
    for (const e of O.lst) {
      if (!e.a || !e.b) continue; const k = Math.sqrt(e.n / O.max);
      if (k < .06) continue;
      const ax = sx(e.a[0]), ay = sy(e.a[1]), bx = sx(e.b[0]), by = sy(e.b[1]);
      if (e.f === e.t) { ctx.beginPath(); ctx.arc(ax, ay, 6 + k * 26, 0, 7); ctx.fillStyle = 'rgba(123,31,162,.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(123,31,162,.6)'; ctx.lineWidth = 1.5; ctx.stroke(); continue; }
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, mx = (ax + bx) / 2 - dy / L * L * .18, my = (ay + by) / 2 + dx / L * L * .18;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by);
      ctx.strokeStyle = 'rgba(123,31,162,.55)'; ctx.lineWidth = 1 + k * 16; ctx.stroke();
      // ponta no destino
      const ang = Math.atan2(by - my, bx - mx), s = 5 + k * 10;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - s * Math.cos(ang - .45), by - s * Math.sin(ang - .45)); ctx.lineTo(bx - s * Math.cos(ang + .45), by - s * Math.sin(ang + .45)); ctx.closePath();
      ctx.fillStyle = 'rgba(123,31,162,.75)'; ctx.fill();
    }
    ctx.restore();
  }
  function drawSetas() {
    if (!D._setas || !layers.vias || view.s < .35) return;
    ctx.strokeStyle = '#5f6368'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const k = Math.min(7, 3 + view.s * 3);
    ctx.beginPath();
    for (const [x, y, a] of D._setas) {
      const X = sx(x), Y = sy(y); if (X < -10 || Y < -10 || X > W + 10 || Y > H + 10) continue;
      const ca = Math.cos(-a), sa = Math.sin(-a), P = (u, v) => [X + u * ca - v * sa, Y + u * sa + v * ca];
      const [x1, y1] = P(-k, -k * .7), [x2, y2] = P(k * .4, 0), [x3, y3] = P(-k, k * .7);
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
    }
    ctx.stroke();
  }

  /* =============================== transformações / desenho =============================== */
  const sx = x => (x - view.cx) * view.s + W / 2;
  const sy = y => (view.cy - y) * view.s + H / 2;
  const wx = px => (px - W / 2) / view.s + view.cx;
  const wy = py => view.cy - (py - H / 2) / view.s;
  const fitScale = () => Math.max(W, H) / WORLD;          // o mapa preenche a tela toda
  const MINS = () => fitScale(), MAXS = 4;
  function clampView() {
    view.s = Math.min(MAXS, Math.max(MINS(), view.s));
    const mx = Math.max(0, HALF - W / (2 * view.s)), my = Math.max(0, HALF - H / (2 * view.s));   // nunca mostra fora do mapa
    view.cx = Math.max(-mx, Math.min(mx, view.cx)); view.cy = Math.max(-my, Math.min(my, view.cy));
  }
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cvs.width = W * DPR; cvs.height = H * DPR; cvs.style.width = W + 'px'; cvs.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); if (D) clampView(); dirty = true;
  }
  addEventListener('resize', () => { if (!$('mapview').hidden) resize(); });

  function visible(bb, pad) { const x0 = sx(bb[0]) - pad, x1 = sx(bb[2]) + pad, y0 = sy(bb[3]) - pad, y1 = sy(bb[1]) + pad; return !(x1 < 0 || y1 < 0 || x0 > W || y0 > H); }
  const ROAD = {
    hwy: { f: '#fbc56a', c: '#dd9a28', mn: 1.6, mw: 1.0, smin: 0 }, large: { f: '#ffffff', c: '#c4c7cc', mn: 1.5, mw: 1.0, smin: 0 },
    medium: { f: '#ffffff', c: '#c4c7cc', mn: 1.3, mw: 1.0, smin: 0 }, small: { f: '#ffffff', c: '#c9ccd1', mn: 1.0, mw: .9, smin: .012 },
    gravel: { f: '#efe3c8', c: '#cdbf9d', mn: .9, mw: .9, smin: .02 }, ped: { f: '#d4c3b0', c: null, mn: .7, mw: .5, smin: .12 },
    busv: { f: '#7fd1b9', c: '#2f9e83', mn: 1.5, mw: 1.0, smin: 0 },
    calc: { f: '#e7d9c4', c: '#c9b79c', mn: 1.2, mw: .9, smin: .02 },
    quay: { f: '#c9d1d6', c: '#9aa7ae', mn: 1.0, mw: .9, smin: .03 },
    pista: { f: '#c3c8d0', c: '#a4abb5', mn: 1.0, mw: 1.0, smin: 0 },
    canal: { f: '#a8d2e2', c: '#9aa7ae', mn: 1.0, mw: .75, smin: 0 },
  };
  function pathOf(list) { ctx.beginPath(); for (const rr of list) { if (!visible(rr.bb, 40)) continue; const p = rr[3]; ctx.moveTo(sx(p[0]), sy(p[1])); for (let i = 2; i < p.length; i += 2) ctx.lineTo(sx(p[i]), sy(p[i + 1])); } }
  function strokeGroup(list, color, wpx, dash) { if (!list.length) return; ctx.strokeStyle = color; ctx.lineWidth = wpx; ctx.setLineDash(dash || []); pathOf(list); ctx.stroke(); ctx.setLineDash([]); }
  const corVia = kind => kind === 'canal' && base === 'terreno' ? '#86c3e0' : ROAD[kind].f;   // canal da cor da água do fundo
  function drawRoads() {
    const s = view.s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pass = casing => { for (const kind of ['quay', 'canal', 'pista', 'gravel', 'ped', 'calc', 'small', 'medium', 'large', 'busv', 'hwy']) { const st = ROAD[kind]; if (s < st.smin) continue;
      for (const g of groupList) { if (g.kind !== kind) continue; const wpx = Math.max(st.mn, g.w * s * st.mw);
        if (g.fl & 1) { if (!casing) strokeGroup(g.list, st.c || '#999', Math.max(1.4, wpx * .7), [Math.max(5, wpx * 1.6), Math.max(4, wpx * 1.2)]); continue; }
        if (casing) { ctx.lineCap = kind === 'canal' ? 'butt' : 'round';   // canal: margem só dos lados, aberto na foz
          if (st.c) strokeGroup(g.list, g.fl & 2 ? '#8a6d2f' : st.c, wpx + (g.fl & 2 ? 2.4 : Math.min(2.2, .8 + wpx * .12))); }
        else strokeGroup(g.list, corVia(kind), wpx); } } };
    pass(true); ctx.lineCap = 'round'; pass(false);
  }
  const COR_CABO = '#455a64';
  function drawRail() {
    const s = view.s;
    for (const g of groupList) {
      if (g.kind === 'train') { const w = Math.max(1.4, g.w * s * .5);
        if (g.fl & 1) { strokeGroup(g.list, '#6d7278', w, [w * 2.2, w * 1.6]); continue; }
        strokeGroup(g.list, '#6d7278', w + 1.4); strokeGroup(g.list, '#ffffff', w * .55, [w * 2.5, w * 2.5]); }
      else if (g.kind === 'mono') strokeGroup(g.list, 'rgba(150,90,200,.95)', Math.max(1.3, g.w * s * .35));
      else if (g.kind === 'metro') { const w = Math.max(1.6, g.w * s * .5); strokeGroup(g.list, '#3f6fb5', w + 1.2); strokeGroup(g.list, '#ffffff', w * .35); }
      else if (g.kind === 'cable') { strokeGroup(g.list, COR_CABO, 1.6); if (s > .06) strokeGroup(g.list, COR_CABO, 5, [.1, 16]); }   // cabo com as cabines (pontos)
      else if (g.kind === 'power' && layers.energia) strokeGroup(g.list, '#f9ab00', 1, [4, 4]);
    }
  }
  function drawBuildings() {
    const outline = view.s > .25; ctx.lineWidth = .6; ctx.strokeStyle = 'rgba(0,0,0,.25)';
    for (const b of D.predios) {
      if (b[0] === 'ene' && !layers.energia) continue; if (!visible(b.bb, 4)) continue;
      const p = b[2]; ctx.beginPath(); ctx.moveTo(sx(p[0]), sy(p[1])); for (let i = 2; i < p.length; i += 2) ctx.lineTo(sx(p[i]), sy(p[i + 1])); ctx.closePath();
      ctx.fillStyle = corModo === 'tipo' ? catColor(b[0]) : corDens(b); ctx.fill(); if (outline) ctx.stroke();
    }
  }
  // nomes de ruas ao longo da via
  const LAB_MIN = { hwy: .05, large: .08, medium: .12, small: .2, gravel: .25, ped: .5, calc: .12, busv: .08 };
  const twCache = new Map();
  function drawStreetNames() {
    if (!layers.ruas || !layers.vias || !D.streets.length) return;
    ctx.font = '500 11.5px Roboto,Arial,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.5;
    const placed = []; let n = 0;
    for (const r of labelRoads) {
      if (view.s < LAB_MIN[r[0]]) continue;
      const x = sx(r.lab[0]), y = sy(r.lab[1]); if (x < -50 || y < -50 || x > W + 50 || y > H + 50) continue;
      const nome = D.streets[r[4]]; let tw = twCache.get(nome); if (tw == null) { tw = ctx.measureText(nome).width; twCache.set(nome, tw); }
      if (r.len * view.s < tw + 18) continue;
      if (placed.some(q => Math.hypot(q[0] - x, q[1] - y) < (q[2] + tw) / 2 * .9 + 6)) continue;
      placed.push([x, y, tw]);
      let a = -r.lab[2]; if (Math.cos(a) < 0) a += Math.PI;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(nome, 0, 0); ctx.fillStyle = '#3c4043'; ctx.fillText(nome, 0, 0); ctx.restore();
      if (++n > 500) break;
    }
  }
  function drawLines() {
    const s = view.s, foco = sel && sel.type === 'line' ? sel.i : -1;
    const ordem = D.linhas.map((l, i) => i); if (foco >= 0) ordem.push(ordem.splice(foco, 1)[0]);   // a linha escolhida por cima
    ordem.forEach(i => {
      const l = D.linhas[i]; if (!lineOn[i]) return;
      const fade = foco >= 0 ? (i === foco ? 1 : .2) : R.open && R.res ? .3 : 1;   // com rota ou linha aberta, as outras ficam ao fundo
      ctx.globalAlpha = fade;
      const st = l.paradas, tr = l.trajeto; ctx.lineWidth = Math.max(3, Math.min(6, s * 18)); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const leg = l._leg, eLeg = k => leg && leg.has(chave(tr[k], tr[k + 1], tr[k + 2], tr[k + 3]));
      const trace = () => { ctx.beginPath(); ctx.setLineDash([]);
        if (tr) { let aberto = false;
          for (let k = 0; k + 3 < tr.length; k += 2) { if (eLeg(k)) { aberto = false; continue; }
            if (!aberto) { ctx.moveTo(sx(tr[k]), sy(tr[k + 1])); aberto = true; } ctx.lineTo(sx(tr[k + 2]), sy(tr[k + 3])); } }
        else { st.forEach((p, j) => j ? ctx.lineTo(sx(p[0]), sy(p[1])) : ctx.moveTo(sx(p[0]), sy(p[1]))); ctx.closePath(); } ctx.stroke();
        if (tr && leg && leg.size) { ctx.beginPath(); ctx.setLineDash([2, 9]); ctx.lineCap = 'butt';   // trechos sem rua/trilho no arquivo: pontilhado
          for (let k = 0; k + 3 < tr.length; k += 2) if (eLeg(k)) { ctx.moveTo(sx(tr[k]), sy(tr[k + 1])); ctx.lineTo(sx(tr[k + 2]), sy(tr[k + 3])); }
          ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'round'; } };
      if ((layers.lotacao || i === foco) && l.trechoIni && l.pinfo && tr) {   // carregamento: largura = passageiros, cor = ocupação média
        const ini = l.trechoIni, n = ini.length, P = tr.length / 2;
        for (let j = 0; j < n; j++) {
          const a = Math.max(0, ini[j] - 1), b = j + 1 < n ? ini[j + 1] : P - 1, lot = l.pinfo[j].lot;
          const w = lot ? 3 + Math.min(11, lot.passengers / 22) : 2.5;
          const seg = () => { ctx.beginPath(); ctx.moveTo(sx(tr[2 * a]), sy(tr[2 * a + 1])); for (let k = a + 1; k <= b; k++) ctx.lineTo(sx(tr[2 * k]), sy(tr[2 * k + 1])); ctx.stroke(); };
          ctx.strokeStyle = '#fff'; ctx.lineWidth = w + 2.5; seg();
          ctx.strokeStyle = corOcup(lot ? lot.occupancy : null); ctx.lineWidth = w; seg();
        }
      } else {
        ctx.strokeStyle = '#fff'; ctx.globalAlpha = .9 * fade; ctx.lineWidth += 2.5; trace();
        ctx.strokeStyle = l.cor; ctx.lineWidth -= 2.5; ctx.globalAlpha = fade; trace();
      }
      if (s > .04) { ctx.fillStyle = '#fff'; ctx.strokeStyle = l.cor; ctx.lineWidth = 2.2;
        for (const p of st) { const q = p.vis || p; ctx.beginPath(); ctx.arc(sx(q[0]), sy(q[1]), Math.max(3, Math.min(5, s * 20)), 0, 7); ctx.fill(); ctx.stroke(); } }
    });
    ctx.globalAlpha = 1;
  }
  const pinR = () => Math.max(8, Math.min(12, 6 + view.s * 30));
  let lastPins = [];
  const poiVisivel = p => poiOn[p[0]] && !(p[0] === 'ene' && !layers.energia);
  function drawPOIs() {
    const s = view.s, r = pinR(), pins = [], cd = r * 1.9;
    lastPins = pins;
    if (!D._poisOrd) D._poisOrd = D.pois.slice().sort((a, b) => PRIO.indexOf(a[0]) - PRIO.indexOf(b[0]));
    const comp = s < .45, grid = new Map(), cell = Math.ceil(cd);
    for (const p of D._poisOrd) {
      if (!poiVisivel(p)) continue;
      const x = sx(p[2]), y = sy(p[3]); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      if (s < .03 && !['hea', 'edu', 'trn'].includes(p[0])) continue;
      if (comp) { // pula pinos que cairiam em cima de outro já desenhado
        const gx = Math.floor(x / cell), gy = Math.floor(y / cell); let bate = false;
        for (let a = gx - 1; a <= gx + 1 && !bate; a++) for (let b = gy - 1; b <= gy + 1 && !bate; b++) {
          const l = grid.get(a + ',' + b); if (l) for (const q of l) if (Math.abs(q[0] - x) < cd && Math.abs(q[1] - y) < cd) { bate = true; break; } }
        if (bate) continue;
        const k = gx + ',' + gy; (grid.get(k) || grid.set(k, []).get(k)).push([x, y]);
      }
      pins.push([x, y, p]);
      const c = D.cats[p[0]]; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = c[1]; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      const im = Icons.image(iconePoi(p), '#fff'), z = Math.round(r * 1.25);
      if (im.complete && im.naturalWidth) ctx.drawImage(im, x - z / 2, y - z / 2, z, z);
      else if (!im._w) { im._w = 1; im.onload = () => { dirty = true; }; }
    }
    if (s > .12 && layers.rotulos) {
      ctx.font = '500 12px Roboto,Arial,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineJoin = 'round';
      const drawn = [];
      for (const [px, py, p] of pins) {
        const x = px + r + 4, y = py;
        if (drawn.some(d => Math.abs(d[0] - x) < 110 && Math.abs(d[1] - y) < 14)) continue; drawn.push([x, y]);
        const nm = lbl(p[1]); ctx.strokeText(nm, x, y); ctx.fillStyle = D.cats[p[0]][1]; ctx.fillText(nm, x, y);
      }
    }
  }
  function drawAreaNames() {
    if (!layers.nomes) return; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const a of D.areas) {
      const x = sx(a[2]), y = sy(a[3]); if (x < -200 || y < -50 || x > W + 200 || y > H + 50) continue;
      if (a[0] === 'dist') { ctx.font = '600 15px Roboto,Arial'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.8)';
        const t = a[1].toUpperCase().split('').join(' '); ctx.strokeText(t, x, y); ctx.fillStyle = '#5f6368'; ctx.fillText(t, x, y); }
      else if (view.s > .03) { ctx.font = 'italic 500 12px Roboto,Arial'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.strokeText(a[1], x, y); ctx.fillStyle = '#188038'; ctx.fillText(a[1], x, y); }
    }
  }
  function drawSelection() {
    if (!sel || (sel.type === 'line' && sel.x == null)) return; ctx.lineWidth = 3; ctx.strokeStyle = '#1a73e8';
    if (sel.type === 'bld') { const p = sel.ref[2]; ctx.beginPath(); ctx.moveTo(sx(p[0]), sy(p[1])); for (let i = 2; i < p.length; i += 2) ctx.lineTo(sx(p[i]), sy(p[i + 1])); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx(sel.x), sy(sel.y), Math.max(14, (sel.ref.bb[2] - sel.ref.bb[0]) * view.s), 0, 7); ctx.stroke(); }
    else if (sel.type === 'road') { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(26,115,232,.75)'; ctx.lineWidth = Math.max(5, 12 * view.s + 3);
      ctx.beginPath(); for (const r of D.estradas) { if (!(sel.idx >= 0 ? r[4] === sel.idx : r === sel.ref) || !visible(r.bb, 20)) continue; const p = r[3]; ctx.moveTo(sx(p[0]), sy(p[1])); for (let i = 2; i < p.length; i += 2) ctx.lineTo(sx(p[i]), sy(p[i + 1])); } ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(sx(sel.x), sy(sel.y), pinR() + 6, 0, 7); ctx.stroke(); }
  }
  function draw() {
    if (!D) return;
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = base === 'terreno' ? '#3f6f9e' : '#a8d2e2'; ctx.fillRect(0, 0, W, H);
    const im = imgs[base];
    if (im && im.complete && im.naturalWidth) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, sx(-HALF), sy(HALF), WORLD * view.s, WORLD * view.s); }
    drawDistricts();
    if (layers.predios) drawBuildings();
    if (layers.vias) drawRoads();
    if (layers.vias) drawTransito();
    drawSetas();
    drawSemaforos();
    if (layers.trilhos) drawRail();
    if (sel && sel.type === 'road') drawSelection();
    drawStreetNames();
    if (layers.linhas) drawLines();
    drawDesejos();
    drawRoute();
    drawAreaNames();
    if (layers.pois) drawPOIs();
    if (!sel || sel.type !== 'road') drawSelection();
    updateStatus();
  }
  function loop() { if (anim) stepAnim(); if (dirty && D && !$('mapview').hidden) { dirty = false; draw(); } requestAnimationFrame(loop); }

  let lastMouse = null;
  function updateStatus() {
    const m = lastMouse || { x: W / 2, y: H / 2 };
    $('coords').textContent = tx('map.coords', { x: Config.fmt('curto', wx(m.x)), y: Config.fmt('curto', wy(m.y)) });
    const e = Config.escala(view.s, 110); $('scalebar').style.width = e.px + 'px'; $('scaleTxt').textContent = e.txt;
  }

  /* =============================== navegação =============================== */
  function setView(cx, cy, s, animate) {
    if (animate === false) { view.cx = cx; view.cy = cy; view.s = s; clampView(); dirty = true; anim = null; return; }
    anim = { from: { ...view }, to: { cx, cy, s }, t0: performance.now(), dur: 600 };
  }
  function stepAnim() { const t = Math.min(1, (performance.now() - anim.t0) / anim.dur), e = 1 - Math.pow(1 - t, 3), f = anim.from, to = anim.to;
    view.s = Math.exp(Math.log(f.s) + (Math.log(to.s) - Math.log(f.s)) * e); view.cx = f.cx + (to.cx - f.cx) * e; view.cy = f.cy + (to.cy - f.cy) * e; clampView(); dirty = true; if (t >= 1) anim = null; }
  function goHome(a) { const c = (D && D.centro) || [0, 0]; setView(c[0], c[1], fitScale(), a); }
  function zoomAt(px, py, f) { anim = null; const bx = wx(px), by = wy(py); view.s = Math.min(MAXS, Math.max(MINS(), view.s * f)); view.cx = bx - (px - W / 2) / view.s; view.cy = by + (py - H / 2) / view.s; clampView(); dirty = true; }
  const pointers = new Map(); let moved = 0, pinch0 = null;
  cvs.addEventListener('pointerdown', e => { cvs.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); anim = null; moved = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s }; } cvs.classList.add('drag'); });
  cvs.addEventListener('pointermove', e => {
    lastMouse = { x: e.clientX, y: e.clientY }; const p = pointers.get(e.pointerId);
    if (p) {
      if (pointers.size === 1) { const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); view.cx -= dx / view.s; view.cy += dy / view.s; clampView(); }
      else if (pointers.size === 2 && pinch0) { p.x = e.clientX; p.y = e.clientY; const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch0.s * d / pinch0.d) / view.s); moved += 10; }
      p.x = e.clientX; p.y = e.clientY;
    }
    dirty = true; });
  function up(e) { pointers.delete(e.pointerId); pinch0 = null; cvs.classList.remove('drag'); }
  cvs.addEventListener('pointerup', e => { const was = moved < 6 && pointers.size === 1; up(e); if (was) onClick(e.clientX, e.clientY); });
  cvs.addEventListener('pointercancel', up);
  cvs.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))); }, { passive: false });
  cvs.addEventListener('dblclick', e => zoomAt(e.clientX, e.clientY, 2));
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { $('dlg').hidden = true; return; }
    if ($('mapview').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === '+' || e.key === '=') zoomAt(W / 2, H / 2, 1.5); if (e.key === '-') zoomAt(W / 2, H / 2, 1 / 1.5);
    const st = 80 / view.s; if (e.key === 'ArrowLeft') view.cx -= st; if (e.key === 'ArrowRight') view.cx += st; if (e.key === 'ArrowUp') view.cy += st; if (e.key === 'ArrowDown') view.cy -= st; clampView(); dirty = true; });
  $('zin').onclick = () => zoomAt(W / 2, H / 2, 1.6); $('zout').onclick = () => zoomAt(W / 2, H / 2, 1 / 1.6); $('home').onclick = () => goHome(true);
  $('menuBtn').onclick = irBiblioteca;

  /* =============================== seleção =============================== */
  function pip(p, x, y) { let c = false; const n = p.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[2 * i], yi = p[2 * i + 1], xj = p[2 * j], yj = p[2 * j + 1]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c; } return c; }
  function distSeg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy; let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); }
  function roadAt(px, py) {
    let best = null, bd = 1e9;
    for (const r of D.estradas) {
      if (!['hwy', 'large', 'medium', 'small', 'gravel', 'ped', 'calc', 'busv'].includes(r[0]) || !visible(r.bb, 12) || view.s < (ROAD[r[0]].smin || 0)) continue;
      const p = r[3], tol = Math.max(7, r[1] * view.s / 2 + 4);
      for (let i = 2; i < p.length; i += 2) { const d = distSeg(px, py, sx(p[i - 2]), sy(p[i - 1]), sx(p[i]), sy(p[i + 1])); if (d < tol && d < bd) { bd = d; best = r; } }
    }
    return best;
  }
  function onClick(px, py) {
    $('results').style.display = 'none'; $('q').blur();
    const x = wx(px), y = wy(py);
    if (R.picking) return setEnd(R.picking, { x, y, label: rotuloPonto(x, y) });
    if (layers.pois) { let best = null, bd = 1e9; const r = pinR() + 4;
      for (const [x, y, p] of lastPins) { const d = Math.hypot(x - px, y - py); if (d < r && d < bd) { bd = d; best = p; } }
      if (best) return selectPOI(best); }
    if (layers.linhas) for (let i = 0; i < D.linhas.length; i++) { if (!lineOn[i]) continue; const l = D.linhas[i];
      for (let j = 0; j < l.paradas.length; j++) { const p = l.paradas[j].vis || l.paradas[j]; if (Math.hypot(sx(p[0]) - px, sy(p[1]) - py) < 10) return selectStop(i, j); } }
    for (const a of D.areas) if (Math.abs(sx(a[2]) - px) < 80 && Math.abs(sy(a[3]) - py) < 12) return selectArea(a);
    if (layers.vias) { const r = roadAt(px, py); if (r) return selectRoad(r, x, y); }
    if (layers.predios) for (let i = D.predios.length - 1; i >= 0; i--) { const b = D.predios[i]; if (x < b.bb[0] - 3 || x > b.bb[2] + 3 || y < b.bb[1] - 3 || y > b.bb[3] + 3) continue;
      if (pip(b[2], x, y) || Math.hypot(sx(b.c[0]) - px, sy(b.c[1]) - py) < 8) return selectBld(b); }
    closeInfo();
  }
  const infoEl = $('info'), infoBody = $('infoBody');
  function esconderDrawer() { $('drawer').hidden = true; document.body.classList.remove('drawer'); if (!R.open) document.body.classList.remove('lateral'); }
  function showInfo(html) { esconderDrawer(); infoBody.innerHTML = html; infoEl.style.display = 'block'; dirty = true; }
  function closeInfo() { sel = null; infoEl.style.display = 'none'; esconderDrawer(); dirty = true; }
  $('infoX').onclick = closeInfo; $('drawerX').onclick = closeInfo;
  const coordTxt = (x, y) => tx('map.coords', { x: Config.html('curto', x), y: Config.html('curto', y) });
  function selectPOI(p) {
    let b = null; for (const q of D.predios) if (q[0] === p[0] && Math.hypot(q.c[0] - p[2], q.c[1] - p[3]) < 4) { b = q; break; }
    sel = b ? { type: 'bld', ref: b, x: b.c[0], y: b.c[1] } : { type: 'poi', x: p[2], y: p[3] };
    abrirDrawer(b, p);
  }
  function selectBld(b) { sel = { type: 'bld', ref: b, x: b.c[0], y: b.c[1] }; abrirDrawer(b, null); }
  const tipoLinha = l => ({ Bus: tx('line.bus'), Train: tx('line.train'), Tram: tx('line.tram') })[l.tipo] || (tx('mode.' + String(l.tipo).toLowerCase()) !== 'mode.' + String(l.tipo).toLowerCase() ? tx('mode.' + String(l.tipo).toLowerCase()) : l.tipo);
  const nomeLinha = l => { const s = String(tipoLinha(l)); return s.charAt(0).toUpperCase() + s.slice(1); };
  const f1 = v => (Math.round(v * 10) / 10).toLocaleString(LOC);
  function selectStop(i, j) {
    const l = D.linhas[i], p = l.paradas[j], pi = l.pinfo && l.pinfo[j], inf = l.info; sel = { type: 'poi', x: p[0], y: p[1] };
    let h = `<span class="tag" style="background:${l.cor}">${esc(tipoLinha(l))}</span><h3>${esc(l.nome)}</h3>
      <p>${tx('stop.of', { i: j + 1, n: l.paradas.length })}${pi && pi.bairro ? ' · ' + esc(pi.bairro) : ''}</p>`;
    if (pi) {
      const a = pi.agora;
      h += `<p>${tx('stop.waiting', { n: pi.espera })}${a ? ` <span class="mut">· ${tx('stop.split', { r: a.residents, t: a.tourists })}</span>` : ''}</p>`;
      if (a && a.total) h += `<p class="mut" style="font-size:12px">${tx('stop.ages', { c: a.children, te: a.teens, y: a.youngs, a: a.adults, s: a.seniors })}</p>`;
      if (pi.media) h += `<p>${tx('stop.avg', { n: f1(pi.media.total), t: f1(pi.media.tourists), s: pi.media.samples })}</p>`;
      if (pi.lot) { const o = Math.round(pi.lot.occupancy);
        h += `<p>${tx('stop.next', { p: Math.round(pi.lot.passengers), c: Math.round(pi.lot.capacity), o })}</p><div class="ocup"><i style="width:${Math.min(100, o)}%;background:${corOcup(o)}"></i></div>`; }
    }
    if (inf) h += `<p class="mut" style="font-size:12px">${inf.semana ? tx('stop.week', { r: inf.semana.residents.final.toLocaleString(LOC), t: inf.semana.tourists.final.toLocaleString(LOC) }) : ''}${tx('stop.vehicles', { v: inf.veic, a: inf.alvo, p: inf.pax, c: inf.cap })}</p>`;
    h += `<p>${coordTxt(p[0], p[1])}</p>`;
    if (inf) h += `<button class="btn" id="verLinha" style="margin-top:8px">${ic('route', { size: 15 })} ${tx('tab.seeLine')}</button>`;
    showInfo(h);
    if (inf) $('verLinha').onclick = () => abrirLinha(i);
  }
  function selectArea(a) { sel = { type: 'poi', x: a[2], y: a[3] }; showInfo(`<span class="tag" style="background:${a[0] === 'dist' ? '#5f6368' : '#188038'}">${a[0] === 'dist' ? tx('search.district') : esc(lbl(a[4]))}</span><h3>${esc(a[1])}</h3><p>${coordTxt(a[2], a[3])}</p>`); }
  function selectRoad(r, x, y) {
    const nome = r[4] >= 0 ? D.streets[r[4]] : '';
    sel = { type: 'road', idx: r[4], ref: r, x, y };
    const md = r[6]; let extra = '';
    if (md) { const tot = md[0] + md[1], ow = tot > 0 && (!md[0] || !md[1]);
      extra = `<p>${ow ? tx('road.oneWay') : tot ? tx('road.twoWay') : tx('road.noCars')}${tot ? ` · ${tx(tot > 1 ? 'road.lanesN' : 'road.lanes1', { n: tot })}${md[0] && md[1] ? ` (${md[0]} + ${md[1]})` : ''}` : ''}</p>${md[5] != null ? `<p>${tx('road.trafficAvg', { v: `<b style="color:${corTraf(md[5])}">${md[5]}%</b>`, p: md[6] })}</p><p style="font-size:12px">${tx('road.trafficNow', { v: md[2] })}</p>` : `<p>${tx('road.trafficExport', { v: md[2] })}</p>`}${md[3] ? '<p>' + tx('road.carBan') + '</p>' : ''}${md[4] ? '<p>' + tx('road.heavyBan') + '</p>' : ''}`; }
    showInfo(`<span class="tag" style="background:#5f6368">${esc(KIND_PT[r[0]] || tx('road.generic'))}</span><h3>${esc(nome || tx('road.unnamed'))}</h3><p>${tx('road.width', { n: Config.html('curto', r[1]) })}</p>${extra}`);
  }


  /* =============================== drawer do edifício =============================== */
  const fmtM = m => Config.html('dist', m);   // HTML
  const fmtT = sg => { const m = Math.max(1, Math.round(sg / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; };
  function areaPoly(p) { let a = 0; const n = p.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) a += p[2 * j] * p[2 * i + 1] - p[2 * i] * p[2 * j + 1]; return Math.abs(a) / 2; }
  function nearestRoad(x, y) {
    let best = null, bd = 1e9;
    for (const r of D.estradas) {
      if (!['hwy', 'large', 'medium', 'small', 'gravel'].includes(r[0])) continue;
      const bb = r.bb; if (x < bb[0] - bd || x > bb[2] + bd || y < bb[1] - bd || y > bb[3] + bd) continue;
      const p = r[3]; for (let i = 2; i < p.length; i += 2) { const d = distSeg(x, y, p[i - 2], p[i - 1], p[i], p[i + 1]); if (d < bd) { bd = d; best = r; } }
    }
    return best ? { r: best, d: bd } : null;
  }
  function nearestStop(x, y) { let best = null; D.linhas.forEach(l => l.paradas.forEach(p => { const d = Math.hypot(p[0] - x, p[1] - y); if (!best || d < best.d) best = { l, d }; })); return best; }
  function nearestPOI(x, y, cat) { let best = null; for (const p of D.pois) { if (p[0] !== cat) continue; const d = Math.hypot(p[2] - x, p[3] - y); if (d < 3) continue; if (!best || d < best.d) best = { p, d }; } return best; }
  function nearestDistrict(x, y) { let best = null; for (const a of D.areas) { if (a[0] !== 'dist') continue; const d = Math.hypot(a[2] - x, a[3] - y); if (!best || d < best.d) best = { a, d }; } return best; }
  const linha = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const nomeVia = r => r[4] >= 0 ? D.streets[r[4]] : (KIND_PT[r[0]] || tx('road.generic')) + ' ' + tx('road.noName');

  function abrirDrawer(b, poi) {
    const cx = poi ? poi[2] : b.c[0], cy = poi ? poi[3] : b.c[1], chave = poi ? poi[0] : b[0], c = D.cats[chave];
    const modo = poi ? poi[6] : b[9], lab = modo ? nomeModo(modo) : lbl(b ? D.labels[b[1]] : (c ? c[0] : 'Edifício'));
    const proprio = b && b[3] != null ? D.bnames[b[3]] : '';
    const pref = b && b[4] != null && D.bprefabs ? D.bprefabs[b[4]] : '';
    // o modo fica na etiqueta e no tipo; aqui vai o nome do prédio (garagem, terminal...). Nome de asset da oficina só em "Modelo no jogo"
    const nomeBld = b ? lbl(D.labels[b[1]]) : lab, oficina = modo && /^\d{5,}\./.test(pref);
    const titulo = proprio || (poi ? lbl(poi[1]) : nomeBld);
    const sub = poi ? [oficina ? '' : lbl(poi[5] || ''), poi.ord ? poi.ord.trim().slice(1, -1) : ''].filter(Boolean).join(' · ') : (proprio && !oficina ? nomeBld : '');
    const sobre = [];
    if (!poi || titulo !== lab) sobre.push(linha(tx('bld.type'), esc(lab)));
    if (pref) sobre.push(linha(tx('bld.prefab'), `<code title="${esc(pref)}">${esc(nomeAsset(pref))}</code>`));
    const m = /(\d)x(\d)/i.exec(pref || '');
    if (m) sobre.push(linha(tx('bld.lot'), tx('bld.lotVal', { a: m[1], b: m[2], am: Config.html('curto', m[1] * 8), bm: Config.html('curto', m[2] * 8) })));
    if (b) sobre.push(linha(tx('bld.area'), Config.html('area', areaPoly(b[2]))));
    if (poi) sobre.push(linha(tx('bld.alt'), Config.html('curto', poi[4])));
    const pai = b && b[6] && D._byId.get(b[6]);
    if (pai) sobre.push(linha(tx('bld.partOf'), esc(pai[3] != null ? D.bnames[pai[3]] : lbl(D.labels[pai[1]]))));
    const filhos = b && b[7] ? b[7].split(/[^0-9]+/).map(i => D._byId.get(i)).filter(Boolean) : [];
    if (filhos.length) sobre.push(linha(tx('bld.subs'), filhos.length));

    const via = nearestRoad(cx, cy), dist = nearestDistrict(cx, cy), parada = nearestStop(cx, cy);
    const loc = [], did = areaEm(D._dist, cx, cy), pid = areaEm(D._park, cx, cy);
    if (via) loc.push(linha(tx('bld.nearStreet'), `${esc(nomeVia(via.r))} <span class="mut">· ${fmtM(via.d)}</span>`));
    if (did && D.dnomes && D.dnomes[did]) loc.push(linha(tx('bld.district'), esc(D.dnomes[did])));
    else if (D._dist) loc.push(linha(tx('bld.district'), '<span class="mut">' + tx('bld.outside') + '</span>'));
    else if (dist) loc.push(linha(tx('bld.nearDistrict'), `${esc(dist.a[1])} <span class="mut">· ${fmtM(dist.d)}</span>`));
    if (pid && D.pnomes && D.pnomes[pid]) loc.push(linha(tx('bld.park'), esc(D.pnomes[pid])));
    const mo = b && b[8], pess = [];
    if (mo) {
      if (mo[1]) pess.push(linha(tx('bld.residents'), `${mo[0]} <span class="mut">${tx('bld.households', { n: mo[1] })}</span>`));
      if (mo[3]) pess.push(linha(tx('bld.workers'), `${mo[2]} <span class="mut">${tx('bld.ofJobs', { n: mo[3] })}</span>`));
      if (mo[5]) pess.push(linha(tx('bld.students'), `${mo[4]} <span class="mut">${tx('bld.ofJobs', { n: mo[5] })}</span>`));
      if (mo[6]) pess.push(linha(tx('bld.visitors'), mo[6]));
      if (mo[7]) pess.push(linha(tx('bld.status'), tx('bld.abandoned')));
    }
    loc.push(linha(tx('bld.coords'), tx('bld.coordsVal', { x: Config.html('curto', cx), y: Config.html('curto', cy) })));
    const trn = parada ? linha(tx('bld.nearStop'), `${esc(parada.l.nome)} <span class="mut">· ${fmtM(parada.d)}</span>`) : linha(tx('bld.nearStop'), '<span class="mut">' + tx('bld.noneM') + '</span>');
    const serv = ['edu', 'hea', 'fire', 'pol'].map(k => { const n = nearestPOI(cx, cy, k); return linha(lbl(D.cats[k][0]), n ? `${esc(lbl(n.p[1]))} <span class="mut">· ${fmtM(n.d)}</span>` : '<span class="mut">' + tx('bld.none') + '</span>'); });

    $('drawerBody').innerHTML = `<span class="tag" style="background:${c ? c[1] : '#80868b'}">${modo ? esc(lab) : c ? esc(lbl(c[0])) : tx('bld.building')}</span>
      <h2>${esc(titulo)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}
      <div class="acts"><button class="btn primary" data-r="b">${ic('navigation', { size: 16 })} ${tx('bld.directions')}</button><button class="btn" data-r="a">${tx('bld.from')}</button></div>
      <section><h4>${tx('bld.about')}</h4><dl>${sobre.join('')}</dl></section>
      ${pess.length ? `<section><h4>${tx('bld.people')}</h4><dl>${pess.join('')}</dl></section>` : ''}
      <section><h4>${tx('bld.location')}</h4><dl>${loc.join('')}</dl></section>
      <section><h4>${tx('bld.transit')}</h4><dl>${trn}</dl></section>
      <section><h4>${tx('bld.services')}</h4><dl>${serv.join('')}</dl></section>`;
    $('drawerBody').querySelectorAll('[data-r]').forEach(bt => bt.onclick = () => setEnd(bt.dataset.r, { x: cx, y: cy, label: titulo }));
    infoEl.style.display = 'none';
    $('drawer').hidden = false; $('drawerBody').scrollTop = 0; document.body.classList.add('drawer', 'lateral'); dirty = true;
  }

  /* =============================== linhas: tabela e painel =============================== */
  const num0 = v => v == null ? '—' : Math.round(v).toLocaleString(LOC);
  const pct0 = v => v == null ? '—' : Math.round(v) + '%';
  const tempo = s => s == null ? '—' : s < 90 ? Math.round(s) + ' s' : fmtT(s);
  // nome de cada parada: rua com nome > lugar com nome por perto > bairro.
  // Se a mesma rua se repete na linha, entra uma referência (rua que cruza ou lugar próximo).
  function nomesParadas(l) {
    if (l._nomes) return l._nomes;
    const RAIO = 90, info = l.paradas.map(([x, y], j) => {
      const ruas = new Map();
      for (const r of D.estradas) { if (r[4] < 0) continue; const b = r.bb; if (x < b[0] - RAIO || x > b[2] + RAIO || y < b[1] - RAIO || y > b[3] + RAIO) continue;
        const p = r[3]; let d = 1e9; for (let i = 2; i < p.length; i += 2) d = Math.min(d, distSeg(x, y, p[i - 2], p[i - 1], p[i], p[i + 1]));
        const n = D.streets[r[4]]; if (d < RAIO && d < (ruas.has(n) ? ruas.get(n) : 1e9)) ruas.set(n, d); }
      const rs = [...ruas].sort((a, b) => a[1] - b[1]).map(r => r[0]);
      let poi = '', pd = 220; for (const p of D.pois) { if (p[0] === 'ene') continue; const d = Math.hypot(p[2] - x, p[3] - y); if (d < pd) { pd = d; poi = lbl(p[1]); } }
      const n = tx('tab.stopN', { n: j + 1 }), bairro = l.pinfo && l.pinfo[j] && l.pinfo[j].bairro;
      const base = rs[0] || poi || bairro || n;
      return { base, ref: rs[1] || (poi !== base && poi) || n };
    });
    const cont = {}; info.forEach(o => { cont[o.base] = (cont[o.base] || 0) + 1; });
    info.forEach(o => { if (cont[o.base] < 2) o.ref = ''; });
    return l._nomes = info;
  }
  const nomeParada = (l, j) => { const o = nomesParadas(l)[j]; return o.ref ? o.base + ' · ' + o.ref : o.base; };
  const nomePar = (l, a, b, sep) => { const x = nomesParadas(l)[a], y = nomesParadas(l)[b];
    if (x.base !== y.base) return x.base + sep + y.base;
    return x.ref && y.ref && x.ref !== y.ref ? x.base + ': ' + x.ref + sep + y.ref : x.base; };
  const nomePontas = l => nomePar(l, ...Linhas.pontas(l), ' ↔ ');
  const nomeTrecho = (l, j) => nomePar(l, j, (j + 1) % l.paradas.length, ' → ');
  const barraOc = o => o == null ? '—' : `<span class="oc"><i><b style="width:${Math.min(100, o)}%;background:${corOcup(o)}"></b></i>${pct0(o)}</span>`;
  const iconeLinha = l => `<span class="dot" style="background:${esc(l.cor)}">${ic(iconeTipo(l), { size: 13, color: '#fff' })}</span>`;

  let ordemTab = { k: 'pax', d: -1 };
  const COLS = [
    ['nome', 'tab.line', r => r.l.nome, null],
    ['pax', 'tab.pax', r => r.c.pax, 'tab.pax.tip'],
    ['cap', 'tab.cap', r => r.c.capSemana, 'tab.cap.tip'],
    ['uso', 'tab.use', r => r.c.uso, 'tab.use.tip'],
    ['max', 'tab.peak', r => r.c.usoMax, 'tab.peak.tip'],
    ['fila', 'tab.queue', r => r.c.maisFila >= 0 ? r.c.fila[r.c.maisFila] : null, 'tab.queue.tip'],
    ['veic', 'tab.veh', r => r.c.veic, 'tab.veh.tip'],
    ['int', 'tab.headway', r => r.c.intervaloS, 'tab.headway.tip'],
    ['volta', 'tab.lap', r => r.c.voltaS, 'tab.lap.tip'],
  ];
  function abrirTabela() {
    const rs = D.linhas.map((l, i) => ({ l, i, c: Linhas.calc(l) })).filter(r => r.c); if (!rs.length) return;
    const val = COLS.find(c => c[0] === ordemTab.k)[2];
    rs.sort((a, b) => { const x = val(a), y = val(b); if (x == null || y == null) return (x == null) - (y == null); return (typeof x === 'string' ? x.localeCompare(y, LOC, { numeric: true }) : x - y) * ordemTab.d; });
    const cab = COLS.map(([k, t, , tip]) => `<th${ordemTab.k === k ? ` aria-sort="${ordemTab.d > 0 ? 'ascending' : 'descending'}"` : ''}><button data-k="${k}"${tip ? ` title="${esc(tx(tip))}"` : ''}>${tx(t)}<span>${ordemTab.k === k ? (ordemTab.d > 0 ? '↑' : '↓') : ''}</span></button></th>`).join('');
    const corpo = rs.map(({ l, i, c }) => `<tr data-l="${i}">
      <td><div class="ln">${iconeLinha(l)}<span><button class="lk">${esc(l.nome)}</button><small>${esc(nomePontas(l))}</small></span></div></td>
      <td>${num0(c.pax)}</td><td>${num0(c.capSemana)}</td><td>${barraOc(c.uso)}</td>
      <td class="tx">${c.cheio >= 0 ? barraOc(c.usoMax) + `<small title="${esc(nomeTrecho(l, c.cheio))}">${esc(nomeTrecho(l, c.cheio))}</small>` : '—'}</td>
      <td class="tx">${c.maisFila >= 0 ? num0(c.fila[c.maisFila]) + `<small title="${esc(nomeParada(l, c.maisFila))}">${esc(nomeParada(l, c.maisFila))}</small>` : '—'}</td>
      <td>${c.veic}<span class="mut">/${c.alvo}</span></td><td>${tempo(c.intervaloS)}</td><td>${tempo(c.voltaS)}</td></tr>`).join('');
    const soma = f => rs.reduce((s, r) => s + (f(r.c) || 0), 0);
    $('dlgBody').innerHTML = `<h3>${tx('tab.title')}</h3>
      <p class="mut" style="font-size:13px;margin:0 0 12px">${tx('tab.sum', { n: rs.length, p: num0(soma(c => c.pax)), v: num0(soma(c => c.veic)) })}</p>
      <div class="rolar"><table class="linhas"><thead><tr>${cab}</tr></thead><tbody>${corpo}</tbody></table></div>
      <p class="mut" style="font-size:12px;margin:10px 0 0">${tx('tab.note')}</p>`;
    $('dlg').classList.add('larga'); $('dlg').hidden = false;
    $('dlgBody').querySelectorAll('th button').forEach(b => b.onclick = () => { const k = b.dataset.k; ordemTab = { k, d: ordemTab.k === k ? -ordemTab.d : k === 'nome' ? 1 : -1 }; abrirTabela(); $('dlgBody').querySelector(`th button[data-k="${k}"]`).focus(); });
    $('dlgBody').querySelectorAll('tr[data-l]').forEach(t => t.onclick = () => { $('dlg').hidden = true; abrirLinha(+t.dataset.l); });
  }
  $('tabBtn').onclick = abrirTabela;

  // enquadra pontos na área livre do mapa (ao lado do painel; no celular, acima dele)
  function enquadrar(pts, sMax) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    const lat = W > 700, aw = lat ? W - 420 : W, ah = lat ? H : H * .45;
    const s = Math.min(sMax || MAXS, Math.max(MINS(), Math.min(aw / ((x1 - x0) * 1.2 + 250), ah / ((y1 - y0) * 1.2 + 250))));
    setView((x0 + x1) / 2 - (lat ? 210 / s : 0), (y0 + y1) / 2 - (lat ? 0 : H * .22 / s), s);
  }
  function abrirLinha(i) {
    const l = D.linhas[i], c = Linhas.calc(l); if (!c) return;
    if (R.open) fecharRota();
    lineOn[i] = true; layers.linhas = true; syncPanel();
    sel = { type: 'line', i };
    const item = (k, v, tip) => `<div${tip ? ` title="${esc(tx(tip))}"` : ''}><dt>${tx(k)}</dt><dd>${v}</dd></div>`;
    const dest = (k, j, txt, v) => j < 0 ? '' : `<button data-j="${j}"><span>${tx(k)}<small>${esc(txt)}</small></span><b>${v}</b></button>`;
    const sinal = v => (v > 0 ? '+' : '−') + num0(Math.abs(v));
    const destaques = dest('line.peak', c.cheio, c.cheio >= 0 ? nomeTrecho(l, c.cheio) : '', pct0(c.usoMax))
      + dest('line.fills', c.enche, c.enche >= 0 ? nomeParada(l, c.enche) : '', sinal(c.enche >= 0 ? c.saldo[c.enche] : 0))
      + dest('line.empties', c.esvazia, c.esvazia >= 0 ? nomeParada(l, c.esvazia) : '', sinal(c.esvazia >= 0 ? c.saldo[c.esvazia] : 0))
      + dest('line.queue', c.maisFila, c.maisFila >= 0 ? nomeParada(l, c.maisFila) : '', num0(c.fila[c.maisFila]));
    const passos = l.paradas.map((p, j) => { const t = c.lot[j], sd = c.saldo[j], o = t ? t.occupancy : null;
      return `<li><button data-j="${j}"><span class="tr" style="--c:${corOcup(o)};--w:${t ? 4 + Math.round(Math.min(100, o) / 12) : 4}px;--l:${esc(l.cor)}"></span>
        <span class="np">${esc(nomeParada(l, j))}<small>${tx('line.waiting', { n: num0(c.fila[j]) })}${t ? ' · ' + tx('line.onboard', { p: num0(t.passengers), c: num0(t.capacity) }) : ''}</small></span>
        <span class="sd ${sd == null || Math.abs(sd) < .5 ? '' : sd > 0 ? 'up' : 'dn'}">${sd == null || Math.abs(sd) < .5 ? '' : sinal(sd)}</span><span class="po" style="color:${corOcup(o)}">${pct0(o)}</span></button></li>`; }).join('');
    $('drawerBody').innerHTML = `<span class="tag" style="background:${esc(l.cor)}">${esc(tipoLinha(l))}</span><h2>${esc(l.nome)}</h2><p class="sub">${esc(nomePontas(l))}</p>
      <div class="acts"><button class="btn" id="voltaTab">${ic('table', { size: 16 })} ${tx('tab.open')}</button></div>
      <section><h4>${tx('line.usage')}</h4><dl>${item('tab.pax', num0(c.pax), 'tab.pax.tip')}${item('tab.cap', num0(c.capSemana), 'tab.cap.tip')}${item('tab.use', barraOc(c.uso), 'tab.use.tip')}</dl></section>
      <section><h4>${tx('line.service')}</h4><dl>${item('tab.veh', tx('line.vehOf', { v: c.veic, a: c.alvo }), 'tab.veh.tip')}${item('line.seats', num0(c.lug))}${item('tab.headway', tempo(c.intervaloS), 'tab.headway.tip')}${item('tab.lap', tempo(c.voltaS), 'tab.lap.tip')}${item('line.length', c.km ? Config.html('longo', c.km * 1000) : '—')}</dl></section>
      <section class="dest"><h4>${tx('line.highlights')}</h4>${destaques}</section>
      <section><h4>${tx('line.profile')}</h4><p class="note" style="margin:0 0 6px">${tx('line.profile.note')}</p><ol class="perfil">${passos}</ol></section>`;
    $('voltaTab').onclick = abrirTabela;
    $('drawerBody').querySelectorAll('[data-j]').forEach(b => b.onclick = () => { const p = l.paradas[+b.dataset.j]; sel = { type: 'line', i, x: p[0], y: p[1] }; enquadrar([p], .6); dirty = true; });
    infoEl.style.display = 'none';
    $('drawer').hidden = false; $('drawerBody').scrollTop = 0; document.body.classList.add('drawer', 'lateral');
    enquadrar(l.paradas);
  }

  /* =============================== rotas =============================== */
  const R = { open: false, mode: 'car', a: null, b: null, picking: null, res: null };
  function rotuloPonto(x, y) { const v = nearestRoad(x, y); return v && v.r[4] >= 0 && v.d < 150 ? tx('route.near', { name: D.streets[v.r[4]] }) : tx('route.point'); }
  function abrirRota() { R.open = true; $('route').hidden = false; document.body.classList.add('lateral'); $('dirBtn').classList.add('on'); dirty = true; }
  function fecharRota() {
    R.open = false; R.a = R.b = R.res = R.picking = null; $('route').hidden = true; $('dirBtn').classList.remove('on'); $('rA').value = $('rB').value = ''; $('rRes').innerHTML = ''; $('rResults').style.display = 'none';
    cvs.classList.remove('pick'); if ($('drawer').hidden) document.body.classList.remove('lateral'); dirty = true;
  }
  function setEnd(w, pt) {
    R[w] = pt; abrirRota(); $(w === 'a' ? 'rA' : 'rB').value = pt.label;
    const o = w === 'a' ? 'b' : 'a'; R.picking = R[o] ? null : o; $('rResults').style.display = 'none';
    if (R.a && R.b && W <= 700) esconderDrawer();   // no celular o mapa precisa aparecer
    calcular();
  }
  function calcular() {
    document.querySelectorAll('#route .pick').forEach(b => b.classList.toggle('on', R.picking === b.dataset.p));
    cvs.classList.toggle('pick', !!R.picking);
    const hint = $('rHint'); hint.hidden = !R.picking; hint.textContent = R.picking ? tx(R.picking === 'a' ? 'route.pickStart' : 'route.pickEnd') : '';
    R.res = null; const out = $('rRes'); out.innerHTML = '';
    if (R.a && R.b) {
      if (!D._grafo) D._grafo = Rotas.build(D.estradas);
      if (R.mode === 'transit') { calcularTransito(out); dirty = true; return; }
      // carro: se a origem/destino fica fora da rua, o carro vai até o ponto com a menor caminhada (pelos caminhos) e o resto é a pé
      const pcA = R.mode === 'car' ? Rotas.pontoCarro(D._grafo, R.a.x, R.a.y) : null, pcB = R.mode === 'car' ? Rotas.pontoCarro(D._grafo, R.b.x, R.b.y) : null;
      const r = Rotas.route(D._grafo, R.mode, pcA || R.a, pcB || R.b); R.res = r;
      if (!r) out.innerHTML = '<p>' + tx('route.none') + '</p>';
      else {
        const nomes = []; r.ruas.forEach(([i, m]) => { if (i >= 0 && m >= 120) { const n = D.streets[i]; if (nomes[nomes.length - 1] !== n) nomes.push(n); } });
        // carro: onde ele não chega (prédio no meio do parque, por exemplo), as pontas viram caminhada pelos caminhos
        let aPeM = 0;
        if (R.mode === 'car') {
          const pe = (P, Q) => Rotas.route(D._grafo, 'walk', P, Q);
          r.peA = pcA ? pe(R.a, pcA) : null;
          r.peB = pcB ? pe(pcB, R.b) : null;
          for (const w of [r.peA, r.peB]) if (w) { const m = w.metros + w.ligA.dist + w.ligB.dist; aPeM += m; r.metros += m; r.segundos += w.segundos + (w.ligA.dist + w.ligB.dist) / 1.4; }
        }
        const longe = Math.max(r.peA ? Math.max(r.peA.ligA.dist, r.peA.ligB.dist) : r.ligA.dist, r.peB ? Math.max(r.peB.ligA.dist, r.peB.ligB.dist) : r.ligB.dist);
        out.innerHTML = `<div class="big">${fmtT(r.segundos)} <span>· ${fmtM(r.metros)}</span></div>
          ${nomes.length ? `<p>${tx('route.via', { names: nomes.slice(0, 4).map(esc).join(' › ') + (nomes.length > 4 ? ' › …' : '') })}</p>` : ''}`;
        fitRota(r);
      }
    }
    dirty = true;
  }
  const rotaPts = r => r.legs ? [].concat(...r.legs.map(l => l.pts)) : r.pts;
  function calcularTransito(out) {
    if (!D._transito) D._transito = Rotas.buildTransit(D.linhas, D._grafo);
    const r = Rotas.transit(D._transito, D._grafo, R.a, R.b);
    if (r.semLinhas) { out.innerHTML = '<p>' + tx('route.noLines') + '</p>'; return; }
    if (r.semCaminho) { out.innerHTML = `<p>${tx('route.noCombo')}${isFinite(r.aPe) ? ' ' + tx('route.walkWould', { t: fmtT(r.aPe) }) : ''}</p>`; return; }
    if (r.aPeMelhor) {
      const w = Rotas.route(D._grafo, 'walk', R.a, R.b); R.res = w;
      out.innerHTML = `<div class="big">${fmtT(w ? w.segundos : r.aPe)} <span>· ${tx('route.onFoot')}</span></div><p>${tx('route.walkBetter')}</p>`;
      if (w) fitRota(w); return;
    }
    R.res = r;
    const nomeParada = i => { const st = r.stops[i], v = nearestRoad(st.x, st.y); return v ? nomeVia(v.r) : tx('route.unnamed'); };
    const itens = r.legs.map(l => {
      if (l.tipo === 'walk') return l.m < 30 ? '' : `<li><span class="lg">${ic('footprints', { size: 15, color: '#fff' })}</span><div>${tx('route.walkLeg', { d: fmtM(l.m) })} <span class="mut">· ${fmtT(l.t)}</span></div></li>`;
      const ln = D.linhas[l.linha];
      return `<li><span class="lg" style="background:${ln.cor}">${ic(iconeTipo(ln), { size: 15, color: '#fff' })}</span><div><b>${esc(ln.nome)}</b> · ${tx(l.paradas > 1 ? 'route.stopsN' : 'route.stops1', { n: l.paradas })} <span class="mut">· ${fmtT(l.t)} + ${tx('route.wait', { t: fmtT(l.espera) })}</span>
        <small>${tx('route.board', { name: esc(nomeParada(l.de)) })}<br>${tx('route.alight', { name: esc(nomeParada(l.para)) })}</small></div></li>`;
    }).join('');
    out.innerHTML = `<div class="big">${fmtT(r.segundos)} <span>· ${fmtM(r.metros)}</span></div><ol class="legs">${itens}</ol>`;
    fitRota(r);
  }
  function fitRota(r) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const pts = rotaPts(r).slice(); pts.push(R.a.x, R.a.y, R.b.x, R.b.y);
    for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
    const lat = W > 700, aw = lat ? W - 420 : W, ah = lat ? H : H * .45;
    const sc = Math.min(MAXS, Math.max(MINS(), Math.min(aw / ((x1 - x0) * 1.3 + 250), ah / ((y1 - y0) * 1.3 + 250))));
    setView((x0 + x1) / 2 - (lat ? 210 / sc : 0), (y0 + y1) / 2 - (lat ? 0 : -(H * .22) / sc), sc);
  }
  function drawRoute() {
    if (!R.open) return;
    const r = R.res;
    if (r && r.legs) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const tr = pts => { ctx.beginPath(); for (let i = 0; i < pts.length; i += 2) i ? ctx.lineTo(sx(pts[i]), sy(pts[i + 1])) : ctx.moveTo(sx(pts[i]), sy(pts[i + 1])); ctx.stroke(); };
      for (const l of r.legs) {
        if (l.tipo === 'walk') { ctx.setLineDash([2, 7]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; tr(l.pts); ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = 3.5; tr(l.pts); ctx.setLineDash([]); }
        else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; tr(l.pts); ctx.strokeStyle = D.linhas[l.linha].cor; ctx.lineWidth = 6.5; tr(l.pts);
          for (const i of [l.de, l.para]) { const st = r.stops[i]; ctx.beginPath(); ctx.arc(sx(st.x), sy(st.y), 6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = D.linhas[l.linha].cor; ctx.stroke(); } }
      }
    } else if (r) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const tr = () => { ctx.beginPath(); for (let i = 0; i < r.pts.length; i += 2) i ? ctx.lineTo(sx(r.pts[i]), sy(r.pts[i + 1])) : ctx.moveTo(sx(r.pts[i]), sy(r.pts[i + 1])); ctx.stroke(); };
      ctx.setLineDash([]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; tr(); ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = 5.5; tr();
      ctx.setLineDash([2, 7]); ctx.strokeStyle = '#1a73e8'; ctx.lineWidth = 3;
      const reta = l => { if (l.dist < 3) return; ctx.beginPath(); ctx.moveTo(sx(l.de[0]), sy(l.de[1])); ctx.lineTo(sx(l.ate[0]), sy(l.ate[1])); ctx.stroke(); };
      [[r.ligA, r.peA], [r.ligB, r.peB]].forEach(([l, w]) => {
        if (!w) return reta(l);   // sem caminhada calculada: ligação reta curta até a via
        ctx.beginPath(); for (let i = 0; i < w.pts.length; i += 2) i ? ctx.lineTo(sx(w.pts[i]), sy(w.pts[i + 1])) : ctx.moveTo(sx(w.pts[i]), sy(w.pts[i + 1])); ctx.stroke();
        reta(w.ligA); reta(w.ligB);
      });
      ctx.setLineDash([]);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 12px Roboto,Arial,sans-serif';
    [['a', 'A', '#188038'], ['b', 'B', '#d93025']].forEach(([k, t, col]) => { const e = R[k]; if (!e) return; const x = sx(e.x), y = sy(e.y);
      ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(t, x, y + .5); });
  }
  $('dirBtn').onclick = () => { R.open ? fecharRota() : abrirRota(); };
  $('routeX').onclick = fecharRota;
  document.querySelectorAll('#routeMode button').forEach(b => b.onclick = () => { R.mode = b.dataset.m; document.querySelectorAll('#routeMode button').forEach(x => x.classList.toggle('on', x === b)); calcular(); });
  document.querySelectorAll('#route .pick').forEach(b => b.onclick = () => { R.picking = R.picking === b.dataset.p ? null : b.dataset.p; calcular(); });
  // busca dentro dos campos A/B
  let campo = null;
  function buscaCampo(w) {
    campo = w; const inp = $(w === 'a' ? 'rA' : 'rB'), t = norm(inp.value.trim()), box = $('rResults');
    if (!t) { box.style.display = 'none'; return; }
    const toks = t.split(/\s+/), lista = idx.filter(i => i.xy && toks.every(k => norm(i.t + ' ' + i.sub + ' ' + (i.kw || '')).includes(k))).slice(0, 8);
    box.innerHTML = lista.length ? lista.map((r, i) => `<div data-i="${i}"><span class="dot" style="background:${r.col}">${dotIcon(r.g)}</span><span>${esc(r.t)}<small>${esc(r.sub)}</small></span></div>`).join('') : '<div style="color:var(--mut)">' + tx('search.none') + '</div>';
    box.style.display = 'block'; box._l = lista;
  }
  ['a', 'b'].forEach(w => { const inp = $(w === 'a' ? 'rA' : 'rB'); inp.addEventListener('input', () => { R[w] = null; R.res = null; $('rRes').innerHTML = ''; dirty = true; buscaCampo(w); }); inp.addEventListener('focus', () => buscaCampo(w)); });
  $('rResults').addEventListener('click', e => { const d = e.target.closest('div[data-i]'); if (!d) return; const r = $('rResults')._l[+d.dataset.i]; setEnd(campo, { x: r.xy[0], y: r.xy[1], label: r.t }); });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#route')) $('rResults').style.display = 'none'; });

  /* =============================== busca =============================== */
  let idx = [], shown = [], hi = -1;
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const SYN = { hea: 'hospital saude clinica medico pronto socorro clinic health medical sanidad salud hospital urgencias', fire: 'bombeiro bombeiros incendio fire station firefighters bomberos incendio parque', pol: 'policia delegacia seguranca police station comisaria seguridad', edu: 'escola colegio universidade faculdade ensino biblioteca educacao school college university education library escuela instituto universidad educacion biblioteca', trn: 'transporte estacao terminal ponto taxi aeroporto aviao porto navio onibus trem carga transport station terminal stop taxi airport plane port ship bus train cargo estacion parada aeropuerto avion puerto barco autobus tren', gar: 'lixo aterro residuos incineracao garbage landfill waste incinerator basura vertedero residuos incineradora', fun: 'cemiterio funeraria crematorio cemetery crematory deathcare cementerio funeraria crematorio', wat: 'agua saneamento captacao water pumping treatment saneamiento toma', ene: 'energia eletrica usina turbina barragem power electricity plant turbine dam electricidad electrica central presa', mon: 'monumento lazer turismo esporte monument leisure tourism sports ocio turismo deporte', svc: 'servico correio service post office servicio correos' };
  function construirBusca() {
    idx = [];
    const cnt = {}, tot = {}; D.pois.forEach(p => tot[p[1]] = (tot[p[1]] || 0) + 1);
    D.pois.forEach(p => { const n = cnt[p[1]] = (cnt[p[1]] || 0) + 1; p.ord = tot[p[1]] > 1 ? ' ' + tx('search.of', { i: n, n: tot[p[1]] }) : ''; });
    D.pois.forEach(p => idx.push({ xy: [p[2], p[3]], kw: (SYN[p[0]] || '') + ' ' + lbl(D.cats[p[0]][0]) + ' ' + p[1], t: lbl(p[1]) + p.ord, sub: (p[6] ? nomeModo(p[6]) : lbl(D.cats[p[0]][0])) + (p[5] ? ' · ' + p[5] : ''), col: D.cats[p[0]][1], g: iconePoi(p), go: () => { setView(p[2], p[3], Math.max(view.s, .5)); selectPOI(p); } }));
    D.areas.forEach(a => idx.push({ xy: [a[2], a[3]], t: a[1], sub: a[0] === 'dist' ? tx('search.district') : lbl(a[4]), col: a[0] === 'dist' ? '#5f6368' : '#188038', g: a[0] === 'dist' ? 'map-pinned' : 'trees', go: () => { setView(a[2], a[3], Math.max(view.s, .12)); selectArea(a); } }));
    D.linhas.forEach((l, i) => idx.push({ xy: l.paradas[0], t: l.nome, sub: (l.tipo === 'Bus' ? tx('search.busLine') : l.tipo === 'Tram' ? tx('search.tramLine') : l.tipo === 'Train' ? tx('search.trainLine') : nomeLinha(l)) + ' · ' + tx('search.stops', { n: l.paradas.length }), col: l.cor, g: iconeTipo(l), go: () => { if (l.info) abrirLinha(i); else { lineOn[i] = true; layers.linhas = true; syncPanel(); fitPoints(l.paradas); } } }));
    // ruas: uma entrada por nome (a via mais longa)
    const rep = new Map(); labelRoads.forEach(r => { const o = rep.get(r[4]); if (!o || r.len > o.len) rep.set(r[4], r); });
    D.estradas.forEach(r => { if (r[4] >= 0 && !rep.has(r[4])) rep.set(r[4], r); });
    rep.forEach((r, i) => { const c = r.lab ? [r.lab[0], r.lab[1]] : [(r.bb[0] + r.bb[2]) / 2, (r.bb[1] + r.bb[3]) / 2];
      idx.push({ xy: c, kw: tx('search.kw.street'), t: D.streets[i], sub: KIND_PT[r[0]] || tx('road.generic'), col: '#80868b', g: 'route', go: () => { setView(c[0], c[1], Math.max(view.s, .35)); selectRoad(r, c[0], c[1]); } }); });
    // edifícios com nome próprio
    const nomesPoi = new Set(D.pois.map(p => p[1]));
    D.predios.forEach(b => { if (b[3] == null || nomesPoi.has(D.bnames[b[3]])) return; idx.push({ xy: b.c, kw: tx('search.kw.building'), t: D.bnames[b[3]], sub: lbl(D.labels[b[1]]), col: catColor(b[0]), g: 'building-2', go: () => { setView(b.c[0], b.c[1], Math.max(view.s, .6)); selectBld(b); } }); });
  }
  function fitPoints(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    setView((x0 + x1) / 2, (y0 + y1) / 2, Math.min(MAXS, Math.min(W / ((x1 - x0) * 1.3 + 200), H / ((y1 - y0) * 1.3 + 200)))); }
  const q = $('q'), res = $('results'), clr = $('clear');
  function renderResults() {
    const t = norm(q.value.trim()); clr.style.display = q.value ? 'flex' : 'none';
    if (!t) { res.style.display = 'none'; return; }
    const toks = t.split(/\s+/); shown = idx.filter(i => { const h = norm(i.t + ' ' + i.sub + ' ' + (i.kw || '')); return toks.every(k => h.includes(k)); }).slice(0, 14); hi = -1;
    res.innerHTML = shown.length ? shown.map((r, i) => `<div data-i="${i}"><span class="dot" style="background:${r.col}">${dotIcon(r.g)}</span><span>${esc(r.t)}<small>${esc(r.sub)}</small></span></div>`).join('') : '<div style="color:var(--mut)">' + tx('search.noneHint') + '</div>';
    res.style.display = 'block';
  }
  q.addEventListener('input', renderResults);
  q.addEventListener('focus', () => { if (q.value || !D) return; shown = [];
    res.innerHTML = Object.entries(D.cats).filter(([k]) => k !== 'ene').map(([k, c]) => `<div data-cat="${esc(lbl(c[0]))}"><span class="dot" style="background:${c[1]}">${dotIcon(ICON_CAT[k] || 'building-2')}</span><span>${esc(lbl(c[0]))}</span></div>`).join(''); res.style.display = 'block'; });
  q.addEventListener('keydown', e => { if (e.key === 'ArrowDown') hi = Math.min(shown.length - 1, hi + 1); else if (e.key === 'ArrowUp') hi = Math.max(0, hi - 1);
    else if (e.key === 'Enter') { pick(hi < 0 ? 0 : hi); return; } else if (e.key === 'Escape') { q.value = ''; renderResults(); return; } else return;
    [...res.children].forEach((c, i) => c.classList.toggle('sel', i === hi)); e.preventDefault(); });
  res.addEventListener('click', e => { const c = e.target.closest('div[data-cat]'); if (c) { q.value = c.dataset.cat; renderResults(); q.focus(); return; } const d = e.target.closest('div[data-i]'); if (d) pick(+d.dataset.i); });
  function pick(i) { const r = shown[i]; if (!r) return; res.style.display = 'none'; q.blur(); r.go(); }
  clr.onclick = () => { q.value = ''; renderResults(); q.focus(); };

  /* =============================== painel de camadas =============================== */
  const panel = $('panel');
  $('layersBtn').onclick = () => { panel.style.display = panel.style.display === 'block' ? 'none' : 'block'; };
  panel.querySelectorAll('[data-base]').forEach(b => b.onclick = () => { base = b.dataset.base; panel.querySelectorAll('[data-base]').forEach(x => x.classList.toggle('on', x === b)); dirty = true; });
  document.querySelectorAll('#corModo button').forEach(b => b.onclick = () => { corModo = b.dataset.c; document.querySelectorAll('#corModo button').forEach(x => x.classList.toggle('on', x === b)); legendaDens(); dirty = true; });
  // símbolo de cada camada: imita como ela aparece no mapa (24 x 16)
  const degrade = (id, h) => `<defs><linearGradient id="${id}"><stop offset="0" stop-color="#1e8e3e"/><stop offset=".38" stop-color="#f9ab00"/><stop offset=".7" stop-color="#e8710a"/><stop offset="1" stop-color="#d93025"/></linearGradient></defs>${h}`;
  const SIMB = {
    predios: '<rect x="2" y="3" width="8" height="10" fill="#f6d9bd" stroke="#c9a98a" stroke-width=".8"/><rect x="11.5" y="1.5" width="5" height="11.5" fill="#eeb08e" stroke="#c08a6c" stroke-width=".8"/><rect x="18" y="5" width="4.5" height="8" fill="#a9c8ef" stroke="#7f9dc4" stroke-width=".8"/>',
    vias: '<path d="M1 11.5H23" stroke="#b5b9be" stroke-width="5.5"/><path d="M1 11.5H23" stroke="#fff" stroke-width="3.6"/><path d="M1 4.5H23" stroke="#dd9a28" stroke-width="5.5"/><path d="M1 4.5H23" stroke="#fbc56a" stroke-width="3.6"/>',
    transito: degrade('gTr', '<rect x="1" y="5" width="22" height="6" rx="3" fill="url(#gTr)"/>'),
    lotacao: degrade('gLo', '<path d="M1.5 7Q12 6.4 21.5 3a2 2 0 0 1 1.5 2v6a2 2 0 0 1-1.5 2Q12 9.6 1.5 9Z" fill="url(#gLo)"/>'),
    semaforos: '<rect x="8.5" y="0" width="7" height="16" rx="3" fill="#3c4043"/><circle cx="12" cy="3.4" r="1.7" fill="#ea4335"/><circle cx="12" cy="8" r="1.7" fill="#fbbc04"/><circle cx="12" cy="12.6" r="1.7" fill="#34a853"/>',
    ruas: '<path d="M1 13.5H23" stroke="#c4c7cc" stroke-width="2.4"/><text x="12" y="9.5" text-anchor="middle" font-size="10.5" font-weight="600" style="fill:var(--tx2)">Aa</text>',
    trilhos: '<path d="M1 8H23" stroke="#6d7278" stroke-width="5"/><path d="M2 8H23" stroke="#fff" stroke-width="2.4" stroke-dasharray="4 3"/>',
    rotulos: '<circle cx="4.5" cy="8" r="3.8" fill="#d93025"/><text x="10" y="12" font-size="11" font-weight="600" fill="#d93025">Ab</text>',
    nomes: '<text x="12" y="12" text-anchor="middle" font-size="10.5" font-weight="700" letter-spacing="1.5" style="fill:var(--mut)">AB</text>',
    distritos: '<path d="M4 4.5C7 .5 12 2.5 15.5 1.8S23 5 22 9s-5 5.5-9 4.7S3.5 15.5 2 11.5 2 7 4 4.5Z" fill="rgba(66,133,244,.2)" stroke="#5f6368" stroke-width="1.2" stroke-dasharray="3 2"/>',
    energia: '<path d="M1 8H23" stroke="#f9ab00" stroke-width="1.6" stroke-dasharray="4 3"/>',
    desejos: '<path d="M2 13.5Q10 0 20 8" fill="none" stroke="#7b1fa2" stroke-opacity=".6" stroke-width="2.8"/><path d="M23 11.5 16.5 10.5 20.5 5Z" fill="#7b1fa2"/>',
  };
  const simb = k => `<svg class="simb" viewBox="0 0 24 16" width="24" height="16" aria-hidden="true">${SIMB[k]}</svg>`;
  const simbLinha = cor => `<svg class="simb" viewBox="0 0 24 16" width="24" height="16" aria-hidden="true"><path d="M2 8H22" stroke="${esc(cor)}" stroke-width="4" stroke-linecap="round"/><circle cx="12" cy="8" r="3.6" fill="#fff" stroke="${esc(cor)}" stroke-width="2"/></svg>`;
  const simbPoi = k => `<span class="simb pino" style="background:${D.cats[k][1]}">${ic(ICON_CAT[k] || 'building-2', { size: 11, color: '#fff' })}</span>`;
  const LAYER_DEF = [['predios', tx('layer.buildings')], ['vias', tx('layer.roads')], ['transito', tx('layer.traffic')], ['semaforos', tx('layer.lights')], ['ruas', tx('layer.streetNames')], ['trilhos', tx('layer.rail')],
    ['nomes', tx('layer.areaNames')], ['distritos', tx('layer.districts')], ['energia', tx('layer.power')], ['desejos', tx('layer.desire')]];
  function mkCheck(container, label, simbolo, get, set) { const l = document.createElement('label'), c = document.createElement('input'); c.type = 'checkbox'; c.checked = get(); c.onchange = () => { set(c.checked); dirty = true; };
    const t = document.createElement('span'); t.textContent = label; l.append(c); l.insertAdjacentHTML('beforeend', simbolo); l.append(t); container.append(l); }
  // seção com chave geral no título: desligada, some do mapa e recolhe a lista
  function mkSecao(tituloId, caixaId, camada, rotulo) {
    const h = $(tituloId); h.querySelectorAll('input').forEach(x => x.remove());
    const c = document.createElement('input'); c.type = 'checkbox'; c.className = 'chave'; c.setAttribute('role', 'switch'); c.setAttribute('aria-label', rotulo); c.title = rotulo; c.checked = layers[camada];
    const ver = () => { $(caixaId).hidden = !layers[camada]; }; ver();
    c.onchange = () => { layers[camada] = c.checked; ver(); dirty = true; }; h.append(c);
  }
  function construirPainel() {
    ['layerList', 'lineList', 'poiList', 'lotBox', 'rotBox'].forEach(id => $(id).innerHTML = '');
    const tem = { distritos: !!D._dist, transito: D.estradas.some(r => r[6] && r[6][5] != null), semaforos: !!(D.semaforos && D.semaforos.length), desejos: !!D.od };
    const camada = (caixa, k, n) => mkCheck($(caixa), n, simb(k), () => layers[k], v => { layers[k] = v; if (k === 'lotacao') legendaLot(); else legendaExtra(); });
    LAYER_DEF.forEach(([k, n]) => { if (tem[k] !== false) camada('layerList', k, n); });
    mkSecao('linhasH', 'linhasBox', 'linhas', tx('panel.linesToggle')); mkSecao('poisH', 'poisBox', 'pois', tx('panel.poisToggle'));
    if (D.linhas.some(l => l.pinfo)) camada('lotBox', 'lotacao', tx('layer.load'));
    camada('rotBox', 'rotulos', tx('layer.poiNames'));
    $('tabBtn').hidden = !D.linhas.some(l => l.info);
    legendaLot(); legendaExtra();
    D.linhas.forEach((l, i) => mkCheck($('lineList'), l.nome, simbLinha(l.cor), () => lineOn[i], v => lineOn[i] = v));
    Object.entries(D.cats).forEach(([k, c]) => { if (k !== 'ene') mkCheck($('poiList'), lbl(c[0]), simbPoi(k), () => poiOn[k], v => poiOn[k] = v); });
  }
  function syncPanel() { document.querySelectorAll('#lineList input').forEach((c, i) => c.checked = lineOn[i]); mkSecao('linhasH', 'linhasBox', 'linhas', tx('panel.linesToggle')); dirty = true; }

  /* =============================== origem e destino =============================== */
  const MODO_PT = new Proxy({}, { get: (o, k) => typeof k === 'string' && tx('mode.' + k) !== 'mode.' + k ? tx('mode.' + k) : undefined });
  const MOTIVO_PT = new Proxy({}, { get: (o, k) => typeof k === 'string' && tx('purpose.' + k) !== 'purpose.' + k ? tx('purpose.' + k) : undefined });
  const NAO_PUBLICO = new Set(['walk', 'bike', 'car', 'taxi']);
  function abrirOD() {
    const od = D.od; if (!od) return;
    const O = odBairros(), modos = od.modes || [];
    const nomesModo = bits => { const a = []; modos.forEach((m, i) => { if (bits & (1 << i)) a.push(MODO_PT[m] || m); }); return a.join(' + ') || '—'; };
    const publico = bits => modos.some((m, i) => (bits & (1 << i)) && !NAO_PUBLICO.has(m));
    let tot = 0, tur = 0, pub = 0; const porModo = new Map(), porMotivo = new Map(), prod = new Map(), atr = new Map(), parPub = new Map();
    for (const [f, t, bits, mot, turista, n] of od.districts) {
      tot += n; if (turista) tur += n; if (publico(bits)) { pub += n; parPub.set(f + '|' + t, (parPub.get(f + '|' + t) || 0) + n); }
      porModo.set(bits, (porModo.get(bits) || 0) + n); porMotivo.set(mot, (porMotivo.get(mot) || 0) + n);
      prod.set(f, (prod.get(f) || 0) + n); atr.set(t, (atr.get(t) || 0) + n);
    }
    const pct = n => tot ? (100 * n / tot).toLocaleString(LOC, { maximumFractionDigits: n / tot < .1 ? 1 : 0 }) + '%' : '—';
    const barra = (n, cor) => `<span style="display:inline-block;height:8px;width:${Math.max(2, 120 * n / (tot || 1))}px;background:${cor};border-radius:3px;vertical-align:middle;margin-right:6px"></span>`;
    const tab = (cab, linhas) => `<table style="width:100%;border-collapse:collapse;font-size:13px"><tr>${cab.map(c => `<th style="text-align:left;border-bottom:1px solid var(--line);padding:3px 4px">${c}</th>`).join('')}</tr>${linhas.map(l => `<tr>${l.map(c => `<td style="padding:3px 4px;border-bottom:1px solid var(--hover)">${c}</td>`).join('')}</tr>`).join('')}</table>`;
    const modosOrd = [...porModo].sort((a, b) => b[1] - a[1]).slice(0, 12);
    const motOrd = [...porMotivo].sort((a, b) => b[1] - a[1]);
    const pares = O.lst.slice().sort((a, b) => b.n - a.n).slice(0, 20);
    const bairros = [...new Set([...prod.keys(), ...atr.keys()])].sort((a, b) => ((prod.get(b) || 0) + (atr.get(b) || 0)) - ((prod.get(a) || 0) + (atr.get(a) || 0)));
    $('dlgBody').innerHTML = `<h3>${tx('od.title')}</h3>
      <p class="mut" style="font-size:13px">${tx('od.intro', { tot: tot.toLocaleString(LOC), done: (od.completed || 0).toLocaleString(LOC), on: (od.ongoing || 0).toLocaleString(LOC) })}</p>
      <p>${tx('od.share', { pub: pct(pub), tur: pct(tur) })}</p>
      <h4>${tx('od.how')}</h4>${tab([tx('od.mode'), tx('od.trips'), ''], modosOrd.map(([b, n]) => [esc(nomesModo(b)), n.toLocaleString(LOC), barra(n, publico(b) ? '#1a73e8' : '#9aa0a6') + pct(n)]))}
      <h4>${tx('od.why')}</h4>${tab([tx('od.purpose'), tx('od.trips'), ''], motOrd.map(([m, n]) => [esc(MOTIVO_PT[od.purposes[m]] || od.purposes[m]), n.toLocaleString(LOC), barra(n, '#7b1fa2') + pct(n)]))}
      <h4>${tx('od.flows')}</h4>${tab([tx('od.pair'), tx('od.trips'), tx('od.transitShare')], pares.map(e => [esc(O.nome(e.f)) + ' → ' + esc(O.nome(e.t)), e.n.toLocaleString(LOC), Math.round(100 * (parPub.get(e.f + '|' + e.t) || 0) / e.n) + '%']))}
      <h4>${tx('od.byDistrict')}</h4>${tab([tx('od.district'), tx('od.leave'), tx('od.arrive')], bairros.map(id => [esc(O.nome(id)), (prod.get(id) || 0).toLocaleString(LOC), (atr.get(id) || 0).toLocaleString(LOC)]))}`;
    $('dlg').hidden = false;
  }
  $('odBtn').onclick = abrirOD;

  /* =============================== menus do mapa =============================== */
  const MENUS = [['exportBtn', 'exportMenu'], ['moreBtn', 'moreMenu']];
  const fecharMenus = () => MENUS.forEach(([, m]) => { $(m).hidden = true; });
  MENUS.forEach(([b, m]) => { $(b).onclick = e => { e.stopPropagation(); const abrir = $(m).hidden; fecharMenus(); $(m).hidden = !abrir; }; });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu,#exportBtn,#moreBtn')) fecharMenus(); });
  $('moreMenu').addEventListener('click', e => { if (e.target.closest('button')) fecharMenus(); });
  $('exportMenu').addEventListener('click', e => { const b = e.target.closest('[data-exp]'); if (!b) return; fecharMenus(); exportar(b.dataset.exp); });

  /* =============================== exportação =============================== */
  const nomeArq = ext => (($('tCity').textContent || D.cidade || 'mapa').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'mapa') + '.' + ext;
  function baixar(blob, nome) {
    const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = nome;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  async function exportar(tipo) {
    if (!D) return;
    try {
      if (tipo === 'png') baixar(await exportPNG(), nomeArq('png'));
      else if (tipo === 'svg') baixar(new Blob([exportSVG()], { type: 'image/svg+xml' }), nomeArq('svg'));
      else if (tipo === 'geojson') baixar(new Blob([JSON.stringify(exportGeoJSON())], { type: 'application/geo+json' }), nomeArq('geojson'));
    } catch (e) { console.error(e); alert(tx('exp.fail')); }
  }

  // PNG: a vista atual redesenhada em resolução maior, sem a seleção
  function exportPNG() {
    return new Promise((ok, falha) => {
      const sel0 = sel, k = Math.min(4, Math.max(2, DPR * 2));
      sel = null; DPR = k; cvs.width = Math.round(W * k); cvs.height = Math.round(H * k); ctx.setTransform(k, 0, 0, k, 0, 0);
      draw();
      cvs.toBlob(b => { sel = sel0; resize(); b ? ok(b) : falha(new Error('toBlob')); }, 'image/png');
    });
  }

  // SVG: a mesma vista em vetor (coordenadas da tela, como o canvas)
  function exportSVG() {
    const n = v => Math.round(v * 10) / 10, X = x => n(sx(x)), Y = y => n(sy(y)), s = view.s;
    const pd = (p, fechar) => { let d = 'M' + X(p[0]) + ' ' + Y(p[1]); for (let i = 2; i < p.length; i += 2) d += 'L' + X(p[i]) + ' ' + Y(p[i + 1]); return fechar ? d + 'Z' : d; };
    const out = [];
    const linhaSvg = (d, cor, w, extra) => { extra = extra || ''; if (d) out.push(`<path d="${d}" fill="none" stroke="${cor}" stroke-width="${n(w)}"${/stroke-linecap/.test(extra) ? '' : ' stroke-linecap="round"'} stroke-linejoin="round"${extra}/>`); };
    const dash = a => a && a.length ? ` stroke-dasharray="${a.map(n).join(' ')}"` : '';
    const grupoD = list => { let d = ''; for (const r of list) if (visible(r.bb, 40)) d += pd(r[3]); return d; };
    const texto = (t, x, y, o) => `<text x="${n(x)}" y="${n(y)}"${o.rot ? ` transform="rotate(${n(o.rot)} ${n(x)} ${n(y)})"` : ''} font-family="Roboto,Arial,sans-serif" font-size="${o.size}" font-weight="${o.weight || 500}"${o.italic ? ' font-style="italic"' : ''} text-anchor="${o.anchor || 'middle'}" dominant-baseline="central" fill="${o.fill}" stroke="${o.halo}" stroke-width="${o.hw}" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`;

    // fundo: cor da água + recorte da imagem base
    out.push(`<rect width="${W}" height="${H}" fill="${base === 'terreno' ? '#3f6f9e' : '#a8d2e2'}"/>`);
    const im = imgs[base];
    if (im && im.complete && im.naturalWidth) {
      const c = document.createElement('canvas'); c.width = Math.round(W * 2); c.height = Math.round(H * 2);
      const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.setTransform(2, 0, 0, 2, 0, 0); g.drawImage(im, sx(-HALF), sy(HALF), WORLD * s, WORLD * s);
      out.push(`<image width="${W}" height="${H}" preserveAspectRatio="none" href="${c.toDataURL('image/jpeg', .88)}"/>`);
    }
    // bairros
    const G = D._dist;
    if (G && layers.distritos) {
      let todos = '';
      for (const [k, rs] of G.rings) { const col = PALETA[k % PALETA.length], d = rs.map(r => pd(r, true)).join(''); todos += d;
        out.push(`<path d="${d}" fill="rgb(${col[0]},${col[1]},${col[2]})" fill-opacity=".13" fill-rule="evenodd"/>`); }
      out.push(`<path d="${todos}" fill="none" stroke="rgba(95,99,104,.6)" stroke-width="1.3" stroke-dasharray="6 4" stroke-linejoin="round"/>`);
    }
    // edifícios: um <path> por cor
    if (layers.predios) {
      const porCor = new Map();
      for (const b of D.predios) { if (b[0] === 'ene' && !layers.energia) continue; if (!visible(b.bb, 4)) continue;
        const c = corModo === 'tipo' ? catColor(b[0]) : corDens(b); porCor.set(c, (porCor.get(c) || '') + pd(b[2], true)); }
      const contorno = s > .25 ? ' stroke="rgba(0,0,0,.25)" stroke-width=".6"' : '';
      for (const [c, d] of porCor) out.push(`<path d="${d}" fill="${c}"${contorno}/>`);
    }
    // vias (mesma lógica de drawRoads)
    if (layers.vias) {
      const pass = casing => { for (const kind of ['quay', 'canal', 'pista', 'gravel', 'ped', 'calc', 'small', 'medium', 'large', 'busv', 'hwy']) { const st = ROAD[kind]; if (s < st.smin) continue;
        for (const g of groupList) { if (g.kind !== kind) continue; const wpx = Math.max(st.mn, g.w * s * st.mw), d = grupoD(g.list); if (!d) continue;
          if (g.fl & 1) { if (!casing) linhaSvg(d, st.c || '#999', Math.max(1.4, wpx * .7), dash([Math.max(5, wpx * 1.6), Math.max(4, wpx * 1.2)])); continue; }
          if (casing) { if (st.c) linhaSvg(d, g.fl & 2 ? '#8a6d2f' : st.c, wpx + (g.fl & 2 ? 2.4 : Math.min(2.2, .8 + wpx * .12)), kind === 'canal' ? ' stroke-linecap="butt"' : ''); }
          else linhaSvg(d, corVia(kind), wpx); } } };
      pass(true); pass(false);
      if (layers.transito) for (const r of D.estradas) { const m = r[6]; if (!m || m[5] == null || !(m[0] + m[1]) || !visible(r.bb, 10)) continue;
        out.push(`<path d="${pd(r[3])}" fill="none" stroke="${corTraf(m[5])}" stroke-width="${n(Math.max(2, r[1] * s * .4))}" stroke-linejoin="round"/>`); }
    }
    // trilhos e energia
    if (layers.trilhos) for (const g of groupList) {
      if (g.kind === 'train') { const w = Math.max(1.4, g.w * s * .5), d = grupoD(g.list); if (!d) continue;
        if (g.fl & 1) { linhaSvg(d, '#6d7278', w, dash([w * 2.2, w * 1.6])); continue; }
        linhaSvg(d, '#6d7278', w + 1.4); linhaSvg(d, '#ffffff', w * .55, dash([w * 2.5, w * 2.5]) + ' stroke-linecap="butt"'); }
      else if (g.kind === 'mono') linhaSvg(grupoD(g.list), 'rgba(150,90,200,.95)', Math.max(1.3, g.w * s * .35));
      else if (g.kind === 'metro') { const w = Math.max(1.6, g.w * s * .5), d = grupoD(g.list); linhaSvg(d, '#3f6fb5', w + 1.2); linhaSvg(d, '#ffffff', w * .35); }
      else if (g.kind === 'cable') { const d = grupoD(g.list); if (!d) continue; linhaSvg(d, COR_CABO, 1.6); if (s > .06) linhaSvg(d, COR_CABO, 5, dash([.1, 16])); }
      else if (g.kind === 'power' && layers.energia) linhaSvg(grupoD(g.list), '#f9ab00', 1, dash([4, 4]));
    }
    // nomes de ruas (mesma colocação do canvas)
    if (layers.ruas && layers.vias && D.streets.length) {
      ctx.font = '500 11.5px Roboto,Arial,sans-serif'; const placed = []; let k = 0;
      for (const r of labelRoads) {
        if (s < LAB_MIN[r[0]]) continue;
        const x = sx(r.lab[0]), y = sy(r.lab[1]); if (x < -50 || y < -50 || x > W + 50 || y > H + 50) continue;
        const nome = D.streets[r[4]], tw = ctx.measureText(nome).width;
        if (r.len * s < tw + 18) continue;
        if (placed.some(q => Math.hypot(q[0] - x, q[1] - y) < (q[2] + tw) / 2 * .9 + 6)) continue;
        placed.push([x, y, tw]);
        let a = -r.lab[2]; if (Math.cos(a) < 0) a += Math.PI;
        out.push(texto(nome, x, y, { rot: a * 180 / Math.PI, size: 11.5, fill: '#3c4043', halo: 'rgba(255,255,255,.9)', hw: 3.5 }));
        if (++k > 500) break;
      }
    }
    // linhas de transporte (ao fundo quando há rota aberta)
    const fadeSvg = R.open && R.res; if (fadeSvg) out.push('<g opacity=".3">');
    if (layers.linhas) D.linhas.forEach((l, i) => {
      if (!lineOn[i]) return;
      const st = l.paradas, tr = l.trajeto, lw = Math.max(3, Math.min(6, s * 18)), leg = l._leg;
      const eLeg = j => leg && leg.has(chave(tr[j], tr[j + 1], tr[j + 2], tr[j + 3]));
      let d = '', dl = '';
      if (tr) { let aberto = false;
        for (let j = 0; j + 3 < tr.length; j += 2) {
          if (eLeg(j)) { aberto = false; dl += 'M' + X(tr[j]) + ' ' + Y(tr[j + 1]) + 'L' + X(tr[j + 2]) + ' ' + Y(tr[j + 3]); continue; }
          if (!aberto) { d += 'M' + X(tr[j]) + ' ' + Y(tr[j + 1]); aberto = true; } d += 'L' + X(tr[j + 2]) + ' ' + Y(tr[j + 3]); } }
      else d = pd([].concat(...st.map(p => [p[0], p[1]])), true);
      linhaSvg(d, '#fff', lw + 2.5, ' stroke-opacity=".9"'); linhaSvg(d, l.cor, lw);
      if (dl) linhaSvg(dl, l.cor, lw, ' stroke-dasharray="2 9" stroke-linecap="butt"');
      if (s > .04) { const rr = n(Math.max(3, Math.min(5, s * 20)));
        for (const p of st) { const q = p.vis || p; out.push(`<circle cx="${X(q[0])}" cy="${Y(q[1])}" r="${rr}" fill="#fff" stroke="${l.cor}" stroke-width="2.2"/>`); } }
    });
    if (fadeSvg) out.push('</g>');
    // rota aberta
    if (R.open && R.res) {
      const r = R.res;
      if (r.legs) for (const l of r.legs) {
        const d = pd(l.pts);
        if (l.tipo === 'walk') { linhaSvg(d, '#fff', 6, ' stroke-dasharray="2 7"'); linhaSvg(d, '#1a73e8', 3.5, ' stroke-dasharray="2 7"'); }
        else { const c = D.linhas[l.linha].cor; linhaSvg(d, '#fff', 10); linhaSvg(d, c, 6.5); }
      }
      else {
        const d = pd(r.pts); linhaSvg(d, '#fff', 9); linhaSvg(d, '#1a73e8', 5.5);
        for (const w of [r.peA, r.peB]) if (w) linhaSvg(pd(w.pts), '#1a73e8', 3, ' stroke-dasharray="2 7"');
      }
      [['a', 'A', '#188038'], ['b', 'B', '#d93025']].forEach(([k, t, col]) => { const e = R[k]; if (!e) return;
        out.push(`<circle cx="${X(e.x)}" cy="${Y(e.y)}" r="11" fill="${col}" stroke="#fff" stroke-width="2.5"/>`, texto(t, sx(e.x), sy(e.y), { size: 12, weight: 700, fill: '#fff', halo: 'none', hw: 0 })); });
    }
    // nomes de áreas
    if (layers.nomes) for (const a of D.areas) {
      const x = sx(a[2]), y = sy(a[3]); if (x < -200 || y < -50 || x > W + 200 || y > H + 50) continue;
      if (a[0] === 'dist') out.push(texto(a[1].toUpperCase().split('').join(' '), x, y, { size: 15, weight: 600, fill: '#5f6368', halo: 'rgba(255,255,255,.8)', hw: 4 }));
      else if (s > .03) out.push(texto(a[1], x, y, { size: 12, italic: true, fill: '#188038', halo: 'rgba(255,255,255,.85)', hw: 3.5 }));
    }
    // pontos de interesse: exatamente os pinos desenhados na tela
    if (layers.pois) {
      const r = pinR(), z = Math.round(r * 1.25);
      for (const [x, y, p] of lastPins) {
        out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${D.cats[p[0]][1]}" stroke="#fff" stroke-width="2"/>`);
        out.push(ic(iconePoi(p), { size: z, color: '#fff' }).replace('<svg class="ic"', `<svg x="${n(x - z / 2)}" y="${n(y - z / 2)}"`));
      }
      if (s > .12 && layers.rotulos) { const feitos = [];
        for (const [px, py, p] of lastPins) { const x = px + r + 4, y = py;
          if (feitos.some(d => Math.abs(d[0] - x) < 110 && Math.abs(d[1] - y) < 14)) continue; feitos.push([x, y]);
          out.push(texto(lbl(p[1]), x, y, { size: 12, anchor: 'start', fill: D.cats[p[0]][1], halo: 'rgba(255,255,255,.92)', hw: 3.5 })); } }
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>${esc($('tCity').textContent || D.cidade || '')}</title>${out.join('\n')}</svg>`;
  }

  // GeoJSON: a cidade inteira; metros do jogo convertidos para graus perto de 0,0 (1° = 111.320 m)
  const ZONA_GJ = { rl: 'residential_low', rh: 'residential_high', cl: 'commercial_low', ch: 'commercial_high', of: 'office', in: 'industrial', oil: 'industrial_oil', ore: 'industrial_ore', park: 'park' };
  function exportGeoJSON() {
    const M = 111320, ll = (x, y) => [Math.round(x / M * 1e7) / 1e7, Math.round(y / M * 1e7) / 1e7];
    const linhaC = p => { const c = []; for (let i = 0; i < p.length; i += 2) c.push(ll(p[i], p[i + 1])); return c; };
    const areaS = p => { let a = 0; const k = p.length / 2; for (let i = 0, j = k - 1; i < k; j = i++) a += p[2 * j] * p[2 * i + 1] - p[2 * i] * p[2 * j + 1]; return a / 2; };
    const anel = (p, ccw) => { let c = linhaC(p); if ((areaS(p) > 0) !== ccw) c.reverse(); c.push(c[0]); return c; };
    const F = [], feat = (geometry, properties) => F.push({ type: 'Feature', geometry, properties });
    const limpo = o => { for (const k in o) if (o[k] == null || o[k] === '') delete o[k]; return o; };
    for (const r of D.estradas) {
      const m = r[6], layer = ['train', 'mono', 'metro'].includes(r[0]) ? 'rail' : r[0] === 'pista' ? 'runway' : r[0] === 'cable' ? 'cable_car' : r[0] === 'canal' ? 'canal' : r[0] === 'power' ? 'power' : 'road';
      feat({ type: 'LineString', coordinates: linhaC(r[3]) }, limpo({ layer, kind: r[0], name: r[4] >= 0 ? D.streets[r[4]] : null, width_m: Math.round(r[1] * 10) / 10,
        tunnel: r[2] & 1 ? true : null, bridge: r[2] & 2 ? true : null,
        lanes: m ? m[0] + m[1] : null, oneway: m && m[0] + m[1] > 0 ? !(m[0] && m[1]) : null, traffic_avg: m ? m[5] : null, traffic_peak: m ? m[6] : null }));
    }
    for (const b of D.predios) {
      const m = b[8], c = D.cats[b[0]];
      feat({ type: 'Polygon', coordinates: [anel(b[2], true)] }, limpo({ layer: 'building', category: c ? lbl(c[0]) : (ZONA_GJ[b[0]] || b[0]), type: lbl(D.labels[b[1]]), name: b[3] != null ? D.bnames[b[3]] : null,
        residents: m ? m[0] : null, households: m ? m[1] : null, workers: m ? m[2] : null, jobs: m ? m[3] : null, students: m ? m[4] : null, id: b[5] || null }));
    }
    D.linhas.forEach(l => {
      const tipo = l.tipo === 'Bus' ? 'bus' : l.tipo === 'Tram' ? 'tram' : l.tipo === 'Train' ? 'train' : l.tipo;
      const p = l.trajeto || [].concat(...l.paradas.map(q => [q[0], q[1]]));
      feat({ type: 'LineString', coordinates: linhaC(p) }, { layer: 'transit_line', name: l.nome, type: tipo, color: l.cor });
      l.paradas.forEach((q, j) => { const v = q.vis || q; feat({ type: 'Point', coordinates: ll(v[0], v[1]) }, { layer: 'transit_stop', line: l.nome, type: tipo, index: j + 1, color: l.cor }); });
    });
    for (const p of D.pois) feat({ type: 'Point', coordinates: ll(p[2], p[3]) }, limpo({ layer: 'poi', category: lbl(D.cats[p[0]][0]), mode: p[6] || null, name: lbl(p[1]), sub: p[5] || null, altitude_m: p[4] }));
    // bairros e parques: anéis externos (anti-horário) com os buracos que caem dentro deles
    const areasG = (G, nomes, layer) => { if (!G) return;
      for (const [k, rs] of G.rings) {
        const ext = rs.filter(r => areaS(r) > 0), bur = rs.filter(r => areaS(r) <= 0); if (!ext.length) continue;
        const polis = ext.map(r => ({ r, h: [] }));
        for (const h of bur) { const alvo = polis.find(o => pip(o.r, h[0], h[1])); if (alvo) alvo.h.push(h); }
        feat({ type: 'MultiPolygon', coordinates: polis.map(o => [anel(o.r, true)].concat(o.h.map(h => anel(h, false)))) }, limpo({ layer, id: k, name: nomes && nomes[k] }));
      } };
    areasG(D._dist, D.dnomes, 'district'); areasG(D._park, D.pnomes, 'park');
    (D.semaforos || []).forEach(([x, y]) => feat({ type: 'Point', coordinates: ll(x, y) }, { layer: 'traffic_light' }));
    return { type: 'FeatureCollection', name: $('tCity').textContent || D.cidade, features: F };
  }

  /* =============================== diagnóstico de nomes =============================== */
  const lista = a => a.length ? '<ul>' + a.map(([n, c]) => `<li>${esc(n)} <span class="mut">(${c})</span></li>`).join('') + '</ul>' : '';
  $('diagBtn').onclick = () => {
    const d = D.diag; if (!d) return;
    const ruas = d.nomesDistintos > 0, bl = d.bldProprios > 0;
    $('dlgBody').innerHTML = `<h3>${tx('diag.title')}</h3>
      <h4>${tx('diag.streets')}</h4>
      <div class="verdict ${ruas ? 'ok' : 'no'}">${ruas ? `${ic('check', { size: 16 })}<span>${tx('diag.streetsOk', { n: d.nomesDistintos, s: d.ruasComNome })}</span>` : `${ic('circle-alert', { size: 16 })}<span>${tx('diag.streetsNo')}</span>`}</div>
      ${ruas ? '<p class="mut" style="font-size:13px;margin:4px 0">' + tx('diag.top') + '</p>' + lista(d.topRuas) : ''}
      ${d.topPrefabVia.length ? '<p class="mut" style="font-size:13px;margin:8px 0 0">' + tx('diag.roadTypes') + '</p>' + lista(d.topPrefabVia) : ''}
      <h4>${tx('diag.buildings')}</h4>
      <div class="verdict ${bl ? 'ok' : 'no'}">${bl ? `${ic('check', { size: 16 })}<span>${tx('diag.bldOk', { n: d.bldProprios })}</span>` : `${ic('circle-alert', { size: 16 })}<span>${tx('diag.bldNo')}</span>`}</div>
      <p class="mut" style="font-size:13px;margin:4px 0">${tx('diag.bldTypes')}</p>${lista(d.topPrefabBld)}
      <h4>${tx('diag.lines')}</h4>${(d.linhasInfo || []).length ? '<ul>' + d.linhasInfo.map(l => `<li><b>${esc(l.n)}</b> (${(l.t === 'Train' ? tx('line.train') : l.t === 'Tram' ? tx('line.tram') : tx('line.bus')).toLowerCase()}): ${l.arq != null ? tx('diag.lineStops', { n: l.arq }) : ''}${tx('diag.lineUsed', { n: l.u })}${l.r ? `, <span style="color:var(--perigo)">${tx('diag.lineStraight', { n: l.r })}</span>` : ''}${l.tr ? '' : tx('diag.lineNoPath')}</li>`).join('') + '</ul>' : '<p class="mut" style="font-size:13px">' + tx('diag.linesNone') + '</p>'}
      <h4>${tx('diag.also')}</h4><ul><li>${tx('diag.districts', { n: d.distritos })}</li><li>${tx('diag.namedLines', { n: d.linhas })}</li></ul>
      <h4>${tx('diag.mod')}</h4>${D.mod ? `<ul><li>${tx('diag.modExported', { date: esc(D.mod.gerado || ''), game: esc((D.mod.jogo || '').slice(0, 10)) })}</li>
        <li>${tx('diag.modLines', { n: D.mod.res.linhas, s: D.mod.amostras ? D.mod.amostras.samples : 0 })}</li>
        <li>${tx('diag.modBld', { n: D.mod.res.predios.toLocaleString(LOC), r: D.mod.tot.moradores.toLocaleString(LOC), w: D.mod.tot.trabalhadores.toLocaleString(LOC), pop: D.mod.pop ? tx('diag.modPop', { n: D.mod.pop.toLocaleString(LOC) }) : '' })}</li>
        <li>${tx('diag.modNames', { n: D.mod.res.nomes })}</li>
        <li>${tx('diag.modRoads', { n: D.mod.res.vias.toLocaleString(LOC) })}${D.mod.res.vias ? '' : tx('diag.modRoadsOld')}</li>
        <li>${D._dist ? tx('diag.modDist') : tx('diag.modNoDist')}</li>
        <li>${D.mod.res.transito ? tx('diag.modTraffic', { n: D.mod.res.transito.toLocaleString(LOC) }) : tx('diag.modNoTraffic')}; ${tx('diag.modLights', { n: (D.semaforos || []).length })}</li>
        <li>${D.od ? tx('diag.modOd', { n: D.od.districts.reduce((s, r) => s + r[5], 0).toLocaleString(LOC) }) : tx('diag.modNoOd')}</li></ul>` : '<p class="mut" style="font-size:13px">' + tx('diag.noMod') + '</p>'}
      <h4>${tx('diag.fields')}</h4>
      <ul><li>${tx('diag.fRoads')}: <code>${esc(d.segAttrs.join(', ') || '—')}</code> + <code>${esc(d.segKids.join(', ') || '—')}</code></li>
      <li>${tx('diag.fBld')}: <code>${esc(d.bldAttrs.join(', ') || '—')}</code> + <code>${esc(d.bldKids.join(', ') || '—')}</code></li></ul>`;
    $('dlg').hidden = false;
  };
  $('dlgX').onclick = () => { $('dlg').hidden = true; };
  new MutationObserver(() => { if ($('dlg').hidden) $('dlg').classList.remove('larga'); }).observe($('dlg'), { attributes: true, attributeFilter: ['hidden'] });
  $('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').hidden = true; });

  /* =============================== configurações =============================== */
  const REPO = 'https://github.com/rickfre10/cimaps', REABRIR = 'moderncsl:reabrirConfig';
  function abrirConfig() {
    const grupo = (k, titulo, ops, atual, nota) => `<h4>${tx(titulo)}</h4><div class="seg" role="group" aria-label="${esc(tx(titulo))}">${ops.map(([v, t]) => `<button data-k="${k}" data-v="${v}" class="${v === atual ? 'on' : ''}" aria-pressed="${v === atual}">${t}</button>`).join('')}</div>${nota ? `<p class="mut nota">${tx(nota)}</p>` : ''}`;
    const pref = (k, titulo, chaves, nota) => grupo(k, titulo, Config.OPCOES[k].map(v => [v, tx(chaves + v)]), Config.get(k), nota);
    $('dlgBody').innerHTML = `<div id="cfg"><h3>${tx('cfg.title')}</h3>
      ${grupo('idioma', 'cfg.lang', [['', tx('cfg.lang.auto')], ...I18N.idiomas().map(l => [l, (BANDEIRAS[l] || '') + ' ' + esc(I18N.NOMES[l] || l)])], I18N.escolhido(), 'cfg.lang.note')}
      ${pref('unidades', 'cfg.units', 'cfg.units.')}
      ${pref('tema', 'cfg.theme', 'cfg.theme.', 'cfg.theme.note')}
      <h4>${tx('cfg.about')}</h4><p class="mut nota">${tx('cfg.about.body')}</p>
      <div class="links"><a class="btn" href="${REPO}" target="_blank" rel="noopener">${tx('cfg.source')}</a><a class="btn" href="${REPO}/blob/main/LICENSE-EXCEPTION.md" target="_blank" rel="noopener">${tx('cfg.license')}</a></div></div>`;
    $('dlgBody').querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const { k, v } = b.dataset;
      if (k === 'idioma') { if (v === I18N.escolhido()) return; try { sessionStorage.setItem(REABRIR, '1'); } catch (e) { /* */ } I18N.trocar(v); return; }   // recarrega a página
      Config.set(k, v);
      b.parentNode.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      if (k === 'unidades') { Config.atualizar(document); dirty = true; }
    });
    $('dlg').hidden = false;
  }
  $('cfgBtn').onclick = $('cfgMapaBtn').onclick = abrirConfig;
  try { if (sessionStorage.getItem(REABRIR)) { sessionStorage.removeItem(REABRIR); abrirConfig(); } } catch (e) { /* sem sessionStorage */ }

  /* =============================== início =============================== */
  function atualizarModo() {
    const el = $('modo'); el.innerHTML = Store.jogo ? ic('zap', { size: 15 }) + ' ' + tx('mode.game') : ic('hard-drive', { size: 15 }) + ' ' + tx('mode.local');
    el.title = tx('mode.local.title');
  }
  /* =============================== mapas do jogo (servidos pelo mod) =============================== */
  // Importa o export mais recente de cada cidade que ainda não está na biblioteca (substitui a versão anterior daquela cidade).
  const PULAR = 'moderncsl:semMapa';   // exports antigos sem a seção "map": não baixar de novo
  const VERSAO_DADOS = 3;   // aumente quando a importação gravar campos novos: os mapas do jogo são relidos uma vez
  const doMod = a => ({ ...a, ler: async () => { const r = await fetch('/mod/file/' + encodeURIComponent(a.file)); if (!r.ok) throw new Error('HTTP ' + r.status); return new File([await r.blob()], a.file); } });
  // arqs: exports do mais novo para o mais antigo, do mod (doMod) ou da pasta (Pasta.listar)
  async function sincronizar(arqs) {
    const res = { novos: 0, falhas: 0 }; if (!arqs || !arqs.length) return res;
    const pular = new Set(JSON.parse(localStorage.getItem(PULAR) || '[]'));
    const porCidade = new Map(); for (const a of arqs) if (!porCidade.has(a.city) && !pular.has(a.file)) porCidade.set(a.city, a);   // lista vem do mais novo
    const lista = await Store.listar();
    // já está na biblioteca: o mesmo export, ou um mais novo da mesma cidade
    const tem = (m, a) => { const f = Pasta.lerNome(m.fonte), n = Pasta.lerNome(a.file); return !!f && !!n && f.city === n.city && (f.quando > n.quando || (f.quando === n.quando && (m.v || 1) >= VERSAO_DADOS)); };
    const pend = [...porCidade.values()].filter(a => !lista.some(m => tem(m, a)));
    if (!pend.length) return res;
    const ov = $('importOv'); ov.hidden = false; $('impErr').hidden = true; $('impClose').hidden = true;
    let i = 0;
    for (const a of pend) {
      i++; $('impTitle').textContent = tx('imp.game', { i, n: pend.length }); $('impBar').style.width = '0'; $('impMsg').textContent = a.city;
      try {
        const mod = CSL.lerModern(await CSL.lerTexto(await a.ler()));
        if (!mod.map) { pular.add(a.file); continue; }
        const r = await CSL.converterModern(mod, (p, msg) => { $('impBar').style.width = Math.round(p * 100) + '%'; $('impMsg').textContent = a.city + ' — ' + msg; });
        const antigos = (await Store.listar()).filter(m => m.jogo && (m.cidade || '').trim() === (r.cidade || '').trim());
        const id = 'm' + Date.now().toString(36);
        await Store.salvar(id, { nome: antigos[0] ? antigos[0].nome : r.cidade, cidade: r.cidade, gerado: r.gerado, criado: Date.now(), stats: r.stats, thumb: r.thumb, fonte: a.file, jogo: true, v: VERSAO_DADOS },
          { dados: r.dados, terreno: r.terreno, claro: r.claro });
        for (const m of antigos) { try { await Store.excluir(m.id); } catch (e) { /* fica a cópia */ } }
        res.novos++;
      } catch (e) { res.falhas++; console.error('não consegui carregar', a.file, e); }
    }
    localStorage.setItem(PULAR, JSON.stringify([...pular]));
    ov.hidden = true;
    return res;
  }

  /* ---------- botão Atualizar: pelo jogo aberto ou, com ele fechado, direto da pasta dos exports ---------- */
  let esperaAviso = 0;
  function avisar(msg) { const el = $('toast'); el.textContent = msg; el.hidden = false; clearTimeout(esperaAviso); esperaAviso = setTimeout(() => { el.hidden = true; }, 5000); }
  async function aplicarAtualizacao(arqs) {
    const cid = !$('mapview').hidden && D ? (D.cidade || '').trim() : null, r = await sincronizar(arqs), lista = await Store.listar();
    if (cid != null) {   // o mapa aberto pode ter sido trocado pela versão nova
      const m = lista.find(x => x.jogo && (x.cidade || '').trim() === cid);
      if (r.novos && m && m.id !== curId) await abrirMapa(m.id);
    } else await renderBiblioteca();
    avisar(r.falhas ? tx('upd.partial', { n: r.falhas }) : r.novos ? tx('upd.done', { n: r.novos }) : tx('upd.none'));
  }
  let atualizando = false;
  async function atualizar() {
    if (atualizando) return; atualizando = true; $('attBtn').disabled = $('attMapaBtn').disabled = true;
    try {
      await Store.init(); atualizarModo();
      const arqs = Store.jogo ? Store.jogo.map(doMod) : Pasta.suportada ? await Pasta.listar(true) : null;
      if (arqs) await aplicarAtualizacao(arqs); else pedirPasta();
    } catch (e) { console.error(e); avisar(tx('upd.fail', { msg: e.message || e })); }
    atualizando = false; $('attBtn').disabled = $('attMapaBtn').disabled = false;
  }
  function pedirPasta() {
    $('dlgBody').innerHTML = `<h3>${tx('upd.title')}</h3><p>${tx(Pasta.suportada ? 'upd.intro' : 'upd.unsupported')}</p>${Pasta.suportada ? `
      <ol style="line-height:1.7;padding-left:20px"><li>${tx('upd.step1')}<div class="caminho"><code>${esc(Pasta.caminho)}</code><button class="btn" id="copiarPasta">${tx('upd.copy')}</button></div></li><li>${tx('upd.step2')}</li><li>${tx('upd.step3')}</li></ol>
      <p><button class="btn primary" id="escolherPasta">${ic('folder-open', { size: 16 })} ${tx('upd.choose')}</button></p>
      <p class="verdict no" id="pastaErro" hidden></p><p class="mut" style="font-size:13px">${tx('upd.note')}</p>` : ''}`;
    $('dlg').hidden = false; if (!Pasta.suportada) return;
    $('copiarPasta').onclick = async () => { try { await navigator.clipboard.writeText(Pasta.caminho); $('copiarPasta').textContent = tx('upd.copied'); } catch (e) { console.warn(e); } };
    $('escolherPasta').onclick = async () => {
      const erro = m => { const el = $('pastaErro'); if (el) { el.textContent = m; el.hidden = false; } };
      try { const arqs = await Pasta.escolher(); if (!arqs.length) return erro(tx('upd.wrongFolder')); $('dlg').hidden = true; await aplicarAtualizacao(arqs); }
      catch (e) { if (e.name !== 'AbortError') { console.error(e); erro(tx('upd.fail', { msg: e.message || e })); } }   // AbortError: fechou a janela
    };
  }
  $('attBtn').onclick = $('attMapaBtn').onclick = atualizar;

  /* ---------- atalho na área de trabalho (app instalável) ---------- */
  let pedidoInstalar = null;
  const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(127\.0\.0\.1|localhost)$/.test(location.hostname)))
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('service worker:', e));
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); pedidoInstalar = e; convidar(); });
  addEventListener('appinstalled', () => { pedidoInstalar = null; $('atalhoBtn').hidden = $('menuInstalar').hidden = true; convidar(); });
  function abrirAtalho() {
    const peloJogo = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && !!Store.jogo;
    const mac = /Mac/i.test(navigator.platform || navigator.userAgent), edge = /Edg\//.test(navigator.userAgent);
    const ff = /Firefox\//.test(navigator.userAgent), safari = !ff && !/Chrome|Chromium|Edg\//.test(navigator.userAgent) && /Safari\//.test(navigator.userAgent);
    const passos = edge ? tx('sc.edge') : safari ? tx('sc.safari') : ff ? tx('sc.firefox') : tx('sc.chrome', { where: tx(mac ? 'sc.chrome.mac' : 'sc.chrome.win') });
    $('dlgBody').innerHTML = `<h3>${tx('sc.title')}</h3>
      ${pedidoInstalar ? '<p><button class="btn primary" id="instalarJa">' + ic('monitor-down', { size: 16 }) + ' ' + tx('sc.installNow') + '</button></p><p class="mut" style="font-size:13px">' + tx('sc.orMenu') + '</p>' : ''}
      <ol style="line-height:1.7;padding-left:20px">${passos}</ol>
      <p style="font-size:14px">${tx('sc.drag')}</p>
      ${peloJogo ? `<h4>${tx('sc.gameTitle')}</h4>
      <p style="font-size:14px">${tx('sc.game', { host: esc(location.host) })}</p>`
      : `<p style="font-size:14px">${tx('sc.tip')}</p>`}`;
    const b = document.getElementById('instalarJa');
    if (b) b.onclick = async () => { const p = pedidoInstalar; pedidoInstalar = null; p.prompt(); const r = await p.userChoice.catch(() => null); if (r && r.outcome === 'accepted') $('dlg').hidden = true; };
    $('dlg').hidden = false;
  }
  // um clique: se o navegador permite (Chrome/Edge), abre direto a confirmação de instalar; senão, o guia
  async function instalar() {
    if (!pedidoInstalar) return abrirAtalho();
    const p = pedidoInstalar; pedidoInstalar = null;
    try { p.prompt(); const r = await p.userChoice; if (r && r.outcome === 'accepted') return; } catch (e) { console.warn(e); }
  };
  $('atalhoBtn').onclick = instalar;
  $('menuInstalar').onclick = () => { $('moreMenu').hidden = true; instalar(); };
  if (instalado()) $('atalhoBtn').hidden = $('menuInstalar').hidden = true;

  // convite no canto: só se dá para instalar com um clique, e só depois que o cartão de apoio (que tem preferência) foi fechado
  const SEM_CONVITE = 'moderncsl:semConviteInstalar';
  let esperaConvite = 0;
  function convidar() {
    clearTimeout(esperaConvite);
    const pode = () => { let nao = false; try { nao = localStorage.getItem(SEM_CONVITE) === '1'; } catch (e) { /* */ } return !!pedidoInstalar && !nao && !instalado() && $('apoio').hidden; };
    if (!pode()) { $('instalar').hidden = true; return; }
    esperaConvite = setTimeout(() => { if (pode()) $('instalar').hidden = false; }, 2500);   // respiro depois de fechar o outro cartão
  }
  const dispensar = () => { try { localStorage.setItem(SEM_CONVITE, '1'); } catch (e) { /* */ } $('instalar').hidden = true; };
  $('instalarNao').onclick = dispensar;
  $('instalarSim').onclick = () => { dispensar(); instalar(); };
  new MutationObserver(convidar).observe($('apoio'), { attributes: true, attributeFilter: ['hidden'] });

  async function iniciar() {
    requestAnimationFrame(loop);
    let lista_ = [];
    await Store.init(); atualizarModo();
    const doJogo = /^#\/jogo\/(.+)$/.exec(location.hash);
    try { await sincronizar(Store.jogo ? Store.jogo.map(doMod) : Pasta.suportada ? await Pasta.listar(false) : null); } catch (e) { console.error(e); }
    try { lista_ = await Store.listar(); } catch (e) { console.error(e); }
    if (doJogo) {   // aberto pelo botão do jogo: vai direto para a cidade que está aberta lá
      const cid = decodeURIComponent(doJogo[1]).trim(), m = lista_.find(x => x.jogo && (x.cidade || '').trim() === cid) || lista_.find(x => (x.cidade || '').trim() === cid);
      if (m) { abrirMapa(m.id); return; }
    }
    const m = /^#\/mapa\/(.+)$/.exec(location.hash);
    const alvo = (m && lista_.find(x => x.id === m[1]) && m[1]) || (lista_.some(x => x.id === localStorage.getItem(LAST)) && localStorage.getItem(LAST)) || null;
    if (alvo && !(/#\/biblioteca/.test(location.hash))) abrirMapa(alvo); else { mostrar('lib'); renderBiblioteca(); }
  }
  iniciar();
})();
