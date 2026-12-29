// Varejo — reservas: cotação com disponibilidade por categoria, reserva, cancelamento e não comparecimento.
import { $, esc, brl, fmtDT, agoraLocal, toast, acao, modal, closeModal, msg, debounce } from '../util.js';
import { get, post, qs } from '../api.js';
import { filtro } from '../state.js';
import { lojaAtual, lojaSelect, tabelaCobrancas, STATUS_RES, PLANOS } from '../varejo-comum.js';

export async function render(root, params, c) {
  const cad = await get('/var/cadastros');
  const f = filtro('reservas', { status: 'CNF', loja: lojaAtual(cad.lojas) });
  const lista = await get(`/var/reservas${qs({ loja: f.loja, status: f.status })}`);
  const nomeCat = Object.fromEntries(cad.categorias.map((x) => [x.Code, x.Name]));
  root.innerHTML = `<div class="card"><div class="toolbar"><div><label>Loja de retirada</label>${lojaSelect(cad.lojas, f.loja, 'fLoja')}</div>
    <div><label>Situação</label><select id="fSt"><option value="">Todas</option>${Object.entries(STATUS_RES).map(([k, t]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <span class="spacer"></span>${c.can('var.reservar') ? '<button type="button" class="primary" data-a="nova">+ Nova reserva</button>' : ''}</div>
  <div class="tbl"><table><thead><tr><th>Nº</th><th>Retirada</th><th>Devolução</th><th>Cliente</th><th>Categoria</th><th>Canal</th><th class="num">Previsto</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.map((r) => `<tr><td>${r.DocNum}</td><td>${fmtDT(r.U_DtRet)}</td><td>${fmtDT(r.U_DtDev)}${r.U_LojaDev !== r.U_LojaRet ? ` · ${esc(r.U_LojaDev)}` : ''}</td>
    <td>${esc(r.U_Nome)} <span class="sub">${esc(r.U_Fone || r.U_Email)}</span></td><td>${esc(nomeCat[r.U_Categoria] || r.U_Categoria)} <span class="sub">${PLANOS[r.U_Plano]}</span></td>
    <td>${esc(cad.canais[r.U_Canal] || r.U_Canal)}</td><td class="num">${brl(r.U_ValorPrev)}</td><td><span class="badge ${r.U_Status === 'CNF' ? 'b-AGE' : r.U_Status === 'ATD' ? 'b-CON' : 'b-BAI'}">${STATUS_RES[r.U_Status]}</span></td>
    <td class="right">${r.U_Status === 'CNF' ? `<button type="button" class="mini" data-cancelar="${r.DocEntry}">Cancelar</button>${r.U_DtRet < agoraLocal() ? ` <button type="button" class="mini danger" data-nshow="${r.DocEntry}">Não compareceu</button>` : ''}` : ''}</td></tr>`).join('')
    || '<tr><td colspan="9" class="empty">Nenhuma reserva.</td></tr>'}</tbody></table></div></div>`;
  const reload = () => render(root, {}, c);
  root.onchange = (e) => {
    if (e.target.id === 'fLoja') f.loja = e.target.value;
    if (e.target.id === 'fSt') f.status = e.target.value;
    if (['fLoja', 'fSt'].includes(e.target.id)) reload();
  };
  root.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'nova') return nova(cad, f.loja, reload);
    if (b.dataset.cancelar || b.dataset.nshow) {
      const id = b.dataset.cancelar || b.dataset.nshow;
      const m = modal(`<h2>${b.dataset.nshow ? 'Não compareceu' : 'Cancelar reserva'}</h2><label>Motivo</label><input id="cMot" maxlength="200">
        <div id="cMsg"></div><div class="dlg-actions"><button type="button" data-x="0">Voltar</button><button type="button" class="danger" data-x="1">Confirmar</button></div>`);
      m.onclick = async (ev) => {
        const x = ev.target.closest('[data-x]');
        if (!x) return;
        if (x.dataset.x === '0') return closeModal();
        try {
          await post(`/var/reservas/${id}/cancelar`, { motivo: $('#cMot').value, noShow: Boolean(b.dataset.nshow) });
          closeModal();
          reload();
        } catch (err) {
          msg('#cMsg', 'err', err.message);
        }
      };
    }
  };
  if (params.nova && c.can('var.reservar')) nova(cad, f.loja, reload);
}

function nova(cad, loja, reload) {
  const ini = agoraLocal().slice(0, 11) + '10:00';
  const amanha = new Date(`${ini}:00`);
  amanha.setDate(amanha.getDate() + 1);
  const p = (n) => String(n).padStart(2, '0');
  const dtR = `${amanha.getFullYear()}-${p(amanha.getMonth() + 1)}-${p(amanha.getDate())}T10:00`;
  const devD = new Date(amanha);
  devD.setDate(devD.getDate() + 3);
  const dtD = `${devD.getFullYear()}-${p(devD.getMonth() + 1)}-${p(devD.getDate())}T10:00`;
  const m = modal(`<h2>Nova reserva</h2><div class="ret-grid"><div><div class="grid">
    <div><label>Loja de retirada</label>${lojaSelect(cad.lojas, loja, 'nLoja')}</div><div><label>Loja de devolução</label>${lojaSelect(cad.lojas, loja, 'nLojaDev')}</div>
    <div><label>Retirada</label><input type="datetime-local" id="nRet" value="${dtR}"></div><div><label>Devolução</label><input type="datetime-local" id="nDev" value="${dtD}"></div>
    <div><label>Plano de km</label><select id="nPlano">${Object.entries(PLANOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
    <div><label>Canal</label><select id="nCanal">${Object.entries(cad.canais).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select></div>
    ${(cad.acordos || []).some((a) => a.U_Ativo !== 'N') ? `<div class="span2"><label>Acordo corporativo</label><select id="nAcordo"><option value="">Nenhum</option>${cad.acordos.filter((a) => a.U_Ativo !== 'N').map((a) => `<option value="${esc(a.Code)}">${esc(a.Name)}</option>`).join('')}</select></div>` : ''}</div>
    <h3>Categoria</h3><div id="nCats" class="cat-grid"></div>
    <h3>Adicionais</h3><div class="ad-grid">${cad.adicionais.filter((a) => a.U_Ativo !== 'N' && a.U_Tipo !== 'COND').map((a) => `<label class="ad"><input type="checkbox" data-ad="${esc(a.Code)}">
      <span><b>${esc(a.Name)}</b><span class="sub">${brl(a.U_Valor)} ${a.U_Cobranca === 'DIA' ? 'por diária' : 'por locação'}${a.U_Obrig === 'S' ? ' · padrão' : ''}</span></span></label>`).join('')}</div>
    <h3>Cliente</h3><div class="grid"><div class="span2"><label>Nome</label><input id="nNome"></div><div><label>CPF ou CNPJ</label><input id="nDoc"></div>
      <div><label>Telefone</label><input id="nFone"></div><div><label>E-mail</label><input id="nMail" type="email"></div></div></div>
    <aside class="ret-resumo"><h3>Cotação</h3><div id="nCot" class="sub">Escolha a categoria.</div></aside></div>
    <div id="nMsg"></div><div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Reservar</button></div>`, { largo: true });
  let cat = '';
  const v = (id) => $(`#${id}`, m).value;
  const adicionais = () => [...m.querySelectorAll('[data-ad]')].filter((e) => e.checked).map((e) => `${e.dataset.ad}:1`).join(';');
  const atualizar = debounce(async () => {
    if (!$('#nCats', m)) return; // janela já fechada
    const disp = await get(`/var/disponibilidade${qs({ loja: v('nLoja'), ret: v('nRet'), dev: v('nDev') })}`).catch(() => []);
    if (!$('#nCats', m)) return;
    $('#nCats', m).innerHTML = cad.categorias.filter((x) => x.U_Ativa !== 'N').map((x) => {
      const d = disp.find((y) => y.categoria === x.Code);
      return `<label class="cat ${cat === x.Code ? 'on' : ''} ${d && d.livres < 1 ? 'off' : ''}"><input type="radio" name="nCat" value="${esc(x.Code)}" ${cat === x.Code ? 'checked' : ''} ${d && d.livres < 1 ? 'disabled' : ''}>
        <b>${esc(x.Name)}</b><span class="sub">${esc(x.U_Exemplo)} · ${x.U_Passag} lugares · ${x.U_Malas} malas · ${x.U_Cambio === 'A' ? 'automático' : 'manual'}</span>
        <span class="sub">${d ? (d.livres > 0 ? `${d.livres} disponível(is)` : 'esgotado') : ''}</span></label>`;
    }).join('');
    if (!cat || !$('#nCot', m)) return;
    try {
      const q = await post('/var/cotacao', { categoria: cat, lojaRet: v('nLoja'), lojaDev: v('nLojaDev'), dtRet: v('nRet'), dtDev: v('nDev'), plano: v('nPlano'), canal: v('nCanal'), acordo: $('#nAcordo', m)?.value || '', adicionais: adicionais() });
      $('#nCot', m).innerHTML = `<p class="sub">${esc(q.tabela.Name)} · ${q.dias} diária(s)</p>${tabelaCobrancas(q.linhas, q.total, { compacta: true })}<p>Garantia na retirada: <b>${brl(q.garantia)}</b></p>`;
    } catch (e) {
      if ($('#nCot', m)) $('#nCot', m).innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }, 250);
  atualizar();
  m.onchange = (e) => {
    if (e.target.name === 'nCat') cat = e.target.value;
    atualizar();
  };
  m.onclick = async (e) => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === '0') return closeModal();
    if (!cat) return msg('#nMsg', 'err', 'Escolha a categoria.');
    await acao(async () => {
      try {
        const r = await post('/var/reservas', { categoria: cat, lojaRet: v('nLoja'), lojaDev: v('nLojaDev'), dtRet: v('nRet'), dtDev: v('nDev'), plano: v('nPlano'), canal: v('nCanal'), acordo: $('#nAcordo', m)?.value || '',
          adicionais: adicionais(), nome: v('nNome'), doc: v('nDoc'), fone: v('nFone'), email: v('nMail') });
        closeModal();
        toast(`Reserva ${r.DocNum} confirmada: ${brl(r.U_ValorPrev)}.`);
        reload();
      } catch (err) {
        msg('#nMsg', 'err', err.message);
      }
    });
  };
}
