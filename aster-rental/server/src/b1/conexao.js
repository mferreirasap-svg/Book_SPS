// Conexão com o SAP B1 configurada pela tela (Integração SAP B1 › Conexão), sem editar arquivo nem reiniciar.
// - Guarda endereço do Service Layer, base, usuário, certificado e a senha cifrada (AES-256-GCM) no banco interno.
// - Testa a conexão passo a passo, com a causa provável de cada falha.
// - Troca em execução entre demonstração (simulado) e SAP B1 real.
// Precedência: o que foi salvo pela tela vale sobre o .env; com B1_CONEXAO_PELA_TELA=false só o .env vale.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Agent, fetch } from 'undici';
import { ServiceLayerClient } from './serviceLayer.js';
import { B1NaoConfigurado } from './comutador.js';
import { createB1Client } from './index.js';
import { SCHEMA } from './schema.js';
import { badRequest, forbidden } from '../lib/util.js';

/* ---------------- chave de cifra da senha ---------------- */

function chaveDe(cfg) {
  if (process.env.APP_SECRET_KEY) return createHash('sha256').update(process.env.APP_SECRET_KEY).digest();
  if (!cfg.dbFile || cfg.dbFile === ':memory:') return (chaveDe.mem ??= randomBytes(32));
  const arq = join(dirname(cfg.dbFile), '.chave-aster');
  if (!existsSync(arq)) {
    mkdirSync(dirname(arq), { recursive: true });
    writeFileSync(arq, randomBytes(32).toString('base64'), { mode: 0o600 });
    try {
      chmodSync(arq, 0o600);
    } catch {
      /* Windows */
    }
  }
  return Buffer.from(readFileSync(arq, 'utf8').trim(), 'base64');
}

const cifrar = (chave, texto) => {
  if (!texto) return '';
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const dado = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${dado.toString('base64')}`;
};
const decifrar = (chave, guardado) => {
  if (!guardado) return '';
  const [v, iv, tag, dado] = String(guardado).split(':');
  if (v !== 'v1') return '';
  try {
    const d = createDecipheriv('aes-256-gcm', chave, Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(dado, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null; // chave trocada: a senha precisa ser informada de novo
  }
};

/* ---------------- leitura das falhas ---------------- */

const CERT = /CERT|certificate|self[- ]signed|UNABLE_TO_VERIFY|ALTNAME/i;
function causa(e) {
  const c = e?.cause?.code || e?.code || '';
  const m = `${c} ${e?.cause?.message || ''} ${e?.message || ''}`;
  if (/bad port/i.test(m)) return 'Porta não permitida no endereço. O Service Layer costuma usar 50000 (HTTPS).';
  if (/ENOTFOUND|EAI_AGAIN/.test(m)) return 'O nome do servidor não foi encontrado (DNS). Confira o endereço ou use o IP.';
  if (/ECONNREFUSED/.test(m)) return 'O servidor recusou a conexão: o Service Layer não está rodando nessa porta (padrão HTTPS 50000) ou um firewall bloqueia.';
  if (/ETIMEDOUT|CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|aborted|timeout/i.test(m)) return 'Sem resposta no tempo limite: rede, VPN ou firewall entre o servidor do Áster e o do B1.';
  if (/ECONNRESET|EPROTO|wrong version number|packet length/i.test(m)) return 'A conexão caiu na negociação: confira se o endereço é https:// e a porta é a do Service Layer.';
  if (/CERT_HAS_EXPIRED/.test(m)) return 'O certificado do Service Layer está vencido.';
  if (CERT.test(m)) return 'O certificado do Service Layer não é reconhecido (comum em certificado interno). Cole o certificado da autoridade (CA) ou, só em homologação, desmarque "Verificar certificado".';
  return e?.message || String(e);
}
function causaLogin(status, texto) {
  let msg = texto;
  try {
    const j = JSON.parse(texto);
    msg = j?.error?.message?.value || j?.error?.message || texto;
  } catch {
    /* texto */
  }
  msg = String(msg || `HTTP ${status}`);
  if (/database|company|CompanyDB|-1102|10000001[0-9]/i.test(msg) && !/password|credential/i.test(msg)) return `Base da empresa não encontrada ou sem acesso: confira o nome técnico (ex.: SBO_EMPRESA). Resposta do B1: ${msg}`;
  if (/password|credential|user name|-304|logon|login/i.test(msg)) return `Usuário ou senha do B1 recusados (o usuário precisa existir no B1 e ter licença). Resposta do B1: ${msg}`;
  if (/licen/i.test(msg)) return `Sem licença disponível para o usuário. Resposta do B1: ${msg}`;
  if (status === 404) return 'Endereço respondeu, mas não é o Service Layer: o caminho deve terminar em /b1s/v1 (ou /b1s/v2).';
  return `O B1 recusou o login: ${msg}`;
}

/* ---------------- serviço ---------------- */

export function createConexaoService({ db, cfg, comutador, audit, log = console, prepararDemo = null }) {
  const chave = chaveDe(cfg);
  const pelaTela = !['0', 'false', 'nao', 'não', 'no'].includes(String(process.env.B1_CONEXAO_PELA_TELA ?? 'true').toLowerCase());
  let mock = comutador.modo === 'mock' ? comutador.cliente : null;

  const linha = () => db.prepare('SELECT * FROM b1_conexao WHERE id = 1').get();
  const daLinha = (r) => ({ url: r.url, company: r.empresa, user: r.usuario, password: decifrar(chave, r.senha), ca: r.ca_pem || '', rejectUnauthorized: Boolean(r.tls_verificar),
    poolSize: r.sessoes, timeoutMs: r.tempo_limite_s * 1000 });
  /** Configuração em vigor para o Service Layer e de onde veio. */
  function vigente() {
    const r = pelaTela ? linha() : null;
    if (r) return { origem: 'tela', modo: r.modo, sl: daLinha(r), linha: r };
    const b = cfg.b1;
    return { origem: process.env.B1_MODE || b.url ? 'ambiente' : 'padrão', modo: b.mode, sl: { url: b.url, company: b.company, user: b.user, password: b.password, ca: '', caFile: b.caFile,
      rejectUnauthorized: b.rejectUnauthorized, poolSize: b.poolSize, timeoutMs: b.timeoutMs } };
  }
  const faltando = (sl) => ['url', 'company', 'user', 'password'].filter((k) => !sl[k]);

  function clienteMock() {
    if (!mock) {
      mock = createB1Client({ ...cfg.b1, mode: 'mock' }, log);
      // primeira vez no modo demonstração: monta os dados de apresentação em segundo plano
      if (prepararDemo) Promise.resolve(prepararDemo(mock)).catch((e) => log.warn?.({ msg: 'dados de demonstração', err: e.message }));
    }
    return mock;
  }
  function aplicar(modo, sl) {
    let cliente;
    let efetivo = modo;
    if (modo === 'mock') cliente = clienteMock();
    else if (modo === 'servicelayer' && !faltando(sl).length) cliente = new ServiceLayerClient({ ...sl, mode: 'servicelayer' }, log);
    else {
      efetivo = 'nenhum';
      cliente = new B1NaoConfigurado(sl.password === null ? 'a senha salva não pôde ser lida; informe de novo' : faltando(sl).length ? `faltam: ${faltando(sl).join(', ')}` : '');
    }
    const antigo = comutador.trocar(cliente, efetivo);
    if (antigo && antigo !== cliente && antigo !== mock && typeof antigo.fechar === 'function') antigo.fechar().catch(() => {});
    cfg.b1.mode = efetivo;
    cfg.b1.company = efetivo === 'servicelayer' ? sl.company : '';
    cfg.b1.url = efetivo === 'servicelayer' ? sl.url : '';
    return efetivo;
  }

  /** No início do servidor: usa o que foi salvo pela tela (se houver) ou o .env. */
  function iniciar() {
    const v = vigente();
    if (v.modo === 'mock' && cfg.production) return aplicar('nenhum', v.sl);
    if (v.modo === 'mock' && comutador.modo === 'mock') return 'mock'; // o simulado já foi criado na subida
    return aplicar(v.modo, v.sl);
  }

  function estado() {
    const v = vigente();
    let teste = null;
    try {
      teste = v.linha?.ultimo_teste ? JSON.parse(v.linha.ultimo_teste) : null;
    } catch {
      teste = null;
    }
    return {
      modo: comutador.modo, origem: v.origem, pelaTela, producao: cfg.production, demoPermitida: !cfg.production,
      conexao: { url: v.sl.url || '', empresa: v.sl.company || '', usuario: v.sl.user || '', temSenha: Boolean(v.sl.password), senhaIlegivel: v.sl.password === null,
        tlsVerificar: v.sl.rejectUnauthorized !== false, temCertificado: Boolean(v.sl.ca || v.sl.caFile), sessoes: v.sl.poolSize || 4, tempoLimiteS: Math.round((v.sl.timeoutMs || 60000) / 1000) },
      ultimoTeste: teste, alteradoPor: v.linha?.alterado_por || '', alteradoEm: v.linha?.alterado_em || '',
    };
  }

  /** Normaliza o que veio da tela; senha vazia mantém a salva. */
  function ler(dados = {}) {
    const atual = vigente().sl;
    let url = String(dados.url ?? atual.url ?? '').trim().replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
    if (url && !/\/b1s\/v[12]$/i.test(url)) url += '/b1s/v1';
    if (url) {
      try {
        new URL(url);
      } catch {
        throw badRequest('Endereço do Service Layer inválido. Exemplo: https://servidor-b1:50000/b1s/v1');
      }
    }
    const ca = dados.certificado === undefined ? atual.ca || '' : String(dados.certificado || '').trim();
    if (ca && !/-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----/.test(ca)) throw badRequest('O certificado deve estar no formato PEM (começa com -----BEGIN CERTIFICATE-----).');
    const sessoes = Math.min(Math.max(Number(dados.sessoes ?? atual.poolSize ?? 4) || 4, 1), 16);
    const tempo = Math.min(Math.max(Number(dados.tempoLimiteS ?? (atual.timeoutMs || 60000) / 1000) || 60, 5), 300);
    return {
      url, company: String(dados.empresa ?? atual.company ?? '').trim().slice(0, 100), user: String(dados.usuario ?? atual.user ?? '').trim().slice(0, 100),
      password: dados.senha ? String(dados.senha) : atual.password, ca, caFile: dados.certificado === undefined ? atual.caFile : '',
      rejectUnauthorized: dados.tlsVerificar === undefined ? atual.rejectUnauthorized !== false : Boolean(dados.tlsVerificar), poolSize: sessoes, timeoutMs: tempo * 1000,
    };
  }

  /** Testa passo a passo, sem gravar nada no B1. */
  async function testar(req, dados) {
    const sl = ler(dados);
    const falta = faltando(sl);
    const passos = [];
    const ok = (passo, detalhe, ms) => passos.push({ passo, ok: true, detalhe, ms });
    const falha = (passo, detalhe) => passos.push({ passo, ok: false, detalhe });
    const fim = () => {
      const r = { ok: passos.every((p) => p.ok), em: new Date().toISOString(), por: req.user?.login || '', url: sl.url, empresa: sl.company, passos };
      if (linha()) db.prepare('UPDATE b1_conexao SET ultimo_teste = ? WHERE id = 1').run(JSON.stringify(r));
      audit.record(req, { action: 'testar_conexao_b1', entity: 'b1', after: { ok: r.ok, url: sl.url, empresa: sl.company, usuario: sl.user } });
      return r;
    };
    if (falta.length) {
      falha('Dados da conexão', `Preencha: ${falta.map((k) => ({ url: 'endereço do Service Layer', company: 'base da empresa', user: 'usuário', password: 'senha' })[k]).join(', ')}.`);
      return fim();
    }
    if (/^http:/i.test(sl.url)) ok('Endereço', 'Atenção: http:// sem criptografia. Em produção use https://.');
    const base = `${sl.url}/`;
    const ag = new Agent({ connect: { rejectUnauthorized: sl.rejectUnauthorized, ca: sl.ca || (sl.caFile ? readFileSync(sl.caFile) : undefined), timeout: Math.min(sl.timeoutMs, 15000) },
      headersTimeout: Math.min(sl.timeoutMs, 30000), bodyTimeout: Math.min(sl.timeoutMs, 30000) });
    let cookie = '';
    const chamar = async (metodo, caminho, corpo) => {
      const t0 = Date.now();
      const r = await fetch(base + caminho, { method: metodo, dispatcher: ag, headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
      return { r, texto: await r.text(), ms: Date.now() - t0 };
    };
    try {
      let login;
      try {
        login = await chamar('POST', 'Login', { CompanyDB: sl.company, UserName: sl.user, Password: sl.password });
      } catch (e) {
        falha('Servidor do Service Layer', causa(e));
        return fim();
      }
      ok('Servidor do Service Layer', `Respondeu em ${login.ms} ms${sl.rejectUnauthorized ? '' : ' (certificado não verificado: use só em homologação)'}.`, login.ms);
      if (!login.r.ok) {
        falha('Login no B1', causaLogin(login.r.status, login.texto));
        return fim();
      }
      cookie = login.r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => /^(B1SESSION|ROUTEID)=/.test(c)).join('; ');
      let info = {};
      try {
        info = JSON.parse(login.texto);
      } catch {
        info = {};
      }
      ok('Login no B1', `Usuário ${sl.user} na base ${sl.company}.${info.Version ? ` Versão do Service Layer ${info.Version}.` : ''}${info.SessionTimeout ? ` Sessão expira após ${info.SessionTimeout} min sem uso.` : ''}`, login.ms);
      const emp = await chamar('POST', 'CompanyService_GetCompanyInfo').catch((e) => ({ erro: e }));
      if (emp.erro || !emp.r.ok) falha('Dados da empresa', emp.erro ? causa(emp.erro) : `Sem acesso (${emp.r.status}).`);
      else {
        const j = JSON.parse(emp.texto || '{}');
        ok('Dados da empresa', `${j.CompanyName || sl.company}${j.Country ? ` · país ${j.Country}` : ''}${j.LocalCurrency ? ` · moeda ${j.LocalCurrency}` : ''}`, emp.ms);
      }
      const leitura = await chamar('GET', 'BusinessPartners?$select=CardCode&$top=1').catch((e) => ({ erro: e }));
      if (leitura.erro || !leitura.r.ok) falha('Leitura de cadastros', leitura.erro ? causa(leitura.erro) : `O usuário não lê parceiros de negócio (${leitura.r.status}). Revise as autorizações dele no B1.`);
      else ok('Leitura de cadastros', 'Lê parceiros de negócio.', leitura.ms);
      const est = await chamar('GET', "UserTablesMD?$select=TableName&$filter=startswith(TableName,'SPS_L')").catch((e) => ({ erro: e }));
      if (est.erro || !est.r.ok) falha('Estruturas do Áster', est.erro ? causa(est.erro) : `Não foi possível ler as tabelas de usuário (${est.r.status}).`);
      else {
        const n = (JSON.parse(est.texto || '{}').value || []).length;
        const total = SCHEMA.tables.length;
        passos.push({ passo: 'Estruturas do Áster', ok: true, aviso: n < total, ms: est.ms,
          detalhe: n >= total ? `As ${total} tabelas do Áster existem.` : `${n} de ${total} tabelas existem. Depois de ativar, use "Criar o que falta no B1" na aba Prontidão.` });
      }
      return fim();
    } finally {
      if (cookie) await chamar('POST', 'Logout').catch(() => {});
      await ag.close().catch(() => {});
    }
  }

  function exigirTela() {
    if (!pelaTela) throw forbidden('A conexão está fixada no arquivo de configuração do servidor (B1_CONEXAO_PELA_TELA=false).');
  }

  function gravar(req, sl, modo) {
    const agora = new Date().toISOString();
    db.prepare(`INSERT INTO b1_conexao (id, modo, url, empresa, usuario, senha, tls_verificar, ca_pem, sessoes, tempo_limite_s, alterado_por, alterado_em)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET modo = excluded.modo, url = excluded.url, empresa = excluded.empresa, usuario = excluded.usuario, senha = excluded.senha,
        tls_verificar = excluded.tls_verificar, ca_pem = excluded.ca_pem, sessoes = excluded.sessoes, tempo_limite_s = excluded.tempo_limite_s,
        alterado_por = excluded.alterado_por, alterado_em = excluded.alterado_em`)
      .run(modo, sl.url, sl.company, sl.user, cifrar(chave, sl.password || ''), sl.rejectUnauthorized ? 1 : 0, sl.ca || '', sl.poolSize, Math.round(sl.timeoutMs / 1000), req.user?.login || '', agora);
  }

  /** Salva os dados; com usar=true passa a operar no SAP B1 real na hora (depois de um teste que precisa passar). */
  async function salvar(req, dados, { usar = false } = {}) {
    exigirTela();
    const sl = ler(dados);
    let teste = null;
    if (usar) {
      teste = await testar(req, dados);
      if (!teste.ok) throw badRequest(`A conexão não passou no teste: ${teste.passos.find((p) => !p.ok)?.detalhe || 'veja os passos'}. Nada foi trocado.`, { teste });
    }
    const modoAntes = comutador.modo;
    const modoSalvo = usar ? 'servicelayer' : linha()?.modo || (comutador.modo === 'nenhum' ? 'servicelayer' : comutador.modo);
    gravar(req, sl, modoSalvo);
    if (teste) db.prepare('UPDATE b1_conexao SET ultimo_teste = ? WHERE id = 1').run(JSON.stringify(teste));
    if (usar || modoSalvo === 'servicelayer') aplicar('servicelayer', sl);
    audit.record(req, { action: usar ? 'usar_conexao_b1' : 'salvar_conexao_b1', entity: 'b1', before: { modo: modoAntes },
      after: { modo: comutador.modo, url: sl.url, empresa: sl.company, usuario: sl.user, tlsVerificar: sl.rejectUnauthorized, certificado: Boolean(sl.ca), senhaAlterada: Boolean(dados.senha) } });
    return estado();
  }

  /** Troca entre demonstração e SAP B1 real (com os dados já salvos). */
  async function usarModo(req, modo) {
    exigirTela();
    if (!['mock', 'servicelayer'].includes(modo)) throw badRequest('Modo inválido.');
    if (modo === 'mock' && cfg.production) throw badRequest('O modo demonstração não é permitido em produção.');
    const v = vigente();
    if (modo === 'servicelayer') {
      const t = await testar(req, {});
      if (!t.ok) throw badRequest(`A conexão salva não passou no teste: ${t.passos.find((p) => !p.ok)?.detalhe}. Continua no modo atual.`, { teste: t });
    }
    const antes = comutador.modo;
    gravar(req, { ...v.sl, password: v.sl.password || '' }, modo);
    aplicar(modo, v.sl);
    audit.record(req, { action: 'trocar_modo_b1', entity: 'b1', before: { modo: antes }, after: { modo: comutador.modo } });
    return estado();
  }

  return { iniciar, estado, testar, salvar, usarModo };
}
