// Montagem da aplicação: segurança, sessão, rotas da API e arquivos da tela.
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

import { openDb } from './db.js';
import { AuthService } from './auth/service.js';
import { createAudit } from './lib/audit.js';
import { createJobs } from './lib/jobs.js';
import { HttpError, forbidden } from './lib/util.js';
import { createB1Client } from './b1/index.js';
import { criarComutador, B1NaoConfigurado } from './b1/comutador.js';
import { createConexaoService } from './b1/conexao.js';
import conexaoRoutes from './routes/conexao.js';
import { montarApresentacao, garantirApresentacao } from './b1/apresentacao.js';
import { createServices } from './services/index.js';
import authRoutes from './routes/auth.js';
import cadastroRoutes from './routes/cadastros.js';
import operacaoRoutes from './routes/operacao.js';
import faturamentoRoutes from './routes/faturamento.js';
import adminRoutes from './routes/admin.js';
import posvendaRoutes from './routes/posvenda.js';
import integracaoRoutes from './routes/integracao.js';
import portalRoutes from './routes/portal.js';
import campoRoutes from './routes/campo.js';
import gestaoRoutes from './routes/gestao.js';
import configRoutes from './routes/config.js';
import varejoRoutes from './routes/varejo.js';
import { createPosicoes } from './lib/posicoes.js';

const here = dirname(fileURLToPath(import.meta.url));
const WEB_DIR = join(here, '..', '..', 'web');
const PUBLIC = new Set(['/api/auth/login', '/api/health']);

export async function buildApp(cfg, { b1Client, db: dbOverride } = {}) {
  const app = Fastify({
    logger: { level: cfg.logLevel, redact: ['req.headers.cookie', 'req.headers.authorization', 'body.password'] },
    trustProxy: true,
    bodyLimit: 2 * 1024 * 1024,
    genReqId: (req) => req.headers['x-request-id'] || randomUUID(),
  });

  const db = dbOverride || openDb(cfg.dbFile);
  const auth = new AuthService(db, cfg);
  auth.ensureAdmin(app.log);
  const audit = createAudit(db);
  const jobs = createJobs(db, app.log);
  // Cliente do B1 trocável em execução (Integração SAP B1 › Conexão): demonstração, SAP B1 real ou não configurado.
  const inicial = b1Client || (cfg.b1.mode === 'mock' ? createB1Client(cfg.b1, app.log) : new B1NaoConfigurado());
  const sl = criarComutador(inicial, b1Client || cfg.b1.mode === 'mock' ? 'mock' : 'nenhum');
  const posicoes = createPosicoes(db);
  const services = createServices({ sl, audit, jobs, posicoes });
  const idem = {
    get: (key, user) => db.prepare('SELECT status, response FROM idempotency WHERE key = ? AND user_login = ?').get(key, user),
    save: (key, user, status, response) =>
      db.prepare('INSERT OR IGNORE INTO idempotency (key, user_login, status, response) VALUES (?, ?, ?, ?)').run(key, user, status, response),
  };
  // Modo simulado: base nova recebe os dados de apresentação (contratos, faturamento e pós-venda com histórico).
  const conexao = createConexaoService({ db, cfg, comutador: sl, audit, log: app.log,
    prepararDemo: !b1Client && cfg.b1.dados !== 'basico' ? (c) => garantirApresentacao(c, { posicoes }) : null });
  if (!b1Client) conexao.iniciar(); // o que foi salvo pela tela vale sobre o .env
  const montarDemo = !b1Client && cfg.b1.dados !== 'basico' ? () => montarApresentacao(sl, { posicoes }) : null;
  if (montarDemo && sl.modo === 'mock') await garantirApresentacao(sl, { posicoes }); // base nova ou de versão anterior: monta os dados de apresentação
  const deps = { cfg, db, auth, audit, jobs, sl, idem, montarDemo, conexao, ...services };
  // Módulo desligado para o cliente: as rotas dele respondem 403 (o menu também esconde).
  app.addHook('preHandler', async (req) => {
    if (req.url.startsWith('/api/')) await services.config.exigirModulo(req.url);
  });
  app.decorate('deps', deps);

  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: cfg.frameAncestors,
        formAction: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
      },
    },
    hsts: cfg.production ? { maxAge: 31536000, includeSubDomains: true } : false,
    crossOriginEmbedderPolicy: false,
  });
  await app.register(rateLimit, { max: cfg.rateLimitMax || 600, timeWindow: '1 minute', allowList: () => !cfg.production && cfg.nodeEnv === 'test' });

  app.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id);
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  });

  // Sessão, proteção contra requisições de outros sites (CSRF) e permissões.
  app.addHook('onRequest', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    // Integrações (Salesforce, telemetria): chave no cabeçalho Authorization. Não usa cookie, então não há risco de CSRF.
    const bearer = /^Bearer\s+(ak_\S+)$/.exec(req.headers.authorization || '');
    if (bearer) {
      const user = auth.apiKeyUser(bearer[1]);
      if (!user) throw new HttpError(401, 'Chave de API inválida ou revogada.');
      req.user = user;
      return;
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (req.headers['x-requested-with'] !== 'aster-rental') throw new HttpError(403, 'Requisição recusada (cabeçalho de origem ausente).');
      const origin = req.headers.origin;
      if (origin) {
        const own = `${req.protocol}://${req.headers.host}`;
        if (origin !== own && !cfg.allowedOrigins.includes(origin)) throw new HttpError(403, 'Origem não permitida.');
      }
    }
    const path = req.url.split('?')[0];
    if (PUBLIC.has(path) || path.startsWith('/api/public/')) return;
    const user = auth.session(req.cookies[cfg.session.cookieName]);
    if (!user) throw new HttpError(401, 'Sessão expirada. Entre novamente.');
    req.user = user;
  });

  app.decorate('can', (...perms) => async (req) => {
    if (!perms.some((p) => req.user?.perms.includes(p))) throw forbidden();
  });

  app.setErrorHandler((err, req, reply) => {
    const status = err.statusCode || 500;
    if (status >= 500) req.log.error({ err, b1Code: err.b1Code, b1Message: err.b1Message }, 'erro interno');
    else if (err.b1Code) req.log.warn({ b1Code: err.b1Code, b1Message: err.b1Message }, 'erro do B1');
    const message = status >= 500 && !(err.b1Code || err.b1Status || err.b1NaoConfigurado) ? 'Erro interno. Informe ao suporte o código da requisição.' : err.validation ? 'Dados inválidos.' : err.message;
    reply.status(status).send({ error: message, requestId: req.id, details: err.details });
  });

  await app.register(authRoutes, { prefix: '/api', deps });
  await app.register(cadastroRoutes, { prefix: '/api', deps });
  await app.register(operacaoRoutes, { prefix: '/api', deps });
  await app.register(faturamentoRoutes, { prefix: '/api', deps });
  await app.register(adminRoutes, { prefix: '/api', deps });
  await app.register(posvendaRoutes, { prefix: '/api', deps });
  await app.register(integracaoRoutes, { prefix: '/api', deps });
  await app.register(portalRoutes, { prefix: '/api', deps });
  await app.register(campoRoutes, { prefix: '/api', deps });
  await app.register(gestaoRoutes, { prefix: '/api', deps });
  await app.register(configRoutes, { prefix: '/api', deps });
  await app.register(varejoRoutes, { prefix: '/api', deps });
  await app.register(conexaoRoutes, { prefix: '/api', deps });

  app.get('/api/health', async () => ({ ok: true, b1Mode: cfg.b1.mode, version: process.env.npm_package_version || '0.1.0' }));

  await app.register(fastifyStatic, { root: WEB_DIR, prefix: '/', index: ['index.html'] });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.status(404).send({ error: 'Rota não encontrada.' });
    return reply.sendFile('index.html');
  });

  app.addHook('onClose', async () => db.close());
  return app;
}
