/* Rotas pelo grafo de vias (carro e a pé). Módulo puro: não depende do DOM.
 * Entrada: D.estradas = [[tipo, largura, flags, [x,y,x,y,...], idxRua], ...]
 * idxRua pode vir seguido de [5] id do segmento e [6] dados do mod Cimaps ([faixas a->b, faixas b->a, ...]):
 * com eles o carro respeita a mão única. Sem o mod, o sentido é ignorado. */
(function (g) {
  'use strict';

  // km/h por tipo de via (estimativa); ausente = não trafega nesse modo
  const VEL = {
    car: { hwy: 90, large: 50, medium: 40, small: 30, gravel: 25 },
    walk: { ped: 5, calc: 5, inv: 5, small: 5, medium: 5, large: 5, gravel: 5, quay: 5, canal: 5, link: 5 },
  };

  class Heap {
    constructor() { this.a = []; }
    get size() { return this.a.length; }
    push(d, n) { const a = this.a; a.push([d, n]); let i = a.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop() { const a = this.a, top = a[0], last = a.pop();
      if (a.length) { a[0] = last; let i = 0;
        for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
          if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r;
          if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
      return top; }
  }

  function build(estradas) {
    const nodes = new Map(), edges = [];
    const nid = (x, y) => { const k = Math.round(x) + ',' + Math.round(y); let i = nodes.get(k); if (i == null) { i = nodes.size; nodes.set(k, i); } return i; };
    for (const r of estradas) {
      const k = r[0]; if (!VEL.car[k] && !VEL.walk[k]) continue;
      const p = r[3]; if (p.length < 4) continue;
      const cum = [0];
      for (let i = 2; i < p.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
      const len = cum[cum.length - 1]; if (!len) continue;
      // ow: 1 = carro só de a para b (ordem dos pontos), -1 = só de b para a, 0 = dois sentidos
      const md = r[6], ow = md && md[0] + md[1] > 0 ? (md[1] === 0 ? 1 : md[0] === 0 ? -1 : 0) : 0;
      edges.push({ k, a: nid(p[0], p[1]), b: nid(p[p.length - 2], p[p.length - 1]), len, cum, p, street: r[4] == null ? -1 : r[4], ow });
    }
    ligarPontas(edges, nid);
    const adj = { car: Array.from({ length: nodes.size }, () => []), walk: Array.from({ length: nodes.size }, () => []) };
    edges.forEach((e, i) => { for (const m of ['car', 'walk']) if (VEL[m][e.k]) { adj[m][e.a].push(i); if (e.b !== e.a) adj[m][e.b].push(i); } });
    // componentes ligados por modo: pedaços soltos (ex.: caminhos internos de um terminal que no arquivo
    // não encostam na rua) não devem receber o snap, senão a rota "não sai" dali
    const comp = {};
    for (const m of ["car", "walk"]) {
      const pai = new Int32Array(nodes.size).map((_, i) => i), raiz = i => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
      for (const e of edges) if (VEL[m][e.k]) pai[raiz(e.a)] = raiz(e.b);
      const len = new Map(); for (const e of edges) if (VEL[m][e.k]) { const r = raiz(e.a); len.set(r, (len.get(r) || 0) + e.len); }
      comp[m] = e => len.get(raiz(e.a)) || 0;
    }
    edges.forEach(e => { e.compLen = { car: VEL.car[e.k] ? comp.car(e) : 0, walk: VEL.walk[e.k] ? comp.walk(e) : 0 }; });
    return { nodes: nodes.size, edges, adj };
  }

  /* No arquivo, caminhos de pedestre (praças, parques, calçadões) costumam terminar a 10–20 m da rua,
   * sem nó em comum: viravam ilhas e a caminhada "não saía" delas. Cada ponta solta de via caminhável
   * é ligada ao ponto mais próximo de outra via caminhável a até LIGA_MAX m (dividindo essa via ali). */
  const LIGA_MAX = 25;
  function ligarPontas(edges, nid) {
    const anda = e => !!VEL.walk[e.k], grau = new Map(), pos = new Map();
    for (const e of edges) if (anda(e)) {
      grau.set(e.a, (grau.get(e.a) || 0) + 1); grau.set(e.b, (grau.get(e.b) || 0) + 1);
      pos.set(e.a, [e.p[0], e.p[1]]); pos.set(e.b, [e.p[e.p.length - 2], e.p[e.p.length - 1]]);
    }
    // grade para achar vias próximas sem varrer tudo
    const C = 100, grade = new Map(), chave = (i, j) => i * 100003 + j;
    edges.forEach((e, ei) => { if (!anda(e)) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < e.p.length; i += 2) { x0 = Math.min(x0, e.p[i]); x1 = Math.max(x1, e.p[i]); y0 = Math.min(y0, e.p[i + 1]); y1 = Math.max(y1, e.p[i + 1]); }
      for (let i = Math.floor((x0 - LIGA_MAX) / C); i <= Math.floor((x1 + LIGA_MAX) / C); i++)
        for (let j = Math.floor((y0 - LIGA_MAX) / C); j <= Math.floor((y1 + LIGA_MAX) / C); j++) { const k = chave(i, j); let l = grade.get(k); if (!l) grade.set(k, l = []); l.push(ei); } });
    const cortes = new Map(), ligas = [];
    for (const [no, g] of grau) {
      if (g !== 1) continue;
      const [x, y] = pos.get(no), cand = grade.get(chave(Math.floor(x / C), Math.floor(y / C))) || [];
      let best = null;
      for (const ei of cand) {
        const e = edges[ei]; if (e.a === no || e.b === no) continue;
        const p = e.p;
        for (let i = 2, sg = 1; i < p.length; i += 2, sg++) {
          const ax = p[i - 2], ay = p[i - 1], dx = p[i] - ax, dy = p[i + 1] - ay, l2 = dx * dx + dy * dy;
          let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
          const qx = ax + t * dx, qy = ay + t * dy, d = Math.hypot(x - qx, y - qy);
          if (d <= LIGA_MAX && (!best || d < best.dist)) best = { ei, dist: d, x: qx, y: qy, d: e.cum[sg - 1] + t * (e.cum[sg] - e.cum[sg - 1]) };
        }
      }
      if (!best) continue;
      const e = edges[best.ei];
      let alvo;
      if (best.d < 1) alvo = e.a; else if (best.d > e.len - 1) alvo = e.b;
      else { const q = at(e, best.d); alvo = nid(q[0], q[1]); let l = cortes.get(best.ei); if (!l) cortes.set(best.ei, l = []); l.push(best.d); }
      if (alvo !== no) ligas.push({ k: 'link', a: no, b: alvo, len: Math.max(best.dist, 0.1), cum: [0, Math.max(best.dist, 0.1)], p: [x, y, best.x, best.y], street: -1, ow: 0 });
    }
    // divide as vias nos pontos de ligação
    const novas = [];
    for (const [ei, ds] of cortes) {
      const e = edges[ei]; ds.sort((a, b) => a - b);
      const marcos = [0, ...ds.filter((d, i) => i === 0 || d - ds[i - 1] > 0.5), e.len];
      const partes = [];
      for (let i = 1; i < marcos.length; i++) {
        const d0 = marcos[i - 1], d1 = marcos[i], p = sub(e, d0, d1), cum = [0];
        for (let k = 2; k < p.length; k += 2) cum.push(cum[cum.length - 1] + Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]));
        partes.push({ k: e.k, a: i === 1 ? e.a : nid(p[0], p[1]), b: i === marcos.length - 1 ? e.b : nid(p[p.length - 2], p[p.length - 1]), len: cum[cum.length - 1] || 0.1, cum, p, street: e.street, ow: e.ow });
      }
      edges[ei] = partes[0]; novas.push(...partes.slice(1));
    }
    edges.push(...novas, ...ligas);
  }

  const cost = (m, e, d) => d / (VEL[m][e.k] / 3.6);   // segundos

  const MIN_COMP = 1500;   // m de vias ligadas para valer como rede
  // carro não começa/termina em rodovia (não dá para parar nela): ponta vai para a rua comum mais próxima
  function snap(G, m, x, y) { const sh = m === 'car'; return snap1(G, m, x, y, MIN_COMP, sh) || snap1(G, m, x, y, MIN_COMP, false) || snap1(G, m, x, y, 0, false); }
  function snap1(G, m, x, y, minComp, semRodovia) {
    let best = null;
    for (const e of G.edges) {
      if (!VEL[m][e.k] || (semRodovia && e.k === 'hwy') || (minComp && e.compLen && e.compLen[m] < minComp)) continue;
      const p = e.p;
      for (let i = 2, s = 1; i < p.length; i += 2, s++) {
        const ax = p[i - 2], ay = p[i - 1], bx = p[i], by = p[i + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
        const qx = ax + t * dx, qy = ay + t * dy, d = Math.hypot(x - qx, y - qy);
        if (!best || d < best.dist) best = { e, dist: d, x: qx, y: qy, d: e.cum[s - 1] + t * (e.cum[s] - e.cum[s - 1]) };
      }
    }
    return best;
  }

  function at(e, d) {
    const c = e.cum; let i = 1; while (i < c.length - 1 && c[i] < d) i++;
    const t = (d - c[i - 1]) / ((c[i] - c[i - 1]) || 1), p = e.p;
    return [p[2 * (i - 1)] + (p[2 * i] - p[2 * (i - 1)]) * t, p[2 * (i - 1) + 1] + (p[2 * i + 1] - p[2 * (i - 1) + 1]) * t];
  }
  // pontos da via entre as distâncias d0 e d1 (qualquer ordem; respeita o sentido d0 -> d1)
  function sub(e, d0, d1) {
    if (d0 > d1) { const r = sub(e, d1, d0), o = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; }
    const out = at(e, d0).slice();
    for (let i = 1; i < e.cum.length - 1; i++) if (e.cum[i] > d0 && e.cum[i] < d1) out.push(e.p[2 * i], e.p[2 * i + 1]);
    out.push(...at(e, d1)); return out;
  }
  function whole(e, from) { // via inteira partindo do nó `from`
    if (e.a === from) return e.p;
    const o = []; for (let i = e.p.length - 2; i >= 0; i -= 2) o.push(e.p[i], e.p[i + 1]); return o;
  }

  function route(G, m, A, B) {
    const sa = snap(G, m, A.x, A.y), sb = snap(G, m, B.x, B.y);
    if (!sa || !sb) return null;
    const ea = sa.e, eb = sb.e, n = G.nodes;
    const dist = new Float64Array(n).fill(Infinity), pe = new Int32Array(n).fill(-1), pn = new Int32Array(n).fill(-1);
    const heap = new Heap(), origem = new Map();   // nó -> 'a' | 'b' (ponta da via inicial por onde saímos)
    const init = (node, c, lado) => { if (c < dist[node]) { dist[node] = c; origem.set(node, lado); heap.push(c, node); } };
    // pode andar na via saindo do nó `de`? (mão única vale só para carro)
    const pode = (e, de) => m !== 'car' || !e.ow || (e.ow === 1 ? de === e.a : de === e.b);
    if (pode(ea, ea.b)) init(ea.a, cost(m, ea, sa.d), 'a');
    if (pode(ea, ea.a)) init(ea.b, cost(m, ea, ea.len - sa.d), 'b');
    while (heap.size) {
      const [d, u] = heap.pop(); if (d > dist[u]) continue;
      for (const ei of G.adj[m][u]) {
        const e = G.edges[ei]; if (!pode(e, u)) continue;
        const v = e.a === u ? e.b : e.a, nd = d + cost(m, e, e.len);
        if (nd < dist[v]) { dist[v] = nd; pe[v] = ei; pn[v] = u; origem.delete(v); heap.push(nd, v); }
      }
    }
    // melhor final
    let melhor = { c: Infinity };
    if (ea === eb && (m !== 'car' || !ea.ow || (ea.ow === 1 ? sb.d >= sa.d : sb.d <= sa.d))) melhor = { c: cost(m, ea, Math.abs(sa.d - sb.d)), direto: true };
    for (const [node, dEnd] of [[eb.a, sb.d], [eb.b, eb.len - sb.d]]) {
      if (!pode(eb, node)) continue;
      const c = dist[node] + cost(m, eb, dEnd); if (c < melhor.c) melhor = { c, node };
    }
    if (!isFinite(melhor.c)) return null;

    const pts = [], trechos = [];   // trechos: [idxRua, metros]
    const push = (arr, street, len) => { for (let i = 0; i < arr.length; i += 2) { const l = pts.length; if (l >= 2 && Math.hypot(pts[l - 2] - arr[i], pts[l - 1] - arr[i + 1]) < 0.01) continue; pts.push(arr[i], arr[i + 1]); }
      if (len > 0) { const t = trechos[trechos.length - 1]; if (t && t[0] === street) t[1] += len; else trechos.push([street, len]); } };
    let total = 0;
    if (melhor.direto) { const l = Math.abs(sa.d - sb.d); push(sub(ea, sa.d, sb.d), ea.street, l); total = l; }
    else {
      // reconstrói do fim para o começo
      const seq = []; let cur = melhor.node;
      while (pe[cur] !== -1) { seq.push([pe[cur], pn[cur], cur]); cur = pn[cur]; }
      seq.reverse();
      const ini = cur;                    // nó onde saímos da via inicial
      const l0 = origem.get(ini) === 'a' ? sa.d : ea.len - sa.d;
      push(sub(ea, sa.d, origem.get(ini) === 'a' ? 0 : ea.len), ea.street, l0); total += l0;
      for (const [ei, u] of seq) { const e = G.edges[ei]; push(whole(e, u), e.street, e.len); total += e.len; }
      const l1 = melhor.node === eb.a ? sb.d : eb.len - sb.d;
      push(sub(eb, melhor.node === eb.a ? 0 : eb.len, sb.d), eb.street, l1); total += l1;
    }
    return { pts, metros: total, segundos: melhor.c, ruas: trechos,
      ligA: { de: [A.x, A.y], ate: [sa.x, sa.y], dist: sa.dist }, ligB: { de: [sb.x, sb.y], ate: [B.x, B.y], dist: sb.dist } };
  }



  /* ------------------------------------------------------------------ transporte público
   * Linhas do jogo são circulares e só rodam num sentido. Não há horários no arquivo:
   * a espera é uma suposição (metade de um intervalo típico). */
  const TIPO = { Bus: { v: 30, espera: 240 }, Train: { vmax: 140, acel: 1.0, espera: 300 }, Tram: { vmax: 50, acel: 0.9, espera: 180 } };
  const PADRAO = { v: 30, espera: 300 };
  const WALK_V = 1.4, DET = 1.25, MAX_ACESSO = 900, MAX_BALDEACAO = 350, DWELL = 20;
  // tempo de um trecho entre duas paradas (sem a parada). Trem: acelera até 140 km/h; em trechos curtos não chega à máxima.
  const viagem = (cfg, d) => {
    if (!cfg.vmax) return d / (cfg.v / 3.6);
    const vm = cfg.vmax / 3.6;
    return d >= vm * vm / cfg.acel ? d / vm + vm / cfg.acel : 2 * Math.sqrt(d / cfg.acel);
  };
  const walkT = d => d * DET / WALK_V;          // estimativa em linha reta (só sem grafo)
  const redeT = m => m / WALK_V;                  // metros reais pela rede a pé

  // Distâncias a pé pela rede, a partir de um ponto, até `limite` metros. Sem isso a caminhada
  // "atravessava" água em linha reta (ex.: terminal de um lado da baía, ponto do outro).
  function aPeDesde(G, x, y, limite) {
    const s = snap(G, 'walk', x, y); if (!s) return null;
    const dist = new Map(), heap = new Heap();
    const init = (n, c) => { if (c <= limite && !(dist.get(n) <= c)) { dist.set(n, c); heap.push(c, n); } };
    init(s.e.a, s.d); init(s.e.b, s.e.len - s.d);
    while (heap.size) {
      const [d, u] = heap.pop(); if (d > dist.get(u)) continue;
      for (const ei of G.adj.walk[u]) { const e = G.edges[ei], v = e.a === u ? e.b : e.a; init(v, d + e.len); }
    }
    return { s, dist };
  }
  // metros de A (já expandido com aPeDesde) até o ponto t (snap); Infinity se não chega dentro do limite
  function aPeAte(A, t) {
    if (!A || !t) return Infinity;
    let m = Infinity;
    if (A.s.e === t.e) m = Math.abs(A.s.d - t.d);
    const da = A.dist.get(t.e.a), db = A.dist.get(t.e.b);
    if (da != null) m = Math.min(m, da + t.d);
    if (db != null) m = Math.min(m, db + t.e.len - t.d);
    return m + A.s.dist + t.dist;
  }
  const dist2p = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function projLinha(traj, paradas) {
    const cum = [0]; for (let i = 2; i < traj.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(traj[i] - traj[i - 2], traj[i + 1] - traj[i - 1]));
    const total = cum[cum.length - 1], pos = []; let prev = null;
    for (const st of paradas) {
      const cand = []; let minD = Infinity;
      for (let i = 2, k = 1; i < traj.length; i += 2, k++) {
        const ax = traj[i - 2], ay = traj[i - 1], dx = traj[i] - ax, dy = traj[i + 1] - ay, l2 = dx * dx + dy * dy;
        let t = l2 ? ((st[0] - ax) * dx + (st[1] - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(st[0] - (ax + t * dx), st[1] - (ay + t * dy)); if (d < minD) minD = d;
        cand.push([d, cum[k - 1] + t * (cum[k] - cum[k - 1])]);
      }
      let q = null, bo = Infinity;
      for (const [d, c] of cand) { if (d > minD + 20) continue; const off = prev == null ? d : ((c - prev) % total + total) % total; if (off < bo) { bo = off; q = c; } }
      pos.push(q); prev = q;
    }
    return { cum, total, pos };
  }
  function entre(traj, L, p0, p1) {   // pontos do traçado de p0 até p1, avançando (com volta ao início)
    const at = d => { const c = L.cum; let i = 1; while (i < c.length - 1 && c[i] < d) i++; const t = (d - c[i - 1]) / ((c[i] - c[i - 1]) || 1);
      return [traj[2 * (i - 1)] + (traj[2 * i] - traj[2 * (i - 1)]) * t, traj[2 * (i - 1) + 1] + (traj[2 * i + 1] - traj[2 * (i - 1) + 1]) * t]; };
    const out = at(p0).slice(), vert = (a, b) => { for (let i = 1; i < L.cum.length - 1; i++) if (L.cum[i] > a && L.cum[i] < b) out.push(traj[2 * i], traj[2 * i + 1]); };
    if (p1 >= p0) vert(p0, p1); else { vert(p0, L.total + 1); out.push(traj[traj.length - 2], traj[traj.length - 1], traj[0], traj[1]); vert(-1, p1); }
    out.push(...at(p1)); return out;
  }

  function buildTransit(linhas, G) {
    const stops = [], lines = [];
    linhas.forEach((l, li) => {
      const n = l.paradas.length, cfg = TIPO[l.tipo] || PADRAO, off = stops.length;
      const traj = l.trajeto && l.trajeto.length >= 4 ? l.trajeto : null;
      const L = traj ? projLinha(traj, l.paradas) : null;
      const gap = j => { const k = (j + 1) % n;
        if (L) return ((L.pos[k] - L.pos[j]) % L.total + L.total) % L.total;
        return dist2p(l.paradas[j], l.paradas[k]) * 1.3; };
      lines.push({ li, n, off, traj, L, cfg, gap });
      l.paradas.forEach((p, j) => stops.push({ li, j, x: p[0], y: p[1] }));
    });
    const viz = stops.map(() => []);
    if (G) stops.forEach(st => { st.snap = snap(G, 'walk', st.x, st.y); });
    const cache = new Map();
    for (let a = 0; a < stops.length; a++) for (let b = a + 1; b < stops.length; b++) {
      const d = Math.hypot(stops[a].x - stops[b].x, stops[a].y - stops[b].y);
      if (d > MAX_BALDEACAO) continue;
      let t;
      if (G) {
        let A = cache.get(a); if (A === undefined) { A = aPeDesde(G, stops[a].x, stops[a].y, MAX_BALDEACAO * 2); cache.set(a, A); }
        const m = aPeAte(A, stops[b].snap); if (!isFinite(m) || m > MAX_BALDEACAO * 2) continue;   // sem caminho a pé curto: não é baldeação
        t = redeT(m);
      } else t = walkT(d);
      viz[a].push([b, t]); viz[b].push([a, t]);
    }
    return { stops, lines, viz, G };
  }

  function legCaminhada(G, P, Q) {
    const d = dist2p(P, Q);
    if (d < 15 || !G) return { tipo: 'walk', pts: [P[0], P[1], Q[0], Q[1]], m: d, t: walkT(d) };
    const r = route(G, 'walk', { x: P[0], y: P[1] }, { x: Q[0], y: Q[1] });
    if (!r) return { tipo: 'walk', pts: [P[0], P[1], Q[0], Q[1]], m: d, t: walkT(d) };
    const pts = [P[0], P[1], r.ligA.ate[0], r.ligA.ate[1], ...r.pts, r.ligB.de[0], r.ligB.de[1], Q[0], Q[1]];
    const m = r.metros + r.ligA.dist + r.ligB.dist;
    return { tipo: 'walk', pts, m, t: r.segundos + (r.ligA.dist + r.ligB.dist) / WALK_V };
  }

  function transit(T, G, A, B) {
    const S = T.stops, N = S.length * 2, F = i => 2 * i, Bd = i => 2 * i + 1;
    if (!S.length) return { semLinhas: true };
    const cfgDe = i => T.lines[S[i].li].cfg;
    const prox = i => { const L = T.lines[S[i].li]; return L.off + (S[i].j + 1) % L.n; };
    const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), heap = new Heap();
    const comRede = G && T.G === G;
    const RA = comRede ? aPeDesde(G, A.x, A.y, MAX_ACESSO * 1.6) : null, RB = comRede ? aPeDesde(G, B.x, B.y, MAX_ACESSO * 1.6) : null;
    // tempo a pé até a parada i a partir de R (rede) ou em linha reta; Infinity se longe demais / sem caminho
    const acesso = (R, P, i) => {
      const d = Math.hypot(S[i].x - P.x, S[i].y - P.y); if (d > MAX_ACESSO) return Infinity;
      if (!R) return walkT(d);
      const m = aPeAte(R, S[i].snap); return m > MAX_ACESSO * 1.6 ? Infinity : redeT(m);
    };
    for (let i = 0; i < S.length; i++) { const c = acesso(RA, A, i); if (isFinite(c)) { dist[F(i)] = c; heap.push(c, F(i)); } }
    while (heap.size) {
      const [d, u] = heap.pop(); if (d > dist[u]) continue;
      const i = u >> 1, noVeiculo = u & 1, relax = (v, c) => { if (d + c < dist[v]) { dist[v] = d + c; prev[v] = u; heap.push(d + c, v); } };
      if (!noVeiculo) {
        relax(Bd(i), cfgDe(i).espera);
        for (const [m, tm] of T.viz[i]) relax(F(m), tm);
      } else {
        relax(F(i), 0);
        const L = T.lines[S[i].li]; relax(Bd(prox(i)), viagem(L.cfg, L.gap(S[i].j)) + DWELL);
      }
    }
    let melhor = { c: Infinity };
    for (let i = 0; i < S.length; i++) { if (!isFinite(dist[F(i)])) continue; const c = dist[F(i)] + acesso(RB, B, i); if (c < melhor.c) melhor = { c, i }; }
    let aPeDireto = walkT(Math.hypot(A.x - B.x, A.y - B.y));
    if (comRede) { const w = route(G, 'walk', A, B); aPeDireto = w ? w.segundos + (w.ligA.dist + w.ligB.dist) / WALK_V : Infinity; }
    if (!isFinite(melhor.c)) return { semCaminho: true, aPe: aPeDireto };
    if (aPeDireto <= melhor.c) return { aPeMelhor: true, aPe: aPeDireto };

    // caminho de nós
    const nos = []; for (let u = F(melhor.i); u !== -1; u = prev[u]) nos.push(u); nos.reverse();
    const legs = []; let embarque = null, tRide = 0, esperaTot = 0;
    const P = i => [S[i].x, S[i].y];
    legs.push(legCaminhada(G, [A.x, A.y], P(nos[0] >> 1)));
    for (let k = 1; k < nos.length; k++) {
      const u = nos[k - 1], v = nos[k], iu = u >> 1, iv = v >> 1;
      if (!(u & 1) && (v & 1)) { embarque = { i: iu, t: 0 }; esperaTot += cfgDe(iu).espera; }
      else if ((u & 1) && (v & 1)) { const L = T.lines[S[iu].li]; embarque.t += viagem(L.cfg, L.gap(S[iu].j)) + DWELL; }
      else if ((u & 1) && !(v & 1)) {
        const L = T.lines[S[iu].li], j0 = S[embarque.i].j, j1 = S[iu].j;
        let pts; if (L.traj) pts = entre(L.traj, L.L, L.L.pos[j0], L.L.pos[j1]);
        else { pts = []; for (let j = j0; ; j = (j + 1) % L.n) { pts.push(S[L.off + j].x, S[L.off + j].y); if (j === j1) break; } }
        let m = 0; for (let j = j0; j !== j1; j = (j + 1) % L.n) m += L.gap(j);
        legs.push({ tipo: 'ride', linha: L.li, de: embarque.i, para: iu, paradas: (j1 - j0 + L.n) % L.n, pts, m, t: embarque.t, espera: L.cfg.espera });
        tRide += embarque.t; embarque = null;
      } else legs.push(legCaminhada(G, P(iu), P(iv)));
    }
    legs.push(legCaminhada(G, P(melhor.i), [B.x, B.y]));
    let segundos = esperaTot + tRide, metros = 0;
    for (const l of legs) { if (l.tipo === 'walk') segundos += l.t; metros += l.m; }
    return { legs, segundos, metros, espera: esperaTot, aPe: aPeDireto, stops: S };
  }

  /* Onde deixar o carro para um ponto fora da rua (prédio no meio do parque etc.): o nó com acesso de carro
   * (rua comum, não rodovia) com a menor caminhada pelos caminhos até o ponto. null se o ponto já está na rua. */
  function pontoCarro(G, x, y) {
    const s = snap(G, 'car', x, y); if (s && s.dist <= 25) return null;
    const A = aPeDesde(G, x, y, 3000); if (!A) return null;
    if (!G.pos) { G.pos = new Float64Array(G.nodes * 2); for (const e of G.edges) { G.pos[2 * e.a] = e.p[0]; G.pos[2 * e.a + 1] = e.p[1]; G.pos[2 * e.b] = e.p[e.p.length - 2]; G.pos[2 * e.b + 1] = e.p[e.p.length - 1]; } }
    let best = null;
    for (const [n, d] of A.dist) {
      if (best && d >= best.m) continue;
      if (!G.adj.car[n].some(ei => G.edges[ei].k !== 'hwy')) continue;
      best = { x: G.pos[2 * n], y: G.pos[2 * n + 1], m: d + A.s.dist };
    }
    return best;
  }

  g.Rotas = { build, route, VEL, buildTransit, transit, pontoCarro };
  if (typeof module !== 'undefined') module.exports = g.Rotas;
})(typeof window !== 'undefined' ? window : globalThis);
