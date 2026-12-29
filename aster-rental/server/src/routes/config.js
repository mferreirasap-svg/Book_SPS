// Configurações do produto por cliente: segmento, módulos, parâmetros e checklists.
export default async function configRoutes(app, { deps }) {
  const { config, msg } = deps;
  const can = app.can;

  app.get('/config', { preHandler: can('admin.parametros') }, async () => config.catalogo());
  app.put('/config/modules', { preHandler: can('admin.parametros') }, async (req) => config.salvarModulos(req, req.body || {}));
  app.put('/config/parameters', { preHandler: can('admin.parametros') }, async (req) => config.salvarParametros(req, req.body || {}));

  // avisos por e-mail e WhatsApp (módulo COM): o que foi enviado e teste do provedor
  app.get('/messages', { preHandler: can('admin.parametros') }, async (req) => msg.listar({ evento: req.query.evento, canal: req.query.canal, status: req.query.status }));
  app.post('/messages/test', { preHandler: can('admin.parametros') }, async (req) => msg.testar(req, req.body || {}));

  app.get('/checklists', { preHandler: can('admin.parametros', 'planos.editar') }, async () => ({
    lista: await config.listarChecklists(), usos: config.USOS, tiposOS: config.TIPOS_OS }));
  app.post('/checklists', { preHandler: can('admin.parametros') }, async (req) => config.salvarChecklist(req, null, req.body));
  app.put('/checklists/:code', { preHandler: can('admin.parametros') }, async (req) => config.salvarChecklist(req, req.params.code, req.body));
  /** Qual checklist vale para um caso (para conferir na tela de cadastro). */
  app.get('/checklists/preview', async (req) => config.checklistPara({ uso: req.query.uso === 'OS' ? 'OS' : 'MOV', tipoAtivo: req.query.tipo || '',
    familia: req.query.familia || '', tipoOS: req.query.tipoOS || '' }));
}
