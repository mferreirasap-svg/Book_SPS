// Varejo — pedágios: importa o extrato da tag, mostra para onde foi cada passagem e repassa as de contratos já fechados.
import { esc, brl, fmtDT, toast, modal, closeModal, msg } from '../util.js';
import { get, post, qs } from '../api.js';
import { filtro } from '../state.js';

const ST = { PEN: 'A repassar', COB: 'No contrato', FAT: 'Faturado', EMP: 'Custo da empresa' };
const COR = { PEN: 'p-ALT', COB: 'b-LOC', FAT: 'b-CON', EMP: 'b-BAI' };

export async function render(root, _p, c) {
  const f = filtro('pedagios', { status: '' });
  const lista = await get(`/var/pedagios${qs({ status: f.status })}`);
  const pend = lista.filter((p) => p.U_Status === 'PEN' && p.rac?.U_Status === 'FEC');
  const porRac = [...new Map(pend.map((p) => [p.rac.DocEntry, p.rac])).values()];
  const tot = (st) => lista.filter((p) => p.U_Status === st).reduce((s, p) => s + Number(p.U_Valor), 0);
  root.innerHTML = `<div class="kpis">
    ${['PEN', 'COB', 'FAT', 'EMP'].map((k) => `<div class="kpi"><div class="l">${ST[k]}</div><div class="v" style="font-size:19px">${brl(tot(k))}</div><div class="sub">${lista.filter((p) => p.U_Status === k).length} passagem(ns)</div></div>`).join('')}</div>
  <div class="card"><div class="toolbar">
    <div><label>Situação</label><select id="fSt"><option value="">Todas</option>${Object.entries(ST).map(([k, t]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${c.can('multas.editar') || c.can('var.balcao') ? '<button type="button" class="primary" data-a="importar">Importar extrato da tag</button>' : ''}
    <div class="sub" style="flex:1">A passagem acha a locação pela placa e pelo horário. Carro em uso: entra na devolução. Devolvido: entra no contrato.
      Fechado: repasse em nota própria. Sem locação: custo da empresa.</div></div>
  ${porRac.length ? `<div class="msg warn">${porRac.length} contrato(s) já fechado(s) com passagens a repassar:
    ${porRac.map((r) => `<button type="button" class="mini" data-rep="${r.DocEntry}">Repassar — contrato ${r.DocNum} · ${esc(r.U_CardName)}</button>`).join(' ')}</div>` : ''}
  <div class="tbl"><table><thead><tr><th>Passagem</th><th>Placa</th><th>Praça</th><th class="num">Valor</th><th>Locação</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.map((p) => `<tr><td>${fmtDT(p.U_DtHora)}</td><td><b>${esc(p.U_Placa)}</b></td><td>${esc(p.U_Praca)}</td><td class="num">${brl(p.U_Valor)}</td>
    <td>${p.rac ? `${p.rac.DocNum} · ${esc(p.rac.U_CardName)}${p.rac.U_Acordo ? ' <span class="chip">acordo</span>' : ''}` : '<span class="sub">nenhuma no horário</span>'}</td>
    <td><span class="badge ${COR[p.U_Status]}">${ST[p.U_Status]}</span>${p.U_DocB1 ? ` <span class="sub">nota ${p.U_DocB1}</span>` : ''}</td>
    <td class="right">${p.U_Status === 'PEN' && c.can('multas.editar') ? `<button type="button" class="mini" data-emp="${esc(p.Code)}">Assumir custo</button>` : ''}</td></tr>`).join('')
    || '<tr><td colspan="7" class="empty">Nenhuma passagem importada.</td></tr>'}</tbody></table></div></div>`;
  const reload = () => render(root, {}, c);
  root.onchange = (e) => {
    if (e.target.id === 'fSt') { f.status = e.target.value; reload(); }
  };
  root.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    try {
      if (b.dataset.a === 'importar') return importar(reload);
      if (b.dataset.rep) {
        const r = await post('/var/pedagios/repassar', { rac: Number(b.dataset.rep) });
        toast(r.noContrato ? 'Passagens incluídas no contrato (entram na fatura do acordo).' : `Nota nº ${r.nota} emitida no SAP B1: ${r.passagens} passagem(ns), ${brl(r.total)}.`);
      }
      if (b.dataset.emp) {
        await post(`/var/pedagios/${encodeURIComponent(b.dataset.emp)}/assumir`, {});
        toast('Passagem lançada como custo da empresa.');
      }
      reload();
    } catch (err) {
      toast(err.message, 'err');
    }
  };
}

function importar(reload) {
  const m = modal(`<h2>Importar extrato da tag</h2>
    <p class="sub">Cole o extrato da operadora (ou escolha o arquivo CSV). Uma passagem por linha: <b>placa; data e hora; praça; valor</b>. Passagens repetidas são ignoradas.</p>
    <input type="file" id="pArq" accept=".csv,.txt,text/csv,text/plain">
    <textarea id="pTxt" rows="10" placeholder="RVF6G78;28/12/2026 14:32;Praça Betim BR-381;12,40"></textarea>
    <div id="pMsg"></div><div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Importar</button></div>`, { largo: true });
  m.onchange = async (e) => {
    if (e.target.id === 'pArq' && e.target.files[0]) m.querySelector('#pTxt').value = await e.target.files[0].text();
  };
  m.onclick = async (e) => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === '0') return closeModal();
    try {
      const r = await post('/var/pedagios/importar', { texto: m.querySelector('#pTxt').value });
      closeModal();
      toast(`${r.importadas} passagem(ns) importada(s): ${r.porSituacao.COB} no contrato, ${r.porSituacao.PEN} a repassar, ${r.porSituacao.EMP} custo da empresa`
        + `${r.repetidas ? ` · ${r.repetidas} repetida(s)` : ''}${r.erros.length ? ` · ${r.erros.length} linha(s) com erro (${r.erros[0]})` : ''}${r.semCarro.length ? ` · placa fora da frota: ${r.semCarro.join(', ')}` : ''}.`);
      reload();
    } catch (err) {
      msg('#pMsg', 'err', err.message);
    }
  };
}
