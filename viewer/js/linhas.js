/* Números de cada linha de transporte, a partir dos dados do mod (l.info e l.pinfo).
 * Unidades do jogo: o intervalo entre veículos (m_averageInterval) conta passos de 256 quadros da simulação;
 * a semana das estatísticas tem 4096 quadros (16 passos) e a velocidade 1x roda a 60 quadros por segundo. */
(function (g) {
  'use strict';
  const PASSOS_SEMANA = 16, SEG_PASSO = 256 / 60;

  function calc(l) {
    const inf = l.info; if (!inf) return null;
    const pi = l.pinfo || [], n = pi.length, r = { veic: inf.veic, alvo: inf.alvo, km: inf.km || null, paradas: l.paradas.length };
    r.lug = inf.veic ? inf.cap / inf.veic : null;                       // lugares por veículo
    r.pax = inf.semana ? inf.semana.residents.final + inf.semana.tourists.final : null;   // embarques na última semana
    // 255 é o teto do contador do jogo: o intervalo real é desconhecido
    const iv = inf.intervalo > 0 && inf.intervalo < 255 && inf.veic ? inf.intervalo : null;
    r.porSemana = iv ? PASSOS_SEMANA / iv : null;                       // veículos que passam em cada ponto, por semana
    r.capSemana = iv ? r.porSemana * r.lug : null;                      // lugares que passam em cada ponto, por semana
    r.intervaloS = iv ? iv * SEG_PASSO : null;
    r.voltaS = iv ? iv * inf.veic * SEG_PASSO : null;                   // veículos x intervalo = volta completa

    // lotação: pi[j].lot é o trecho que sai da parada j
    const lot = pi.map(p => p.lot && p.lot.capacity > 0 ? p.lot : null);
    let sp = 0, sc = 0;
    lot.forEach(t => { if (t) { const k = t.samples || 1; sp += t.passengers * k; sc += t.capacity * k; } });
    r.uso = sc ? 100 * sp / sc : null;
    const maior = f => { let b = -1, bv = 0; for (let j = 0; j < n; j++) { const v = f(j); if (v != null && v > bv) { bv = v; b = j; } } return b; };
    r.lot = lot;
    // saldo de cada parada: quanto o veículo sai mais cheio (+) ou mais vazio (-) do que chegou
    r.saldo = lot.map((t, j) => { const a = lot[(j + n - 1) % n]; return n > 1 && t && a ? t.passengers - a.passengers : null; });
    r.fila = pi.map(p => p.media ? p.media.total : p.espera);
    r.cheio = maior(j => lot[j] && lot[j].occupancy);
    r.enche = maior(j => r.saldo[j]);
    r.esvazia = maior(j => r.saldo[j] == null ? null : -r.saldo[j]);
    r.maisFila = maior(j => r.fila[j]);
    r.usoMax = r.cheio >= 0 ? lot[r.cheio].occupancy : null;
    return r;
  }

  // pontas da linha: o par de paradas mais distante entre si
  function pontas(l) {
    const p = l.paradas; let b = [0, 0], bd = -1;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { const d = (p[i][0] - p[j][0]) ** 2 + (p[i][1] - p[j][1]) ** 2; if (d > bd) { bd = d; b = [i, j]; } }
    return b;
  }
  g.Linhas = { calc, pontas };
})(typeof window !== 'undefined' ? window : globalThis);
