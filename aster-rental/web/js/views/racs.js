// Varejo — contratos de varejo: em uso, devolvidos a fechar e fechados, com o detalhe completo.
import { esc, brl, fmtDT, toast, modal, closeModal, msg, compAtual, compFmt } from '../util.js';
import { get, post, qs } from '../api.js';
import { filtro } from '../state.js';
import { lojaSelect, abrirDevolucao, abrirFechamento, verContrato, STATUS_RAC, COR_RAC } from '../varejo-comum.js';

export async function render(root, _p, c) {
  const cad = await get('/var/cadastros');
  const f = filtro('racs', { status: 'ABE', loja: '' });
  const lista = await get(`/var/contratos${qs({ status: f.status, loja: f.loja })}`);
  root.innerHTML = `<div class="card"><div class="toolbar">
    <div><label>Situação</label><select id="fSt"><option value="">Todas</option>${Object.entries(STATUS_RAC).map(([k, t]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Loja</label><select id="fLoja"><option value="">Todas</option>${lojaSelect(cad.lojas, f.loja).replace(/^<select[^>]*>|<\/select>$/g, '')}</select></div>
    ${c.can('faturamento.gerar') || c.can('var.tarifario') ? '<button type="button" data-a="fatura">Fatura mensal dos acordos</button>' : ''}
    <div class="sub" style="flex:1">${lista.length} contrato(s)${f.status === 'ABE' ? ` · ${lista.filter((r) => r.atrasado).length} atrasado(s)` : ''}</div></div>
  <div class="tbl"><table><thead><tr><th>Nº</th><th>Cliente</th><th>Carro</th><th>Retirada</th><th>Devolução</th><th class="num">Total</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.map((r) => `<tr class="click" data-ver="${r.DocEntry}"><td>${r.DocNum}</td><td>${esc(r.U_CardName)}</td><td><b>${esc(r.U_Placa)}</b></td>
    <td>${fmtDT(r.U_DtRet)} · ${esc(r.U_LojaRet)}</td><td>${r.U_DtDev ? `${fmtDT(r.U_DtDev)} · ${esc(r.U_LojaDev)}` : `<span class="sub">prevista</span> ${fmtDT(r.U_DtDevPrev)} · ${esc(r.U_LojaDevPrev)}`}</td>
    <td class="num">${r.U_Status === 'ABE' ? '—' : brl(r.U_Total)}</td><td><span class="badge ${COR_RAC[r.U_Status]}">${STATUS_RAC[r.U_Status]}</span>${r.atrasado ? ' <span class="badge p-URG">atrasado</span>' : ''}
      ${r.U_DocNumB1 ? ` <span class="sub">nota ${r.U_DocNumB1}</span>` : ''}</td>
    <td class="right">${r.U_Status === 'ABE' && c.can('var.balcao') ? `<button type="button" class="mini" data-devolver="${r.DocEntry}">Devolver</button>` : ''}
      ${r.U_Status === 'DEV' && c.can('var.balcao') ? `<button type="button" class="mini primary" data-fechar="${r.DocEntry}">Fechar</button>` : ''}</td></tr>`).join('')
    || '<tr><td colspan="8" class="empty">Nenhum contrato.</td></tr>'}</tbody></table></div></div>`;
  const reload = () => render(root, {}, c);
  root.onchange = (e) => {
    if (e.target.id === 'fSt') f.status = e.target.value;
    if (e.target.id === 'fLoja') f.loja = e.target.value;
    reload();
  };
  root.onclick = (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.a === 'fatura') return faturaMensal(c, reload);
    if (b?.dataset.devolver) return abrirDevolucao({ cad, id: Number(b.dataset.devolver), onDone: reload });
    if (b?.dataset.fechar) return abrirFechamento({ id: Number(b.dataset.fechar), onDone: reload });
    const tr = e.target.closest('tr[data-ver]');
    if (tr && !b) verContrato({ id: Number(tr.dataset.ver) });
  };
}

/** Fatura mensal dos acordos corporativos: prévia por empresa e emissão das notas no SAP B1. */
async function faturaMensal(c, reload) {
  let comp = compAtual();
  const m = modal('<div class="empty">Carregando…</div>', { largo: true });
  const desenhar = async () => {
    const p = await get(`/var/acordos/fatura${qs({ comp })}`);
    m.innerHTML = `<h2>Fatura mensal dos acordos corporativos</h2>
      <div class="toolbar"><div><label>Competência</label><input type="month" id="faComp" value="${comp.slice(0, 4)}-${comp.slice(4)}"></div>
        <div class="sub" style="flex:1">Contratos fechados até ${p.ate.split('-').reverse().join('/')} que ainda não foram faturados. Uma nota por empresa.</div></div>
      ${p.acordos.map((a) => `<h3>${esc(a.nome)} <span class="sub">${esc(a.CardName)} (${esc(a.CardCode)})</span></h3>
        <div class="tbl"><table><thead><tr><th>Contrato</th><th>Placa</th><th>Condutor</th><th>Retirada</th><th>Devolução</th><th class="num">Total</th></tr></thead><tbody>
        ${a.contratos.map((r) => `<tr><td>${r.DocNum}</td><td>${esc(r.U_Placa)}</td><td>${esc(r.condutor)}</td><td>${fmtDT(r.U_DtRet)}</td><td>${fmtDT(r.U_DtDev)}</td><td class="num">${brl(r.U_Total)}</td></tr>`).join('')}
        <tr><td colspan="5" class="right"><b>Total da nota</b></td><td class="num"><b>${brl(a.total)}</b></td></tr></tbody></table></div>`).join('')
        || `<p class="empty">Nada a faturar em ${compFmt(comp)}.</p>`}
      <div id="faMsg"></div><div class="dlg-actions"><button type="button" data-x="0">Fechar</button>
      ${p.acordos.length && c.can('faturamento.gerar') ? `<button type="button" class="primary" data-x="1">Emitir ${p.acordos.length} nota(s) no SAP B1</button>` : ''}</div>`;
  };
  await desenhar();
  m.onchange = (e) => {
    if (e.target.id === 'faComp' && e.target.value) {
      comp = e.target.value.replace('-', '');
      desenhar();
    }
  };
  m.onclick = async (e) => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === '0') return closeModal();
    try {
      const r = await post('/var/acordos/fatura', { comp });
      closeModal();
      toast(`Nota(s) emitida(s): ${r.acordos.map((a) => `${a.nome} nº ${a.nota}`).join(', ')}.`);
      reload();
    } catch (err) {
      msg('#faMsg', 'err', err.message);
    }
  };
}
