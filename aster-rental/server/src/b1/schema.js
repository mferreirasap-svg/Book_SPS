// Estruturas do Áster Rental no SAP B1: tabelas (UDT), campos (UDF) e objetos (UDO).
// O instalador cria tudo pela Service Layer. Ao mudar algo aqui, incremente SCHEMA_VERSION.

export const SCHEMA_VERSION = 12;

export const SET = {
  ATV: 'SPSLATV',
  REG: 'SPSLREG',
  CTR: 'SPSLCTR',
  MOV: 'SPSLMOV',
  FAM: 'U_SPS_LFAM',
  MED: 'U_SPS_LMED',
  FORA: 'U_SPS_LFORA',
  FAT: 'U_SPS_LFAT',
  MUL: 'U_SPS_LMUL',
  CFG: 'U_SPS_LCFG',
  CHA: 'SPSLCHA',
  OS: 'SPSLOS',
  TEC: 'U_SPS_LTEC',
  PLN: 'U_SPS_LPLN',
  PES: 'U_SPS_LPES',
  INT: 'U_SPS_LINT',
  POR: 'U_SPS_LPOR',
  OPE: 'U_SPS_LOPE',
  APO: 'U_SPS_LAPO',
  FAJ: 'U_SPS_LFAJ',
  DOC: 'U_SPS_LDOC',
  CAL: 'U_SPS_LCAL',
  IND: 'U_SPS_LIND',
  REJ: 'U_SPS_LREJ',
  PEN: 'U_SPS_LPEN',
  CHK: 'U_SPS_LCHK',
  LOJ: 'U_SPS_LLOJ',
  CAT: 'U_SPS_LCAT',
  TAR: 'U_SPS_LTAR',
  TA1: 'U_SPS_LTA1',
  ADI: 'U_SPS_LADI',
  TRL: 'U_SPS_LTRL',
  ACO: 'U_SPS_LACO',
  PED: 'U_SPS_LPED',
  RES: 'SPSLRES',
  RAC: 'SPSLRAC',
};
export const RE1 = 'SPS_LRE1Collection'; // adicionais da reserva
export const RA1 = 'SPS_LRA1Collection'; // condutores do contrato de varejo
export const RA2 = 'SPS_LRA2Collection'; // cobranças
export const RA3 = 'SPS_LRA3Collection'; // pagamentos
export const LN = 'SPS_LCT1Collection'; // itens do contrato
export const GR = 'SPS_LCT2Collection'; // grupos de cobrança agrupada
export const CH1 = 'SPS_LCH1Collection'; // interações do chamado
export const OS1 = 'SPS_LOS1Collection'; // peças e serviços da OS

export const DOM = {
  tipoAtivo: { EQP: 'Máquina/Equipamento', VEI: 'Veículo' },
  statusAtivo: { DIS: 'Disponível', LOC: 'Locado', MAN: 'Manutenção', RES: 'Reservado', BAI: 'Baixado' },
  tipoContrato: { LOC: 'Locação', COM: 'Comodato', SRV: 'Serviço' },
  statusContrato: { RAS: 'Rascunho', ATV: 'Ativo', SUS: 'Suspenso', ENC: 'Encerrado' },
  statusLinha: { PEN: 'Aguardando entrega', LOC: 'Locado', DEV: 'Devolvido', MO: 'Mão de obra' },
  tipoLinha: { EQP: 'Equipamento', MO: 'Mão de obra (operador)' },
  unidCobr: { H: 'Por hora apontada', D: 'Por diária apontada', M: 'Mensal' },
  situacaoLeit: { CON: 'Conferida', PEN: 'Aguardando conferência', REC: 'Recusada' },
  situacaoApo: { LAN: 'Aguardando aprovação', APR: 'Aprovado', REC: 'Recusado' },
  ajusteFat: { COB: 'Cobrar', ABO: 'Abonar', AJU: 'Ajustar valor', ADI: 'Cobrar no mês seguinte' },
  statusPend: { ABE: 'A cobrar', FAT: 'Cobrada', CAN: 'Cancelada' },
  motivoAjuste: { COR: 'Cortesia comercial', FAL: 'Falha do equipamento', LEI: 'Erro de leitura', NEG: 'Negociação com o cliente', OUT: 'Outro' },
  tipoDocVei: { LIC: 'Licenciamento anual', IPVA: 'IPVA', SEG: 'Seguro', TAC: 'Tacógrafo / aferição Inmetro', ANTT: 'ANTT / RNTRC', AET: 'AET', OUT: 'Outro' },
  statusDocVei: { PEN: 'Em aberto', PAG: 'Pago', ISE: 'Isento / não se aplica' },
  geoModo: { NAO: 'Não registrar localização', OS: 'Só no início e no fim da OS', EXP: 'Durante o expediente (com o técnico em serviço)' },
  modoFat: { RAS: 'Rascunho de NF', PRE: 'Pré-fatura (pedido)', FAT: 'Fatura direta (NF)' },
  tipoRegra: { ITEM: 'Por item', AGRUP: 'Agrupada', CONS: 'Por consumo', SEM: 'Sem cobrança' },
  proRata: { LIN: 'Linear (dias ÷ dias do mês)', PCT: 'Tabela em % do mês', DIA: 'Tabela em diárias' },
  tipoMov: { ENT: 'Entrega', DEV: 'Devolução', SUB: 'Substituição', MAN: 'Envio à manutenção', RET: 'Retorno da manutenção' },
  statusFat: { PRO: 'Em processamento', OK: 'Gerada', CAN: 'Cancelada', ERR: 'Com erro' },
  statusMulta: { PEN: 'Pendente', IND: 'Condutor indicado', REP: 'A repassar', FAT: 'Faturada', PAG: 'Paga pela locadora' },
  // pós-venda
  tipoCha: { PAR: 'Equipamento parado', MAN: 'Manutenção solicitada', DUV: 'Dúvida / solicitação', REC: 'Reclamação', TRO: 'Troca de equipamento', RET: 'Retirada antecipada' },
  origemCha: { TEL: 'Telefone', EMA: 'E-mail', WPP: 'WhatsApp', POR: 'Portal / QR Code', INT: 'Interno' },
  prioridade: { URG: 'Urgente', ALT: 'Alta', MED: 'Média', BAI: 'Baixa' },
  statusCha: { ABE: 'Aberto', AND: 'Em atendimento', AGC: 'Aguardando cliente', RES: 'Resolvido', FEC: 'Fechado', CAN: 'Cancelado' },
  tipoOS: { COR: 'Corretiva', PRE: 'Preventiva', INS: 'Entrega técnica', VIS: 'Vistoria', REP: 'Reparo de avaria', INT: 'Manutenção interna (oficina)' },
  statusOS: { ABE: 'Sem agenda', AGE: 'Agendada', EXE: 'Em execução', AOR: 'Aguardando aprovação', CON: 'Concluída', CAN: 'Cancelada' },
  tipoItemOS: { PEC: 'Peça', SRV: 'Mão de obra', DES: 'Deslocamento', TER: 'Serviço de terceiro' },
  orcamento: { '': 'Sem orçamento', PEN: 'Aguardando cliente', APR: 'Aprovado', REC: 'Recusado' },
  // integração com documentos nativos
  remessa: { NAO: 'Não gerar documento', NF: 'Entrega (NF de remessa) e devolução (NF de retorno)', TRANSF: 'Transferência entre depósitos' },
  statusInt: { OK: 'Integrado', ERR: 'Com erro', IGN: 'Ignorado' },
};

const F = (n, t, d, o = {}) => ({ n, t, d, ...o });

export const SCHEMA = {
  tables: [
    { TableName: 'SPS_LATV', TableDescription: 'Locação - Ativos', TableType: 'bott_MasterData' },
    { TableName: 'SPS_LFAM', TableDescription: 'Locação - Famílias', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LREG', TableDescription: 'Locação - Regras cobrança', TableType: 'bott_MasterData' },
    { TableName: 'SPS_LCTR', TableDescription: 'Locação - Contratos', TableType: 'bott_Document' },
    { TableName: 'SPS_LCT1', TableDescription: 'Locação - Itens do contrato', TableType: 'bott_DocumentLines' },
    { TableName: 'SPS_LCT2', TableDescription: 'Locação - Grupos de cobrança', TableType: 'bott_DocumentLines' },
    { TableName: 'SPS_LMOV', TableDescription: 'Locação - Movimentações', TableType: 'bott_Document' },
    { TableName: 'SPS_LMED', TableDescription: 'Locação - Leituras', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LFORA', TableDescription: 'Locação - Dias fora cliente', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LFAT', TableDescription: 'Locação - Parcelas', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LMUL', TableDescription: 'Locação - Multas', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LCFG', TableDescription: 'Locação - Parâmetros', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LCHA', TableDescription: 'Pós-venda - Chamados', TableType: 'bott_Document' },
    { TableName: 'SPS_LCH1', TableDescription: 'Pós-venda - Interações', TableType: 'bott_DocumentLines' },
    { TableName: 'SPS_LOS', TableDescription: 'Pós-venda - Ordens de serviço', TableType: 'bott_Document' },
    { TableName: 'SPS_LOS1', TableDescription: 'Pós-venda - Itens da OS', TableType: 'bott_DocumentLines' },
    { TableName: 'SPS_LTEC', TableDescription: 'Pós-venda - Técnicos', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LPLN', TableDescription: 'Pós-venda - Planos preventivos', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LPES', TableDescription: 'Pós-venda - Pesquisas', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LINT', TableDescription: 'Áster - Log de integração', TableType: 'bott_NoObject' },
    { TableName: 'SPS_LPOR', TableDescription: 'Pós-venda - Acessos ao portal', TableType: 'bott_NoObject' },
  ],
  fields: {
    '@SPS_LATV': [
      F('Tipo', 'A', 'Tipo do ativo', { size: 3, vv: DOM.tipoAtivo, def: 'EQP' }), F('Familia', 'A', 'Família', { size: 50 }),
      F('Categoria', 'A', 'Categoria', { size: 50 }), F('ItemCode', 'A', 'Item de faturamento', { size: 50 }),
      F('Serie', 'A', 'Nº série / patrimônio', { size: 50 }), F('Placa', 'A', 'Placa', { size: 10 }), F('Chassi', 'A', 'Chassi', { size: 30 }),
      F('Renavam', 'A', 'Renavam', { size: 20 }), F('Marca', 'A', 'Marca', { size: 50 }), F('Modelo', 'A', 'Modelo', { size: 50 }),
      F('Ano', 'A', 'Ano', { size: 4 }), F('Medidor', 'M', 'Horímetro / hodômetro'),
      F('Status', 'A', 'Status', { size: 3, vv: DOM.statusAtivo, def: 'DIS' }), F('ValorMes', 'P', 'Valor mensal'),
      F('ValorDia', 'P', 'Valor diária'), F('Filial', 'N', 'Filial (BPLId)'), F('CtrAtual', 'N', 'Contrato atual'),
      F('Obs', 'T', 'Observações'), F('Versao', 'N', 'Versão do registro'),
      F('ItemBem', 'A', 'Item do bem no B1 (nº série)', { size: 50 }), F('VlrBem', 'P', 'Valor do bem (NF de remessa)'),
      F('QR', 'A', 'Código da etiqueta QR', { size: 40 }),
    ],
    '@SPS_LFAM': [F('Tipo', 'A', 'Tipo do ativo', { size: 3, vv: DOM.tipoAtivo }), F('Caract', 'A', 'Características', { size: 254 })],
    '@SPS_LREG': [
      F('Tipo', 'A', 'Tipo de cobrança', { size: 5, vv: DOM.tipoRegra, def: 'ITEM' }),
      F('ProRata', 'A', 'Forma de pró-rata', { size: 3, vv: DOM.proRata, def: 'LIN' }), F('Tabela', 'T', 'Tabela de pró-rata (JSON)'),
      F('FranqProp', 'A', 'Franquia proporcional', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'S' }), F('Toler', 'N', 'Tolerância (dias)'),
      F('MesesNF', 'A', 'Meses não faturáveis', { size: 40 }), F('Obs', 'T', 'Observações'),
    ],
    '@SPS_LCTR': [
      F('CardCode', 'A', 'Cliente', { size: 15 }), F('CardName', 'A', 'Nome do cliente', { size: 100 }),
      F('Tipo', 'A', 'Tipo de contrato', { size: 3, vv: DOM.tipoContrato, def: 'LOC' }), F('DtInicio', 'D', 'Início da vigência'),
      F('DtFim', 'D', 'Fim da vigência'), F('DtCorte', 'D', 'Data de corte'), F('DiaFat', 'N', 'Dia de faturamento'),
      F('Status', 'A', 'Status', { size: 3, vv: DOM.statusContrato, def: 'RAS' }), F('Filial', 'N', 'Filial (BPLId)'),
      F('Obra', 'A', 'Obra / local de uso', { size: 100 }), F('Indice', 'A', 'Índice de reajuste', { size: 20 }),
      F('ModoFat', 'A', 'Documento gerado', { size: 3, vv: DOM.modoFat, def: 'RAS' }), F('Email', 'A', 'E-mail de cobrança', { size: 100 }),
      F('Obs', 'T', 'Observações'), F('Versao', 'N', 'Versão do registro'),
      F('EndEntrega', 'A', 'Endereço de entrega (B1)', { size: 50 }), F('SlpCode', 'N', 'Vendedor (B1)'), F('CondPgto', 'N', 'Condição de pagamento (B1)'),
      F('Projeto', 'A', 'Projeto (B1)', { size: 20 }),
    ],
    '@SPS_LCT1': [
      F('Familia', 'A', 'Família contratada', { size: 50 }), F('Ativo', 'A', 'Ativo', { size: 50 }), F('AtvDesc', 'A', 'Descrição', { size: 100 }),
      F('ItemCode', 'A', 'Item de faturamento', { size: 50 }), F('Regra', 'A', 'Regra de cobrança', { size: 50 }),
      F('Grupo', 'A', 'Grupo de cobrança', { size: 20 }), F('Valor', 'P', 'Mensalidade'), F('Diaria', 'P', 'Valor da diária'),
      F('Franquia', 'M', 'Franquia mensal'), F('VlrExced', 'P', 'Valor do excedente'), F('DtSaida', 'D', 'Data de entrega'),
      F('DtDevol', 'D', 'Data de devolução'), F('Condutor', 'A', 'Condutor', { size: 100 }), F('Local', 'A', 'Local de uso', { size: 100 }),
      F('StatusL', 'A', 'Status do item', { size: 3, vv: DOM.statusLinha, def: 'PEN' }),
    ],
    '@SPS_LCT2': [
      F('Grupo', 'A', 'Grupo', { size: 20 }), F('Descr', 'A', 'Descrição', { size: 100 }), F('Regra', 'A', 'Regra de cobrança', { size: 50 }),
      F('ItemCode', 'A', 'Item de faturamento', { size: 50 }), F('Valor', 'P', 'Mensalidade do grupo'), F('Diaria', 'P', 'Diária do grupo'),
      F('Franquia', 'M', 'Franquia do grupo'), F('VlrExced', 'P', 'Valor do excedente'),
    ],
    '@SPS_LMOV': [
      F('Tipo', 'A', 'Tipo de movimento', { size: 3, vv: DOM.tipoMov }), F('CtrEntry', 'N', 'Contrato (DocEntry)'), F('CtrLine', 'N', 'Linha do contrato'),
      F('CardName', 'A', 'Cliente', { size: 100 }), F('Ativo', 'A', 'Ativo', { size: 50 }), F('AtivoNovo', 'A', 'Ativo substituto', { size: 50 }),
      F('Data', 'D', 'Data'), F('Medidor', 'M', 'Leitura do medidor'), F('MedidorN', 'M', 'Leitura do substituto'),
      F('Combust', 'A', 'Combustível', { size: 10 }), F('Checklist', 'T', 'Checklist (JSON)'), F('Avarias', 'T', 'Avarias / observações'),
      F('Respons', 'A', 'Responsável do cliente', { size: 100 }), F('DocResp', 'A', 'Documento do responsável', { size: 30 }),
      F('DestAtivo', 'A', 'Status do ativo após', { size: 3 }), F('Assinatura', 'T', 'Assinatura (PNG base64)'), F('Usuario', 'A', 'Usuário', { size: 50 }),
      F('DocTipo', 'A', 'Documento no B1', { size: 20 }), F('DocEntryB1', 'N', 'DocEntry no B1'), F('DocNumB1', 'N', 'Número no B1'),
    ],
    '@SPS_LMED': [
      F('CtrEntry', 'N', 'Contrato (DocEntry)'), F('CtrLine', 'N', 'Linha do contrato'), F('Ativo', 'A', 'Ativo', { size: 50 }),
      F('Comp', 'A', 'Competência AAAAMM', { size: 6 }), F('Data', 'D', 'Data da leitura'), F('LeitIni', 'M', 'Leitura inicial'),
      F('LeitFim', 'M', 'Leitura final'), F('Abat', 'M', 'Abatimento'), F('Origem', 'A', 'Origem', { size: 3 }),
    ],
    '@SPS_LFORA': [
      F('CtrEntry', 'N', 'Contrato (DocEntry)'), F('CtrLine', 'N', 'Linha do contrato'), F('Ativo', 'A', 'Ativo', { size: 50 }),
      F('Ini', 'D', 'Início'), F('Fim', 'D', 'Fim'), F('Motivo', 'A', 'Motivo', { size: 100 }),
    ],
    '@SPS_LFAT': [
      F('CtrEntry', 'N', 'Contrato (DocEntry)'), F('Comp', 'A', 'Competência AAAAMM', { size: 6 }), F('Status', 'A', 'Status', { size: 3, vv: DOM.statusFat }),
      F('DocType', 'A', 'Tipo de documento', { size: 10 }), F('DocEntry', 'N', 'DocEntry do documento'), F('DocNum', 'N', 'Número do documento'),
      F('Valor', 'S', 'Valor'), F('Desc', 'S', 'Desconto'), F('Acres', 'S', 'Acréscimo'), F('Data', 'D', 'Data'),
      F('Detalhe', 'T', 'Memória de cálculo (JSON)'), F('Erro', 'A', 'Erro', { size: 254 }), F('Usuario', 'A', 'Usuário', { size: 50 }),
    ],
    '@SPS_LMUL': [
      F('Ativo', 'A', 'Ativo', { size: 50 }), F('Placa', 'A', 'Placa', { size: 10 }), F('DtInfr', 'D', 'Data da infração'),
      F('HrInfr', 'A', 'Hora da infração', { size: 5 }), F('AIT', 'A', 'Auto de infração', { size: 30 }), F('Descricao', 'A', 'Descrição', { size: 100 }),
      F('Valor', 'S', 'Valor'), F('CtrEntry', 'N', 'Contrato (DocEntry)'), F('CtrLine', 'N', 'Linha do contrato'),
      F('CardName', 'A', 'Cliente', { size: 100 }), F('Condutor', 'A', 'Condutor', { size: 100 }),
      F('Status', 'A', 'Status', { size: 3, vv: DOM.statusMulta, def: 'PEN' }), F('Comp', 'A', 'Competência faturada', { size: 6 }),
      F('RacEntry', 'N', 'Contrato de varejo (DocEntry)'), F('CardCode', 'A', 'Cliente (código)', { size: 15 }), F('CNH', 'A', 'CNH do condutor', { size: 20 }),
      F('DocB1', 'N', 'Nota da cobrança (varejo)'),
    ],
    '@SPS_LCFG': [F('Valor', 'T', 'Valor do parâmetro')],
    '@SPS_LCHA': [
      F('CardCode', 'A', 'Cliente', { size: 15 }), F('CardName', 'A', 'Nome do cliente', { size: 100 }), F('Contato', 'A', 'Contato', { size: 100 }),
      F('Fone', 'A', 'Telefone', { size: 30 }), F('Email', 'A', 'E-mail', { size: 100 }), F('CtrEntry', 'N', 'Contrato (DocEntry)'),
      F('Ativo', 'A', 'Ativo', { size: 50 }), F('Tipo', 'A', 'Tipo', { size: 3, vv: DOM.tipoCha }), F('Origem', 'A', 'Origem', { size: 3, vv: DOM.origemCha }),
      F('Prior', 'A', 'Prioridade', { size: 3, vv: DOM.prioridade, def: 'MED' }), F('Status', 'A', 'Status', { size: 3, vv: DOM.statusCha, def: 'ABE' }),
      F('Assunto', 'A', 'Assunto', { size: 150 }), F('Descricao', 'T', 'Descrição'), F('Parado', 'A', 'Equipamento parado', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'N' }),
      F('Abertura', 'A', 'Aberto em (data e hora)', { size: 16 }), F('PrazoResp', 'A', 'Prazo 1ª resposta', { size: 16 }),
      F('PrazoSol', 'A', 'Prazo de solução', { size: 16 }), F('DtResp', 'A', '1ª resposta em', { size: 16 }), F('DtSol', 'A', 'Resolvido em', { size: 16 }),
      F('Respons', 'A', 'Responsável', { size: 50 }), F('OsEntry', 'N', 'OS gerada'), F('Filial', 'N', 'Filial (BPLId)'), F('Versao', 'N', 'Versão do registro'),
      F('CallID', 'N', 'Chamada de serviço (B1)'), F('Fotos', 'T', 'Fotos enviadas (JSON)'),
    ],
    '@SPS_LCH1': [F('Data', 'A', 'Data e hora', { size: 16 }), F('Usuario', 'A', 'Usuário', { size: 50 }), F('Texto', 'T', 'Texto'),
      F('Publico', 'A', 'Visível ao cliente', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'N' })],
    '@SPS_LOS': [
      F('Tipo', 'A', 'Tipo', { size: 3, vv: DOM.tipoOS }), F('Status', 'A', 'Status', { size: 3, vv: DOM.statusOS, def: 'ABE' }),
      F('Prior', 'A', 'Prioridade', { size: 3, vv: DOM.prioridade, def: 'MED' }), F('CardCode', 'A', 'Cliente', { size: 15 }),
      F('CardName', 'A', 'Nome do cliente', { size: 100 }), F('Email', 'A', 'E-mail do cliente', { size: 100 }), F('CtrEntry', 'N', 'Contrato (DocEntry)'),
      F('CtrLine', 'N', 'Linha do contrato'), F('Ativo', 'A', 'Ativo', { size: 50 }), F('ChaEntry', 'N', 'Chamado (DocEntry)'), F('MovEntry', 'N', 'Movimentação de origem'),
      F('Plano', 'A', 'Plano preventivo', { size: 50 }), F('Tecnico', 'A', 'Técnico', { size: 50 }), F('DtAgenda', 'D', 'Data agendada'),
      F('HrAgenda', 'A', 'Hora agendada', { size: 5 }), F('Duracao', 'N', 'Duração prevista (min)'), F('Local', 'A', 'Local do atendimento', { size: 150 }),
      F('Descricao', 'T', 'Problema / solicitação'), F('Laudo', 'T', 'Laudo / solução'), F('CheckIn', 'A', 'Início (data e hora)', { size: 16 }),
      F('CheckOut', 'A', 'Fim (data e hora)', { size: 16 }), F('Medidor', 'M', 'Leitura no atendimento'), F('Checklist', 'T', 'Checklist (JSON)'),
      F('Fotos', 'T', 'Fotos (JSON)'), F('Respons', 'A', 'Responsável do cliente', { size: 100 }), F('DocResp', 'A', 'Documento do responsável', { size: 30 }),
      F('Assinatura', 'T', 'Assinatura (PNG base64)'), F('Parada', 'A', 'Desconta parada', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'N' }),
      F('DtParada', 'D', 'Parado desde'), F('ForaCode', 'A', 'Registro de dias fora', { size: 50 }),
      F('Orc', 'A', 'Orçamento', { size: 3, vv: DOM.orcamento }), F('OrcAprov', 'A', 'Aprovado / recusado por', { size: 100 }),
      F('Valor', 'S', 'Valor cobrável'), F('DocType', 'A', 'Documento gerado', { size: 10 }), F('DocEntry', 'N', 'DocEntry do documento'),
      F('DocNum', 'N', 'Número do documento'), F('Filial', 'N', 'Filial (BPLId)'), F('Usuario', 'A', 'Usuário', { size: 50 }), F('Versao', 'N', 'Versão do registro'),
      F('ActCode', 'N', 'Atividade (B1)'),
    ],
    '@SPS_LOS1': [
      F('Tipo', 'A', 'Tipo', { size: 3, vv: DOM.tipoItemOS }), F('ItemCode', 'A', 'Item SAP B1', { size: 50 }), F('Descr', 'A', 'Descrição', { size: 100 }),
      F('Qtd', 'Q', 'Quantidade'), F('Preco', 'P', 'Preço unitário'), F('Cobrar', 'A', 'Cobrar do cliente', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'N' }),
    ],
    '@SPS_LTEC': [
      F('Login', 'A', 'Usuário do Áster', { size: 50 }), F('Fone', 'A', 'Telefone', { size: 30 }), F('Email', 'A', 'E-mail', { size: 100 }),
      F('Especial', 'A', 'Especialidade', { size: 100 }), F('Filial', 'N', 'Filial (BPLId)'), F('Ativo', 'A', 'Ativo', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'S' }),
      F('EmpID', 'N', 'Funcionário (B1)'),
    ],
    '@SPS_LPLN': [
      F('Familia', 'A', 'Família', { size: 50 }), F('IntMed', 'M', 'Intervalo (h ou km)'), F('IntDias', 'N', 'Intervalo (dias)'),
      F('Aviso', 'N', 'Avisar antes (%)'), F('Checklist', 'T', 'Checklist'), F('Ativo', 'A', 'Ativo', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'S' }),
    ],
    '@SPS_LPES': [
      F('OsEntry', 'N', 'OS (DocEntry)'), F('ChaEntry', 'N', 'Chamado (DocEntry)'), F('CardCode', 'A', 'Cliente', { size: 15 }),
      F('CardName', 'A', 'Nome do cliente', { size: 100 }), F('Email', 'A', 'E-mail', { size: 100 }), F('Tecnico', 'A', 'Técnico', { size: 50 }),
      F('Enviada', 'D', 'Enviada em'), F('Nota', 'N', 'Nota (0 a 10)'), F('Comentario', 'T', 'Comentário'), F('Respondida', 'A', 'Respondida em', { size: 16 }),
    ],
    '@SPS_LINT': [
      F('Tipo', 'A', 'Integração', { size: 20 }), F('Ref', 'A', 'Registro no Áster', { size: 30 }), F('Objeto', 'A', 'Objeto do B1', { size: 40 }),
      F('Status', 'A', 'Status', { size: 3, vv: DOM.statusInt }), F('DocEntry', 'N', 'Chave no B1'), F('DocNum', 'N', 'Número no B1'),
      F('Erro', 'A', 'Erro', { size: 254 }), F('Data', 'A', 'Data e hora', { size: 16 }), F('Usuario', 'A', 'Usuário', { size: 50 }), F('Tentativas', 'N', 'Tentativas'),
    ],
    '@SPS_LPOR': [
      F('CardCode', 'A', 'Cliente', { size: 15 }), F('CardName', 'A', 'Nome do cliente', { size: 100 }), F('Nome', 'A', 'Contato', { size: 100 }),
      F('Email', 'A', 'E-mail', { size: 100 }), F('Fone', 'A', 'Telefone', { size: 30 }), F('Codigo', 'A', 'Código de acesso (resumo)', { size: 64 }),
      F('Sessao', 'A', 'Sessão (resumo)', { size: 64 }), F('SessaoExp', 'A', 'Sessão válida até', { size: 16 }), F('UltAcesso', 'A', 'Último acesso', { size: 16 }),
      F('Falhas', 'N', 'Tentativas erradas'), F('Bloqueio', 'A', 'Bloqueado até', { size: 16 }), F('Ativo', 'A', 'Ativo', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'S' }),
    ],
    // Campos de usuário em objetos nativos. Os de OINV valem para todos os documentos de marketing (pedido, entrega, devolução, NF, esboço).
    OINV: [F('SPS_CtrEntry', 'N', 'Contrato de locação'), F('SPS_Comp', 'A', 'Competência da locação', { size: 6 }), F('SPS_OsEntry', 'N', 'Ordem de serviço'),
      F('SPS_MovEntry', 'N', 'Movimentação de locação')],
    OWTR: [F('SPS_CtrEntry', 'N', 'Contrato de locação'), F('SPS_MovEntry', 'N', 'Movimentação de locação')],
    OSCL: [F('SPS_ChaEntry', 'N', 'Chamado do Áster'), F('SPS_CtrEntry', 'N', 'Contrato de locação'), F('SPS_Parado', 'A', 'Equipamento parado', { size: 1, vv: { S: 'Sim', N: 'Não' } })],
    OCLG: [F('SPS_OsEntry', 'N', 'Ordem de serviço do Áster')],
  },
  udos: [
    { Code: 'SPSLATV', Name: 'Locação - Ativos', TableName: 'SPS_LATV', ObjectType: 'boud_MasterData', CanFind: 'tYES', CanDelete: 'tNO', CanLog: 'tYES',
      UserObjectMD_FindColumns: [{ ColumnAlias: 'Code' }, { ColumnAlias: 'Name' }, { ColumnAlias: 'U_Placa' }, { ColumnAlias: 'U_Serie' }] },
    { Code: 'SPSLREG', Name: 'Locação - Regras cobrança', TableName: 'SPS_LREG', ObjectType: 'boud_MasterData', CanFind: 'tYES', CanDelete: 'tNO', CanLog: 'tYES',
      UserObjectMD_FindColumns: [{ ColumnAlias: 'Code' }, { ColumnAlias: 'Name' }] },
    { Code: 'SPSLCTR', Name: 'Locação - Contratos', TableName: 'SPS_LCTR', ObjectType: 'boud_Document', CanFind: 'tYES', CanCancel: 'tYES', CanClose: 'tYES',
      CanLog: 'tYES', ManageSeries: 'tYES',
      UserObjectMD_ChildTables: [{ TableName: 'SPS_LCT1', ObjectName: 'SPS_LCT1' }, { TableName: 'SPS_LCT2', ObjectName: 'SPS_LCT2' }],
      UserObjectMD_FindColumns: [{ ColumnAlias: 'U_CardCode' }, { ColumnAlias: 'U_CardName' }] },
    { Code: 'SPSLMOV', Name: 'Locação - Movimentações', TableName: 'SPS_LMOV', ObjectType: 'boud_Document', CanFind: 'tYES', CanCancel: 'tYES', CanLog: 'tYES',
      ManageSeries: 'tYES', UserObjectMD_FindColumns: [{ ColumnAlias: 'U_Ativo' }, { ColumnAlias: 'U_CardName' }] },
    { Code: 'SPSLCHA', Name: 'Pós-venda - Chamados', TableName: 'SPS_LCHA', ObjectType: 'boud_Document', CanFind: 'tYES', CanCancel: 'tYES', CanLog: 'tYES',
      ManageSeries: 'tYES', UserObjectMD_ChildTables: [{ TableName: 'SPS_LCH1', ObjectName: 'SPS_LCH1' }],
      UserObjectMD_FindColumns: [{ ColumnAlias: 'U_CardName' }, { ColumnAlias: 'U_Assunto' }] },
    { Code: 'SPSLOS', Name: 'Pós-venda - Ordens de serviço', TableName: 'SPS_LOS', ObjectType: 'boud_Document', CanFind: 'tYES', CanCancel: 'tYES', CanLog: 'tYES',
      ManageSeries: 'tYES', UserObjectMD_ChildTables: [{ TableName: 'SPS_LOS1', ObjectName: 'SPS_LOS1' }],
      UserObjectMD_FindColumns: [{ ColumnAlias: 'U_CardName' }, { ColumnAlias: 'U_Ativo' }, { ColumnAlias: 'U_Tecnico' }] },
  ],
};

/* ---- Versão 6: melhorias pedidas pela Macromaq (ver docs/proximas-etapas/01-levantamento-macromaq.md) ---- */
const v6 = {
  tables: [
    ['SPS_LOPE', 'Locação - Operadores'], ['SPS_LAPO', 'Locação - Apontamento de horas'], ['SPS_LFAJ', 'Locação - Ajustes de faturamento'],
    ['SPS_LDOC', 'Frota - Obrigações dos veículos'], ['SPS_LCAL', 'Frota - Calendário de licenciamento'],
  ],
  fields: {
    // fotos (no SAP real: anexos nativos Attachments2 + número do anexo; no protótipo ficam no registro)
    '@SPS_LMOV': [F('Fotos', 'T', 'Fotos (JSON)')],
    // leitura lançada no campo com foto, conferida no escritório antes de valer no faturamento
    '@SPS_LMED': [F('Situacao', 'A', 'Situação', { size: 3, vv: DOM.situacaoLeit, def: 'CON' }), F('Foto', 'T', 'Foto do painel'), F('LancPor', 'A', 'Lançada por', { size: 50 }),
      F('ConfPor', 'A', 'Conferida por', { size: 50 }), F('DtConf', 'A', 'Conferida em', { size: 16 }), F('Obs', 'A', 'Observação', { size: 254 })],
    // mão de obra como linha do contrato, ligada à máquina
    '@SPS_LCT1': [F('TipoLinha', 'A', 'Tipo da linha', { size: 3, vv: DOM.tipoLinha, def: 'EQP' }), F('Maquina', 'A', 'Máquina operada', { size: 50 }),
      F('Operador', 'A', 'Operador', { size: 50 }), F('UnidCobr', 'A', 'Unidade de cobrança', { size: 1, vv: DOM.unidCobr }), F('Jornada', 'M', 'Jornada (h/dia)'),
      F('VlrExtra', 'P', 'Valor da hora extra')],
    '@SPS_LCTR': [F('Conferir', 'A', 'Conferir antes de faturar (S/N; vazio = padrão)', { size: 1 })],
    '@SPS_LFAT': [F('DocEntry2', 'N', 'DocEntry do doc. de serviço'), F('DocNum2', 'N', 'Número do doc. de serviço'), F('LibPor', 'A', 'Liberada por', { size: 50 }),
      F('DtLib', 'A', 'Liberada em', { size: 16 }), F('ValorCalc', 'S', 'Valor calculado na liberação')],
    '@SPS_LOPE': [F('EmpID', 'N', 'Funcionário (B1)'), F('Fone', 'A', 'Telefone', { size: 30 }), F('CNH', 'A', 'CNH / categoria', { size: 30 }), F('CNHVal', 'D', 'Validade da CNH'),
      F('Habilit', 'A', 'Habilitações (NR-11, NR-12…)', { size: 150 }), F('HabVal', 'D', 'Validade das habilitações'), F('Ativo', 'A', 'Ativo', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'S' })],
    '@SPS_LAPO': [F('CtrEntry', 'N', 'Contrato (DocEntry)'), F('CtrLine', 'N', 'Linha de mão de obra'), F('Operador', 'A', 'Operador', { size: 50 }), F('Data', 'D', 'Data'),
      F('Comp', 'A', 'Competência AAAAMM', { size: 6 }), F('HrNorm', 'M', 'Horas normais'), F('HrExtra', 'M', 'Horas extras'), F('Obs', 'A', 'Observação', { size: 254 }),
      F('Situacao', 'A', 'Situação', { size: 3, vv: DOM.situacaoApo, def: 'LAN' }), F('LancPor', 'A', 'Lançado por', { size: 50 }), F('AprPor', 'A', 'Aprovado por', { size: 50 })],
    '@SPS_LFAJ': [F('Parcela', 'A', 'Parcela (contrato-competência)', { size: 30 }), F('Linha', 'N', 'Linha do cálculo'), F('Descr', 'A', 'Linha', { size: 150 }),
      F('Tipo', 'A', 'Ajuste', { size: 3, vv: DOM.ajusteFat }), F('VlrOrig', 'S', 'Valor calculado'), F('VlrFinal', 'S', 'Valor cobrado'),
      F('Motivo', 'A', 'Motivo', { size: 3, vv: DOM.motivoAjuste }), F('Obs', 'A', 'Observação', { size: 254 }), F('Usuario', 'A', 'Usuário', { size: 50 }), F('Data', 'A', 'Data e hora', { size: 16 })],
    '@SPS_LDOC': [F('Ativo', 'A', 'Veículo', { size: 50 }), F('Tipo', 'A', 'Obrigação', { size: 4, vv: DOM.tipoDocVei }), F('Exercicio', 'A', 'Exercício', { size: 4 }),
      F('Venc', 'D', 'Vencimento'), F('Valor', 'S', 'Valor'), F('Status', 'A', 'Situação', { size: 3, vv: DOM.statusDocVei, def: 'PEN' }), F('DtPag', 'D', 'Pago em'),
      F('VlrPago', 'S', 'Valor pago'), F('Anexo', 'T', 'Comprovante / documento'), F('DocB1', 'N', 'Esboço de conta a pagar (B1)'), F('Obs', 'A', 'Observação', { size: 254 })],
    '@SPS_LCAL': [F('UF', 'A', 'UF', { size: 2 }), F('Final', 'A', 'Final da placa', { size: 1 }), F('MesLic', 'N', 'Mês do licenciamento'), F('MesIPVA', 'N', 'Mês do IPVA (cota única)')],
    // oficina e geolocalização
    '@SPS_LATV': [F('UF', 'A', 'UF de registro (veículo)', { size: 2 }), F('CCusto', 'A', 'Centro de custo (B1)', { size: 20 })],
    '@SPS_LOS': [F('DocSaida', 'N', 'Saída de mercadorias (B1)'), F('DocCompra', 'A', 'Pedidos de compra (B1)', { size: 100 }), F('LatIni', 'A', 'Latitude no início', { size: 20 }),
      F('LonIni', 'A', 'Longitude no início', { size: 20 }), F('LatFim', 'A', 'Latitude no fim', { size: 20 }), F('LonFim', 'A', 'Longitude no fim', { size: 20 }),
      F('DistObra', 'N', 'Distância da obra no início (m)')],
    '@SPS_LOS1': [F('Fornecedor', 'A', 'Fornecedor (terceiro)', { size: 15 }), F('Baixar', 'A', 'Baixar do estoque', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'N' })],
    '@SPS_LTEC': [F('GeoAceite', 'A', 'Termo de localização aceito em', { size: 16 })],
    OIGE: [F('SPS_OsEntry', 'N', 'Ordem de serviço')],
    OINV: [F('SPS_DocVei', 'A', 'Documento de veículo (Áster)', { size: 30 })],
    OPOR: [F('SPS_OsEntry', 'N', 'Ordem de serviço')],
    CRD1: [F('SPS_Lat', 'A', 'Latitude da obra', { size: 20 }), F('SPS_Lon', 'A', 'Longitude da obra', { size: 20 })],
  },
};
for (const [TableName, TableDescription] of v6.tables) SCHEMA.tables.push({ TableName, TableDescription, TableType: 'bott_NoObject' });
for (const [t, fs] of Object.entries(v6.fields)) (SCHEMA.fields[t] ||= []).push(...fs);

/* ---- Versão 7: pontos da rescisão com a Loc1 (gestão do contrato, reajuste, carteira, pendências, chamado avulso, API) ---- */
const v7 = {
  tables: [['SPS_LIND', 'Locação - Índices de reajuste'], ['SPS_LREJ', 'Locação - Reajustes aplicados'], ['SPS_LPEN', 'Locação - Pendências de faturamento']],
  fields: {
    '@SPS_LCTR': [F('Gestor', 'A', 'Gestor do contrato (usuário)', { size: 50 }), F('Equipe', 'A', 'Equipe técnica responsável', { size: 30 }),
      F('Regiao', 'A', 'Região', { size: 30 }), F('DtBase', 'D', 'Data-base do reajuste'), F('UltReaj', 'D', 'Último reajuste'),
      F('ExtId', 'A', 'Código no sistema comercial (Salesforce)', { size: 50 })],
    '@SPS_LCHA': [F('Equipe', 'A', 'Equipe', { size: 30 }), F('Regiao', 'A', 'Região', { size: 30 }), F('Gestor', 'A', 'Gestor', { size: 50 }),
      F('Empresa', 'A', 'Empresa (não cliente)', { size: 100 }), F('CNPJ', 'A', 'CNPJ/CPF (não cliente)', { size: 20 })],
    '@SPS_LOS': [F('Equipe', 'A', 'Equipe', { size: 30 }), F('Regiao', 'A', 'Região', { size: 30 }), F('Gestor', 'A', 'Gestor', { size: 50 })],
    '@SPS_LTEC': [F('Equipe', 'A', 'Equipe', { size: 30 })],
    '@SPS_LIND': [F('Indice', 'A', 'Índice', { size: 20 }), F('Comp', 'A', 'Mês AAAAMM', { size: 6 }), F('Pct', 'M', 'Variação no mês (%)')],
    '@SPS_LREJ': [F('CtrEntry', 'N', 'Contrato'), F('Data', 'D', 'Data'), F('Indice', 'A', 'Índice', { size: 20 }), F('Pct', 'M', 'Percentual aplicado'),
      F('Antes', 'T', 'Valores antes (JSON)'), F('Depois', 'T', 'Valores depois (JSON)'), F('Usuario', 'A', 'Usuário', { size: 50 }),
      F('Modo', 'A', 'Aplicado', { size: 3, vv: { MAN: 'Manual', AUT: 'Automático' } })],
    '@SPS_LPEN': [F('CtrEntry', 'N', 'Contrato'), F('CompOrig', 'A', 'Competência de origem', { size: 6 }), F('CompDest', 'A', 'Cobrar a partir de', { size: 6 }),
      F('Descr', 'A', 'Descrição', { size: 150 }), F('ItemCode', 'A', 'Item', { size: 50 }), F('Valor', 'S', 'Valor'), F('Servico', 'A', 'Serviço', { size: 1 }),
      F('Status', 'A', 'Situação', { size: 3, vv: DOM.statusPend, def: 'ABE' }), F('Parcela', 'A', 'Cobrada na parcela', { size: 30 }),
      F('Motivo', 'A', 'Motivo', { size: 3, vv: DOM.motivoAjuste }), F('Obs', 'A', 'Observação', { size: 254 })],
  },
};
for (const [TableName, TableDescription] of v7.tables) SCHEMA.tables.push({ TableName, TableDescription, TableType: 'bott_NoObject' });
for (const [t, fs] of Object.entries(v7.fields)) (SCHEMA.fields[t] ||= []).push(...fs);

/* ---- Versão 8: produto configurável por cliente (segmento, módulos) e checklists como cadastro ---- */
SCHEMA.tables.push({ TableName: 'SPS_LCHK', TableDescription: 'Áster - Checklists', TableType: 'bott_NoObject' });
SCHEMA.fields['@SPS_LCHK'] = [F('Uso', 'A', 'Onde é usado', { size: 3, vv: { MOV: 'Movimentação', OS: 'Ordem de serviço' } }),
  F('TipoAtivo', 'A', 'Tipo de ativo (vazio = todos)', { size: 3 }), F('Familia', 'A', 'Família (vazio = todas)', { size: 50 }),
  F('TipoOS', 'A', 'Tipo de OS (vazio = todos)', { size: 3 }), F('Itens', 'T', 'Itens (JSON)'), F('Ativo', 'A', 'Ativo', { size: 1, vv: { S: 'Sim', N: 'Não' }, def: 'S' })];

/* ---- Versão 9: varejo de veículos (ver docs/proximas-etapas/04-especificacao-varejo-veiculos.md) ---- */
{
  const SN = { S: 'Sim', N: 'Não' };
  for (const [TableName, TableDescription, TableType] of [['SPS_LLOJ', 'Varejo - Lojas', 'bott_NoObject'], ['SPS_LCAT', 'Varejo - Categorias', 'bott_NoObject'],
    ['SPS_LTAR', 'Varejo - Tarifário', 'bott_NoObject'], ['SPS_LTA1', 'Varejo - Tarifas por categoria', 'bott_NoObject'], ['SPS_LADI', 'Varejo - Adicionais', 'bott_NoObject'],
    ['SPS_LTRL', 'Varejo - Devolução entre lojas', 'bott_NoObject'], ['SPS_LRES', 'Varejo - Reservas', 'bott_Document'], ['SPS_LRE1', 'Varejo - Adicionais da reserva', 'bott_DocumentLines'],
    ['SPS_LRAC', 'Varejo - Contratos', 'bott_Document'], ['SPS_LRA1', 'Varejo - Condutores', 'bott_DocumentLines'], ['SPS_LRA2', 'Varejo - Cobranças', 'bott_DocumentLines'],
    ['SPS_LRA3', 'Varejo - Pagamentos', 'bott_DocumentLines'], ['SPS_LACO', 'Varejo - Acordos corporativos', 'bott_NoObject'], ['SPS_LPED', 'Varejo - Pedágios', 'bott_NoObject']]) SCHEMA.tables.push({ TableName, TableDescription, TableType });
  Object.assign(SCHEMA.fields, {
    '@SPS_LLOJ': [F('Filial', 'N', 'Filial (BPLId)'), F('Deposito', 'A', 'Depósito', { size: 8 }), F('Endereco', 'A', 'Endereço', { size: 150 }), F('Cidade', 'A', 'Cidade', { size: 50 }),
      F('UF', 'A', 'UF', { size: 2 }), F('Fone', 'A', 'Telefone', { size: 30 }), F('Horario', 'A', 'Horário', { size: 100 }), F('Aeroporto', 'A', 'Aeroporto', { size: 1, vv: SN }),
      F('AceitaDev', 'A', 'Recebe devolução de outras lojas', { size: 1, vv: SN, def: 'S' }), F('Ativa', 'A', 'Ativa', { size: 1, vv: SN, def: 'S' })],
    '@SPS_LCAT': [F('Acriss', 'A', 'ACRISS', { size: 4 }), F('Exemplo', 'A', 'Modelos de exemplo', { size: 100 }), F('Passag', 'N', 'Passageiros'), F('Malas', 'N', 'Malas'),
      F('Cambio', 'A', 'Câmbio', { size: 1, vv: { M: 'Manual', A: 'Automático' } }), F('ArCond', 'A', 'Ar-condicionado', { size: 1, vv: SN }), F('IdadeMin', 'N', 'Idade mínima'),
      F('HabMin', 'N', 'Anos de habilitação'), F('Ordem', 'N', 'Ordem (upgrade)'), F('Garantia', 'S', 'Garantia padrão'), F('ItemDiaria', 'A', 'Item da diária', { size: 50 }),
      F('Ativa', 'A', 'Ativa', { size: 1, vv: SN, def: 'S' })],
    '@SPS_LTAR': [F('Canal', 'A', 'Canal', { size: 3 }), F('Loja', 'A', 'Loja', { size: 20 }), F('CardCode', 'A', 'Acordo corporativo', { size: 15 }), F('VigIni', 'D', 'Vigência início'),
      F('VigFim', 'D', 'Vigência fim'), F('Prioridade', 'N', 'Prioridade'), F('Ativa', 'A', 'Ativa', { size: 1, vv: SN, def: 'S' })],
    '@SPS_LTA1': [F('Tabela', 'A', 'Tabela', { size: 30 }), F('Categoria', 'A', 'Categoria', { size: 20 }), F('Plano', 'A', 'Plano de km', { size: 3, vv: { KML: 'Km livre', KMC: 'Km controlado' } }),
      F('Diaria', 'P', 'Diária'), F('Semanal', 'P', 'Diária a partir de 7 dias'), F('Mensal', 'P', 'Diária a partir de 30 dias'), F('KmDia', 'M', 'Km por diária'), F('VlrKm', 'P', 'Valor do km excedente'),
      F('HoraExtra', 'P', 'Hora extra')],
    '@SPS_LADI': [F('Tipo', 'A', 'Tipo', { size: 4 }), F('Cobranca', 'A', 'Cobrança', { size: 3 }), F('Valor', 'P', 'Valor'), F('Teto', 'P', 'Teto por locação'), F('Franquia', 'S', 'Franquia (proteção)'),
      F('Obrig', 'A', 'Obrigatório', { size: 1, vv: SN }), F('ItemCode', 'A', 'Item de faturamento', { size: 50 }), F('Ativo', 'A', 'Ativo', { size: 1, vv: SN, def: 'S' })],
    '@SPS_LACO': [F('CardCode', 'A', 'Empresa (cliente SAP)', { size: 15 }), F('Faturamento', 'A', 'Faturamento', { size: 3, vv: { MEN: 'Fatura mensal', BAL: 'Paga no balcão' }, def: 'MEN' }),
      F('Garantia', 'A', 'Exige garantia', { size: 1, vv: SN, def: 'N' }), F('Prazo', 'N', 'Prazo de vencimento (dias)'), F('Ativo', 'A', 'Ativo', { size: 1, vv: SN, def: 'S' })],
    '@SPS_LPED': [F('Placa', 'A', 'Placa', { size: 10 }), F('Ativo', 'A', 'Carro', { size: 50 }), F('DtHora', 'A', 'Passagem', { size: 16 }), F('Praca', 'A', 'Praça', { size: 100 }),
      F('Valor', 'P', 'Valor'), F('RacEntry', 'N', 'Contrato de varejo'), F('CardCode', 'A', 'Cliente', { size: 15 }),
      F('Status', 'A', 'Situação', { size: 3, vv: { PEN: 'A repassar', COB: 'No contrato', FAT: 'Faturado', EMP: 'Custo da empresa' } }), F('DocB1', 'N', 'Nota no SAP B1'),
      F('Lote', 'A', 'Importação', { size: 30 })],
    '@SPS_LTRL': [F('LojaOrig', 'A', 'Loja de retirada', { size: 20 }), F('LojaDest', 'A', 'Loja de devolução', { size: 20 }), F('Valor', 'P', 'Taxa'), F('Permitido', 'A', 'Permitido', { size: 1, vv: SN, def: 'S' })],
    '@SPS_LRES': [F('CardCode', 'A', 'Cliente', { size: 15 }), F('Nome', 'A', 'Nome', { size: 100 }), F('Doc', 'A', 'CPF/CNPJ', { size: 20 }), F('Email', 'A', 'E-mail', { size: 100 }),
      F('Fone', 'A', 'Telefone', { size: 30 }), F('Canal', 'A', 'Canal', { size: 3 }), F('Categoria', 'A', 'Categoria', { size: 20 }), F('LojaRet', 'A', 'Loja de retirada', { size: 20 }),
      F('DtRet', 'A', 'Retirada', { size: 16 }), F('LojaDev', 'A', 'Loja de devolução', { size: 20 }), F('DtDev', 'A', 'Devolução', { size: 16 }), F('Tarifa', 'A', 'Tabela', { size: 30 }),
      F('Plano', 'A', 'Plano de km', { size: 3 }), F('ValorPrev', 'S', 'Valor previsto'), F('Status', 'A', 'Situação', { size: 3 }), F('RacEntry', 'N', 'Contrato'), F('Obs', 'A', 'Observação', { size: 254 }),
      F('Versao', 'N', 'Versão')],
    '@SPS_LRE1': [F('Adicional', 'A', 'Adicional', { size: 30 }), F('Qtd', 'N', 'Quantidade')],
    '@SPS_LRAC': [F('ResEntry', 'N', 'Reserva'), F('CardCode', 'A', 'Cliente', { size: 15 }), F('CardName', 'A', 'Nome', { size: 100 }), F('Canal', 'A', 'Canal', { size: 3 }),
      F('LojaRet', 'A', 'Loja de retirada', { size: 20 }), F('DtRet', 'A', 'Retirada', { size: 16 }), F('LojaDevPrev', 'A', 'Devolução prevista (loja)', { size: 20 }),
      F('DtDevPrev', 'A', 'Devolução prevista', { size: 16 }), F('LojaDev', 'A', 'Loja de devolução', { size: 20 }), F('DtDev', 'A', 'Devolução', { size: 16 }),
      F('Categoria', 'A', 'Categoria reservada', { size: 20 }), F('CatCarro', 'A', 'Categoria do carro entregue', { size: 20 }), F('Ativo', 'A', 'Carro', { size: 50 }), F('Placa', 'A', 'Placa', { size: 10 }),
      F('KmRet', 'M', 'Km na retirada'), F('KmDev', 'M', 'Km na devolução'), F('CombRet', 'N', 'Combustível na retirada (oitavos)'), F('CombDev', 'N', 'Combustível na devolução (oitavos)'),
      F('Tarifa', 'A', 'Tabela', { size: 30 }), F('Plano', 'A', 'Plano de km', { size: 3 }), F('Adicionais', 'A', 'Adicionais (código:qtd;...)', { size: 254 }),
      F('Garantia', 'A', 'Garantia', { size: 3 }), F('GarValor', 'S', 'Valor da garantia'), F('PreAutId', 'A', 'Pré-autorização', { size: 60 }), F('PreAutSt', 'A', 'Situação da pré-autorização', { size: 3 }),
      F('ChkRet', 'T', 'Vistoria de retirada (JSON)'), F('ChkDev', 'T', 'Vistoria de devolução (JSON)'), F('FotosRet', 'T', 'Fotos da retirada'), F('FotosDev', 'T', 'Fotos da devolução'),
      F('Total', 'S', 'Total'), F('Desconto', 'S', 'Desconto'), F('Pago', 'S', 'Pago'), F('DocType', 'A', 'Documento', { size: 3 }), F('DocEntryB1', 'N', 'Documento no SAP'), F('DocNumB1', 'N', 'Número no SAP'),
      F('Acordo', 'A', 'Acordo corporativo', { size: 30 }), F('Assinatura', 'T', 'Assinatura'), F('Status', 'A', 'Situação', { size: 3 }), F('Obs', 'A', 'Observação', { size: 254 }), F('Versao', 'N', 'Versão')],
    '@SPS_LRA1': [F('Nome', 'A', 'Nome', { size: 100 }), F('Doc', 'A', 'CPF', { size: 20 }), F('DtNasc', 'D', 'Nascimento'), F('CNH', 'A', 'CNH', { size: 20 }), F('CnhCat', 'A', 'Categoria', { size: 2 }),
      F('CnhVal', 'D', 'Validade da CNH'), F('CnhPrim', 'D', 'Primeira habilitação'), F('Principal', 'A', 'Principal', { size: 1, vv: SN })],
    '@SPS_LRA2': [F('Tipo', 'A', 'Tipo', { size: 4 }), F('Descr', 'A', 'Descrição', { size: 150 }), F('Qtd', 'M', 'Quantidade'), F('Preco', 'P', 'Preço'), F('Total', 'S', 'Total'),
      F('ItemCode', 'A', 'Item', { size: 50 }), F('Memoria', 'T', 'Memória de cálculo')],
    '@SPS_LRA3': [F('Data', 'A', 'Data e hora', { size: 16 }), F('Forma', 'A', 'Forma', { size: 3 }), F('Tipo', 'A', 'Movimento', { size: 6 }), F('Valor', 'S', 'Valor'),
      F('TransId', 'A', 'Transação no gateway', { size: 60 }), F('Status', 'A', 'Situação', { size: 3 }), F('DocB1', 'N', 'Recebimento no SAP')],
  });
  SCHEMA.fields['@SPS_LATV'].push(F('CatVar', 'A', 'Categoria de varejo', { size: 20 }), F('Loja', 'A', 'Loja', { size: 20 }), F('Tanque', 'M', 'Tanque (litros)'),
    F('Varejo', 'A', 'Disponível no varejo', { size: 1, vv: SN }), F('RacAtual', 'N', 'Contrato de varejo atual'));
  (SCHEMA.fields.OINV ||= []).push(F('SPS_RacEntry', 'N', 'Contrato de varejo (Áster)'));
  (SCHEMA.fields.ORCT ||= []).push(F('SPS_RacEntry', 'N', 'Contrato de varejo (Áster)'), F('SPS_TransId', 'A', 'Transação no gateway', { size: 60 }));
  (SCHEMA.fields.OCRD ||= []).push(F('SPS_Varejo', 'A', 'Cliente do varejo', { size: 1, vv: SN }), F('SPS_DtNasc', 'D', 'Data de nascimento'));
  SCHEMA.udos.push(
    { Code: 'SPSLRES', Name: 'Varejo - Reservas', TableName: 'SPS_LRES', ObjectType: 'boud_Document', CanFind: 'tYES', CanCancel: 'tYES', CanLog: 'tYES', ManageSeries: 'tYES',
      UserObjectMD_ChildTables: [{ TableName: 'SPS_LRE1', ObjectName: 'SPS_LRE1' }], UserObjectMD_FindColumns: [{ ColumnAlias: 'U_Nome' }, { ColumnAlias: 'U_Doc' }] },
    { Code: 'SPSLRAC', Name: 'Varejo - Contratos', TableName: 'SPS_LRAC', ObjectType: 'boud_Document', CanFind: 'tYES', CanCancel: 'tYES', CanLog: 'tYES', ManageSeries: 'tYES',
      UserObjectMD_ChildTables: [{ TableName: 'SPS_LRA1', ObjectName: 'SPS_LRA1' }, { TableName: 'SPS_LRA2', ObjectName: 'SPS_LRA2' }, { TableName: 'SPS_LRA3', ObjectName: 'SPS_LRA3' }],
      UserObjectMD_FindColumns: [{ ColumnAlias: 'U_CardName' }, { ColumnAlias: 'U_Placa' }] });
}

const FTYPE = { A: ['db_Alpha', 'st_None'], N: ['db_Numeric', 'st_None'], D: ['db_Date', 'st_None'], P: ['db_Float', 'st_Price'],
  Q: ['db_Float', 'st_Quantity'], M: ['db_Float', 'st_Measurement'], S: ['db_Float', 'st_Sum'], T: ['db_Memo', 'st_None'] };

export function fieldMD(table, f) {
  const [Type, SubType] = FTYPE[f.t];
  const md = { Name: f.n, Description: f.d.slice(0, 30), TableName: table, Type, SubType };
  if (f.t === 'A') md.EditSize = f.size;
  if (f.t === 'N') md.EditSize = 11;
  if (f.vv) md.ValidValuesMD = Object.entries(f.vv).map(([Value, Description]) => ({ Value, Description: Description.slice(0, 30) }));
  if (f.def) md.DefaultValue = f.def;
  return md;
}

export const CFG_DEFAULTS = {
  EMPRESA: '',
  ITEM_MULTA: '',
  USAGE: '',
  DIAS_ALERTA_FAT: '7',
  CHK_EQP: ['Limpeza geral', 'Nível de óleo e fluidos', 'Sem vazamentos', 'Pneus / esteiras', 'Implementos e acessórios', 'Funcionamento geral', 'Manual e documentação'].join('\n'),
  CHK_VEI: ['Documento (CRLV)', 'Pneus e estepe', 'Macaco, triângulo e chave de roda', 'Lataria sem avarias', 'Vidros e retrovisores', 'Faróis e lanternas', 'Limpeza interna', 'Tapetes'].join('\n'),
  // pós-venda: prazos de SLA em horas corridas (primeira resposta / solução) por prioridade
  SLA_URG: '1/8',
  SLA_ALT: '2/24',
  SLA_MED: '4/48',
  SLA_BAI: '8/96',
  ITEM_SERVICO: 'SLOC800',
  PESQ_AUTO: 'S',
  CHK_OS_COR: ['Equipamento identificado (série/placa)', 'Defeito reproduzido', 'Causa identificada', 'Peças substituídas testadas', 'Teste de funcionamento final', 'Local limpo e organizado'].join('\n'),
  CHK_OS_INS: ['Equipamento conferido na chegada', 'Operador do cliente orientado', 'Itens de segurança apresentados', 'Teste de funcionamento com o cliente'].join('\n'),
  CHK_OS_VIS: ['Estado geral', 'Uso conforme contrato', 'Horímetro / hodômetro conferido', 'Sinais de mau uso'].join('\n'),
  CHK_OS_INT: ['Diagnóstico registrado', 'Peças substituídas conferidas', 'Teste de funcionamento', 'Limpeza e lubrificação', 'Liberado para locação'].join('\n'),
  CHK_OS_REP: ['Avaria registrada com fotos', 'Causa (desgaste normal ou mau uso)', 'Reparo executado', 'Teste de funcionamento final'].join('\n'),
  // integração com o SAP B1 (de-para com cadastros nativos; vazio = usar o padrão do B1)
  B1_FILIAL: '',
  B1_SERIE_LOC: '',
  B1_SERIE_SRV: '',
  B1_SERIE_REM: '',
  B1_SERIE_RET: '',
  B1_USAGE_SRV: '',
  B1_USAGE_REM: '',
  B1_USAGE_RET: '',
  B1_FORMA_PGTO: '',
  B1_COND_PGTO: '',
  B1_VENDEDOR: '',
  B1_REMESSA: 'NAO',
  B1_ANEXOS: 'N',
  B1_DEP_PATIO: '',
  B1_DEP_LOCACAO: '',
  PV_SERVICECALL: 'N',
  PV_CALL_TIPO: '',
  PV_CALL_ORIGEM: '',
  PV_CALL_PROBLEMA: '',
  PV_ATIVIDADE: 'N',
  PV_ATV_TIPO: '',
  // preventiva: "S" gera a OS sozinha quando o equipamento passa do intervalo (sem técnico; o coordenador agenda)
  PREV_AUTO: 'N',
  // portal do cliente: horas de validade da sessão
  PORTAL_HORAS: '12',
  // v6 — leituras de campo, mão de obra, conferência, veículos, oficina e localização
  LEIT_CONFERENCIA: 'S',
  LEIT_FOTO_OBRIG: 'S',
  VIST_FOTO_OBRIG: 'N',
  ITEM_MO: 'SLOC810',
  MO_DOC_SEPARADO: 'S',
  FAT_CONFERENCIA: 'FRANQUIA',
  FAT_ALCADA_ABONO: '1000',
  VEI_ALERTA_DIAS: '30',
  VEI_FORNECEDOR: '',
  VEI_CONTA: '',
  OFI_DEP_PECAS: '',
  OFI_DIM: '2',
  OFI_CUSTO_HORA: '95',
  GEO_MODO: 'OS',
  GEO_RAIO_M: '500',
  GEO_BASE: '',
  GEO_RETENCAO_DIAS: '90',
  // v7 — gestão do contrato, reajuste, chamado avulso
  EQUIPES: 'Pós-venda Capital;Pós-venda Interior;Frota leve',
  REGIOES: 'Grande BH;Região Central;Norte de Minas;Triângulo',
  INDICES: 'IPCA;IGP-M;INPC',
  REAJ_AUTO: 'N',
  REAJ_AVISO_DIAS: '30',
  CHAMADO_PUBLICO: 'S',
  // v8 — produto por cliente: segmento e módulos ligados (vazio = todos)
  SEGMENTO: 'MISTA',
  MODULOS: '',
  // v9 — varejo de veículos (os marcados por loja aceitam valor próprio: NOME@LOJA)
  VAR_GATEWAY: 'SIMULADO',
  VAR_TOLER_MIN: '59',
  VAR_HORAS_VIRA_DIARIA: '5',
  VAR_HORA_EXTRA_FRAC: '0.2',
  VAR_IDADE_MIN: '21',
  VAR_HAB_MIN_ANOS: '2',
  VAR_GARANTIA_FORMAS: 'CAR;PIX',
  VAR_COMB_PRECO_L: '6.5',
  VAR_COMB_TAXA: '30',
  VAR_DEV_OUTRA_LOJA: 'S',
  VAR_OVERBOOKING_PCT: '0',
  VAR_UPGRADE_AUTO: 'S',
  VAR_DESC_ALCADA: '10',
  VAR_PREP_ALERTA_H: '4',
  VAR_DOC_B1: 'FAT',
  VAR_ITEM_KM: 'SLOCV-KM',
  VAR_ITEM_HEX: 'SLOCV-HEX',
  VAR_ITEM_COMB: 'SLOCV-COMB',
  VAR_ITEM_RET: 'SLOCV-RET',
  VAR_ITEM_AVA: 'SLOCV-AVA',
  VAR_ITEM_MULTA: 'SLOCV-MUL',
  VAR_ITEM_PEDAGIO: 'SLOCV-PED',
  VAR_PED_TAXA: '0',
  VAR_MULTA_TAXA: '50',
  VAR_CARTAO_B1: '1',
  VAR_CONTA_PIX: '',
  SCHEMA_VERSION: '0',
};
