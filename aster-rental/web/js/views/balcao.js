// Varejo — balcão da loja: retiradas e devoluções do dia, contratos a fechar e a frota do pátio.
import { esc, brl, num, fmtDT, hoje, toast, acao } from '../util.js';
import { get, post, qs } from '../api.js';
import { lojaAtual, guardarLoja, lojaSelect, abrirRetirada, abrirDevolucao, abrirFechamento, verContrato, STATUS_CARRO } from '../varejo-comum.js';

export async function render(root, _p, c) {
  const cad = await get('/var/cadastros');
  if (!cad.lojas.length) {
    root.innerHTML = '<div class="card empty">Cadastre as lojas em Varejo › Lojas e tarifas.</div>';
    return;
  }
  const loja = lojaAtual(cad.lojas);
  const q = await get(`/var/quadro${qs({ loja, data: hoje() })}`);
  const conta = (s) => q.frota.filter((a) => a.U_Status === s).length;
  const atrasados = q.devolucoes.filter((d) => d.atrasado).length;
  root.innerHTML = `<div class="card"><div class="toolbar"><div><label>Loja</label>${lojaSelect(cad.lojas, loja)}</div>
    <div class="sub" style="flex:1">${esc(cad.lojas.find((l) => l.Code === loja)?.U_Horario || '')}</div>
    <button type="button" data-a="walkin">Retirada sem reserva</button><button type="button" class="primary" data-a="reserva">+ Nova reserva</button></div>
  <div class="kpis" style="margin:12px 0 0">
    <div class="kpi"><div class="l">Retiradas para hoje</div><div class="v">${q.retiradas.length}</div><div class="sub">${q.retiradas.filter((r) => r.atrasada).length} com horário passado</div></div>
    <div class="kpi ${atrasados ? 'alerta' : ''}"><div class="l">Devoluções previstas</div><div class="v">${q.devolucoes.length}</div><div class="sub">${atrasados} atrasada(s)</div></div>
    <div class="kpi ${q.aFechar.length ? 'atencao' : ''}"><div class="l">A fechar</div><div class="v">${q.aFechar.length}</div><div class="sub">devolvidos sem cobrança</div></div>
    <div class="kpi"><div class="l">Pátio</div><div class="v">${conta('DIS')}</div><div class="sub">${conta('PRE')} em preparação · ${conta('LOC')} alugado(s)</div></div></div></div>

  <div class="card"><h2>Retiradas</h2><div class="tbl"><table><thead><tr><th>Horário</th><th>Reserva</th><th>Cliente</th><th>Categoria</th><th>Devolução</th><th class="num">Previsto</th><th></th></tr></thead><tbody>
  ${q.retiradas.map((r) => `<tr><td>${fmtDT(r.U_DtRet)}${r.atrasada ? ' <span class="badge l-PEN">aguardando</span>' : ''}</td><td>${r.DocNum} <span class="sub">${esc(cad.canais[r.U_Canal] || r.U_Canal)}</span></td>
    <td>${esc(r.U_Nome)} <span class="sub">${esc(r.U_Fone)}</span></td><td>${esc(r.categoriaNome)}</td><td>${fmtDT(r.U_DtDev)} · ${esc(r.U_LojaDev)}</td><td class="num">${brl(r.U_ValorPrev)}</td>
    <td class="right"><button type="button" class="mini primary" data-retirar="${r.DocEntry}">Retirar</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhuma retirada pendente.</td></tr>'}</tbody></table></div></div>

  <div class="card"><h2>Devoluções e contratos a fechar</h2><div class="tbl"><table><thead><tr><th>Previsto</th><th>Contrato</th><th>Cliente</th><th>Carro</th><th>Retirada</th><th></th></tr></thead><tbody>
  ${[...q.aFechar.map((r) => ({ ...r, fechar: true })), ...q.devolucoes].map((r) => `<tr class="click" data-ver="${r.DocEntry}"><td>${r.fechar ? '<span class="badge b-MAN">devolvido</span>' : fmtDT(r.U_DtDevPrev)}${r.atrasado ? ' <span class="badge p-URG">atrasado</span>' : ''}</td>
    <td>${r.DocNum}</td><td>${esc(r.U_CardName)}</td><td><b>${esc(r.U_Placa)}</b></td><td>${fmtDT(r.U_DtRet)} · ${esc(r.U_LojaRet)}</td>
    <td class="right">${r.fechar ? `<button type="button" class="mini primary" data-fechar="${r.DocEntry}">Fechar</button>` : `<button type="button" class="mini primary" data-devolver="${r.DocEntry}">Devolver</button>`}</td></tr>`).join('')
    || '<tr><td colspan="6" class="empty">Nenhuma devolução prevista.</td></tr>'}</tbody></table></div></div>

  <div class="card"><h2>Frota da loja</h2><div class="tbl"><table><thead><tr><th>Placa</th><th>Carro</th><th>Categoria</th><th class="num">Km</th><th>Situação</th><th></th></tr></thead><tbody>
  ${q.frota.sort((a, b) => (a.U_Status + a.U_CatVar < b.U_Status + b.U_CatVar ? -1 : 1)).map((a) => `<tr><td><b>${esc(a.U_Placa)}</b></td><td>${esc(a.Name)}</td><td>${esc(a.categoriaNome)}</td>
    <td class="num">${num(a.U_Medidor, 0)}</td><td><span class="badge b-${esc(a.U_Status)}">${esc(STATUS_CARRO[a.U_Status] || a.U_Status)}</span>${a.U_Status === 'LOC' && a.U_Loja !== loja ? ' <span class="sub">volta em outra loja</span>' : ''}</td>
    <td class="right">${a.U_Status === 'PRE' ? `<button type="button" class="mini" data-liberar="${esc(a.Code)}">Liberar (limpo e abastecido)</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Sem carros nesta loja.</td></tr>'}</tbody></table></div></div>`;

  const reload = () => render(root, {}, c);
  root.onchange = (e) => {
    if (e.target.id === 'vLoja') {
      guardarLoja(e.target.value);
      reload();
    }
  };
  root.onclick = async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.a === 'reserva') return c.go('reservas', { nova: 1 });
    if (b?.dataset.a === 'walkin') return abrirRetirada({ cad, loja, onDone: reload });
    if (b?.dataset.retirar) {
      const res = q.retiradas.find((r) => r.DocEntry === Number(b.dataset.retirar));
      return abrirRetirada({ cad, loja, reserva: res, onDone: reload });
    }
    if (b?.dataset.devolver) return abrirDevolucao({ cad, id: Number(b.dataset.devolver), loja, onDone: reload });
    if (b?.dataset.fechar) return abrirFechamento({ id: Number(b.dataset.fechar), onDone: reload });
    if (b?.dataset.liberar) {
      return acao(async () => {
        await post(`/var/carros/${encodeURIComponent(b.dataset.liberar)}/liberar`);
        toast('Carro liberado para locação.');
        reload();
      });
    }
    const tr = e.target.closest('tr[data-ver]');
    if (tr && !b) verContrato({ id: Number(tr.dataset.ver) });
  };
}
