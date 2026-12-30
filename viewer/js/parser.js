/* Conversor .cslmap / .cslmap.gz -> dados do mapa (roda 100% no navegador). */
(function (g) {
  'use strict';

  const NOMES_PT = {
    'Fire House': 'Quartel de bombeiros', 'Elementary School': 'Escola fundamental',
    'High School': 'Ensino médio', 'Community School': 'Escola comunitária',
    'Police Station': 'Delegacia de polícia', 'Medical Clinic': 'Clínica médica',
    'Airplane Connection': 'Conexão aérea', 'Ship Connection': 'Conexão marítima',
    'Train Station': 'Estação de trem', 'Bus Station': 'Terminal de ônibus',
    'Bus Depot': 'Garagem de ônibus', 'Taxi Stand': 'Ponto de táxi',
    'Taxi Depot': 'Garagem de táxi', 'Combustion Plant': 'Usina de incineração', 'Wind Turbine': 'Turbina eólica',
    'Advanced Wind Turbine': 'Turbina eólica avançada', 'Dam Power House': 'Casa de força da barragem',
    'Landfill Site': 'Aterro sanitário', 'Cargo Center': 'Centro de carga',
    'Cargo Hub': 'Terminal de carga', 'Cargo Hub L': 'Terminal de carga',
    'Cargo Hub R': 'Terminal de carga', 'Water Intake': 'Captação de água',
    'Water Treatment Plant': 'Estação de tratamento de água', 'Cemetery': 'Cemitério',
    'Crematory': 'Crematório', 'Modern Technology Institute': 'Instituto de Tecnologia Moderna',
    'University of Creative Arts': 'Universidade de Artes Criativas', 'Sauna': 'Sauna',
    'Post Office 01': 'Agência dos correios', 'Oppression Office': 'Escritório de Opressão',
    'Sports Hall and Gymnasium': 'Ginásio esportivo', 'Eldercare 01': 'Casa de repouso',
    'Fancy Fountain': 'Fonte decorativa', 'Library 01': 'Biblioteca',
    'Warehouse with Railway Connection Sub': 'Armazém com ramal ferroviário',
  };
  const CATS_POI = {
    edu: ['Educação', '#f29900', 'E'], hea: ['Saúde', '#d93025', '+'],
    fire: ['Bombeiros', '#e8710a', 'B'], pol: ['Polícia', '#1a4fa3', 'P'],
    gar: ['Resíduos', '#7b6a52', 'R'], fun: ['Serviços funerários', '#5f6368', 'F'],
    wat: ['Água', '#1a9ed9', 'A'], ene: ['Energia', '#f9ab00', 'Z'],
    trn: ['Transporte', '#137333', 'T'], mon: ['Monumentos e lazer', '#a142f4', 'M'],
    svc: ['Outros serviços', '#80868b', 'S'],
  };
  const NIVEL = { Residential: 'Residencial', Commercial: 'Comercial', Industrial: 'Industrial', Office: 'Escritórios' };
  const DENS = { Low: 'baixa densidade', High: 'alta densidade', Generic: '' };


  const bonito = n => n.replace(/_/g, ' ').trim().replace(/(?<=[a-z])(?=[A-Z])/g, ' ');
  const f1 = v => Math.round(parseFloat(v) * 10) / 10;
  const tx = (k, v) => (g.I18N ? g.I18N.t(k, v) : k);
  const tick = () => new Promise(r => setTimeout(r, 0));

  // ---- helpers XML ----
  const kids = el => Array.from(el ? el.children : []);
  const kid = (el, tag) => { if (!el) return null; for (const c of el.children) if (c.tagName === tag) return c; return null; };
  const ktext = (el, tag) => { const k = kid(el, tag); return k ? k.textContent : null; };
  const ga = (el, a) => el.getAttribute(a);

  function classificarSeg(icls, nome) {
    const t = icls.includes('Tunnel') || nome.includes('Tunnel');
    const e = nome.includes('Elevated') || nome.includes('Bridge') || nome.includes('Viaduct');
    let k;
    if (/Invisible/i.test(nome)) return ['inv', 0];   // caminho invisível (cidadãos na praia): não desenhar nem listar, só andar a pé
    if (/Bus Only/i.test(nome)) return ['busv', (t ? 1 : 0) | (e ? 2 : 0)];   // via exclusiva de ônibus (asset sobre classe Highway)
    if (/Pedestrian Street/i.test(nome)) return ['calc', (t ? 1 : 0) | (e ? 2 : 0)];   // calçadão (asset sobre classe Highway): só pedestres, lixo e emergência
    if (icls.endsWith(' Tunnel') && /Road$/.test(icls.slice(0, -7))) icls = icls.slice(0, -7);   // 'Medium Road Tunnel' etc.: via em túnel
    if (icls === 'Highway' || icls === 'Highway Tunnel') k = 'hwy';
    else if (icls === 'Large Road') k = 'large';
    else if (icls === 'Medium Road') k = 'medium';
    else if (icls === 'Small Road') k = 'small';
    else if (icls === 'Gravel Road') k = 'gravel';
    else if (['Pedestrian Path', 'Pedestrian Way', 'Pedestrian Bridge'].includes(icls)) k = 'ped';
    else if (icls === 'Train Track' || icls === 'Train Track Tunnel') k = 'train';
    else if (icls === 'Monorail Track') k = 'mono';
    else if (icls === 'Metro Track') k = 'metro';   // só superfície e elevado: os túneis ('Metro Track Tunnel') ficam fora
    else if (icls === 'Airplane Runway') k = 'pista';   // pistas de pouso e de táxi
    else if (icls === 'CableCar Path') k = 'cable';   // 'CableCar Line' é a ligação reta entre as estações: não desenhar
    else if (icls === 'Electricity Wire') k = 'power';
    else if (icls === 'Landscaping Canal') k = 'canal';
    else if (['Landscaping Quay', 'Ship Dock'].includes(icls)) k = 'quay';
    else return [null, 0];
    return [k, (t ? 1 : 0) | (e ? 2 : 0)];
  }

  // Regra: todo prédio aparece no mapa, menos o que está nesta lista. São peças do jogo (pilares, trevos prontos, junções,
  // pontos de animais) e pedras. O export do mod traz a IA do prédio; sem ela (.cslmap, .cmm), vale o nome.
  const PECA_AI = /^(Building|Intersection|WildlifeSpawnPoint|CableCarPylon|MonorailPylon|PowerPole|WaterJunction)AI$/;
  // pilar só no fim do nome: "Caterpillar Museum" e "Pillars College", da oficina, são prédios
  const PECA_NOME = /(?<!cater)(pillar|pylon)[ _]?\d*$|wire anchor$|^(Water|Heating) Pipe Junction$|^Electricity Pole$|^Concourse Node Building$|^Wildlife Spawn Point|^Runway (Landing|Takeoff|Owner)/i;
  const PEDRA = /^(Rock (Formation|Area)|Boulder|Cliff|Cave) \d/;
  function foraDoMapa(b) {
    const nome = b.name || '';
    if (/^(Road|Train) Connection/.test(nome) || (PEDRA.test(nome) && (!b.ai || b.ai === 'DecorationBuildingAI'))) return true;
    if (b.ai) return PECA_AI.test(b.ai);
    return PECA_NOME.test(nome.replace(/^\d{5,}\./, '').replace(/[_ ]?Data$/, '')) || (b.srv === 'Road' && /Highway|Road$/.test(b.icls || ''));   // trevos prontos usam a classe da via
  }

  // Possíveis campos com nome próprio do edifício (o formato do arquivo não é documentado).
  const BLD_NOME_ATTRS = ['customName', 'CustomName', 'cname', 'bname', 'label', 'title', 'display', 'displayName'];
  const BLD_NOME_KIDS = ['CustomName', 'customName', 'BuildingName', 'DisplayName', 'Label', 'Title'];
  function nomeProprioBld(b) {
    for (const a of BLD_NOME_ATTRS) { const v = ga(b, a); if (v && v.trim()) return v.trim(); }
    for (const k of BLD_NOME_KIDS) { const v = ktext(b, k); if (v && v.trim()) return v.trim(); }
    return '';
  }

  // cada prédio de transporte aparece com o nome e o ícone do seu modo, não como "Transporte"
  const MODOS = { Metro: 'metro', Train: 'train', Tram: 'tram', Monorail: 'monorail', Bus: 'bus', Trolleybus: 'trolleybus', Taxi: 'taxi',
    Ship: 'ship', Plane: 'plane', Concourse: 'plane', CableCar: 'cablecar', Tours: 'tours', Post: 'post' };
  function modoTransporte(b) {
    if (b.srv !== 'PublicTransport') return null;
    const modo = MODOS[(b.subsrv || '').replace('PublicTransport', '')] || null, nome = (b.icls || '') + ' ' + (b.name || '');
    // o jogo põe a balsa junto com o navio, e o dirigível e o helicóptero junto com o avião: só o nome separa
    if (modo === 'ship' && /ferry/i.test(nome)) return 'ferry';
    if (modo === 'plane') return /blimp/i.test(nome) ? 'blimp' : /helicopter/i.test(nome) ? 'helicopter' : modo;
    return modo;
  }

  function classificarBuilding(b) {
    const srv = b.srv, sub = b.subsrv || '', icls = b.icls || '', name = b.name || '';   // b = objeto da fonte (XML ou JSON)
    const pt = NOMES_PT[name] || bonito(name);
    if (['Residential', 'Commercial', 'Industrial', 'Office'].includes(srv)) {
      const dens = sub.includes('Low') ? 'Low' : (sub.includes('High') ? 'High' : 'Generic');
      const lvl = /Level\s*(\d)/.exec(icls);
      const rot = NIVEL[srv] + (DENS[dens] ? ' · ' + DENS[dens] : '') + (lvl ? ' · nível ' + lvl[1] : '');
      let cat = { Residential: dens === 'Low' ? 'rl' : 'rh', Commercial: 'cl', Industrial: 'in', Office: 'of' }[srv];
      if (srv === 'Commercial' && dens === 'High') cat = 'ch';
      if (srv === 'Industrial' && sub.includes('Oil')) cat = 'oil';
      return [cat, null, rot, rot];
    }
    if (srv === 'PlayerIndustry') {
      return [sub.includes('Oil') ? 'oil' : sub.includes('Ore') ? 'ore' : 'in', null,
        sub.includes('Oil') ? 'Indústria de petróleo' : sub.includes('Ore') ? 'Mineração' : 'Indústria', pt];
    }
    if (name === 'Dam Node Building') return ['ene', null, 'Barragem (estrutura)', 'Barragem'];
    if (foraDoMapa(b)) return [null, null, '', pt];
    if (name === 'Cemetery' || name === 'Crematory') return ['svc', 'fun', pt, pt];
    // DLC Campus: as partes de um prédio (alas, arquibancadas) e a decoração aparecem no mapa, mas sem pino ([4])
    if (srv === 'PlayerEducation' || srv === 'VarsitySports')
      return ['svc', srv === 'VarsitySports' ? 'mon' : 'edu', pt, pt, !!b.prntb && b.prntb !== '0' || /Statue|Fountain/.test(name)];
    const poi = { Education: 'edu', HealthCare: 'hea', FireDepartment: 'fire', PoliceDepartment: 'pol',
      Garbage: 'gar', Water: 'wat', Electricity: 'ene', PublicTransport: 'trn', Monument: 'mon', Museums: 'mon' }[srv];
    if (poi) return ['svc', poi, pt, pt];
    const filho = !!b.prntb && b.prntb !== '0';   // parte de outro prédio: aparece, mas sem pino
    if (srv === 'Beautification') return b.ai === 'TransportStationAI' ? ['svc', 'trn', pt, pt, filho] : ['park', null, b.ai === 'DecorationBuildingAI' ? 'Edifício' : 'Parque', pt];
    if (srv === 'Fishing') return ['in', null, 'Indústria pesqueira', pt];
    if (['Hotel', 'Race', 'Tourism'].includes(srv)) return ['svc', 'mon', pt, pt, filho];
    return ['svc', 'svc', pt, pt, filho || /Toll ?Booth/i.test(name)];   // desastres, manutenção de vias e qualquer tipo que ainda não conhecemos
  }

  // ---------------------------------------------------------------- terreno
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function makeLUT(stops, lo, hi) {
    const n = hi - lo + 1, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = lo + i; let j = 0;
      while (j < stops.length - 2 && v > stops[j + 1][0]) j++;
      const [x0, c0] = stops[j], [x1, c1] = stops[j + 1];
      const t = Math.min(1, Math.max(0, (v - x0) / (x1 - x0)));
      for (let c = 0; c < 3; c++) out[i * 3 + c] = c0[c] + (c1[c] - c0[c]) * t;
    }
    return out;
  }


  const toBlob = (cv, type, q) => new Promise(res => cv.toBlob(res, type, q));
  function canvasFrom(S, fill) {
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const ctx = cv.getContext('2d'); const id = ctx.createImageData(S, S);
    fill(id.data); ctx.putImageData(id, 0, 0); return cv;
  }

  // As duas bases (relevo e claro) saem em ~5 m por pixel. O jogo só tem alturas a cada 16 m e matas a cada ~34 m;
  // por isso: alturas por bicúbica (costa e curvas de nível suaves), sombreamento multidirecional exagerado
  // (morros aparecem), curvas de nível e matas com borda definida (limiar suave sobre a densidade interpolada).
  const MAPA_RES = 3457;
  function pesosBic(n, src) {   // por pixel de saída: índice base na grade e 4 pesos Catmull-Rom
    const i0 = new Int32Array(n), w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const t = i * (src - 1) / (n - 1), b = Math.floor(t), u = t - b; i0[i] = b;
      const u2 = u * u, u3 = u2 * u;
      w[4 * i] = -.5 * u3 + u2 - .5 * u; w[4 * i + 1] = 1.5 * u3 - 2.5 * u2 + 1; w[4 * i + 2] = -1.5 * u3 + 2 * u2 + .5 * u; w[4 * i + 3] = .5 * u3 - .5 * u2; }
    return { i0, w };
  }
  // Altura de cada ponto em relação à água mais próxima, em metros: negativa = profundidade.
  // `agua` (profundidades da simulação do jogo) dá rios e lagos em qualquer altitude; sem ela, vale o nível do mar.
  const MOLHADO = .3;   // menos que isto é só umidade
  function alturaSobreAgua(H, N, sea, agua) {
    const E = new Float32Array(N * N);
    if (!agua || !agua.some(p => p > MOLHADO)) { for (let i = 0; i < E.length; i++) E[i] = H[i] - sea; return E; }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const i = r * N + c;
      if (agua[i] > MOLHADO) { E[i] = Math.min(-.7, MOLHADO - agua[i]); continue; }
      // margem: desnível até a água vizinha, para a costa cair no lugar certo entre dois pontos da grade
      let sup = -Infinity;
      for (let rr = Math.max(0, r - 1); rr <= Math.min(N - 1, r + 1); rr++) for (let cc = Math.max(0, c - 1); cc <= Math.min(N - 1, c + 1); cc++) {
        const k = rr * N + cc; if (agua[k] > MOLHADO) sup = Math.max(sup, H[k] + agua[k]); }
      E[i] = sup === -Infinity ? 3 : Math.max(.7, H[i] - sup);
    }
    return E;
  }
  // O canal é desenhado como via, com margens lisas. A água dele sai da grade (16 m), senão vira uma escadinha em volta.
  // Rio e lago ficam: são largos o bastante para conter um quadrado de água maior que a largura do canal.
  function semCanais(agua, N, vias) {
    const canais = vias.filter(v => v[0] === 'canal'); if (!agua || !canais.length) return agua;
    const cel = 17280 / (N - 1), out = agua.slice(), g = v => (v / 17280 + .5) * (N - 1), lim = v => Math.min(N - 1, Math.max(0, v));
    const largo = (r, c, k) => {   // algum quadrado k x k todo molhado contém o ponto?
      for (let r0 = Math.max(0, r - k + 1); r0 <= Math.min(r, N - k); r0++) prox: for (let c0 = Math.max(0, c - k + 1); c0 <= Math.min(c, N - k); c0++) {
        for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (!(agua[(r0 + i) * N + c0 + j] > MOLHADO)) continue prox;
        return true; }
      return false; };
    for (const [, larg, , p] of canais) {
      const k = Math.ceil(larg / cel) + 2, R = (larg / 2 + cel) / cel;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = g(p[i]), ay = g(p[i + 1]), dx = g(p[i + 2]) - ax, dy = g(p[i + 3]) - ay, L = dx * dx + dy * dy || 1;
        for (let r = lim(Math.floor(Math.min(ay, ay + dy) - R)); r <= lim(Math.ceil(Math.max(ay, ay + dy) + R)); r++)
          for (let c = lim(Math.floor(Math.min(ax, ax + dx) - R)); c <= lim(Math.ceil(Math.max(ax, ax + dx) + R)); c++) {
            const q = r * N + c; if (!(out[q] > MOLHADO)) continue;
            const t = Math.min(1, Math.max(0, ((c - ax) * dx + (r - ay) * dy) / L));
            if (Math.hypot(c - ax - dx * t, r - ay - dy * t) <= R && !largo(r, c, k)) out[q] = 0;
          }
      }
    }
    return out;
  }
  // percorre a imagem linha a linha (sem guardar a grade grande): px(o, h, e, sombra, mata, curva) pinta o pixel
  function rasterizar(SC, G, px) {
    const { H, E, N, HS, F, FN } = G;
    const pH = pesosBic(SC, N), pF = F ? pesosBic(SC, FN) : null;
    const clN = v => v < 0 ? 0 : v > N - 1 ? N - 1 : v, clF = v => v < 0 ? 0 : v > FN - 1 ? FN - 1 : v;
    const linH = new Float32Array(N), linS = new Float32Array(N), linE = new Float32Array(N), linF = F ? new Float32Array(FN) : null;
    const ant = new Float32Array(SC), cur = new Float32Array(SC);
    return canvasFrom(SC, d => {
      for (let r = 0; r < SC; r++) {
        const dr = SC - 1 - r, rb = pH.i0[r], w = pH.w;
        const k0 = w[4 * r], k1 = w[4 * r + 1], k2 = w[4 * r + 2], k3 = w[4 * r + 3];
        const L0 = clN(rb - 1) * N, L1 = clN(rb) * N, L2 = clN(rb + 1) * N, L3 = clN(rb + 2) * N;
        for (let c = 0; c < N; c++) { linH[c] = H[L0 + c] * k0 + H[L1 + c] * k1 + H[L2 + c] * k2 + H[L3 + c] * k3;
          linE[c] = E[L0 + c] * k0 + E[L1 + c] * k1 + E[L2 + c] * k2 + E[L3 + c] * k3;
          linS[c] = HS[L0 + c] * k0 + HS[L1 + c] * k1 + HS[L2 + c] * k2 + HS[L3 + c] * k3; }
        if (F) { const fb = pF.i0[r], q0 = pF.w[4 * r], q1 = pF.w[4 * r + 1], q2 = pF.w[4 * r + 2], q3 = pF.w[4 * r + 3];
          const M0 = clF(fb - 1) * FN, M1 = clF(fb) * FN, M2 = clF(fb + 1) * FN, M3 = clF(fb + 2) * FN;
          for (let c = 0; c < FN; c++) linF[c] = F[M0 + c] * q0 + F[M1 + c] * q1 + F[M2 + c] * q2 + F[M3 + c] * q3; }
        for (let c = 0; c < SC; c++) {
          const cb = pH.i0[c], a0 = clN(cb - 1), a1 = clN(cb), a2 = clN(cb + 1), a3 = clN(cb + 2), j0 = w[4 * c], j1 = w[4 * c + 1], j2 = w[4 * c + 2], j3 = w[4 * c + 3];
          const h = linH[a0] * j0 + linH[a1] * j1 + linH[a2] * j2 + linH[a3] * j3;
          const sh = linS[a0] * j0 + linS[a1] * j1 + linS[a2] * j2 + linS[a3] * j3;
          const e = linE[a0] * j0 + linE[a1] * j1 + linE[a2] * j2 + linE[a3] * j3;
          let fo = 0;
          if (F) { const fb = pF.i0[c], q = pF.w; fo = linF[clF(fb - 1)] * q[4 * c] + linF[clF(fb)] * q[4 * c + 1] + linF[clF(fb + 1)] * q[4 * c + 2] + linF[clF(fb + 2)] * q[4 * c + 3]; }
          cur[c] = h;
          // curva de nível: o intervalo de 10 m muda em relação ao vizinho de cima/esquerda (1 = 10 m, 5 = 50 m)
          let cv = 0;
          if (r > 0 && c > 0) { const b = Math.floor(h / 10), bl = Math.floor(cur[c - 1] / 10), bu = Math.floor(ant[c] / 10);
            if (b !== bl || b !== bu) { const top = Math.max(b, bl, bu); cv = top % 5 === 0 ? 5 : 1; } }
          px((dr * SC + c) * 4, d, h, e, sh, fo, cv);
        }
        ant.set(cur);
      }
    });
  }

  async function renderTerreno(raw, N, sea, flo, agua) {
    const H = new Float32Array(N * N); for (let i = 0; i < H.length; i++) H[i] = raw[i] / 64;
    const E = alturaSobreAgua(H, N, sea, agua);
    // sombreamento multidirecional na grade do jogo (16 m), com exagero vertical para os morros aparecerem
    const cell = 17280 / (N - 1), Z = 3.2, alt = 40 * Math.PI / 180;
    const luzes = [[315, .5], [270, .2], [0, .2], [225, .1]].map(([az, p]) => { const a = az * Math.PI / 180; return [Math.sin(a) * Math.cos(alt), Math.cos(a) * Math.cos(alt), p]; });
    const lz = Math.sin(alt), HS = new Float32Array(N * N); let soma = 0, n = 0;
    for (let r = 0; r < N; r++) { const r0 = Math.max(0, r - 1), r1 = Math.min(N - 1, r + 1);
      for (let c = 0; c < N; c++) { const c0 = Math.max(0, c - 1), c1 = Math.min(N - 1, c + 1);
        const gx = (H[r * N + c1] - H[r * N + c0]) * Z / ((c1 - c0) * cell), gy = (H[r1 * N + c] - H[r0 * N + c]) * Z / ((r1 - r0) * cell);
        const nl = Math.sqrt(gx * gx + gy * gy + 1); let v = 0;
        for (const [lx, ly, p] of luzes) v += p * Math.max(0, (-gx * lx - gy * ly + lz) / nl);
        HS[r * N + c] = v; if (E[r * N + c] > 0) { soma += v; n++; } } }
    const media = n ? soma / n : .7;
    let F = null, FN = 0;
    if (flo) { FN = flo.w; const F0 = new Float32Array(flo.data.length); for (let i = 0; i < F0.length; i++) F0[i] = flo.data[i] / 255;
      // desfoque leve (1-2-1) para a mata virar manchas coesas, não granulado
      F = new Float32Array(F0.length);
      for (let r = 0; r < FN; r++) for (let c = 0; c < FN; c++) { let t = 0, p = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= FN || cc >= FN) continue; const w = (2 - Math.abs(dr)) * (2 - Math.abs(dc)); t += F0[rr * FN + cc] * w; p += w; }
        F[r * FN + c] = t / p; } }
    const G = { H, E, N, HS, F, FN };
    const mataA = fo => smooth(.12, .24, fo) * (.55 + .45 * Math.min(1, fo));   // borda definida; mais denso = mais escuro

    const HI = 1200;
    const terraLUT = makeLUT([[0, [232, 222, 176]], [6, [205, 223, 158]], [40, [172, 208, 136]], [140, [196, 208, 148]],
      [260, [206, 190, 140]], [420, [180, 158, 128]], [560, [160, 144, 124]], [720, [236, 236, 232]]], 0, HI);
    const aguaLUT = makeLUT([[0, [165, 214, 232]], [12, [126, 190, 222]], [80, [84, 148, 200]], [300, [52, 108, 168]], [700, [34, 78, 140]]], 0, 1200);
    const SC = MAPA_RES;
    // relevo: cores por altitude, sombreamento forte, matas e curvas de nível
    const cv1 = rasterizar(SC, G, (o, d, h, e, sh, fo, cv) => {
      const k = Math.min(1.35, Math.max(.3, .36 + 1.25 * (sh - media + .5)));
      const ti = Math.min(HI, Math.max(0, Math.round(h - sea))) * 3;
      let tr = terraLUT[ti], tg = terraLUT[ti + 1], tb = terraLUT[ti + 2];
      if (fo > 0) { const a = mataA(fo) * .7; tr = tr * (1 - a) + 62 * a; tg = tg * (1 - a) + 124 * a; tb = tb * (1 - a) + 70 * a; }
      tr *= k; tg *= k; tb *= k;
      if (cv && e > 1) { const q = cv === 5 ? .72 : .88; tr *= q; tg *= q; tb *= q; }
      const di = Math.min(1200, Math.max(0, Math.round(-e))) * 3, ka = .93 + .14 * (sh - media + .5), m = smooth(-.6, .6, e);
      d[o] = aguaLUT[di] * ka * (1 - m) + tr * m; d[o + 1] = aguaLUT[di + 1] * ka * (1 - m) + tg * m; d[o + 2] = aguaLUT[di + 2] * ka * (1 - m) + tb * m; d[o + 3] = 255;
    });
    const terreno = await toWebp(cv1, .86);
    const th = document.createElement('canvas'); th.width = th.height = 360; th.getContext('2d').drawImage(cv1, 0, 0, 360, 360);
    cv1.width = cv1.height = 1;   // libera a memória antes da segunda imagem
    // claro: fundo neutro, matas definidas, sombreado leve e curvas de 50 m bem discretas
    const cv2 = rasterizar(SC, G, (o, d, h, e, sh, fo, cv) => {
      const m = smooth(-.6, .6, e);
      let R = 241, Gc = 238, B = 229;
      if (fo > 0 && m > 0) { const a = mataA(fo) * .85; R = R * (1 - a) + 188 * a; Gc = Gc * (1 - a) + 221 * a; B = B * (1 - a) + 168 * a; }
      const k = 1 + .22 * (sh - media); R *= k; Gc *= k; B *= k;
      if (cv === 5 && e > 1) { R *= .955; Gc *= .955; B *= .955; }
      d[o] = 168 * (1 - m) + R * m; d[o + 1] = 210 * (1 - m) + Gc * m; d[o + 2] = 226 * (1 - m) + B * m; d[o + 3] = 255;
    });
    const claro = await toWebp(cv2, .9);
    cv2.width = cv2.height = 1;
    return [terreno, claro, await toBlob(th, 'image/jpeg', 0.8)];
  }
  // WebP (bem menor nessa resolução); navegador sem WebP no canvas devolve PNG -> usa JPEG
  async function toWebp(cv, q) { const b = await toBlob(cv, 'image/webp', q); return b && b.type === 'image/webp' ? b : toBlob(cv, 'image/jpeg', q); }

  // ---------------------------------------------------------------- roteamento das linhas
  class Heap {
    constructor() { this.a = []; }
    get size() { return this.a.length; }
    push(d, n) { const a = this.a; a.push([d, n]); let i = a.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
    pop() { const a = this.a, top = a[0], last = a.pop();
      if (a.length) { a[0] = last; let i = 0;
        for (;;) { let l = 2 * i + 1, r = l + 1, m = i;
          if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r;
          if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
      return top; }
  }
  const MODO_KINDS = { Bus: new Set(['hwy', 'large', 'medium', 'small', 'gravel', 'busv']), Train: new Set(['train']), Tram: new Set(['hwy', 'large', 'medium', 'small', 'gravel', 'busv']) };   // VLT/bonde roda nas vias
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // remove "espigões": trechos curtos em que a linha vai até uma parada lateral e volta pelo mesmo caminho.
  // Idas e voltas longas (terminal de uma linha de 2 paradas, por exemplo) são mantidas.
  function limparEspigoes(f, maxLen = 160) {
    let P = []; for (let i = 0; i < f.length; i += 2) { const q = [f[i], f[i + 1]]; if (!P.length || Math.hypot(P[P.length - 1][0] - q[0], P[P.length - 1][1] - q[1]) >= 1) P.push(q); }
    const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    for (let volta = 0; volta < 50; volta++) {
      let mudou = false;
      for (let i = 1; i < P.length - 1; i++) {
        const a = P[i - 1], b = P[i], c = P[i + 1], lu = D(a, b), lv = D(c, b);
        if (lu < 1e-6 || lv < 1e-6 || ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / (lu * lv) < .97) continue;   // não é inversão
        let m = 0, len = lu;
        while (i - m - 1 >= 0 && i + m + 1 < P.length && D(P[i - m - 1], P[i + m + 1]) < 3) { m++; if (i - m - 1 >= 0) len += D(P[i - m], P[i - m - 1]); }
        if (m >= 1 && len <= maxLen) {   // espigão espelhado
          const J = P[i - m], ant = P[i - m - 1], dep = P[i + m + 1];
          if (ant && dep) {   // se depois da junção a linha também inverte, é uma ida e volta longa (não um desvio): mantém
            const ux = ant[0] - J[0], uy = ant[1] - J[1], vx = dep[0] - J[0], vy = dep[1] - J[1], la = Math.hypot(ux, uy), lb = Math.hypot(vx, vy);
            if (la > 1e-6 && lb > 1e-6 && (ux * vx + uy * vy) / (la * lb) > .97) continue;
          }
          P.splice(i - m + 1, 2 * m); mudou = true; i = Math.max(0, i - m - 1);
        }
        else if (m === 0 && lu <= 60 && lv <= 60) { P.splice(i, 1); mudou = true; i = Math.max(0, i - 2); }          // ponta isolada
      }
      if (!mudou) break;
    }
    const out = []; for (const q of P) out.push(q[0], q[1]); return out;
  }
  function rotearLinhas(segsRoute, rawXY, linhasRaw) {
    const grafos = {};
    for (const modo in MODO_KINDS) {
      const adj = new Map();
      for (const s of segsRoute) {
        if (!MODO_KINDS[modo].has(s.k)) continue;
        const pts = s.pts; let L = 0;
        for (let i = 0; i < pts.length - 1; i++) L += dist2(pts[i], pts[i + 1]);
        L = L || 1;
        if (!adj.has(s.u)) adj.set(s.u, []); if (!adj.has(s.v)) adj.set(s.v, []);
        adj.get(s.u).push([s.v, L, pts]); adj.get(s.v).push([s.u, L, pts]);
      }
      grafos[modo] = adj;
    }
    return linhasRaw.map(([tipo, ids]) => {
      const adj = grafos[tipo];
      if (!adj || ids.length < 2) return { flat: null, retas: 0 };
      const snap = nid => {
        if (adj.has(nid)) return nid;
        const xz = rawXY.get(nid); if (!xz) return null;
        let best = null, bd = 150;
        for (const n of adj.keys()) { const p = rawXY.get(n); if (!p) continue; const d = dist2(p, xz); if (d < bd) { best = n; bd = d; } }
        return best;
      };
      const alvos = ids.map(snap), n = alvos.length, rota = [], legs = []; let retas = 0;
      for (let a = 0; a < n; a++) {
        const u = alvos[a], v = alvos[(a + 1) % n];
        const sa = rawXY.get(ids[a]), sb = rawXY.get(ids[(a + 1) % n]);
        if (u == null || v == null) { if (sa && sb) { rota.push([sa, sb]); legs.push(sa, sb); } retas++; continue; }   // parada fora da malha: liga em linha reta
        if (u === v) { if (sa && sb) rota.push([sa, sb]); continue; }
        const dist = new Map([[u, 0]]), prev = new Map(), pq = new Heap(); pq.push(0, u);
        while (pq.size) {
          const [d, x] = pq.pop();
          if (x === v) break;
          if (d > (dist.has(x) ? dist.get(x) : 1e18)) continue;
          for (const [y, L, pts] of adj.get(x) || []) {
            const nd = d + L;
            if (nd < (dist.has(y) ? dist.get(y) : 1e18)) { dist.set(y, nd); prev.set(y, [x, pts]); pq.push(nd, y); }
          }
        }
        if (!prev.has(v)) { if (sa && sb) legs.push(sa, sb); rota.push([sa, sb]); retas++; continue; }
        const seq = []; let cur = v;
        while (cur !== u) { const [pu, pts] = prev.get(cur); seq.push(pts); cur = pu; }
        seq.reverse();
        let pos = rawXY.get(u) || seq[0][0];
        for (let pts of seq) {
          if (dist2(pts[0], pos) > dist2(pts[pts.length - 1], pos)) pts = pts.slice().reverse();
          rota.push(pts); pos = pts[pts.length - 1];
        }
      }
      const flat = [];
      for (const seg of rota) for (const p of seg) {
        if (!p) continue;
        if (!flat.length || Math.hypot(flat[flat.length - 2] - p[0], flat[flat.length - 1] - p[1]) > 0.5) flat.push(Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10);
      }
      const lim = limparEspigoes(flat);
      return { flat: lim.length >= 4 ? lim : (flat.length ? flat : null), retas, legs: legs.map(q => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]) };
    });
  }

  // ---------------------------------------------------------------- leitura
  async function lerTexto(file) {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    if (head[0] === 0x1f && head[1] === 0x8b) {
      if (typeof DecompressionStream === 'undefined') throw new Error(tx('err.gz'));
      return await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text();
    }
    return await file.text();
  }

  const topN = (m, n) => Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, n);

  // ---------------------------------------------------------------- etapa 1: arquivo -> "fonte" (objetos simples)
  // Duas origens possíveis, com o mesmo formato de saída:
  //  - .cslmap (XML do mod CSL Map View)
  //  - .moderncsl.json v3+ (seção "map" do mod Cimaps, que dispensa o .cslmap)
  // fonte = { cidade, gerado, sea, raw(Float32Array N*N, altura*64), N, agua(Float32Array N*N, metros)|undefined, flo{data,h,w}|null,
  //           segs[{id,sn,en,icls,nome,rua,width,pts[[x,y,z]]}], blds[{id,name,srv,subsrv,icls,prntb,subb,proprio,pts}],
  //           dists[[nome,x,z]], parks[[nome,x,z,tipo]], nodes Map(id->[x,z]), trans[{id,nome,tipo,cor,stops[ids],arq}], dg }
  function fonteDoXML(root) {
    const sea = parseFloat(ktext(root, 'SeaLevel') || 190);
    const terr = kid(root, 'Terrains');
    if (!terr || !terr.children.length) throw new Error(tx('err.noTerrain'));
    const toks = terr.children[0].textContent.trim().replace(/,$/, '').split(',');
    const N = Math.round(Math.sqrt(toks.length));
    const raw = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) { const t = toks[i]; const k = t.indexOf(':'); raw[i] = parseInt(k < 0 ? t : t.slice(0, k), 10); }
    toks.length = 0;
    let flo = null;
    try {
      const rows = kids(kid(root, 'Forests')).map(f => f.textContent.trim().replace(/,$/, '').split(',').map(Number));
      if (rows.length > 1) { const w = rows[0].length, data = new Float32Array(rows.length * w);
        rows.forEach((r, i) => data.set(r.slice(0, w), i * w)); flo = { data, h: rows.length, w }; }
    } catch (e) { flo = null; }

    const dg = { segAttrs: new Set(), segKids: new Set(), bldAttrs: new Set(), bldKids: new Set() };
    const pontos = el => kids(kid(el, 'Points')).map(p => [parseFloat(ga(p, 'x')), parseFloat(ga(p, 'y')), parseFloat(ga(p, 'z'))]);
    const segs = [];
    let n = 0;
    for (const s of kids(kid(root, 'Segments'))) {
      if (n++ < 300) { s.getAttributeNames().forEach(a => dg.segAttrs.add(a)); kids(s).forEach(k => dg.segKids.add(k.tagName)); }
      segs.push({ id: ga(s, 'id'), sn: ga(s, 'sn'), en: ga(s, 'en'), icls: ga(s, 'icls') || '', nome: (ktext(s, 'Name') || '').trim(),
        rua: (ktext(s, 'CustomName') || '').trim(), width: parseFloat(ga(s, 'width')) || 8, pts: pontos(s) });
    }
    const blds = []; n = 0;
    for (const b of kids(kid(root, 'Buildings'))) {
      if (n++ < 300) { b.getAttributeNames().forEach(a => dg.bldAttrs.add(a)); kids(b).forEach(k => dg.bldKids.add(k.tagName)); }
      blds.push({ id: ga(b, 'id'), name: ga(b, 'name') || '', srv: ga(b, 'srv') || '', subsrv: ga(b, 'subsrv') || '', icls: ga(b, 'icls') || '',
        prntb: ga(b, 'prntb'), subb: ga(b, 'subb'), proprio: nomeProprioBld(b), pts: pontos(b) });
    }
    const dists = [], parks = [];
    for (const d of kids(kid(root, 'Districts'))) { const p = kid(d, 'P'); if (p) dists.push([ga(d, 'name'), parseFloat(ga(p, 'x')), parseFloat(ga(p, 'z'))]); }
    for (const d of kids(kid(root, 'Parks'))) { const p = kid(d, 'P'); if (p) parks.push([ga(d, 'name'), parseFloat(ga(p, 'x')), parseFloat(ga(p, 'z')), ktext(d, 'type')]); }
    const nodes = new Map();
    for (const nd of kids(kid(root, 'Nodes'))) { const p = kid(nd, 'Pos'); if (p) nodes.set(ga(nd, 'id'), [parseFloat(ga(p, 'x')), parseFloat(ga(p, 'z'))]); }
    const hex = v => ('0' + parseInt(v, 10).toString(16)).slice(-2);
    const trans = kids(kid(root, 'Transports')).map(t => { const c = kid(t, 'color');
      return { id: ga(t, 'id'), nome: (ga(t, 'name') || '').trim(), tipo: ga(t, 'type'), cor: c ? '#' + hex(ga(c, 'r')) + hex(ga(c, 'g')) + hex(ga(c, 'b')) : '#1a73e8',
        stops: kids(kid(t, 'Stops')).map(s => ga(s, 'node')), arq: kids(kid(t, 'Stops')).length }; });
    return { cidade: (ktext(root, 'City') || 'Cidade').trim(), gerado: (ktext(root, 'Generated') || '').trim(), sea, raw, N, flo,
      segs, blds, dists, parks, nodes, trans, dg: { segAttrs: [...dg.segAttrs], segKids: [...dg.segKids], bldAttrs: [...dg.bldAttrs], bldKids: [...dg.bldKids] } };
  }

  function fonteDoModern(j) {
    const m = j.map;
    if (!m || !m.terrain || !m.terrain.u16le || !m.nets) throw new Error(tx('err.noMapSection'));
    const b64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
    const N = m.terrain.size, tb = b64(m.terrain.u16le), dv = new DataView(tb.buffer), raw = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) raw[i] = dv.getUint16(2 * i, true);
    let agua = null;   // exports antigos não trazem a água simulada
    if (m.water && m.water.u16le && m.water.size === N) { const ab = b64(m.water.u16le), av = new DataView(ab.buffer); agua = new Float32Array(N * N); for (let i = 0; i < N * N; i++) agua[i] = av.getUint16(2 * i, true) / m.water.scale; }
    let flo = null;
    if (m.forest && m.forest.u8) { const fb = b64(m.forest.u8), n = m.forest.size, data = new Float32Array(n * n); for (let i = 0; i < n * n; i++) data[i] = fb[i]; flo = { data, h: n, w: n }; }
    const tri = a => { const o = []; for (let i = 0; i + 2 < (a || []).length; i += 3) o.push([a[i], a[i + 1], a[i + 2]]); return o; };
    // mesmas exclusões do CSL Map View; os prédios que ficam fora são decididos em foraDoMapa
    const NET_FORA = /^((Ship|Airplane) Path|Water Pipe|Transport Connection)$/;
    const segs = m.nets.filter(s => !NET_FORA.test(s.icls || '')).map(s => ({ id: String(s.id), sn: String(s.sn), en: String(s.en), icls: s.icls || '', nome: s.prefab || '', rua: (s.name || '').trim(), width: s.w || 8, pts: tri(s.pts) }));
    const blds = (m.buildings || []).map(b => ({ id: String(b.id), name: b.prefab || '', srv: b.srv || '', subsrv: b.sub || '', icls: b.icls || '', ai: b.ai || '',
      prntb: b.parent ? String(b.parent) : '', subb: b.subb ? String(b.subb) : '', proprio: '', pts: tri(b.pts) }));   // nomes próprios: mesclarModern
    const ptipo = new Map((m.parks || []).map(p => [p.id, p.type]));
    const dists = (j.districts || []).map(d => [d.name, d.label[0], d.label[1]]);
    const parks = (j.parks || []).map(p => [p.name, p.label[0], p.label[1], ptipo.get(p.id) || 'Generic']);
    const nodes = new Map(), trans = [];
    for (const l of j.lines || []) {
      for (const s of l.stops || []) nodes.set(String(s.node), [s.pos[0], s.pos[2]]);
      trans.push({ id: String(l.id), nome: (l.name || '').trim(), tipo: l.type, cor: l.color || '#1a73e8', stops: (l.stops || []).map(s => String(s.node)), arq: (l.stops || []).length });
    }
    return { cidade: (j.city || 'Cidade').trim(), gerado: j.generated || '', sea: m.seaLevel != null ? m.seaLevel : 190, raw, N, agua, flo, segs, blds, dists, parks, nodes, trans,
      dg: { segAttrs: ['id', 'sn', 'en', 'icls', 'prefab', 'w'], segKids: ['name', 'pts'], bldAttrs: ['id', 'prefab', 'srv', 'sub', 'icls', 'parent', 'subb'], bldKids: ['pts'] } };
  }

  // ---------------------------------------------------------------- etapa 2: fonte -> dados do mapa (igual para as duas origens)
  // há água no meio do trecho? (sem a grade da água não dá para saber)
  function temAgua(F, pts) {
    const a = pts[0], b = pts[pts.length - 1], m = pts.length > 2 ? pts[pts.length >> 1] : [(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2];
    const i = v => Math.min(F.N - 1, Math.max(0, Math.round((v / 17280 + .5) * (F.N - 1))));
    return F.agua[i(m[2]) * F.N + i(m[0])] > MOLHADO;
  }
  async function montar(F, P) {
    const sea = F.sea;
    await P(0.3, tx('parse.streets'));
    const roads = [], streets = [], streetIdx = new Map(), segsRoute = [];
    const nomesSeg = new Map(), prefabSeg = new Map();
    for (const s of F.segs) {
      let [k, flags] = classificarSeg(s.icls, s.nome);
      if (!k || !s.pts.length) continue;
      if (k === 'canal' && F.agua && !temAgua(F, s.pts)) k = 'quay';   // canal seco
      const pts = [], ptsXY = [];
      for (const [x, , z] of s.pts) { pts.push(f1(x), f1(z)); ptsXY.push([x, z]); }
      // `nome` é o tipo (prefab) da via; o nome da rua de verdade vem em `rua` (CustomName).
      if (s.nome) prefabSeg.set(s.nome, (prefabSeg.get(s.nome) || 0) + 1);
      let si = -1;
      if (s.rua && ['hwy', 'large', 'medium', 'small', 'gravel', 'ped', 'calc', 'busv'].includes(k)) {
        nomesSeg.set(s.rua, (nomesSeg.get(s.rua) || 0) + 1);
        if (!streetIdx.has(s.rua)) { streetIdx.set(s.rua, streets.length); streets.push(s.rua); }
        si = streetIdx.get(s.rua);
      }
      roads.push([k, s.width, flags, pts, si, parseInt(s.id, 10) || 0]);   // [5] = id do segmento no jogo (pontos vão de sn para en)
      segsRoute.push({ k, u: s.sn, v: s.en, pts: ptsXY });
    }

    await P(0.5, tx('parse.buildings'));
    const labels = [], labIdx = new Map(), bnames = [], bnIdx = new Map(), blds = [], pois = [], bprefabs = [], bpIdx = new Map();
    const nomesBld = new Map(); let nProprios = 0;
    const lig = v => { v = (v || '').trim(); return v && v !== '0' ? v : null; };
    for (const b of F.blds) {
      if (b.name) nomesBld.set(b.name, (nomesBld.get(b.name) || 0) + 1);
      const [cat, poi, rot, nome0, semPino] = classificarBuilding(b);
      if (!cat || !b.pts.length) continue;
      const pts = []; for (const [x, , z] of b.pts) pts.push(f1(x), f1(z));
      let cx = 0, cy = 0; for (let i = 0; i < pts.length; i += 2) { cx += pts[i]; cy += pts[i + 1]; }
      cx /= pts.length / 2; cy /= pts.length / 2;
      const yel = Math.round(b.pts[0][1] - sea);
      if (!labIdx.has(rot)) { labIdx.set(rot, labels.length); labels.push(rot); }
      const row = [poi || cat, labIdx.get(rot), pts, null, null, null, null, null];
      if (b.proprio) {
        nProprios++;
        if (!bnIdx.has(b.proprio)) { bnIdx.set(b.proprio, bnames.length); bnames.push(b.proprio); }
        row[3] = bnIdx.get(b.proprio);
      }
      if (b.name) { if (!bpIdx.has(b.name)) { bpIdx.set(b.name, bprefabs.length); bprefabs.push(b.name); } row[4] = bpIdx.get(b.name); }
      row[5] = lig(b.id); row[6] = lig(b.prntb); row[7] = lig(b.subb);
      const modo = modoTransporte(b); if (modo) row[9] = modo;   // [8] = moradores etc., preenchido em mesclarModern
      blds.push(row);
      if (poi && !semPino) pois.push([poi, b.proprio || nome0, Math.round(cx * 10) / 10, Math.round(cy * 10) / 10, yel, b.proprio ? nome0 : '', modo]);
    }

    await P(0.7, tx('parse.districts'));
    const areas = [];
    for (const [nome, x, z] of F.dists) areas.push(['dist', nome, f1(x), f1(z)]);
    const tipos = { Ore: 'Zona de minério', Oil: 'Zona de petróleo', Generic: 'Parque / área',
      GenericCampus: 'Campus', TradeSchool: 'Campus', LiberalArts: 'Campus', University: 'Campus' };
    for (const [nome, x, z, t] of F.parks) if (tipos[t]) areas.push(['park', nome, f1(x), f1(z), tipos[t]]);

    const nodes = new Map(), rawXY = new Map();
    F.nodes.forEach((xz, id) => { rawXY.set(id, xz); nodes.set(id, [f1(xz[0]), f1(xz[1])]); });
    const linhas = [], bruto = [];
    for (const t of F.trans) {
      const ids = t.stops.filter(i => nodes.has(i));
      if (!ids.length) continue;
      bruto.push([t.tipo, ids]);
      linhas.push({ id: t.id, arq: t.arq, nome: t.nome, tipo: t.tipo, cor: t.cor, paradas: ids.map(i => nodes.get(i)) });
    }
    await P(0.78, tx('parse.lines'));
    rotearLinhas(segsRoute, rawXY, bruto).forEach((tr, i) => { linhas[i].trajeto = tr.flat; linhas[i].retas = tr.retas; linhas[i].retasLeg = tr.legs; });

    const diag = {
      segTotal: F.segs.length, ruasComNome: roads.filter(r => r[4] >= 0).length, nomesDistintos: streets.length,
      topRuas: topN(nomesSeg, 15), topPrefabVia: topN(prefabSeg, 6),
      segAttrs: F.dg.segAttrs, segKids: F.dg.segKids,
      bldTotal: F.blds.length, bldProprios: nProprios, topPrefabBld: topN(nomesBld, 15),
      bldAttrs: F.dg.bldAttrs, bldKids: F.dg.bldKids,
      distritos: areas.filter(a => a[0] === 'dist').length, linhas: linhas.length,
      linhasInfo: linhas.map(l => ({ n: l.nome, t: l.tipo, arq: l.arq, u: l.paradas.length, r: l.retas || 0, tr: !!l.trajeto })),
    };
    const dados = { cidade: F.cidade, gerado: F.gerado, mar: sea, tam: 17280, estradas: roads, streets, labels, predios: blds, bnames, bprefabs, pois, areas, linhas,
      cats: CATS_POI, diag };

    await P(0.84, tx('parse.terrain'));
    const [terreno, claro, thumb] = await renderTerreno(F.raw, F.N, sea, F.flo, semCanais(F.agua, F.N, roads));
    const stats = { vias: roads.length, ruasNomeadas: streets.length, edificios: blds.length, pois: pois.length, linhas: linhas.length };
    return { cidade: F.cidade, gerado: F.gerado, stats, dados, terreno, claro, thumb };
  }

  // .cslmap / .cslmap.gz
  async function converter(file, progresso) {
    const P = (p, msg) => { if (progresso) progresso(p, msg); return tick(); };
    await P(0.02, tx('imp.reading'));
    const texto = await lerTexto(file);
    await P(0.12, tx('parse.xml'));
    const doc = new DOMParser().parseFromString(texto, 'text/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error(tx('err.xml'));
    await P(0.2, tx('parse.terrainRead'));
    const r = await montar(fonteDoXML(doc.documentElement), P);
    await P(1, tx('parse.done'));
    return r;
  }

  // .moderncsl.json(.gz) com a seção "map": mapa completo sem o .cslmap (já com os dados do jogo)
  async function converterModern(j, progresso) {
    const P = (p, msg) => { if (progresso) progresso(p, msg); return tick(); };
    await P(0.15, tx('parse.modern'));
    const r = await montar(fonteDoModern(j), P);
    mesclarModern(r.dados, j);
    r.stats.mod = true;
    await P(1, tx('parse.done'));
    return r;
  }

  // ---------------------------------------------------------------- dados do mod Cimaps (.moderncsl.json)
  // Junta ao mapa já convertido: traçado real e uso das linhas, moradores/empregos e nomes dos prédios,
  // mão única das vias e a geometria dos distritos. IDs de linha/parada/via/prédio são os do jogo (iguais aos do .cslmap).
  const r1 = v => Math.round(v * 10) / 10;
  function bezier(b, out) {   // b = [ax,az,bx,bz,cx,cz,dx,dz]
    const len = Math.hypot(b[6] - b[0], b[7] - b[1]) + Math.hypot(b[2] - b[0], b[3] - b[1]) + Math.hypot(b[6] - b[4], b[7] - b[5]);
    const n = Math.max(1, Math.min(16, Math.ceil(len / 12)));
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, E = t * t * t;
      const x = r1(A * b[0] + B * b[2] + C * b[4] + E * b[6]), y = r1(A * b[1] + B * b[3] + C * b[5] + E * b[7]);
      const L = out.length;
      if (L >= 2 && Math.abs(out[L - 2] - x) < 0.3 && Math.abs(out[L - 1] - y) < 0.3) continue;
      out.push(x, y);
    }
  }
  function lerModern(texto) {
    let j; try { j = JSON.parse(texto); } catch (e) { throw new Error(tx('err.json')); }
    if (!j || j.schema !== 'moderncsl') throw new Error(tx('err.notModern'));
    return j;
  }
  function mesclarModern(d, j) {
    const res = { linhas: 0, predios: 0, nomes: 0, vias: 0, transito: 0 };
    d.mod = { versao: j.version, gerado: j.generated, jogo: j.gameTime, pop: j.population || null, amostras: j.sampler || null };

    // linhas: por id do jogo; mapas antigos (sem id) casam pelo nome
    const porId = new Map(), porNome = new Map();
    (j.lines || []).forEach(l => { porId.set(String(l.id), l); porNome.set((l.name || '').trim(), l); });
    d.linhas.forEach(l => {
      const m = (l.id != null && porId.get(String(l.id))) || porNome.get(l.nome);
      if (!m || !m.stops || !m.stops.length) return;
      const flat = [], ini = [];
      m.stops.forEach(s => { ini.push(flat.length / 2); (s.path || []).forEach(b => bezier(b, flat)); });
      if (flat.length >= 4) { l.trajeto = flat; l.real = true; l.retas = 0; l.retasLeg = []; l.trechoIni = ini; }
      l.paradas = m.stops.map(s => [r1(s.pos[0]), r1(s.pos[2])]);
      l.pinfo = m.stops.map(s => ({ bairro: s.district || '', espera: s.waiting || 0, agora: s.waitingNow || null, media: s.avgWaiting || null, lot: s.avgLoadToNext || null }));
      const pax = (m.vehicles || []).reduce((a, v) => a + v.passengers, 0), cap = (m.vehicles || []).reduce((a, v) => a + v.capacity, 0);
      l.info = { semana: m.passengers || null, veic: (m.vehicles || []).length, alvo: m.targetVehicles, pax, cap,
        dia: m.activeDay, noite: m.activeNight, tarifa: m.ticketPrice, orcamento: m.budget, km: m.length / 1000, intervalo: m.averageInterval || 0 };
      if (m.name) l.nome = m.name.trim();
      if (m.color) l.cor = m.color;
      res.linhas++;
    });

    // prédios: [8] = [moradores, domicílios, trabalhadores, vagas, alunos, vagas de aluno, visitantes, abandonado]
    const bj = new Map((j.buildings || []).map(b => [String(b.id), b]));
    const bnIdx = new Map(d.bnames.map((n, i) => [n, i]));
    let totM = 0, totT = 0, totV = 0;
    d.predios.forEach(row => {
      const m = row[5] && bj.get(String(row[5])); if (!m) return;
      row[8] = [m.residents || 0, m.households || 0, m.workers || 0, m.jobSlots || 0, m.students || 0, m.studentSlots || 0, m.visitors || 0, m.abandoned ? 1 : 0];
      totM += m.residents || 0; totT += m.workers || 0; totV += m.jobSlots || 0;
      res.predios++;
      if (m.name && m.name.trim()) {
        const nome = m.name.trim();
        if (!bnIdx.has(nome)) { bnIdx.set(nome, d.bnames.length); d.bnames.push(nome); }
        const antigo = row[3] != null ? d.bnames[row[3]] : null;
        row[3] = bnIdx.get(nome); res.nomes++;
        // o pino do ponto de interesse ganha o nome próprio
        const p = row[2]; let cx = 0, cy = 0; for (let i = 0; i < p.length; i += 2) { cx += p[i]; cy += p[i + 1]; } cx /= p.length / 2; cy /= p.length / 2;
        for (const q of d.pois) if (Math.abs(q[2] - cx) < 1 && Math.abs(q[3] - cy) < 1) { if (!q[5] && q[1] !== nome) q[5] = antigo || q[1]; q[1] = nome; }
      }
    });
    d.mod.tot = { moradores: totM, trabalhadores: totT, vagas: totV };

    // vias: [6] = [faixas sn->en, faixas en->sn, tráfego 0-100, proibido carro, proibido pesados, tráfego médio, pico]
    const sj = new Map((j.segments || []).map(s => [s.id, s]));
    d.estradas.forEach(r => {
      const m = r[5] && sj.get(r[5]); if (!m) return;
      r[6] = [m.carFwd || 0, m.carBwd || 0, m.traffic || 0, m.carBan ? 1 : 0, m.heavyBan ? 1 : 0,
        m.trafficAvg != null ? Math.round(m.trafficAvg) : null, m.trafficMax != null ? m.trafficMax : null];
      res.vias++;
      if (m.trafficAvg != null) res.transito++;
    });

    // semáforos [x, z, personalizado] e origem/destino das viagens (amostrados pelo mod)
    d.semaforos = (j.trafficLights || []).map(a => [r1(a[1]), r1(a[2]), a[3] || 0]);
    d.od = j.trips && j.trips.districts ? j.trips : null;

    // distritos e parques: grade 512x512 (RLE por linha) + população por nome
    if (j.districtGrid && j.districtGrid.rows) d.dgrid = j.districtGrid;
    if (j.parkGrid && j.parkGrid.rows) d.pgrid = j.parkGrid;
    d.dnomes = {}; (j.districts || []).forEach(x => { d.dnomes[x.id] = x.name; });
    d.pnomes = {}; (j.parks || []).forEach(x => { d.pnomes[x.id] = x.name; });
    const pop = new Map((j.districts || []).map(x => [x.name, x.population]));
    d.areas.forEach(a => { if (a[0] === 'dist' && pop.has(a[1])) a[5] = pop.get(a[1]); });

    d.mod.res = res;
    return res;
  }

  // ---------------------------------------------------------------- pacote .zip (.moderncsl.zip do mod: .cslmap.gz + .moderncsl.json)
  // Lê zips sem compressão (os do mod) e com deflate (feitos à mão no Windows etc.). Devolve File[].
  async function abrirZip(file) {
    const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error(tx('err.zipBroken'));
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const out = [];
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error(tx('err.zipBroken2'));
      const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true);
      const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const nome = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + ln));
      p += 46 + ln + le + lc;
      if (nome.endsWith('/')) continue;
      const ini = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), dados = buf.subarray(ini, ini + tam);
      let blob;
      if (metodo === 0) blob = new Blob([dados]);
      else if (metodo === 8) {
        if (typeof DecompressionStream === 'undefined') throw new Error(tx('err.zipDeflate'));
        blob = await new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      } else throw new Error(tx('err.zipMethod'));
      out.push(new File([blob], nome.split('/').pop()));
    }
    return out;
  }

  g.CSL = { classificarBuilding, modoTransporte, classificarSeg, alturaSobreAgua, semCanais, fonteDoModern, converter, converterModern, lerTexto, CATS_POI, limparEspigoes, mesclarModern, lerModern, abrirZip };
})(window);
