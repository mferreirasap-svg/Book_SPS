// Conexão com o SAP B1 pela tela: ver, testar, salvar e trocar entre demonstração e SAP B1 real.
// O serviço vem de fora (no servidor, b1/conexao.js; na demonstração do navegador, uma versão simulada).
export default async function conexaoRoutes(app, { deps }) {
  const { conexao } = deps;
  const can = app.can;
  app.get('/integration/connection', { preHandler: can('admin.instalar') }, async () => conexao.estado());
  app.post('/integration/connection/test', { preHandler: can('admin.instalar') }, async (req) => conexao.testar(req, req.body || {}));
  app.put('/integration/connection', { preHandler: can('admin.instalar') }, async (req) => conexao.salvar(req, req.body || {}, { usar: req.body?.usar === true }));
  app.post('/integration/connection/mode', { preHandler: can('admin.instalar') }, async (req) => conexao.usarModo(req, req.body?.modo));
}
