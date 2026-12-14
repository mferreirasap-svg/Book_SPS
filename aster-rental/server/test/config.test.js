// Produto configurável por cliente: segmento e módulos, bloqueio de rotas, parâmetros validados e checklists por família.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, client } from './helpers.js';

let app;
let b1;
let admin;
before(async () => {
  ({ app, b1 } = await makeApp());
  admin = client(app);
  assert.equal((await admin.login()).status, 200);
});
after(() => app.close());

test('checklist: família vence o tipo de ativo; OS usa o do tipo de OS', async () => {
  const retro = (await admin.get('/api/checklist/EQP?familia=RETRO')).body;
  assert.ok(retro.itens.includes('Caçamba e dentes'), JSON.stringify(retro));
  assert.ok(retro.fotos.includes('Caçamba e dentes'));
  const geral = (await admin.get('/api/checklist/EQP?familia=PLAT')).body;
  assert.ok(geral.itens.includes('Limpeza geral'));
  const vei = (await admin.get('/api/checklist/VEI')).body;
  assert.ok(vei.itens.includes('Documento (CRLV)'));
  const os = (await admin.get('/api/checklists/preview?uso=OS&tipoOS=INT')).body;
  assert.ok(os.itens.some((i) => i.t === 'Liberado para locação'));
  const novo = await admin.post('/api/checklists', { Name: 'Plataforma', U_Uso: 'MOV', U_TipoAtivo: 'EQP', U_Familia: 'PLAT', itens: [{ t: 'Cesto e guarda-corpo', foto: 'S' }, { t: 'Bateria' }] });
  assert.equal(novo.status, 200, JSON.stringify(novo.body));
  assert.deepEqual((await admin.get('/api/checklist/EQP?familia=PLAT')).body.itens, ['Cesto e guarda-corpo', 'Bateria']);
  assert.equal((await admin.post('/api/checklists', { Name: 'x', U_Uso: 'MOV', itens: [{ t: 'A' }, { t: 'a' }] })).status, 400, 'item repetido');
});

test('parâmetros: validados pelo tipo; erro recusa tudo', async () => {
  const ruim = await admin.put('/api/config/parameters', { SLA_URG: '8/1', GEO_RAIO_M: '10', EMPRESA: 'Nova' });
  assert.equal(ruim.status, 400);
  assert.match(ruim.body.error, /solução/);
  assert.notEqual(b1.db.sets.U_SPS_LCFG.find((r) => r.Code === 'EMPRESA')?.U_Valor, 'Nova', 'nada gravado');
  const ok = await admin.put('/api/config/parameters', { SLA_URG: '1/6', EQUIPES: 'A; B ;A;', FAT_CONFERENCIA: 'TODOS' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const cfg = Object.fromEntries(b1.db.sets.U_SPS_LCFG.map((r) => [r.Code, r.U_Valor]));
  assert.equal(cfg.EQUIPES, 'A;B');
  assert.equal(cfg.SLA_URG, '1/6');
  assert.equal((await admin.put('/api/config/parameters', { FAT_CONFERENCIA: 'XYZ' })).status, 400);
  const cat = (await admin.get('/api/config')).body;
  assert.ok(cat.parametros.every((p) => p.tela !== 'b1'), 'de-para do SAP fica na tela de integração');
  assert.ok(!cat.parametros.some((p) => /^CHK_/.test(p.k)), 'checklist não é parâmetro');
});

test('segmento e módulos: frota desliga máquinas e pós-venda bloqueia rotas e cadastro', async () => {
  const dep = await admin.put('/api/config/modules', { segmento: 'FROTA', modulos: ['LOC', 'VEI', 'PORT'] });
  assert.equal(dep.status, 400, 'portal precisa do pós-venda');
  const r = await admin.put('/api/config/modules', { segmento: 'FROTA', modulos: ['LOC', 'VEI', 'MUL', 'DOC', 'CART'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await admin.get('/api/tickets')).status, 403);
  assert.match((await admin.get('/api/orders')).body.error, /não está ativo/);
  assert.equal((await admin.get('/api/fines')).status, 200);
  assert.equal((await admin.post('/api/assets', { Code: 'EQP-9999', Name: 'Teste', U_Tipo: 'EQP' })).status, 400, 'máquinas desligadas');
  const pub = (await admin.get('/api/settings/public')).body;
  assert.deepEqual(pub.MODULOS.sort(), ['CART', 'DOC', 'LOC', 'MUL', 'VEI']);
  assert.equal((await admin.put('/api/config/modules', { segmento: 'VAR' })).status, 400, 'varejo ainda não disponível');
  assert.equal((await admin.put('/api/config/modules', { segmento: 'MISTA' })).status, 200);
  assert.equal((await admin.get('/api/tickets')).status, 200);
});
