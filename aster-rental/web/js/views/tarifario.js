// Varejo — lojas e tarifas: lojas, categorias, tabelas de preço (categoria × plano de km), adicionais e proteções, taxas entre lojas.
import { $, $$, esc, brl, fmtD, toast, modal, closeModal, msg } from '../util.js';
import { get, post } from '../api.js';
import { filtro } from '../state.js';
import { PLANOS } from '../varejo-comum.js';

const ABAS = [['tarifas', 'Tabelas de preço'], ['categorias', 'Categorias'], ['adicionais', 'Proteções e adicionais'], ['lojas', 'Lojas'], ['taxas', 'Devolução entre lojas'], ['acordos', 'Acordos corporativos']];
const TIPO_AD = { PROT: 'Proteção do carro', ACES: 'Acessório / serviço', COND: 'Condutor adicional', TAXA: 'Taxa' };
const COB = { DIA: 'Por diária', LOC: 'Por locação' };

export async function render(root, _p, c) {
  const f = filtro('tarifario', { aba: 'tarifas' });
  const cad = await get('/var/cadastros');
  const ed = c.can('var.tarifario');
  const nomeCat = Object.fromEntries(cad.categorias.map((x) => [x.Code, x.Name]));
  const nomeLoja = Object.fromEntries(cad.lojas.map((x) => [x.Code, x.Name]));
  let corpo = '';
  if (f.aba === 'tarifas') {
    corpo = cad.tarifas.map((t) => `<div class="card" style="box-shadow:none;border:1px solid var(--line)"><div class="row"><h3 style="margin:0">${esc(t.Name)}</h3>
      <span class="chip">${t.U_Canal ? esc(cad.canais[t.U_Canal]) : 'Todos os canais'}</span><span class="chip">${t.U_Loja ? esc(nomeLoja[t.U_Loja]) : 'Todas as lojas'}</span>
      ${t.U_CardCode ? `<span class="chip">Acordo ${esc(t.U_CardCode)}</span>` : ''}<span class="sub">vigência ${fmtD(t.U_VigIni)} a ${fmtD(t.U_VigFim)} · prioridade ${t.U_Prioridade}</span>
      <span class="spacer"></span>${ed ? `<button type="button" class="mini" data-tar="${esc(t.Code)}">Editar</button>` : ''}</div>
      <div class="tbl"><table><thead><tr><th>Categoria</th><th>Plano</th><th class="num">Diária</th><th class="num">7+ dias</th><th class="num">30+ dias</th><th class="num">Km/diária</th><th class="num">Km extra</th></tr></thead><tbody>
      ${t.linhas.sort((a, b) => (a.U_Categoria + a.U_Plano < b.U_Categoria + b.U_Plano ? -1 : 1)).map((l) => `<tr><td>${esc(nomeCat[l.U_Categoria] || l.U_Categoria)}</td><td>${PLANOS[l.U_Plano]}</td>
        <td class="num">${brl(l.U_Diaria)}</td><td class="num">${Number(l.U_Semanal) ? brl(l.U_Semanal) : '—'}</td><td class="num">${Number(l.U_Mensal) ? brl(l.U_Mensal) : '—'}</td>
        <td class="num">${l.U_Plano === 'KMC' ? l.U_KmDia : '—'}</td><td class="num">${l.U_Plano === 'KMC' ? brl(l.U_VlrKm) : '—'}</td></tr>`).join('')}</tbody></table></div></div>`).join('')
      + (ed ? '<button type="button" class="primary" data-tar="novo">+ Nova tabela</button>' : '')
      + '<p class="sub">Vale a tabela mais específica: acordo corporativo, depois loja, depois canal, depois a maior prioridade, dentro da vigência.</p>';
  } else {
    const colunas = {
      categorias: [['Code', 'Código'], ['Name', 'Nome'], ['U_Acriss', 'ACRISS'], ['U_Exemplo', 'Exemplos'], ['U_Passag', 'Lugares', 'n'], ['U_Malas', 'Malas', 'n'],
        ['U_Cambio', 'Câmbio', { M: 'Manual', A: 'Automático' }], ['U_IdadeMin', 'Idade mín.', 'n'], ['U_HabMin', 'Anos de CNH', 'n'], ['U_Ordem', 'Ordem (upgrade)', 'n'],
        ['U_Garantia', 'Garantia (R$)', 'n'], ['U_ItemDiaria', 'Item SAP da diária'], ['U_Ativa', 'Ativa', { S: 'Sim', N: 'Não' }]],
      adicionais: [['Code', 'Código'], ['Name', 'Nome'], ['U_Tipo', 'Tipo', TIPO_AD], ['U_Cobranca', 'Cobrança', COB], ['U_Valor', 'Valor (R$)', 'n'], ['U_Teto', 'Teto (R$)', 'n'],
        ['U_Franquia', 'Franquia (R$)', 'n'], ['U_Obrig', 'Padrão', { N: 'Não', S: 'Sim' }], ['U_ItemCode', 'Item SAP'], ['U_Ativo', 'Ativo', { S: 'Sim', N: 'Não' }]],
      lojas: [['Code', 'Código'], ['Name', 'Nome'], ['U_Cidade', 'Cidade'], ['U_Endereco', 'Endereço'], ['U_Fone', 'Telefone'], ['U_Horario', 'Horário'], ['U_Filial', 'Filial (B1)', 'n'],
        ['U_Deposito', 'Depósito (B1)'], ['U_Aeroporto', 'Aeroporto', { N: 'Não', S: 'Sim' }], ['U_AceitaDev', 'Recebe de outras lojas', { S: 'Sim', N: 'Não' }], ['U_Ativa', 'Ativa', { S: 'Sim', N: 'Não' }]],
      acordos: [['Code', 'Código'], ['Name', 'Nome'], ['U_CardCode', 'Empresa (código do cliente no SAP)'], ['U_Faturamento', 'Faturamento', { MEN: 'Fatura mensal', BAL: 'Paga no balcão' }],
        ['U_Garantia', 'Exige garantia', { N: 'Não', S: 'Sim' }], ['U_Prazo', 'Vencimento (dias)', 'n'], ['U_Ativo', 'Ativo', { S: 'Sim', N: 'Não' }]],
      taxas: [['U_LojaOrig', 'Retira em', Object.fromEntries(cad.lojas.map((l) => [l.Code, l.Name]))], ['U_LojaDest', 'Devolve em', Object.fromEntries(cad.lojas.map((l) => [l.Code, l.Name]))],
        ['U_Valor', 'Taxa (R$)', 'n'], ['U_Permitido', 'Permitido', { S: 'Sim', N: 'Não' }]],
    }[f.aba];
    const rows = cad[f.aba];
    const mostra = (r, [k, , t]) => (t && typeof t === 'object' ? t[r[k]] || r[k] : t === 'n' && /Valor|Teto|Franquia|Garantia/.test(k) ? brl(r[k]) : r[k] ?? '');
    corpo = `<div class="tbl"><table><thead><tr>${colunas.slice(0, 8).map(([, l]) => `<th>${esc(l)}</th>`).join('')}<th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr>${colunas.slice(0, 8).map((col) => `<td>${esc(mostra(r, col))}</td>`).join('')}<td class="right">${ed ? `<button type="button" class="mini" data-ed="${esc(r.Code)}">Editar</button>` : ''}</td></tr>`).join('')
        || `<tr><td colspan="9" class="empty">Nada cadastrado.</td></tr>`}</tbody></table></div>${ed ? '<button type="button" class="primary" data-ed="novo">+ Incluir</button>' : ''}`;
    root._colunas = colunas;
    if (f.aba === 'acordos') corpo += '<p class="sub">A tabela de preço do acordo é uma tabela em "Tabelas de preço" com o código do cliente em Acordo corporativo. Com fatura mensal, o balcão não cobra: a nota sai em Contratos de varejo › Fatura mensal dos acordos.</p>';
  }
  root.innerHTML = `<div class="card"><div class="tabs-in">${ABAS.map(([k, t]) => `<button type="button" data-aba="${k}" class="${f.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div>${corpo}</div>`;
  const reload = () => render(root, {}, c);
  root.onclick = (e) => {
    const a = e.target.closest('[data-aba]');
    if (a) {
      f.aba = a.dataset.aba;
      return reload();
    }
    const t = e.target.closest('[data-tar]');
    if (t) return editarTarifa(cad, t.dataset.tar === 'novo' ? null : cad.tarifas.find((x) => x.Code === t.dataset.tar), reload);
    const b = e.target.closest('[data-ed]');
    if (b) editarCadastro(f.aba, root._colunas, b.dataset.ed === 'novo' ? null : cad[f.aba].find((x) => x.Code === b.dataset.ed), reload);
  };
}

function editarCadastro(tipo, colunas, r, reload) {
  const campo = ([k, l, t]) => {
    const v = r?.[k] ?? '';
    if (k === 'Code' && r) return `<div><label>${esc(l)}</label><input value="${esc(v)}" disabled></div>`;
    if (t && typeof t === 'object') return `<div><label>${esc(l)}</label><select data-k="${k}">${Object.entries(t).map(([o, n]) => `<option value="${esc(o)}" ${String(v) === o ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
    return `<div><label>${esc(l)}</label><input data-k="${k}" ${t === 'n' ? 'type="number" step="0.01" min="0"' : ''} value="${esc(v)}"></div>`;
  };
  const m = modal(`<h2>${r ? esc(r.Name || r.Code) : 'Incluir'}</h2><div class="grid">${colunas.map(campo).join('')}</div><div id="eMsg"></div>
    <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Salvar</button></div>`, { largo: true });
  m.onclick = async (e) => {
    const x = e.target.closest('[data-x]');
    if (!x) return;
    if (x.dataset.x === '0') return closeModal();
    const body = { Code: r?.Code };
    $$('[data-k]', m).forEach((el) => (body[el.dataset.k] = el.value));
    try {
      await post(`/var/cadastros/${tipo}`, body);
      closeModal();
      toast('Salvo.');
      reload();
    } catch (err) {
      msg('#eMsg', 'err', err.message);
    }
  };
}

function editarTarifa(cad, t, reload) {
  const E = t ? { ...t, linhas: t.linhas.map((l) => ({ ...l })) } : { Code: '', Name: '', U_Canal: '', U_Loja: '', U_CardCode: '', U_VigIni: '', U_VigFim: '', U_Prioridade: 1, U_Ativa: 'S', linhas: [] };
  const m = modal('', { largo: true });
  const ler = () => {
    for (const k of ['Code', 'Name', 'U_Canal', 'U_Loja', 'U_CardCode', 'U_VigIni', 'U_VigFim', 'U_Prioridade', 'U_Ativa']) {
      const el = $(`[data-h="${k}"]`, m);
      if (el) E[k] = el.value;
    }
    $$('[data-l]', m).forEach((el) => (E.linhas[Number(el.dataset.l)][el.dataset.k] = el.value));
  };
  const desenhar = () => {
    m.innerHTML = `<h2>${t ? `Tabela ${esc(t.Name)}` : 'Nova tabela de preço'}</h2><div class="grid">
      <div><label>Código</label><input data-h="Code" value="${esc(E.Code)}" ${t ? 'disabled' : ''}></div><div><label>Nome</label><input data-h="Name" value="${esc(E.Name)}"></div>
      <div><label>Canal</label><select data-h="U_Canal"><option value="">Todos</option>${Object.entries(cad.canais).map(([k, n]) => `<option value="${k}" ${E.U_Canal === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <div><label>Loja</label><select data-h="U_Loja"><option value="">Todas</option>${cad.lojas.map((l) => `<option value="${esc(l.Code)}" ${E.U_Loja === l.Code ? 'selected' : ''}>${esc(l.Name)}</option>`).join('')}</select></div>
      <div><label>Acordo corporativo (cliente SAP)</label><input data-h="U_CardCode" value="${esc(E.U_CardCode)}" placeholder="vazio = todos"></div>
      <div><label>Vigência de</label><input type="date" data-h="U_VigIni" value="${esc(String(E.U_VigIni || '').slice(0, 10))}"></div>
      <div><label>até</label><input type="date" data-h="U_VigFim" value="${esc(String(E.U_VigFim || '').slice(0, 10))}"></div>
      <div><label>Prioridade</label><input type="number" data-h="U_Prioridade" value="${esc(E.U_Prioridade)}" class="w80"></div>
      <div><label>Situação</label><select data-h="U_Ativa"><option value="S">Ativa</option><option value="N" ${E.U_Ativa === 'N' ? 'selected' : ''}>Inativa</option></select></div></div>
      <h3>Preços por categoria</h3><div class="tbl"><table><thead><tr><th>Categoria</th><th>Plano</th><th>Diária</th><th>7+ dias</th><th>30+ dias</th><th>Km/diária</th><th>R$ km extra</th><th></th></tr></thead><tbody>
      ${E.linhas.map((l, i) => `<tr><td><select data-l="${i}" data-k="U_Categoria">${cad.categorias.map((c) => `<option value="${esc(c.Code)}" ${l.U_Categoria === c.Code ? 'selected' : ''}>${esc(c.Name)}</option>`).join('')}</select></td>
        <td><select data-l="${i}" data-k="U_Plano">${Object.entries(PLANOS).map(([k, n]) => `<option value="${k}" ${l.U_Plano === k ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
        ${['U_Diaria', 'U_Semanal', 'U_Mensal', 'U_KmDia', 'U_VlrKm'].map((k) => `<td><input type="number" step="0.01" min="0" data-l="${i}" data-k="${k}" value="${esc(l[k] ?? '')}" class="w80"></td>`).join('')}
        <td><button type="button" class="mini danger" data-tira="${i}">×</button></td></tr>`).join('')}</tbody></table></div>
      <button type="button" class="mini" data-a="add">+ Linha</button><div id="tMsg"></div>
      <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Salvar tabela</button></div>`;
  };
  desenhar();
  m.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    ler();
    if (b.dataset.a === 'add') {
      E.linhas.push({ U_Categoria: cad.categorias[0]?.Code, U_Plano: 'KML' });
      return desenhar();
    }
    if (b.dataset.tira) {
      E.linhas.splice(Number(b.dataset.tira), 1);
      return desenhar();
    }
    if (b.dataset.x === '0') return closeModal();
    if (b.dataset.x === '1') {
      try {
        await post('/var/tarifas', E);
        closeModal();
        toast('Tabela salva.');
        reload();
      } catch (err) {
        msg('#tMsg', 'err', err.message);
      }
    }
  };
}
