// Cálculo da locação de varejo (função pura): diárias, horas extras, km, combustível, devolução em outra loja, adicionais e avarias.
// Regras da especificação (seção 7). Os parâmetros chegam já resolvidos para a loja.

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const minutos = (a, b) => Math.round((Date.parse(`${b}:00Z`) - Date.parse(`${a}:00Z`)) / 60000);

/** Diárias de 24 h e horas extras entre retirada e devolução ("AAAA-MM-DDTHH:MM"), com tolerância e conversão de horas em diária. */
export function periodo(ret, dev, { tolerMin = 59, horasViraDiaria = 5 } = {}) {
  const total = Math.max(0, minutos(ret, dev));
  let dias = Math.max(1, Math.floor(total / 1440));
  const resto = Math.max(0, total - dias * 1440);
  let horasExtras = 0;
  if (resto > tolerMin) {
    const h = Math.ceil(resto / 60);
    if (h >= horasViraDiaria) dias += 1;
    else horasExtras = h;
  }
  return { minutos: total, dias, horasExtras };
}

/** Valor da diária pela faixa de dias da tarifa (diária, semanal a partir de 7, mensal a partir de 30). */
export function diariaDaFaixa(tarifa, dias) {
  if (dias >= 30 && Number(tarifa.U_Mensal) > 0) return { valor: Number(tarifa.U_Mensal), faixa: 'mensal' };
  if (dias >= 7 && Number(tarifa.U_Semanal) > 0) return { valor: Number(tarifa.U_Semanal), faixa: 'semanal' };
  return { valor: Number(tarifa.U_Diaria), faixa: 'diária' };
}

/**
 * @param {object} p
 * @param {string} p.ret,p.dev       retirada e devolução (efetiva ou prevista)
 * @param {object} p.tarifa          linha de @SPS_LTA1 (Diaria, Semanal, Mensal, KmDia, VlrKm, HoraExtra, Plano)
 * @param {object} p.categoria       @SPS_LCAT (Name, ItemDiaria)
 * @param {object[]} [p.adicionais]  @SPS_LADI escolhidos ({...adicional, qtd})
 * @param {object} [p.params]        { tolerMin, horasViraDiaria, horaExtraFrac, combPrecoL, combTaxa, itens: {KM, HEX, COMB, RET, AVA} }
 * @param {number} [p.km]            km rodados (só na devolução)
 * @param {number} [p.combFalta]     oitavos faltando no tanque
 * @param {number} [p.tanque]        litros do tanque
 * @param {number} [p.taxaRetorno]   devolução em outra loja
 * @param {object[]} [p.avarias]     [{descr, valor}]
 * @param {number|null} [p.franquia] limite de responsabilidade do cliente em avarias (proteção contratada)
 */
export function calcularLocacao(p) {
  const pr = p.params || {};
  const per = periodo(p.ret, p.dev, pr);
  const linhas = [];
  const add = (tipo, descr, qtd, preco, itemCode, memoria) => {
    const total = round2(qtd * preco);
    if (total !== 0) linhas.push({ tipo, descr, qtd: round2(qtd), preco: round2(preco), total, itemCode: itemCode || '', memoria });
  };
  const faixa = diariaDaFaixa(p.tarifa, per.dias);
  add('DIA', `Diárias — ${p.categoria?.Name || ''}`, per.dias, faixa.valor, p.categoria?.U_ItemDiaria,
    `${per.dias} diária(s) de 24 h a ${brl(faixa.valor)} (faixa ${faixa.faixa}, ${p.tarifa.U_Plano === 'KMC' ? 'km controlado' : 'km livre'})`);
  if (per.horasExtras) {
    const vh = Number(p.tarifa.U_HoraExtra) > 0 ? Number(p.tarifa.U_HoraExtra) : round2(faixa.valor * (Number(pr.horaExtraFrac) || 0.2));
    add('HEX', 'Horas extras', per.horasExtras, vh, pr.itens?.HEX, `${per.horasExtras} h além das diárias (tolerância de ${pr.tolerMin ?? 59} min) a ${brl(vh)}`);
  }
  if (p.tarifa.U_Plano === 'KMC' && p.km != null) {
    const franquia = Number(p.tarifa.U_KmDia) * per.dias;
    const exced = Math.max(0, Math.ceil(Number(p.km) - franquia));
    add('KM', 'Km excedente', exced, Number(p.tarifa.U_VlrKm), pr.itens?.KM,
      `${Number(p.km)} km rodados − franquia de ${franquia} km (${Number(p.tarifa.U_KmDia)} km × ${per.dias} diárias) = ${exced} km`);
  }
  if (p.combFalta > 0 && p.tanque > 0) {
    const litros = round2((p.combFalta / 8) * p.tanque);
    add('COMB', 'Reabastecimento', litros, Number(pr.combPrecoL) || 0, pr.itens?.COMB, `Faltaram ${p.combFalta}/8 do tanque de ${p.tanque} L = ${litros} L`);
    if (Number(pr.combTaxa) > 0) add('COMB', 'Taxa de reabastecimento', 1, Number(pr.combTaxa), pr.itens?.COMB, 'Serviço de reabastecimento');
  }
  if (p.taxaRetorno > 0) add('RET', 'Devolução em outra loja', 1, p.taxaRetorno, pr.itens?.RET, 'Taxa da tabela entre lojas');
  for (const a of p.adicionais || []) {
    const qtd = Number(a.qtd) || 1;
    let preco = Number(a.U_Valor) || 0;
    let n = a.U_Cobranca === 'DIA' ? per.dias * qtd : qtd;
    let memo = a.U_Cobranca === 'DIA' ? `${per.dias} diária(s) × ${qtd} × ${brl(preco)}` : `${qtd} × ${brl(preco)}`;
    if (Number(a.U_Teto) > 0 && n * preco > Number(a.U_Teto) * qtd) {
      memo += ` (limitado ao teto de ${brl(a.U_Teto)})`;
      preco = Number(a.U_Teto);
      n = qtd;
    }
    add(a.U_Tipo === 'PROT' ? 'PROT' : 'ADIC', a.Name, n, preco, a.U_ItemCode, memo);
  }
  const avarias = (p.avarias || []).filter((x) => Number(x.valor) > 0);
  if (avarias.length) {
    const soma = round2(avarias.reduce((s, x) => s + Number(x.valor), 0));
    const lim = p.franquia != null && p.franquia >= 0 ? Math.min(soma, p.franquia) : soma;
    add('AVA', 'Avarias', 1, lim, pr.itens?.AVA,
      `${avarias.map((x) => `${x.descr}: ${brl(x.valor)}`).join('; ')}${lim < soma ? ` — limitado à franquia da proteção (${brl(p.franquia)})` : ''}`);
  }
  return { ...per, faixa: faixa.faixa, linhas, total: round2(linhas.reduce((s, l) => s + l.total, 0)) };
}
