// Contratos, movimentações, leituras e multas.
import { notFound, forbidden, badRequest } from '../lib/util.js';

export default async function operacaoRoutes(app, { deps }) {
  const { repos, contracts, movements, operations, aftersales, integ, idem: idemStore } = deps;
  const can = app.can;
  const inBranch = (req, c) => !req.user.branches.length || req.user.branches.includes(Number(c.U_Filial));

  /* ---- contratos ---- */
  app.get('/contracts', { preHandler: can('contratos.ver') }, async (req) =>
    repos.contracts.list({ status: req.query.status, q: req.query.q, branches: req.user.branches, gestor: req.query.gestor, regiao: req.query.regiao, equipe: req.query.equipe }, req.query));

  app.get('/contracts/:id', { preHandler: can('contratos.ver') }, async (req) => {
    const c = await repos.contracts.get(req.params.id);
    if (!c || !inBranch(req, c)) throw notFound('Contrato');
    return c;
  });

  app.get('/contracts/:id/history', { preHandler: can('contratos.ver') }, async (req) => {
    const c = await repos.contracts.get(req.params.id);
    if (!c || !inBranch(req, c)) throw notFound('Contrato');
    const [parcelas, movs, multas, foras] = await Promise.all([
      repos.installments.byContract(c.DocEntry), repos.movements.list({ ctr: c.DocEntry }, { size: 100 }), repos.fines.list({ ctr: c.DocEntry }),
      repos.offPeriods.list({ ctr: c.DocEntry }),
    ]);
    return { parcelas: parcelas.map(({ U_Detalhe, ...p }) => p), movimentos: movs.items, multas, foras };
  });

  app.post('/contracts', { preHandler: can('contratos.editar') }, async (req) => {
    if (req.user.branches.length && !req.user.branches.includes(Number(req.body.U_Filial))) throw forbidden('Filial não liberada para o seu usuário.');
    return contracts.create(req, req.body);
  });

  app.put('/contracts/:id', { preHandler: can('contratos.editar') }, async (req) => {
    const c = await repos.contracts.get(req.params.id);
    if (!c || !inBranch(req, c)) throw notFound('Contrato');
    return contracts.update(req, Number(req.params.id), req.body, req.body.U_Versao);
  });

  app.post('/contracts/:id/status', { preHandler: can('contratos.ativar') }, async (req) => {
    const c = await repos.contracts.get(req.params.id);
    if (!c || !inBranch(req, c)) throw notFound('Contrato');
    return contracts.setStatus(req, Number(req.params.id), req.body.status, req.body.U_Versao);
  });

  /* ---- movimentações (com chave de idempotência, requisito INT-02) ---- */
  app.get('/movements', { preHandler: can('contratos.ver', 'mov.registrar') }, async (req) =>
    repos.movements.list({ ctr: req.query.ctr, ativo: req.query.ativo }, req.query));

  app.get('/movements/:id', { preHandler: can('contratos.ver', 'mov.registrar') }, async (req) => {
    const m = await repos.movements.get(req.params.id);
    if (!m) throw notFound('Movimentação');
    return m;
  });

  app.get('/checklist/:tipo', async (req) => {
    const r = await deps.config.checklistPara({ uso: 'MOV', tipoAtivo: req.params.tipo === 'VEI' ? 'VEI' : 'EQP', familia: String(req.query.familia || '') });
    return { itens: r.itens.map((i) => i.t), fotos: r.itens.filter((i) => i.foto === 'S').map((i) => i.t), checklist: r.nome };
  });

  app.post('/movements', { preHandler: can('mov.registrar') }, async (req, reply) => {
    const idem = String(req.headers['idempotency-key'] || '').slice(0, 100);
    if (idem) {
      const prev = idemStore.get(idem, req.user.login);
      if (prev) return reply.status(prev.status).send(JSON.parse(prev.response));
    }
    const result = await movements.register(req, req.body || {});
    // Documento nativo da remessa/retorno (entrega, devolução ou transferência). Erro fica no monitor para reprocessar.
    result.integracao = await integ.movimento(req, result.DocEntry);
    // Devolução ou substituição com avaria: abre a OS de reparo já ligada ao contrato (base para cobrar o cliente).
    if (req.body?.abrirOS && ['DEV', 'SUB'].includes(result.tipo) && req.user.perms.some((p) => ['os.editar', 'mov.registrar'].includes(p))) {
      try {
        result.os = await aftersales.orderFromReturn(req, result.DocEntry);
      } catch (e) {
        result.avisoOS = `Movimentação registrada, mas a OS de reparo não foi aberta: ${e.message}`;
      }
    }
    if (idem) idemStore.save(idem, req.user.login, 200, JSON.stringify(result));
    return result;
  });

  /* ---- leituras ---- */
  app.get('/readings', { preHandler: can('leituras.ver') }, async (req) => {
    if (!/^\d{6}$/.test(req.query.comp || '')) throw badRequest('Informe a competência (AAAAMM).');
    return repos.readings.list({ comp: req.query.comp, ctr: req.query.ctr });
  });
  app.get('/readings/pending', { preHandler: can('leituras.ver') }, async (req) => {
    const out = [];
    for (const c of await repos.contracts.open({ branches: req.user.branches })) {
      if (!['ATV', 'SUS'].includes(c.U_Status)) continue;
      for (const l of c.SPS_LCT1Collection || []) {
        if (l.U_StatusL !== 'LOC') continue;
        out.push({ DocEntry: c.DocEntry, DocNum: c.DocNum, U_CardName: c.U_CardName, LineId: l.LineId, U_Ativo: l.U_Ativo, U_AtvDesc: l.U_AtvDesc,
          U_Franquia: l.U_Franquia, U_Grupo: l.U_Grupo });
      }
    }
    const assets = Object.fromEntries((await repos.assets.all({ branches: req.user.branches })).map((a) => [a.Code, a]));
    return out.map((x) => ({ ...x, U_Tipo: assets[x.U_Ativo]?.U_Tipo, U_Medidor: assets[x.U_Ativo]?.U_Medidor }));
  });
  // Com PREV_AUTO = S, a leitura que vence uma preventiva já abre a OS (sem técnico; o coordenador agenda).
  const prevAuto = async (req, ativo) => {
    if ((await repos.settings.all()).PREV_AUTO !== 'S') return [];
    return (await aftersales.preventivasVencidas(req, { ativo })).filter((x) => x.ok);
  };
  app.post('/readings', { preHandler: can('leituras.registrar') }, async (req) => {
    const r = await operations.registerReading(req, req.body || {});
    return { ...r, preventivas: await prevAuto(req, r.ativo) };
  });
  app.post('/readings/import', { preHandler: can('leituras.registrar') }, async (req) => {
    const r = await operations.importReadings(req, req.body?.csv, req.body?.comp);
    await prevAuto(req);
    return r;
  });

  /* ---- multas ---- */
  app.get('/fines', { preHandler: can('multas.ver') }, async (req) => repos.fines.list({ status: req.query.status, q: req.query.q }));
  app.get('/fines/lookup', { preHandler: can('multas.ver') }, async (req) => {
    const hit = await operations.contractOnDate(String(req.query.ativo || ''), String(req.query.data || ''));
    if (hit) return { DocEntry: hit.c.DocEntry, DocNum: hit.c.DocNum, U_CardName: hit.c.U_CardName, U_Condutor: hit.l.U_Condutor || '' };
    const rac = await operations.racOnDate(String(req.query.ativo || ''), String(req.query.data || ''), String(req.query.hora || ''));
    const cond = rac ? (rac.SPS_LRA1Collection || []).find((x) => x.U_Principal === 'S') : null;
    return rac ? { varejo: true, DocEntry: rac.DocEntry, DocNum: rac.DocNum, U_CardName: rac.U_CardName, U_Condutor: cond ? `${cond.U_Nome} (CNH ${cond.U_CNH})` : '' } : null;
  });
  app.post('/fines', { preHandler: can('multas.editar') }, async (req) => operations.createFine(req, req.body || {}));
  app.post('/fines/:code/status', { preHandler: can('multas.editar') }, async (req) => operations.setFineStatus(req, req.params.code, req.body?.status));

  /* ---- painel ---- */
  app.get('/dashboard', { preHandler: can('painel.ver') }, async (req) => {
    const d = await operations.dashboard({ branches: req.user.branches });
    if (!req.user.perms.includes('faturamento.ver')) delete d.faturamento; // valores só para quem vê faturamento
    return d;
  });
}
