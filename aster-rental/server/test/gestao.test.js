// Versão 7 (pontos da rescisão com a Loc1): gestor/equipe/região, chamado de não cliente, pendência para o mês seguinte,
// reajuste por índice, carteira de faturamento e API de integração com chave.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, client, COMP, HOJE } from './helpers.js';
import { LN } from '../src/b1/schema.js';
import { addDias } from '../src/lib/util.js';

let app;
let b1;
let admin;
before(async () => {
  ({ app, b1 } = await makeApp());
  admin = client(app);
  assert.equal((await admin.login()).status, 200);
});
after(() => app.close());

const proxComp = (c) => (c.slice(4) === '12' ? `${Number(c.slice(0, 4)) + 1}01` : `${c.slice(0, 4)}${String(Number(c.slice(4)) + 1).padStart(2, '0')}`);

test('gestor, equipe e região do contrato vão para o chamado e a OS e servem de filtro', async () => {
  const c = (await admin.get('/api/contracts/1')).body;
  const u = await admin.put('/api/contracts/1', { ...c, U_Gestor: 'admin', U_Equipe: 'Pós-venda Capital', U_Regiao: 'Grande BH' });
  assert.equal(u.status, 200, JSON.stringify(u.body));
  assert.equal(u.body.U_Regiao, 'Grande BH');
  const t = await admin.post('/api/tickets', { cardCode: 'C0001', ativo: 'EQP-0001', tipo: 'MAN', assunto: 'Ruído no braço' });
  assert.equal(t.status, 200, JSON.stringify(t.body));
  assert.equal(t.body.U_Equipe, 'Pós-venda Capital');
  const f = (await admin.get('/api/tickets?regiao=Grande%20BH&situacao=')).body.items;
  assert.ok(f.length && f.every((x) => x.U_Regiao === 'Grande BH'));
  assert.equal((await admin.get('/api/tickets?regiao=Triângulo')).body.items.length, 0);
  const o = await admin.post(`/api/tickets/${t.body.DocEntry}/order`, { tecnico: 'T01', data: HOJE });
  assert.equal(o.status, 200, JSON.stringify(o.body));
  const os = (await admin.get(`/api/orders/${o.body.DocEntry}`)).body;
  assert.equal(os.U_Gestor, 'admin');
  assert.equal((await admin.get('/api/contracts?gestor=admin')).body.items.length, 1);
  const pub = (await admin.get('/api/settings/public')).body;
  assert.ok(pub.REGIOES.includes('Grande BH'));
});

test('chamado de quem não é cliente: pelo site e pela tela; vira lead no SAP', async () => {
  const anon = client(app);
  assert.equal((await anon.post('/api/public/chamado', { assunto: 'Orçamento de gerador' })).status, 400, 'sem empresa');
  const r = await anon.post('/api/public/chamado', { empresa: 'Padaria Pão Quente', contato: 'Sr. José', fone: '(31) 3333-0000', assunto: 'Gerador para evento', descricao: 'Sábado' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.protocolo > 0);
  const t = (await admin.get('/api/tickets?avulsos=1')).body.items.find((x) => x.DocNum === r.body.protocolo);
  assert.ok(t && t.U_CardCode === '' && /não cliente/.test(t.U_CardName));
  assert.equal((await admin.post('/api/tickets', { assunto: 'x' })).status, 400, 'tela interna ainda exige cliente se não marcar avulso');
  const v = await admin.post(`/api/tickets/${t.DocEntry}/customer`, {});
  assert.equal(v.status, 200, JSON.stringify(v.body));
  const bp = b1.db.sets.BusinessPartners.find((x) => x.CardCode === v.body.U_CardCode);
  assert.equal(bp.CardType, 'cLid');
  assert.equal(bp.CardName, 'Padaria Pão Quente');
});

test('pendência de faturamento: o que ficou para o mês seguinte entra na próxima parcela; refaturar desfaz', async () => {
  const c = await admin.post('/api/contracts', { U_CardCode: 'C0004', U_Tipo: 'LOC', U_DtInicio: `${HOJE.slice(0, 8)}01`, U_DtFim: '2030-12-31', U_DiaFat: 10, U_Filial: 1,
    U_ModoFat: 'RAS', [LN]: [{ U_Ativo: 'EQP-0003', U_Regra: 'MENSAL', U_Valor: 9500, U_Franquia: 160, U_VlrExced: 60 }] });
  const id = c.body.DocEntry;
  await admin.post(`/api/contracts/${id}/status`, { status: 'ATV', U_Versao: c.body.U_Versao });
  const itens = (await admin.get('/api/checklist/EQP')).body.itens;
  const e = await admin.post('/api/movements', { tipo: 'ENT', contrato: id, linha: 1, data: `${HOJE.slice(0, 8)}01`, leitura: 3105,
    checklist: Object.fromEntries(itens.map((i) => [i, { r: 'OK' }])), responsavel: 'João' });
  assert.equal(e.status, 200, JSON.stringify(e.body));
  const prev = (await admin.get(`/api/billing/${id}/${COMP}`)).body;
  const total = prev.linhas[0].total;
  const lib = await admin.post('/api/billing/liberar', { comp: COMP, contrato: id, ajustes: [{ linha: 0, tipo: 'ADI', valor: 4000, motivo: 'NEG', obs: 'Combinado com o cliente' }] });
  assert.equal(lib.status, 200, JSON.stringify(lib.body));
  assert.equal(lib.body.liberado, 4000);
  const g = await admin.post('/api/billing/generate-one', { comp: COMP, contrato: id });
  assert.equal(g.status, 200, JSON.stringify(g.body));
  const pend = (await admin.get('/api/billing/pendings?status=ABE')).body.filter((p) => p.U_CtrEntry === id);
  assert.equal(pend.length, 1);
  assert.equal(pend[0].U_Valor, Math.round((total - 4000) * 100) / 100);
  const prox = (await admin.get(`/api/billing/${id}/${proxComp(COMP)}`)).body;
  assert.ok(prox.linhas.some((l) => /^Diferença de/.test(l.desc) && l.total === pend[0].U_Valor), JSON.stringify(prox.linhas.map((l) => l.desc)));
  const parc = b1.db.sets.U_SPS_LFAT.find((x) => x.Code === `${id}-${COMP}`);
  assert.equal((await admin.post(`/api/billing/installment/${parc.Code}/release`)).status, 200);
  assert.equal((await admin.get('/api/billing/pendings?status=ABE')).body.filter((p) => p.U_CtrEntry === id).length, 0, 'refaturar remove a pendência');
});

test('reajuste por índice: contrato no aniversário mostra o acumulado e aplica em todos os valores uma vez', async () => {
  const c = await admin.post('/api/contracts', { U_CardCode: 'C0003', U_Tipo: 'LOC', U_DtInicio: addDias(HOJE, -380), U_DtFim: '2030-12-31', U_DiaFat: 5, U_Filial: 1,
    U_ModoFat: 'RAS', U_Indice: 'IPCA', U_DtBase: addDias(HOJE, -370), [LN]: [{ U_Ativo: 'EQP-0002', U_Regra: 'MENSAL', U_Valor: 10000, U_Diaria: 500, U_Franquia: 200, U_VlrExced: 100 }] });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  await admin.post(`/api/contracts/${c.body.DocEntry}/status`, { status: 'ATV', U_Versao: c.body.U_Versao });
  const p = (await admin.get('/api/readjust/pending')).body.find((x) => x.DocEntry === c.body.DocEntry);
  assert.ok(p && p.vencido && p.pct > 0, JSON.stringify(p));
  const a = await admin.post(`/api/readjust/${c.body.DocEntry}/apply`, {});
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const depois = (await admin.get(`/api/contracts/${c.body.DocEntry}`)).body[LN][0];
  assert.equal(depois.U_Valor, Math.round(10000 * (1 + p.pct / 100) * 100) / 100);
  assert.ok(depois.U_VlrExced > 100);
  assert.equal((await admin.post(`/api/readjust/${c.body.DocEntry}/apply`, {})).status, 400, 'próximo só daqui a um ano');
  assert.equal((await admin.get(`/api/readjust/history?ctr=${c.body.DocEntry}`)).body.length, 1);
});

test('carteira: previsão por mês e saldo a faturar até o fim da vigência', async () => {
  const r = await admin.get('/api/billing/forecast?meses=6');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.comps.length, 6);
  assert.ok(r.body.linhas.length > 0 && r.body.saldo > 0);
  const l = r.body.linhas.find((x) => x.DocEntry === 1);
  assert.ok(l && l.variavel, 'contrato com franquia é marcado como variável');
});

test('API de integração: chave cria contrato pelo código do Salesforce (idempotente), recebe telemetria e pode ser revogada', async () => {
  const k = await admin.post('/api/admin/api-keys', { nome: 'Salesforce' });
  assert.equal(k.status, 200, JSON.stringify(k.body));
  assert.match(k.body.chave, /^ak_[0-9a-f]{8}_/);
  const api = (method, url, payload) => app.inject({ method, url, payload, headers: { authorization: `Bearer ${k.body.chave}` } });
  const corpo = { U_ExtId: 'OPP-0001', U_CardCode: 'C0005', U_Tipo: 'LOC', U_DtInicio: HOJE, U_DtFim: '2030-12-31', U_DiaFat: 10, U_Filial: 1, U_ModoFat: 'RAS',
    [LN]: [{ U_Familia: 'PLAT', U_Regra: 'MENSAL', U_Valor: 5200, U_ItemCode: 'SLOC001' }] };
  const r1 = await api('POST', '/api/integration/api/contracts', corpo);
  assert.equal(r1.statusCode, 200, r1.body);
  assert.equal(r1.json().criado, true);
  const r2 = await api('POST', '/api/integration/api/contracts', { ...corpo, U_Obra: 'Feira' });
  assert.equal(r2.json().DocEntry, r1.json().DocEntry, 'mesmo código do Salesforce não duplica');
  assert.equal((await api('GET', '/api/integration/api/contracts/OPP-0001')).json().U_Obra, 'Feira');
  const med = b1.db.sets.SPSLATV.find((a) => a.Code === 'EQP-0004').U_Medidor;
  const t = await api('POST', '/api/integration/api/readings', { leituras: [{ ativo: 'EQP-0004', leitura: med + 12, data: HOJE }, { ativo: 'XX', leitura: 1 }] });
  assert.equal(t.statusCode, 200, t.body);
  assert.deepEqual(t.json().map((x) => x.ok), [true, false]);
  assert.equal((await api('POST', '/api/admin/users', {})).statusCode, 403, 'a chave não administra');
  assert.equal((await admin.post(`/api/admin/api-keys/${k.body.prefixo}/revoke`)).status, 200);
  assert.equal((await api('GET', '/api/integration/api/contracts/OPP-0001')).statusCode, 401);
  assert.ok((await admin.get('/api/admin/api-keys')).body.every((x) => !('id' in x)));
});
