// Painel em blocos por módulo: locação para empresas (frota, ocupação, faturamento, multas, contratos vencendo),
// pós-venda e varejo de veículos. O segmento só de varejo não mostra o bloco de empresas.
import { $, esc, brl, num, fmtD, fmtDT, compFmt, SETA, DOM, badge } from '../util.js';
import { get, qs } from '../api.js';

const CANAL = { BAL: 'Balcão', SIT: 'Site / app', AGE: 'Agência', COR: 'Corporativo', TEL: 'Telefone' };
const pct = (v) => `${num((v || 0) * 100, 0)}%`;
const fVar = { loja: '', dias: 30 };

/** Bloco do varejo de veículos (indicadores por loja e período). */
async function blocoVarejo(box, go, can) {
  const v = await get(`/var/indicadores${qs(fVar)}`);
  const ext = [['HEX', 'Horas extras'], ['KM', 'Km excedente'], ['COMB', 'Combustível'], ['RET', 'Devolução em outra loja'], ['AVA', 'Avarias'], ['PED', 'Pedágios repassados']];
  const totExt = ext.reduce((s, [k]) => s + v.extras[k], 0);
  const canais = Object.entries(v.reservas.canais).sort((a, b) => b[1] - a[1]);
  const totCanais = canais.reduce((s, [, n]) => s + n, 0);
  box.innerHTML = `<div class="row"><h2 style="margin:0">Varejo de veículos</h2><span class="spacer"></span>
    <select id="pvLoja" aria-label="Loja"><option value="">Todas as lojas</option>${v.lojas.map((l) => `<option value="${esc(l.Code)}" ${fVar.loja === l.Code ? 'selected' : ''}>${esc(l.Name)}</option>`).join('')}</select>
    <select id="pvDias" aria-label="Período">${[7, 30, 90].map((n) => `<option value="${n}" ${Number(fVar.dias) === n ? 'selected' : ''}>Últimos ${n} dias</option>`).join('')}</select>
    ${can('var.balcao') ? '<button type="button" class="mini" data-ir="balcao">Balcão</button>' : ''}</div>
  <div class="kpis" style="margin:10px 0">
    <div class="kpi"><div class="l">Ocupação agora</div><div class="v">${pct(v.frota.ocupacaoAgora)}</div><div class="bar"><i style="width:${(v.frota.ocupacaoAgora * 100).toFixed(1)}%"></i></div>
      <div class="sub">${v.frota.LOC} de ${v.frota.total} carros alugados · no período ${pct(v.ocupacaoPeriodo)}</div></div>
    <div class="kpi"><div class="l">Diária média realizada</div><div class="v" style="font-size:19px">${brl(v.diariaMedia)}</div><div class="sub">${v.contratosFechados} contrato(s) fechado(s)</div></div>
    <div class="kpi"><div class="l">Receita por carro por dia</div><div class="v" style="font-size:19px">${brl(v.receitaCarroDia)}</div><div class="sub">receita ${brl(v.receita)} · ticket ${brl(v.ticketMedio)}</div></div>
    <div class="kpi"><div class="l">Venda de proteções e adicionais</div><div class="v">${pct(v.adicionais.pctContratos)}</div><div class="sub">dos contratos levaram algo além do padrão · ${brl(v.adicionais.receita)}</div></div>
  </div>
  <div class="kpis" style="margin:0 0 10px">
    <div class="kpi"><div class="l">Retiradas hoje</div><div class="v">${v.hoje.retiradas}</div><div class="sub">reservas confirmadas</div></div>
    <div class="kpi ${v.hoje.atrasados ? 'alerta' : 'ok'}"><div class="l">Devoluções previstas</div><div class="v">${v.hoje.devolucoes}</div><div class="sub">${v.hoje.atrasados} atrasada(s)</div></div>
    <div class="kpi ${v.hoje.aFechar ? 'atencao' : 'ok'}"><div class="l">A fechar</div><div class="v">${v.hoje.aFechar}</div><div class="sub">devolvidos sem cobrança</div></div>
    <div class="kpi ${v.reservas.taxaNoShow > 0.1 ? 'atencao' : ''}"><div class="l">Não comparecimento</div><div class="v">${pct(v.reservas.taxaNoShow)}</div><div class="sub">${v.reservas.noShow} de ${v.reservas.noShow + v.reservas.atendidas} reserva(s) vencida(s)</div></div>
  </div>
  <div class="var-grid">
    <div><h3>Equilíbrio entre lojas (próximos 3 dias)</h3><div class="tbl"><table><thead><tr><th>Loja</th><th class="num">No pátio</th><th class="num">Chegam</th><th class="num">Saem</th><th class="num">Saldo</th></tr></thead><tbody>
      ${v.equilibrio.map((e) => `<tr><td>${esc(e.nome)}${e.vemDeFora ? `<div class="sub">${e.vemDeFora} carro(s) de outras lojas a caminho</div>` : ''}</td><td class="num">${e.patio}</td><td class="num">${e.chegam}</td><td class="num">${e.saem}</td>
        <td class="num"><b style="color:${e.saldo < 0 ? 'var(--coral)' : 'inherit'}">${e.saldo}</b>${e.saldo < 0 ? ' <span class="badge p-URG">falta carro</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
      <p class="sub">Saldo negativo: reposicione carros de outra loja antes das retiradas.</p></div>
    <div><h3>Parados em preparação</h3><div class="tbl"><table><thead><tr><th>Carro</th><th>Loja</th><th class="num">Parado há</th></tr></thead><tbody>
      ${v.preparacao.map((p) => `<tr><td><b>${esc(p.U_Placa)}</b> <span class="sub">${esc(p.Name)}</span></td><td>${esc(p.U_Loja)}</td>
        <td class="num">${p.horas == null ? '—' : `${num(p.horas, 1)} h`}${p.alerta ? ' <span class="badge l-PEN">acima do limite</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Nenhum carro em preparação.</td></tr>'}</tbody></table></div></div>
    <div><h3>Receita extra na devolução</h3><div class="tbl"><table><tbody>${ext.map(([k, t]) => `<tr><td>${t}</td><td class="num">${brl(v.extras[k])}</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td class="num"><b>${brl(totExt)}</b></td></tr></tbody></table></div></div>
    <div><h3>Reservas por canal</h3>${totCanais ? `<div class="canais">${canais.map(([k, n]) => `<div class="canal"><span>${esc(CANAL[k] || k)}</span><div class="bar"><i style="width:${(n / totCanais * 100).toFixed(1)}%"></i></div><b>${n}</b></div>`).join('')}</div>`
      : '<p class="sub">Sem reservas no período.</p>'}</div>
  </div>`;
  box.onchange = (e) => {
    if (e.target.id === 'pvLoja') fVar.loja = e.target.value;
    if (e.target.id === 'pvDias') fVar.dias = Number(e.target.value);
    if (['pvLoja', 'pvDias'].includes(e.target.id)) blocoVarejo(box, go, can);
  };
}

export async function render(root, _p, { go, can, temMod }) {
  const d = await get('/dashboard');
  const soVarejo = d.segmento === 'VAR';
  const pv = can('chamados.ver') || can('os.ver') ? await get('/aftersales/dashboard').catch(() => null) : null;
  const al = await get('/alerts').catch(() => null);
  const a = d.ativos;
  const pend = al ? [
    temMod('LEI') && can('leituras.conferir') && al.leiturasPendentes ? { ir: 'leituras', t: `${al.leiturasPendentes} leitura(s) do campo a conferir`, s: 'Compare o número com a foto do mostrador.' } : null,
    temMod('MO') && can('mo.aprovar') && al.apontamentosPendentes ? { ir: 'apontamentos', t: `${al.apontamentosPendentes} apontamento(s) de horas a aprovar`, s: 'Travam o faturamento da mão de obra.' } : null,
    temMod('DOC') && can('veiculos.docs') && al.veiculosVencidos ? { ir: 'veiculos', t: `${al.veiculosVencidos} documento(s) de veículo vencido(s)`, s: 'Licenciamento/IPVA em atraso: risco de apreensão.' } : null,
    temMod('DOC') && can('veiculos.docs') && al.veiculosVencendo ? { ir: 'veiculos', t: `${al.veiculosVencendo} documento(s) de veículo vencendo`, s: 'Programe o pagamento.' } : null,
  ].filter(Boolean) : [];
  const fams = Object.entries(d.familias).sort();
  const b2b = soVarejo ? '' : `
  <div class="kpis">
    <div class="kpi"><div class="l">Ativos em operação</div><div class="v">${a.total}</div><div class="sub">${a.DIS} disponíveis · ${a.RES} reservados</div></div>
    <div class="kpi"><div class="l">Taxa de ocupação</div><div class="v">${num(a.ocupacao * 100, 0)}%</div><div class="bar"><i style="width:${(a.ocupacao * 100).toFixed(1)}%"></i></div><div class="sub">${a.LOC} locados</div></div>
    <div class="kpi"><div class="l">Em manutenção</div><div class="v">${a.MAN}</div></div>
    <div class="kpi"><div class="l">Contratos ativos</div><div class="v">${d.contratosAtivos}</div></div>
    ${d.faturamento ? `<div class="kpi"><div class="l">A faturar em ${compFmt(d.comp)}</div><div class="v" style="font-size:19px">${brl(d.faturamento.previsto)}</div>
      <div class="sub">gerado: ${brl(d.faturamento.gerado)}${d.faturamento.atrasadas ? ` · <b style="color:#C25113">${d.faturamento.atrasadas} atrasada(s)</b>` : ''}${d.faturamento.vencendo ? ` · ${d.faturamento.vencendo} vencendo` : ''}</div></div>` : ''}
    <div class="kpi"><div class="l">Multas em aberto</div><div class="v">${d.multas.quantidade}</div><div class="sub">${brl(d.multas.valor)}</div></div>
  </div>
  <div class="card"><h2>Disponibilidade por família</h2><div class="tbl"><table><thead><tr><th>Família</th><th class="num">Disponível</th><th class="num">Reservado</th>
    <th class="num">Locado</th><th class="num">Manutenção</th><th class="num">Total</th></tr></thead><tbody>
    ${fams.map(([k, v]) => `<tr class="click" data-fam="${esc(k)}"><td>${SETA}${esc(k)}</td><td class="num">${v.DIS}</td><td class="num">${v.RES}</td><td class="num">${v.LOC}</td>
      <td class="num">${v.MAN}</td><td class="num"><b>${v.total}</b></td></tr>`).join('') || '<tr><td colspan="6" class="empty">Nenhum ativo.</td></tr>'}
  </tbody></table></div></div>
  <div class="card"><h2>Contratos vencendo em até 30 dias</h2><div class="tbl"><table><thead><tr><th>Contrato</th><th>Cliente</th><th>Fim da vigência</th></tr></thead><tbody>
    ${d.vencendo.map((c) => `<tr class="click" data-ctr="${c.DocEntry}"><td>${SETA}${c.DocNum}</td><td>${esc(c.U_CardName)}</td><td>${fmtD(c.U_DtFim)}</td></tr>`).join('')
      || '<tr><td colspan="3" class="empty">Nenhum contrato vencendo.</td></tr>'}
  </tbody></table></div></div>`;
  const varejo = temMod('VAR') && (can('var.balcao') || can('painel.ver'));
  const comum = `
  ${pend.length ? `<div class="card"><h2>Pendências</h2><div class="alertas">${pend.map((x) => `<div class="al" data-ir="${x.ir}"><b>${esc(x.t)}</b><div class="sub">${esc(x.s)}</div></div>`).join('')}</div></div>` : ''}
  ${pv ? `<div class="card"><div class="row"><h2 style="margin:0">Pós-venda</h2><span class="spacer"></span>${can('chamados.ver') ? '<button type="button" class="mini" data-ir="chamados">Chamados</button>' : ''}
    ${can('os.ver') ? '<button type="button" class="mini" data-ir="agenda">Agenda</button><button type="button" class="mini" data-ir="preventivas">Preventivas</button>' : ''}</div>
    <div class="kpis" style="margin:10px 0">
      <div class="kpi ${pv.slaViolado ? 'alerta' : 'ok'}"><div class="l">Chamados em aberto</div><div class="v">${pv.chamadosAbertos}</div><div class="sub">${pv.slaViolado} com SLA estourado · ${pv.parados} equipamento(s) parado(s)</div></div>
      <div class="kpi"><div class="l">OS agendadas hoje</div><div class="v">${pv.osHoje}</div><div class="sub">${pv.osSemAgenda} sem agenda · ${pv.osAguardandoAprovacao} aguardando aprovação</div></div>
      <div class="kpi ${pv.preventivasVencidas ? 'atencao' : 'ok'}"><div class="l">Preventivas vencidas</div><div class="v">${pv.preventivasVencidas}</div><div class="sub">${pv.preventivasProximas} próximas</div></div>
      <div class="kpi"><div class="l">NPS (90 dias)</div><div class="v">${pv.nps ?? '—'}</div><div class="sub">${pv.respostas} resposta(s)</div></div></div>
    ${pv.urgentes.length ? `<div class="tbl"><table><thead><tr><th>Chamado</th><th>Cliente</th><th>Assunto</th><th>Prioridade</th><th>Solução até</th><th>SLA</th></tr></thead><tbody>
      ${pv.urgentes.map((t) => `<tr class="click" data-cha="${t.DocEntry}"><td>${SETA}${t.DocNum}</td><td>${esc(t.U_CardName)}</td><td>${t.U_Parado === 'S' ? '<span class="badge p-URG">PARADO</span> ' : ''}${esc(t.U_Assunto)}</td>
        <td>${badge(t.U_Prior, DOM.prioridade, 'p-')}</td><td>${fmtDT(t.U_PrazoSol)}</td><td>${badge(t.sla, DOM.sla, 's-')}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>` : ''}
`;
  root.innerHTML = `${soVarejo ? '' : b2b.split('<div class="card"><h2>Disponibilidade')[0]}${comum}${varejo ? '<div class="card" id="pVarejo"><div class="empty">Carregando o varejo…</div></div>' : ''}${soVarejo ? '' : `<div class="card"><h2>Disponibilidade${b2b.split('<div class="card"><h2>Disponibilidade')[1]}`}`;
  if (varejo) await blocoVarejo($('#pVarejo', root), go, can).catch((e) => ($('#pVarejo', root).innerHTML = `<div class="msg err">${esc(e.message)}</div>`));
  root.onclick = (ev) => {
    const ir = ev.target.closest('[data-ir]');
    if (ir) return go(ir.dataset.ir);
    const ch = ev.target.closest('[data-cha]');
    if (ch) return go('chamados', { id: ch.dataset.cha });
    const c = ev.target.closest('[data-ctr]');
    if (c && can('contratos.ver')) return go('contratos', { id: c.dataset.ctr });
    const f = ev.target.closest('[data-fam]');
    if (f && can('ativos.ver')) return go('disponibilidade', { familia: f.dataset.fam === '(sem família)' ? '' : f.dataset.fam });
  };
}
