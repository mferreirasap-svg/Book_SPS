// Configuração — avisos enviados por e-mail e WhatsApp (módulo COM). Provedor simulado: registra sem enviar.
import { esc, fmtDT, toast, modal, closeModal, msg } from '../util.js';
import { get, post, qs } from '../api.js';
import { filtro } from '../state.js';

const EV = { PESQUISA: 'Pesquisa de satisfação', FATURA: 'Fatura emitida', CHAMADO: 'Chamado aberto', RESERVA: 'Reserva confirmada', RECIBO: 'Recibo da locação', TESTE: 'Teste de envio' };
const CANAL = { EMA: 'E-mail', WPP: 'WhatsApp' };
const ST = { SIM: ['Simulado', 'b-LOC'], ENV: ['Enviado', 'b-CON'], ERR: ['Com erro', 'p-URG'] };

export async function render(root, _p, c) {
  const f = filtro('mensagens', { evento: '', canal: '', status: '' });
  const lista = await get(`/messages${qs(f)}`);
  const sel = (id, mapa, v, todos) => `<select id="${id}"><option value="">${todos}</option>${Object.entries(mapa).map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${Array.isArray(t) ? t[0] : t}</option>`).join('')}</select>`;
  root.innerHTML = `<div class="card"><div class="toolbar">
    <div><label>Evento</label>${sel('mEv', EV, f.evento, 'Todos')}</div><div><label>Canal</label>${sel('mCa', CANAL, f.canal, 'Todos')}</div>
    <div><label>Situação</label>${sel('mSt', ST, f.status, 'Todas')}</div>
    <button type="button" data-a="teste">Enviar teste</button>
    <div class="sub" style="flex:1">Quando avisar e o texto de cada aviso ficam em Configurações › Parâmetros › Avisos. Provedor simulado: a mensagem é registrada aqui e não sai do servidor.</div></div>
  <div class="tbl"><table><thead><tr><th>Data</th><th>Evento</th><th>Canal</th><th>Para</th><th>Mensagem</th><th>Situação</th></tr></thead><tbody>
  ${lista.map((m) => `<tr class="click" data-ver="${esc(m.Code)}"><td>${fmtDT(m.U_Data)}</td><td>${esc(EV[m.U_Evento] || m.U_Evento)}</td><td>${CANAL[m.U_Canal] || m.U_Canal}</td>
    <td>${esc(m.U_Nome)}<div class="sub">${esc(m.U_Para)}</div></td><td style="white-space:normal;max-width:460px">${esc(m.U_Corpo.slice(0, 160))}${m.U_Corpo.length > 160 ? '…' : ''}</td>
    <td><span class="badge ${ST[m.U_Status]?.[1] || ''}">${ST[m.U_Status]?.[0] || m.U_Status}</span>${m.U_Erro ? `<div class="sub">${esc(m.U_Erro)}</div>` : ''}</td></tr>`).join('')
    || '<tr><td colspan="6" class="empty">Nenhum aviso registrado.</td></tr>'}</tbody></table></div></div>`;
  const reload = () => render(root, {}, c);
  root.onchange = (e) => {
    const k = { mEv: 'evento', mCa: 'canal', mSt: 'status' }[e.target.id];
    if (k) { f[k] = e.target.value; reload(); }
  };
  root.onclick = (e) => {
    if (e.target.closest('[data-a="teste"]')) return teste(reload);
    const tr = e.target.closest('tr[data-ver]');
    if (!tr) return;
    const m = lista.find((x) => x.Code === tr.dataset.ver);
    const dlg = modal(`<h2>${esc(EV[m.U_Evento] || m.U_Evento)} — ${CANAL[m.U_Canal]}</h2>
      <p><b>Para:</b> ${esc(m.U_Nome)} &lt;${esc(m.U_Para)}&gt; · <b>Provedor:</b> ${esc(m.U_Prov)} · ${fmtDT(m.U_Data)}${m.U_Ref ? ` · <b>Ref.:</b> ${esc(m.U_Ref)}` : ''}</p>
      ${m.U_Canal === 'EMA' ? `<p><b>Assunto:</b> ${esc(m.U_Assunto)}</p>` : ''}<div class="msg info" style="white-space:pre-wrap">${esc(m.U_Corpo)}</div>
      <div class="dlg-actions"><button type="button" data-x="0">Fechar</button></div>`);
    dlg.onclick = (ev) => ev.target.closest('[data-x]') && closeModal();
  };
}

function teste(reload) {
  const m = modal(`<h2>Enviar teste</h2><div class="grid"><div><label>Canal</label><select id="tCa"><option value="EMA">E-mail</option><option value="WPP">WhatsApp</option></select></div>
    <div class="span2"><label>Para (e-mail ou celular com DDD)</label><input id="tPara"></div></div>
    <div id="tMsg"></div><div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Enviar</button></div>`);
  m.onclick = async (e) => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === '0') return closeModal();
    try {
      const r = await post('/messages/test', { canal: m.querySelector('#tCa').value, para: m.querySelector('#tPara').value });
      closeModal();
      toast(r.U_Status === 'ERR' ? `Erro no provedor: ${r.U_Erro}` : `Teste registrado (${r.U_Status === 'SIM' ? 'simulado' : 'enviado'}).`, r.U_Status === 'ERR' ? 'err' : 'ok');
      reload();
    } catch (err) {
      msg('#tMsg', 'err', err.message);
    }
  };
}
