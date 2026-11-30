// Carteira e reajustes: previsão de faturamento dos próximos meses, saldo a faturar até o fim dos contratos,
// contratos com reajuste vencendo (com o acumulado do índice) e a tabela de índices mensais.
import { $, esc, brl, num, fmtD, compFmt, toast, acao, baixarCSV, SETA, compAtual } from '../util.js';
import { get, post, qs } from '../api.js';
import { filtro, S } from '../state.js';

export async function render(root, _p, c) {
  const f = filtro('carteira', { aba: c.can('carteira.ver') ? 'carteira' : 'reajustes', meses: '12' });
  const abas = [['carteira', 'Carteira e previsão', 'carteira.ver'], ['reajustes', 'Reajustes', 'reajuste.aplicar'], ['indices', 'Índices', 'reajuste.aplicar']]
    .filter(([, , p]) => c.can(p) || (p === 'reajuste.aplicar' && c.can('carteira.ver')));
  const corpo = f.aba === 'carteira' ? await carteira(f) : f.aba === 'reajustes' ? await reajustes(c) : await indices(c);
  root.innerHTML = `<div class="card"><div class="tabs-in">${abas.map(([k, t]) => `<button type="button" data-aba="${k}" class="${f.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div>${corpo.html}</div>`;
  const reload = () => render(root, {}, c);
  root.onchange = (ev) => {
    if (ev.target.id === 'cMeses') {
      f.meses = ev.target.value;
      reload();
    }
  };
  root.onclick = async (ev) => {
    const aba = ev.target.closest('[data-aba]');
    if (aba) {
      f.aba = aba.dataset.aba;
      return reload();
    }
    const ctr = ev.target.closest('tr[data-ctr]');
    if (ctr && !ev.target.closest('button')) return c.go('contratos', { id: ctr.dataset.ctr });
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'csv') return corpo.csv();
    if (b.dataset.aplicar) {
      return acao(async () => {
        const r = await post(`/readjust/${b.dataset.aplicar}/apply`);
        toast(`Contrato ${r.contrato} reajustado em ${num(r.pct, 2)}% (${r.indice}).`);
        reload();
      });
    }
    if (b.dataset.a === 'aplicarTodos') {
      return acao(async () => {
        let n = 0;
        for (const x of corpo.aptos) {
          await post(`/readjust/${x.DocEntry}/apply`);
          n++;
        }
        toast(`${n} contrato(s) reajustado(s).`);
        reload();
      });
    }
    if (b.dataset.a === 'salvarIndice') {
      return acao(async () => {
        await post('/readjust/indices', { indice: $('#iInd').value, comp: $('#iMes').value.replace('-', ''), pct: $('#iPct').value });
        toast('Índice gravado.');
        reload();
      });
    }
  };
}

async function carteira(f) {
  const d = await get(`/billing/forecast${qs({ meses: f.meses })}`);
  const atual = compAtual();
  const html = `<div class="toolbar"><div><label>Horizonte</label><select id="cMeses">${['6', '12', '24'].map((m) => `<option value="${m}" ${f.meses === m ? 'selected' : ''}>${m} meses</option>`).join('')}</select></div>
    <div class="sub" style="flex:1">A faturar nos próximos ${d.comps.length} meses: <b>${brl(d.total)}</b>${d.faturado ? ` (já faturado no período: ${brl(d.faturado)})` : ''}
      · saldo a faturar até o fim dos contratos: <b>${brl(d.saldo)}</b>
      ${d.pendencias ? ` · diferenças pendentes: <b>${brl(d.pendencias)}</b>` : ''}</div>
    <button type="button" data-a="csv">Exportar para Excel</button></div>
  <div class="tbl"><table><thead><tr><th>Contrato</th><th>Fim</th>${d.comps.map((k) => `<th class="num">${compFmt(k)}</th>`).join('')}<th class="num">A faturar no período</th><th class="num">Saldo até o fim</th></tr></thead><tbody>
  ${d.linhas.map((l) => `<tr class="click" data-ctr="${l.DocEntry}"><td>${SETA}${l.DocNum} — ${esc(l.cliente)}${l.variavel ? ' <span class="chip" title="Excedente de franquia e horas de operador entram só com a leitura/apontamento">+ variável</span>' : ''}
      ${l.indice ? `<span class="sub">${esc(l.indice)}</span>` : ''}</td><td>${l.semFim ? '<span class="sub">sem fim</span>' : fmtD(l.fim)}</td>
    ${d.comps.map((k) => `<td class="num ${l.valores[k]?.faturado ? 'muted' : ''}" title="${l.valores[k]?.faturado ? 'já faturado' : 'previsto'}">${l.valores[k] ? brl(l.valores[k].valor) : '—'}</td>`).join('')}
    <td class="num"><b>${brl(l.total)}</b></td><td class="num">${brl(l.saldo)}</td></tr>`).join('') || `<tr><td colspan="${d.comps.length + 4}" class="empty">Nenhum contrato ativo.</td></tr>`}
  <tr><td colspan="2"><b>Total</b></td>${d.comps.map((k) => `<td class="num"><b>${brl(d.totais[k])}</b></td>`).join('')}<td class="num"><b>${brl(d.total)}</b></td><td class="num"><b>${brl(d.saldo)}</b></td></tr>
  </tbody></table></div>
  <p class="sub">${compFmt(atual)} em cinza = já faturado. A previsão usa a regra de cada item (mensalidade, pro-rata, grupos) e as diferenças pendentes; o reajuste entra quando for aplicado.
    Contratos "sem fim" entram no saldo por até 5 anos.</p>`;
  const csv = () => baixarCSV(`carteira-${atual}.csv`, ['Contrato', 'Cliente', 'Fim', 'Índice', 'Gestor', 'Região', ...d.comps.map(compFmt), 'A faturar no período', 'Saldo até o fim', 'Tem parte variável'],
    d.linhas.map((l) => [l.DocNum, l.cliente, l.fim ? fmtD(l.fim) : 'sem fim', l.indice, l.gestor, l.regiao, ...d.comps.map((k) => l.valores[k]?.valor ?? 0), l.total, l.saldo, l.variavel ? 'sim' : 'não']));
  return { html, csv };
}

async function reajustes(c) {
  const lista = await get('/readjust/pending?dias=60');
  const aplica = c.can('reajuste.aplicar');
  const aptos = lista.filter((x) => x.vencido && x.pct != null);
  const html = `<div class="toolbar"><div class="sub" style="flex:1">Contratos que fazem aniversário nos próximos 60 dias ou já passaram da data. O percentual é o acumulado de 12 meses do índice do contrato.
    ${S.cfg.REAJ_AUTO === 'S' ? 'O reajuste vencido também é aplicado sozinho ao faturar.' : ''}</div>
    ${aplica && aptos.length ? `<button type="button" class="primary" data-a="aplicarTodos">Aplicar todos os vencidos (${aptos.length})</button>` : ''}</div>
  <div class="tbl"><table><thead><tr><th>Contrato</th><th>Índice</th><th>Aniversário</th><th class="num">Acumulado 12 meses</th><th class="num">Mensal hoje</th><th class="num">Mensal reajustado</th><th></th></tr></thead><tbody>
  ${lista.map((x) => `<tr class="click" data-ctr="${x.DocEntry}"><td>${SETA}${x.DocNum} — ${esc(x.cliente)}</td><td>${esc(x.indice)}</td>
    <td>${fmtD(x.aniversario)} ${x.vencido ? '<span class="badge l-PEN">vencido</span>' : '<span class="sub">a vencer</span>'}</td>
    <td class="num">${x.pct != null ? `${num(x.pct, 2)}%` : `<span class="badge p-URG" title="Cadastre na aba Índices">falta ${esc(x.faltam.join(', '))}</span>`}</td>
    <td class="num">${brl(x.mensal)}</td><td class="num">${x.novo != null ? brl(x.novo) : '—'}</td>
    <td class="right">${aplica && x.vencido && x.pct != null ? `<button type="button" class="mini primary" data-aplicar="${x.DocEntry}">Aplicar</button>` : ''}</td></tr>`).join('')
    || '<tr><td colspan="7" class="empty">Nenhum reajuste vencendo. Defina o índice e a data-base no contrato.</td></tr>'}</tbody></table></div>`;
  return { html, aptos, csv: () => {} };
}

async function indices(c) {
  const lista = await get('/readjust/indices');
  const meses = [...new Set(lista.flatMap((i) => i.meses.map((m) => m.comp)))].sort().slice(-12);
  const html = `${c.can('reajuste.aplicar') ? `<div class="inline-form" style="margin-bottom:12px"><div><label>Índice</label><select id="iInd">${lista.map((i) => `<option>${esc(i.indice)}</option>`).join('')}</select></div>
    <div><label>Mês</label><input type="month" id="iMes"></div><div><label>Variação no mês (%)</label><input type="number" step="0.01" id="iPct" class="w110"></div>
    <button type="button" class="primary" data-a="salvarIndice" style="align-self:end">Gravar</button></div>` : ''}
  <div class="tbl"><table><thead><tr><th>Índice</th>${meses.map((m) => `<th class="num">${compFmt(m)}</th>`).join('')}<th class="num">Acumulado 12 meses</th></tr></thead><tbody>
  ${lista.map((i) => `<tr><td><b>${esc(i.indice)}</b></td>${meses.map((m) => {
    const v = i.meses.find((x) => x.comp === m);
    return `<td class="num">${v ? `${num(v.pct, 2)}%` : '—'}</td>`;
  }).join('')}<td class="num"><b>${i.acumulado12 != null ? `${num(i.acumulado12, 2)}%` : '—'}</b></td></tr>`).join('')}</tbody></table></div>
  <p class="sub">Variação mensal em %, conforme divulgada (IBGE para IPCA/INPC, FGV para IGP-M). A lista de índices fica em Administração › Parâmetros. Os valores da demonstração são fictícios.</p>`;
  return { html, csv: () => {} };
}
