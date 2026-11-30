// Reajuste de contratos por índice (IPCA, IGP-M, INPC…): tabela de índices mensais, contratos que fazem aniversário,
// cálculo do acumulado de 12 meses e aplicação (manual pelo painel ou automática ao faturar, conforme REAJ_AUTO).
// Cada reajuste fica registrado com os valores antes e depois (@SPS_LREJ).
import { LN, GR, CFG_DEFAULTS } from '../b1/schema.js';
import { badRequest, notFound, d10, hoje, addDias, round2, uid } from '../lib/util.js';

const addMeses = (data, n) => {
  const [y, m, d] = d10(data).split('-').map(Number);
  const alvo = new Date(Date.UTC(y, m - 1 + n, 1));
  const ult = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  return `${alvo.getUTCFullYear()}-${String(alvo.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, ult)).padStart(2, '0')}`;
};
const compDe = (data) => d10(data).slice(0, 7).replace('-', '');
const compMenos = (comp, n) => compDe(addMeses(`${comp.slice(0, 4)}-${comp.slice(4, 6)}-01`, -n));
const compFmt = (c) => `${c.slice(4, 6)}/${c.slice(0, 4)}`;

export function createReadjustService({ repos, audit }) {
  const cfg = async () => ({ ...CFG_DEFAULTS, ...(await repos.settings.all()) });
  const listaIndices = (c0) => String(c0.INDICES || '').split(';').map((s) => s.trim()).filter(Boolean);

  /** Acumulado dos 12 meses anteriores ao mês do aniversário. Ex.: aniversário em 12/2026 usa 12/2025 a 11/2026. */
  function acumulado(serie, compAniv) {
    const meses = Array.from({ length: 12 }, (_, i) => compMenos(compAniv, 12 - i));
    const porMes = Object.fromEntries(serie.map((x) => [x.U_Comp, Number(x.U_Pct)]));
    const faltam = meses.filter((m) => !(m in porMes));
    if (faltam.length) return { ok: false, faltam, meses };
    const fator = meses.reduce((f, m) => f * (1 + porMes[m] / 100), 1);
    return { ok: true, pct: round2((fator - 1) * 100 * 100) / 100, fator, meses };
  }

  /** Próximo aniversário do contrato: 12 meses depois do último reajuste (ou da data-base / início). */
  const proximoAniversario = (c) => addMeses(d10(c.U_UltReaj) || d10(c.U_DtBase) || d10(c.U_DtInicio), 12);

  async function indices() {
    const c0 = await cfg();
    const todos = await repos.indices.list();
    return listaIndices(c0).map((nome) => {
      const serie = todos.filter((x) => x.U_Indice === nome);
      const ult = serie.at(-1);
      const acum = ult ? acumulado(serie, compMenos(ult.U_Comp, -1)) : null;
      return { indice: nome, meses: serie.map((x) => ({ comp: x.U_Comp, pct: Number(x.U_Pct) })), ultimo: ult?.U_Comp || '', acumulado12: acum?.ok ? acum.pct : null };
    });
  }

  async function gravarIndice(req, { indice, comp, pct }) {
    const c0 = await cfg();
    if (!listaIndices(c0).includes(indice)) throw badRequest('Índice não cadastrado nos parâmetros (INDICES).');
    comp = String(comp || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(comp)) throw badRequest('Mês inválido (AAAAMM).');
    const v = Number(String(pct).replace(',', '.'));
    if (!Number.isFinite(v) || Math.abs(v) > 50) throw badRequest('Variação inválida (em %, ex.: 0,45).');
    const Code = `${indice}-${comp}`;
    if (await repos.indices.get(Code)) await repos.indices.patch(Code, { U_Pct: v });
    else await repos.indices.create({ Code, Name: Code, U_Indice: indice, U_Comp: comp, U_Pct: v });
    audit.record(req, { action: 'indice', entity: 'reajuste', id: Code, after: { pct: v } });
    return { ok: true };
  }

  /** Contratos com reajuste vencido ou a vencer (dentro do aviso). */
  async function pendentes({ dias } = {}) {
    const c0 = await cfg();
    const aviso = Number(dias ?? c0.REAJ_AVISO_DIAS) || 30;
    const lim = addDias(hoje(), aviso);
    const todos = await repos.indices.list();
    const out = [];
    for (const c of await repos.contracts.open()) {
      if (!['ATV', 'SUS'].includes(c.U_Status) || !c.U_Indice) continue;
      const aniv = proximoAniversario(c);
      if (aniv > lim) continue;
      if (c.U_DtFim && d10(c.U_DtFim) < aniv) continue;
      const acum = acumulado(todos.filter((x) => x.U_Indice === c.U_Indice), compDe(aniv));
      const mensal = round2((c[LN] || []).filter((l) => l.U_StatusL !== 'DEV' && !l.U_Grupo).reduce((s, l) => s + (Number(l.U_Valor) || 0), 0)
        + (c[GR] || []).reduce((s, g) => s + (Number(g.U_Valor) || 0), 0));
      out.push({ DocEntry: c.DocEntry, DocNum: c.DocNum, cliente: c.U_CardName, indice: c.U_Indice, aniversario: aniv, vencido: aniv <= hoje(),
        pct: acum.ok ? acum.pct : null, faltam: acum.ok ? [] : acum.faltam.map(compFmt), mensal, novo: acum.ok ? round2(mensal * acum.fator) : null });
    }
    return out.sort((a, b) => (a.aniversario < b.aniversario ? -1 : 1));
  }

  /** Aplica o reajuste do aniversário vencido em todos os valores do contrato (itens, grupos e mão de obra). */
  async function aplicar(req, ctrId, { modo = 'MAN' } = {}) {
    const c = await repos.contracts.get(ctrId);
    if (!c) throw notFound('Contrato');
    if (!c.U_Indice) throw badRequest('O contrato não tem índice de reajuste.');
    const aniv = proximoAniversario(c);
    if (aniv > hoje()) throw badRequest(`O reajuste deste contrato só vence em ${aniv.split('-').reverse().join('/')}.`);
    const acum = acumulado(await repos.indices.list(c.U_Indice), compDe(aniv));
    if (!acum.ok) throw badRequest(`Faltam os índices ${c.U_Indice} de ${acum.faltam.map(compFmt).join(', ')}.`);
    const f = acum.fator;
    const r = (v) => round2((Number(v) || 0) * f);
    const antes = { linhas: c[LN].map((l) => ({ LineId: l.LineId, U_Valor: l.U_Valor, U_Diaria: l.U_Diaria, U_VlrExced: l.U_VlrExced, U_VlrExtra: l.U_VlrExtra })),
      grupos: c[GR].map((g) => ({ LineId: g.LineId, U_Valor: g.U_Valor, U_Diaria: g.U_Diaria, U_VlrExced: g.U_VlrExced })) };
    const linhas = c[LN].map((l) => (l.U_StatusL === 'DEV' ? l : { ...l, U_Valor: r(l.U_Valor), U_Diaria: r(l.U_Diaria), U_VlrExced: r(l.U_VlrExced), U_VlrExtra: r(l.U_VlrExtra) }));
    const grupos = c[GR].map((g) => ({ ...g, U_Valor: r(g.U_Valor), U_Diaria: r(g.U_Diaria), U_VlrExced: r(g.U_VlrExced) }));
    await repos.contracts.update(c.DocEntry, { [LN]: linhas, [GR]: grupos, U_UltReaj: aniv }, c.U_Versao, { replaceLines: true });
    const code = `R-${uid()}`;
    await repos.readjusts.create({ Code: code, Name: code, U_CtrEntry: c.DocEntry, U_Data: aniv, U_Indice: c.U_Indice, U_Pct: acum.pct, U_Antes: JSON.stringify(antes),
      U_Depois: JSON.stringify({ linhas: linhas.map((l) => ({ LineId: l.LineId, U_Valor: l.U_Valor })), grupos: grupos.map((g) => ({ LineId: g.LineId, U_Valor: g.U_Valor })) }),
      U_Usuario: req.user.login, U_Modo: modo });
    audit.record(req, { action: 'reajuste', entity: 'contrato', id: c.DocEntry, after: { indice: c.U_Indice, pct: acum.pct, aniversario: aniv, modo } });
    return { contrato: c.DocNum, indice: c.U_Indice, pct: acum.pct, aniversario: aniv };
  }

  /** Reajuste automático (REAJ_AUTO = S): chamado antes de calcular/gerar a parcela. Silencioso se não houver o que aplicar. */
  async function automatico(req, ctrId, comp) {
    const c0 = await cfg();
    if (c0.REAJ_AUTO !== 'S') return null;
    const c = await repos.contracts.get(ctrId);
    if (!c?.U_Indice) return null;
    const aniv = proximoAniversario(c);
    if (compDe(aniv) > comp || aniv > hoje()) return null;
    try {
      return await aplicar(req, ctrId, { modo: 'AUT' });
    } catch {
      return null; // falta índice: o painel de reajustes mostra a pendência
    }
  }

  const historico = (ctr) => repos.readjusts.list(ctr);

  return { indices, gravarIndice, pendentes, aplicar, automatico, historico, acumulado, proximoAniversario };
}
