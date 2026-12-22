// Pagamentos do varejo: interface única para o gateway (adquirente) da locadora.
// O gateway está em aberto (parâmetro VAR_GATEWAY). Enquanto isso, o adaptador "SIMULADO" responde como um gateway real:
// pré-autoriza, captura, cancela e gera cobrança PIX, sempre com um identificador de transação. Número de cartão nunca é guardado.
// Para ligar o adquirente escolhido: criar um adaptador com os mesmos métodos e registrá-lo em ADAPTADORES.
import { badRequest } from '../lib/util.js';

const novoId = (p) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const SIMULADO = {
  nome: 'Simulado (demonstração)',
  async preAutorizar({ valor, cartao }) {
    if (!(valor > 0)) throw badRequest('Valor da garantia inválido.');
    // Cartão de teste recusado: final 0000.
    if (String(cartao?.final || '').endsWith('0000')) return { ok: false, status: 'NEG', motivo: 'Pré-autorização negada pelo emissor (cartão de teste).' };
    return { ok: true, status: 'OK', transId: novoId('pa'), bandeira: cartao?.bandeira || 'Cartão', final: String(cartao?.final || '').slice(-4) };
  },
  async capturar({ transId, valor }) {
    return { ok: true, status: 'OK', transId: `${transId}_c`, valor };
  },
  async cancelar({ transId }) {
    return { ok: true, status: 'EST', transId: `${transId}_x` };
  },
  async cobrarPix({ valor }) {
    return { ok: true, status: 'OK', transId: novoId('pix'), valor };
  },
  async devolverPix({ transId, valor }) {
    return { ok: true, status: 'EST', transId: `${transId}_dev`, valor };
  },
};

// Gateway ainda não escolhido: toda operação avisa o balcão.
const NAO_DEFINIDO = new Proxy({}, {
  get: (_t, k) => (k === 'nome' ? 'A definir' : async () => {
    throw badRequest('Gateway de pagamento ainda não definido (Configurações › Parâmetros › Varejo de veículos).');
  }),
});

const ADAPTADORES = { SIMULADO, AINDEF: NAO_DEFINIDO };

export function gatewayDe(cfg) {
  return ADAPTADORES[cfg.VAR_GATEWAY] || NAO_DEFINIDO;
}
