// Varejo — contratos de varejo: em uso, devolvidos a fechar e fechados, com o detalhe completo.
import { esc, brl, fmtDT } from '../util.js';
import { get, qs } from '../api.js';
import { filtro } from '../state.js';
import { lojaSelect, abrirDevolucao, abrirFechamento, verContrato, STATUS_RAC, COR_RAC } from '../varejo-comum.js';

export async function render(root, _p, c) {
  const cad = await get('/var/cadastros');
  const f = filtro('racs', { status: 'ABE', loja: '' });
  const lista = await get(`/var/contratos${qs({ status: f.status, loja: f.loja })}`);
  root.innerHTML = `<div class="card"><div class="toolbar">
    <div><label>Situação</label><select id="fSt"><option value="">Todas</option>${Object.entries(STATUS_RAC).map(([k, t]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Loja</label><select id="fLoja"><option value="">Todas</option>${lojaSelect(cad.lojas, f.loja).replace(/^<select[^>]*>|<\/select>$/g, '')}</select></div>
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
    if (b?.dataset.devolver) return abrirDevolucao({ cad, id: Number(b.dataset.devolver), onDone: reload });
    if (b?.dataset.fechar) return abrirFechamento({ id: Number(b.dataset.fechar), onDone: reload });
    const tr = e.target.closest('tr[data-ver]');
    if (tr && !b) verContrato({ id: Number(tr.dataset.ver) });
  };
}
