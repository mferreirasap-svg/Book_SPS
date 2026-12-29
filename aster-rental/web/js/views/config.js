// Configurações da empresa: segmento e módulos, parâmetros por módulo, listas de apoio e checklists.
// Tudo o que muda o comportamento do produto para um cliente fica aqui (o de-para técnico com o SAP fica em Integração SAP B1).
import { $, $$, esc, toast, acao, modal, closeModal, msg, confirmar } from '../util.js';
import { get, put, post } from '../api.js';
import { filtro } from '../state.js';

const ABAS = [['modulos', 'Segmento e módulos'], ['parametros', 'Parâmetros'], ['listas', 'Listas'], ['checklists', 'Checklists']];

export async function render(root, _p, c) {
  const f = filtro('config', { aba: 'modulos', mod: 'LOC' });
  const cat = await get('/config');
  cat.lojas = cat.modulos.includes('VAR') ? (await get('/var/cadastros').catch(() => ({ lojas: [] }))).lojas : [];
  root.innerHTML = `<div class="card"><div class="tabs-in">${ABAS.map(([k, t]) => `<button type="button" data-aba="${k}" class="${f.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div id="cfgBox"></div></div>`;
  root.onclick = (ev) => {
    const b = ev.target.closest('[data-aba]');
    if (b) {
      f.aba = b.dataset.aba;
      render(root, {}, c);
    }
  };
  const box = $('#cfgBox', root);
  const recarregar = async () => {
    await c.recarregarConfig?.();
    render(root, {}, c);
  };
  if (f.aba === 'modulos') return modulos(box, cat, recarregar);
  if (f.aba === 'parametros') return parametros(box, cat, f, recarregar);
  if (f.aba === 'listas') return listas(box, cat, recarregar);
  return checklists(box);
}

/* ---------------- segmento e módulos ---------------- */
function modulos(box, cat, recarregar) {
  let seg = cat.segmento;
  const sel = new Set(cat.modulos);
  const nomeMod = Object.fromEntries(cat.catalogoModulos.map((m) => [m.id, m.nome]));
  const desenhar = () => {
    box.innerHTML = `<p class="sub">O segmento define os módulos sugeridos para o cliente. Depois é possível ligar ou desligar cada módulo: o que está desligado some do menu e as rotas dele ficam bloqueadas.</p>
    <h3>Segmento do cliente</h3>
    <div class="seg-grid">${cat.segmentos.map((s) => `<label class="seg ${seg === s.id ? 'on' : ''} ${s.emBreve ? 'off' : ''}">
      <input type="radio" name="seg" value="${s.id}" ${seg === s.id ? 'checked' : ''} ${s.emBreve ? 'disabled' : ''}>
      <b>${esc(s.nome)}${s.emBreve ? ' <span class="chip">em breve</span>' : ''}</b><span class="sub">${esc(s.desc)}</span></label>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button type="button" data-a="sugeridos">Usar os módulos sugeridos para o segmento</button></div>
    <h3>Módulos</h3>
    <div class="mod-grid">${cat.catalogoModulos.map((m) => `<label class="mod ${sel.has(m.id) ? 'on' : ''}">
      <input type="checkbox" data-mod="${m.id}" ${sel.has(m.id) ? 'checked' : ''} ${m.nucleo ? 'disabled' : ''}>
      <span><b>${esc(m.nome)}</b>${m.nucleo ? ' <span class="chip">sempre ligado</span>' : ''}<span class="sub">${esc(m.desc)}${m.requer ? ` Precisa de: ${m.requer.map((r) => esc(nomeMod[r])).join(', ')}.` : ''}</span></span></label>`).join('')}</div>
    <div id="modMsg"></div>
    <div class="row" style="margin-top:12px"><span class="spacer"></span><button type="button" class="primary" data-a="salvar">Salvar segmento e módulos</button></div>`;
  };
  desenhar();
  box.onchange = (ev) => {
    if (ev.target.name === 'seg') {
      seg = ev.target.value;
      desenhar();
    }
    if (ev.target.dataset.mod) {
      ev.target.checked ? sel.add(ev.target.dataset.mod) : sel.delete(ev.target.dataset.mod);
      ev.target.closest('.mod').classList.toggle('on', ev.target.checked);
    }
  };
  box.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'sugeridos') {
      const s = cat.segmentos.find((x) => x.id === seg);
      sel.clear();
      s.modulos.forEach((m) => sel.add(m));
      return desenhar();
    }
    if (b.dataset.a === 'salvar') {
      const desligados = cat.modulos.filter((m) => !sel.has(m)).map((m) => nomeMod[m]);
      if (desligados.length && !(await confirmar({ titulo: 'Desligar módulos', texto: `Vão sair do menu e ficar bloqueados: ${desligados.join(', ')}. Os dados já gravados são mantidos.`, ok: 'Salvar' }))) return;
      try {
        await put('/config/modules', { segmento: seg, modulos: [...sel] });
        toast('Segmento e módulos salvos.');
        recarregar();
      } catch (e) {
        msg('#modMsg', 'err', e.message);
      }
    }
  };
}

/* ---------------- parâmetros por módulo ---------------- */
const campo = (p) => {
  const v = p.valor === '' || p.valor == null ? p.padrao : p.valor;
  const id = `p_${p.k}`;
  switch (p.tipo) {
    case 'opcoes':
      return `<select id="${id}" data-p="${p.k}">${Object.entries(p.opcoes).map(([k, t]) => `<option value="${esc(k)}" ${String(v) === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    case 'numero':
      return `<input id="${id}" data-p="${p.k}" type="number" ${p.min != null ? `min="${p.min}"` : ''} ${p.max != null ? `max="${p.max}"` : ''} value="${esc(v)}" class="w110">`;
    case 'moeda':
      return `<span class="moeda">R$ <input id="${id}" data-p="${p.k}" type="number" step="0.01" min="0" value="${esc(v)}" class="w110"></span>`;
    case 'sla': {
      const [r, s] = String(v || '').split('/');
      return `<span class="sla"><input type="number" min="0.5" step="0.5" data-sla="${p.k}" data-i="0" value="${esc(r || '')}" class="w80"> h para responder
        <input type="number" min="0.5" step="0.5" data-sla="${p.k}" data-i="1" value="${esc(s || '')}" class="w80"> h para resolver</span>`;
    }
    default:
      if (p.tipo === 'texto' && (p.max || 0) > 254) return `<textarea id="${id}" data-p="${p.k}" rows="3" maxlength="${p.max}">${esc(v)}</textarea>`;
      return `<input id="${id}" data-p="${p.k}" value="${esc(v)}" ${p.tipo === 'coord' ? 'placeholder="-19.9165,-44.0806"' : ''}>`;
  }
};
const mostra = (p) => {
  const v = p.valor === '' || p.valor == null ? p.padrao : p.valor;
  if (p.tipo === 'opcoes') return p.opcoes[v] || v;
  if (p.tipo === 'sla') return String(v).replace('/', ' h / ') + ' h';
  return v;
};

function parametros(box, cat, f, recarregar) {
  const params = cat.parametros.filter((p) => p.tela === 'param' && cat.modulos.includes(p.mod));
  const mods = cat.catalogoModulos.filter((m) => params.some((p) => p.mod === m.id));
  if (!mods.some((m) => m.id === f.mod)) f.mod = mods[0]?.id;
  // Parâmetros com valor por filial (NOME@F<BPLId>) ou por loja do varejo (NOME@LOJA): escolhe "geral" ou o escopo; no escopo, vazio = usa o geral.
  const temFilial = params.some((p) => p.mod === f.mod && p.porFilial) && (cat.filiais?.length || 0) > 1;
  const temLojaMod = params.some((p) => p.mod === f.mod && p.porLoja) && cat.lojas?.length;
  const temLoja = temFilial || temLojaMod;
  const ehFilial = /^F\d+$/.test(f.lojaParam || '');
  const loja = (ehFilial && temFilial && cat.filiais.some((x) => `F${x.id}` === f.lojaParam)) || (!ehFilial && temLojaMod && cat.lojas.some((l) => l.Code === f.lojaParam)) ? f.lojaParam : '';
  const qual = ehFilial ? 'filial' : 'loja';
  const doMod = params.filter((p) => p.mod === f.mod && (!loja || (ehFilial ? p.porFilial : p.porLoja)))
    .map((p) => (loja ? { ...p, k: `${p.k}@${loja}`, base: p, valor: cat.porLoja?.[`${p.k}@${loja}`] ?? '', padrao: p.valor === '' || p.valor == null ? p.padrao : p.valor } : p));
  const grupos = [...new Set(doMod.map((p) => p.grupo))];
  const campoLoja = (p) => {
    const geral = mostra({ ...p.base, valor: p.padrao });
    if (p.tipo === 'opcoes') {
      return `<select data-p="${p.k}"><option value="">Usar o geral (${esc(geral)})</option>${Object.entries(p.opcoes).map(([k, t]) => `<option value="${esc(k)}" ${String(p.valor) === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    }
    if (p.tipo === 'numero' || p.tipo === 'moeda') return `<input data-p="${p.k}" type="number" step="0.01" value="${esc(p.valor)}" placeholder="geral: ${esc(geral)}" class="w110">`;
    return `<input data-p="${p.k}" value="${esc(p.valor)}" placeholder="geral: ${esc(geral)}"${p.tipo === 'sla' ? ' style="width:150px" title="resposta/solução em horas, ex.: 4/48"' : ''}>`;
  };
  box.innerHTML = `<div class="cfg-split">
    <nav class="cfg-nav">${mods.map((m) => `<button type="button" data-m="${m.id}" class="${f.mod === m.id ? 'on' : ''}">${esc(m.nome)}<span>${params.filter((p) => p.mod === m.id).length}</span></button>`).join('')}
      <p class="sub">Só aparecem os módulos ligados. O de-para com o SAP B1 fica em Integração SAP B1.</p></nav>
    <div>${temLoja ? `<div class="param-loja"><label for="pLoja">Valores para</label><select id="pLoja"><option value="">Geral (todas)</option>
      ${temFilial ? `<optgroup label="Filiais (SAP B1)">${cat.filiais.map((x) => `<option value="F${x.id}" ${loja === `F${x.id}` ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</optgroup>` : ''}
      ${temLojaMod ? `<optgroup label="Lojas do varejo">${cat.lojas.map((l) => `<option value="${esc(l.Code)}" ${loja === l.Code ? 'selected' : ''}>${esc(l.Name)}</option>`).join('')}</optgroup>` : ''}</select>
      <span class="sub">${loja ? `Só os parâmetros que a ${qual} pode ter diferentes. Em branco, vale o geral.` : `Escolha ${[temFilial && 'uma filial', temLojaMod && 'uma loja'].filter(Boolean).join(' ou ')} para dar valores próprios.`}</span></div>` : ''}
    ${grupos.map((g) => `<h3>${esc(g)}</h3><div class="params">${doMod.filter((p) => p.grupo === g).map((p) => {
      if (loja) {
        return `<div class="param"><div><label>${esc(p.rotulo)}</label><div class="sub">Geral: ${esc(mostra({ ...p.base, valor: p.padrao }))}${p.valor !== '' ? ` · <b class="alt">próprio da ${qual}</b>` : ''}</div></div>
          <div class="ctl">${campoLoja(p)}</div></div>`;
      }
      const alterado = p.valor !== '' && p.valor != null && String(p.valor) !== String(p.padrao);
      return `<div class="param"><div><label for="p_${p.k}">${esc(p.rotulo)}</label>${p.ajuda ? `<div class="sub">${esc(p.ajuda)}</div>` : ''}
        <div class="sub">Padrão do produto: ${esc(mostra({ ...p, valor: '' }))}${alterado ? ' · <b class="alt">alterado</b>' : ''}</div></div>
        <div class="ctl">${campo(p)}${alterado ? `<button type="button" class="mini" data-padrao="${p.k}">Voltar ao padrão</button>` : ''}</div></div>`;
    }).join('')}</div>`).join('')}
    <div id="parMsg"></div>
    <div class="row" style="margin-top:12px"><span class="spacer"></span><button type="button" class="primary" data-a="salvar">Salvar parâmetros</button></div></div></div>`;
  const ler = () => {
    const out = {};
    $$('[data-p]', box).forEach((e) => (out[e.dataset.p] = e.value));
    const sla = {};
    $$('[data-sla]', box).forEach((e) => ((sla[e.dataset.sla] ||= [])[Number(e.dataset.i)] = e.value));
    for (const [k, [r, s]] of Object.entries(sla)) out[k] = `${r}/${s}`;
    return out;
  };
  box.onchange = (ev) => {
    if (ev.target.id === 'pLoja') {
      f.lojaParam = ev.target.value;
      parametros(box, cat, f, recarregar);
    }
  };
  box.onclick = async (ev) => {
    const m = ev.target.closest('[data-m]');
    if (m) {
      f.mod = m.dataset.m;
      return parametros(box, cat, f, recarregar);
    }
    const pd = ev.target.closest('[data-padrao]');
    if (pd) {
      const p = doMod.find((x) => x.k === pd.dataset.padrao);
      return acao(async () => {
        await put('/config/parameters', { [p.k]: p.padrao });
        toast('Parâmetro voltou ao padrão.');
        recarregar();
      });
    }
    if (ev.target.closest('[data-a=salvar]')) {
      try {
        const r = await put('/config/parameters', ler());
        toast(r.alterados.length ? `${r.alterados.length} parâmetro(s) alterado(s).` : 'Nada mudou.');
        recarregar();
      } catch (e) {
        msg('#parMsg', 'err', e.message);
      }
    }
  };
}

/* ---------------- listas ---------------- */
function listas(box, cat, recarregar) {
  const ls = cat.parametros.filter((p) => p.tipo === 'lista' && cat.modulos.includes(p.mod));
  const vals = Object.fromEntries(ls.map((p) => [p.k, String(p.valor || p.padrao || '').split(';').filter(Boolean)]));
  const desenhar = () => {
    box.innerHTML = `<p class="sub">Valores que aparecem para escolha nas telas. Remover um valor não altera os registros que já o usam.</p>
    <div class="listas">${ls.map((p) => `<div class="lista"><h3>${esc(p.rotulo)}</h3><p class="sub">${esc(p.ajuda || '')}</p>
      <ul>${vals[p.k].map((v, i) => `<li><span>${esc(v)}</span><button type="button" class="mini" data-up="${p.k}" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Subir">↑</button>
        <button type="button" class="mini danger" data-rm="${p.k}" data-i="${i}" aria-label="Remover">×</button></li>`).join('') || '<li class="sub">Nenhum valor.</li>'}</ul>
      <div class="inline-form"><input data-novo="${p.k}" maxlength="30" placeholder="Novo valor"><button type="button" class="mini" data-add="${p.k}">Incluir</button></div></div>`).join('')}</div>
    <div id="lsMsg"></div><div class="row" style="margin-top:12px"><span class="spacer"></span><button type="button" class="primary" data-a="salvar">Salvar listas</button></div>`;
  };
  desenhar();
  box.onkeydown = (ev) => {
    if (ev.key === 'Enter' && ev.target.dataset.novo) box.querySelector(`[data-add="${ev.target.dataset.novo}"]`).click();
  };
  box.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.add) {
      const inp = box.querySelector(`[data-novo="${b.dataset.add}"]`);
      const v = inp.value.trim();
      if (v && !vals[b.dataset.add].includes(v)) vals[b.dataset.add].push(v);
      return desenhar();
    }
    if (b.dataset.rm) {
      vals[b.dataset.rm].splice(Number(b.dataset.i), 1);
      return desenhar();
    }
    if (b.dataset.up) {
      const a = vals[b.dataset.up];
      const i = Number(b.dataset.i);
      [a[i - 1], a[i]] = [a[i], a[i - 1]];
      return desenhar();
    }
    if (b.dataset.a === 'salvar') {
      try {
        await put('/config/parameters', Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, v.join(';')])));
        toast('Listas salvas.');
        recarregar();
      } catch (e) {
        msg('#lsMsg', 'err', e.message);
      }
    }
  };
}

/* ---------------- checklists ---------------- */
async function checklists(box) {
  const [{ lista, usos, tiposOS }, fams] = await Promise.all([get('/checklists'), get('/families')]);
  const famNome = Object.fromEntries(fams.map((x) => [x.Code, x.Name]));
  box.innerHTML = `<div class="toolbar"><div class="sub" style="flex:1">Cada entrega, devolução ou OS usa o checklist mais específico: o da família do equipamento, senão o do tipo de ativo, senão o geral.
    Itens marcados com "pede foto" lembram o vistoriador de fotografar.</div><button type="button" class="primary" data-ck="novo">+ Novo checklist</button></div>
  <div class="tbl"><table><thead><tr><th>Checklist</th><th>Onde</th><th>Tipo de ativo</th><th>Família</th><th>Tipo de OS</th><th class="num">Itens</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.map((k) => `<tr><td><b>${esc(k.Name)}</b></td><td>${esc(usos[k.U_Uso] || k.U_Uso)}</td><td>${esc({ EQP: 'Máquinas', VEI: 'Veículos' }[k.U_TipoAtivo] || 'Todos')}</td>
    <td>${esc(famNome[k.U_Familia] || k.U_Familia || 'Todas')}</td><td>${k.U_Uso === 'OS' ? esc(tiposOS[k.U_TipoOS] || 'Todos') : '—'}</td><td class="num">${k.itens.length}</td>
    <td>${k.U_Ativo === 'N' ? '<span class="badge b-BAI">Inativo</span>' : '<span class="badge b-ATV">Ativo</span>'}</td>
    <td class="right"><button type="button" class="mini" data-ck="${esc(k.Code)}">Editar</button></td></tr>`).join('') || '<tr><td colspan="8" class="empty">Nenhum checklist cadastrado: valem os itens padrão do produto.</td></tr>'}</tbody></table></div>`;
  box.onclick = (ev) => {
    const b = ev.target.closest('[data-ck]');
    if (!b) return;
    editar(b.dataset.ck === 'novo' ? null : lista.find((x) => x.Code === b.dataset.ck), { usos, tiposOS, fams }, () => checklists(box));
  };
}

function editar(k, { usos, tiposOS, fams }, reload) {
  const E = k ? { ...k, itens: k.itens.map((i) => ({ ...i })) } : { Name: '', U_Uso: 'MOV', U_TipoAtivo: '', U_Familia: '', U_TipoOS: '', U_Ativo: 'S', itens: [{ t: '', foto: 'N' }] };
  const m = modal('', { largo: true });
  const ler = () => {
    E.Name = $('#ckNome', m).value;
    E.U_Uso = $('#ckUso', m).value;
    E.U_TipoAtivo = $('#ckTipo', m).value;
    E.U_Familia = $('#ckFam', m).value;
    E.U_TipoOS = $('#ckOS', m)?.value || '';
    E.U_Ativo = $('#ckAtivo', m).value;
    $$('[data-it]', m).forEach((e) => (E.itens[Number(e.dataset.it)].t = e.value));
    $$('[data-foto]', m).forEach((e) => (E.itens[Number(e.dataset.foto)].foto = e.checked ? 'S' : 'N'));
  };
  const desenhar = () => {
    m.innerHTML = `<h2>${k ? 'Editar checklist' : 'Novo checklist'}</h2><div class="grid">
      <div class="span2"><label>Nome</label><input id="ckNome" value="${esc(E.Name)}" maxlength="100" placeholder="Ex.: Retroescavadeira — entrega e devolução"></div>
      <div><label>Onde é usado</label><select id="ckUso">${Object.entries(usos).map(([v, t]) => `<option value="${v}" ${E.U_Uso === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      ${E.U_Uso === 'OS' ? `<div><label>Tipo de OS</label><select id="ckOS"><option value="">Todos</option>${Object.entries(tiposOS).map(([v, t]) => `<option value="${v}" ${E.U_TipoOS === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>` : '<div></div>'}
      <div><label>Tipo de ativo</label><select id="ckTipo"><option value="">Todos</option><option value="EQP" ${E.U_TipoAtivo === 'EQP' ? 'selected' : ''}>Máquinas</option><option value="VEI" ${E.U_TipoAtivo === 'VEI' ? 'selected' : ''}>Veículos</option></select></div>
      <div><label>Família</label><select id="ckFam"><option value="">Todas</option>${fams.filter((x) => !E.U_TipoAtivo || x.U_Tipo === E.U_TipoAtivo).map((x) => `<option value="${esc(x.Code)}" ${E.U_Familia === x.Code ? 'selected' : ''}>${esc(x.Name)}</option>`).join('')}</select></div>
      <div><label>Situação</label><select id="ckAtivo"><option value="S">Ativo</option><option value="N" ${E.U_Ativo === 'N' ? 'selected' : ''}>Inativo</option></select></div></div>
      <h3>Itens</h3><div class="ck-itens">${E.itens.map((i, n) => `<div class="ck-item"><span class="sub">${n + 1}</span><input data-it="${n}" value="${esc(i.t)}" maxlength="120" placeholder="Item a verificar">
        <label class="chk-inline"><input type="checkbox" data-foto="${n}" ${i.foto === 'S' ? 'checked' : ''} style="width:auto"> pede foto</label>
        <button type="button" class="mini" data-sobe="${n}" ${n ? '' : 'disabled'} aria-label="Subir">↑</button><button type="button" class="mini danger" data-tira="${n}" aria-label="Remover">×</button></div>`).join('')}</div>
      <button type="button" class="mini" data-x="add" style="margin-top:6px">+ Item</button><div id="ckMsg"></div>
      <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Salvar</button></div>`;
  };
  desenhar();
  m.onchange = (ev) => {
    if (['ckUso', 'ckTipo'].includes(ev.target.id)) {
      ler();
      desenhar();
    }
  };
  m.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    ler();
    if (b.dataset.sobe) {
      const i = Number(b.dataset.sobe);
      [E.itens[i - 1], E.itens[i]] = [E.itens[i], E.itens[i - 1]];
      return desenhar();
    }
    if (b.dataset.tira) {
      E.itens.splice(Number(b.dataset.tira), 1);
      return desenhar();
    }
    if (b.dataset.x === 'add') {
      E.itens.push({ t: '', foto: 'N' });
      desenhar();
      return $$('[data-it]', m).at(-1)?.focus();
    }
    if (b.dataset.x === '0') return closeModal();
    if (b.dataset.x === '1') {
      try {
        const body = { Name: E.Name, U_Uso: E.U_Uso, U_TipoAtivo: E.U_TipoAtivo, U_Familia: E.U_Familia, U_TipoOS: E.U_TipoOS, U_Ativo: E.U_Ativo, itens: E.itens };
        if (k) await put(`/checklists/${encodeURIComponent(k.Code)}`, body);
        else await post('/checklists', body);
        closeModal();
        toast('Checklist salvo.');
        reload();
      } catch (e) {
        msg('#ckMsg', 'err', e.message);
      }
    }
  };
}
