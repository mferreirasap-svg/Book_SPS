// Base de apresentação — pedidos da Macromaq (versão 6): mão de obra com apontamento, leituras de campo com foto a conferir,
// documentação dos veículos, oficina (OS interna com baixa de peças e pedido de compra), mapa da equipe e títulos no portal.
// Tudo passa pelos serviços do Áster, como o resto da base de apresentação.
import { SET, LN } from './schema.js';
import { addDias, addHoras, agora as agoraUtil } from '../lib/util.js';
import { FOTO_HORIMETRO, FOTO_HODOMETRO } from './fotos-demo.js';

export async function montarV6({ S, sl, repos, req, h, D, tenta, posicoes }) {
  const campo = { ...req, user: { ...req.user, login: 'leiturista', name: 'Antônio Carlos', perms: ['leituras.lancar', 'mo.apontar'] } };

  /* ---------- coordenadas das obras (endereços de entrega no cadastro do parceiro) ---------- */
  const coord = { C0002: { 'MINA CORREGO FUNDO': ['-20.2530', '-43.8040'] }, C0006: { 'PATIO OBRAS': ['-19.4650', '-44.2470'] }, C0007: { 'USINA JANAUBA': ['-15.8030', '-43.3090'] } };
  for (const [card, ends] of Object.entries(coord)) {
    const bp = await sl.get(`BusinessPartners('${card}')`);
    await sl.request('PATCH', `BusinessPartners('${card}')`, { BPAddresses: (bp.BPAddresses || []).map((a) => (ends[a.AddressName]
      ? { ...a, U_SPS_Lat: ends[a.AddressName][0], U_SPS_Lon: ends[a.AddressName][1] } : a)) });
  }

  /* ---------- mão de obra: operador junto com a retroescavadeira do contrato 1 ---------- */
  const c1 = await repos.contracts.get(1);
  await tenta(() => S.contracts.update(req, 1, { ...c1, [LN]: [...c1[LN], { U_TipoLinha: 'MO', U_Maquina: 'EQP-0001', U_Operador: 'OP01', U_UnidCobr: 'H',
    U_Valor: 85, U_Jornada: 8, U_VlrExtra: 120, U_ItemCode: 'SLOC810' }] }, c1.U_Versao));
  const mo = (await repos.contracts.get(1))[LN].find((l) => l.U_TipoLinha === 'MO');
  if (mo) {
    const inicioMes = `${h.slice(0, 8)}01`;
    const dias = [];
    for (let d = inicioMes; d < h; d = addDias(d, 1)) if (![0, 6].includes(new Date(`${d}T12:00:00`).getDay())) dias.push(d);
    const horas = [8, 9.5, 8, 10, 8, 8.5, 9, 8, 11, 8, 8, 9, 8, 10, 8, 8.5, 8, 9, 8, 8, 9.5, 8];
    for (const [i, d] of dias.entries()) {
      const ultimo = i === dias.length - 1;
      await tenta(() => S.campo.apontar(ultimo ? campo : req, { ctr: 1, linha: mo.LineId, data: d, hrNorm: horas[i % horas.length],
        obs: ultimo ? 'Concretagem: ficou até mais tarde.' : '' }));
    }
  }

  /* ---------- leituras lançadas no campo, com foto, esperando a conferência ---------- */
  await tenta(() => S.operations.registerReading(campo, { ativo: 'EQP-0001', leitura: 4588.5, data: h, origem: 'CAM', foto: FOTO_HORIMETRO }));
  await tenta(() => S.operations.registerReading(campo, { ativo: 'VEI-0002', leitura: 33480, data: h, origem: 'CAM', foto: FOTO_HODOMETRO, obs: 'Hodômetro com o vidro arranhado.' }));

  /* ---------- documentação dos veículos ---------- */
  const ano = h.slice(0, 4);
  await tenta(() => S.campo.gerarCalendario(req, ano));
  const veics = Object.fromEntries((await repos.assets.all()).filter((a) => a.U_Tipo === 'VEI').map((a) => [a.Code, a]));
  let deixarVencida = 'VEI-0006';
  let comEsboco = 0;
  for (const d of await repos.vehicleDocs.list({})) {
    const at = veics[d.U_Ativo];
    const valor = d.U_Tipo === 'IPVA' ? Math.round((Number(at?.U_VlrBem) || 180000) * 0.04 * 100) / 100 : 164.39;
    if (d.U_Venc >= h) {
      await repos.vehicleDocs.patch(d.Code, { U_Valor: valor, U_Obs: '' });
      continue;
    }
    if (d.U_Ativo === deixarVencida && d.U_Tipo === 'LIC') {
      await repos.vehicleDocs.patch(d.Code, { U_Valor: valor, U_Obs: 'Guia emitida; aguardando pagamento.' });
      deixarVencida = '';
      continue;
    }
    await tenta(() => S.campo.pagarDocumento(req, d.Code, { data: addDias(d.U_Venc, -2), valor, gerarB1: comEsboco++ < 3 }));
  }
  await tenta(() => S.campo.criarDocumento(req, { ativo: 'VEI-0001', tipo: 'SEG', exercicio: ano, venc: D(12), valor: 3890, obs: 'Renovação do seguro frota (corretora).' }));
  await tenta(() => S.campo.criarDocumento(req, { ativo: 'VEI-0003', tipo: 'TAC', exercicio: ano, venc: D(40), valor: 280, obs: 'Aferição do tacógrafo (INMETRO).' }));

  /* ---------- oficina: OS internas concluídas (custos) e uma aberta ---------- */
  async function osInterna(ativo, { tecnico, dia, desc, itens, laudo, horas, concluir = true }) {
    const o = await S.aftersales.createOrder(req, { tipo: 'INT', ativo, tecnico, data: dia, hora: '08:00', descricao: desc });
    await S.aftersales.startOrder(req, o.DocEntry, {});
    let os = await S.aftersales.getOrder(req, o.DocEntry);
    if (itens) {
      await S.aftersales.saveOrder(req, o.DocEntry, { itens, laudo: concluir ? undefined : laudo, U_Versao: os.U_Versao });
      os = await S.aftersales.getOrder(req, o.DocEntry);
    }
    if (concluir) {
      await S.aftersales.concludeOrder(req, o.DocEntry, { checklist: Object.fromEntries(os.checklistItens.map((i) => [i, { r: 'OK' }])), laudo, respons: 'Oficina' });
    }
    const ini = `${dia}T08:00`;
    await sl.request('PATCH', `${SET.OS}(${o.DocEntry})`, { U_CheckIn: ini, ...(concluir ? { U_CheckOut: addHoras(ini, horas) } : {}) });
    return o;
  }
  await tenta(() => osInterna('EQP-0010', { tecnico: 'T03', dia: D(-20), horas: 6, desc: 'Plataforma voltou da feira com vazamento no cilindro de elevação.',
    laudo: 'Cilindro retificado (terceiro) e kit de vedação trocado. Teste de carga ok.',
    itens: [{ tipo: 'PEC', itemCode: 'PEC-0420', descr: 'Kit de vedação do cilindro', qtd: 1, preco: 480, baixar: 'S' },
      { tipo: 'TER', itemCode: '', descr: 'Retífica do cilindro de elevação', qtd: 1, preco: 1500, fornecedor: 'F0001' },
      { tipo: 'SRV', itemCode: 'SLOC800', descr: 'Mão de obra da oficina', qtd: 4, preco: 95 }] }));
  await tenta(() => osInterna('VEI-0004', { tecnico: 'T02', dia: D(-34), horas: 5, desc: 'Strada com falha na partida.',
    laudo: 'Motor de partida recondicionado (auto elétrica) e bateria substituída.',
    itens: [{ tipo: 'PEC', itemCode: 'PEC-0515', descr: 'Bateria 60 Ah', qtd: 1, preco: 520, baixar: 'S' },
      { tipo: 'TER', itemCode: '', descr: 'Recondicionamento do motor de partida', qtd: 1, preco: 650, fornecedor: 'F0002' }] }));
  await tenta(() => osInterna('EQP-0003', { tecnico: 'T01', dia: D(-58), horas: 4, desc: 'Revisão antes da próxima locação.', laudo: 'Revisão geral executada.',
    itens: [{ tipo: 'PEC', itemCode: 'PEC-0420', descr: 'Kit de vedação', qtd: 1, preco: 480, baixar: 'S' }, { tipo: 'SRV', itemCode: 'SLOC800', descr: 'Mão de obra da oficina', qtd: 3, preco: 95 }] }));
  await tenta(() => osInterna('EQP-0002', { tecnico: 'T03', dia: D(-3), concluir: false, desc: 'Escavadeira com ruído na bomba hidráulica. Aguardando peça.',
    laudo: 'Bomba desmontada; rolamento com folga. Peça encomendada.',
    itens: [{ tipo: 'TER', itemCode: '', descr: 'Recondicionamento da bomba hidráulica', qtd: 1, preco: 4200, fornecedor: 'F0001' }] }));
  // A plataforma EQP-0005 já estava "em manutenção" na base: abre a OS interna dela.
  if (!(await repos.orders.all({ ativo: 'EQP-0005', abertas: true })).length) {
    await tenta(() => osInterna('EQP-0005', { tecnico: 'T03', dia: D(-6), concluir: false, desc: 'Bateria não segura carga; plataforma não eleva.' }));
  }

  /* ---------- mapa: OS de hoje com check-in pelo celular ---------- */
  // Rafael e Juliana já aceitaram o termo de localização no celular; Marcos ainda não.
  for (const t of ['T01', 'T02']) await repos.technicians.patch(t, { U_GeoAceite: addHoras(`${D(-30)}T08:00`, 0) });
  const hoje = async (ativo, tecnico, hora, desc, pos) => {
    const o = await tenta(() => S.aftersales.createOrder(req, { tipo: 'VIS', ativo, tecnico, data: h, hora, descricao: desc }));
    if (o && pos) await tenta(() => S.aftersales.startOrder(req, o.DocEntry, { lat: pos[0], lon: pos[1] }));
    return o;
  };
  await hoje('EQP-0001', 'T01', '08:00', 'Vistoria mensal da retroescavadeira na obra.', [-19.93195, -44.05418]);
  await hoje('VEI-0001', 'T01', '14:00', 'Vistoria da picape na base da Rota Sul.');
  await hoje('EQP-0008', 'T03', '09:30', 'Vistoria do rolo parado no pátio da prefeitura.');
  await hoje('EQP-0006', 'T02', '10:00', 'Vistoria da escavadeira na mina.', [-20.2297, -43.7811]);
  await hoje('VEI-0005', 'T02', '15:30', 'Conferir o para-brisa trincado antes da troca.');
  if (posicoes) {
    const agora = `${h}T${new Date().toTimeString().slice(0, 5)}`;
    posicoes.registrar({ login: 'juliana', tecnico: 'T02', lat: -20.2297, lon: -43.7811, origem: 'INICIO', at: addHoras(agora, -0.5) });
  }

  /* ---------- portal: títulos pagos, em aberto e vencido da Serra Azul ---------- */
  const notas = (sl.db.sets.Invoices || []).filter((n) => n.CardCode === 'C0002').sort((a, b) => a.DocEntry - b.DocEntry);
  for (const [i, n] of notas.entries()) {
    const total = Math.round((n.DocumentLines || []).reduce((s, l) => s + (Number(l.Quantity) || 0) * (Number(l.UnitPrice) || 0), 0) * 100) / 100;
    // Emissão no dia de faturamento da competência; vencimento em 20 dias. As duas últimas ficam em aberto (a anterior, vencida).
    const comp = String(n.U_SPS_Comp || '');
    if (/^\d{6}$/.test(comp)) n.DocDate = `${comp.slice(0, 4)}-${comp.slice(4, 6)}-10`;
    n.DocTotal = total;
    n.DocDueDate = addDias(n.DocDate, 20);
    n.PaidToDate = i >= notas.length - 2 ? 0 : total;
  }
  sl.persist?.();
}

/**
 * Versão 7 (pontos da rescisão com a Loc1): gestor, equipe e região nos contratos, chamados e OS; reajustes vencendo;
 * uma diferença de faturamento pendente; um chamado de quem ainda não é cliente; código do Salesforce num contrato.
 */
export async function montarV7({ S, sl, repos, req, h, D, tenta }) {
  const gestao = {
    1: ['admin', 'Pós-venda Capital', 'Grande BH', 'IGP-M', addDias(D(15), -365)],
    2: ['admin', 'Frota leve', 'Grande BH', 'IPCA', addDias(D(-10), -365)],
    4: ['admin', 'Pós-venda Interior', 'Região Central', 'IPCA', ''],
    5: ['', 'Pós-venda Interior', 'Norte de Minas', 'IGP-M', ''],
    7: ['', 'Pós-venda Capital', 'Região Central', 'INPC', ''],
    8: ['admin', 'Pós-venda Interior', 'Norte de Minas', 'IPCA', ''],
  };
  for (const [id, [gestor, equipe, regiao, indice, base]] of Object.entries(gestao)) {
    const c = await repos.contracts.get(id);
    if (!c) continue;
    await sl.request('PATCH', `${SET.CTR}(${Number(id)})`, { U_Gestor: gestor, U_Equipe: equipe, U_Regiao: regiao, U_Indice: indice, U_DtBase: base || c.U_DtInicio,
      ...(Number(id) === 8 ? { U_ExtId: 'OPP-2026-0412' } : {}) });
  }
  for (const t of await repos.tickets.all()) {
    const g = gestao[t.U_CtrEntry];
    if (g) await sl.request('PATCH', `${SET.CHA}(${t.DocEntry})`, { U_Gestor: g[0], U_Equipe: g[1], U_Regiao: g[2] });
  }
  for (const o of await repos.orders.all({})) {
    const g = gestao[o.U_CtrEntry];
    if (g) await sl.request('PATCH', `${SET.OS}(${o.DocEntry})`, { U_Gestor: g[0], U_Equipe: g[1], U_Regiao: g[2] });
  }
  for (const [tec, eq] of [['T01', 'Pós-venda Capital'], ['T02', 'Frota leve'], ['T03', 'Pós-venda Interior']]) await repos.technicians.patch(tec, { U_Equipe: eq });

  // Diferença de faturamento: no mês passado a Rota Sul contestou o excedente de km; ficou combinado cobrar neste mês.
  const mesPassado = `${addDias(`${h.slice(0, 8)}01`, -1).slice(0, 7).replace('-', '')}`;
  const atual = h.slice(0, 7).replace('-', '');
  await sl.request('POST', SET.PEN, { Code: 'P-APR-1', Name: 'P-APR-1', U_CtrEntry: 2, U_CompOrig: mesPassado, U_CompDest: atual,
    U_Descr: 'Excedente de km da frota (contestado e acordado)', U_ItemCode: 'SLOC002', U_Valor: 1840.5, U_Servico: 'N', U_Status: 'ABE', U_Parcela: '',
    U_Motivo: 'LEI', U_Obs: 'Cliente pediu conferência do hodômetro; leitura confirmada, cobrança acordada para o mês seguinte.' });

  // Chamado de quem ainda não é cliente, vindo do formulário do site.
  await tenta(() => S.aftersales.createTicket({ ...req, user: { ...req.user, login: 'site', portal: true } }, { avulso: 'S', empresa: 'Construtora Alvorada Ltda',
    cnpj: '27.554.120/0001-09', contato: 'Eng. Paula Duarte', fone: '(31) 99712-4455', email: 'paula@alvorada.example', tipo: 'DUV', prior: 'MED', origem: 'POR',
    regiao: 'Grande BH', equipe: 'Pós-venda Capital', assunto: 'Orçamento de retroescavadeira por 4 meses',
    descricao: 'Obra de saneamento em Contagem a partir do mês que vem. Precisam de retro com operador.' }));
}

/**
 * Varejo de veículos (versão 9): reservas para hoje e amanhã, contratos em uso (um atrasado), um devolvido a fechar e um fechado.
 * Tudo pelos serviços do varejo, como no balcão.
 */
export async function montarV9({ S, h, tenta }) {
  const agora = agoraUtil();
  const mais = (horas) => addHoras(agora, horas);
  const cond = (nome, doc, nasc) => [{ nome, doc, dtNasc: nasc, cnh: `0${doc.replace(/\D/g, '').slice(0, 10)}`, cnhCat: 'B', cnhVal: `${Number(h.slice(0, 4)) + 4}-06-30`, cnhPrim: '2012-02-10' }];
  const chk = async (familia) => Object.fromEntries((await S.config.checklistPara({ uso: 'MOV', tipoAtivo: 'VEI', familia })).itens.map((i) => [i.t, { r: 'OK' }]));
  const ok = await chk('CARRO');
  const okPic = await chk('PICAPE');
  const reserva = (o) => tenta(() => S.varejo.reservar({ user: { login: 'site', perms: [] } }, { plano: 'KML', canal: 'SIT', ...o }));
  const retirar = (o) => tenta(() => S.varejo.retirar({ user: { login: 'balcao.cnf', perms: [] } }, { garantia: { forma: 'CAR', cartao: { bandeira: 'Visa', final: '4242' } }, combRet: 8, ...o }));

  // histórico sem avisos (seriam mensagens de hoje sobre locações passadas)
  const avisos = S.config ? { MSG_RESERVA: 'N', MSG_RECIBO: 'N' } : null;
  if (avisos) await tenta(() => S.config.salvarParametros({ user: { login: 'admin', perms: [] } }, avisos));
  // histórico dos últimos 30 dias (para o painel): locações fechadas, parte vinda de reserva, e reservas não comparecidas
  const hist = [
    ['VAR-001', 'CNF', 'ECO', 27, 3, 'PROT-TOT:1', 'SIT'], ['VAR-008', 'CNF', 'SUV', 25, 4, 'PROT-BAS:1', 'BAL'], ['VAR-004', 'SAV', 'ECO', 23, 2, 'CADEIRINHA:1', 'SIT'],
    ['VAR-003', 'CNF', 'ECO', 21, 5, '', 'TEL'], ['VAR-012', 'SAV', 'SUV', 19, 3, 'PROT-TOT:1;GPS:1', 'SIT'], ['VAR-007', 'SAV', 'INT', 17, 2, '', 'BAL'],
    ['VAR-011', 'CTG', 'ECO', 15, 4, 'PROT-TERC:1', 'BAL'], ['VAR-001', 'CNF', 'ECO', 13, 2, '', 'SIT'], ['VAR-008', 'CNF', 'SUV', 11, 6, 'PROT-TOT:1', 'AGE'],
    ['VAR-005', 'SAV', 'ECO', 9, 3, 'COND-ADIC:1', 'SIT'], ['VAR-003', 'CNF', 'ECO', 7, 2, '', 'BAL'], ['VAR-012', 'SAV', 'SUV', 6, 3, 'PROT-BAS:1', 'TEL'],
  ];
  const nomes = ['Luana Freitas', 'Diego Martins', 'Patrícia Lopes', 'Gustavo Ramos', 'Aline Teixeira', 'Rafael Nunes', 'Bruna Castro', 'Thiago Moura',
    'Camila Duarte', 'Leandro Pires', 'Sofia Andrade', 'Henrique Vaz'];
  const docs = ['39053344705', '28625587887', '71460238001', '52998224725', '11144477735', '98765432100', '12345678909', '04756589031', '83618337002', '66734125008',
    '15248356071', '42071382094'];
  const op = { user: { login: 'balcao.cnf', perms: ['var.desconto'] } };
  for (const [i, [ativo, loja, cat, atras, diasLoc, ads, canal]] of hist.entries()) {
    const ret = mais(-24 * atras - 3);
    const dev = mais(-24 * atras - 3 + 24 * diasLoc + (i % 3 === 0 ? 2 : 0));
    const fmtDoc = docs[i].replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    const res = i % 2 === 0 ? await reserva({ categoria: cat, lojaRet: loja, lojaDev: loja, dtRet: ret, dtDev: dev, nome: nomes[i], doc: fmtDoc, fone: '(31) 99000-00' + String(10 + i), canal, adicionais: ads }) : null;
    const r = await retirar({ reserva: res?.DocEntry, ativo, categoria: cat, lojaRet: loja, lojaDev: loja, dtRet: ret, dtDevPrev: dev, canal, adicionais: ads,
      cliente: { nome: nomes[i], doc: docs[i] }, condutores: cond(nomes[i], fmtDoc, '1986-03-12'), checklist: ok, ...(i % 4 === 1 ? { garantia: { forma: 'PIX' } } : {}) });
    if (!r) continue;
    await tenta(() => S.varejo.devolver(op, r.DocEntry, { loja, dtDev: dev, km: Number(r.U_KmRet) + 180 * diasLoc + (i % 3) * 70, combDev: i % 3 === 0 ? 6 : 8, checklist: ok }));
    await tenta(() => S.varejo.fechar(op, r.DocEntry, { descontoPct: i % 5 === 0 ? 5 : 0, motivo: i % 5 === 0 ? 'Cliente frequente' : '' }));
    await tenta(() => S.varejo.liberarCarro(op, ativo));
  }
  for (const [nome, atras] of [['Marcelo Viana', 12], ['Renata Gomes', 4]]) {
    const r = await reserva({ categoria: 'ECO', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-24 * atras), dtDev: mais(-24 * atras + 48), nome, fone: '(31) 98888-7777' });
    if (r) await tenta(() => S.varejo.cancelarReserva(op, r.DocEntry, { motivo: 'Cliente não veio e não avisou', noShow: true }));
  }

  // acordo corporativo (Mineração Serra Azul): funcionários alugam no aeroporto; a empresa recebe uma nota só no fim do mês
  for (const [ativo, cat, nome, doc, atras, dias] of [['VAR-001', 'ECO', 'Eng. Paulo Serra', '205.394.170-07', 6, 2], ['VAR-008', 'SUV', 'Dra. Helena Campos', '318.442.590-36', 4, 3]]) {
    const r = await retirar({ acordo: 'SERRAZUL', ativo, categoria: cat, lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-24 * atras), dtDevPrev: mais(-24 * atras + 24 * dias),
      condutores: cond(nome, doc, '1980-08-08'), checklist: ok });
    if (!r) continue;
    await tenta(() => S.varejo.devolver(op, r.DocEntry, { loja: 'CNF', dtDev: mais(-24 * atras + 24 * dias), km: Number(r.U_KmRet) + 140 * dias, combDev: 8, checklist: ok }));
    await tenta(() => S.varejo.fechar(op, r.DocEntry, {}));
    await tenta(() => S.varejo.liberarCarro(op, ativo));
  }
  await retirar({ acordo: 'SERRAZUL', ativo: 'VAR-003', categoria: 'ECO', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-20), dtDevPrev: mais(28),
    condutores: cond('Téc. Rogério Alves', '447.851.230-90', '1991-02-17'), checklist: ok });

  if (avisos) await tenta(() => S.config.salvarParametros({ user: { login: 'admin', perms: [] } }, { MSG_RESERVA: 'AMB', MSG_RECIBO: 'EMA' }));

  // reservas: hoje (uma já no horário), amanhã e em outra loja
  await reserva({ categoria: 'ECO', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-0.5), dtDev: mais(71.5), nome: 'Carla Mendes', doc: '529.982.247-25', fone: '(31) 98877-1020',
    email: 'carla@example.com', adicionais: 'CADEIRINHA:1' });
  await reserva({ categoria: 'SUV', lojaRet: 'CNF', lojaDev: 'SAV', dtRet: mais(3), dtDev: mais(99), nome: 'Ricardo Alves', doc: '111.444.777-35', fone: '(11) 99123-4567', canal: 'BAL', adicionais: 'PROT-TOT:1' });
  await reserva({ categoria: 'INT', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(22), dtDev: mais(22 + 24 * 5), nome: 'Juliana Prado', doc: '987.654.321-00', fone: '(31) 99654-0011', plano: 'KMC' });
  await reserva({ categoria: 'ECO', lojaRet: 'SAV', lojaDev: 'SAV', dtRet: mais(26), dtDev: mais(26 + 48), nome: 'Paulo Henrique', doc: '123.456.789-09', fone: '(31) 98111-2233' });

  // em uso: um volta hoje à tarde, outro atrasado (devolução era ontem)
  await retirar({ ativo: 'VAR-002', categoria: 'ECO', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-48 - 3), dtDevPrev: mais(4), cliente: { nome: 'Marcos Lima', doc: '286.255.878-87', email: 'marcos@example.com' },
    condutores: cond('Marcos Lima', '286.255.878-87', '1985-09-14'), checklist: ok, adicionais: 'PROT-BAS:1' });
  await retirar({ ativo: 'VAR-009', categoria: 'SUV', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-96), dtDevPrev: mais(-20), cliente: { nome: 'Fernanda Rocha', doc: '714.602.380-01', email: 'fernanda@example.com' },
    condutores: cond('Fernanda Rocha', '714.602.380-01', '1988-01-22'), checklist: ok, adicionais: 'PROT-TOT:1;GPS:1', garantia: { forma: 'PIX' } });

  // multa do carro alugado pela Fernanda: o sistema acha a locação e o condutor pela data e hora
  const quando = mais(-50);
  await tenta(() => S.operations.createFine({ user: { login: 'admin', perms: [] } }, { ativo: 'VAR-009', data: quando.slice(0, 10), hora: quando.slice(11, 16),
    ait: 'MG7781234', valor: 130.16, descricao: 'Estacionar em local proibido' }));

  // devolvido hoje, aguardando fechamento (voltou com 1/4 a menos e um risco no para-choque)
  const dev = await retirar({ ativo: 'VAR-006', categoria: 'INT', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-74), dtDevPrev: mais(-2), plano: 'KMC',
    cliente: { nome: 'Eduardo Santos', doc: '390.533.447-05' }, condutores: cond('Eduardo Santos', '390.533.447-05', '1979-04-03'), checklist: ok });
  if (dev) await tenta(() => S.varejo.devolver({ user: { login: 'balcao.cnf', perms: [] } }, dev.DocEntry, { loja: 'CNF', dtDev: mais(-0.7), km: Number(dev.U_KmRet) + 412, combDev: 6,
    checklist: ok, avarias: [{ descr: 'Para-choque traseiro riscado', valor: 650 }] }));

  // fechado na semana passada (picape)
  const fec = await retirar({ ativo: 'VAR-010', categoria: 'PIC', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: mais(-24 * 9), dtDevPrev: mais(-24 * 6), cliente: { nome: 'Agro Serra Ltda', doc: '12.345.678/0001-95' },
    condutores: cond('João Batista', '055.123.456-78', '1975-07-19'), checklist: okPic });
  if (fec) {
    await tenta(() => S.varejo.devolver({ user: { login: 'balcao.cnf', perms: [] } }, fec.DocEntry, { loja: 'CNF', dtDev: mais(-24 * 6 + 1.5), km: Number(fec.U_KmRet) + 890, combDev: 8, checklist: okPic }));
    await tenta(() => S.varejo.fechar({ user: { login: 'balcao.cnf', perms: ['var.desconto'] } }, fec.DocEntry, {}));
    await tenta(() => S.varejo.liberarCarro({ user: { login: 'balcao.cnf', perms: [] } }, 'VAR-010'));
  }

  // extrato da tag de pedágio: cada passagem acha a locação pela placa e pelo horário
  const racs = await tenta(() => S.varejo.contratos({})) || [];
  const meio = (r) => addHoras(r.U_DtRet, 3);
  const br = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 16)}`;
  const aberto = racs.find((r) => r.U_Ativo === 'VAR-002' && r.U_Status === 'ABE');
  const devolvido = racs.find((r) => r.U_Ativo === 'VAR-006' && r.U_Status === 'DEV');
  const fechado = racs.find((r) => r.U_Status === 'FEC' && !r.U_Acordo && r.U_Ativo !== 'VAR-006');
  const doAcordo = racs.find((r) => r.U_Status === 'FEC' && r.U_Acordo && !Number(r.U_DocEntryB1));
  const linhas = [
    aberto && `${aberto.U_Placa};${br(meio(aberto))};Praça Betim BR-381;12,40`,
    devolvido && `${devolvido.U_Placa};${br(meio(devolvido))};Praça Itatiaiuçu BR-381;9,80`,
    devolvido && `${devolvido.U_Placa};${br(addHoras(devolvido.U_DtRet, 30))};Praça Itatiaiuçu BR-381;9,80`,
    fechado && `${fechado.U_Placa};${br(meio(fechado))};Praça Sete Lagoas MG-424;7,30`,
    doAcordo && `${doAcordo.U_Placa};${br(meio(doAcordo))};Praça Pedro Leopoldo MG-010;6,90`,
    aberto && `${aberto.U_Placa};${br(mais(-24 * 45))};Praça Betim BR-381;12,40`,
  ].filter(Boolean);
  if (linhas.length) await tenta(() => S.varejo.importarPedagios(op, { texto: ['placa;data e hora;praça;valor', ...linhas].join('\n') }));


  // parâmetros próprios da filial 2: prazo do urgente maior (fica mais longe) e alçada de abono menor
  if (S.config) await tenta(() => S.config.salvarParametros({ user: { login: 'admin', perms: [] } }, { 'SLA_URG@F2': '6/24', 'FAT_ALCADA_ABONO@F2': '300' }));

}
