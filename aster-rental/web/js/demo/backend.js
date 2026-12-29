// Backend de demonstração que roda no próprio navegador, usado quando a tela abre sem o servidor
// (por exemplo, no link online). Usa as MESMAS rotas e serviços do servidor; troca só o que depende
// do Node: usuários, auditoria e tarefas ficam no navegador e o SAP B1 é o simulado.
// Caminhos relativos à publicação: js/demo/ → ../../server/src/
import { MockServiceLayer } from '../../server/src/b1/mock.js';
import { demoSeed } from '../../server/src/b1/seed.js';
import { montarApresentacao, garantirApresentacao } from '../../server/src/b1/apresentacao.js';
import { createServices } from '../../server/src/services/index.js';
import { PROFILES, permsOf } from '../../server/src/auth/permissions.js';
import { HttpError, badRequest, forbidden, uid } from '../../server/src/lib/util.js';
import authRoutes from '../../server/src/routes/auth.js';
import cadastroRoutes from '../../server/src/routes/cadastros.js';
import operacaoRoutes from '../../server/src/routes/operacao.js';
import faturamentoRoutes from '../../server/src/routes/faturamento.js';
import adminRoutes from '../../server/src/routes/admin.js';
import posvendaRoutes from '../../server/src/routes/posvenda.js';
import integracaoRoutes from '../../server/src/routes/integracao.js';
import portalRoutes from '../../server/src/routes/portal.js';
import campoRoutes from '../../server/src/routes/campo.js';
import gestaoRoutes from '../../server/src/routes/gestao.js';
import configRoutes from '../../server/src/routes/config.js';
import varejoRoutes from '../../server/src/routes/varejo.js';
import conexaoRoutes from '../../server/src/routes/conexao.js';
import { createConexaoDemo } from './conexao-demo.js';

const DEMO_PASSWORD = 'Demo2026senha';
const K = { keys: 'aster-rental-demo-apikeys', pos: 'aster-rental-demo-posicoes', b1: 'aster-rental-demo-b1', users: 'aster-rental-demo-users', audit: 'aster-rental-demo-audit', session: 'aster-rental-demo-sessions', token: 'aster-rental-demo-token' };

const ls = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* armazenamento indisponível: segue só em memória */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignora */
    }
  },
};

// Hash simples só para a demonstração (os dados ficam apenas neste navegador).
const hash = (s) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `d1$${(4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)}`;
};

function validatePassword(p) {
  if (typeof p !== 'string' || p.length < 10) throw badRequest('A senha precisa ter pelo menos 10 caracteres.');
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) throw badRequest('A senha precisa ter letras e números.');
}

/** Mesma interface do AuthService do servidor. */
class BrowserAuth {
  constructor() {
    this.users = ls.get(K.users) || [];
    this.sessions = new Map(Object.entries(ls.get(K.session) || {}));
    // Usuários da demonstração: administrador, funcionário de campo (leituras e horas no celular) e técnico (só as próprias OS).
    for (const [login, name, profile] of [['admin', 'Administrador', 'administrador'], ['leiturista', 'Antônio Carlos (campo)', 'leiturista'], ['tecnico', 'Rafael Moreira', 'tecnico'], ['balcao', 'Bianca (balcão Confins)', 'balcao']]) {
      if (!this.users.some((u) => u.login === login)) this.createUser({ login, name, password: DEMO_PASSWORD, profile });
    }
  }
  save() {
    ls.set(K.users, this.users);
  }
  publicUser(u) {
    return { id: u.id, login: u.login, name: u.name, email: u.email || '', profile: u.profile, profileName: PROFILES[u.profile]?.name || u.profile,
      b1User: u.b1_user || '', branches: u.branches || [], active: !!u.active, perms: [...permsOf(u.profile)] };
  }
  createUser({ login, name, email = '', password, profile, b1User = '', branches = [] }) {
    if (!/^[a-z0-9._-]{3,40}$/i.test(login || '')) throw badRequest('Login inválido (3 a 40 letras, números, ponto, hífen ou sublinhado).');
    if (!name) throw badRequest('Informe o nome.');
    if (!PROFILES[profile]) throw badRequest('Perfil inválido.');
    validatePassword(password);
    if (this.users.some((u) => u.login.toLowerCase() === login.toLowerCase())) throw badRequest('Já existe um usuário com este login.');
    const u = { id: (this.users.reduce((m, x) => Math.max(m, x.id), 0) || 0) + 1, login, name, email, password_hash: hash(password), profile, b1_user: b1User,
      branches: branches.map(Number).filter(Boolean), active: 1, failed: 0, locked_until: null };
    this.users.push(u);
    this.save();
    return this.publicUser(u);
  }
  updateUser(id, { name, email, profile, b1User, branches, active, password }) {
    const u = this.users.find((x) => x.id === Number(id));
    if (!u) throw new HttpError(404, 'Usuário não encontrado.');
    if (profile && !PROFILES[profile]) throw badRequest('Perfil inválido.');
    if (password) validatePassword(password);
    Object.assign(u, { name: name ?? u.name, email: email ?? u.email, profile: profile ?? u.profile, b1_user: b1User ?? u.b1_user,
      branches: branches ? branches.map(Number).filter(Boolean) : u.branches, active: active == null ? u.active : active ? 1 : 0 });
    if (password) Object.assign(u, { password_hash: hash(password), failed: 0, locked_until: null });
    this.save();
    return this.publicUser(u);
  }
  getUser(id) {
    const u = this.users.find((x) => x.id === Number(id));
    return u ? this.publicUser(u) : null;
  }
  listUsers() {
    return [...this.users].sort((a, b) => a.name.localeCompare(b.name)).map((u) => this.publicUser(u));
  }
  verifyPassword(id, password) {
    const u = this.users.find((x) => x.id === Number(id));
    if (!u || u.password_hash !== hash(String(password || ''))) throw badRequest('Senha atual incorreta.');
  }
  login(login, password) {
    const u = this.users.find((x) => x.login.toLowerCase() === String(login || '').toLowerCase());
    if (!u || !u.active) throw new HttpError(401, 'Login ou senha inválidos.');
    if (u.locked_until && u.locked_until > Date.now()) throw new HttpError(429, 'Usuário bloqueado temporariamente por tentativas erradas. Tente mais tarde.');
    if (u.password_hash !== hash(String(password || ''))) {
      u.failed = (u.failed || 0) + 1;
      if (u.failed >= 5) Object.assign(u, { failed: 0, locked_until: Date.now() + 15 * 60000 });
      this.save();
      throw new HttpError(401, 'Login ou senha inválidos.');
    }
    Object.assign(u, { failed: 0, locked_until: null });
    this.save();
    const token = uid() + uid();
    this.sessions.set(token, { id: u.id, seen: Date.now() });
    this.saveSessions();
    return { token, user: this.publicUser(u) };
  }
  /* chaves de API (na demonstração ficam neste navegador) */
  createApiKey({ nome, perfil = 'integracao' }, by) {
    nome = String(nome || '').trim().slice(0, 60);
    if (!nome) throw badRequest('Dê um nome à chave (ex.: Salesforce).');
    if (!PROFILES[perfil]) throw badRequest('Perfil inválido.');
    const prefixo = uid().replace(/[^0-9a-f]/g, '').padEnd(8, '0').slice(0, 8);
    const chave = `ak_${prefixo}_${uid()}${uid()}`.replace(/[^A-Za-z0-9_-]/g, '');
    const l = ls.get(K.keys) || [];
    l.unshift({ id: hash(chave), prefixo, nome, perfil, criada_por: by, criada_em: new Date().toISOString(), ultimo_uso: null, ativa: true });
    ls.set(K.keys, l);
    return { chave, prefixo, nome, perfil };
  }
  listApiKeys() {
    return (ls.get(K.keys) || []).map(({ id: _i, ...k }) => k);
  }
  revokeApiKey(prefixo) {
    const l = ls.get(K.keys) || [];
    const k = l.find((x) => x.prefixo === prefixo);
    if (!k) throw badRequest('Chave não encontrada.');
    k.ativa = false;
    ls.set(K.keys, l);
  }
  apiKeyUser(chave) {
    const k = (ls.get(K.keys) || []).find((x) => x.ativa && x.id === hash(String(chave || '')));
    return k ? { id: 0, login: `api:${k.nome}`, name: `API ${k.nome}`, email: '', profile: k.perfil, profileName: PROFILES[k.perfil]?.name, b1User: '', branches: [],
      active: true, perms: [...permsOf(k.perfil)], api: true } : null;
  }
  session(token) {
    const s = token && this.sessions.get(token);
    if (!s) return null;
    if (Date.now() - s.seen > 30 * 60000) {
      this.sessions.delete(token);
      return null;
    }
    s.seen = Date.now();
    const u = this.users.find((x) => x.id === s.id);
    return u && u.active ? this.publicUser(u) : null;
  }
  logout(token) {
    this.sessions.delete(token);
    this.saveSessions();
  }
  saveSessions() {
    ls.set(K.session, Object.fromEntries(this.sessions));
  }
}

function createAudit() {
  const rows = ls.get(K.audit) || [];
  const clean = (v) => (v == null ? null : JSON.stringify(v, (k, val) => (['U_Assinatura', 'password'].includes(k) ? '[omitido]' : val)));
  return {
    record(req, { action, entity, id, before, after }) {
      rows.unshift({ id: (rows[0]?.id || 0) + 1, at: new Date().toISOString(), user_login: req?.user?.login || 'sistema', action, entity,
        entity_id: id == null ? null : String(id), before_json: clean(before), after_json: clean(after), ip: 'navegador', request_id: req?.id || '' });
      rows.length = Math.min(rows.length, 1500);
      ls.set(K.audit, rows);
    },
    list({ entity, id, user, limit = 200 } = {}) {
      return rows.filter((r) => (!entity || r.entity === entity) && (!id || r.entity_id === String(id)) && (!user || r.user_login === user)).slice(0, Number(limit) || 200);
    },
  };
}

function createJobs() {
  const jobs = new Map();
  return {
    start(type, { createdBy, payload, total = 0 }, worker) {
      const id = uid();
      const j = { id, type, status: 'running', payload: payload || {}, progress: 0, total, result: [], created_by: createdBy || '' };
      jobs.set(id, j);
      setTimeout(async () => {
        try {
          await worker((item) => {
            j.result.push(item);
            j.progress = j.result.length;
          });
          j.status = 'done';
        } catch (e) {
          j.result.push({ ok: false, message: e.message });
          j.status = 'failed';
        }
      }, 0);
      return id;
    },
    get: (id) => (jobs.has(id) ? structuredClone(jobs.get(id)) : null),
  };
}

/** Roteador no formato do Fastify, para registrar os mesmos módulos de rotas do servidor. */
function createRouter() {
  const routes = [];
  const add = (method) => (path, a, b) => {
    const [opts, handler] = b ? [a, b] : [{}, a];
    const keys = [];
    const re = new RegExp(`^${path.replace(/:([A-Za-z]+)/g, (_, k) => {
      keys.push(k);
      return '([^/]+)';
    })}$`);
    routes.push({ method, re, keys, opts, handler });
  };
  const app = {
    get: add('GET'),
    post: add('POST'),
    put: add('PUT'),
    can: (...perms) => async (req) => {
      if (!perms.some((p) => req.user?.perms.includes(p))) throw forbidden();
    },
  };
  return { app, routes };
}

/** Posições dos técnicos no navegador (no servidor ficam no SQLite), com a mesma interface. */
function createPosicoesNavegador() {
  const all = () => ls.get(K.pos) || [];
  return {
    registrar({ login, tecnico = '', lat, lon, precisao = null, os = null, origem = '', at = new Date().toISOString() }) {
      const l = all();
      l.push({ id: (l.at(-1)?.id || 0) + 1, at, login, tecnico, lat: Number(lat), lon: Number(lon), precisao, os, origem });
      ls.set(K.pos, l.slice(-2000));
    },
    ultimas() {
      const m = {};
      for (const p of all()) if (p.tecnico) m[p.tecnico] = p;
      return Object.values(m);
    },
    doDia: (tecnico, data) => all().filter((p) => p.tecnico === tecnico && p.at.slice(0, 10) === data),
    limpar(dias) {
      const lim = new Date(Date.now() - Number(dias) * 864e5).toISOString().slice(0, 10);
      const l = all();
      const k = l.filter((p) => p.at.slice(0, 10) >= lim);
      ls.set(K.pos, k);
      return l.length - k.length;
    },
  };
}

export async function createDemoBackend() {
  const cfg = { session: { cookieName: 'ar_sid', secure: false, maxHours: 12 }, b1: { mode: 'mock', company: 'demonstração' } };
  const sl = new MockServiceLayer({ seed: demoSeed, storage: { load: () => ls.get(K.b1), save: (db) => ls.set(K.b1, db) } });
  const auth = new BrowserAuth();
  const audit = createAudit();
  const jobs = createJobs();
  const idemMap = new Map();
  const idem = { get: (k, u) => idemMap.get(`${u}|${k}`), save: (k, u, status, response) => idemMap.set(`${u}|${k}`, { status, response }) };
  const posicoes = createPosicoesNavegador();
  const montarDemo = () => montarApresentacao(sl, { posicoes });
  await garantirApresentacao(sl, { posicoes }); // dados guardados de um pacote anterior são recriados
  const deps = { cfg, auth, audit, jobs, sl, idem, montarDemo, conexao: createConexaoDemo(), ...createServices({ sl, audit, jobs, posicoes }) };

  const { app, routes } = createRouter();
  for (const r of [authRoutes, cadastroRoutes, operacaoRoutes, faturamentoRoutes, adminRoutes, posvendaRoutes, integracaoRoutes, portalRoutes, campoRoutes, gestaoRoutes, configRoutes, varejoRoutes, conexaoRoutes]) await r(app, { deps });
  app.get('/health', async () => ({ ok: true, b1Mode: 'mock', version: 'demo' }));
  const PUBLIC = new Set(['/auth/login', '/health']);
  let token = ls.get(K.token);

  /** Atende uma chamada da tela como se fosse a API do servidor. */
  return async function handle(method, url, body, headers = {}) {
    const [path, q = ''] = url.split('?');
    const route = routes.find((r) => r.method === method && r.re.test(path));
    if (!route) return { status: 404, body: { error: 'Rota não encontrada.' } };
    const m = route.re.exec(path);
    const req = {
      method, url, id: uid(), ip: 'navegador', params: Object.fromEntries(route.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])),
      query: Object.fromEntries(new URLSearchParams(q)), body: body ? structuredClone(body) : {},
      headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])), cookies: { ar_sid: token },
    };
    const reply = {
      statusCode: 200, payload: undefined, sent: false,
      status(c) { this.statusCode = c; return this; },
      send(v) { this.payload = v; this.sent = true; return this; },
      header() { return this; },
      setCookie(_n, v) { token = v; ls.set(K.token, v); return this; },
      clearCookie() { token = null; ls.del(K.token); return this; },
    };
    try {
      const bearer = /^Bearer\s+(ak_\S+)$/.exec(req.headers.authorization || '');
      if (bearer) {
        req.user = auth.apiKeyUser(bearer[1]);
        if (!req.user) throw new HttpError(401, 'Chave de API inválida ou revogada.');
      } else if (!PUBLIC.has(path) && !path.startsWith('/public/')) {
        req.user = auth.session(token);
        if (!req.user) throw new HttpError(401, 'Sessão expirada. Entre novamente.');
      }
      if (path === '/auth/login' && (typeof req.body.login !== 'string' || typeof req.body.password !== 'string')) throw badRequest('Dados inválidos.');
      await deps.config.exigirModulo(path);
      const pre = route.opts.preHandler;
      for (const h of Array.isArray(pre) ? pre : pre ? [pre] : []) await h(req, reply);
      const out = await route.handler(req, reply);
      const payload = reply.sent ? reply.payload : out;
      return { status: reply.statusCode, body: payload === undefined ? null : structuredClone(payload) };
    } catch (e) {
      const status = e.statusCode || 500;
      if (status >= 500) console.error(e);
      return { status, body: { error: status >= 500 && !e.b1Code ? 'Erro interno na demonstração.' : e.message, requestId: req.id } };
    }
  };
}

export function resetDemoStorage() {
  Object.values(K).forEach((k) => ls.del(k));
}
