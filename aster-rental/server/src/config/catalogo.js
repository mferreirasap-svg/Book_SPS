// Catálogo do produto: módulos, segmentos de cliente e parâmetros.
// É a fonte única para o servidor (bloqueio de rotas de módulo desligado, validação de parâmetros) e para as telas
// (menu, tela Configurações). Para cada cliente: escolhe-se o segmento, liga-se o que ele usa e ajustam-se as regras.

/* ---------------- módulos ---------------- */
export const MODULOS = [
  { id: 'LOC', nome: 'Locação (núcleo)', desc: 'Contratos, entregas e devoluções, leituras, faturamento e integração com o SAP B1.', nucleo: true },
  { id: 'MAQ', nome: 'Máquinas e equipamentos', desc: 'Ativos do tipo máquina, com horímetro (horas).', grupo: 'Tipo de ativo' },
  { id: 'VEI', nome: 'Veículos', desc: 'Ativos do tipo veículo, com hodômetro (km), placa, chassi, Renavam e condutor.', grupo: 'Tipo de ativo' },
  { id: 'MUL', nome: 'Multas de trânsito', desc: 'Identifica o contrato e o condutor pela placa e data, e repassa na fatura.', requer: ['VEI'] },
  { id: 'DOC', nome: 'Documentação de veículos', desc: 'Licenciamento, IPVA, seguro e outras obrigações, com alertas e conta a pagar no SAP.', requer: ['VEI'] },
  { id: 'LEI', nome: 'Leitura de campo pelo celular', desc: 'Funcionário lança horímetro/hodômetro com foto; o escritório confere.' },
  { id: 'MO', nome: 'Mão de obra (operador)', desc: 'Operador no contrato, apontamento de horas e cobrança em documento de serviço.' },
  { id: 'CART', nome: 'Carteira e reajustes', desc: 'Previsão de faturamento, saldo a faturar, índices e reajuste dos contratos.' },
  { id: 'PV', nome: 'Pós-venda', desc: 'Chamados com prazo, ordens de serviço, agenda, preventivas e pesquisa de satisfação.' },
  { id: 'PORT', nome: 'Portal do cliente', desc: 'Cliente abre chamado, aprova orçamento e vê equipamentos e financeiro; etiqueta QR.', requer: ['PV'] },
  { id: 'MAN', nome: 'Manutenção da frota (oficina)', desc: 'OS interna, baixa de peças, serviços de terceiros, custos e disponibilidade.' },
  { id: 'GEO', nome: 'Mapa da equipe', desc: 'Posição do técnico no início e fim da OS, rota do dia (LGPD).', requer: ['PV'] },
  { id: 'API', nome: 'Integrações por API', desc: 'Chaves de acesso para Salesforce, telemetria, site e BI.' },
  { id: 'COM', nome: 'Avisos por e-mail e WhatsApp', desc: 'Pesquisa de satisfação, fatura emitida, chamado aberto, reserva e recibo do varejo, com textos editáveis.' },
  { id: 'VAR', nome: 'Varejo de veículos', desc: 'Lojas, categorias, tarifário, reservas, balcão (retirada e devolução) e fechamento com cartão ou PIX.', requer: ['VEI'] },
];
export const MODULO_IDS = MODULOS.map((m) => m.id);

/* ---------------- segmentos ---------------- */
export const SEGMENTOS = [
  { id: 'MAQ', nome: 'Locadora de máquinas e equipamentos', desc: 'Linha amarela, geradores, plataformas, compactação. Cobrança por mês ou diária, franquia de horas.',
    modulos: ['LOC', 'MAQ', 'LEI', 'MO', 'CART', 'PV', 'PORT', 'MAN', 'GEO', 'COM'],
    padroes: { FAT_CONFERENCIA: 'FRANQUIA' } },
  { id: 'FROTA', nome: 'Locadora de frota para empresas', desc: 'Carros, picapes e caminhões em contrato mensal, franquia de km, condutor e multas.',
    modulos: ['LOC', 'VEI', 'MUL', 'DOC', 'LEI', 'CART', 'PV', 'PORT', 'MAN', 'COM'],
    padroes: { FAT_CONFERENCIA: 'FRANQUIA' } },
  { id: 'MISTA', nome: 'Locadora de máquinas e veículos', desc: 'Atende os dois públicos, no mesmo contrato ou em contratos separados.',
    modulos: MODULO_IDS, padroes: {} },
  { id: 'VAR', nome: 'Locadora de veículos (varejo)', desc: 'Lojas e balcão, reservas por categoria, garantia no cartão ou PIX, devolução em outra loja.',
    modulos: ['LOC', 'VEI', 'VAR', 'MUL', 'DOC', 'MAN', 'API', 'COM'], padroes: {} },
];

/** Módulos ativos a partir do parâmetro MODULOS (lista separada por ;). Vazio = todos (base antiga). */
export function modulosAtivos(cfg = {}) {
  const lista = String(cfg.MODULOS ?? '').split(';').map((s) => s.trim()).filter((s) => MODULO_IDS.includes(s));
  const set = new Set(lista.length ? lista : MODULO_IDS);
  set.add('LOC');
  return set;
}

/** Confere dependências: devolve a lista corrigida e as mensagens do que não pôde ficar ligado. */
export function validarModulos(ids) {
  const set = new Set(['LOC', ...ids.filter((x) => MODULO_IDS.includes(x))]);
  const avisos = [];
  if (!set.has('MAQ') && !set.has('VEI')) avisos.push('Ligue ao menos um tipo de ativo (máquinas ou veículos).');
  for (const m of MODULOS) {
    if (set.has(m.id) && m.requer?.some((r) => !set.has(r))) {
      avisos.push(`"${m.nome}" precisa de ${m.requer.map((r) => `"${MODULOS.find((x) => x.id === r).nome}"`).join(' e ')}.`);
    }
  }
  return { modulos: MODULO_IDS.filter((x) => set.has(x)), avisos };
}

/* ---------------- rotas por módulo ---------------- */
// Rota de módulo desligado responde 403. A lista é por prefixo do caminho (sem /api); qualquer um dos módulos libera.
const ROTAS = [
  [/^\/fines/, ['MUL']],
  [/^\/vehicle-docs/, ['DOC']],
  [/^\/readings\/(field|review|rented|mine)|^\/readings\/[^/]+\/review/, ['LEI']],
  [/^\/timesheet|^\/operators/, ['MO']],
  [/^\/billing\/forecast|^\/readjust/, ['CART']],
  [/^\/tickets|^\/preventive|^\/surveys|^\/aftersales|^\/public\/survey|^\/public\/chamado/, ['PV']],
  [/^\/orders|^\/technicians|^\/plans/, ['PV', 'MAN']],
  [/^\/portal|^\/public\/portal|^\/public\/qr/, ['PORT']],
  [/^\/maintenance/, ['MAN']],
  [/^\/geo/, ['GEO']],
  [/^\/integration\/api|^\/admin\/api-keys/, ['API']],
  [/^\/var\//, ['VAR']],
  [/^\/messages/, ['COM']],
];
export function modulosDaRota(path) {
  const p = path.replace(/^\/api/, '').split('?')[0];
  return ROTAS.find(([re]) => re.test(p))?.[1] || null;
}

/* ---------------- parâmetros ---------------- */
// tela: 'param' (Configurações › Parâmetros), 'lista' (Configurações › Listas) ou 'b1' (Integração SAP B1 › De-para).
// tipo: texto, numero, moeda, sn, opcoes, sla (resposta/solução em horas), lista (valores separados por ;), coord.
const P = (k, mod, grupo, rotulo, tipo, extra = {}) => ({ k, mod, grupo, rotulo, tipo, tela: 'param', ...extra });
/**
 * Valores da filial (BPLId do SAP B1): NOME@F<filial> sobrepõe o geral para os parâmetros com porFilial.
 * Use com o registro da operação (contrato, OS, chamado): daFilial(c0, contrato.U_Filial).FAT_CONFERENCIA.
 */
export function daFilial(c0, filial) {
  const f = Number(filial);
  if (!f) return c0;
  const suf = `@F${f}`;
  const out = { ...c0 };
  for (const [k, v] of Object.entries(c0)) if (k.endsWith(suf) && v !== '' && v != null) out[k.slice(0, -suf.length)] = v;
  return out;
}

export const PARAMETROS = [
  P('EMPRESA', 'LOC', 'Empresa', 'Nome da locadora nos impressos', 'texto', { max: 100, ajuda: 'Aparece no contrato, no termo de entrega e no relatório da OS.', porFilial: true }),
  P('DIAS_ALERTA_FAT', 'LOC', 'Faturamento', 'Avisar parcela a vencer com quantos dias', 'numero', { min: 0, max: 31 }),
  P('FAT_CONFERENCIA', 'LOC', 'Faturamento', 'Quais contratos passam por conferência antes de faturar', 'opcoes',
    { opcoes: { FRANQUIA: 'Com franquia/excedente, consumo ou mão de obra', TODOS: 'Todos os contratos', NENHUM: 'Nenhum (libera direto)' },
      ajuda: 'O contrato pode forçar "sempre conferir" ou "liberar direto".', porFilial: true }),
  P('FAT_ALCADA_ABONO', 'LOC', 'Faturamento', 'Abono ou redução sem aprovação de gestor até', 'moeda', { min: 0, porFilial: true }),
  P('LEIT_CONFERENCIA', 'LEI', 'Leitura de campo', 'Leitura lançada no celular', 'opcoes', { opcoes: { S: 'Escritório confere antes de valer', N: 'Vale direto' }, porFilial: true }),
  P('VIST_FOTO_OBRIG', 'LOC', 'Vistoria', 'Itens do checklist marcados "pede foto"', 'opcoes', { opcoes: { N: 'Só lembrar o vistoriador', S: 'Foto obrigatória para concluir' },
    ajuda: 'Vale para entrega, devolução, troca, ordem de serviço e retirada/devolução do varejo. A foto é identificada pela legenda com o nome do item.', porFilial: true }),
  P('LEIT_FOTO_OBRIG', 'LEI', 'Leitura de campo', 'Foto do mostrador', 'opcoes', { opcoes: { S: 'Obrigatória', N: 'Opcional' }, porFilial: true }),
  P('VEI_ALERTA_DIAS', 'DOC', 'Documentação', 'Avisar obrigações de veículos com quantos dias', 'numero', { min: 1, max: 120 }),
  P('SLA_URG', 'PV', 'Prazos de atendimento (SLA)', 'Urgente', 'sla', { porFilial: true }),
  P('SLA_ALT', 'PV', 'Prazos de atendimento (SLA)', 'Alta', 'sla', { porFilial: true }),
  P('SLA_MED', 'PV', 'Prazos de atendimento (SLA)', 'Média', 'sla', { porFilial: true }),
  P('SLA_BAI', 'PV', 'Prazos de atendimento (SLA)', 'Baixa', 'sla', { porFilial: true }),
  P('PREV_AUTO', 'PV', 'Preventivas', 'Preventiva vencida', 'opcoes', { opcoes: { N: 'Avisar no painel e na tela Preventivas', S: 'Abrir a OS automaticamente' } }),
  P('PESQ_AUTO', 'PV', 'Satisfação', 'Pesquisa de satisfação', 'opcoes', { opcoes: { S: 'Enviar ao concluir a OS ou resolver o chamado', N: 'Não enviar' } }),
  P('CHAMADO_PUBLICO', 'PV', 'Chamados', 'Chamado de quem não é cliente pelo site', 'opcoes', { opcoes: { S: 'Permitir (formulário #chamado)', N: 'Desligado' } }),
  P('PORTAL_HORAS', 'PORT', 'Portal', 'Sessão do cliente válida por (horas)', 'numero', { min: 1, max: 72 }),
  P('BOL_PROV', 'PORT', 'Boleto e 2ª via', 'Boleto no portal', 'opcoes', { opcoes: { NAO: 'Não mostrar', SIMULADO: 'Simulado (homologação, sem banco)' },
    ajuda: 'O adaptador do add-on bancário entra na implantação; a tela e as regras de 2ª via são as mesmas.' }),
  P('BOL_BANCO', 'PORT', 'Boleto e 2ª via', 'Banco do boleto (código)', 'texto', { max: 3 }),
  P('BOL_MULTA_PCT', 'PORT', 'Boleto e 2ª via', 'Multa por atraso (%)', 'numero', { min: 0, max: 2 }),
  P('BOL_JUROS_MES', 'PORT', 'Boleto e 2ª via', 'Juros de mora (% ao mês, por dia de atraso)', 'numero', { min: 0, max: 10 }),
  P('OFI_CUSTO_HORA', 'MAN', 'Oficina', 'Custo da hora do mecânico (indicadores)', 'moeda', { min: 0 }),
  P('GEO_MODO', 'GEO', 'Localização (LGPD)', 'Quando registrar a posição do técnico', 'opcoes',
    { opcoes: { NAO: 'Não registrar', OS: 'Só no início e no fim de cada OS', EXP: 'Também durante o expediente (em serviço)' } }),
  P('GEO_RAIO_M', 'GEO', 'Localização (LGPD)', 'Distância máxima da obra no check-in (metros)', 'numero', { min: 50, max: 50000 }),
  P('GEO_RETENCAO_DIAS', 'GEO', 'Localização (LGPD)', 'Guardar posições por (dias)', 'numero', { min: 1, max: 365 }),
  P('GEO_BASE', 'GEO', 'Localização (LGPD)', 'Base / pátio (latitude,longitude)', 'coord'),
  P('REAJ_AUTO', 'CART', 'Reajuste', 'Reajuste vencido', 'opcoes', { opcoes: { N: 'Avisar no painel de reajustes', S: 'Aplicar sozinho ao faturar' } }),
  P('REAJ_AVISO_DIAS', 'CART', 'Reajuste', 'Avisar reajuste com quantos dias', 'numero', { min: 0, max: 120 }),
  // varejo de veículos — porLoja: a loja pode ter valor próprio (NOME@LOJA)
  P('VAR_GATEWAY', 'VAR', 'Pagamento', 'Gateway de pagamento (cartão e PIX)', 'opcoes', { opcoes: { SIMULADO: 'Simulado (demonstração)', AINDEF: 'A definir com a locadora' },
    ajuda: 'O adaptador do adquirente escolhido entra aqui; até lá, a garantia e o pagamento são simulados.' }),
  P('VAR_GARANTIA_FORMAS', 'VAR', 'Pagamento', 'Formas de garantia aceitas', 'opcoes', { porLoja: true, opcoes: { 'CAR;PIX': 'Cartão (pré-autorização) ou PIX', CAR: 'Só cartão', PIX: 'Só PIX' } }),
  P('VAR_DESC_ALCADA', 'VAR', 'Pagamento', 'Desconto que o balcão dá sem supervisor (%)', 'numero', { porLoja: true, min: 0, max: 100 }),
  P('VAR_TOLER_MIN', 'VAR', 'Tempo e quilometragem', 'Tolerância na devolução (minutos)', 'numero', { porLoja: true, min: 0, max: 240 }),
  P('VAR_HORAS_VIRA_DIARIA', 'VAR', 'Tempo e quilometragem', 'Horas extras a partir das quais cobra mais uma diária', 'numero', { min: 1, max: 23 }),
  P('VAR_HORA_EXTRA_FRAC', 'VAR', 'Tempo e quilometragem', 'Hora extra como fração da diária (quando a tarifa não define)', 'numero', { min: 0, max: 1 }),
  P('VAR_IDADE_MIN', 'VAR', 'Condutor', 'Idade mínima do condutor', 'numero', { min: 18, max: 30, ajuda: 'A categoria pode exigir mais.' }),
  P('VAR_HAB_MIN_ANOS', 'VAR', 'Condutor', 'Tempo mínimo de habilitação (anos)', 'numero', { min: 0, max: 10, ajuda: 'A categoria pode exigir mais.' }),
  P('VAR_COMB_PRECO_L', 'VAR', 'Combustível', 'Preço do litro no reabastecimento', 'moeda', { porLoja: true, min: 0 }),
  P('VAR_PREP_ALERTA_H', 'VAR', 'Pátio', 'Alerta de carro parado em preparação (horas)', 'numero', { porLoja: true, min: 1, max: 72 }),
  P('VAR_MULTA_TAXA', 'VAR', 'Multas', 'Taxa administrativa ao repassar multa ao cliente', 'moeda', { min: 0 }),
  P('VAR_PED_TAXA', 'VAR', 'Multas', 'Taxa administrativa por passagem de pedágio repassada', 'moeda', { min: 0 }),
  P('VAR_COMB_TAXA', 'VAR', 'Combustível', 'Taxa de serviço de reabastecimento', 'moeda', { porLoja: true, min: 0 }),
  P('VAR_DEV_OUTRA_LOJA', 'VAR', 'Lojas', 'Devolução em outra loja', 'opcoes', { opcoes: { S: 'Permitida (taxa da tabela entre lojas)', N: 'Não permitida' } }),
  P('VAR_OVERBOOKING_PCT', 'VAR', 'Reservas', 'Reservas acima da frota disponível (%)', 'numero', { porLoja: true, min: 0, max: 50 }),
  P('VAR_UPGRADE_AUTO', 'VAR', 'Reservas', 'Sem carro na categoria reservada', 'opcoes', { opcoes: { S: 'Entregar categoria acima sem custo', N: 'Não permitir' } }),
  // listas de apoio
  P('EQUIPES', 'LOC', 'Gestão do contrato', 'Equipes técnicas', 'lista', { tela: 'lista', ajuda: 'Responsáveis por contratos, chamados e OS; usadas nos filtros.' }),
  P('REGIOES', 'LOC', 'Gestão do contrato', 'Regiões', 'lista', { tela: 'lista', ajuda: 'Regiões de atendimento; usadas nos filtros.' }),
  // avisos (COM): quando avisar, por qual canal e com qual texto ({campos} são trocados pelos dados do evento)
  P('MSG_EMAIL_PROV', 'COM', 'Provedores', 'Envio de e-mail', 'opcoes', { opcoes: { SIMULADO: 'Simulado (registra, não envia)' },
    ajuda: 'O adaptador real (SMTP ou serviço de e-mail) entra na implantação; a interface é a mesma.' }),
  P('MSG_WPP_PROV', 'COM', 'Provedores', 'Envio de WhatsApp', 'opcoes', { opcoes: { SIMULADO: 'Simulado (registra, não envia)' },
    ajuda: 'O adaptador real (API oficial do WhatsApp Business) entra na implantação; mensagens fora da janela de 24 h usam modelo aprovado.' }),
  P('MSG_REMETENTE', 'COM', 'Provedores', 'Remetente do e-mail', 'texto', { max: 150 }),
  P('MSG_URL_BASE', 'COM', 'Provedores', 'Endereço do Áster para links (pesquisa, portal)', 'texto', { max: 150, ajuda: 'Ex.: https://aster.suaempresa.com.br. Vazio usa o endereço desta tela.' }),
  P('MSG_PESQUISA', 'COM', 'Quando avisar', 'Pesquisa de satisfação gerada', 'opcoes', { opcoes: { N: 'Não avisar', EMA: 'E-mail', WPP: 'WhatsApp', AMB: 'E-mail e WhatsApp' } }),
  P('MSG_FATURA', 'COM', 'Quando avisar', 'Fatura da locação emitida', 'opcoes', { opcoes: { N: 'Não avisar', EMA: 'E-mail', WPP: 'WhatsApp', AMB: 'E-mail e WhatsApp' } }),
  P('MSG_CHAMADO', 'COM', 'Quando avisar', 'Chamado aberto (confirmação ao cliente)', 'opcoes', { opcoes: { N: 'Não avisar', EMA: 'E-mail', WPP: 'WhatsApp', AMB: 'E-mail e WhatsApp' } }),
  P('MSG_RESERVA', 'COM', 'Quando avisar', 'Reserva do varejo confirmada', 'opcoes', { opcoes: { N: 'Não avisar', EMA: 'E-mail', WPP: 'WhatsApp', AMB: 'E-mail e WhatsApp' } }),
  P('MSG_RECIBO', 'COM', 'Quando avisar', 'Locação do varejo encerrada (recibo)', 'opcoes', { opcoes: { N: 'Não avisar', EMA: 'E-mail', WPP: 'WhatsApp', AMB: 'E-mail e WhatsApp' } }),
  P('MSG_TPL_PESQUISA', 'COM', 'Textos', 'Pesquisa — campos: {nome} {empresa} {link}', 'texto', { max: 1000 }),
  P('MSG_TPL_FATURA', 'COM', 'Textos', 'Fatura — {nome} {contrato} {competencia} {documento} {valor} {vencimento}', 'texto', { max: 1000 }),
  P('MSG_TPL_CHAMADO', 'COM', 'Textos', 'Chamado — {nome} {chamado} {assunto} {prazo}', 'texto', { max: 1000 }),
  P('MSG_TPL_RESERVA', 'COM', 'Textos', 'Reserva — {nome} {reserva} {categoria} {loja} {retirada} {valor}', 'texto', { max: 1000 }),
  P('MSG_TPL_RECIBO', 'COM', 'Textos', 'Recibo — {nome} {contrato} {placa} {valor} {empresa}', 'texto', { max: 1000 }),
  P('INDICES', 'CART', 'Reajuste', 'Índices de reajuste', 'lista', { tela: 'lista', ajuda: 'Os valores mensais ficam em Carteira e reajustes › Índices.' }),
];
// Parâmetros técnicos de integração (tela Integração SAP B1 › De-para): registrados para validar e saber o módulo.
for (const [k, mod] of [['ITEM_MULTA', 'MUL'], ['USAGE', 'LOC'], ['ITEM_SERVICO', 'PV'], ['ITEM_MO', 'MO'], ['MO_DOC_SEPARADO', 'MO'], ['VEI_FORNECEDOR', 'DOC'],
  ['VEI_CONTA', 'DOC'], ['OFI_DEP_PECAS', 'MAN'], ['OFI_DIM', 'MAN'], ['B1_FILIAL', 'LOC'], ['B1_SERIE_LOC', 'LOC'], ['B1_SERIE_SRV', 'PV'], ['B1_SERIE_REM', 'LOC'],
  ['B1_SERIE_RET', 'LOC'], ['B1_USAGE_SRV', 'PV'], ['B1_USAGE_REM', 'LOC'], ['B1_USAGE_RET', 'LOC'], ['B1_FORMA_PGTO', 'LOC'], ['B1_COND_PGTO', 'LOC'],
  ['B1_VENDEDOR', 'LOC'], ['B1_REMESSA', 'LOC'], ['B1_ANEXOS', 'LOC'], ['B1_DEP_PATIO', 'LOC'], ['B1_DEP_LOCACAO', 'LOC'], ['PV_SERVICECALL', 'PV'], ['PV_CALL_TIPO', 'PV'],
  ['PV_CALL_ORIGEM', 'PV'], ['PV_CALL_PROBLEMA', 'PV'], ['PV_ATIVIDADE', 'PV'], ['PV_ATV_TIPO', 'PV'], ['VAR_DOC_B1', 'VAR'], ['VAR_ITEM_KM', 'VAR'],
  ['VAR_ITEM_HEX', 'VAR'], ['VAR_ITEM_COMB', 'VAR'], ['VAR_ITEM_RET', 'VAR'], ['VAR_ITEM_AVA', 'VAR'], ['VAR_ITEM_MULTA', 'VAR'], ['VAR_ITEM_PEDAGIO', 'VAR'], ['VAR_CARTAO_B1', 'VAR'], ['VAR_CONTA_PIX', 'VAR']]) {
  PARAMETROS.push({ k, mod, grupo: 'SAP B1', rotulo: k, tipo: 'b1', tela: 'b1' });
}
// Antigos (checklists em texto): continuam aceitos só como reserva quando não há checklist cadastrado.
export const PARAM_LEGADOS = ['CHK_EQP', 'CHK_VEI', 'CHK_OS_COR', 'CHK_OS_INS', 'CHK_OS_VIS', 'CHK_OS_INT', 'CHK_OS_REP'];
export const PARAM_SISTEMA = ['SEGMENTO', 'MODULOS', 'APRESENTACAO', 'SCHEMA_VERSION'];

/** Valida e normaliza um valor de parâmetro pelo tipo. Lança Error com a mensagem para o usuário. */
export function normalizarParametro(def, valor) {
  const v = String(valor ?? '').trim();
  const nome = `"${def.rotulo}"`;
  switch (def.tipo) {
    case 'numero':
    case 'moeda': {
      if (v === '') throw new Error(`${nome}: informe um valor.`);
      const n = Number(v.replace(/\./g, '').replace(',', '.'));
      const num = /,/.test(v) ? n : Number(v);
      if (!Number.isFinite(num)) throw new Error(`${nome}: valor inválido.`);
      if (def.min != null && num < def.min) throw new Error(`${nome}: mínimo ${def.min}.`);
      if (def.max != null && num > def.max) throw new Error(`${nome}: máximo ${def.max}.`);
      return String(num);
    }
    case 'opcoes':
      if (!(v in def.opcoes)) throw new Error(`${nome}: opção inválida.`);
      return v;
    case 'sla': {
      const m = /^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)$/.exec(v);
      if (!m) throw new Error(`${nome}: informe resposta/solução em horas (ex.: 2/24).`);
      const [r, s] = [Number(m[1].replace(',', '.')), Number(m[2].replace(',', '.'))];
      if (!(r > 0) || !(s >= r)) throw new Error(`${nome}: a solução precisa ser maior ou igual à primeira resposta.`);
      return `${r}/${s}`;
    }
    case 'lista':
      return v.split(';').map((s) => s.trim().slice(0, 30)).filter((s, i, a) => s && a.indexOf(s) === i).join(';');
    case 'coord':
      if (v && !/^-?\d{1,2}(\.\d+)?,\s*-?\d{1,3}(\.\d+)?$/.test(v)) throw new Error(`${nome}: use latitude,longitude (ex.: -19.91,-44.08).`);
      return v.replace(/\s/g, '');
    case 'texto':
      return v.slice(0, def.max || 254);
    default:
      return v.slice(0, 254);
  }
}
