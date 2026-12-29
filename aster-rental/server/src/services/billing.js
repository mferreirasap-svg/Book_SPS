// Faturamento: painel de parcelas, prévia, conferência/liberação, geração do documento no B1 e liberação para refaturar.
// A parcela (@SPS_LFAT, Code = contrato-competência) é criada antes do documento e serve de trava:
// a mesma competência nunca é faturada duas vezes, mesmo com dois usuários (requisito INT-02).
// Contratos com franquia, consumo ou mão de obra por hora passam por conferência: alguém decide, linha a linha, se cobra, abona ou
// ajusta (com motivo, @SPS_LFAJ) e libera; só a parcela liberada vira documento. A mão de obra vai em documento de serviço separado.
import { calcularParcela } from '../domain/billing/engine.js';
import { SET, DOM } from '../b1/schema.js';
import { daFilial } from '../config/catalogo.js';
import { badRequest, conflict, forbidden, notFound, hoje, agora, d10, compDe, compFmt, compRange, round2, pad, difDias, uid } from '../lib/util.js';

const DOC_SET = { RAS: 'Drafts', PRE: 'Orders', FAT: 'Invoices' };
const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const proxComp = (comp) => (comp.slice(4) === '12' ? `${Number(comp.slice(0, 4)) + 1}01` : `${comp.slice(0, 4)}${pad(Number(comp.slice(4)) + 1)}`);

export function createBillingService({ repos, audit, jobs, integ, readjust, msg }) {
  async function context(comp) {
    const [regras, cfg, leituras, foras, multas, apontamentos, pendencias] = await Promise.all([
      repos.rules.map(), repos.settings.all(), repos.readings.list({ comp }), repos.offPeriods.list({}), repos.fines.list({ status: 'REP' }),
      repos.appointments.list({ comp }), repos.pendings.list({ status: 'ABE' }),
    ]);
    return { regras, cfg, leituras, foras, multas, apontamentos, pendencias };
  }

  function calc(c, comp, ctx) {
    const de = Number(c.DocEntry);
    const doContrato = (rows) => rows.filter((m) => Number(m.U_CtrEntry) === de);
    const leit = doContrato(ctx.leituras);
    const r = calcularParcela({
      contrato: c, comp, regras: ctx.regras, itemMulta: ctx.cfg.ITEM_MULTA || '',
      // Leitura lançada no campo só vale depois de conferida.
      leituras: leit.filter((m) => !m.U_Situacao || m.U_Situacao === 'CON'),
      foras: doContrato(ctx.foras), multas: doContrato(ctx.multas), apontamentos: doContrato(ctx.apontamentos),
    });
    const pendLeit = leit.filter((m) => m.U_Situacao === 'PEN').length;
    if (pendLeit) r.avisos.push(`${pendLeit} leitura(s) de campo aguardando conferência.`);
    const pendApo = doContrato(ctx.apontamentos).filter((a) => a.U_Situacao === 'LAN').length;
    if (pendApo) r.avisos.push(`${pendApo} apontamento(s) de horas aguardando aprovação.`);
    // Diferenças de meses anteriores (faturados a menos) entram na próxima parcela até serem cobradas.
    const pend = doContrato(ctx.pendencias || []).filter((p) => p.U_CompDest <= comp && p.U_CompOrig !== comp);
    if (pend.length && r.motivo && /comodato/i.test(r.motivo)) return r;
    for (const p of pend) {
      const v = round2(Number(p.U_Valor) || 0);
      r.linhas.push({ tipo: 'PEN', pend: p.Code, ItemCode: p.U_ItemCode, qtd: 1, preco: v, total: v, servico: p.U_Servico === 'S',
        desc: `Diferença de ${compFmt(p.U_CompOrig)}: ${p.U_Descr}`.slice(0, 150),
        memoria: [`Faturado a menos em ${compFmt(p.U_CompOrig)} (${DOM.motivoAjuste[p.U_Motivo] || 'diferença'})${p.U_Obs ? `: ${p.U_Obs}` : ''}`] });
    }
    if (pend.length) {
      r.faturavel = true;
      delete r.motivo;
      r.total = round2(r.linhas.reduce((s, l) => s + l.total, 0));
    }
    return r;
  }

  /** O contrato passa por conferência antes de faturar? Marca do contrato ou regra geral (FAT_CONFERENCIA). */
  function precisaConferir(c, cfg, regras) {
    if (c.U_Conferir === 'S') return true;
    if (c.U_Conferir === 'N') return false;
    const modo = daFilial(cfg, c.U_Filial).FAT_CONFERENCIA || 'FRANQUIA';
    if (modo === 'TODOS') return true;
    if (modo === 'NENHUM') return false;
    const variavel = (x) => Number(x.U_Franquia) > 0 || regras[x.U_Regra]?.U_Tipo === 'CONS';
    return (c.SPS_LCT1Collection || []).some((l) => variavel(l) || (l.U_TipoLinha === 'MO' && l.U_UnidCobr !== 'M'))
      || (c.SPS_LCT2Collection || []).some(variavel);
  }

  /** Aplica abonos e ajustes da conferência nas linhas calculadas. */
  function aplicarAjustes(r, ajustes) {
    const linhas = r.linhas.map((l) => ({ ...l }));
    const notas = [];
    for (const a of ajustes) {
      const l = linhas[Number(a.U_Linha)];
      if (!l || l.desc.slice(0, 150) !== a.U_Descr) throw badRequest('As linhas do cálculo mudaram depois da liberação. Confira e libere de novo.');
      if (a.U_Tipo === 'ABO') {
        l.abonada = true;
        notas.push(`Abonado: ${l.desc} (${DOM.motivoAjuste[a.U_Motivo] || a.U_Motivo})`);
      } else if (a.U_Tipo === 'ADI') {
        const diferido = round2(l.total - (Number(a.U_VlrFinal) || 0));
        l.total = round2(Number(a.U_VlrFinal) || 0);
        l.preco = round2(l.total / (Number(l.qtd) || 1));
        l.adiado = diferido;
        if (l.total === 0) l.abonada = true;
        notas.push(`Cobrança no mês seguinte: ${l.desc} (${brl(diferido)})`);
      } else if (a.U_Tipo === 'AJU') {
        l.total = round2(Number(a.U_VlrFinal) || 0);
        l.preco = round2(l.total / (Number(l.qtd) || 1));
        l.ajustada = true;
        notas.push(`Ajustado: ${l.desc} de ${brl(a.U_VlrOrig)} para ${brl(l.total)}`);
      }
    }
    const finais = linhas.filter((l) => !l.abonada && l.total > 0);
    return { linhas: finais, total: round2(finais.reduce((s, x) => s + x.total, 0)), notas, todas: linhas };
  }

  /** Situação da competência para o painel: gerada, atrasada, vence em breve ou em dia. */
  function situacao(c, comp, parcela, alerta) {
    if (parcela && parcela.U_Status === 'OK') return 'gerada';
    const atual = compDe(hoje());
    if (comp < atual) return 'atrasada';
    if (comp > atual) return 'em_dia';
    const r = compRange(comp);
    const venc = `${r.ini.slice(0, 8)}${pad(Math.min(Number(c.U_DiaFat) || 1, r.dias))}`;
    const faltam = difDias(hoje(), venc);
    if (faltam < 0) return 'atrasada';
    if (faltam <= alerta) return 'vence';
    return 'em_dia';
  }

  async function list(comp, { branches } = {}) {
    compRange(comp);
    const [ctrs, ctx, parcelas] = await Promise.all([repos.contracts.billable({ branches }), context(comp), repos.installments.byComp(comp)]);
    const alerta = Number(ctx.cfg.DIAS_ALERTA_FAT) || 7;
    return ctrs
      .map((c) => {
        const r = calc(c, comp, ctx);
        const p = parcelas.find((x) => Number(x.U_CtrEntry) === Number(c.DocEntry));
        if (!r.faturavel && !p) return null;
        const exige = precisaConferir(c, ctx.cfg, ctx.regras);
        const liberada = p?.U_Status === 'LIB' && round2(p.U_ValorCalc) === round2(r.total);
        return {
          DocEntry: c.DocEntry, DocNum: c.DocNum, U_CardName: c.U_CardName, U_DiaFat: c.U_DiaFat, U_ModoFat: c.U_ModoFat, U_Status: c.U_Status,
          total: ['OK', 'LIB'].includes(p?.U_Status) && (p.U_Status === 'OK' || liberada) ? p.U_Valor : r.total, calculado: r.total,
          linhas: r.linhas.length, avisos: r.avisos, servico: r.linhas.some((l) => l.servico), pendencias: round2(r.linhas.filter((l) => l.pend).reduce((t, l) => t + l.total, 0)),
          conferencia: { exige, liberada: Boolean(liberada), mudou: p?.U_Status === 'LIB' && !liberada, por: p?.U_LibPor || '', em: p?.U_DtLib || '' },
          parcela: p ? { Code: p.Code, status: p.U_Status, docType: p.U_DocType, docNum: p.U_DocNum, docNum2: p.U_DocNum2 || 0, valor: p.U_Valor, erro: p.U_Erro } : null,
          situacao: situacao(c, comp, p, alerta),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.DocNum - b.DocNum);
  }

  async function preview(id, comp) {
    const c = await repos.contracts.get(id);
    if (!c) throw notFound('Contrato');
    const ctx = await context(comp);
    const parcela = await repos.installments.get(`${c.DocEntry}-${comp}`);
    const ajustes = parcela ? await repos.adjustments.byParcel(parcela.Code) : [];
    return { contrato: { DocEntry: c.DocEntry, DocNum: c.DocNum, U_CardName: c.U_CardName, U_ModoFat: c.U_ModoFat }, comp, ...calc(c, comp, ctx), parcela,
      conferir: precisaConferir(c, ctx.cfg, ctx.regras), ajustes, alcada: Number(daFilial(ctx.cfg, c.U_Filial).FAT_ALCADA_ABONO) || 0 };
  }

  /** Conferência: grava a decisão de cada linha (cobrar, abonar, ajustar) e libera a parcela para gerar o documento. */
  async function liberar(req, id, comp, ajustesIn = []) {
    if (readjust) await readjust.automatico(req, id, comp);
    const c = await repos.contracts.get(id);
    if (!c) throw notFound('Contrato');
    if (!['ATV', 'SUS', 'ENC'].includes(c.U_Status)) throw badRequest('Só contratos ativos, suspensos ou encerrados podem ser faturados.');
    const ctx = await context(comp);
    const r = calc(c, comp, ctx);
    if (!r.faturavel) throw badRequest(r.motivo || 'Nada a faturar.');
    if (r.avisos.length) throw badRequest(`Antes de liberar: ${r.avisos.join(' ')}`);
    const code = `${c.DocEntry}-${comp}`;
    const p = await repos.installments.get(code);
    if (p && ['OK', 'PRO'].includes(p.U_Status)) throw conflict('Esta competência já foi faturada.');
    if (!Array.isArray(ajustesIn)) throw badRequest('Ajustes inválidos.');
    const ajustes = [];
    let reducao = 0;
    for (const a of ajustesIn.filter((x) => x && ['ABO', 'AJU', 'ADI'].includes(x.tipo))) {
      const idx = Number(a.linha);
      const l = r.linhas[idx];
      if (!l) throw badRequest('Linha do cálculo inválida.');
      if (!DOM.motivoAjuste[a.motivo]) throw badRequest(`Informe o motivo do ajuste em "${l.desc}".`);
      const final = a.tipo === 'ABO' ? 0 : round2(Number(String(a.valor).replace(',', '.')));
      if (!Number.isFinite(final) || final < 0) throw badRequest(`Valor inválido em "${l.desc}".`);
      if (a.tipo === 'ADI' && final >= l.total) throw badRequest(`"${l.desc}": para cobrar no mês seguinte, informe um valor menor que o calculado (0 = tudo no mês seguinte).`);
      // Adiar não é perda: só abono e redução contam para a alçada.
      if (a.tipo !== 'ADI') reducao = round2(reducao + Math.max(0, l.total - final));
      ajustes.push({ idx, l, tipo: a.tipo, final, motivo: a.motivo, obs: String(a.obs || '').slice(0, 254) });
    }
    const alcada = Number(daFilial(ctx.cfg, c.U_Filial).FAT_ALCADA_ABONO) || 0;
    if (reducao > alcada && !req.user.perms.includes('faturamento.abonar')) {
      throw forbidden(`Abono/redução de ${brl(reducao)} acima da sua alçada (${brl(alcada)}). Peça a liberação a um gestor.`);
    }
    for (const old of await repos.adjustments.byParcel(code)) await repos.adjustments.remove(old.Code);
    const now = agora();
    for (const a of ajustes) {
      const k = `${code}-${a.idx}-${uid()}`.slice(0, 50);
      await repos.adjustments.create({ Code: k, Name: k, U_Parcela: code, U_Linha: a.idx, U_Descr: a.l.desc.slice(0, 150), U_Tipo: a.tipo, U_VlrOrig: a.l.total,
        U_VlrFinal: a.final, U_Motivo: a.motivo, U_Obs: a.obs, U_Usuario: req.user.login, U_Data: now });
    }
    const final = aplicarAjustes(r, await repos.adjustments.byParcel(code));
    const rec = { U_CtrEntry: c.DocEntry, U_Comp: comp, U_Status: 'LIB', U_Data: hoje(), U_Valor: final.total, U_ValorCalc: r.total, U_LibPor: req.user.login,
      U_DtLib: now, U_Usuario: req.user.login, U_Erro: '', U_DocEntry: 0, U_DocNum: 0, U_DocEntry2: 0, U_DocNum2: 0, U_Desc: 0, U_Acres: 0 };
    if (p) await repos.installments.patch(code, rec);
    else await repos.installments.create({ Code: code, Name: code, ...rec });
    audit.record(req, { action: 'liberar_parcela', entity: 'contrato', id: c.DocEntry, after: { comp, calculado: r.total, liberado: final.total, ajustes: final.notas } });
    return { contrato: c.DocNum, comp, calculado: r.total, liberado: final.total, ajustes: final.notas };
  }

  async function generateOne(req, id, comp, { desconto = 0, acrescimo = 0, descontoProximo = false } = {}) {
    if (readjust) await readjust.automatico(req, id, comp);
    const c = await repos.contracts.get(id);
    if (!c) throw notFound('Contrato');
    if (!['ATV', 'SUS', 'ENC'].includes(c.U_Status)) throw badRequest('Só contratos ativos, suspensos ou encerrados podem ser faturados.');
    const ctx = await context(comp);
    const r = calc(c, comp, ctx);
    if (!r.faturavel) throw badRequest(r.motivo || 'Nada a faturar.');
    if (r.avisos.length) throw badRequest(r.avisos.join(' '));
    const code = `${c.DocEntry}-${comp}`;
    const existente = await repos.installments.get(code);
    if (existente?.U_Status === 'OK') throw conflict(`Competência já faturada (documento ${existente.U_DocNum}).`);
    if (existente?.U_Status === 'PRO') throw conflict('Esta parcela está sendo gerada por outro usuário.');
    let ajustes = [];
    if (precisaConferir(c, ctx.cfg, ctx.regras)) {
      if (!existente || existente.U_Status !== 'LIB') throw badRequest('Contrato com conferência: confira e libere a parcela antes de gerar o documento.');
      if (round2(existente.U_ValorCalc) !== round2(r.total)) throw badRequest('O cálculo mudou depois da liberação (nova leitura, apontamento ou multa). Confira e libere de novo.');
      ajustes = await repos.adjustments.byParcel(code);
    }
    const final = aplicarAjustes(r, ajustes);
    if (!final.linhas.length) throw badRequest('Tudo foi abonado: não há documento a gerar.');
    desconto = round2(Math.max(0, Number(desconto) || 0));
    acrescimo = round2(Math.max(0, Number(acrescimo) || 0));
    const cfg = ctx.cfg;
    const separar = cfg.MO_DOC_SEPARADO !== 'N';
    const grupos = separar ? [final.linhas.filter((l) => !l.servico), final.linhas.filter((l) => l.servico)].filter((g) => g.length) : [final.linhas];
    const principal = grupos[0];
    const totalPrincipal = round2(principal.reduce((s, l) => s + l.total, 0));
    if (desconto >= totalPrincipal) throw badRequest('O desconto não pode ser maior que o valor da parcela.');

    const valor = round2(final.total - desconto + acrescimo);
    const trava = { Code: code, Name: code, U_CtrEntry: c.DocEntry, U_Comp: comp, U_Status: 'PRO', U_Data: hoje(), U_Valor: valor,
      U_Desc: desconto, U_Acres: acrescimo, U_Usuario: req.user.login, U_Erro: '', U_DocEntry: 0, U_DocNum: 0, U_DocEntry2: 0, U_DocNum2: 0 };
    try {
      await repos.installments.create(trava);
    } catch (e) {
      if (e.b1Code !== -2035 && e.statusCode !== 400) throw e;
      const ex = await repos.installments.get(code);
      if (!ex) throw e;
      if (ex.U_Status === 'OK') throw conflict(`Competência já faturada (documento ${ex.U_DocNum}).`);
      if (ex.U_Status === 'PRO') throw conflict('Esta parcela está sendo gerada por outro usuário.');
      const { Code: _c, Name: _n, ...reabrir } = trava;
      await repos.installments.patch(code, reabrir);
    }

    const tipo = c.U_ModoFat || 'RAS';
    const montar = (linhas, servico, primeiro) => {
      const uso = servico ? Number(cfg.B1_USAGE_SRV) || Number(cfg.USAGE) : Number(cfg.USAGE);
      const L = linhas.map((x) => ({ ItemCode: x.ItemCode, Quantity: x.qtd, UnitPrice: x.preco, FreeText: x.desc.slice(0, 100), ...(uso ? { Usage: uso } : {}) }));
      if (primeiro && acrescimo > 0) L.push({ ItemCode: linhas[0].ItemCode, Quantity: 1, UnitPrice: acrescimo, FreeText: 'Acréscimo' });
      const doc = {
        CardCode: c.U_CardCode, DocDate: hoje(), U_SPS_CtrEntry: c.DocEntry, U_SPS_Comp: comp,
        Comments: `${servico ? 'Mão de obra / operação' : 'Locação'} - contrato ${c.DocNum} - competência ${compFmt(comp)}${c.U_Obra ? ` - ${c.U_Obra}` : ''}${primeiro && final.notas.length ? ` - ${final.notas.join('; ')}` : ''}`.slice(0, 254),
        DocumentLines: L,
      };
      if (integ) Object.assign(doc, integ.extrasDocumento(cfg, c, { servico }));
      const tot = round2(linhas.reduce((s, l) => s + l.total, 0));
      if (primeiro && desconto > 0) doc.DiscountPercent = round2((desconto / (tot + acrescimo)) * 100 * 100) / 100;
      if (Number(c.U_Filial)) doc.BPL_IDAssignedToInvoice = Number(c.U_Filial);
      if (tipo === 'RAS') doc.DocObjectCode = 'oInvoices';
      if (tipo === 'PRE') doc.DocDueDate = hoje();
      return doc;
    };

    const criados = [];
    try {
      for (const [i, g] of grupos.entries()) criados.push(await repos.sl.request('POST', DOC_SET[tipo], montar(g, g[0].servico === true && separar, i === 0)));
    } catch (e) {
      const parcial = criados.length ? ` Documento ${criados[0].DocNum} já criado; o de serviço falhou.` : '';
      await repos.installments.patch(code, { U_Status: 'ERR', U_Erro: `${e.message}${parcial}`.slice(0, 254), U_DocEntry: criados[0]?.DocEntry || 0, U_DocNum: criados[0]?.DocNum || 0 })
        .catch(() => {});
      throw e;
    }
    const detalhe = JSON.stringify(final.todas.map(({ tipo: t, desc, qtd, preco, total, memoria, abonada, ajustada, servico }) => ({ tipo: t, desc, qtd, preco, total, memoria,
      abonada: Boolean(abonada), ajustada: Boolean(ajustada), servico: Boolean(servico) })));
    await repos.installments.patch(code, { U_Status: 'OK', U_DocType: tipo, U_DocEntry: criados[0].DocEntry, U_DocNum: criados[0].DocNum, U_DocEntry2: criados[1]?.DocEntry || 0,
      U_DocNum2: criados[1]?.DocNum || 0, U_Detalhe: detalhe });
    for (const x of final.linhas.filter((l) => l.multa)) await repos.fines.patch(x.multa, { U_Status: 'FAT', U_Comp: comp });
    // Pendências: as cobradas agora saem da fila; as adiadas (e o desconto, se pedido) viram pendência do mês seguinte.
    for (const x of final.todas.filter((l) => l.pend)) await repos.pendings.patch(x.pend, { U_Status: x.abonada && !x.adiado ? 'CAN' : 'FAT', U_Parcela: code });
    const novaPend = async (descr, valor, itemCode, servico, motivo, obs) => {
      const k = `P-${uid()}`;
      await repos.pendings.create({ Code: k, Name: k, U_CtrEntry: c.DocEntry, U_CompOrig: comp, U_CompDest: proxComp(comp), U_Descr: String(descr).slice(0, 150),
        U_ItemCode: itemCode || '', U_Valor: round2(valor), U_Servico: servico ? 'S' : 'N', U_Status: 'ABE', U_Parcela: '', U_Motivo: motivo || 'OUT', U_Obs: String(obs || '').slice(0, 254) });
    };
    for (const x of final.todas.filter((l) => l.adiado > 0)) {
      const aj = ajustes.find((a) => a.U_Tipo === 'ADI' && a.U_Descr === x.desc.slice(0, 150));
      await novaPend(x.desc.replace(/^Diferença de \d{2}\/\d{4}: /, ''), x.adiado, x.ItemCode, x.servico, aj?.U_Motivo, aj?.U_Obs);
    }
    if (descontoProximo && desconto > 0) await novaPend('Desconto concedido na parcela', desconto, principal[0].ItemCode, false, 'NEG', 'Desconto a recuperar no mês seguinte');
    audit.record(req, { action: 'faturar', entity: 'contrato', id: c.DocEntry, after: { comp, tipo, doc: criados.map((d) => d.DocNum), valor } });
    if (msg && tipo !== 'RAS') {
      const bp = await repos.partners.get(c.U_CardCode);
      await msg.notificar('FATURA', { nome: c.U_CardName, email: bp?.EmailAddress, fone: bp?.Cellular || bp?.Phone1 }, { contrato: c.DocNum, competencia: compFmt(comp),
        documento: criados[0].DocNum, valor: brl(valor), vencimento: criados[0].DocDueDate ? d10(criados[0].DocDueDate).split('-').reverse().join('/') : 'conforme a condição de pagamento' }, `CTR-${c.DocNum}-${comp}`);
    }
    return { contrato: c.DocNum, cliente: c.U_CardName, docType: tipo, docTypeName: DOM.modoFat[tipo], docNum: criados[0].DocNum, docNum2: criados[1]?.DocNum || 0, valor };
  }

  function generateBatch(req, comp, ids) {
    if (!Array.isArray(ids) || !ids.length) throw badRequest('Selecione ao menos um contrato.');
    compRange(comp);
    return jobs.start('faturamento', { createdBy: req.user.login, payload: { comp, ids }, total: ids.length }, async (progress) => {
      for (const id of ids) {
        try {
          progress({ ok: true, id, ...(await generateOne(req, id, comp)) });
        } catch (e) {
          progress({ ok: false, id, message: e.message });
        }
      }
    });
  }

  async function release(req, code) {
    const p = await repos.installments.get(code);
    if (!p) throw notFound('Parcela');
    if (p.U_Status === 'CAN') return p;
    await repos.installments.patch(code, { U_Status: 'CAN' });
    for (const m of await repos.fines.list({ ctr: p.U_CtrEntry, status: 'FAT' })) {
      if (m.U_Comp === p.U_Comp) await repos.fines.patch(m.Code, { U_Status: 'REP', U_Comp: '' });
    }
    for (const pe of await repos.pendings.list({ ctr: p.U_CtrEntry })) {
      if (pe.U_Parcela === code && ['FAT', 'CAN'].includes(pe.U_Status)) await repos.pendings.patch(pe.Code, { U_Status: 'ABE', U_Parcela: '' });
      else if (pe.U_CompOrig === p.U_Comp && pe.U_Status === 'ABE') await repos.pendings.remove(pe.Code);
    }
    audit.record(req, { action: 'liberar_refaturamento', entity: 'parcela', id: code, before: { U_Status: p.U_Status }, after: { U_Status: 'CAN' } });
    return repos.installments.get(code);
  }

  /**
   * Carteira: previsão do faturamento dos próximos meses por contrato e saldo a faturar até o fim da vigência.
   * Considera os itens já entregues pela regra de cada um (mensalidade, pro-rata, grupos) e as pendências em aberto.
   * Excedente de franquia, consumo e horas do operador dependem de leitura/apontamento: ficam fora e o contrato é marcado como "variável".
   */
  async function carteira({ meses = 12, branches } = {}) {
    meses = Math.min(36, Math.max(1, Number(meses) || 12));
    const atual = compDe(hoje());
    const comps = [atual];
    while (comps.length < meses) comps.push(proxComp(comps.at(-1)));
    const [ctrs, regras, cfg, pendencias] = await Promise.all([repos.contracts.billable({ branches }), repos.rules.map(), repos.settings.all(), repos.pendings.list({ status: 'ABE' })]);
    const ctxVazio = { regras, cfg, leituras: [], foras: [], multas: [], apontamentos: [], pendencias };
    const parcelas = {};
    for (const comp of comps.slice(0, 2)) for (const p of await repos.installments.byComp(comp)) parcelas[`${p.U_CtrEntry}-${comp}`] = p;
    const linhas = [];
    for (const c of ctrs.filter((x) => ['ATV', 'SUS'].includes(x.U_Status))) {
      const fimVig = c.U_DtFim ? compDe(c.U_DtFim) : '';
      const valores = {};
      let variavel = false;
      for (const comp of comps) {
        if (fimVig && comp > fimVig) break;
        const p = parcelas[`${c.DocEntry}-${comp}`];
        if (p && p.U_Status === 'OK') {
          valores[comp] = { valor: round2(p.U_Valor), faturado: true };
          continue;
        }
        const r = calc(c, comp, ctxVazio);
        if ((c.SPS_LCT1Collection || []).some((l) => Number(l.U_Franquia) > 0 || (l.U_TipoLinha === 'MO' && l.U_UnidCobr !== 'M'))
          || (c.SPS_LCT2Collection || []).some((g) => Number(g.U_Franquia) > 0)) variavel = true;
        if (r.faturavel) valores[comp] = { valor: r.total, faturado: false };
      }
      // saldo até o fim da vigência (limite de 5 anos para contratos sem fim)
      let saldo = 0;
      let comp = atual;
      for (let i = 0; i < 60 && (!fimVig || comp <= fimVig); i++, comp = proxComp(comp)) {
        if (parcelas[`${c.DocEntry}-${comp}`]?.U_Status === 'OK') continue;
        const r = i < comps.length && valores[comp] ? { faturavel: true, total: valores[comp].valor } : calc(c, comp, { ...ctxVazio, pendencias: [] });
        if (r.faturavel) saldo += r.total;
      }
      const total = round2(Object.values(valores).filter((v) => !v.faturado).reduce((s, v) => s + v.valor, 0));
      if (!total && !saldo) continue;
      linhas.push({ DocEntry: c.DocEntry, DocNum: c.DocNum, cliente: c.U_CardName, fim: c.U_DtFim || '', indice: c.U_Indice || '', gestor: c.U_Gestor || '',
        regiao: c.U_Regiao || '', valores, total, saldo: round2(saldo), variavel, semFim: !c.U_DtFim });
    }
    const totais = Object.fromEntries(comps.map((k) => [k, round2(linhas.reduce((s, l) => s + (l.valores[k]?.valor || 0), 0))]));
    const faturado = round2(linhas.reduce((s, l) => s + Object.values(l.valores).filter((v) => v.faturado).reduce((t, v) => t + v.valor, 0), 0));
    return { comps, linhas: linhas.sort((a, b) => b.saldo - a.saldo), totais, faturado, total: round2(linhas.reduce((s, l) => s + l.total, 0)),
      saldo: round2(linhas.reduce((s, l) => s + l.saldo, 0)), pendencias: round2(pendencias.reduce((s, p) => s + Number(p.U_Valor || 0), 0)) };
  }

  /** Pendências de faturamento (diferenças a cobrar). */
  async function pendencias({ status } = {}) {
    const [rows, ctrs] = await Promise.all([repos.pendings.list({ status }), repos.contracts.open()]);
    const nome = Object.fromEntries(ctrs.map((c) => [c.DocEntry, c]));
    return rows.map((p) => ({ ...p, DocNum: nome[p.U_CtrEntry]?.DocNum || p.U_CtrEntry, cliente: nome[p.U_CtrEntry]?.U_CardName || '' }));
  }

  async function cancelarPendencia(req, code, obs) {
    const p = await repos.pendings.get(code);
    if (!p) throw notFound('Pendência');
    if (p.U_Status !== 'ABE') throw badRequest('Esta pendência já foi cobrada ou cancelada.');
    if (!String(obs || '').trim()) throw badRequest('Informe o motivo do cancelamento.');
    const reducao = round2(Number(p.U_Valor) || 0);
    const ctrP = p.U_CtrEntry ? await repos.contracts.get(p.U_CtrEntry) : null;
    const c0 = daFilial(await repos.settings.all(), ctrP?.U_Filial);
    if (reducao > (Number(c0.FAT_ALCADA_ABONO) || 0) && !req.user.perms.includes('faturamento.abonar')) throw forbidden('Valor acima da sua alçada: peça a um gestor.');
    await repos.pendings.patch(code, { U_Status: 'CAN', U_Obs: String(obs).slice(0, 254) });
    audit.record(req, { action: 'cancelar_pendencia', entity: 'contrato', id: p.U_CtrEntry, after: { code, valor: p.U_Valor, obs } });
    return { ok: true };
  }

  return { list, preview, liberar, generateOne, generateBatch, release, precisaConferir, carteira, pendencias, cancelarPendencia };
}

export { DOC_SET };
export const SET_FAT = SET.FAT;
