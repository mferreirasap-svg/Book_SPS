// Boleto e 2ª via: adaptador de cobrança por provedor. O real (add-on bancário do cliente, ex.: o da Macromaq) lê o boleto
// registrado no banco; o SIMULADO monta um boleto no padrão FEBRABAN (linha digitável e código de barras com dígitos
// verificadores corretos), para homologar a tela e o fluxo sem banco.

const DIA = 86400000;

/** Módulo 10 (campos da linha digitável). */
export function mod10(num) {
  let soma = 0;
  let peso = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    let p = Number(num[i]) * peso;
    if (p > 9) p = Math.floor(p / 10) + (p % 10);
    soma += p;
    peso = peso === 2 ? 1 : 2;
  }
  const r = (10 - (soma % 10)) % 10;
  return String(r);
}

/** Módulo 11 do código de barras (pesos 2 a 9; resto 0, 1 ou 10 vira 1). */
export function mod11Barras(num) {
  let soma = 0;
  let peso = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    soma += Number(num[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const r = 11 - (soma % 11);
  return String(r === 0 || r === 10 || r === 11 ? 1 : r);
}

/** Fator de vencimento: dias desde a data-base; a FEBRABAN reiniciou em 22/02/2025 com o fator 1000. */
export function fatorVencimento(venc) {
  const d = Date.UTC(Number(venc.slice(0, 4)), Number(venc.slice(5, 7)) - 1, Number(venc.slice(8, 10)));
  const novo = Date.UTC(2025, 1, 22);
  // passou de 9999, volta a 1000 (ciclo de 9000 dias)
  if (d >= novo) return String(1000 + (Math.round((d - novo) / DIA) % 9000)).padStart(4, '0');
  return String(Math.round((d - Date.UTC(1997, 9, 7)) / DIA)).padStart(4, '0');
}

/** Código de barras (44) e linha digitável (47) a partir do banco, vencimento, valor e campo livre (25 posições). */
export function montarBoleto({ banco, vencimento, valor, campoLivre }) {
  const b = String(banco).padStart(3, '0').slice(0, 3);
  const cl = String(campoLivre).replace(/\D/g, '').padStart(25, '0').slice(-25);
  const fv = `${fatorVencimento(vencimento)}${String(Math.round(Number(valor) * 100)).padStart(10, '0').slice(-10)}`;
  const semDv = `${b}9${fv}${cl}`;
  const dv = mod11Barras(semDv);
  const barras = `${b}9${dv}${fv}${cl}`;
  const c1 = `${b}9${cl.slice(0, 5)}`;
  const c2 = cl.slice(5, 15);
  const c3 = cl.slice(15, 25);
  const linha = `${c1}${mod10(c1)}${c2}${mod10(c2)}${c3}${mod10(c3)}${dv}${fv}`;
  const fmt = `${linha.slice(0, 5)}.${linha.slice(5, 10)} ${linha.slice(10, 15)}.${linha.slice(15, 21)} ${linha.slice(21, 26)}.${linha.slice(26, 32)} ${linha.slice(32, 33)} ${linha.slice(33)}`;
  return { codigoBarras: barras, linhaDigitavel: fmt };
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Valor da 2ª via de título vencido: multa (%) uma vez e juros simples (% ao mês) por dia de atraso. */
export function valorAtualizado({ saldo, vencimento, pagarEm, multaPct, jurosMes }) {
  const dias = Math.max(0, Math.round((Date.parse(`${pagarEm}T00:00:00Z`) - Date.parse(`${vencimento}T00:00:00Z`)) / DIA));
  if (!dias) return { dias: 0, multa: 0, juros: 0, total: round2(saldo) };
  const multa = round2((saldo * (Number(multaPct) || 0)) / 100);
  const juros = round2((saldo * (Number(jurosMes) || 0) / 100 / 30) * dias);
  return { dias, multa, juros, total: round2(saldo + multa + juros) };
}

const PROVEDORES = {
  /** Simulado: carteira 109, agência 1234, conta 56789; nosso número = nº da NF. */
  SIMULADO: {
    simulado: true,
    async emitir({ banco, titulo, valor, vencimento }) {
      const nn = String(titulo.numero).padStart(8, '0').slice(-8);
      const ag = '1234';
      const cc = '56789';
      const campoLivre = `109${nn}${mod10(`${ag}${cc}109${nn}`)}${ag}${cc}${mod10(`${ag}${cc}`)}000`;
      return { nossoNumero: `109/${nn}-${mod10(`${ag}${cc}109${nn}`)}`, agenciaConta: `${ag} / ${cc}-${mod10(`${ag}${cc}`)}`, ...montarBoleto({ banco, vencimento, valor, campoLivre }) };
    },
  },
};

export function provedorBoleto(c0) {
  return PROVEDORES[c0.BOL_PROV] || null;
}
