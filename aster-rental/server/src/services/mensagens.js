// Avisos por e-mail e WhatsApp. Cada evento tem canal e texto parametrizáveis (módulo COM); o envio passa por um adaptador
// por provedor. Nesta versão só há o adaptador SIMULADO: registra a mensagem como enviada sem sair do servidor.
// Um provedor real implementa enviar({ canal, para, assunto, corpo, remetente }) → { id } e é escolhido em MSG_EMAIL_PROV / MSG_WPP_PROV.
import { CFG_DEFAULTS } from '../b1/schema.js';
import { modulosAtivos } from '../config/catalogo.js';
import { badRequest, agora } from '../lib/util.js';

export const EVENTOS = {
  PESQUISA: { nome: 'Pesquisa de satisfação', assunto: 'Como foi o nosso atendimento?' },
  FATURA: { nome: 'Fatura emitida', assunto: 'Sua fatura de locação foi emitida' },
  CHAMADO: { nome: 'Chamado aberto', assunto: 'Recebemos o seu chamado' },
  RESERVA: { nome: 'Reserva confirmada', assunto: 'Reserva confirmada' },
  RECIBO: { nome: 'Recibo da locação', assunto: 'Recibo da sua locação' },
  TESTE: { nome: 'Teste de envio', assunto: 'Teste de envio do Áster Rental' },
};

const PROVEDORES = {
  SIMULADO: { simulado: true, enviar: async () => ({ id: `SIM-${Date.now().toString(36)}` }) },
};

const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ''));
const foneOk = (v) => String(v || '').replace(/\D/g, '').length >= 10;
const telefone = (v) => {
  const d = String(v || '').replace(/\D/g, '');
  return d.length <= 11 ? `55${d}` : d;
};

export function preencher(texto, dados) {
  // nome terminado em ponto ("S.A.") seguido do ponto do texto não vira "S.A.."
  return String(texto || '').replace(/\{(\w+)\}/g, (m, k) => (dados[k] ?? '') === '' ? m : String(dados[k])).replace(/(\w)\.\.(?=\s|$)/g, '$1.');
}

export function createMessagingService({ repos, audit }) {
  const cfg = async () => ({ ...CFG_DEFAULTS, ...(await repos.settings.all()) });
  let seq = 0;

  async function gravar(rec) {
    seq = (seq + 1) % 1000;
    const Code = `${agora().replace(/\D/g, '')}${String(seq).padStart(3, '0')}${Math.random().toString(36).slice(2, 5)}`;
    await repos.messages.create({ Code, Name: Code, ...rec });
    return { Code, ...rec };
  }

  async function enviarUm(c0, { canal, para, nome, assunto, corpo, evento, ref }) {
    const prov = canal === 'EMA' ? c0.MSG_EMAIL_PROV : c0.MSG_WPP_PROV;
    const base = { U_Evento: evento, U_Canal: canal, U_Para: String(para).slice(0, 150), U_Nome: String(nome || '').slice(0, 100), U_Assunto: String(assunto || '').slice(0, 150),
      U_Corpo: corpo, U_Ref: String(ref || '').slice(0, 40), U_Prov: String(prov || '').slice(0, 20), U_Data: agora() };
    try {
      const p = PROVEDORES[prov];
      if (!p) throw new Error(`Provedor ${prov || '(vazio)'} não configurado.`);
      await p.enviar({ canal, para, assunto, corpo, remetente: c0.MSG_REMETENTE });
      return gravar({ ...base, U_Status: p.simulado ? 'SIM' : 'ENV', U_Erro: '' });
    } catch (e) {
      return gravar({ ...base, U_Status: 'ERR', U_Erro: String(e.message).slice(0, 254) });
    }
  }

  /**
   * Dispara o aviso do evento pelos canais configurados. Nunca derruba a operação que o chamou: erro vira registro com situação Erro.
   * dados: campos do texto; destino: { nome, email, fone }.
   */
  async function notificar(evento, destino, dados, ref) {
    try {
      const c0 = await cfg();
      if (!modulosAtivos(c0).has('COM')) return [];
      const modo = c0[`MSG_${evento}`] || 'N';
      if (modo === 'N') return [];
      const corpo = preencher(c0[`MSG_TPL_${evento}`], { empresa: c0.EMPRESA || 'locadora', nome: destino.nome || 'cliente', ...dados });
      const out = [];
      if ((modo === 'EMA' || modo === 'AMB') && emailOk(destino.email)) {
        out.push(await enviarUm(c0, { canal: 'EMA', para: destino.email, nome: destino.nome, assunto: EVENTOS[evento].assunto, corpo, evento, ref }));
      }
      if ((modo === 'WPP' || modo === 'AMB') && foneOk(destino.fone)) {
        out.push(await enviarUm(c0, { canal: 'WPP', para: telefone(destino.fone), nome: destino.nome, assunto: EVENTOS[evento].assunto, corpo, evento, ref }));
      }
      return out;
    } catch {
      return [];
    }
  }

  async function listar({ evento, canal, status } = {}) {
    return (await repos.messages.list()).filter((m) => (!evento || m.U_Evento === evento) && (!canal || m.U_Canal === canal) && (!status || m.U_Status === status))
      .sort((a, b) => (a.U_Data < b.U_Data ? 1 : a.U_Data > b.U_Data ? -1 : a.Code < b.Code ? 1 : -1)).slice(0, 500);
  }

  async function testar(req, { canal, para }) {
    if (!['EMA', 'WPP'].includes(canal)) throw badRequest('Canal inválido.');
    if (canal === 'EMA' ? !emailOk(para) : !foneOk(para)) throw badRequest(canal === 'EMA' ? 'Informe um e-mail válido.' : 'Informe o celular com DDD.');
    const c0 = await cfg();
    const m = await enviarUm(c0, { canal, para: canal === 'WPP' ? telefone(para) : para, nome: req.user?.nome || req.user?.login || '', assunto: EVENTOS.TESTE.assunto,
      corpo: `Teste de envio do Áster Rental (${canal === 'EMA' ? 'e-mail' : 'WhatsApp'}) em ${agora().replace('T', ' ')}.`, evento: 'TESTE', ref: req.user?.login });
    audit.record(req, { action: 'teste_envio', entity: 'mensagem', id: m.Code, after: { canal, para } });
    return m;
  }

  return { notificar, listar, testar, EVENTOS };
}
