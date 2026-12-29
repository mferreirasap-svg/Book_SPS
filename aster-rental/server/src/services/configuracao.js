// Configuração do produto por cliente: segmento, módulos ligados, parâmetros (validados pelo catálogo) e checklists.
import { CFG_DEFAULTS } from '../b1/schema.js';
import { MODULOS, SEGMENTOS, PARAMETROS, PARAM_LEGADOS, modulosAtivos, validarModulos, modulosDaRota, normalizarParametro, daFilial } from '../config/catalogo.js';
import { badRequest, forbidden, notFound, uid } from '../lib/util.js';

const USOS = { MOV: 'Entrega, devolução e substituição', OS: 'Ordem de serviço' };
const TIPOS_OS = { COR: 'Corretiva', INS: 'Entrega técnica', VIS: 'Vistoria', REP: 'Reparo de avaria', INT: 'Manutenção interna (oficina)' };

export function createConfigService({ repos, audit }) {
  const cfg = async () => ({ ...CFG_DEFAULTS, ...(await repos.settings.all()) });

  /* ---- módulos: cache curto para o bloqueio de rotas (lido a cada requisição de módulo) ---- */
  let cache = { at: 0, set: null };
  async function ativos() {
    if (!cache.set || Date.now() - cache.at > 20000) {
      let c;
      try {
        c = await cfg();
      } catch (e) {
        if (!e.b1NaoConfigurado) throw e;
        return new Set(MODULOS.map((m) => m.id)); // B1 ainda não configurado: não bloqueia; cada tela mostra o aviso
      }
      cache = { at: Date.now(), set: modulosAtivos(c) };
    }
    return cache.set;
  }
  const invalidar = () => {
    cache = { at: 0, set: null };
  };

  /** Lança 403 se a rota é de um módulo desligado para este cliente. */
  async function exigirModulo(path) {
    const mods = modulosDaRota(path);
    if (!mods) return;
    const set = await ativos();
    if (!mods.some((m) => set.has(m))) {
      const nomes = mods.map((m) => MODULOS.find((x) => x.id === m)?.nome).join(' / ');
      throw forbidden(`O módulo "${nomes}" não está ativo para esta empresa (Configurações › Módulos).`);
    }
  }

  /** Filiais do SAP B1 (BusinessPlaces); base sem filiais devolve lista vazia. */
  async function filiais() {
    try {
      return (await repos.sl.getAll('BusinessPlaces?$select=BPLID,BPLName')).map((b) => ({ id: Number(b.BPLID), nome: b.BPLName }));
    } catch {
      return [];
    }
  }

  async function catalogo() {
    const c0 = await cfg();
    const set = modulosAtivos(c0);
    return {
      segmento: c0.SEGMENTO || 'MISTA', modulos: [...set], catalogoModulos: MODULOS, segmentos: SEGMENTOS,
      parametros: PARAMETROS.filter((p) => p.tela !== 'b1').map((p) => ({ ...p, valor: c0[p.k] ?? '', padrao: CFG_DEFAULTS[p.k] ?? '' })),
      filiais: await filiais(),
      // valores por loja (NOME@LOJA) e por filial (NOME@F<BPLId>) dos parâmetros que aceitam
      porLoja: Object.fromEntries(Object.entries(c0).filter(([k, v]) => k.includes('@') && v !== '')),
      // módulo de cada campo do de-para com o SAP (a tela de integração esconde os de módulos desligados)
      moduloB1: Object.fromEntries(PARAMETROS.filter((p) => p.tela === 'b1').map((p) => [p.k, p.mod])),
    };
  }

  async function salvarModulos(req, { segmento, modulos, aplicarPadroes }) {
    const seg = SEGMENTOS.find((s) => s.id === segmento);
    if (!seg || seg.emBreve) throw badRequest('Segmento inválido ou ainda não disponível.');
    const { modulos: lista, avisos } = validarModulos(Array.isArray(modulos) ? modulos : seg.modulos);
    if (avisos.length) throw badRequest(avisos.join(' '));
    const antes = await repos.settings.all();
    await repos.settings.set('SEGMENTO', seg.id);
    await repos.settings.set('MODULOS', lista.join(';'));
    if (aplicarPadroes) for (const [k, v] of Object.entries(seg.padroes || {})) await repos.settings.set(k, v);
    invalidar();
    audit.record(req, { action: 'modulos', entity: 'configuracao', before: { SEGMENTO: antes.SEGMENTO, MODULOS: antes.MODULOS },
      after: { SEGMENTO: seg.id, MODULOS: lista.join(';') } });
    return catalogo();
  }

  /** Grava parâmetros validados pelo tipo. Qualquer erro recusa tudo (nada gravado pela metade). */
  async function salvarParametros(req, valores) {
    const defs = Object.fromEntries(PARAMETROS.map((p) => [p.k, p]));
    const erros = [];
    const novos = {};
    for (const [k, v] of Object.entries(valores || {})) {
      if (PARAM_LEGADOS.includes(k)) {
        novos[k] = String(v ?? '').slice(0, 4000);
        continue;
      }
      const [base, loja] = k.split('@');
      const d = defs[base];
      const filial = /^F\d{1,4}$/.test(loja || '');
      if (!d || (loja && (filial ? !d.porFilial : !d.porLoja || !/^[A-Z0-9-]{1,20}$/.test(loja)))) continue;
      if (loja && (v === '' || v == null)) {
        novos[k] = ''; // vazio = volta a usar o valor geral
        continue;
      }
      try {
        novos[k] = normalizarParametro(d, v);
      } catch (e) {
        erros.push(e.message);
      }
    }
    if (erros.length) throw badRequest(erros.join(' '));
    const antes = await repos.settings.all();
    const mudou = {};
    for (const [k, v] of Object.entries(novos)) {
      if ((antes[k] ?? CFG_DEFAULTS[k]) !== v) {
        await repos.settings.set(k, v);
        mudou[k] = { de: antes[k] ?? CFG_DEFAULTS[k] ?? '', para: v };
      }
    }
    if (Object.keys(mudou).length) audit.record(req, { action: 'alterar', entity: 'parametros', after: mudou });
    return { ok: true, alterados: Object.keys(mudou) };
  }

  /* ---- checklists (cadastro): mais específico vence — família > tipo de ativo > geral ---- */
  const itensDe = (c) => {
    try {
      const l = JSON.parse(c.U_Itens || '[]');
      return Array.isArray(l) ? l.filter((i) => i && String(i.t || '').trim()) : [];
    } catch {
      return [];
    }
  };
  async function checklistPara({ uso, tipoAtivo = '', familia = '', tipoOS = '' }) {
    const todos = (await repos.checklists.all()).filter((c) => c.U_Ativo !== 'N' && c.U_Uso === uso && (uso !== 'OS' || !c.U_TipoOS || c.U_TipoOS === tipoOS));
    const nota = (c) => (c.U_Familia ? (c.U_Familia === familia ? 3 : -1) : 0) + (c.U_TipoAtivo ? (c.U_TipoAtivo === tipoAtivo ? 2 : -1) : 0) + (c.U_TipoOS === tipoOS && tipoOS ? 1 : 0);
    const melhor = todos.map((c) => ({ c, n: nota(c) })).filter((x) => x.n >= 0).sort((a, b) => b.n - a.n)[0]?.c;
    if (melhor) return { code: melhor.Code, nome: melhor.Name, itens: itensDe(melhor) };
    // Reserva: base sem checklists cadastrados usa os parâmetros antigos (texto, um item por linha).
    const c0 = await cfg();
    const chave = uso === 'MOV' ? (tipoAtivo === 'VEI' ? 'CHK_VEI' : 'CHK_EQP') : `CHK_OS_${tipoOS === 'PRE' ? 'COR' : tipoOS}`;
    return { code: '', nome: 'Padrão', itens: String(c0[chave] || '').split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ t })) };
  }

  const normalizarChecklist = (b) => {
    const Name = String(b.Name || '').trim().slice(0, 100);
    if (!Name) throw badRequest('Dê um nome ao checklist.');
    const uso = USOS[b.U_Uso] ? b.U_Uso : '';
    if (!uso) throw badRequest('Escolha onde o checklist é usado.');
    const itens = (Array.isArray(b.itens) ? b.itens : []).map((i) => ({ t: String(i.t || '').trim().slice(0, 120), foto: i.foto === 'S' ? 'S' : 'N' })).filter((i) => i.t);
    if (!itens.length) throw badRequest('Inclua ao menos um item.');
    if (new Set(itens.map((i) => i.t.toLowerCase())).size !== itens.length) throw badRequest('Há itens repetidos.');
    return { Name, U_Uso: uso, U_TipoAtivo: ['EQP', 'VEI'].includes(b.U_TipoAtivo) ? b.U_TipoAtivo : '', U_Familia: String(b.U_Familia || '').slice(0, 50),
      U_TipoOS: uso === 'OS' && TIPOS_OS[b.U_TipoOS] ? b.U_TipoOS : '', U_Itens: JSON.stringify(itens), U_Ativo: b.U_Ativo === 'N' ? 'N' : 'S' };
  };
  async function listarChecklists() {
    return (await repos.checklists.all()).map((c) => ({ ...c, itens: itensDe(c) }));
  }
  async function salvarChecklist(req, code, body) {
    const rec = normalizarChecklist(body || {});
    if (rec.U_Familia && !(await repos.families.get(rec.U_Familia))) throw badRequest('Família não encontrada.');
    if (code) {
      if (!(await repos.checklists.get(code))) throw notFound('Checklist');
      await repos.checklists.patch(code, rec);
    } else {
      code = `CHK-${uid()}`.slice(0, 30);
      await repos.checklists.create({ Code: code, ...rec });
    }
    audit.record(req, { action: 'salvar', entity: 'checklist', id: code, after: { ...rec, U_Itens: undefined, itens: JSON.parse(rec.U_Itens).length } });
    return { ...(await repos.checklists.get(code)), itens: JSON.parse(rec.U_Itens) };
  }

  /** Com VIST_FOTO_OBRIG = S, cada item "pede foto" precisa de uma foto cuja legenda seja o nome do item. */
  async function exigirFotosChecklist(itens, fotos, filial) {
    const c0 = daFilial(await cfg(), filial);
    if (c0.VIST_FOTO_OBRIG !== 'S') return;
    const norm = (s) => String(s || '').trim().toLowerCase();
    const legendas = new Set((Array.isArray(fotos) ? fotos : []).map((f) => norm(f?.legenda)));
    const falta = itens.filter((i) => i.foto === 'S' && !legendas.has(norm(i.t))).map((i) => i.t);
    if (falta.length) throw badRequest(`Fotografe: ${falta.join(', ')}.`);
  }

  return { exigirFotosChecklist, ativos, invalidar, exigirModulo, catalogo, salvarModulos, salvarParametros, checklistPara, listarChecklists, salvarChecklist, USOS, TIPOS_OS };
}
