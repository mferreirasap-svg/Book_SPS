// Varejo de veículos (fase 1): cadastros (lojas, categorias, tarifário, adicionais, taxas entre lojas), cotação e disponibilidade,
// reservas, balcão (retirada com condutores, garantia e vistoria), devolução, fechamento com documento e recebimento no SAP B1,
// liberação do carro e quadro da loja. Regras em docs/proximas-etapas/04-especificacao-varejo-veiculos.md.
import { SET, CFG_DEFAULTS, RE1, RA1, RA2, RA3 } from '../b1/schema.js';
import { calcularLocacao, periodo } from '../domain/varejo/calculo.js';
import { gatewayDe } from './pagamentos.js';
import { anexarFotos } from './anexos.js';
import { validarFotos } from '../lib/fotos.js';
import { badRequest, forbidden, notFound, conflict, agora, d10, round2, addDias, hoje } from '../lib/util.js';
const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const dt16 = (v) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v || '')) ? String(v) : '');
const anosEntre = (a, b) => {
  const [ya, ma, da] = d10(a).split('-').map(Number);
  const [yb, mb, db] = d10(b).split('-').map(Number);
  return yb - ya - (mb < ma || (mb === ma && db < da) ? 1 : 0);
};
const CANAIS = { BAL: 'Balcão', SIT: 'Site / app', AGE: 'Agência', COR: 'Corporativo', TEL: 'Telefone' };

export function createRetailService({ repos, audit, config, msg }) {
  const sl = repos.sl;
  const V = repos.varejo;
  const cfg = async () => ({ ...CFG_DEFAULTS, ...(await repos.settings.all()) });
  /** Parâmetro com valor por loja (NOME@LOJA), senão o geral. */
  const par = (c0, k, loja) => (loja && c0[`${k}@${loja}`] !== undefined && c0[`${k}@${loja}`] !== '' ? c0[`${k}@${loja}`] : c0[k] ?? CFG_DEFAULTS[k]);
  const paramsCalculo = (c0, loja) => ({
    tolerMin: Number(par(c0, 'VAR_TOLER_MIN', loja)), horasViraDiaria: Number(par(c0, 'VAR_HORAS_VIRA_DIARIA', loja)),
    horaExtraFrac: Number(par(c0, 'VAR_HORA_EXTRA_FRAC', loja)), combPrecoL: Number(par(c0, 'VAR_COMB_PRECO_L', loja)), combTaxa: Number(par(c0, 'VAR_COMB_TAXA', loja)),
    itens: { KM: c0.VAR_ITEM_KM, HEX: c0.VAR_ITEM_HEX, COMB: c0.VAR_ITEM_COMB, RET: c0.VAR_ITEM_RET, AVA: c0.VAR_ITEM_AVA },
  });

  /* ================= cadastros ================= */

  async function cadastros() {
    const [lojas, categorias, tarifas, linhas, adicionais, taxas, acordos] = await Promise.all([V.lojas.all(), V.categorias.all(), V.tarifas.all(), V.tarifasLinhas.all(),
      V.adicionais.all(), V.taxas.all(), V.acordos.all()]);
    return { lojas, acordos, categorias: categorias.sort((a, b) => Number(a.U_Ordem) - Number(b.U_Ordem)), adicionais, taxas, canais: CANAIS,
      tarifas: tarifas.map((t) => ({ ...t, linhas: linhas.filter((l) => l.U_Tabela === t.Code) })) };
  }

  const CAMPOS = {
    lojas: { U_Filial: 'n', U_Deposito: 8, U_Endereco: 150, U_Cidade: 50, U_UF: 2, U_Fone: 30, U_Horario: 100, U_Aeroporto: 'sn', U_AceitaDev: 'sn', U_Ativa: 'sn' },
    categorias: { U_Acriss: 4, U_Exemplo: 100, U_Passag: 'n', U_Malas: 'n', U_Cambio: 1, U_ArCond: 'sn', U_IdadeMin: 'n', U_HabMin: 'n', U_Ordem: 'n', U_Garantia: 'n',
      U_ItemDiaria: 50, U_Ativa: 'sn' },
    adicionais: { U_Tipo: 4, U_Cobranca: 3, U_Valor: 'n', U_Teto: 'n', U_Franquia: 'n', U_Obrig: 'sn', U_ItemCode: 50, U_Ativo: 'sn' },
    taxas: { U_LojaOrig: 20, U_LojaDest: 20, U_Valor: 'n', U_Permitido: 'sn' },
    acordos: { U_CardCode: 15, U_Faturamento: 3, U_Garantia: 'sn', U_Prazo: 'n', U_Ativo: 'sn' },
  };
  async function salvarCadastro(req, tipo, input) {
    const campos = CAMPOS[tipo];
    if (!campos) throw notFound('Cadastro');
    const Code = str(tipo === 'taxas' ? `${input.U_LojaOrig}>${input.U_LojaDest}` : input.Code, 30).toUpperCase();
    if (!/^[A-Z0-9>-]{2,30}$/.test(Code)) throw badRequest('Código inválido (letras, números e hífen).');
    const rec = { Name: str(input.Name || Code, 100) };
    for (const [k, t] of Object.entries(campos)) {
      if (input[k] === undefined) continue;
      if (t === 'n') {
        const n = Number(String(input[k]).replace(',', '.'));
        if (!Number.isFinite(n) || n < 0) throw badRequest(`Valor inválido em ${k.slice(2)}.`);
        rec[k] = n;
      } else if (t === 'sn') rec[k] = input[k] === 'N' ? 'N' : 'S';
      else rec[k] = str(input[k], t);
    }
    if (tipo === 'adicionais' && rec.U_Tipo && !['PROT', 'ACES', 'COND', 'TAXA'].includes(rec.U_Tipo)) throw badRequest('Tipo de adicional inválido.');
    if (tipo === 'adicionais' && rec.U_Cobranca && !['DIA', 'LOC'].includes(rec.U_Cobranca)) throw badRequest('Cobrança inválida (por diária ou por locação).');
    if (tipo === 'lojas' && /^F\d+$/.test(String(Code))) throw badRequest('Código de loja reservado: F seguido de número identifica filial nos parâmetros.');
    if (tipo === 'acordos') {
      if (!(await repos.partners.get(rec.U_CardCode))) throw badRequest('A empresa do acordo precisa ser um cliente cadastrado no SAP B1.');
      if (rec.U_Faturamento && !['MEN', 'BAL'].includes(rec.U_Faturamento)) throw badRequest('Faturamento inválido (mensal ou no balcão).');
      if (rec.U_Garantia === undefined) rec.U_Garantia = 'N';
    }
    const repo = V[tipo];
    if (await repo.get(Code)) await repo.patch(Code, rec);
    else await repo.create({ Code, ...rec });
    audit.record(req, { action: 'salvar', entity: `varejo_${tipo}`, id: Code, after: rec });
    return repo.get(Code);
  }

  /** Tabela de preço: cabeçalho + linhas (categoria × plano). As linhas são regravadas inteiras. */
  async function salvarTarifa(req, input) {
    const Code = str(input.Code, 30).toUpperCase();
    if (!/^[A-Z0-9-]{2,30}$/.test(Code)) throw badRequest('Código da tabela inválido.');
    const h = { Name: str(input.Name || Code, 100), U_Canal: CANAIS[input.U_Canal] ? input.U_Canal : '', U_Loja: str(input.U_Loja, 20), U_CardCode: str(input.U_CardCode, 15),
      U_VigIni: d10(input.U_VigIni) || null, U_VigFim: d10(input.U_VigFim) || null, U_Prioridade: Number(input.U_Prioridade) || 0, U_Ativa: input.U_Ativa === 'N' ? 'N' : 'S' };
    if (h.U_VigIni && h.U_VigFim && h.U_VigFim < h.U_VigIni) throw badRequest('O fim da vigência é anterior ao início.');
    const linhas = (Array.isArray(input.linhas) ? input.linhas : []).map((l, i) => {
      const n = (k) => Math.max(0, Number(String(l[k] ?? 0).replace(',', '.')) || 0);
      if (!l.U_Categoria) throw badRequest(`Linha ${i + 1}: escolha a categoria.`);
      if (!(n('U_Diaria') > 0)) throw badRequest(`Linha ${i + 1}: informe a diária.`);
      const plano = l.U_Plano === 'KMC' ? 'KMC' : 'KML';
      if (plano === 'KMC' && !(n('U_KmDia') > 0)) throw badRequest(`Linha ${i + 1}: km controlado precisa de km por diária.`);
      return { U_Categoria: str(l.U_Categoria, 20), U_Plano: plano, U_Diaria: n('U_Diaria'), U_Semanal: n('U_Semanal'), U_Mensal: n('U_Mensal'),
        U_KmDia: plano === 'KMC' ? n('U_KmDia') : 0, U_VlrKm: plano === 'KMC' ? n('U_VlrKm') : 0, U_HoraExtra: n('U_HoraExtra') };
    });
    if (new Set(linhas.map((l) => `${l.U_Categoria}|${l.U_Plano}`)).size !== linhas.length) throw badRequest('Categoria e plano repetidos na tabela.');
    if (await V.tarifas.get(Code)) await V.tarifas.patch(Code, h);
    else await V.tarifas.create({ Code, ...h });
    for (const l of (await V.tarifasLinhas.all()).filter((x) => x.U_Tabela === Code)) await V.tarifasLinhas.remove(l.Code);
    for (const l of linhas) await V.tarifasLinhas.create({ Code: `${Code}-${l.U_Categoria}-${l.U_Plano}`.slice(0, 50), Name: Code, U_Tabela: Code, ...l });
    audit.record(req, { action: 'salvar', entity: 'varejo_tarifa', id: Code, after: { ...h, linhas: linhas.length } });
    return (await cadastros()).tarifas.find((t) => t.Code === Code);
  }

  /* ================= tarifa, adicionais, disponibilidade e cotação ================= */

  /** Escolhe a tabela: acordo corporativo > loja > canal > prioridade, vigente na data e com a categoria/plano. */
  async function escolherTarifa({ categoria, loja, canal, cardCode, data, plano }) {
    const [tabs, linhas] = await Promise.all([V.tarifas.all(), V.tarifasLinhas.all()]);
    const dia = d10(data);
    const candidatas = tabs.filter((t) => t.U_Ativa !== 'N' && (!t.U_VigIni || d10(t.U_VigIni) <= dia) && (!t.U_VigFim || d10(t.U_VigFim) >= dia)
      && (!t.U_Loja || t.U_Loja === loja) && (!t.U_Canal || t.U_Canal === canal) && (!t.U_CardCode || t.U_CardCode === cardCode))
      .map((t) => ({ t, l: linhas.find((x) => x.U_Tabela === t.Code && x.U_Categoria === categoria && x.U_Plano === plano),
        nota: (t.U_CardCode ? 1000 : 0) + (t.U_Loja ? 100 : 0) + (t.U_Canal ? 10 : 0) + (Number(t.U_Prioridade) || 0) }))
      .filter((x) => x.l).sort((a, b) => b.nota - a.nota);
    if (!candidatas.length) throw badRequest('Não há tabela de preço vigente para esta categoria, loja, canal e plano de km.');
    return { tabela: candidatas[0].t, linha: candidatas[0].l };
  }

  /** Adicionais escolhidos ("CODE:qtd" ou objetos) + obrigatórios. A proteção obrigatória não entra se já houver outra proteção escolhida. */
  async function resolverAdicionais(escolhidos) {
    const todos = (await V.adicionais.all()).filter((a) => a.U_Ativo !== 'N');
    const lista = (Array.isArray(escolhidos) ? escolhidos : String(escolhidos || '').split(';').filter(Boolean).map((x) => {
      const [code, qtd] = x.split(':');
      return { code, qtd: Number(qtd) || 1 };
    })).map((x) => ({ code: x.code || x.Code, qtd: Math.max(1, Math.min(9, Number(x.qtd) || 1)) }));
    const out = [];
    for (const x of lista) {
      const a = todos.find((t) => t.Code === x.code);
      if (!a) throw badRequest(`Adicional ${x.code} não encontrado.`);
      if (!out.some((o) => o.Code === a.Code)) out.push({ ...a, qtd: x.qtd });
    }
    for (const a of todos.filter((t) => t.U_Obrig === 'S')) {
      const temMesmoTipo = out.some((o) => o.U_Tipo === a.U_Tipo);
      if (!temMesmoTipo) out.push({ ...a, qtd: 1 });
    }
    return out;
  }
  const codigosAdicionais = (lista) => lista.map((a) => `${a.Code}:${a.qtd}`).join(';').slice(0, 254);

  async function taxaRetorno(c0, lojaRet, lojaDev) {
    if (!lojaDev || lojaDev === lojaRet) return 0;
    if (c0.VAR_DEV_OUTRA_LOJA === 'N') throw badRequest('Devolução em outra loja não é permitida (Configurações › Parâmetros).');
    const dest = await V.lojas.get(lojaDev);
    if (!dest || dest.U_Ativa === 'N') throw badRequest('Loja de devolução não encontrada.');
    if (dest.U_AceitaDev === 'N') throw badRequest(`A loja ${dest.Name} não recebe devolução de outras lojas.`);
    const t = await V.taxas.get(`${lojaRet}>${lojaDev}`);
    if (t?.U_Permitido === 'N') throw badRequest('Devolução não permitida entre estas lojas.');
    return Number(t?.U_Valor) || 0;
  }

  const sobrepoe = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;

  /** Carros da categoria na loja para o período: frota no pátio + chegadas previstas − reservas confirmadas, com o limite de overbooking. */
  async function disponibilidade({ loja, categoria, ret, dev }) {
    const c0 = await cfg();
    const [ativos, reservas, contratos, cats] = await Promise.all([repos.assets.all(), V.reservas.all(), V.contratos.all(), V.categorias.all()]);
    const out = [];
    for (const cat of cats.filter((c) => c.U_Ativa !== 'N' && (!categoria || c.Code === categoria))) {
      const frota = ativos.filter((a) => a.U_Varejo === 'S' && a.U_CatVar === cat.Code && a.U_Loja === loja && ['DIS', 'PRE'].includes(a.U_Status)).length;
      const chegam = contratos.filter((r) => r.U_Status === 'ABE' && r.U_LojaDevPrev === loja && r.U_CatCarro === cat.Code && (!ret || r.U_DtDevPrev <= ret)).length;
      const reservadas = reservas.filter((r) => r.U_Status === 'CNF' && r.U_Categoria === cat.Code && r.U_LojaRet === loja && (!ret || sobrepoe(r.U_DtRet, r.U_DtDev, ret, dev))).length;
      const ob = Number(par(c0, 'VAR_OVERBOOKING_PCT', loja)) || 0;
      const limite = Math.floor((frota + chegam) * (1 + ob / 100));
      out.push({ categoria: cat.Code, nome: cat.Name, frota, chegam, reservadas, livres: Math.max(0, limite - reservadas) });
    }
    return out;
  }

  async function cotar(input) {
    const c0 = await cfg();
    const loja = str(input.lojaRet, 20);
    const lojaDev = str(input.lojaDev || loja, 20);
    const ret = dt16(input.dtRet);
    const dev = dt16(input.dtDev);
    if (!ret || !dev) throw badRequest('Informe data e hora de retirada e de devolução.');
    if (dev <= ret) throw badRequest('A devolução precisa ser depois da retirada.');
    const lj = await V.lojas.get(loja);
    if (!lj || lj.U_Ativa === 'N') throw badRequest('Escolha a loja de retirada.');
    const cat = await V.categorias.get(input.categoria);
    if (!cat || cat.U_Ativa === 'N') throw badRequest('Escolha a categoria.');
    const plano = input.plano === 'KMC' ? 'KMC' : 'KML';
    const acordo = await acordoDe(input.acordo);
    const canal = acordo ? 'COR' : CANAIS[input.canal] ? input.canal : 'BAL';
    const cardCode = acordo ? acordo.U_CardCode : input.cardCode;
    const { tabela, linha } = await escolherTarifa({ categoria: cat.Code, loja, canal, cardCode, data: ret, plano });
    const adicionais = await resolverAdicionais(input.adicionais);
    const taxa = await taxaRetorno(c0, loja, lojaDev);
    const calc = calcularLocacao({ ret, dev, tarifa: linha, categoria: cat, adicionais, params: paramsCalculo(c0, loja), taxaRetorno: taxa });
    return { loja, lojaDev, ret, dev, categoria: cat, plano, canal, acordo: acordo ? { Code: acordo.Code, Name: acordo.Name, U_Garantia: acordo.U_Garantia } : null, tabela: { Code: tabela.Code, Name: tabela.Name }, tarifa: linha, adicionais, ...calc,
      garantia: acordo && acordo.U_Garantia !== 'S' ? 0 : Number(cat.U_Garantia) || 0 };
  }

  async function acordoDe(code) {
    if (!code) return null;
    const a = await V.acordos.get(code);
    if (!a || a.U_Ativo === 'N') throw badRequest('Acordo corporativo não encontrado ou inativo.');
    return a;
  }

  /* ================= reservas ================= */

  async function reservar(req, input) {
    const q = await cotar(input);
    const nome = str(input.nome, 100);
    if (!nome && !input.cardCode) throw badRequest('Informe o nome do cliente.');
    if (!str(input.fone, 30) && !str(input.email, 100)) throw badRequest('Informe telefone ou e-mail para contato.');
    const disp = (await disponibilidade({ loja: q.loja, categoria: q.categoria.Code, ret: q.ret, dev: q.dev }))[0];
    if (!disp || disp.livres < 1) throw conflict(`Sem ${q.categoria.Name} disponível nesta loja e período. Ofereça outra categoria ou outra loja.`);
    const bp = q.acordo ? await repos.partners.get((await acordoDe(q.acordo.Code)).U_CardCode) : input.cardCode ? await repos.partners.get(input.cardCode) : null;
    const rec = {
      U_CardCode: bp?.CardCode || '', U_Nome: nome || bp?.CardName || '', U_Doc: str(input.doc, 20), U_Email: str(input.email, 100), U_Fone: str(input.fone, 30),
      U_Canal: q.canal, U_Categoria: q.categoria.Code, U_LojaRet: q.loja, U_DtRet: q.ret, U_LojaDev: q.lojaDev, U_DtDev: q.dev, U_Tarifa: q.tabela.Code, U_Plano: q.plano,
      U_ValorPrev: q.total, U_Status: 'CNF', U_RacEntry: 0, U_Obs: str(input.obs, 254), [RE1]: q.adicionais.map((a) => ({ U_Adicional: a.Code, U_Qtd: a.qtd })),
    };
    const r = await V.reservas.create(rec);
    audit.record(req, { action: 'reservar', entity: 'varejo_reserva', id: r.DocEntry, after: { ...rec, [RE1]: undefined } });
    if (msg) {
      const loja = await V.lojas.get(q.loja);
      await msg.notificar('RESERVA', { nome: rec.U_Nome, email: rec.U_Email, fone: rec.U_Fone }, { reserva: r.DocNum, categoria: q.categoria.Name, loja: loja?.Name || q.loja,
        retirada: q.ret.replace('T', ' ').replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1'), valor: brl(q.total) }, `RES-${r.DocNum}`);
    }
    return { ...r, cotacao: q };
  }

  async function reservas({ loja, status, data } = {}) {
    return (await V.reservas.all()).filter((r) => (!loja || r.U_LojaRet === loja) && (!status || r.U_Status === status) && (!data || d10(r.U_DtRet) === data))
      .sort((a, b) => (a.U_DtRet < b.U_DtRet ? -1 : 1));
  }

  async function cancelarReserva(req, id, { motivo, noShow }) {
    const r = await V.reservas.get(id);
    if (!r) throw notFound('Reserva');
    if (r.U_Status !== 'CNF') throw badRequest('Só reservas confirmadas podem ser canceladas.');
    if (!str(motivo, 254)) throw badRequest('Informe o motivo.');
    await V.reservas.update(id, { U_Status: noShow ? 'NSH' : 'CAN', U_Obs: str(motivo, 254) }, r.U_Versao);
    audit.record(req, { action: noShow ? 'no_show' : 'cancelar', entity: 'varejo_reserva', id, after: { motivo } });
    return V.reservas.get(id);
  }

  /* ================= balcão: retirada ================= */

  async function clienteDoBalcao(req, input) {
    if (input.cardCode) {
      const bp = await repos.partners.get(input.cardCode);
      if (!bp) throw badRequest('Cliente não encontrado no SAP B1.');
      return bp;
    }
    const c = input.cliente || {};
    const doc = String(c.doc || '').replace(/\D/g, '');
    if (!str(c.nome, 100)) throw badRequest('Informe o nome do cliente.');
    if (![11, 14].includes(doc.length)) throw badRequest('Informe CPF (11 dígitos) ou CNPJ (14 dígitos).');
    const CardCode = `V${doc.slice(-11)}`;
    const ja = await repos.partners.get(CardCode);
    if (ja) return ja;
    const fmt = doc.length === 11 ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
    await sl.request('POST', 'BusinessPartners', { CardCode, CardName: str(c.nome, 100), CardType: 'cCustomer', FederalTaxID: fmt, EmailAddress: str(c.email, 100),
      Phone1: str(c.fone, 20), U_SPS_Varejo: 'S', U_SPS_DtNasc: d10(c.dtNasc) || null, Valid: 'tYES' });
    audit.record(req, { action: 'criar_cliente', entity: 'parceiro', id: CardCode });
    return repos.partners.get(CardCode);
  }

  function validarCondutores(c0, cat, lista, ret, devPrev) {
    if (!Array.isArray(lista) || !lista.length) throw badRequest('Informe ao menos o condutor principal.');
    const idadeMin = Math.max(Number(c0.VAR_IDADE_MIN) || 0, Number(cat.U_IdadeMin) || 0);
    const habMin = Math.max(Number(c0.VAR_HAB_MIN_ANOS) || 0, Number(cat.U_HabMin) || 0);
    return lista.slice(0, 4).map((x, i) => {
      const nome = str(x.nome, 100);
      const ref = nome || `Condutor ${i + 1}`;
      if (!nome) throw badRequest(`${ref}: informe o nome.`);
      if (!str(x.cnh, 20)) throw badRequest(`${ref}: informe o número da CNH.`);
      for (const [k, rot] of [['dtNasc', 'data de nascimento'], ['cnhVal', 'validade da CNH'], ['cnhPrim', 'data da primeira habilitação']]) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d10(x[k]))) throw badRequest(`${ref}: informe a ${rot}.`);
      }
      if (d10(x.cnhVal) < d10(devPrev)) throw badRequest(`${ref}: a CNH vence antes da devolução prevista.`);
      if (anosEntre(x.dtNasc, ret) < idadeMin) throw badRequest(`${ref}: idade mínima para ${cat.Name} é ${idadeMin} anos.`);
      if (anosEntre(x.cnhPrim, ret) < habMin) throw badRequest(`${ref}: são exigidos ${habMin} anos de habilitação para ${cat.Name}.`);
      return { U_Nome: nome, U_Doc: str(x.doc, 20), U_DtNasc: d10(x.dtNasc), U_CNH: str(x.cnh, 20), U_CnhCat: str(x.cnhCat || 'B', 2).toUpperCase(), U_CnhVal: d10(x.cnhVal),
        U_CnhPrim: d10(x.cnhPrim), U_Principal: i === 0 ? 'S' : 'N' };
    });
  }

  async function vistoria(tipoAtivo, familia, checklist, fotos) {
    const ck = (await config.checklistPara({ uso: 'MOV', tipoAtivo, familia })).itens;
    const itens = ck.map((i) => i.t);
    const resp = checklist || {};
    const falta = itens.filter((i) => !['OK', 'NOK', 'NA'].includes(resp[i]?.r));
    if (falta.length) throw badRequest(`Vistoria incompleta: ${falta.join(', ')}.`);
    await config.exigirFotosChecklist(ck, fotos);
    return JSON.stringify(Object.fromEntries(itens.map((i) => [i, { r: resp[i].r, o: str(resp[i].o, 200) }])));
  }

  async function retirar(req, input) {
    const c0 = await cfg();
    const res = input.reserva ? await V.reservas.get(input.reserva) : null;
    if (input.reserva && (!res || res.U_Status !== 'CNF')) throw badRequest('Reserva não encontrada ou não está confirmada.');
    const base = res ? { lojaRet: res.U_LojaRet, lojaDev: res.U_LojaDev, categoria: res.U_Categoria, plano: res.U_Plano, canal: res.U_Canal,
      adicionais: res[RE1].map((a) => ({ code: a.U_Adicional, qtd: a.U_Qtd })) } : {};
    const acordos = await V.acordos.all();
    const acordoRes = res?.U_Canal === 'COR' ? acordos.find((a) => a.U_CardCode === res.U_CardCode && a.U_Ativo !== 'N') : null;
    const dados = { ...base, ...input, acordo: input.acordo || acordoRes?.Code || '', adicionais: input.adicionais ?? base.adicionais };
    const ret = dt16(input.dtRet) || agora();
    const devPrev = dt16(input.dtDevPrev) || res?.U_DtDev;
    const q = await cotar({ ...dados, dtRet: ret, dtDev: devPrev, cardCode: input.cardCode || res?.U_CardCode });
    const cat = q.categoria;
    const acordo = q.acordo ? await acordoDe(q.acordo.Code) : null;
    // no acordo o cliente é a empresa; quem dirige são os condutores (funcionários)
    const bp = await clienteDoBalcao(req, { cardCode: acordo ? acordo.U_CardCode : input.cardCode || res?.U_CardCode, cliente: input.cliente });
    const condutores = validarCondutores(c0, cat, input.condutores, ret, devPrev);

    // carro: no pátio da loja, liberado; da categoria reservada ou acima (upgrade sem custo, se permitido)
    const at = await repos.assets.get(input.ativo);
    if (!at || at.U_Varejo !== 'S') throw badRequest('Escolha um carro do varejo.');
    if (at.U_Loja !== q.loja) throw badRequest(`O carro ${at.Code} não está nesta loja.`);
    if (at.U_Status !== 'DIS') throw badRequest(`O carro ${at.Code} não está liberado (${at.U_Status === 'PRE' ? 'em preparação' : at.U_Status}).`);
    if (at.U_CatVar !== cat.Code) {
      const catCarro = await V.categorias.get(at.U_CatVar);
      if (c0.VAR_UPGRADE_AUTO === 'N' || !catCarro || Number(catCarro.U_Ordem) < Number(cat.U_Ordem)) throw badRequest(`O carro ${at.Code} não é da categoria ${cat.Name}.`);
    }
    const combRet = Math.max(0, Math.min(8, Number(input.combRet ?? 8)));
    const fotos = validarFotos(input.fotos, 8);
    const chk = await vistoria(at.U_Tipo, at.U_Familia, input.checklist, fotos);
    if (input.assinatura && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(input.assinatura)) throw badRequest('Assinatura em formato inválido.');

    // garantia (o acordo corporativo pode dispensar)
    const formas = String(par(c0, 'VAR_GARANTIA_FORMAS', q.loja)).split(';');
    const semGarantia = acordo && acordo.U_Garantia !== 'S';
    const forma = semGarantia ? 'ACO' : input.garantia?.forma;
    if (!semGarantia && !formas.includes(forma)) throw badRequest(`Escolha a garantia: ${formas.map((f) => ({ CAR: 'cartão', PIX: 'PIX' }[f])).join(' ou ')}.`);
    const gw = gatewayDe(c0);
    const valorGar = q.garantia;
    const pagamentos = [];
    let preAut = { id: '', st: '' };
    if (semGarantia) {
      /* empresa responde pelo contrato */
    } else if (forma === 'CAR') {
      const r = await gw.preAutorizar({ valor: valorGar, cartao: input.garantia.cartao });
      if (!r.ok) throw badRequest(r.motivo || 'Pré-autorização negada.');
      preAut = { id: r.transId, st: 'OK' };
      pagamentos.push({ U_Data: agora(), U_Forma: 'CAR', U_Tipo: 'PREAUT', U_Valor: valorGar, U_TransId: r.transId, U_Status: 'OK', U_DocB1: 0 });
    } else {
      const r = await gw.cobrarPix({ valor: valorGar });
      pagamentos.push({ U_Data: agora(), U_Forma: 'PIX', U_Tipo: 'CAUCAO', U_Valor: valorGar, U_TransId: r.transId, U_Status: 'OK', U_DocB1: 0 });
    }

    const rec = {
      U_ResEntry: res ? res.DocEntry : 0, U_CardCode: bp.CardCode, U_CardName: bp.CardName, U_Canal: q.canal, U_LojaRet: q.loja, U_DtRet: ret, U_LojaDevPrev: q.lojaDev,
      U_DtDevPrev: devPrev, U_LojaDev: '', U_DtDev: '', U_Categoria: cat.Code, U_CatCarro: at.U_CatVar, U_Ativo: at.Code, U_Placa: at.U_Placa || '',
      U_KmRet: Number(at.U_Medidor) || 0, U_KmDev: 0, U_CombRet: combRet, U_CombDev: 0, U_Tarifa: q.tabela.Code, U_Plano: q.plano, U_Adicionais: codigosAdicionais(q.adicionais),
      U_Garantia: forma, U_GarValor: valorGar, U_PreAutId: preAut.id, U_PreAutSt: preAut.st, U_ChkRet: chk, U_ChkDev: '', U_FotosRet: JSON.stringify(fotos), U_FotosDev: '[]',
      U_Total: q.total, U_Desconto: 0, U_Pago: 0, U_DocType: '', U_DocEntryB1: 0, U_DocNumB1: 0, U_Acordo: acordo ? acordo.Code : '', U_Assinatura: input.assinatura || '', U_Status: 'ABE', U_Obs: str(input.obs, 254),
      [RA1]: condutores, [RA2]: [], [RA3]: pagamentos,
    };
    const rac = await V.contratos.create(rec);
    await sl.request('PATCH', `${SET.ATV}('${at.Code}')`, { U_Status: 'LOC', U_RacAtual: rac.DocEntry, U_Versao: (Number(at.U_Versao) || 0) + 1 });
    if (res) await V.reservas.update(res.DocEntry, { U_Status: 'ATD', U_RacEntry: rac.DocEntry }, res.U_Versao);
    audit.record(req, { action: 'retirada', entity: 'varejo_contrato', id: rac.DocEntry, after: { ativo: at.Code, cliente: bp.CardCode, garantia: forma, valorGar } });
    return contrato(rac.DocEntry);
  }

  /* ================= devolução e fechamento ================= */

  async function franquiaContratada(codigos) {
    const ads = await resolverAdicionais(codigos);
    const prot = ads.filter((a) => a.U_Tipo === 'PROT' && Number(a.U_Franquia) >= 0 && a.U_Franquia !== null);
    return prot.length ? Math.min(...prot.map((a) => Number(a.U_Franquia) || 0)) : null;
  }

  async function devolver(req, id, input) {
    const c0 = await cfg();
    const r = await V.contratos.get(id);
    if (!r) throw notFound('Contrato de varejo');
    if (r.U_Status !== 'ABE') throw badRequest('Este contrato já foi devolvido.');
    const loja = str(input.loja || r.U_LojaDevPrev, 20);
    const dev = dt16(input.dtDev) || agora();
    if (dev <= r.U_DtRet) throw badRequest('A devolução precisa ser depois da retirada.');
    const km = Number(input.km);
    if (!Number.isFinite(km) || km < Number(r.U_KmRet)) throw badRequest(`Informe o hodômetro (maior ou igual a ${r.U_KmRet}).`);
    const combDev = Math.max(0, Math.min(8, Number(input.combDev ?? 8)));
    const at = await repos.assets.get(r.U_Ativo);
    const fotos = validarFotos(input.fotos, 8);
    const chk = await vistoria(at.U_Tipo, at.U_Familia, input.checklist, fotos);
    const avarias = (Array.isArray(input.avarias) ? input.avarias : []).map((a) => ({ descr: str(a.descr, 100), valor: round2(Number(a.valor) || 0) })).filter((a) => a.descr && a.valor > 0);
    const linha = (await V.tarifasLinhas.all()).find((l) => l.U_Tabela === r.U_Tarifa && l.U_Categoria === r.U_Categoria && l.U_Plano === r.U_Plano);
    if (!linha) throw badRequest('A tabela de preço do contrato não existe mais. Fale com o supervisor.');
    const cat = await V.categorias.get(r.U_Categoria);
    const taxa = await taxaRetorno(c0, r.U_LojaRet, loja);
    const calc = calcularLocacao({ ret: r.U_DtRet, dev, tarifa: linha, categoria: cat, adicionais: await resolverAdicionais(r.U_Adicionais), params: paramsCalculo(c0, r.U_LojaRet),
      km: km - Number(r.U_KmRet), combFalta: Math.max(0, Number(r.U_CombRet) - combDev), tanque: Number(at.U_Tanque) || 0, taxaRetorno: taxa, avarias,
      franquia: await franquiaContratada(r.U_Adicionais) });
    await V.contratos.update(id, {
      U_LojaDev: loja, U_DtDev: dev, U_KmDev: km, U_CombDev: combDev, U_ChkDev: chk, U_FotosDev: JSON.stringify(fotos), U_Total: calc.total, U_Status: 'DEV',
      [RA2]: calc.linhas.map((l) => ({ U_Tipo: l.tipo, U_Descr: l.descr.slice(0, 150), U_Qtd: l.qtd, U_Preco: l.preco, U_Total: l.total, U_ItemCode: l.itemCode, U_Memoria: l.memoria })),
    }, r.U_Versao, { replaceLines: true });
    await levarPedagios(c0, id);
    // carro vai para preparação (limpeza/abastecimento) na loja onde foi devolvido
    await sl.request('PATCH', `${SET.ATV}('${at.Code}')`, { U_Status: 'PRE', U_Loja: loja, U_Medidor: km, U_RacAtual: 0, U_Versao: (Number(at.U_Versao) || 0) + 1 });
    audit.record(req, { action: 'devolucao', entity: 'varejo_contrato', id, after: { loja, dev, km, total: calc.total } });
    return contrato(id);
  }

  async function fechar(req, id, input = {}) {
    const c0 = await cfg();
    const r = await V.contratos.get(id);
    if (!r) throw notFound('Contrato de varejo');
    if (r.U_Status !== 'DEV') throw badRequest('Registre a devolução antes de fechar.');
    const bruto = round2(r[RA2].reduce((s, l) => s + Number(l.U_Total), 0));
    const pct = Math.max(0, Math.min(100, Number(String(input.descontoPct ?? 0).replace(',', '.')) || 0));
    const alcada = Number(par(c0, 'VAR_DESC_ALCADA', r.U_LojaDev)) || 0;
    if (pct > alcada && !req.user.perms.includes('var.desconto')) throw forbidden(`Desconto acima de ${alcada}% precisa de supervisor.`);
    if (pct > 0 && !str(input.motivo, 200)) throw badRequest('Informe o motivo do desconto.');
    const desconto = round2((bruto * pct) / 100);
    const total = round2(bruto - desconto);
    const acordo = r.U_Acordo ? await V.acordos.get(r.U_Acordo) : null;
    if (acordo?.U_Faturamento === 'MEN' || (acordo && r.U_Garantia === 'ACO')) {
      // acordo corporativo: devolve a garantia (se houve) e o contrato espera a fatura mensal da empresa
      const gw0 = gatewayDe(c0);
      const pg = [];
      if (r.U_Garantia === 'CAR' && r.U_PreAutId) {
        await gw0.cancelar({ transId: r.U_PreAutId });
        pg.push({ U_Data: agora(), U_Forma: 'CAR', U_Tipo: 'CANC', U_Valor: Number(r.U_GarValor), U_TransId: r.U_PreAutId, U_Status: 'OK', U_DocB1: 0 });
      } else if (r.U_Garantia === 'PIX' && Number(r.U_GarValor)) {
        const dv = await gw0.devolverPix({ transId: r[RA3][0]?.U_TransId, valor: Number(r.U_GarValor) });
        pg.push({ U_Data: agora(), U_Forma: 'PIX', U_Tipo: 'DEVCAU', U_Valor: Number(r.U_GarValor), U_TransId: dv.transId, U_Status: 'OK', U_DocB1: 0 });
      }
      await V.contratos.update(id, { U_Total: total, U_Desconto: desconto, U_Pago: 0, U_DocType: 'MEN', U_DocEntryB1: 0, U_DocNumB1: 0, U_Status: 'FEC',
        U_Obs: pct ? `Desconto ${pct}%: ${str(input.motivo, 200)}` : r.U_Obs, ...(pg.length ? { [RA3]: pg } : {}) }, r.U_Versao);
      audit.record(req, { action: 'fechar_acordo', entity: 'varejo_contrato', id, after: { bruto, desconto, total, acordo: r.U_Acordo } });
      return { ...(await contrato(id)), aviso: `Sem cobrança no balcão: entra na fatura mensal do acordo ${acordo?.Name || r.U_Acordo}.` };
    }
    const gw = gatewayDe(c0);
    const pagamentos = [];
    const pago = { valor: 0, forma: r.U_Garantia, transId: '' };
    if (r.U_Garantia === 'CAR') {
      const cap = await gw.capturar({ transId: r.U_PreAutId, valor: total });
      pagamentos.push({ U_Data: agora(), U_Forma: 'CAR', U_Tipo: 'CAPT', U_Valor: total, U_TransId: cap.transId, U_Status: 'OK', U_DocB1: 0 });
      Object.assign(pago, { valor: total, transId: cap.transId });
    } else {
      const caucao = Number(r.U_GarValor) || 0;
      if (total > caucao) {
        const px = await gw.cobrarPix({ valor: round2(total - caucao) });
        pagamentos.push({ U_Data: agora(), U_Forma: 'PIX', U_Tipo: 'PAG', U_Valor: round2(total - caucao), U_TransId: px.transId, U_Status: 'OK', U_DocB1: 0 });
      } else if (caucao > total) {
        const dv = await gw.devolverPix({ transId: r[RA3][0]?.U_TransId, valor: round2(caucao - total) });
        pagamentos.push({ U_Data: agora(), U_Forma: 'PIX', U_Tipo: 'DEVCAU', U_Valor: round2(caucao - total), U_TransId: dv.transId, U_Status: 'OK', U_DocB1: 0 });
      }
      Object.assign(pago, { valor: total, transId: r[RA3][0]?.U_TransId || '' });
    }

    // documento e recebimento no SAP B1 (falha no B1 não desfaz o fechamento: fica o aviso para reprocessar)
    const loja = await V.lojas.get(r.U_LojaRet);
    let doc = null;
    let avisoB1 = '';
    const tipoDoc = c0.VAR_DOC_B1 === 'RAS' ? 'RAS' : 'FAT';
    try {
      const corpo = { CardCode: r.U_CardCode, DocDate: d10(r.U_DtDev), DocDueDate: d10(r.U_DtDev), U_SPS_RacEntry: r.DocEntry,
        Comments: `Locação ${r.DocNum} — ${r.U_Placa} — ${r.U_DtRet.replace('T', ' ')} a ${r.U_DtDev.replace('T', ' ')}`.slice(0, 254),
        DocumentLines: r[RA2].map((l) => ({ ItemCode: l.U_ItemCode, Quantity: Number(l.U_Qtd), UnitPrice: Number(l.U_Preco), FreeText: l.U_Descr.slice(0, 100) })),
        ...(Number(loja?.U_Filial) ? { BPL_IDAssignedToInvoice: Number(loja.U_Filial) } : {}), ...(pct ? { DiscountPercent: pct } : {}) };
      if (tipoDoc === 'RAS') corpo.DocObjectCode = 'oInvoices';
      // fotos da retirada e da devolução no documento (prova de avaria e de combustível)
      const fotosRac = [...JSON.parse(r.U_FotosRet || '[]').map((f) => ({ ...f, legenda: `saida ${f.legenda || ''}` })),
        ...JSON.parse(r.U_FotosDev || '[]').map((f) => ({ ...f, legenda: `devolucao ${f.legenda || ''}` }))];
      const anexo = await anexarFotos(sl, c0, fotosRac, `ASTER-RAC-${r.DocNum}`);
      if (anexo) corpo.AttachmentEntry = anexo;
      doc = await sl.request('POST', tipoDoc === 'RAS' ? 'Drafts' : 'Invoices', corpo);
      const rec = await sl.request('POST', 'IncomingPayments', { CardCode: r.U_CardCode, DocDate: d10(r.U_DtDev), U_SPS_RacEntry: r.DocEntry, U_SPS_TransId: pago.transId,
        ...(tipoDoc === 'FAT' ? { PaymentInvoices: [{ DocEntry: doc.DocEntry, SumApplied: total, InvoiceType: 'it_Invoice' }] } : {}),
        ...(r.U_Garantia === 'CAR' ? { PaymentCreditCards: [{ CreditCard: Number(c0.VAR_CARTAO_B1) || 1, CreditSum: total, VoucherNum: pago.transId.slice(-20) }] }
          : { TransferSum: total, TransferAccount: c0.VAR_CONTA_PIX || '', TransferReference: pago.transId.slice(-20) }) });
      pagamentos.forEach((p) => (p.U_DocB1 = rec.DocEntry));
    } catch (e) {
      avisoB1 = `Contrato fechado e pagamento registrado, mas o documento no SAP B1 falhou: ${e.message}`;
    }
    await V.contratos.update(id, { U_Total: total, U_Desconto: desconto, U_Pago: total, U_DocType: tipoDoc, U_DocEntryB1: doc?.DocEntry || 0, U_DocNumB1: doc?.DocNum || 0,
      U_Status: 'FEC', U_PreAutSt: r.U_Garantia === 'CAR' ? 'CAP' : r.U_PreAutSt, U_Obs: pct ? `Desconto ${pct}%: ${str(input.motivo, 200)}` : r.U_Obs,
      [RA3]: pagamentos }, r.U_Versao);
    audit.record(req, { action: 'fechar', entity: 'varejo_contrato', id, after: { bruto, desconto, total, doc: doc?.DocNum } });
    if (msg) {
      const bp = await repos.partners.get(r.U_CardCode);
      await msg.notificar('RECIBO', { nome: (r[RA1] || [])[0]?.U_Nome || r.U_CardName, email: bp?.EmailAddress, fone: bp?.Phone1 },
        { contrato: r.DocNum, placa: r.U_Placa, valor: brl(total) }, `RAC-${r.DocNum}`);
    }
    return { ...(await contrato(id)), avisoB1 };
  }

  async function liberarCarro(req, code) {
    const at = await repos.assets.get(code);
    if (!at || at.U_Varejo !== 'S') throw notFound('Carro');
    if (at.U_Status !== 'PRE') throw badRequest('O carro não está em preparação.');
    await sl.request('PATCH', `${SET.ATV}('${at.Code}')`, { U_Status: 'DIS', U_Versao: (Number(at.U_Versao) || 0) + 1 });
    audit.record(req, { action: 'liberar_carro', entity: 'ativo', id: at.Code });
    return repos.assets.get(code);
  }

  /* ================= consultas ================= */

  async function contrato(id) {
    const r = await V.contratos.get(id);
    if (!r) throw notFound('Contrato de varejo');
    const prev = r.U_Status === 'ABE' ? periodo(r.U_DtRet, agora(), {}) : null;
    const at = await repos.assets.get(r.U_Ativo);
    return { ...r, familia: at?.U_Familia || '', atrasado: r.U_Status === 'ABE' && r.U_DtDevPrev < agora(), emUso: prev };
  }

  async function contratos({ status, loja } = {}) {
    return (await V.contratos.all()).filter((r) => (!status || r.U_Status === status) && (!loja || r.U_LojaRet === loja || r.U_LojaDevPrev === loja || r.U_LojaDev === loja))
      .map(({ U_Assinatura: _a, U_FotosRet: _f1, U_FotosDev: _f2, U_ChkRet: _c1, U_ChkDev: _c2, ...x }) => ({ ...x, atrasado: x.U_Status === 'ABE' && x.U_DtDevPrev < agora() }));
  }

  /**
   * Indicadores do varejo (painel): ocupação, diária média, receita por carro por dia, venda de proteções e adicionais,
   * receita extra na devolução, reservas por canal e não comparecimento, carros parados em preparação e equilíbrio entre lojas.
   * Período: os últimos `dias` até agora; `loja` vazia = todas.
   */
  async function indicadores({ loja = '', dias = 30 } = {}) {
    const c0 = await cfg();
    dias = Math.max(1, Math.min(365, Number(dias) || 30));
    const now = agora();
    const ini = (() => {
      const d = new Date(`${now}:00Z`);
      d.setUTCDate(d.getUTCDate() - dias);
      return d.toISOString().slice(0, 16);
    })();
    const [ativos, racs, res, lojas, ads] = await Promise.all([repos.assets.all(), V.contratos.all(), V.reservas.all(), V.lojas.all(), V.adicionais.all()]);
    const daLoja = (l) => !loja || l === loja;
    const frota = ativos.filter((a) => a.U_Varejo === 'S' && a.U_Status !== 'BAI' && (daLoja(a.U_Loja) || (a.U_Status === 'LOC' && racs.some((r) => r.DocEntry === a.U_RacAtual && daLoja(r.U_LojaRet)))));
    const st = { DIS: 0, PRE: 0, LOC: 0, MAN: 0, RES: 0 };
    frota.forEach((a) => (st[a.U_Status] = (st[a.U_Status] || 0) + 1));
    const min = (a, b) => (a < b ? a : b);
    const max = (a, b) => (a > b ? a : b);
    const horas = (a, b) => (new Date(`${b}:00Z`) - new Date(`${a}:00Z`)) / 3600000;
    const doPeriodo = racs.filter((r) => r.U_Status !== 'CAN' && daLoja(r.U_LojaRet));
    // ocupação no período: horas de carro alugado / horas de frota disponível
    const horasAlugadas = doPeriodo.reduce((s, r) => {
      const a = max(r.U_DtRet, ini);
      const b = min(r.U_DtDev || now, now);
      return s + (b > a ? horas(a, b) : 0);
    }, 0);
    const capacidade = frota.length * dias * 24;
    const fechados = doPeriodo.filter((r) => r.U_Status === 'FEC' && r.U_DtDev >= ini);
    const linhas = fechados.flatMap((r) => r[RA2] || []);
    const soma = (tipos) => round2(linhas.filter((l) => tipos.includes(l.U_Tipo)).reduce((s, l) => s + Number(l.U_Total), 0));
    const qtdDias = linhas.filter((l) => l.U_Tipo === 'DIA').reduce((s, l) => s + Number(l.U_Qtd), 0);
    const receita = round2(fechados.reduce((s, r) => s + Number(r.U_Total), 0));
    const obrig = new Set(ads.filter((a) => a.U_Obrig === 'S').map((a) => a.Code));
    const retiradas = doPeriodo.filter((r) => r.U_DtRet >= ini);
    const comExtra = retiradas.filter((r) => String(r.U_Adicionais || '').split(';').filter(Boolean).some((x) => !obrig.has(x.split(':')[0])));
    const resPeriodo = res.filter((r) => daLoja(r.U_LojaRet) && r.U_DtRet >= ini && r.U_DtRet <= now);
    const canais = {};
    res.filter((r) => daLoja(r.U_LojaRet) && r.U_DtRet >= ini).forEach((r) => (canais[r.U_Canal] = (canais[r.U_Canal] || 0) + 1));
    const nsh = resPeriodo.filter((r) => r.U_Status === 'NSH').length;
    const atd = resPeriodo.filter((r) => r.U_Status === 'ATD').length;
    // carros parados em preparação: desde a devolução do último contrato
    const prep = frota.filter((a) => a.U_Status === 'PRE').map((a) => {
      const ult = racs.filter((r) => r.U_Ativo === a.Code && r.U_DtDev).sort((x, y) => (x.U_DtDev < y.U_DtDev ? 1 : -1))[0];
      const h = ult ? round2(horas(ult.U_DtDev, now)) : null;
      return { Code: a.Code, Name: a.Name, U_Placa: a.U_Placa, U_Loja: a.U_Loja, desde: ult?.U_DtDev || '', horas: h, alerta: h != null && h > Number(par(c0, 'VAR_PREP_ALERTA_H', a.U_Loja)) };
    }).sort((a, b) => (b.horas || 0) - (a.horas || 0));
    // equilíbrio entre lojas nos próximos 3 dias: carros no pátio + chegadas previstas − retiradas reservadas
    const ate = (() => {
      const d = new Date(`${now}:00Z`);
      d.setUTCDate(d.getUTCDate() + 3);
      return d.toISOString().slice(0, 16);
    })();
    const equilibrio = lojas.filter((l) => l.U_Ativa !== 'N' && daLoja(l.Code)).map((l) => {
      const patio = ativos.filter((a) => a.U_Varejo === 'S' && a.U_Loja === l.Code && ['DIS', 'PRE'].includes(a.U_Status)).length;
      const chegam = racs.filter((r) => r.U_Status === 'ABE' && r.U_LojaDevPrev === l.Code && r.U_DtDevPrev <= ate).length;
      const saem = res.filter((r) => r.U_Status === 'CNF' && r.U_LojaRet === l.Code && r.U_DtRet <= ate).length;
      const vemDeFora = racs.filter((r) => r.U_Status === 'ABE' && r.U_LojaDevPrev === l.Code && r.U_LojaRet !== l.Code).length;
      return { loja: l.Code, nome: l.Name, patio, chegam, saem, saldo: patio + chegam - saem, vemDeFora };
    });
    const hoje0 = now.slice(0, 10);
    return {
      loja, dias, ini, agora: now, lojas: lojas.filter((l) => l.U_Ativa !== 'N').map((l) => ({ Code: l.Code, Name: l.Name })),
      frota: { total: frota.length, ...st, ocupacaoAgora: frota.length ? st.LOC / frota.length : 0 },
      ocupacaoPeriodo: capacidade ? Math.min(1, horasAlugadas / capacidade) : 0,
      receita, contratosFechados: fechados.length,
      diariaMedia: qtdDias ? round2(soma(['DIA']) / qtdDias) : 0,
      receitaCarroDia: frota.length ? round2(receita / (frota.length * dias)) : 0,
      ticketMedio: fechados.length ? round2(receita / fechados.length) : 0,
      adicionais: { receita: soma(['PROT', 'ADIC']), pctContratos: retiradas.length ? comExtra.length / retiradas.length : 0, contratos: retiradas.length },
      extras: { HEX: soma(['HEX']), KM: soma(['KM']), COMB: soma(['COMB']), RET: soma(['RET']), AVA: soma(['AVA']), PED: soma(['PED']) },
      reservas: { canais, noShow: nsh, atendidas: atd, taxaNoShow: nsh + atd ? nsh / (nsh + atd) : 0 },
      hoje: {
        retiradas: res.filter((r) => r.U_Status === 'CNF' && daLoja(r.U_LojaRet) && d10(r.U_DtRet) === hoje0).length,
        devolucoes: racs.filter((r) => r.U_Status === 'ABE' && daLoja(r.U_LojaDevPrev) && d10(r.U_DtDevPrev) <= hoje0).length,
        atrasados: racs.filter((r) => r.U_Status === 'ABE' && daLoja(r.U_LojaDevPrev) && r.U_DtDevPrev < now).length,
        aFechar: racs.filter((r) => r.U_Status === 'DEV' && daLoja(r.U_LojaDev)).length,
      },
      preparacao: prep, equilibrio,
    };
  }

  /**
   * Fatura mensal dos acordos corporativos: junta os contratos fechados do acordo até o fim da competência que ainda não foram faturados
   * e emite uma nota por empresa no SAP B1 (uma linha por cobrança, identificando a locação, a placa e o condutor).
   */
  async function faturaAcordos(req, { comp, gerar = false } = {}) {
    const c = /^\d{6}$/.test(String(comp || '')) ? String(comp) : hoje().slice(0, 7).replace('-', '');
    const fim = new Date(Date.UTC(Number(c.slice(0, 4)), Number(c.slice(4)), 0)).toISOString().slice(0, 10); // último dia da competência
    const [acordos, racs, lojas] = await Promise.all([V.acordos.all(), V.contratos.all(), V.lojas.all()]);
    const out = [];
    for (const a of acordos.filter((x) => x.U_Faturamento === 'MEN')) {
      const lista = racs.filter((r) => r.U_Acordo === a.Code && r.U_Status === 'FEC' && r.U_DocType === 'MEN' && !Number(r.U_DocEntryB1) && d10(r.U_DtDev) <= fim)
        .sort((x, y) => (x.U_DtDev < y.U_DtDev ? -1 : 1));
      if (!lista.length) continue;
      const bp = await repos.partners.get(a.U_CardCode);
      const item = { acordo: a.Code, nome: a.Name, CardCode: a.U_CardCode, CardName: bp?.CardName || '', contratos: lista.map((r) => ({ DocEntry: r.DocEntry, DocNum: r.DocNum,
        U_Placa: r.U_Placa, condutor: (r[RA1] || [])[0]?.U_Nome || '', U_DtRet: r.U_DtRet, U_DtDev: r.U_DtDev, U_Total: Number(r.U_Total) })),
      total: round2(lista.reduce((s, r) => s + Number(r.U_Total), 0)) };
      if (gerar) {
        const linhas = lista.flatMap((r) => {
          const bruto = (r[RA2] || []).reduce((s, l) => s + Number(l.U_Total), 0);
          const fator = bruto ? Number(r.U_Total) / bruto : 1;
          const cond = (r[RA1] || [])[0]?.U_Nome || '';
          return (r[RA2] || []).map((l) => ({ ItemCode: l.U_ItemCode, Quantity: Number(l.U_Qtd), UnitPrice: round2(Number(l.U_Preco) * fator),
            FreeText: `Loc. ${r.DocNum} ${r.U_Placa} ${cond}: ${l.U_Descr}`.slice(0, 100) }));
        });
        const loja = lojas.find((l) => l.Code === lista[0].U_LojaRet);
        const doc = await sl.request('POST', 'Invoices', { CardCode: a.U_CardCode, DocDate: hoje(), DocDueDate: addDias(hoje(), Number(a.U_Prazo) || 30),
          Comments: `Acordo ${a.Name} — locações de varejo até ${fim.split('-').reverse().join('/')} (${lista.length} contrato(s))`.slice(0, 254),
          ...(Number(loja?.U_Filial) ? { BPL_IDAssignedToInvoice: Number(loja.U_Filial) } : {}), DocumentLines: linhas });
        for (const r of lista) {
          const atual = await V.contratos.get(r.DocEntry);
          await V.contratos.update(r.DocEntry, { U_DocEntryB1: doc.DocEntry, U_DocNumB1: doc.DocNum }, atual.U_Versao);
        }
        audit.record(req, { action: 'fatura_acordo', entity: 'varejo_acordo', id: a.Code, after: { comp: c, nota: doc.DocNum, contratos: lista.length, total: item.total } });
        item.nota = doc.DocNum;
      }
      out.push(item);
    }
    return { comp: c, ate: fim, acordos: out };
  }

  /* ---------------- pedágios (extrato da tag) ---------------- */

  /** Lê o extrato: uma passagem por linha — placa; data e hora; praça; valor (separador ; , ou tab; data dd/mm/aaaa hh:mm ou ISO). */
  function lerExtrato(texto) {
    const out = [];
    const erros = [];
    String(texto || '').split(/\r?\n/).forEach((ln, i) => {
      if (!ln.trim()) return;
      const c = ln.split(/[;\t]/.test(ln) ? /[;\t]/ : ',').map((x) => x.trim().replace(/^"|"$/g, ''));
      if (c.length < 4) return erros.push(`linha ${i + 1}: esperado placa; data e hora; praça; valor`);
      const placa = c[0].toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa)) return i === 0 ? undefined : erros.push(`linha ${i + 1}: placa inválida (${c[0]})`);
      const m = c[1].match(/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2})/) || c[1].match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
      if (!m) return erros.push(`linha ${i + 1}: data e hora inválidas (${c[1]})`);
      const dt = m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}`;
      const valor = round2(Number(c.slice(3).join(',').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3})/g, '').replace(',', '.')));
      if (!(valor > 0)) return erros.push(`linha ${i + 1}: valor inválido`);
      out.push({ placa, dt, praca: str(c[2], 100), valor });
    });
    return { linhas: out, erros };
  }

  async function racNaHora(ativo, quando) {
    const racs = (await V.contratos.all()).filter((r) => r.U_Ativo === ativo && r.U_Status !== 'CAN');
    return racs.find((r) => r.U_DtRet <= quando && (r.U_Status === 'ABE' ? true : r.U_DtDev >= quando)) || null;
  }

  /** Coloca no contrato devolvido (ou do acordo ainda não faturado) as passagens pendentes dele. */
  async function levarPedagios(c0, racEntry) {
    const pend = (await V.pedagios.all()).filter((p) => Number(p.U_RacEntry) === Number(racEntry) && p.U_Status === 'PEN');
    if (!pend.length) return 0;
    const r = await V.contratos.get(racEntry);
    const aceita = r.U_Status === 'DEV' || (r.U_Status === 'FEC' && r.U_DocType === 'MEN' && !Number(r.U_DocEntryB1));
    if (!aceita) return 0;
    const taxa = Number(c0.VAR_PED_TAXA) || 0;
    const novas = pend.map((p) => ({ U_Tipo: 'PED', U_Descr: `Pedágio ${p.U_Praca} em ${p.U_DtHora.replace('T', ' ')}`.slice(0, 150), U_Qtd: 1, U_Preco: Number(p.U_Valor),
      U_Total: Number(p.U_Valor), U_ItemCode: c0.VAR_ITEM_PEDAGIO, U_Memoria: `Extrato da tag ${p.Code}` }));
    if (taxa > 0) novas.push({ U_Tipo: 'PED', U_Descr: 'Taxa administrativa de pedágio', U_Qtd: pend.length, U_Preco: taxa, U_Total: round2(taxa * pend.length),
      U_ItemCode: c0.VAR_ITEM_PEDAGIO, U_Memoria: `${pend.length} passagem(ns) × ${taxa}` });
    const soma = round2(novas.reduce((s, l) => s + l.U_Total, 0));
    await V.contratos.update(racEntry, { U_Total: round2(Number(r.U_Total) + soma), [RA2]: [...r[RA2], ...novas] }, r.U_Versao, { replaceLines: true });
    for (const p of pend) await V.pedagios.patch(p.Code, { U_Status: 'COB' });
    return pend.length;
  }

  async function importarPedagios(req, { texto }) {
    const c0 = await cfg();
    const { linhas, erros } = lerExtrato(texto);
    if (!linhas.length) throw badRequest(erros[0] || 'Cole o extrato da operadora: placa; data e hora; praça; valor.');
    const [ativos, ja] = await Promise.all([sl.getAll(SET.ATV), V.pedagios.all()]);
    const chave = (p) => `${p.placa || p.U_Placa}|${p.dt || p.U_DtHora}|${Number(p.valor ?? p.U_Valor).toFixed(2)}`;
    const vistos = new Set(ja.map(chave));
    const lote = `PED-${agora().replace(/\D/g, '').slice(0, 12)}-${ja.length + 1}`;
    const res = { lote, importadas: 0, repetidas: 0, semCarro: [], porSituacao: { PEN: 0, COB: 0, EMP: 0 }, erros };
    const tocados = new Set();
    let n = ja.length;
    for (const p of linhas) {
      if (vistos.has(chave(p))) { res.repetidas += 1; continue; }
      vistos.add(chave(p));
      const at = ativos.find((a) => String(a.U_Placa || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === p.placa);
      if (!at) { res.semCarro.push(p.placa); continue; }
      const rac = await racNaHora(at.Code, p.dt);
      n += 1;
      const code = `${lote}-${String(n).padStart(4, '0')}`;
      await V.pedagios.create({ Code: code, Name: code, U_Placa: p.placa, U_Ativo: at.Code, U_DtHora: p.dt, U_Praca: p.praca, U_Valor: p.valor, U_RacEntry: rac?.DocEntry || 0,
        U_CardCode: rac?.U_CardCode || '', U_Status: rac ? 'PEN' : 'EMP', U_DocB1: 0, U_Lote: lote });
      res.importadas += 1;
      if (rac) tocados.add(rac.DocEntry); else res.porSituacao.EMP += 1;
    }
    for (const id of tocados) await levarPedagios(c0, id);
    const agoraLote = (await V.pedagios.all()).filter((p) => p.U_Lote === lote);
    res.porSituacao.PEN = agoraLote.filter((p) => p.U_Status === 'PEN').length;
    res.porSituacao.COB = agoraLote.filter((p) => p.U_Status === 'COB').length;
    audit.record(req, { action: 'importar_pedagios', entity: 'varejo_pedagio', id: lote, after: res });
    return res;
  }

  async function pedagios({ status } = {}) {
    const [lista, racs] = await Promise.all([V.pedagios.all(), V.contratos.all()]);
    const porId = new Map(racs.map((r) => [r.DocEntry, r]));
    return lista.filter((p) => !status || p.U_Status === status).sort((a, b) => (a.U_DtHora < b.U_DtHora ? 1 : -1)).map((p) => {
      const r = porId.get(Number(p.U_RacEntry));
      return { ...p, rac: r ? { DocEntry: r.DocEntry, DocNum: r.DocNum, U_CardName: r.U_CardName, U_Status: r.U_Status, U_Acordo: r.U_Acordo || '' } : null };
    });
  }

  /** Repasse das passagens de contratos já fechados: uma nota por contrato no SAP B1, com a taxa administrativa. */
  async function repassarPedagios(req, { rac }) {
    const c0 = await cfg();
    const r = await V.contratos.get(rac);
    if (!r) throw notFound('Contrato de varejo');
    if (await levarPedagios(c0, rac)) return { noContrato: true, contrato: await contrato(rac) };
    const pend = (await V.pedagios.all()).filter((p) => Number(p.U_RacEntry) === Number(rac) && p.U_Status === 'PEN');
    if (!pend.length) throw badRequest('Nenhuma passagem a repassar neste contrato.');
    if (r.U_Status !== 'FEC') throw badRequest('O contrato ainda está em uso: as passagens entram na devolução.');
    const taxa = Number(c0.VAR_PED_TAXA) || 0;
    const loja = await V.lojas.get(r.U_LojaRet);
    const doc = await sl.request('POST', 'Invoices', { CardCode: r.U_CardCode, DocDate: hoje(), DocDueDate: hoje(), U_SPS_RacEntry: r.DocEntry,
      Comments: `Pedágios da locação ${r.DocNum} — placa ${r.U_Placa} (${pend.length} passagem(ns))`.slice(0, 254),
      ...(Number(loja?.U_Filial) ? { BPL_IDAssignedToInvoice: Number(loja.U_Filial) } : {}),
      DocumentLines: [...pend.map((p) => ({ ItemCode: c0.VAR_ITEM_PEDAGIO, Quantity: 1, UnitPrice: Number(p.U_Valor), FreeText: `${p.U_Praca} ${p.U_DtHora.replace('T', ' ')}`.slice(0, 100) })),
        ...(taxa > 0 ? [{ ItemCode: c0.VAR_ITEM_PEDAGIO, Quantity: pend.length, UnitPrice: taxa, FreeText: 'Taxa administrativa de pedágio' }] : [])] });
    for (const p of pend) await V.pedagios.patch(p.Code, { U_Status: 'FAT', U_DocB1: doc.DocNum });
    audit.record(req, { action: 'repassar_pedagios', entity: 'varejo_contrato', id: rac, after: { nota: doc.DocNum, passagens: pend.length } });
    return { nota: doc.DocNum, passagens: pend.length, total: round2(pend.reduce((s, p) => s + Number(p.U_Valor), 0) + taxa * pend.length) };
  }

  async function assumirPedagio(req, code) {
    const p = await V.pedagios.get(code);
    if (!p) throw notFound('Passagem');
    if (p.U_Status !== 'PEN') throw badRequest('Só passagens a repassar podem virar custo da empresa.');
    await V.pedagios.patch(code, { U_Status: 'EMP' });
    audit.record(req, { action: 'assumir_pedagio', entity: 'varejo_pedagio', id: code });
    return V.pedagios.get(code);
  }

  /** Quadro da loja: retiradas e devoluções do dia, atrasados, contratos a fechar e a frota por situação. */
  async function quadro({ loja, data }) {
    const dia = d10(data) || agora().slice(0, 10);
    const [res, racs, ativos, cats] = await Promise.all([V.reservas.all(), V.contratos.all(), repos.assets.all(), V.categorias.all()]);
    const nomeCat = Object.fromEntries(cats.map((c) => [c.Code, c.Name]));
    const now = agora();
    const leve = ({ U_Assinatura: _a, U_FotosRet: _f1, U_FotosDev: _f2, U_ChkRet: _c1, U_ChkDev: _c2, ...x }) => x;
    return {
      loja, data: dia, agora: now,
      retiradas: res.filter((r) => r.U_Status === 'CNF' && r.U_LojaRet === loja && d10(r.U_DtRet) <= dia).sort((a, b) => (a.U_DtRet < b.U_DtRet ? -1 : 1))
        .map((r) => ({ ...r, categoriaNome: nomeCat[r.U_Categoria], atrasada: r.U_DtRet < now })),
      devolucoes: racs.filter((r) => r.U_Status === 'ABE' && r.U_LojaDevPrev === loja && d10(r.U_DtDevPrev) <= dia).sort((a, b) => (a.U_DtDevPrev < b.U_DtDevPrev ? -1 : 1))
        .map((r) => ({ ...leve(r), atrasado: r.U_DtDevPrev < now })),
      aFechar: racs.filter((r) => r.U_Status === 'DEV' && r.U_LojaDev === loja).map(leve),
      frota: ativos.filter((a) => a.U_Varejo === 'S' && (a.U_Loja === loja || (a.U_Status === 'LOC' && racs.some((r) => r.DocEntry === a.U_RacAtual && r.U_LojaRet === loja))))
        .map((a) => ({ Code: a.Code, Name: a.Name, U_Placa: a.U_Placa, U_Status: a.U_Status, U_CatVar: a.U_CatVar, categoriaNome: nomeCat[a.U_CatVar], U_Medidor: a.U_Medidor, U_Familia: a.U_Familia,
          U_Loja: a.U_Loja })),
    };
  }

  return { cadastros, salvarCadastro, salvarTarifa, escolherTarifa, disponibilidade, cotar, reservar, reservas, cancelarReserva, retirar, devolver, fechar,
    liberarCarro, contrato, contratos, quadro, indicadores, faturaAcordos, importarPedagios, pedagios, repassarPedagios, assumirPedagio, CANAIS };
}
