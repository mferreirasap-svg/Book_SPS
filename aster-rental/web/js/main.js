// Início da aplicação: sessão, menu conforme o perfil e navegação entre telas (#/tela?param=valor).
import { $, esc, ico, toast, msg, acao, modal, closeModal } from './util.js';
import { get, post, put, setUnauthorized, isDemo } from './api.js';
import { S } from './state.js';
import { iniciarNumerosBR } from './numeros.js';
import * as painel from './views/painel.js';
import * as ativos from './views/ativos.js';
import * as disponibilidade from './views/disponibilidade.js';
import * as contratos from './views/contratos.js';
import * as movimentacao from './views/movimentacao.js';
import * as leituras from './views/leituras.js';
import * as faturamento from './views/faturamento.js';
import * as multas from './views/multas.js';
import * as cadastros from './views/cadastros.js';
import * as admin from './views/admin.js';
import * as chamados from './views/chamados.js';
import * as os from './views/os.js';
import * as agenda from './views/agenda.js';
import * as preventivas from './views/preventivas.js';
import * as satisfacao from './views/satisfacao.js';
import * as tecnicos from './views/tecnicos.js';
import * as integracao from './views/integracao.js';
import * as portalcli from './views/portalcli.js';
import * as lancar from './views/lancar.js';
import * as apontamentos from './views/apontamentos.js';
import * as veiculos from './views/veiculos.js';
import * as manutencao from './views/manutencao.js';
import * as mapa from './views/mapa.js';
import * as carteira from './views/carteira.js';
import * as config from './views/config.js';
import * as balcao from './views/balcao.js';
import * as reservas from './views/reservas.js';
import * as racs from './views/racs.js';
import * as pedagios from './views/pedagios.js';
import * as mensagens from './views/mensagens.js';
import * as tarifario from './views/tarifario.js';
import { abrirPortal } from './portal.js';

iniciarNumerosBR();

const VIEWS = [
  { sec: 'Locação' },
  { key: 'painel', title: 'Painel', perm: 'painel.ver', mod: painel },
  { key: 'contratos', title: 'Contratos', perm: 'contratos.ver', mod: contratos },
  { key: 'movimentacao', title: 'Movimentação', perm: 'mov.registrar', mod: movimentacao },
  { key: 'lancar', title: 'Lançar leitura (campo)', perm: 'leituras.lancar', mod: lancar, mods: 'LEI' },
  { key: 'leituras', title: 'Leituras', perm: 'leituras.ver', mod: leituras },
  { key: 'apontamentos', title: 'Horas do operador', perm: ['mo.apontar', 'mo.aprovar'], mod: apontamentos, mods: 'MO' },
  { key: 'faturamento', title: 'Faturamento', perm: 'faturamento.ver', mod: faturamento },
  { key: 'carteira', title: 'Carteira e reajustes', perm: ['carteira.ver', 'reajuste.aplicar'], mod: carteira, mods: 'CART' },
  { key: 'multas', title: 'Multas', perm: 'multas.ver', mod: multas, mods: 'MUL' },
  { sec: 'Varejo' },
  { key: 'balcao', title: 'Balcão da loja', perm: 'var.balcao', mod: balcao, mods: 'VAR' },
  { key: 'reservas', title: 'Reservas', perm: ['var.reservar', 'var.balcao'], mod: reservas, mods: 'VAR' },
  { key: 'racs', title: 'Contratos de varejo', perm: 'var.balcao', mod: racs, mods: 'VAR' },
  { key: 'pedagios', title: 'Pedágios', perm: ['var.balcao', 'multas.ver'], mod: pedagios, mods: 'VAR' },
  { key: 'tarifario', title: 'Lojas e tarifas', perm: ['var.tarifario', 'var.reservar'], mod: tarifario, mods: 'VAR' },
  { sec: 'Pós-venda' },
  { key: 'chamados', title: 'Chamados', perm: 'chamados.ver', mod: chamados, mods: 'PV' },
  { key: 'os', title: 'Ordens de serviço', perm: 'os.ver', mod: os, mods: ['PV', 'MAN'] },
  { key: 'agenda', title: 'Agenda da equipe', perm: 'os.ver', mod: agenda, mods: 'PV' },
  { key: 'mapa', title: 'Mapa da equipe', perm: ['geo.ver'], mod: mapa, mods: 'GEO' },
  { key: 'preventivas', title: 'Preventivas', perm: 'os.ver', mod: preventivas, mods: ['PV', 'MAN'] },
  { key: 'satisfacao', title: 'Satisfação (NPS)', perm: 'pesquisa.ver', mod: satisfacao, mods: 'PV' },
  { key: 'portalcli', title: 'Portal do cliente', perm: 'portal.gerir', mod: portalcli, mods: 'PORT' },
  { key: 'tecnicos', title: 'Técnicos e planos', perm: ['planos.editar', 'os.editar'], mod: tecnicos, mods: ['PV', 'MAN', 'MO'] },
  { sec: 'Frota' },
  { key: 'ativos', title: 'Ativos', perm: 'ativos.ver', mod: ativos },
  { key: 'disponibilidade', title: 'Disponibilidade', perm: 'ativos.ver', mod: disponibilidade },
  { key: 'manutencao', title: 'Manutenção da frota', perm: 'manutencao.ver', mod: manutencao, mods: 'MAN' },
  { key: 'veiculos', title: 'Documentação de veículos', perm: 'veiculos.docs', mod: veiculos, mods: 'DOC' },
  { sec: 'Configuração' },
  { key: 'config', title: 'Configurações', perm: 'admin.parametros', mod: config },
  { key: 'cadastros', title: 'Famílias e regras', perm: 'contratos.ver', mod: cadastros },
  { key: 'mensagens', title: 'Avisos enviados', perm: 'admin.parametros', mod: mensagens, mods: 'COM' },
  { key: 'integracao', title: 'Integração SAP B1', perm: ['admin.instalar', 'admin.parametros'], mod: integracao },
  { key: 'admin', title: 'Administração', perm: ['admin.usuarios', 'admin.instalar', 'admin.api', 'auditoria.ver'], mod: admin },
];

export const can = (p) => (Array.isArray(p) ? p : [p]).some((x) => S.user?.perms.includes(x));
/** Módulo ligado para esta empresa (Configurações › Módulos). */
export const temMod = (m) => !m || (Array.isArray(m) ? m : [m]).some((x) => (S.cfg.MODULOS || ['LOC', 'MAQ', 'VEI', 'MUL', 'DOC', 'LEI', 'MO', 'CART', 'PV', 'PORT', 'MAN', 'GEO', 'API', 'VAR']).includes(x));
const visivel = (v) => can(v.perm) && temMod(v.mods);

// Rota atual. No servidor, fica no endereço (#/tela?param=valor) e permite voltar e favoritar.
// No link online (modo demonstração) a navegação é interna, porque o quadro não repassa o endereço.
let rota = { key: '', params: {} };

function parseHash() {
  const [path, q = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { key: path || '', params: Object.fromEntries(new URLSearchParams(q)) };
}

export function go(key, params = {}) {
  const limpos = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)]));
  rota = { key, params: limpos };
  if (isDemo()) return render();
  const q = new URLSearchParams(limpos).toString();
  const h = `#/${key}${q ? `?${q}` : ''}`;
  if (location.hash === h) render();
  else location.hash = h;
}

// Grupos do menu que o usuário recolheu (lembrados neste navegador). O grupo da tela aberta sempre aparece aberto.
const MENU_CHAVE = 'aster-menu-fechados';
const menuFechados = (() => {
  try {
    return new Set(JSON.parse(localStorage.getItem(MENU_CHAVE) || '[]'));
  } catch {
    return new Set();
  }
})();
const salvarMenu = () => {
  try {
    localStorage.setItem(MENU_CHAVE, JSON.stringify([...menuFechados]));
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
};

function renderMenu(active) {
  const grupos = [];
  for (const v of VIEWS) {
    if (v.sec) grupos.push({ sec: v.sec, itens: [] });
    else if (visivel(v)) grupos[grupos.length - 1].itens.push(v);
  }
  const atual = grupos.find((g) => g.itens.some((v) => v.key === active));
  if (atual && menuFechados.delete(atual.sec)) salvarMenu();
  $('#menu').innerHTML = grupos.filter((g) => g.itens.length).map((g) => {
    const aberto = !menuFechados.has(g.sec);
    return `<button type="button" class="sec" data-sec="${esc(g.sec)}" aria-expanded="${aberto}">${esc(g.sec)}<span class="chev">▾</span></button>
      <div class="grp-itens" ${aberto ? '' : 'hidden'}>${g.itens.map((v) => `<a href="#/${v.key}" class="item ${active === v.key ? 'on' : ''}">${ico(v.key)}<span>${esc(v.title)}</span></a>`).join('')}</div>`;
  }).join('');
}

$('#menu').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-sec]');
  if (!b) return;
  const aberto = b.getAttribute('aria-expanded') === 'true';
  b.setAttribute('aria-expanded', String(!aberto));
  b.nextElementSibling.hidden = aberto;
  if (aberto) menuFechados.add(b.dataset.sec);
  else menuFechados.delete(b.dataset.sec);
  salvarMenu();
});

export function setTitle(t) {
  $('#pageTitle').textContent = t;
  document.title = `${t} — Áster Rental`;
}

async function render() {
  if (!S.user) return;
  const { key, params } = rota;
  const allowed = VIEWS.filter((v) => v.key && visivel(v));
  const view = allowed.find((v) => v.key === key) || allowed[0];
  if (!view) {
    $('#view').innerHTML = '<div class="card empty">Seu perfil não tem acesso a nenhuma tela. Fale com o administrador.</div>';
    return;
  }
  renderMenu(view.key);
  setTitle(view.title);
  document.body.classList.remove('side-open');
  const root = $('#view');
  root.onclick = root.onchange = root.oninput = root.onsubmit = null;
  root.innerHTML = '<div class="empty">Carregando…</div>';
  S.view = view.key;
  try {
    await view.mod.render(root, params, { go, can, setTitle, temMod, recarregarConfig, b1Mode: S.b1Mode });
  } catch (e) {
    if (e.status !== 401) root.innerHTML = `<div class="card"><div class="msg err">${esc(e.message)}</div></div>`;
  }
}

function showLogin() {
  S.user = null;
  if (isDemo()) msg('#lgMsg', 'info', 'Demonstração online: entre com usuário admin e senha Demo2026senha. Os dados ficam só neste navegador.');
  $('#app').hidden = true;
  $('#login').hidden = false;
  closeModal();
  setTimeout(() => $('#lgUser').focus(), 50);
}

/** Depois de mudar módulos ou parâmetros: relê a configuração pública e redesenha o menu. */
async function recarregarConfig() {
  S.cfg = await get('/settings/public').catch(() => S.cfg);
  renderMenu(S.view);
}

async function startApp(me) {
  if (!isDemo()) rota = parseHash();
  S.user = me.user;
  S.b1Mode = me.b1Mode;
  S.cfg = await get('/settings/public').catch(() => ({}));
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#userName').textContent = me.user.name;
  $('#userProfile').textContent = me.user.profileName;
  $('#modeBadge').hidden = me.b1Mode === 'servicelayer';
  $('#modeBadge').textContent = me.b1Mode === 'nenhum' ? 'SAP B1 NÃO CONFIGURADO' : 'DEMONSTRAÇÃO';
  // primeira instalação sem SAP B1: quem pode configurar cai direto na tela de conexão
  if (me.b1Mode === 'nenhum' && can('admin.instalar')) rota = { key: 'integracao', params: { aba: 'conexao' } };
  await render();
}

setUnauthorized(() => {
  if (S.user) toast('Sessão expirada. Entre novamente.', 'err');
  showLogin();
});

$('#loginForm').onsubmit = async (ev) => {
  ev.preventDefault();
  msg('#lgMsg', 'info', 'Entrando…');
  try {
    const r = await post('/auth/login', { login: $('#lgUser').value.trim(), password: $('#lgPass').value });
    $('#lgPass').value = '';
    msg('#lgMsg', '', '');
    await startApp(r);
  } catch (e) {
    msg('#lgMsg', 'err', e.message);
  }
};

$('#btnLogout').onclick = async () => {
  await post('/auth/logout').catch(() => {});
  showLogin();
};
$('#btnReload').onclick = () => render();
$('#sideToggle').onclick = () => document.body.classList.add('side-closed');
$('#sideOpen').onclick = () => {
  document.body.classList.remove('side-closed');
  document.body.classList.toggle('side-open');
};
$('#modalBg').addEventListener('click', (e) => {
  if (e.target.id === 'modalBg') closeModal();
});
$('#btnPass').onclick = () => {
  const m = modal(`<h2>Trocar senha</h2><div class="grid">
    <div class="span2"><label>Senha atual</label><input type="password" id="pwA" autocomplete="current-password"></div>
    <div><label>Nova senha</label><input type="password" id="pwN" autocomplete="new-password"></div>
    <div><label>Repita a nova senha</label><input type="password" id="pwR" autocomplete="new-password"></div></div>
    <p class="sub">Mínimo de 10 caracteres, com letras e números.</p><div id="pwMsg"></div>
    <div class="dlg-actions"><button type="button" data-x="cancel">Cancelar</button><button type="button" class="primary" data-x="ok">Salvar</button></div>`);
  m.onclick = async (ev) => {
    const b = ev.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === 'cancel') return closeModal();
    if ($('#pwN').value !== $('#pwR').value) return msg('#pwMsg', 'err', 'As senhas não conferem.');
    await acao(async () => {
      await put('/me/password', { atual: $('#pwA').value, nova: $('#pwN').value });
      closeModal();
      toast('Senha alterada.');
    });
  };
};

window.addEventListener('hashchange', () => {
  if (isDemo()) return;
  rota = parseHash();
  render();
});
// Links do menu e de navegação interna (#/tela) passam pelo roteador.
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[href^="#/"]');
  if (!a) return;
  ev.preventDefault();
  const [k, q = ''] = a.getAttribute('href').slice(2).split('?');
  go(k, Object.fromEntries(new URLSearchParams(q)));
});
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason?.status !== 401) toast(e.reason?.message || 'Erro inesperado.', 'err');
});

// Link da pesquisa de satisfação (#/pesquisa/<código>): página pública, sem login.
const pesq = /^#\/pesquisa\/([a-z0-9-]{8,40})$/.exec(location.hash);
// Portal do cliente (#portal) e etiqueta QR do equipamento (#qr-<código>): também sem o login interno.
const qr = /^#qr-([a-z0-9]{8,40})$/.exec(location.hash);
if (location.hash === '#portal' || location.hash === '#chamado' || qr) {
  abrirPortal(qr ? { qr: qr[1] } : location.hash === '#chamado' ? { solicitar: true } : {});
} else if (pesq) {
  $('#login').hidden = true;
  $('#app').hidden = true;
  const w = document.createElement('div');
  w.className = 'public-wrap';
  w.innerHTML = '<div class="login-card" id="pubBox"></div>';
  document.body.appendChild(w);
  satisfacao.formularioPesquisa($('#pubBox'), pesq[1]);
} else {
  get('/auth/me').then(startApp).catch(showLogin);
}
