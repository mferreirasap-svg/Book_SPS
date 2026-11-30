// Administração: usuários e perfis, parâmetros, estruturas no SAP B1 e auditoria.
import { $, $$, esc, toast, acao, modal, closeModal, msg, options, confirmar } from '../util.js';
import { get, post, put, qs } from '../api.js';
import { filtro, S } from '../state.js';

export async function render(root, _p, c) {
  const abas = [['usuarios', 'Usuários', 'admin.usuarios'], ['parametros', 'Parâmetros', 'admin.parametros'], ['b1', 'SAP B1', 'admin.instalar'], ['api', 'Chaves de API', 'admin.api'], ['auditoria', 'Auditoria', 'auditoria.ver']]
    .filter(([, , p]) => c.can(p));
  const f = filtro('admin', { aba: abas[0]?.[0] });
  if (!abas.some(([k]) => k === f.aba)) f.aba = abas[0][0];
  root.innerHTML = `<div class="card"><div class="tabs-in">${abas.map(([k, t]) => `<button type="button" data-aba="${k}" class="${f.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div><div id="aba"></div></div>`;
  root.onclick = (ev) => {
    const b = ev.target.closest('[data-aba]');
    if (b) {
      f.aba = b.dataset.aba;
      render(root, {}, c);
    }
  };
  const box = $('#aba', root);
  await { usuarios, parametros, b1, api, auditoria }[f.aba](box);
}

async function usuarios(box) {
  const [users, perf] = await Promise.all([get('/admin/users'), get('/admin/profiles')]);
  box.innerHTML = `<div class="toolbar"><div class="sub" style="flex:1">Cada usuário tem um perfil. Filiais vazias = todas. O usuário do SAP B1 serve para licenciamento e rastreio.</div>
    <button type="button" class="primary" data-u="novo">+ Novo usuário</button></div>
  <div class="tbl"><table><thead><tr><th>Login</th><th>Nome</th><th>Perfil</th><th>Usuário B1</th><th>Filiais</th><th>Situação</th><th></th></tr></thead><tbody>
  ${users.map((u) => `<tr><td><b>${esc(u.login)}</b></td><td>${esc(u.name)}</td><td>${esc(u.profileName)}</td><td>${esc(u.b1User || '')}</td><td>${esc(u.branches.join(', ') || 'todas')}</td>
    <td>${u.active ? '<span class="badge b-ATV">Ativo</span>' : '<span class="badge b-ENC">Inativo</span>'}</td><td class="right"><button type="button" class="mini" data-u="${u.id}">Editar</button></td></tr>`).join('')}
  </tbody></table></div>
  <h3>Perfis</h3><div class="tbl"><table><thead><tr><th>Perfil</th><th>Permissões</th></tr></thead><tbody>
  ${perf.profiles.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td style="white-space:normal">${p.perms.map((k) => `<span class="chip">${esc(perf.permissions[k])}</span>`).join(' ')}</td></tr>`).join('')}</tbody></table></div>`;
  box.onclick = (ev) => {
    const b = ev.target.closest('[data-u]');
    if (!b) return;
    const u = b.dataset.u === 'novo' ? null : users.find((x) => String(x.id) === b.dataset.u);
    formUsuario(u, perf, () => usuarios(box));
  };
}

function formUsuario(u, perf, reload) {
  const novo = !u;
  u ||= { profile: 'comercial', branches: [], active: true };
  const m = modal(`<h2>${novo ? 'Novo usuário' : `Usuário ${esc(u.login)}`}</h2><div class="grid">
    <div><label>Login</label><input id="uLogin" value="${esc(u.login || '')}" ${novo ? '' : 'readonly'}></div>
    <div><label>Nome</label><input id="uName" value="${esc(u.name || '')}"></div>
    <div><label>E-mail</label><input id="uEmail" type="email" value="${esc(u.email || '')}"></div>
    <div><label>Perfil</label><select id="uProf">${options(Object.fromEntries(perf.profiles.map((p) => [p.code, p.name])), u.profile)}</select></div>
    <div><label>Usuário no SAP B1</label><input id="uB1" value="${esc(u.b1User || '')}"></div>
    <div><label>Filiais (BPLId, separadas por vírgula)</label><input id="uBr" value="${esc(u.branches.join(','))}" placeholder="vazio = todas"></div>
    <div><label>${novo ? 'Senha inicial' : 'Nova senha (opcional)'}</label><input id="uPass" type="password" autocomplete="new-password"></div>
    ${novo ? '' : `<div><label>Situação</label><select id="uAct">${options({ 1: 'Ativo', 0: 'Inativo' }, u.active ? '1' : '0')}</select></div>`}</div>
    <p class="sub">Senha com pelo menos 10 caracteres, letras e números.</p><div id="uMsg"></div>
    <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Salvar</button></div>`);
  m.onclick = async (ev) => {
    const b = ev.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === '0') return closeModal();
    const body = { login: $('#uLogin').value.trim(), name: $('#uName').value, email: $('#uEmail').value, profile: $('#uProf').value, b1User: $('#uB1').value,
      branches: $('#uBr').value.split(',').map((s) => Number(s.trim())).filter(Boolean) };
    if ($('#uPass').value) body.password = $('#uPass').value;
    if (!novo) body.active = $('#uAct').value === '1';
    try {
      if (novo) await post('/admin/users', body);
      else await put(`/admin/users/${u.id}`, body);
      closeModal();
      toast('Usuário salvo.');
      reload();
    } catch (e) {
      msg('#uMsg', 'err', e.message);
    }
  };
}

async function parametros(box) {
  const p = await get('/admin/settings');
  box.innerHTML = `<div class="grid">
    <div class="span2"><label>Nome da locadora (impressos)</label><input data-p="EMPRESA" value="${esc(p.EMPRESA)}"></div>
    <div><label>Item para repasse de multa (SAP B1)</label><input data-p="ITEM_MULTA" value="${esc(p.ITEM_MULTA)}"></div>
    <div><label>Utilização fiscal nas linhas (opcional)</label><input data-p="USAGE" type="number" value="${esc(p.USAGE)}" placeholder="padrão do item"></div>
    <div><label>Avisar parcela a vencer com quantos dias</label><input data-p="DIAS_ALERTA_FAT" type="number" min="0" value="${esc(p.DIAS_ALERTA_FAT)}"></div>
    <div class="span2"><label>Checklist de máquinas e equipamentos (um item por linha)</label><textarea data-p="CHK_EQP" rows="7">${esc(p.CHK_EQP)}</textarea></div>
    <div class="span2"><label>Checklist de veículos (um item por linha)</label><textarea data-p="CHK_VEI" rows="7">${esc(p.CHK_VEI)}</textarea></div>
  </div>
  <h3>Pós-venda</h3>
  <p class="sub">SLA em horas corridas no formato "primeira resposta / solução". Ex.: 2/24 = responder em 2 h e resolver em 24 h.</p>
  <div class="grid">
    <div><label>SLA urgente</label><input data-p="SLA_URG" value="${esc(p.SLA_URG)}"></div><div><label>SLA alta</label><input data-p="SLA_ALT" value="${esc(p.SLA_ALT)}"></div>
    <div><label>SLA média</label><input data-p="SLA_MED" value="${esc(p.SLA_MED)}"></div><div><label>SLA baixa</label><input data-p="SLA_BAI" value="${esc(p.SLA_BAI)}"></div>
    <div><label>Item de serviço padrão (SAP B1)</label><input data-p="ITEM_SERVICO" value="${esc(p.ITEM_SERVICO)}"></div>
    <div><label>Preventiva vencida</label><select data-p="PREV_AUTO"><option value="N">Avisar no painel e na tela Preventivas</option><option value="S" ${p.PREV_AUTO === 'S' ? 'selected' : ''}>Abrir a OS automaticamente</option></select></div>
    <div><label>Portal do cliente: sessão válida por (horas)</label><input data-p="PORTAL_HORAS" type="number" min="1" max="72" value="${esc(p.PORTAL_HORAS)}"></div>
    <div><label>Pesquisa de satisfação automática</label><select data-p="PESQ_AUTO"><option value="S">Enviar ao concluir a OS</option><option value="N" ${p.PESQ_AUTO === 'N' ? 'selected' : ''}>Não enviar</option></select></div>
    <div class="span2"><label>Checklist de OS corretiva (um item por linha)</label><textarea data-p="CHK_OS_COR" rows="5">${esc(p.CHK_OS_COR)}</textarea></div>
    <div class="span2"><label>Checklist de entrega técnica</label><textarea data-p="CHK_OS_INS" rows="4">${esc(p.CHK_OS_INS)}</textarea></div>
    <div class="span2"><label>Checklist de vistoria</label><textarea data-p="CHK_OS_VIS" rows="4">${esc(p.CHK_OS_VIS)}</textarea></div>
    <div class="span2"><label>Checklist de reparo de avaria</label><textarea data-p="CHK_OS_REP" rows="4">${esc(p.CHK_OS_REP)}</textarea></div>
    <div class="span2"><label>Checklist de manutenção interna (oficina)</label><textarea data-p="CHK_OS_INT" rows="4">${esc(p.CHK_OS_INT)}</textarea></div>
  </div>
  <h3>Campo e faturamento</h3>
  <div class="grid">
    <div><label>Leitura lançada no campo (celular)</label><select data-p="LEIT_CONFERENCIA">${Object.entries({ S: 'Escritório confere antes de valer', N: 'Vale direto' }).map(([k, t]) => `<option value="${k}" ${String(p.LEIT_CONFERENCIA) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Foto do mostrador na leitura de campo</label><select data-p="LEIT_FOTO_OBRIG">${Object.entries({ S: 'Obrigatória', N: 'Opcional' }).map(([k, t]) => `<option value="${k}" ${String(p.LEIT_FOTO_OBRIG) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Conferência antes de faturar (regra geral)</label><select data-p="FAT_CONFERENCIA">${Object.entries({ FRANQUIA: 'Contratos com franquia/excedente ou mão de obra', TODOS: 'Todos os contratos', NENHUM: 'Nenhum (libera direto)' }).map(([k, t]) => `<option value="${k}" ${String(p.FAT_CONFERENCIA) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Alçada para abono/redução sem gestor (R$)</label><input data-p="FAT_ALCADA_ABONO" type="number" min="0" step="0.01" value="${esc(p.FAT_ALCADA_ABONO)}"></div>
    <div><label>Avisar documentos de veículos com quantos dias</label><input data-p="VEI_ALERTA_DIAS" type="number" min="1" value="${esc(p.VEI_ALERTA_DIAS)}"></div>
    <div><label>Custo da hora do mecânico (R$, indicadores)</label><input data-p="OFI_CUSTO_HORA" type="number" min="0" step="0.01" value="${esc(p.OFI_CUSTO_HORA)}"></div>
  </div>
  <h3>Gestão do contrato e reajuste</h3>
  <p class="sub">Listas separadas por ponto e vírgula. Equipes e regiões servem de filtro em contratos, chamados e OS.</p>
  <div class="grid">
    <div class="span2"><label>Equipes técnicas</label><input data-p="EQUIPES" value="${esc(p.EQUIPES)}"></div>
    <div class="span2"><label>Regiões</label><input data-p="REGIOES" value="${esc(p.REGIOES)}"></div>
    <div class="span2"><label>Índices de reajuste</label><input data-p="INDICES" value="${esc(p.INDICES)}"></div>
    <div><label>Reajuste vencido</label><select data-p="REAJ_AUTO">${Object.entries({ N: 'Avisar no painel de reajustes', S: 'Aplicar sozinho ao faturar' }).map(([k, t]) => `<option value="${k}" ${String(p.REAJ_AUTO) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Avisar reajuste com quantos dias</label><input data-p="REAJ_AVISO_DIAS" type="number" min="0" value="${esc(p.REAJ_AVISO_DIAS)}"></div>
    <div><label>Chamado de quem não é cliente pelo site (#chamado)</label><select data-p="CHAMADO_PUBLICO">${Object.entries({ S: 'Permitir', N: 'Desligado' }).map(([k, t]) => `<option value="${k}" ${String(p.CHAMADO_PUBLICO) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  </div>
  <h3>Localização dos técnicos (LGPD)</h3>
  <p class="sub">O celular da empresa envia a posição conforme a política abaixo. O técnico aceita o termo na primeira OS. As posições ficam no banco do Áster (não no SAP) e são apagadas após o prazo.</p>
  <div class="grid">
    <div><label>Política</label><select data-p="GEO_MODO">${Object.entries({ NAO: 'Não registrar', OS: 'Só no início e no fim de cada OS', EXP: 'Também durante o expediente (em serviço)' }).map(([k, t]) => `<option value="${k}" ${String(p.GEO_MODO) === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label>Distância máxima da obra no check-in (m)</label><input data-p="GEO_RAIO_M" type="number" min="50" value="${esc(p.GEO_RAIO_M)}"></div>
    <div><label>Guardar posições por (dias)</label><input data-p="GEO_RETENCAO_DIAS" type="number" min="1" max="365" value="${esc(p.GEO_RETENCAO_DIAS)}"></div>
    <div><label>Base / pátio (latitude,longitude)</label><input data-p="GEO_BASE" value="${esc(p.GEO_BASE)}" placeholder="-19.9165,-44.0806"></div>
  </div><div class="row" style="margin-top:12px"><span class="spacer"></span><button type="button" class="primary" data-a="salvar">Salvar parâmetros</button></div>`;
  box.onclick = async (ev) => {
    if (!ev.target.closest('[data-a=salvar]')) return;
    const body = {};
    $$('[data-p]', box).forEach((e) => (body[e.dataset.p] = e.value));
    await acao(async () => {
      await put('/admin/settings', body);
      S.cfg = await get('/settings/public');
      toast('Parâmetros salvos.');
    });
  };
}

async function b1(box) {
  const st = await get('/admin/b1-status');
  box.innerHTML = `<div class="msg ${st.ok ? 'ok' : 'err'}">${st.ok ? `Conectado ao SAP B1 (${esc(st.mode === 'mock' ? 'modo demonstração' : st.company)}). Versão das estruturas: ${esc(st.schemaVersion)}.` : `Falha na conexão: ${esc(st.error)}`}</div>
    <p class="sub">A instalação cria ou completa as tabelas, campos e objetos de usuário do Áster Rental no SAP B1. Pode ser executada de novo com segurança. Use um superusuário, de preferência sem usuários conectados ao B1.</p>
    <div class="row"><button type="button" class="teal" data-a="instalar">Instalar / atualizar estruturas</button>
    ${st.mode === 'mock' ? '<button type="button" class="danger" data-a="reset">Restaurar dados de demonstração</button>' : ''}</div><div id="instLog"></div>`;
  box.onclick = async (ev) => {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    if (b.dataset.a === 'instalar') {
      if (!(await confirmar({ titulo: 'Instalar estruturas', texto: 'Criar ou completar as estruturas do Áster Rental no SAP B1?', ok: 'Instalar' }))) return;
      await acao(async () => {
        const r = await post('/admin/install');
        $('#instLog', box).innerHTML = `<div class="log">${esc(r.log.join('\n'))}\n\n${r.errors ? `Concluído com ${r.errors} erro(s).` : 'Concluído sem erros.'}</div>`;
      });
    }
    if (b.dataset.a === 'reset') {
      if (!(await confirmar({ titulo: 'Restaurar demonstração', texto: 'Apaga tudo o que foi cadastrado na demonstração e volta aos dados de exemplo.', ok: 'Restaurar', perigo: true }))) return;
      await acao(async () => {
        await post('/admin/demo-reset');
        toast('Dados de demonstração restaurados.');
      });
    }
  };
}

async function auditoria(box) {
  const f = filtro('auditoria', { entity: '', user: '' });
  const rows = await get(`/admin/audit${qs({ ...f, limit: 300 })}`);
  box.innerHTML = `<div class="toolbar"><div><label>Entidade</label><select id="aEnt">${options({ contrato: 'Contrato', ativo: 'Ativo', parcela: 'Parcela', multa: 'Multa', regra: 'Regra', familia: 'Família', usuario: 'Usuário', parametros: 'Parâmetros', b1: 'SAP B1' }, f.entity, { vazio: 'Todas' })}</select></div>
    <div><label>Usuário</label><input id="aUser" value="${esc(f.user)}"></div><button type="button" data-a="filtrar">Filtrar</button></div>
  <div class="tbl"><table><thead><tr><th>Quando</th><th>Usuário</th><th>Ação</th><th>Entidade</th><th>Registro</th><th>IP</th><th></th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td>${esc(new Date(r.at).toLocaleString('pt-BR'))}</td><td>${esc(r.user_login)}</td><td>${esc(r.action)}</td><td>${esc(r.entity)}</td><td>${esc(r.entity_id || '')}</td>
    <td>${esc(r.ip)}</td><td>${r.before_json || r.after_json ? `<button type="button" class="mini" data-det="${r.id}">Detalhes</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhum registro.</td></tr>'}
  </tbody></table></div>`;
  box.onclick = (ev) => {
    if (ev.target.closest('[data-a=filtrar]')) {
      f.entity = $('#aEnt').value;
      f.user = $('#aUser').value.trim();
      return auditoria(box);
    }
    const b = ev.target.closest('[data-det]');
    if (!b) return;
    const r = rows.find((x) => String(x.id) === b.dataset.det);
    const fmt = (j) => (j ? esc(JSON.stringify(JSON.parse(j), null, 2)) : '—');
    modal(`<h2>${esc(r.action)} · ${esc(r.entity)} ${esc(r.entity_id || '')}</h2><h3>Antes</h3><div class="log">${fmt(r.before_json)}</div><h3>Depois</h3><div class="log">${fmt(r.after_json)}</div>
      <div class="dlg-actions"><button type="button" class="primary" data-close>Fechar</button></div>`).onclick = (e) => e.target.closest('[data-close]') && closeModal();
  };
}

async function api(box) {
  const lista = await get('/admin/api-keys');
  box.innerHTML = `<div class="toolbar"><div class="sub" style="flex:1">Chaves para outros sistemas falarem com o Áster sem usuário e senha: o <b>Salesforce</b> cria contratos a partir da proposta ganha,
    a <b>telemetria</b> envia horímetro/hodômetro e o site abre chamados. A chave aparece uma única vez; guarde-a no sistema integrado.</div>
    <button type="button" class="primary" data-k="nova">+ Nova chave</button></div><div id="kNova"></div>
  <div class="tbl"><table><thead><tr><th>Nome</th><th>Prefixo</th><th>Perfil</th><th>Criada</th><th>Último uso</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.map((k) => `<tr><td><b>${esc(k.nome)}</b></td><td><code>ak_${esc(k.prefixo)}_…</code></td><td>${esc(k.perfil)}</td><td>${esc(String(k.criada_em).slice(0, 16).replace('T', ' '))} · ${esc(k.criada_por)}</td>
    <td>${k.ultimo_uso ? esc(String(k.ultimo_uso).slice(0, 16).replace('T', ' ')) : '—'}</td><td>${k.ativa ? '<span class="badge b-ATV">Ativa</span>' : '<span class="badge b-ENC">Revogada</span>'}</td>
    <td class="right">${k.ativa ? `<button type="button" class="mini danger" data-rev="${esc(k.prefixo)}">Revogar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nenhuma chave.</td></tr>'}</tbody></table></div>
  <h3>Como usar</h3>
  <p class="sub">Cabeçalho <code>Authorization: Bearer ak_…</code> em todas as chamadas. Respostas em JSON.</p>
  <div class="tbl"><table><thead><tr><th>Chamada</th><th>Para quê</th></tr></thead><tbody>
    <tr><td><code>POST /api/integration/api/contracts</code></td><td>Cria ou atualiza o contrato pelo <code>U_ExtId</code> (código da oportunidade no Salesforce). Repetir não duplica. <code>"ativar": true</code> já ativa.</td></tr>
    <tr><td><code>GET /api/integration/api/contracts/{U_ExtId}</code></td><td>Consulta o contrato (status, itens, entregas).</td></tr>
    <tr><td><code>POST /api/integration/api/readings</code></td><td>Telemetria: <code>{ "leituras": [{ "ativo", "leitura", "data" }] }</code>. Vale direto no faturamento.</td></tr>
    <tr><td><code>POST /api/integration/api/tickets</code></td><td>Abre chamado (com <code>cardCode</code> ou, sem ele, como não cliente com <code>empresa</code> e contato).</td></tr>
    <tr><td><code>GET /api/billing/forecast</code>, <code>GET /api/contracts</code>, <code>GET /api/assets</code></td><td>Consultas para BI e painéis externos.</td></tr>
  </tbody></table></div>`;
  box.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.k === 'nova') {
      $('#kNova', box).innerHTML = `<div class="inline-form"><div><label>Nome (sistema)</label><input id="kNome" placeholder="Salesforce"></div>
        <button type="button" class="primary" data-k="criar" style="align-self:end">Criar chave</button></div>`;
      return;
    }
    if (b.dataset.k === 'criar') {
      return acao(async () => {
        const k = await post('/admin/api-keys', { nome: $('#kNome', box).value });
        await api(box);
        $('#kNova', box).innerHTML = `<div class="msg warn">Copie agora — a chave <b>${esc(k.nome)}</b> não será mostrada de novo:<br><code style="user-select:all;word-break:break-all">${esc(k.chave)}</code></div>`;
      });
    }
    if (b.dataset.rev) {
      if (!(await confirmar({ titulo: 'Revogar chave', texto: 'O sistema que usa esta chave para de acessar o Áster na hora.', ok: 'Revogar', perigo: true }))) return;
      return acao(async () => {
        await post(`/admin/api-keys/${encodeURIComponent(b.dataset.rev)}/revoke`);
        api(box);
      });
    }
  };
}
