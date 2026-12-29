// Cliente do B1 que pode ser trocado sem reiniciar o servidor: demonstração (simulado), SAP B1 real (Service Layer)
// ou "não configurado". Os serviços recebem este objeto e sempre falam com o cliente da vez.
import { HttpError } from '../lib/util.js';

export class B1NaoConfigurado {
  constructor(motivo = '') {
    this.motivo = motivo;
  }
  erro() {
    const e = new HttpError(503, `SAP B1 não configurado. Informe a conexão em Integração SAP B1 › Conexão${this.motivo ? ` (${this.motivo})` : ''}.`);
    e.b1NaoConfigurado = true;
    return e;
  }
  async request() { throw this.erro(); }
  async get() { throw this.erro(); }
  async page() { throw this.erro(); }
  async getAll() { throw this.erro(); }
  async batch() { throw this.erro(); }
  async anexar() { throw this.erro(); }
}

/** Devolve um objeto com a mesma interface do cliente atual e um trocar(novoCliente, modo) para mudar em execução. */
export function criarComutador(inicial, modo) {
  const estado = { atual: inicial, modo };
  const proprio = {
    trocar(cliente, novoModo) {
      const antigo = estado.atual;
      estado.atual = cliente;
      estado.modo = novoModo;
      return antigo;
    },
    get modo() {
      return estado.modo;
    },
    get cliente() {
      return estado.atual;
    },
  };
  return new Proxy(proprio, {
    get(t, p) {
      if (p in t) return t[p];
      const v = estado.atual[p];
      return typeof v === 'function' ? v.bind(estado.atual) : v;
    },
    has(t, p) {
      return p in t || p in estado.atual;
    },
  });
}
