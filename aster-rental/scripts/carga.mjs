#!/usr/bin/env node
// Teste de carga do Áster Rental: simula N usuários navegando nas telas mais usadas ao mesmo tempo e mede o tempo de resposta.
// Por padrão só faz leituras (seguro para rodar contra a base de homologação do B1). Uso:
//   node scripts/carga.mjs --url http://localhost:3000 --usuarios 20 --minutos 2 --login admin --senha ...
//   (no servidor: RATE_LIMIT_MAX=100000 para não medir o limitador, que é por endereço)
// O login tem limite próprio (10 por minuto por endereço): os usuários virtuais compartilham uma sessão por perfil.
// Opções: --perfil interno|portal|misto  --cotacoes (inclui cotação do varejo, que calcula mas não grava)
//         --portal-email e --portal-codigo (perfil portal)  --meta-p95 800 (ms; sai com erro se passar)
import { performance } from 'node:perf_hooks';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  if (i < 0) return d;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const URL_BASE = String(arg('url', 'http://localhost:3000')).replace(/\/+$/, '');
const USUARIOS = Number(arg('usuarios', 10));
const MINUTOS = Number(arg('minutos', 1));
const PERFIL = String(arg('perfil', 'interno'));
const META = Number(arg('meta-p95', 800));
const PAUSA = Number(arg('pausa-ms', 300)); // "tempo de leitura" entre cliques de cada usuário

const comp = new Date().toISOString().slice(0, 7).replace('-', '');
const hoje = new Date().toISOString().slice(0, 10);
const TELAS_INTERNO = [
  ['Painel', '/api/dashboard'], ['Contratos', '/api/contracts'], ['Ativos', '/api/assets'], ['Disponibilidade', '/api/assets/availability'],
  ['Faturamento do mês', `/api/billing?comp=${comp}`], ['Carteira', '/api/billing/forecast'], ['Chamados', '/api/tickets'],
  ['Pós-venda (painel)', '/api/aftersales/dashboard'], ['Leituras', `/api/readings?comp=${comp}`], ['Movimentação', '/api/movements'], ['Alertas', '/api/alerts'],
  ['Preventivas', '/api/preventive'], ['Varejo (quadro)', '/api/var/quadro'], ['Varejo (reservas)', '/api/var/reservas'], ['Varejo (indicadores)', '/api/var/indicadores'],
];
const TELAS_PORTAL = [['Portal: chamados', '/api/public/portal/chamados'], ['Portal: equipamentos', '/api/public/portal/equipamentos'], ['Portal: financeiro', '/api/public/portal/financeiro']];

class Sessao {
  constructor() {
    this.cookie = '';
    this.headers = {};
  }
  async req(metodo, caminho, corpo) {
    const t0 = performance.now();
    let status = 0;
    try {
      const r = await fetch(URL_BASE + caminho, {
        method: metodo,
        headers: { cookie: this.cookie, ...this.headers, ...(corpo ? { 'content-type': 'application/json' } : {}), ...(metodo === 'GET' ? {} : { 'x-requested-with': 'aster-rental' }) },
        body: corpo ? JSON.stringify(corpo) : undefined,
      });
      status = r.status;
      const set = r.headers.getSetCookie?.() || [];
      if (set.length) this.cookie = set.map((c) => c.split(';')[0]).join('; ');
      const txt = await r.text();
      return { status, ms: performance.now() - t0, corpo: txt };
    } catch (e) {
      return { status, ms: performance.now() - t0, erro: e.message };
    }
  }
}

const medidas = new Map();
const anotar = (nome, r) => {
  if (!medidas.has(nome)) medidas.set(nome, { t: [], erros: 0, codigos: {} });
  const m = medidas.get(nome);
  m.t.push(r.ms);
  if (r.erro || r.status >= 400) {
    m.erros++;
    const k = r.erro ? 'rede' : r.status;
    m.codigos[k] = (m.codigos[k] || 0) + 1;
  }
};
const pct = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)];
};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function entrarInterno() {
  const s = new Sessao();
  const r = await s.req('POST', '/api/auth/login', { login: arg('login', 'admin'), password: arg('senha', process.env.CARGA_SENHA || '') });
  if (r.status !== 200) throw new Error(`Login interno falhou (${r.status}): ${String(r.corpo || r.erro).slice(0, 200)}`);
  return s;
}
async function entrarPortal() {
  const s = new Sessao();
  const r = await s.req('POST', '/api/public/portal/login', { email: arg('portal-email', ''), codigo: arg('portal-codigo', '') });
  if (r.status !== 200) throw new Error(`Login do portal falhou (${r.status}): ${String(r.corpo || r.erro).slice(0, 200)}`);
  s.headers['x-portal-token'] = JSON.parse(r.corpo).token;
  return s;
}

const sessoes = {};
const sessao = (portal) => (sessoes[portal] ??= portal ? entrarPortal() : entrarInterno());

async function usuario(i, fim) {
  const portal = PERFIL === 'portal' || (PERFIL === 'misto' && i % 3 === 2);
  const s = await sessao(portal);
  const telas = portal ? TELAS_PORTAL : TELAS_INTERNO;
  let k = i;
  while (performance.now() < fim) {
    const [nome, caminho] = telas[k++ % telas.length];
    anotar(nome, await s.req('GET', caminho));
    if (!portal && arg('cotacoes', false) && k % 5 === 0) {
      const loc = (d) => new Date(d - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 13) + ':00';
      const ret = Date.now() + 86400000 * (1 + (k % 20));
      anotar('Varejo: cotação', await s.req('POST', '/api/var/cotacao', { categoria: 'ECO', lojaRet: 'CNF', dtRet: loc(ret), dtDev: loc(ret + 2 * 86400000) }));
    }
    await esperar(PAUSA * (0.5 + Math.random()));
  }
}

const saude = await new Sessao().req('GET', '/api/health');
if (saude.status !== 200) {
  console.error(`Servidor não respondeu em ${URL_BASE}/api/health (${saude.status || saude.erro}).`);
  process.exit(2);
}
console.log(`Áster Rental — teste de carga · ${URL_BASE} · ${USUARIOS} usuário(s) · ${MINUTOS} min · perfil ${PERFIL} · ${hoje}`);
const t0 = performance.now();
const fim = t0 + MINUTOS * 60000;
const res = await Promise.allSettled(Array.from({ length: USUARIOS }, (_, i) => esperar(i * 150).then(() => usuario(i, fim))));
const falhas = res.filter((r) => r.status === 'rejected');
if (falhas.length) console.error(`${falhas.length} usuário(s) não entraram: ${falhas[0].reason.message}`);
const seg = (performance.now() - t0) / 1000;

const linhas = [...medidas.entries()].map(([nome, m]) => ({ nome, n: m.t.length, erros: m.erros, codigos: m.codigos, p50: pct(m.t, 50), p95: pct(m.t, 95), p99: pct(m.t, 99), max: Math.max(...m.t) }));
const todos = [...medidas.values()].flatMap((m) => m.t);
const totalErros = linhas.reduce((s, l) => s + l.erros, 0);
const col = (v, w) => String(v).padStart(w);
console.log(`\n${'Tela'.padEnd(26)}${col('req', 7)}${col('erros', 7)}${col('p50 ms', 9)}${col('p95 ms', 9)}${col('p99 ms', 9)}${col('máx ms', 9)}`);
for (const l of linhas.sort((a, b) => b.p95 - a.p95)) {
  console.log(`${l.nome.padEnd(26)}${col(l.n, 7)}${col(l.erros, 7)}${col(l.p50.toFixed(0), 9)}${col(l.p95.toFixed(0), 9)}${col(l.p99.toFixed(0), 9)}${col(l.max.toFixed(0), 9)}${l.erros ? `  ${JSON.stringify(l.codigos)}` : ''}`);
}
const p95 = pct(todos, 95);
console.log(`\nTotal: ${todos.length} requisições em ${seg.toFixed(0)} s (${(todos.length / seg).toFixed(1)}/s) · erros ${totalErros} (${((totalErros / Math.max(1, todos.length)) * 100).toFixed(2)}%)`);
console.log(`p50 ${pct(todos, 50).toFixed(0)} ms · p95 ${p95.toFixed(0)} ms · p99 ${pct(todos, 99).toFixed(0)} ms · meta p95 ≤ ${META} ms: ${p95 <= META ? 'OK' : 'NÃO ATINGIDA'}`);
if (linhas.some((l) => l.codigos[429])) console.log('Atenção: houve 429 (limitador). Suba RATE_LIMIT_MAX no servidor para medir o sistema e não o limitador.');
process.exit(todos.length && p95 <= META && !falhas.length && totalErros / Math.max(1, todos.length) < 0.01 ? 0 : 1);
