// Utilitários da tela: formatação pt-BR, diálogos, avisos e rótulos.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (n, d = 2) => (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const d10 = (v) => (v ? String(v).slice(0, 10) : '');
export const fmtD = (v) => (v ? d10(v).split('-').reverse().join('/') : '');
const pad = (n) => String(n).padStart(2, '0');
export const hoje = () => {
  const t = new Date();
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
};
export const compAtual = () => hoje().slice(0, 7).replace('-', '');
export const compFmt = (c) => (c ? `${c.slice(4, 6)}/${c.slice(0, 4)}` : '');
export const compToMonth = (c) => `${c.slice(0, 4)}-${c.slice(4, 6)}`;
export const monthToComp = (m) => m.replace('-', '');
export const UN = (tipo) => (tipo === 'VEI' ? 'km' : 'h');
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export const DOM = {
  tipoAtivo: { EQP: 'Máquina/Equipamento', VEI: 'Veículo' },
  statusAtivo: { DIS: 'Disponível', LOC: 'Locado', MAN: 'Manutenção', RES: 'Reservado', BAI: 'Baixado' },
  tipoContrato: { LOC: 'Locação', COM: 'Comodato', SRV: 'Serviço' },
  statusContrato: { RAS: 'Rascunho', ATV: 'Ativo', SUS: 'Suspenso', ENC: 'Encerrado' },
  statusLinha: { PEN: 'Aguardando entrega', LOC: 'Locado', DEV: 'Devolvido', MO: 'Mão de obra' },
  unidCobr: { H: 'Por hora', D: 'Por diária', M: 'Mensal' },
  situacaoLeit: { CON: 'Conferida', PEN: 'A conferir', REC: 'Recusada' },
  situacaoApo: { LAN: 'A aprovar', APR: 'Aprovado', REC: 'Recusado' },
  ajusteFat: { COB: 'Cobrar', ABO: 'Abonar', AJU: 'Ajustar valor', ADI: 'Cobrar no mês seguinte' },
  statusPend: { ABE: 'A cobrar', FAT: 'Cobrada', CAN: 'Cancelada' },
  motivoAjuste: { COR: 'Correção de cálculo', FAL: 'Falha/parada do equipamento', LEI: 'Leitura contestada', NEG: 'Negociação comercial', OUT: 'Outro' },
  tipoDocVei: { LIC: 'Licenciamento (CRLV)', IPVA: 'IPVA', SEG: 'Seguro', TAC: 'Tacógrafo (aferição)', ANTT: 'ANTT/RNTRC', AET: 'AET', OUT: 'Outro' },
  sitDocVei: { vencida: 'Vencida', vence: 'Vence em breve', em_dia: 'Em dia', paga: 'Paga', isenta: 'Isenta' },
  conferir: { '': 'Pela regra geral', S: 'Sempre conferir', N: 'Liberar direto' },
  modoFat: { RAS: 'Rascunho de NF', PRE: 'Pré-fatura (pedido)', FAT: 'Fatura direta (NF)' },
  tipoRegra: { ITEM: 'Por item', AGRUP: 'Agrupada', CONS: 'Por consumo', SEM: 'Sem cobrança' },
  proRata: { LIN: 'Linear', PCT: 'Tabela em %', DIA: 'Tabela em diárias' },
  tipoMov: { ENT: 'Entrega', DEV: 'Devolução', SUB: 'Substituição', MAN: 'Envio à manutenção', RET: 'Retorno da manutenção' },
  statusFat: { PRO: 'Em processamento', OK: 'Gerada', CAN: 'Cancelada', ERR: 'Com erro' },
  situacao: { gerada: 'Gerada', em_dia: 'Em dia', vence: 'Vence em breve', atrasada: 'Atrasada' },
  statusMulta: { PEN: 'Pendente', IND: 'Condutor indicado', REP: 'A repassar', FAT: 'Faturada', PAG: 'Paga pela locadora' },
  tipoCha: { PAR: 'Equipamento parado', MAN: 'Manutenção solicitada', DUV: 'Dúvida / solicitação', REC: 'Reclamação', TRO: 'Troca de equipamento', RET: 'Retirada antecipada' },
  origemCha: { TEL: 'Telefone', EMA: 'E-mail', WPP: 'WhatsApp', POR: 'Portal / QR Code', INT: 'Interno' },
  prioridade: { URG: 'Urgente', ALT: 'Alta', MED: 'Média', BAI: 'Baixa' },
  statusCha: { ABE: 'Aberto', AND: 'Em atendimento', AGC: 'Aguardando cliente', RES: 'Resolvido', FEC: 'Fechado', CAN: 'Cancelado' },
  tipoOS: { COR: 'Corretiva', PRE: 'Preventiva', INS: 'Entrega técnica', VIS: 'Vistoria', REP: 'Reparo de avaria', INT: 'Manutenção interna (oficina)' },
  statusOS: { ABE: 'Sem agenda', AGE: 'Agendada', EXE: 'Em execução', AOR: 'Aguardando aprovação', CON: 'Concluída', CAN: 'Cancelada' },
  tipoItemOS: { PEC: 'Peça', SRV: 'Mão de obra', DES: 'Deslocamento', TER: 'Serviço de terceiro' },
  orcamento: { '': 'Sem orçamento', PEN: 'Aguardando cliente', APR: 'Aprovado', REC: 'Recusado' },
  sla: { cumprido: 'No prazo', no_prazo: 'No prazo', vencendo: 'Vencendo', violado: 'Estourado' },
  prev: { vencida: 'Vencida', proxima: 'Próxima', ok: 'Em dia' },
  remessa: { NAO: 'Não gerar documento', NF: 'Entrega (NF de remessa) e devolução (NF de retorno)', TRANSF: 'Transferência entre depósitos' },
};
/** Data e hora "AAAA-MM-DDTHH:MM" em dd/mm hh:mm. */
export const fmtDT = (v) => (v ? `${fmtD(v)} ${String(v).slice(11, 16)}` : '');
export const agoraLocal = () => {
  const t = new Date();
  return `${hoje()}T${pad(t.getHours())}:${pad(t.getMinutes())}`;
};

export const badge = (code, map, cls = 'b-') => `<span class="badge ${cls}${esc(code)}">${esc(map[code] || code || '—')}</span>`;
export const options = (map, sel, { vazio } = {}) =>
  (vazio != null ? `<option value="">${esc(vazio)}</option>` : '') +
  Object.entries(map).map(([k, v]) => `<option value="${esc(k)}" ${String(sel ?? '') === k ? 'selected' : ''}>${esc(v)}</option>`).join('');

let toastT;
export function toast(text, tipo = 'ok') {
  const e = $('#toast');
  e.textContent = text;
  e.style.background = tipo === 'err' ? '#B03A2E' : '#2E3B43';
  e.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove('on'), tipo === 'err' ? 6000 : 2800);
}

export function msg(el, tipo, text) {
  (typeof el === 'string' ? $(el) : el).innerHTML = text ? `<div class="msg ${tipo}">${esc(text)}</div>` : '';
}

let busyN = 0;
export async function busy(fn) {
  busyN++;
  $('#busy').hidden = false;
  try {
    return await fn();
  } finally {
    if (--busyN === 0) $('#busy').hidden = true;
  }
}

/** Executa uma ação e mostra o erro ao usuário, com o código da requisição para o suporte. */
export async function acao(fn) {
  try {
    return await busy(fn);
  } catch (e) {
    if (e.status !== 401) toast(`${e.message}${e.requestId ? ` (código ${e.requestId.slice(0, 8)})` : ''}`, 'err');
    return undefined;
  }
}

export function modal(html, { largo = false } = {}) {
  $('#modal').innerHTML = html;
  $('#modal').classList.toggle('largo', largo);
  $('#modalBg').hidden = false;
  return $('#modal');
}
export function closeModal() {
  $('#modalBg').hidden = true;
  $('#modal').innerHTML = '';
}

/** Confirmação com resumo do impacto, em janela própria (requisito USA-06). */
export function confirmar({ titulo, texto, ok = 'Confirmar', perigo = false }) {
  return new Promise((resolve) => {
    const m = modal(`<h2>${esc(titulo)}</h2><p>${esc(texto)}</p>
      <div class="dlg-actions"><button type="button" data-r="0">Cancelar</button><button type="button" class="${perigo ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div>`);
    m.onclick = (ev) => {
      const b = ev.target.closest('[data-r]');
      if (!b) return;
      m.onclick = null;
      closeModal();
      resolve(b.dataset.r === '1');
    };
  });
}

export function debounce(fn, ms = 300) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

export const ICON = {
  painel: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
  ativos: 'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  disponibilidade: 'M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z',
  contratos: 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
  movimentacao: 'M6.99 11L3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z',
  leituras: 'M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zm-9.79 6.84a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z',
  faturamento: 'M18 17H6v-2h12v2zm0-4H6v-2h12v2zm0-4H6V7h12v2zM3 22l1.5-1.5L6 22l1.5-1.5L9 22l1.5-1.5L12 22l1.5-1.5L15 22l1.5-1.5L18 22l1.5-1.5L21 22V2l-1.5 1.5L18 2l-1.5 1.5L15 2l-1.5 1.5L12 2l-1.5 1.5L9 2 7.5 3.5 6 2 4.5 3.5 3 2v20z',
  multas: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
  cadastros: 'M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z',
  admin: 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',
  chamados: 'M21 12.22C21 6.73 16.74 3 12 3c-4.69 0-9 3.65-9 9.28-.6.34-1 .98-1 1.72v2c0 1.1.9 2 2 2h1v-6.1c0-3.87 3.13-7 7-7s7 3.13 7 7V19h-8v2h8c1.1 0 2-.9 2-2v-1.22c.59-.31 1-.92 1-1.64v-2.3c0-.7-.41-1.31-1-1.62z',
  os: 'M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z',
  agenda: 'M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z',
  preventivas: 'M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8A5.87 5.87 0 0 1 6 12c0-3.31 2.69-6 6-6zm6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26z',
  satisfacao: 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
  integracao: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  portalcli: 'M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 14H4v-6h16v6zm0-10H4V6h16v2zM6 14h5v2H6z',
  lancar: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z',
  apontamentos: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
  veiculos: 'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z',
  manutencao: 'M13.78 15.17l-1.06 1.06 3.53 3.54 1.06-1.06-3.53-3.54zM17.5 10c1.93 0 3.5-1.57 3.5-3.5 0-.58-.16-1.12-.41-1.6l-2.7 2.7-1.49-1.49 2.7-2.7c-.48-.25-1.02-.41-1.6-.41C15.57 3 14 4.57 14 6.5c0 .41.08.8.21 1.16l-1.85 1.85-1.78-1.78.71-.71-1.41-1.41L12 3.49a3 3 0 0 0-4.24 0L4.22 7.03l1.41 1.41H2.81l-.71.71 3.54 3.54.71-.71V9.15l1.41 1.41.71-.71 1.78 1.78-7.41 7.41 2.12 2.12L16.34 9.79c.36.13.75.21 1.16.21z',
  mapa: 'M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z',
  carteira: 'M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z',
  mensagens: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z',
  config: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
  balcao: 'M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z',
  reservas: 'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm-4.5-7.5L11 16l-2.5-2.5-1.06 1.06L11 18.12l4.56-4.56-1.06-1.06z',
  racs: 'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z',
  pedagios: 'M4 3h2v18H4V3zm14 0h2v18h-2V3zM11 5h2v3h-2V5zm0 5.5h2v3h-2v-3zm0 5.5h2v3h-2v-3z',
  tarifario: 'M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z',
  tecnicos: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
};
export const ico = (k) => `<svg class="ico" viewBox="0 0 24 24"><path d="${ICON[k]}"/></svg>`;
export const SETA = '<svg class="go" viewBox="0 0 24 24"><path d="M3 9.5h9V5l9 7-9 7v-4.5H3z"/></svg>';
export const SEARCH = '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.18-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>';

/** Planilha CSV (abre no Excel, separador ";" e vírgula decimal). Onde o navegador não deixa baixar (a demonstração publicada
 * roda numa moldura que bloqueia downloads), abre uma prévia com "Copiar para o Excel" (colunas separadas por tabulação). */
export function baixarCSV(nome, cabecalho, linhas) {
  const fmt = (v) => (typeof v !== 'number' ? String(v ?? '') : Number.isInteger(v) ? String(v)
    : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }));
  const cel = (v) => {
    const s = fmt(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const txt = [cabecalho, ...linhas].map((l) => l.map(cel).join(';')).join('\r\n');
  const baixar = () => {
    const url = URL.createObjectURL(new Blob([`\ufeff${txt}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  if (!document.documentElement.dataset.demo) return baixar();
  const tab = [cabecalho, ...linhas].map((l) => l.map((v) => fmt(v).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
  const prev = linhas.slice(0, 8);
  const m = modal(`<h2>Exportar planilha</h2>
    <p class="sub">${esc(nome)} · ${linhas.length} linha(s). Copie e cole no Excel (as colunas já vêm separadas) ou baixe o arquivo CSV.</p>
    <div class="tbl" style="max-height:300px"><table><thead><tr>${cabecalho.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${prev.map((l) => `<tr>${l.map((v) => `<td>${esc(fmt(v))}</td>`).join('')}</tr>`).join('')}
    ${linhas.length > prev.length ? `<tr><td colspan="${cabecalho.length}" class="sub">… e mais ${linhas.length - prev.length} linha(s)</td></tr>` : ''}</tbody></table></div>
    <textarea id="csvTxt" readonly rows="3" style="width:100%;margin-top:10px;font-family:ui-monospace,monospace;font-size:12px">${esc(tab)}</textarea>
    <div class="dlg-actions"><button type="button" data-c="fechar">Fechar</button><button type="button" data-c="baixar">Baixar CSV</button>
    <button type="button" class="primary" data-c="copiar">Copiar para o Excel</button></div>`, { largo: true });
  m.onclick = (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    if (b.dataset.c === 'fechar') return closeModal();
    if (b.dataset.c === 'baixar') {
      baixar();
      return toast('Se o download não começar, este ambiente bloqueia arquivos: use "Copiar para o Excel".', 'info');
    }
    const ta = m.querySelector('#csvTxt');
    const fallback = () => {
      ta.focus();
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      toast(ok ? 'Copiado. Cole no Excel com Ctrl+V.' : 'Texto selecionado: use Ctrl+C e cole no Excel.', ok ? 'ok' : 'info');
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(tab).then(() => toast('Copiado. Cole no Excel com Ctrl+V.'), fallback);
    else fallback();
  };
}

export function pager(p) {
  if (!p || (p.page === 1 && !p.hasMore)) return '';
  return `<div class="pager">Página ${p.page}<button type="button" class="mini" data-page="${p.page - 1}" ${p.page <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <button type="button" class="mini" data-page="${p.page + 1}" ${p.hasMore ? '' : 'disabled'}>Próxima ›</button></div>`;
}

/** Opções limitadas aos módulos ligados: tipos de ativo (Máquinas/Veículos) e tipos de OS (pós-venda/oficina). */
export function tiposAtivoLigados(mods) {
  const m = mods || ['MAQ', 'VEI'];
  return Object.fromEntries(Object.entries(DOM.tipoAtivo).filter(([k]) => m.includes(k === 'VEI' ? 'VEI' : 'MAQ')));
}
export function tiposOSLigados(mods) {
  const m = mods || ['PV', 'MAN'];
  return Object.fromEntries(Object.entries(DOM.tipoOS).filter(([k]) => (k === 'INT' ? m.includes('MAN') : m.includes('PV'))));
}
