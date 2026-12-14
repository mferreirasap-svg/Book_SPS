// Cadastro de técnicos (ligados ao usuário do Áster) e dos planos de manutenção preventiva por família.
import { $, esc, num, fmtD, hoje, toast, modal, closeModal, msg } from '../util.js';
import { get, post, put } from '../api.js';
import { filtro, S } from '../state.js';

export async function render(root, _p, c) {
  const f = filtro('tecnicos', { aba: 'tec' });
  const ed = c.can('planos.editar');
  const [tecs, planos, fams, ops] = await Promise.all([get('/technicians').catch(() => []), get('/plans').catch(() => []), get('/families'), get('/operators').catch(() => [])]);
  const famNome = Object.fromEntries(fams.map((x) => [x.Code, x]));
  const abas = [['tec', 'Técnicos', ['PV', 'MAN']], ['pln', 'Planos preventivos', ['PV', 'MAN']], ['ope', 'Operadores (mão de obra)', 'MO']].filter(([, , m]) => c.temMod(m));
  if (!abas.some(([k]) => k === f.aba)) f.aba = abas[0]?.[0];
  root.innerHTML = `<div class="card"><div class="tabs-in">${abas.map(([k, t]) => `<button type="button" data-aba="${k}" class="${f.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  ${f.aba === 'ope' ? `<div class="row" style="margin-bottom:10px"><p class="sub" style="margin:0">Operadores que a locadora envia junto com a máquina. A CNH e a habilitação vencidas aparecem em vermelho.</p><span class="spacer"></span>
      ${ed ? '<button type="button" class="primary" data-novo="ope">+ Novo operador</button>' : ''}</div>
    <div class="tbl"><table><thead><tr><th>Código</th><th>Nome</th><th>Telefone</th><th>CNH</th><th>Validade CNH</th><th>Habilitação (NR-11/NR-12)</th><th>Validade</th><th>Situação</th><th></th></tr></thead><tbody>
    ${ops.map((o) => {
      const venc = (d) => (d ? `<span ${String(d).slice(0, 10) < hoje() ? 'class="badge p-URG"' : ''}>${fmtD(d)}</span>` : '—');
      return `<tr><td>${esc(o.Code)}</td><td>${esc(o.Name)}</td><td>${esc(o.U_Fone || '')}</td><td>${esc(o.U_CNH || '')}</td><td>${venc(o.U_CNHVal)}</td>
      <td class="wrap">${esc(o.U_Habilit || '')}</td><td>${venc(o.U_HabVal)}</td><td>${o.U_Ativo === 'N' ? '<span class="badge b-BAI">Inativo</span>' : '<span class="badge b-ATV">Ativo</span>'}</td>
      <td class="right">${ed ? `<button type="button" class="mini" data-ed="ope" data-code="${esc(o.Code)}">Editar</button>` : ''}</td></tr>`;
    }).join('') || '<tr><td colspan="9" class="empty">Nenhum operador.</td></tr>'}</tbody></table></div>`
  : f.aba === 'tec' ? `<div class="row" style="margin-bottom:10px"><p class="sub" style="margin:0">Ligue o técnico ao usuário do Áster (perfil "Técnico de campo") para ele ver só as próprias OS.</p><span class="spacer"></span>
      ${ed ? '<button type="button" class="primary" data-novo="tec">+ Novo técnico</button>' : ''}</div>
    <div class="tbl"><table><thead><tr><th>Código</th><th>Nome</th><th>Usuário do Áster</th><th>Especialidade</th><th>Equipe</th><th>Telefone</th><th>Funcionário B1</th><th>Situação</th><th></th></tr></thead><tbody>
    ${tecs.map((t) => `<tr><td>${esc(t.Code)}</td><td>${esc(t.Name)}</td><td>${esc(t.U_Login || '—')}</td><td>${esc(t.U_Especial)}</td><td>${esc(t.U_Equipe || '—')}</td><td>${esc(t.U_Fone)}</td><td>${Number(t.U_EmpID) ? esc(t.U_EmpID) : '<span class="muted">—</span>'}</td>
      <td>${t.U_Ativo === 'N' ? '<span class="badge b-BAI">Inativo</span>' : '<span class="badge b-ATV">Ativo</span>'}</td>
      <td class="right">${ed ? `<button type="button" class="mini" data-ed="tec" data-code="${esc(t.Code)}">Editar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">Nenhum técnico.</td></tr>'}</tbody></table></div>`
  : `<div class="row" style="margin-bottom:10px"><p class="sub" style="margin:0">Intervalo pelo medidor (horas ou km) e/ou por dias — vence o que chegar primeiro.</p><span class="spacer"></span>
      ${ed ? '<button type="button" class="primary" data-novo="pln">+ Novo plano</button>' : ''}</div>
    <div class="tbl"><table><thead><tr><th>Código</th><th>Plano</th><th>Família</th><th class="num">A cada (medidor)</th><th class="num">A cada (dias)</th><th class="num">Avisar antes</th><th>Itens do checklist</th><th></th></tr></thead><tbody>
    ${planos.map((p) => `<tr><td>${esc(p.Code)}</td><td>${esc(p.Name)}</td><td>${esc(famNome[p.U_Familia]?.Name || p.U_Familia)}</td>
      <td class="num">${Number(p.U_IntMed) ? `${num(p.U_IntMed, 0)} ${famNome[p.U_Familia]?.U_Tipo === 'VEI' ? 'km' : 'h'}` : '—'}</td><td class="num">${Number(p.U_IntDias) || '—'}</td>
      <td class="num">${Number(p.U_Aviso) || 10}%</td><td>${String(p.U_Checklist || '').split('\n').filter(Boolean).length}</td>
      <td class="right">${ed ? `<button type="button" class="mini" data-ed="pln" data-code="${esc(p.Code)}">Editar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Nenhum plano.</td></tr>'}</tbody></table></div>`}
  </div>`;

  root.onclick = (ev) => {
    const a = ev.target.closest('[data-aba]');
    if (a) {
      f.aba = a.dataset.aba;
      return render(root, {}, c);
    }
    const n = ev.target.closest('[data-novo]');
    const e = ev.target.closest('[data-ed]');
    const reload = () => render(root, {}, c);
    if (n?.dataset.novo === 'tec') formTec(null, reload);
    if (n?.dataset.novo === 'pln') formPlano(null, fams, reload);
    if (e?.dataset.ed === 'tec') formTec(tecs.find((t) => t.Code === e.dataset.code), reload);
    if (n?.dataset.novo === 'ope') formOperador(null, reload);
    if (e?.dataset.ed === 'ope') formOperador(ops.find((o) => o.Code === e.dataset.code), reload);
    if (e?.dataset.ed === 'pln') formPlano(planos.find((p) => p.Code === e.dataset.code), fams, reload);
  };
}

function salvarCom(m, path, rec, body, reload, okMsg) {
  m.onclick = async (ev) => {
    const b = ev.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === '0') return closeModal();
    try {
      if (rec) await put(`${path}/${encodeURIComponent(rec.Code)}`, body());
      else await post(path, body());
      closeModal();
      toast(okMsg);
      reload();
    } catch (e) {
      msg('#fMsg', 'err', e.message);
    }
  };
}

async function formTec(t, reload) {
  const fun = (await get('/b1/lists?k=funcionarios').catch(() => ({}))).funcionarios;
  const m = modal(`<h2>${t ? `Técnico ${esc(t.Code)}` : 'Novo técnico'}</h2><div class="grid">
    <div><label>Código</label><input id="tCode" value="${esc(t?.Code || '')}" ${t ? 'readonly' : ''} placeholder="T04"></div>
    <div><label>Nome</label><input id="tName" value="${esc(t?.Name || '')}"></div>
    <div><label>Usuário do Áster (login)</label><input id="tLogin" value="${esc(t?.U_Login || '')}"></div>
    <div><label>Telefone</label><input id="tFone" value="${esc(t?.U_Fone || '')}"></div>
    <div><label>E-mail</label><input id="tMail" value="${esc(t?.U_Email || '')}"></div>
    <div><label>Situação</label><select id="tAtivo"><option value="S">Ativo</option><option value="N" ${t?.U_Ativo === 'N' ? 'selected' : ''}>Inativo</option></select></div>
    <div><label>Especialidade</label><input id="tEsp" value="${esc(t?.U_Especial || '')}"></div>
    <div><label>Equipe</label><select id="tEqp"><option value="">—</option>${(S.cfg.EQUIPES || []).map((x) => `<option ${t?.U_Equipe === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
    <div class="span2"><label>Funcionário no SAP B1 (técnico da chamada de serviço e dono da atividade)</label>${Array.isArray(fun)
      ? `<select id="tEmp"><option value="">(não vincular)</option>${fun.map((f) => `<option value="${esc(f.id)}" ${Number(t?.U_EmpID) === Number(f.id) ? 'selected' : ''}>${esc(f.nome)} (${esc(f.id)})</option>`).join('')}</select>`
      : `<input id="tEmp" type="number" value="${esc(t?.U_EmpID || '')}" placeholder="código do funcionário">`}</div></div><div id="fMsg"></div>
    <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Salvar</button></div>`);
  salvarCom(m, '/technicians', t, () => ({ Code: $('#tCode').value, Name: $('#tName').value, U_Login: $('#tLogin').value, U_Fone: $('#tFone').value,
    U_Email: $('#tMail').value, U_Ativo: $('#tAtivo').value, U_Especial: $('#tEsp').value, U_Equipe: $('#tEqp').value, U_Filial: 1, U_EmpID: $('#tEmp').value }), reload, 'Técnico salvo.');
}

function formPlano(p, fams, reload) {
  const m = modal(`<h2>${p ? `Plano ${esc(p.Code)}` : 'Novo plano preventivo'}</h2><div class="grid">
    <div><label>Código</label><input id="pCode" value="${esc(p?.Code || '')}" ${p ? 'readonly' : ''} placeholder="PRE-RETRO-500"></div>
    <div><label>Nome</label><input id="pName" value="${esc(p?.Name || '')}"></div>
    <div><label>Família</label><select id="pFam">${fams.map((x) => `<option value="${esc(x.Code)}" ${p?.U_Familia === x.Code ? 'selected' : ''}>${esc(x.Name)}</option>`).join('')}</select></div>
    <div><label>A cada (horas ou km)</label><input type="number" min="0" data-num="0" id="pMed" value="${esc(p?.U_IntMed ?? 250)}"></div>
    <div><label>A cada (dias)</label><input type="number" min="0" id="pDias" value="${esc(p?.U_IntDias ?? 180)}"></div>
    <div><label>Avisar com (% do intervalo)</label><input type="number" min="0" max="50" id="pAviso" value="${esc(p?.U_Aviso ?? 10)}"></div>
    <div><label>Situação</label><select id="pAtivo"><option value="S">Ativo</option><option value="N" ${p?.U_Ativo === 'N' ? 'selected' : ''}>Inativo</option></select></div>
    <div class="span2"><label>Checklist (um item por linha)</label><textarea id="pChk" rows="7">${esc(p?.U_Checklist || '')}</textarea></div></div><div id="fMsg"></div>
    <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Salvar</button></div>`);
  salvarCom(m, '/plans', p, () => ({ Code: $('#pCode').value, Name: $('#pName').value, U_Familia: $('#pFam').value, U_IntMed: $('#pMed').value, U_IntDias: $('#pDias').value,
    U_Aviso: $('#pAviso').value, U_Ativo: $('#pAtivo').value, U_Checklist: $('#pChk').value }), reload, 'Plano salvo.');
}

async function formOperador(o, reload) {
  const fun = (await get('/b1/lists?k=funcionarios').catch(() => ({}))).funcionarios;
  const d = (v) => (v ? String(v).slice(0, 10) : '');
  const m = modal(`<h2>${o ? `Operador ${esc(o.Code)}` : 'Novo operador'}</h2><div class="grid">
    <div><label>Código</label><input id="oCode" value="${esc(o?.Code || '')}" ${o ? 'readonly' : ''} placeholder="OP03"></div>
    <div><label>Nome</label><input id="oName" value="${esc(o?.Name || '')}"></div>
    <div><label>Telefone</label><input id="oFone" value="${esc(o?.U_Fone || '')}"></div>
    <div><label>Situação</label><select id="oAtivo"><option value="S">Ativo</option><option value="N" ${o?.U_Ativo === 'N' ? 'selected' : ''}>Inativo</option></select></div>
    <div><label>CNH (nº e categoria)</label><input id="oCNH" value="${esc(o?.U_CNH || '')}"></div><div><label>Validade da CNH</label><input type="date" id="oCNHVal" value="${d(o?.U_CNHVal)}"></div>
    <div><label>Habilitação / treinamentos</label><input id="oHab" value="${esc(o?.U_Habilit || '')}" placeholder="NR-11, NR-12, operador de retro…"></div>
    <div><label>Validade da habilitação</label><input type="date" id="oHabVal" value="${d(o?.U_HabVal)}"></div>
    <div class="span2"><label>Funcionário no SAP B1</label>${Array.isArray(fun)
      ? `<select id="oEmp"><option value="">(não vincular)</option>${fun.map((f) => `<option value="${esc(f.id)}" ${Number(o?.U_EmpID) === Number(f.id) ? 'selected' : ''}>${esc(f.nome)} (${esc(f.id)})</option>`).join('')}</select>`
      : `<input id="oEmp" type="number" value="${esc(o?.U_EmpID || '')}">`}</div></div><div id="fMsg"></div>
    <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Salvar</button></div>`);
  salvarCom(m, '/operators', o, () => ({ Code: $('#oCode').value, Name: $('#oName').value, U_Fone: $('#oFone').value, U_Ativo: $('#oAtivo').value, U_CNH: $('#oCNH').value,
    U_CNHVal: $('#oCNHVal').value, U_Habilit: $('#oHab').value, U_HabVal: $('#oHabVal').value, U_EmpID: $('#oEmp').value }), reload, 'Operador salvo.');
}
