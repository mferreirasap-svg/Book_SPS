// Rotas da versão 7: gestão do contrato (gestor/equipe/região), reajuste por índice, carteira e previsão de faturamento,
// pendências de faturamento, chamado de não cliente (público) e a API de integração (Salesforce, telemetria) com chave de acesso.
import { CFG_DEFAULTS, SET } from '../b1/schema.js';
import { badRequest, notFound, forbidden } from '../lib/util.js';
import { query, eq } from '../b1/odata.js';

export default async function gestaoRoutes(app, { deps }) {
  const { repos, audit, auth, billing, readjust, contracts, aftersales, operations } = deps;
  const can = app.can;
  const cfg = async () => ({ ...CFG_DEFAULTS, ...(await repos.settings.all()) });

  // Usuários ativos (para escolher o gestor do contrato).
  app.get('/lookup/users', async () => auth.listUsers().filter((u) => u.active).map((u) => ({ login: u.login, name: u.name, profile: u.profileName })));

  /* ---- reajuste ---- */
  app.get('/readjust/indices', { preHandler: can('reajuste.aplicar', 'carteira.ver') }, async () => readjust.indices());
  app.post('/readjust/indices', { preHandler: can('reajuste.aplicar') }, async (req) => readjust.gravarIndice(req, req.body || {}));
  app.get('/readjust/pending', { preHandler: can('reajuste.aplicar', 'carteira.ver') }, async (req) => readjust.pendentes({ dias: req.query.dias }));
  app.post('/readjust/:ctr/apply', { preHandler: can('reajuste.aplicar') }, async (req) => readjust.aplicar(req, Number(req.params.ctr)));
  app.get('/readjust/history', { preHandler: can('contratos.ver') }, async (req) => readjust.historico(req.query.ctr));

  /* ---- carteira e pendências de faturamento ---- */
  app.get('/billing/forecast', { preHandler: can('carteira.ver') }, async (req) => billing.carteira({ meses: req.query.meses, branches: req.user.branches }));
  app.get('/billing/pendings', { preHandler: can('faturamento.ver') }, async (req) => billing.pendencias({ status: req.query.status }));
  app.post('/billing/pendings/:code/cancel', { preHandler: can('faturamento.conferir') }, async (req) => billing.cancelarPendencia(req, req.params.code, req.body?.obs));

  /* ---- chamado de quem não é cliente (formulário público) ---- */
  const tentativas = new Map();
  app.post('/public/chamado', async (req) => {
    if ((await cfg()).CHAMADO_PUBLICO !== 'S') throw forbidden('A abertura de chamado pelo site está desligada.');
    const b = req.body || {};
    if (b.site) return { protocolo: 0 }; // campo isca: robôs preenchem, pessoas não veem
    const ip = String(req.ip || '');
    const agora = Date.now();
    const lista = (tentativas.get(ip) || []).filter((t) => agora - t < 3600000);
    if (lista.length >= 5) throw badRequest('Muitos chamados em pouco tempo. Tente mais tarde ou ligue para a locadora.');
    tentativas.set(ip, [...lista, agora]);
    const r = { id: req.id, ip, user: { login: 'site', name: String(b.contato || 'Site').slice(0, 50), perms: [], branches: [], portal: true } };
    const t = await aftersales.createTicket(r, { avulso: 'S', empresa: b.empresa, cnpj: b.cnpj, contato: b.contato, fone: b.fone, email: b.email,
      tipo: ['MAN', 'DUV', 'PAR', 'REC'].includes(b.tipo) ? b.tipo : 'DUV', prior: 'MED', origem: 'POR', regiao: b.regiao,
      assunto: String(b.assunto || 'Solicitação pelo site').slice(0, 150), descricao: b.descricao, fotos: b.fotos });
    return { protocolo: t.DocNum, prazo: t.U_PrazoResp };
  });

  /* ---- API de integração (chave em Authorization: Bearer ak_...) ---- */
  const exigeApi = async (req) => {
    if (!req.user?.api && !req.user?.perms.includes('admin.api')) throw forbidden('Use uma chave de API (Administração › Chaves de API).');
  };
  const porExtId = async (ext) => (await repos.sl.getAll(query(SET.CTR, { filter: eq('U_ExtId', String(ext)) })))[0] || null;

  /** Cria ou atualiza o contrato pelo código do sistema comercial (ex.: oportunidade do Salesforce). Idempotente pelo U_ExtId. */
  app.post('/integration/api/contracts', { preHandler: [exigeApi, can('contratos.editar')] }, async (req) => {
    const b = req.body || {};
    const ext = String(b.U_ExtId || '').trim();
    if (!ext) throw badRequest('Informe U_ExtId (código da proposta/oportunidade no sistema comercial).');
    const atual = await porExtId(ext);
    let c;
    let criado = false;
    if (!atual) {
      c = await contracts.create(req, { ...b, U_ExtId: ext });
      criado = true;
    } else if (atual.U_Status === 'RAS') {
      c = await contracts.update(req, atual.DocEntry, { ...atual, ...b, U_ExtId: ext }, atual.U_Versao);
    } else c = atual;
    if (b.ativar === true && c.U_Status === 'RAS') c = await contracts.setStatus(req, c.DocEntry, 'ATV', c.U_Versao);
    return { DocEntry: c.DocEntry, DocNum: c.DocNum, U_Status: c.U_Status, U_ExtId: ext, criado, alterado: !criado && atual?.U_Status === 'RAS' };
  });
  app.get('/integration/api/contracts/:ext', { preHandler: [exigeApi, can('contratos.ver')] }, async (req) => {
    const c = await porExtId(req.params.ext);
    if (!c) throw notFound('Contrato');
    return c;
  });
  /** Leituras de telemetria (rastreador/horímetro eletrônico): valem direto, sem conferência. */
  app.post('/integration/api/readings', { preHandler: [exigeApi, can('leituras.registrar')] }, async (req) => {
    const itens = Array.isArray(req.body?.leituras) ? req.body.leituras.slice(0, 2000) : [];
    if (!itens.length) throw badRequest('Envie { leituras: [{ ativo, leitura, data }] }.');
    const out = [];
    for (const x of itens) {
      try {
        out.push({ ok: true, ...(await operations.registerReading(req, { ativo: String(x.ativo || ''), leitura: x.leitura, data: x.data, origem: 'TEL' })) });
      } catch (e) {
        out.push({ ok: false, ativo: x.ativo, message: e.message });
      }
    }
    audit.record(req, { action: 'telemetria', entity: 'leituras', id: String(out.length), after: { ok: out.filter((x) => x.ok).length } });
    return out;
  });
  app.post('/integration/api/tickets', { preHandler: [exigeApi, can('chamados.editar')] }, async (req) => {
    const b = req.body || {};
    return aftersales.createTicket(req, { ...b, avulso: b.cardCode ? 'N' : 'S', origem: b.origem || 'INT' });
  });
}
