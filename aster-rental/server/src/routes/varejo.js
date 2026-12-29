// Rotas do varejo de veículos (módulo VAR: bloqueadas quando o módulo está desligado).
export default async function varejoRoutes(app, { deps }) {
  const { varejo } = deps;
  const can = app.can;

  /* cadastros */
  app.get('/var/cadastros', { preHandler: can('var.reservar', 'var.balcao', 'var.tarifario') }, async () => varejo.cadastros());
  app.post('/var/cadastros/:tipo', { preHandler: can('var.tarifario') }, async (req) => varejo.salvarCadastro(req, req.params.tipo, req.body || {}));
  app.post('/var/tarifas', { preHandler: can('var.tarifario') }, async (req) => varejo.salvarTarifa(req, req.body || {}));

  /* cotação, disponibilidade e reservas */
  app.get('/var/disponibilidade', { preHandler: can('var.reservar', 'var.balcao') }, async (req) =>
    varejo.disponibilidade({ loja: req.query.loja, categoria: req.query.categoria, ret: req.query.ret, dev: req.query.dev }));
  app.post('/var/cotacao', { preHandler: can('var.reservar', 'var.balcao') }, async (req) => varejo.cotar(req.body || {}));
  app.get('/var/reservas', { preHandler: can('var.reservar', 'var.balcao') }, async (req) =>
    varejo.reservas({ loja: req.query.loja, status: req.query.status, data: req.query.data }));
  app.post('/var/reservas', { preHandler: can('var.reservar') }, async (req) => varejo.reservar(req, req.body || {}));
  app.post('/var/reservas/:id/cancelar', { preHandler: can('var.reservar', 'var.balcao') }, async (req) =>
    varejo.cancelarReserva(req, Number(req.params.id), req.body || {}));

  /* balcão */
  app.get('/var/indicadores', { preHandler: can('painel.ver', 'var.balcao') }, async (req) => varejo.indicadores({ loja: req.query.loja, dias: req.query.dias }));
  app.get('/var/quadro', { preHandler: can('var.balcao') }, async (req) => varejo.quadro({ loja: req.query.loja, data: req.query.data }));
  app.get('/var/contratos', { preHandler: can('var.balcao') }, async (req) => varejo.contratos({ status: req.query.status, loja: req.query.loja }));
  app.get('/var/contratos/:id', { preHandler: can('var.balcao') }, async (req) => varejo.contrato(Number(req.params.id)));
  app.post('/var/contratos', { preHandler: can('var.balcao') }, async (req) => varejo.retirar(req, req.body || {}));
  app.post('/var/contratos/:id/devolver', { preHandler: can('var.balcao') }, async (req) => varejo.devolver(req, Number(req.params.id), req.body || {}));
  app.post('/var/contratos/:id/fechar', { preHandler: can('var.balcao') }, async (req) => varejo.fechar(req, Number(req.params.id), req.body || {}));
  app.get('/var/acordos/fatura', { preHandler: can('var.tarifario', 'faturamento.gerar') }, async (req) => varejo.faturaAcordos(req, { comp: req.query.comp }));
  app.post('/var/acordos/fatura', { preHandler: can('faturamento.gerar') }, async (req) => varejo.faturaAcordos(req, { comp: req.body?.comp, gerar: true }));
  app.get('/var/pedagios', { preHandler: can('var.balcao', 'multas.ver') }, async (req) => varejo.pedagios({ status: req.query.status }));
  app.post('/var/pedagios/importar', { preHandler: can('multas.editar', 'var.balcao') }, async (req) => varejo.importarPedagios(req, req.body || {}));
  app.post('/var/pedagios/repassar', { preHandler: can('multas.editar', 'var.balcao') }, async (req) => varejo.repassarPedagios(req, req.body || {}));
  app.post('/var/pedagios/:code/assumir', { preHandler: can('multas.editar') }, async (req) => varejo.assumirPedagio(req, req.params.code));
  app.post('/var/carros/:code/liberar', { preHandler: can('var.balcao') }, async (req) => varejo.liberarCarro(req, req.params.code));
}
