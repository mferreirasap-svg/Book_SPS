// Conexão com o SAP B1 pela tela: teste passo a passo contra um Service Layer falso, senha cifrada e troca de modo sem reiniciar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { makeApp, client } from './helpers.js';

let app;
let admin;
let sl;
let url;
const chamadas = [];

before(async () => {
  // Service Layer falso: aceita só gestor/Senha#B1 na base SBO_TESTE
  sl = createServer((req, res) => {
    let corpo = '';
    req.on('data', (d) => (corpo += d));
    req.on('end', () => {
      const caminho = req.url.replace('/b1s/v1/', '');
      chamadas.push(`${req.method} ${caminho.split('?')[0]}`);
      const json = (st, j, extra = {}) => {
        res.writeHead(st, { 'content-type': 'application/json', ...extra });
        res.end(JSON.stringify(j));
      };
      if (caminho === 'Login') {
        const b = JSON.parse(corpo);
        if (b.CompanyDB !== 'SBO_TESTE') return json(401, { error: { code: -1102, message: { value: 'Company database not found' } } });
        if (b.UserName !== 'gestor' || b.Password !== 'Senha#B1') return json(401, { error: { code: -304, message: { value: 'Invalid login credential' } } });
        return json(200, { SessionId: 'x', Version: '1000230', SessionTimeout: 30 }, { 'set-cookie': ['B1SESSION=abc; path=/b1s', 'ROUTEID=.node1; path=/b1s'] });
      }
      if (req.headers.cookie !== 'B1SESSION=abc; ROUTEID=.node1') return json(401, { error: { code: 301, message: { value: 'Invalid session' } } });
      if (caminho === 'Logout') return json(204, {});
      if (caminho === 'CompanyService_GetCompanyInfo') return json(200, { CompanyName: 'Macromaq Homologação', Country: 'BR', LocalCurrency: 'R$' });
      if (caminho.startsWith('BusinessPartners')) return json(200, { value: [{ CardCode: 'C001' }] });
      if (caminho.startsWith('UserTablesMD')) return json(200, { value: [{ TableName: 'SPS_LCTR' }, { TableName: 'SPS_LCFG' }] });
      if (caminho.startsWith('U_SPS_LCFG')) return json(200, { value: [{ Code: 'SCHEMA_VERSION', U_Valor: '13' }] });
      return json(404, { error: { code: -2028, message: { value: 'No matching records found' } } });
    });
  });
  await new Promise((r) => sl.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${sl.address().port}`;
  ({ app } = await makeApp());
  admin = client(app);
  await admin.login();
});
after(() => {
  app.close();
  sl.close();
});

test('conexão B1: estado inicial, teste com falha explicada e teste completo', async () => {
  const e = await admin.get('/api/integration/connection');
  assert.equal(e.status, 200);
  assert.equal(e.body.modo, 'mock');
  assert.equal(e.body.conexao.temSenha, false);

  const falta = await admin.post('/api/integration/connection/test', { url, empresa: 'SBO_TESTE' });
  assert.equal(falta.body.ok, false);
  assert.match(falta.body.passos[0].detalhe, /usuário, senha/);

  const base = await admin.post('/api/integration/connection/test', { url, empresa: 'SBO_X', usuario: 'gestor', senha: 'Senha#B1' });
  assert.equal(base.body.ok, false);
  assert.match(base.body.passos.find((p) => !p.ok).detalhe, /Base da empresa/);
  const senha = await admin.post('/api/integration/connection/test', { url, empresa: 'SBO_TESTE', usuario: 'gestor', senha: 'errada' });
  assert.match(senha.body.passos.find((p) => !p.ok).detalhe, /Usuário ou senha/);

  const livre = createServer();
  await new Promise((r) => livre.listen(0, '127.0.0.1', r));
  const porta = livre.address().port;
  await new Promise((r) => livre.close(r));
  const fora = await admin.post('/api/integration/connection/test', { url: `http://127.0.0.1:${porta}`, empresa: 'SBO_TESTE', usuario: 'gestor', senha: 'Senha#B1' });
  assert.match(fora.body.passos.find((p) => !p.ok).detalhe, /recusou a conexão/);

  const ok = await admin.post('/api/integration/connection/test', { url, empresa: 'SBO_TESTE', usuario: 'gestor', senha: 'Senha#B1' });
  assert.equal(ok.body.ok, true, JSON.stringify(ok.body.passos));
  assert.equal(ok.body.url, `${url}/b1s/v1`, 'completa o caminho /b1s/v1');
  assert.match(ok.body.passos.find((p) => p.passo === 'Dados da empresa').detalhe, /Macromaq Homologação/);
  const est = ok.body.passos.find((p) => p.passo === 'Estruturas do Áster');
  assert.equal(est.aviso, true);
  assert.ok(chamadas.includes('POST Logout'), 'encerra a sessão de teste');
});

test('conexão B1: salva com senha cifrada, passa a usar o SAP B1 real sem reiniciar e volta para a demonstração', async () => {
  const s = await admin.put('/api/integration/connection', { url, empresa: 'SBO_TESTE', usuario: 'gestor', senha: 'Senha#B1', sessoes: 2 });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.modo, 'mock', 'salvar sem usar não troca o modo');
  assert.equal(s.body.conexao.temSenha, true);
  assert.equal(JSON.stringify(s.body).includes('Senha#B1'), false, 'a senha nunca volta para a tela');
  const linha = app.deps.db.prepare('SELECT senha FROM b1_conexao').get();
  assert.ok(linha.senha.startsWith('v1:') && !linha.senha.includes('Senha#B1'), 'guardada cifrada');

  const ruim = await admin.put('/api/integration/connection', { senha: 'errada', usar: true });
  assert.equal(ruim.status, 400);
  assert.equal((await admin.get('/api/integration/connection')).body.modo, 'mock', 'teste falhou: nada trocado');

  const usar = await admin.put('/api/integration/connection', { usar: true }); // senha vazia mantém a salva
  assert.equal(usar.status, 200, JSON.stringify(usar.body));
  assert.equal(usar.body.modo, 'servicelayer');
  const st = await admin.get('/api/admin/b1-status');
  assert.equal(st.body.mode, 'servicelayer');
  assert.equal(st.body.schemaVersion, '13', 'leu do Service Layer falso');
  assert.equal((await admin.get('/api/auth/me')).body.b1Mode, 'servicelayer');

  const volta = await admin.post('/api/integration/connection/mode', { modo: 'mock' });
  assert.equal(volta.body.modo, 'mock');
  assert.ok((await admin.get('/api/assets')).body.items?.length || (await admin.get('/api/assets')).status === 200, 'dados simulados de volta');
  const audit = (await admin.get('/api/admin/audit?entity=b1')).body;
  assert.ok(JSON.stringify(audit).includes('usar_conexao_b1'));
  assert.equal(JSON.stringify(audit).includes('Senha#B1'), false, 'senha fora da auditoria');
});
