// Leituras, multas, disponibilidade e painel.
import { SET, LN, CFG_DEFAULTS } from '../b1/schema.js';
import { key } from '../b1/odata.js';
import { badRequest, notFound, d10, hoje, addDias, compDe, uid, agora } from '../lib/util.js';
import { validarFoto } from '../lib/fotos.js';
import { daFilial } from '../config/catalogo.js';

export function createOperationsService({ repos, audit, billing }) {
  /** Item locado de um ativo, a partir do contrato atual dele. */
  async function linhaAtual(ativoCode) {
    const at = await repos.assets.get(ativoCode);
    if (!at) throw badRequest(`Ativo ${ativoCode} não encontrado.`);
    const c = at.U_CtrAtual ? await repos.contracts.get(at.U_CtrAtual) : null;
    const l = c?.[LN].find((x) => x.U_Ativo === at.Code && x.U_StatusL === 'LOC');
    if (!l) throw badRequest(`Ativo ${ativoCode} não está locado.`);
    return { at, c, l };
  }

  /**
   * Registra a leitura do horímetro/hodômetro.
   * Lançada no campo (perfil Leiturista) com LEIT_CONFERENCIA = S: fica aguardando conferência e só vale no faturamento depois de conferida.
   * Quem tem permissão de conferir lança já conferida.
   */
  async function registerReading(req, { ativo, leitura, data, comp, abatimento = 0, origem = 'MAN', foto, obs }) {
    const { at, c, l } = await linhaAtual(ativo);
    const fim = Number(leitura);
    const ini = Number(at.U_Medidor) || 0;
    if (!Number.isFinite(fim)) throw badRequest(`${ativo}: leitura inválida.`);
    if (fim < ini) throw badRequest(`${ativo}: leitura ${fim} menor que a última (${ini}).`);
    const abat = Math.max(0, Number(abatimento) || 0);
    data = d10(data) || hoje();
    comp = comp || compDe(data);
    if (!/^\d{6}$/.test(comp)) throw badRequest('Competência inválida.');
    const cfg = daFilial(await repos.settings.all(), c.U_Filial || at.U_Filial);
    const podeConferir = req.user.perms.includes('leituras.conferir');
    const fotoOk = foto ? validarFoto(foto).src : '';
    // Só a leitura lançada no campo (origem CAM) exige foto e conferência; escritório, planilha, entrega e OS já são conferidas.
    const campo = origem === 'CAM';
    if (campo && !fotoOk && cfg.LEIT_FOTO_OBRIG !== 'N') throw badRequest('Tire a foto do painel (horímetro/hodômetro).');
    const pendente = campo && cfg.LEIT_CONFERENCIA !== 'N' && !podeConferir;
    const code = `${c.DocEntry}-${l.LineId}-${uid()}`;
    const rec = { Code: code, Name: code, U_CtrEntry: c.DocEntry, U_CtrLine: l.LineId, U_Ativo: at.Code, U_Comp: comp, U_Data: data, U_LeitIni: ini, U_LeitFim: fim,
      U_Abat: abat, U_Origem: origem, U_Situacao: pendente ? 'PEN' : 'CON', U_Foto: fotoOk, U_LancPor: req.user.login, U_ConfPor: pendente ? '' : req.user.login,
      U_DtConf: pendente ? '' : agora(), U_Obs: String(obs || '').slice(0, 254) };
    if (pendente) {
      await repos.readings.create(rec);
    } else {
      await repos.sl.batch([
        { method: 'POST', path: SET.MED, body: rec },
        { method: 'PATCH', path: `${SET.ATV}${key(at.Code)}`, body: { U_Medidor: fim, U_Versao: (Number(at.U_Versao) || 0) + 1 } },
      ]);
    }
    audit.record(req, { action: pendente ? 'leitura_campo' : 'leitura', entity: 'ativo', id: at.Code, after: { comp, ini, fim, abat, pendente } });
    return { ativo: at.Code, contrato: c.DocNum, uso: fim - ini - abat, situacao: rec.U_Situacao, code };
  }

  /** Conferência no escritório: aprova (vale no faturamento e atualiza o medidor) ou recusa com motivo. */
  async function conferirLeitura(req, code, { acao, obs }) {
    const m = await repos.readings.get(code);
    if (!m) throw notFound('Leitura');
    if (m.U_Situacao !== 'PEN') throw badRequest('Esta leitura já foi conferida.');
    const agoraDt = agora();
    if (acao === 'recusar') {
      if (!String(obs || '').trim()) throw badRequest('Informe o motivo da recusa (ex.: foto ilegível).');
      await repos.readings.patch(code, { U_Situacao: 'REC', U_ConfPor: req.user.login, U_DtConf: agoraDt, U_Obs: String(obs).slice(0, 254) });
    } else if (acao === 'aprovar') {
      const at = await repos.assets.get(m.U_Ativo);
      const atual = Number(at?.U_Medidor) || 0;
      const fim = Number(m.U_LeitFim);
      if (fim < atual) throw badRequest(`Leitura ${fim} menor que a última conferida (${atual}). Recuse e peça uma nova leitura.`);
      await repos.sl.batch([
        { method: 'PATCH', path: `${SET.MED}${key(code)}`, body: { U_Situacao: 'CON', U_LeitIni: atual, U_ConfPor: req.user.login, U_DtConf: agoraDt } },
        { method: 'PATCH', path: `${SET.ATV}${key(at.Code)}`, body: { U_Medidor: fim, U_Versao: (Number(at.U_Versao) || 0) + 1 } },
      ]);
    } else throw badRequest('Ação inválida.');
    audit.record(req, { action: `leitura:${acao}`, entity: 'ativo', id: m.U_Ativo, after: { code, obs } });
    return repos.readings.get(code);
  }

  /** Importa leituras de planilha CSV: ativo;leitura;data[;abatimento]. Linhas com erro não impedem as demais. */
  async function importReadings(req, csv, comp) {
    const rows = String(csv || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (rows.length > 2000) throw badRequest('Envie no máximo 2.000 linhas por vez.');
    const out = [];
    for (const [i, row] of rows.entries()) {
      const [ativo, leitura, data, abat] = row.split(/[;,\t]/).map((s) => s.trim());
      if (i === 0 && /ativo/i.test(ativo)) continue; // cabeçalho
      const dataIso = /^\d{2}\/\d{2}\/\d{4}$/.test(data || '') ? data.split('/').reverse().join('-') : data;
      try {
        out.push({ linha: i + 1, ok: true, ...(await registerReading(req, { ativo, leitura: String(leitura).replace(',', '.'), data: dataIso, comp, abatimento: abat, origem: 'PLA' })) });
      } catch (e) {
        out.push({ linha: i + 1, ok: false, ativo, message: e.message });
      }
    }
    return out;
  }

  /** Contrato de varejo com o carro na data/hora (retirada até a devolução, ou até agora se ainda está em uso). */
  async function racOnDate(ativo, data, hora) {
    if (!repos.varejo) return null;
    const quando = `${data}T${/^\d{2}:\d{2}$/.test(hora || '') ? hora : '12:00'}`;
    const racs = (await repos.varejo.contratos.all()).filter((r) => r.U_Ativo === ativo && r.U_Status !== 'CAN');
    return racs.find((r) => r.U_DtRet <= quando && (r.U_Status === 'ABE' || (r.U_DtDev || r.U_DtDevPrev) >= quando))
      || racs.find((r) => d10(r.U_DtRet) <= data && d10(r.U_DtDev || r.U_DtDevPrev) >= data) || null;
  }

  /** Contrato e item que estavam com o ativo numa data (para identificar o condutor da multa). */
  async function contractOnDate(ativo, data) {
    const ctrs = [...(await repos.contracts.open()), ...(await repos.contracts.billable())];
    for (const c of ctrs) {
      for (const l of c[LN] || []) {
        if (l.U_Ativo !== ativo || !l.U_DtSaida) continue;
        if (d10(l.U_DtSaida) <= data && (!l.U_DtDevol || d10(l.U_DtDevol) >= data)) return { c, l };
      }
    }
    return null;
  }

  async function createFine(req, input) {
    const at = await repos.assets.get(input.ativo);
    if (!at || at.U_Tipo !== 'VEI') throw badRequest('Escolha um veículo.');
    const data = d10(input.data);
    if (!data) throw badRequest('Informe a data da infração.');
    const valor = Number(input.valor);
    if (!(valor > 0)) throw badRequest('Informe o valor da multa.');
    const hit = await contractOnDate(at.Code, data);
    const rac = hit ? null : await racOnDate(at.Code, data, input.hora);
    const cond = rac ? (rac.SPS_LRA1Collection || []).find((x) => x.U_Principal === 'S') || rac.SPS_LRA1Collection?.[0] : null;
    const code = `M-${uid()}`;
    const rec = { Code: code, Name: `AIT ${String(input.ait || '').slice(0, 30)}`, U_Ativo: at.Code, U_Placa: at.U_Placa || '', U_DtInfr: data,
      U_HrInfr: String(input.hora || '').slice(0, 5), U_AIT: String(input.ait || '').slice(0, 30), U_Descricao: String(input.descricao || '').slice(0, 100),
      U_Valor: valor, U_CtrEntry: hit ? hit.c.DocEntry : 0, U_CtrLine: hit ? hit.l.LineId : 0, U_CardName: hit ? hit.c.U_CardName : '',
      U_Condutor: hit ? hit.l.U_Condutor || '' : cond?.U_Nome || '', U_Status: 'PEN', U_Comp: '',
      U_RacEntry: rac ? rac.DocEntry : 0, U_CardCode: hit ? hit.c.U_CardCode || '' : rac?.U_CardCode || '', U_CNH: cond?.U_CNH || '', U_DocB1: 0 };
    if (rac) rec.U_CardName = rac.U_CardName;
    await repos.fines.create(rec);
    audit.record(req, { action: 'criar', entity: 'multa', id: code, after: rec });
    return rec;
  }

  async function setFineStatus(req, code, status) {
    const m = await repos.fines.get(code);
    if (!m) throw notFound('Multa');
    const ok = { PEN: ['IND', 'REP', 'PAG'], IND: ['REP', 'PAG'], REP: ['IND', 'PAG'] }[m.U_Status] || [];
    if (!ok.includes(status)) throw badRequest('Mudança de status não permitida para esta multa.');
    if (status === 'REP' && !m.U_CtrEntry && !m.U_RacEntry) throw badRequest('Multa sem contrato identificado não pode ser repassada.');
    const patch = { U_Status: status };
    // Varejo: não há próxima fatura do contrato; a multa e a taxa administrativa viram uma nota avulsa para o cliente no SAP B1.
    if (status === 'REP' && m.U_RacEntry && !Number(m.U_DocB1)) {
      const c0 = { ...CFG_DEFAULTS, ...(await repos.settings.all()) };
      const rac = await repos.varejo.contratos.get(m.U_RacEntry);
      const taxa = Number(c0.VAR_MULTA_TAXA) || 0;
      const lojas = rac ? await repos.varejo.lojas.get(rac.U_LojaRet) : null;
      const doc = await repos.sl.request('POST', 'Invoices', { CardCode: m.U_CardCode || rac?.U_CardCode, DocDate: hoje(), DocDueDate: hoje(), U_SPS_RacEntry: m.U_RacEntry,
        Comments: `Multa AIT ${m.U_AIT} — placa ${m.U_Placa} em ${d10(m.U_DtInfr)} — locação ${rac?.DocNum ?? m.U_RacEntry}`.slice(0, 254),
        ...(Number(lojas?.U_Filial) ? { BPL_IDAssignedToInvoice: Number(lojas.U_Filial) } : {}),
        DocumentLines: [{ ItemCode: c0.VAR_ITEM_MULTA, Quantity: 1, UnitPrice: Number(m.U_Valor), FreeText: `Multa ${m.U_AIT} ${m.U_Descricao}`.slice(0, 100) },
          ...(taxa > 0 ? [{ ItemCode: c0.VAR_ITEM_MULTA, Quantity: 1, UnitPrice: taxa, FreeText: 'Taxa administrativa de multa' }] : [])] });
      Object.assign(patch, { U_DocB1: doc.DocNum, U_Status: 'FAT', U_Comp: hoje().slice(0, 7).replace('-', '') });
    }
    await repos.fines.patch(code, patch);
    audit.record(req, { action: `status:${status}`, entity: 'multa', id: code, before: { U_Status: m.U_Status }, after: { U_Status: status } });
    return repos.fines.get(code);
  }

  /** Situação de cada ativo num período: disponível, reservado, locado, manutenção ou baixado. */
  async function availability({ ini, fim, familia, branches }) {
    ini = d10(ini) || hoje();
    fim = d10(fim) || addDias(ini, 30);
    if (fim < ini) throw badRequest('Período inválido.');
    const [assets, ctrs] = await Promise.all([repos.assets.all({ branches }), repos.contracts.open({ branches })]);
    const uso = new Map();
    for (const c of ctrs) {
      for (const l of c[LN] || []) {
        if (!l.U_Ativo || l.U_StatusL === 'DEV') continue;
        const inicio = d10(l.U_DtSaida) || d10(c.U_DtInicio);
        const termino = d10(l.U_DtDevol) || d10(c.U_DtFim) || '9999-12-31';
        if (inicio <= fim && termino >= ini) uso.set(l.U_Ativo, { contrato: c.DocNum, DocEntry: c.DocEntry, cliente: c.U_CardName, status: l.U_StatusL === 'LOC' ? 'LOC' : 'RES', ate: d10(c.U_DtFim) });
      }
    }
    return assets
      .filter((a) => !familia || a.U_Familia === familia)
      .map((a) => {
        const u = uso.get(a.Code);
        const status = a.U_Status === 'BAI' ? 'BAI' : a.U_Status === 'MAN' ? 'MAN' : u ? u.status : 'DIS';
        return { Code: a.Code, Name: a.Name, U_Tipo: a.U_Tipo, U_Familia: a.U_Familia, U_Placa: a.U_Placa, U_Serie: a.U_Serie, U_Varejo: a.U_Varejo || 'N', status, uso: u || null };
      });
  }

  async function dashboard({ branches }) {
    const comp = compDe(hoje());
    const [assets, ctrs, fat, multas] = await Promise.all([
      availability({ ini: hoje(), fim: hoje(), branches }), repos.contracts.open({ branches }), billing.list(comp, { branches }), repos.fines.list({}),
    ]);
    // Carros do varejo têm painel próprio (Varejo): não entram na ocupação da locação para empresas.
    const ops = assets.filter((a) => a.status !== 'BAI' && a.U_Varejo !== 'S');
    const cont = { DIS: 0, RES: 0, LOC: 0, MAN: 0 };
    ops.forEach((a) => (cont[a.status] = (cont[a.status] || 0) + 1));
    const familias = {};
    for (const a of ops) {
      const k = a.U_Familia || '(sem família)';
      familias[k] ||= { DIS: 0, RES: 0, LOC: 0, MAN: 0, total: 0 };
      familias[k][a.status]++;
      familias[k].total++;
    }
    const lim = addDias(hoje(), 30);
    const ativos = ctrs.filter((c) => c.U_Status === 'ATV');
    const abertas = multas.filter((m) => ['PEN', 'IND', 'REP'].includes(m.U_Status));
    const c0 = await repos.settings.all();
    return {
      comp, segmento: c0.SEGMENTO || 'MISTA',
      ativos: { total: ops.length, ...cont, ocupacao: ops.length ? cont.LOC / ops.length : 0 },
      contratosAtivos: ativos.length,
      vencendo: ativos.filter((c) => c.U_DtFim && d10(c.U_DtFim) <= lim).map((c) => ({ DocEntry: c.DocEntry, DocNum: c.DocNum, U_CardName: c.U_CardName, U_DtFim: c.U_DtFim }))
        .sort((a, b) => (d10(a.U_DtFim) < d10(b.U_DtFim) ? -1 : 1)),
      faturamento: {
        previsto: fat.filter((f) => f.situacao !== 'gerada').reduce((s, f) => s + f.total, 0),
        gerado: fat.filter((f) => f.situacao === 'gerada').reduce((s, f) => s + f.total, 0),
        atrasadas: fat.filter((f) => f.situacao === 'atrasada').length,
        vencendo: fat.filter((f) => f.situacao === 'vence').length,
      },
      multas: { quantidade: abertas.length, valor: abertas.reduce((s, m) => s + (Number(m.U_Valor) || 0), 0) },
      familias,
    };
  }

  return { registerReading, conferirLeitura, importReadings, createFine, setFineStatus, availability, dashboard, contractOnDate, racOnDate };
}
