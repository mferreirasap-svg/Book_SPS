// Varejo de veículos — peças comuns do balcão: loja atual, retirada, devolução, fechamento e detalhe do contrato.
import { $, $$, esc, brl, num, fmtDT, agoraLocal, toast, acao, modal, closeModal, msg, debounce } from './util.js';
import { get, post, qs } from './api.js';
import { padAssinatura, reduzirFoto, seloFoto, fotoDoItem } from './campo.js';

export const STATUS_RES = { CNF: 'Confirmada', ATD: 'Retirada', CAN: 'Cancelada', NSH: 'Não compareceu' };
export const STATUS_RAC = { ABE: 'Em uso', DEV: 'Devolvido — a fechar', FEC: 'Fechado', CAN: 'Cancelado' };
export const COR_RAC = { ABE: 'b-LOC', DEV: 'b-MAN', FEC: 'b-CON', CAN: 'b-BAI' };
export const STATUS_CARRO = { DIS: 'Disponível', PRE: 'Em preparação', LOC: 'Alugado', MAN: 'Manutenção', RES: 'Reservado', BAI: 'Baixado' };
export const PLANOS = { KML: 'Km livre', KMC: 'Km controlado' };
const TANQUE = ['Vazio', '1/8', '2/8', '3/8', '1/2', '5/8', '6/8', '7/8', 'Cheio'];
const tanqueOpts = (sel = 8) => TANQUE.map((t, i) => `<option value="${i}" ${Number(sel) === i ? 'selected' : ''}>${t}</option>`).join('');
const addHoras = (dt, h) => {
  const d = new Date(`${dt}:00`);
  d.setHours(d.getHours() + h);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/* ---- loja do balcão (lembrada neste navegador) ---- */
const CHAVE = 'aster-varejo-loja';
export function lojaAtual(lojas) {
  let l = '';
  try {
    l = localStorage.getItem(CHAVE) || '';
  } catch {
    l = '';
  }
  return lojas.some((x) => x.Code === l) ? l : lojas[0]?.Code || '';
}
export function guardarLoja(l) {
  try {
    localStorage.setItem(CHAVE, l);
  } catch {
    /* só nesta visita */
  }
}
export const lojaSelect = (lojas, sel, id = 'vLoja') => `<select id="${id}">${lojas.filter((l) => l.U_Ativa !== 'N').map((l) => `<option value="${esc(l.Code)}" ${l.Code === sel ? 'selected' : ''}>${esc(l.Name)}</option>`).join('')}</select>`;

/** Linhas de cobrança com a memória de cálculo. */
export function tabelaCobrancas(linhas, total, { compacta = false } = {}) {
  if (compacta) {
    return `<table class="cob-mini"><tbody>${linhas.map((l) => `<tr><td>${esc(l.descr || l.U_Descr)}<div class="sub">${esc(l.memoria || l.U_Memoria || '')}</div></td>
      <td class="num">${brl(l.total ?? l.U_Total)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="num">${brl(total)}</td></tr></tbody></table>`;
  }
  return `<div class="tbl"><table><thead><tr><th>Cobrança</th><th class="num">Qtd</th><th class="num">Preço</th><th class="num">Total</th></tr></thead><tbody>
    ${linhas.map((l) => `<tr><td class="wrap">${esc(l.descr || l.U_Descr)}<ul class="memo"><li>${esc(l.memoria || l.U_Memoria || '')}</li></ul></td>
      <td class="num">${num(l.qtd ?? l.U_Qtd, Number.isInteger(Number(l.qtd ?? l.U_Qtd)) ? 0 : 2)}</td><td class="num">${brl(l.preco ?? l.U_Preco)}</td><td class="num">${brl(l.total ?? l.U_Total)}</td></tr>`).join('')}
    <tr><td colspan="3" class="right"><b>Total</b></td><td class="num"><b>${brl(total)}</b></td></tr></tbody></table></div>`;
}

/* ---------------- adicionais (escolha com quantidade) ---------------- */
const adicionaisHtml = (cad, sel) => `<div class="ad-grid">${cad.adicionais.filter((a) => a.U_Ativo !== 'N').map((a) => {
  const q = sel[a.Code] || 0;
  return `<label class="ad ${q ? 'on' : ''}"><input type="checkbox" data-ad="${esc(a.Code)}" ${q ? 'checked' : ''} ${a.U_Obrig === 'S' && a.U_Tipo === 'PROT' ? 'title="Obrigatória se nenhuma outra proteção for escolhida"' : ''}>
    <span><b>${esc(a.Name)}</b><span class="sub">${brl(a.U_Valor)} ${a.U_Cobranca === 'DIA' ? 'por diária' : 'por locação'}${Number(a.U_Teto) ? ` · teto ${brl(a.U_Teto)}` : ''}${a.U_Obrig === 'S' ? ' · padrão' : ''}</span></span>
    ${['COND', 'ACES'].includes(a.U_Tipo) ? `<input type="number" min="1" max="9" value="${q || 1}" data-adq="${esc(a.Code)}" class="w60" aria-label="Quantidade">` : ''}</label>`;
}).join('')}</div>`;
const lerAdicionais = (root) => $$('[data-ad]', root).filter((e) => e.checked).map((e) => `${e.dataset.ad}:${$(`[data-adq="${e.dataset.ad}"]`, root)?.value || 1}`).join(';');

/* ---------------- vistoria (checklist + fotos) ---------------- */
async function vistoriaHtml(familia, prefixo, fotos = []) {
  const ck = await get(`/checklist/VEI${qs({ familia })}`);
  const pede = new Set(ck.fotos || []);
  return `<table class="chk"><tbody>${ck.itens.map((it, i) => `<tr><td>${esc(it)}<span data-selo="${esc(it)}">${pede.has(it) ? seloFoto(it, fotos) : ''}</span></td><td style="white-space:nowrap">
    ${['OK', 'NOK', 'NA'].map((v) => `<label><input type="radio" name="${prefixo}${i}" data-vchk="${esc(it)}" value="${v}" ${v === 'OK' ? 'checked' : ''}> ${{ OK: 'OK', NOK: 'Não OK', NA: 'N/A' }[v]}</label>`).join('')}</td>
    <td><input data-vobs="${esc(it)}" placeholder="observação"></td></tr>`).join('')}</tbody></table>`;
}
const lerVistoria = (root) => {
  const r = {};
  $$('[data-vchk]', root).forEach((e) => {
    if (e.checked) r[e.dataset.vchk] = { r: e.value };
  });
  $$('[data-vobs]', root).forEach((e) => {
    if (e.value && r[e.dataset.vobs]) r[e.dataset.vobs].o = e.value;
  });
  return r;
};
/** Caixa de fotos da janela atual. A janela (#modal) é reaproveitada: um só par de ouvintes, que sempre usa a caixa da vez. */
function fotosCampo(fotos, root, id) {
  const desenhar = () => {
    const box = $(`#${id}`, root);
    if (box) {
      box.innerHTML = `${fotos.map((f, i) => `<figure><img src="${f.src}" alt="${esc(f.legenda || `foto ${i + 1}`)}"><figcaption>${f.legenda ? `${esc(f.legenda)} ` : ''}<button type="button" class="mini danger" data-tirafoto="${i}">remover</button></figcaption></figure>`).join('')}
        ${fotos.length < 8 ? '<label class="chk-inline"><input type="file" accept="image/*" capture="environment" data-novafoto style="max-width:220px"></label>' : ''}`;
    }
    $$('[data-selo]', root).forEach((s) => {
      if (s.innerHTML) s.innerHTML = seloFoto(s.dataset.selo, fotos);
    });
  };
  root._caixaFotos = { fotos, desenhar };
  desenhar();
  if (root._ouvindoFotos) return;
  root._ouvindoFotos = true;
  root.addEventListener('change', async (e) => {
    const cx = root._caixaFotos;
    const item = e.target.dataset.fotoitem != null;
    if (!cx || !e.target.files?.[0] || (!item && e.target.dataset.novafoto == null)) return;
    try {
      if (item) await fotoDoItem(e.target, cx.fotos, 8);
      else cx.fotos.push({ src: await reduzirFoto(e.target.files[0]), legenda: '' });
    } catch (err) {
      toast(err.message, 'err');
    }
    cx.desenhar();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tirafoto]');
    const cx = root._caixaFotos;
    if (!b || !cx) return;
    cx.fotos.splice(Number(b.dataset.tirafoto), 1);
    cx.desenhar();
  });
}

/* ---------------- retirada (abre o contrato) ---------------- */
export async function abrirRetirada({ cad, loja, reserva = null, onDone }) {
  const q0 = await get(`/var/quadro${qs({ loja })}`);
  const cats = Object.fromEntries(cad.categorias.map((c) => [c.Code, c]));
  const F = {
    categoria: reserva?.U_Categoria || cad.categorias[0]?.Code, plano: reserva?.U_Plano || 'KML', lojaDev: reserva?.U_LojaDev || loja,
    dtDev: reserva?.U_DtDev || addHoras(agoraLocal(), 72), ad: Object.fromEntries((reserva?.SPS_LRE1Collection || []).map((a) => [a.U_Adicional, a.U_Qtd])),
    condutores: [{ nome: reserva?.U_Nome || '', doc: reserva?.U_Doc || '' }], fotos: [], ativo: '', garantia: 'CAR',
    acordo: reserva?.U_Canal === 'COR' ? (cad.acordos || []).find((a) => a.U_CardCode === reserva.U_CardCode)?.Code || '' : '',
  };
  const acordoAtual = () => (cad.acordos || []).find((a) => a.Code === F.acordo);
  const m = modal('<div class="empty">Carregando…</div>', { largo: true });
  const carros = () => {
    const ordem = Number(cats[F.categoria]?.U_Ordem) || 0;
    return q0.frota.filter((a) => a.U_Status === 'DIS' && a.U_Loja === loja && Number(cats[a.U_CatVar]?.U_Ordem) >= ordem)
      .sort((a, b) => (a.U_CatVar === F.categoria ? -1 : 0) - (b.U_CatVar === F.categoria ? -1 : 0));
  };
  const condHtml = () => F.condutores.map((c, i) => `<fieldset class="cond"><legend>${i ? `Condutor adicional ${i}` : 'Condutor principal'}</legend><div class="grid">
    <div class="span2"><label>Nome</label><input data-c="${i}" data-k="nome" value="${esc(c.nome || '')}"></div><div><label>CPF</label><input data-c="${i}" data-k="doc" value="${esc(c.doc || '')}"></div>
    <div><label>Nascimento</label><input type="date" data-c="${i}" data-k="dtNasc" value="${esc(c.dtNasc || '')}"></div><div><label>CNH nº</label><input data-c="${i}" data-k="cnh" value="${esc(c.cnh || '')}"></div>
    <div><label>Categoria</label><input data-c="${i}" data-k="cnhCat" value="${esc(c.cnhCat || 'B')}" maxlength="2" class="w60"></div>
    <div><label>Validade da CNH</label><input type="date" data-c="${i}" data-k="cnhVal" value="${esc(c.cnhVal || '')}"></div><div><label>1ª habilitação</label><input type="date" data-c="${i}" data-k="cnhPrim" value="${esc(c.cnhPrim || '')}"></div>
    </div>${i ? `<button type="button" class="mini danger" data-tiracond="${i}">Remover</button>` : ''}</fieldset>`).join('');
  const lerCond = () => $$('[data-c]', m).forEach((e) => (F.condutores[Number(e.dataset.c)][e.dataset.k] = e.value));

  const desenhar = async () => {
    const lista = carros();
    if (!lista.some((a) => a.Code === F.ativo)) F.ativo = lista[0]?.Code || '';
    const car = lista.find((a) => a.Code === F.ativo);
    m.innerHTML = `<h2>Retirada — ${esc(cad.lojas.find((l) => l.Code === loja)?.Name || loja)}${reserva ? ` · reserva ${reserva.DocNum}` : ' · sem reserva'}</h2>
    <div class="ret-grid"><div>
      <h3>Cliente</h3>${(cad.acordos || []).some((a) => a.U_Ativo !== 'N') ? `<div class="grid"><div class="span2"><label>Acordo corporativo</label><select id="rAcordo"><option value="">Nenhum — cliente pessoa física ou empresa avulsa</option>
        ${cad.acordos.filter((a) => a.U_Ativo !== 'N').map((a) => `<option value="${esc(a.Code)}" ${F.acordo === a.Code ? 'selected' : ''}>${esc(a.Name)}</option>`).join('')}</select></div></div>` : ''}
      ${acordoAtual() ? `<p class="msg ok">Cliente: <b>${esc(acordoAtual().Name)}</b> (${esc(acordoAtual().U_CardCode)}). Preço da tabela do acordo; ${acordoAtual().U_Faturamento === 'MEN' ? 'sem cobrança no balcão: entra na fatura mensal da empresa' : 'pago no balcão'}. Informe abaixo o funcionário que vai dirigir.</p>` : `<div class="grid">
        <div class="span2"><label>Nome</label><input id="rNome" value="${esc(reserva?.U_Nome || '')}"></div><div><label>CPF ou CNPJ</label><input id="rDoc" value="${esc(reserva?.U_Doc || '')}"></div>
        <div><label>Nascimento</label><input type="date" id="rNasc"></div><div><label>E-mail</label><input id="rMail" type="email" value="${esc(reserva?.U_Email || '')}"></div>
        <div><label>Telefone</label><input id="rFone" value="${esc(reserva?.U_Fone || '')}"></div></div>`}
      <h3>Locação</h3><div class="grid">
        <div><label>Categoria</label><select id="rCat" ${reserva ? 'disabled' : ''}>${cad.categorias.map((c) => `<option value="${esc(c.Code)}" ${c.Code === F.categoria ? 'selected' : ''}>${esc(c.Name)}</option>`).join('')}</select></div>
        <div><label>Plano de km</label><select id="rPlano">${Object.entries(PLANOS).map(([k, t]) => `<option value="${k}" ${F.plano === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div><label>Devolução prevista</label><input type="datetime-local" id="rDev" value="${esc(F.dtDev)}"></div>
        <div><label>Loja de devolução</label>${lojaSelect(cad.lojas, F.lojaDev, 'rLojaDev')}</div></div>
      <h3>Proteções e adicionais</h3>${adicionaisHtml(cad, F.ad)}
      <h3>Condutores</h3>${condHtml()}<button type="button" class="mini" data-a="addcond">+ Condutor adicional</button>
      <h3>Carro</h3><div class="grid">
        <div class="span2"><label>Carro no pátio</label><select id="rAtivo">${lista.map((a) => `<option value="${esc(a.Code)}" ${a.Code === F.ativo ? 'selected' : ''}>${esc(a.U_Placa)} — ${esc(a.Name)}${a.U_CatVar !== F.categoria ? ` (upgrade: ${esc(cats[a.U_CatVar]?.Name)})` : ''}</option>`).join('') || '<option value="">Nenhum carro liberado desta categoria ou acima</option>'}</select></div>
        <div><label>Hodômetro</label><input value="${car ? num(car.U_Medidor, 0) : ''}" disabled></div><div><label>Combustível</label><select id="rComb">${tanqueOpts(8)}</select></div></div>
      <h3>Vistoria de saída</h3><div id="rVist">${car ? await vistoriaHtml(car.U_Familia, 'rv', F.fotos) : '<p class="sub">Escolha o carro.</p>'}</div>
      <h3>Fotos</h3><div class="fotos" id="rFotos"></div>
      <h3>Garantia</h3>${acordoAtual() && acordoAtual().U_Garantia !== 'S' ? '<p class="sub">Dispensada pelo acordo corporativo: a empresa responde pelo contrato.</p>' : `<div class="grid">
        <div><label>Forma</label><select id="rGar"><option value="CAR" ${F.garantia === 'CAR' ? 'selected' : ''}>Cartão de crédito (pré-autorização)</option><option value="PIX" ${F.garantia === 'PIX' ? 'selected' : ''}>PIX (caução)</option></select></div>
        ${F.garantia === 'CAR' ? '<div><label>Bandeira</label><select id="rBand"><option>Visa</option><option>Mastercard</option><option>Elo</option><option>Amex</option></select></div><div><label>4 últimos dígitos</label><input id="rFinal" maxlength="4" inputmode="numeric" placeholder="4242" class="w80"></div>' : ''}
      </div><p class="sub">O número do cartão é digitado na maquininha do gateway; o Áster guarda só a transação. Gateway em definição: nesta demonstração a pré-autorização é simulada (final 0000 simula recusa).</p>`}
      <h3>Assinatura do cliente</h3><canvas class="sig" id="rSig" width="1040" height="320"></canvas>
    </div>
    <aside class="ret-resumo"><h3>Resumo</h3><div id="rCot"><div class="sub">Calculando…</div></div></aside></div>
    <div id="rMsg"></div>
    <div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Abrir contrato e entregar o carro</button></div>`;
    fotosCampo(F.fotos, m, 'rFotos');
    F.pad = padAssinatura($('#rSig', m));
    cotar();
  };
  const cotar = debounce(async () => {
    if (!$('#rCot', m)) return; // janela já fechada
    try {
      const c = await post('/var/cotacao', { categoria: F.categoria, plano: F.plano, lojaRet: loja, lojaDev: F.lojaDev, dtRet: agoraLocal(), dtDev: F.dtDev,
        adicionais: lerAdicionais(m), canal: reserva?.U_Canal || 'BAL', acordo: F.acordo });
      if (!$('#rCot', m)) return;
      $('#rCot', m).innerHTML = `<p class="sub">${esc(c.tabela.Name)} · ${c.dias} diária(s)${c.horasExtras ? ` + ${c.horasExtras} h` : ''}</p>${tabelaCobrancas(c.linhas, c.total, { compacta: true })}
        <p>Garantia: <b>${c.acordo && c.acordo.U_Garantia !== 'S' ? 'dispensada pelo acordo' : brl(c.garantia)}</b></p>${reserva ? `<p class="sub">Previsto na reserva: ${brl(reserva.U_ValorPrev)}</p>` : ''}`;
    } catch (e) {
      if ($('#rCot', m)) $('#rCot', m).innerHTML = `<div class="msg err">${esc(e.message)}</div>`;
    }
  }, 250);
  await desenhar();
  m.onchange = async (e) => {
    const id = e.target.id;
    if (id === 'rCat' || id === 'rAtivo' || id === 'rGar' || id === 'rAcordo') {
      lerCond();
      F.categoria = $('#rCat', m).value;
      F.ativo = $('#rAtivo', m).value;
      F.garantia = $('#rGar', m)?.value || F.garantia;
      if (id === 'rAcordo') F.acordo = e.target.value;
      F.ad = Object.fromEntries(lerAdicionais(m).split(';').filter(Boolean).map((x) => x.split(':')));
      return desenhar();
    }
    if (id === 'rPlano') F.plano = e.target.value;
    if (id === 'rDev') F.dtDev = e.target.value;
    if (id === 'rLojaDev') F.lojaDev = e.target.value;
    if (e.target.dataset.ad != null) e.target.closest('.ad').classList.toggle('on', e.target.checked);
    cotar();
  };
  m.oninput = (e) => {
    if (e.target.dataset.adq != null) cotar();
  };
  m.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'addcond') {
      lerCond();
      F.condutores.push({ cnhCat: 'B' });
      F.ad = Object.fromEntries(lerAdicionais(m).split(';').filter(Boolean).map((x) => x.split(':')));
      if (!F.ad['COND-ADIC']) F.ad['COND-ADIC'] = F.condutores.length - 1;
      return desenhar();
    }
    if (b.dataset.tiracond) {
      lerCond();
      F.condutores.splice(Number(b.dataset.tiracond), 1);
      return desenhar();
    }
    if (b.dataset.x === '0') return closeModal();
    if (b.dataset.x !== '1') return;
    lerCond();
    const principal = F.condutores[0];
    const body = {
      reserva: reserva?.DocEntry, categoria: F.categoria, plano: F.plano, lojaRet: loja, lojaDev: F.lojaDev, dtDevPrev: F.dtDev, canal: reserva?.U_Canal || 'BAL', acordo: F.acordo,
      adicionais: lerAdicionais(m), ativo: $('#rAtivo', m).value, combRet: Number($('#rComb', m).value),
      cliente: F.acordo ? undefined : { nome: $('#rNome', m).value || principal.nome, doc: $('#rDoc', m).value, dtNasc: $('#rNasc', m).value, email: $('#rMail', m).value, fone: $('#rFone', m).value },
      condutores: F.condutores, checklist: lerVistoria($('#rVist', m)), fotos: F.fotos, assinatura: F.pad?.valor() || '',
      garantia: { forma: F.garantia, cartao: F.garantia === 'CAR' ? { bandeira: $('#rBand', m)?.value, final: $('#rFinal', m)?.value } : undefined },
    };
    try {
      const r = await post('/var/contratos', body);
      closeModal();
      toast(`Contrato ${r.DocNum} aberto: ${r.U_Placa} entregue.`);
      onDone?.(r);
    } catch (err) {
      msg('#rMsg', 'err', err.message);
    }
  };
}

/* ---------------- devolução ---------------- */
export async function abrirDevolucao({ cad, id, loja, onDone }) {
  const r = await get(`/var/contratos/${id}`);
  const F = { fotos: [], avarias: [] };
  const m = modal('', { largo: true });
  const avHtml = () => F.avarias.map((a, i) => `<div class="inline-form"><input data-av="${i}" data-k="descr" value="${esc(a.descr)}" placeholder="Peça e dano (ex.: para-choque traseiro riscado)">
    <input type="number" min="0" step="0.01" data-av="${i}" data-k="valor" value="${esc(a.valor)}" class="w110" placeholder="R$"><button type="button" class="mini danger" data-tiraav="${i}">×</button></div>`).join('');
  m.innerHTML = `<h2>Devolução — contrato ${r.DocNum} · ${esc(r.U_Placa)}</h2>
    <p class="sub">${esc(r.U_CardName)} · retirado em ${fmtDT(r.U_DtRet)} na loja ${esc(r.U_LojaRet)} · previsto ${fmtDT(r.U_DtDevPrev)} em ${esc(r.U_LojaDevPrev)}
      · saiu com ${num(r.U_KmRet, 0)} km e tanque ${TANQUE[r.U_CombRet]}</p>
    <div class="grid"><div><label>Loja de devolução</label>${lojaSelect(cad.lojas, loja || r.U_LojaDevPrev, 'dLoja')}</div>
      <div><label>Data e hora</label><input type="datetime-local" id="dDt" value="${agoraLocal()}"></div>
      <div><label>Hodômetro (km)</label><input type="number" id="dKm" min="${r.U_KmRet}" placeholder="${num(r.U_KmRet, 0)}"></div>
      <div><label>Combustível</label><select id="dComb">${tanqueOpts(8)}</select></div></div>
    <h3>Vistoria de chegada</h3><div id="dVist">${await vistoriaHtml(r.familia, 'dv', F.fotos)}</div>
    <h3>Avarias novas</h3><p class="sub">Compare com as fotos da saída. A cobrança fica limitada à franquia da proteção contratada.</p><div id="dAv">${avHtml()}</div>
    <button type="button" class="mini" data-a="addav">+ Avaria</button>
    <h3>Fotos</h3><div class="fotos" id="dFotos"></div>
    ${JSON.parse(r.U_FotosRet || '[]').length ? `<h3>Fotos da saída</h3><div class="fotos">${JSON.parse(r.U_FotosRet).map((f) => `<figure><img src="${f.src}" alt="saída"></figure>`).join('')}</div>` : ''}
    <div id="dMsg"></div><div class="dlg-actions"><button type="button" data-x="0">Cancelar</button><button type="button" class="primary" data-x="1">Registrar devolução e calcular</button></div>`;
  fotosCampo(F.fotos, m, 'dFotos');
  const lerAv = () => $$('[data-av]', m).forEach((e) => (F.avarias[Number(e.dataset.av)][e.dataset.k] = e.value));
  m.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'addav') {
      lerAv();
      F.avarias.push({ descr: '', valor: '' });
      $('#dAv', m).innerHTML = avHtml();
      return;
    }
    if (b.dataset.tiraav) {
      lerAv();
      F.avarias.splice(Number(b.dataset.tiraav), 1);
      $('#dAv', m).innerHTML = avHtml();
      return;
    }
    if (b.dataset.x === '0') return closeModal();
    if (b.dataset.x !== '1') return;
    lerAv();
    try {
      await post(`/var/contratos/${id}/devolver`, { loja: $('#dLoja', m).value, dtDev: $('#dDt', m).value, km: $('#dKm', m).value, combDev: Number($('#dComb', m).value),
        checklist: lerVistoria($('#dVist', m)), fotos: F.fotos, avarias: F.avarias });
      closeModal();
      toast('Devolução registrada. Confira e feche o contrato.');
      abrirFechamento({ id, onDone });
    } catch (err) {
      msg('#dMsg', 'err', err.message);
    }
  };
}

/* ---------------- fechamento ---------------- */
export async function abrirFechamento({ id, onDone }) {
  const r = await get(`/var/contratos/${id}`);
  const total = r.SPS_LRA2Collection.reduce((s, l) => s + Number(l.U_Total), 0);
  const m = modal(`<h2>Fechamento — contrato ${r.DocNum} · ${esc(r.U_Placa)}</h2>
    <p class="sub">${esc(r.U_CardName)} · ${fmtDT(r.U_DtRet)} (${esc(r.U_LojaRet)}) até ${fmtDT(r.U_DtDev)} (${esc(r.U_LojaDev)}) · ${num(r.U_KmDev - r.U_KmRet, 0)} km rodados</p>
    ${tabelaCobrancas(r.SPS_LRA2Collection, total)}
    <div class="grid"><div><label>Desconto (%)</label><input type="number" id="fDesc" min="0" max="100" step="0.5" value="0"></div>
      <div class="span2"><label>Motivo do desconto</label><input id="fMot" maxlength="200"></div></div>
    <p id="fFinal"><b>${r.U_Acordo ? 'Total' : 'A cobrar'}: ${brl(total)}</b> · ${r.U_Acordo ? `acordo corporativo: sem cobrança no balcão, entra na fatura mensal da empresa${r.U_Garantia !== 'ACO' ? ' e a garantia é liberada' : ''}` : r.U_Garantia === 'CAR' ? `captura no cartão pré-autorizado (garantia de ${brl(r.U_GarValor)})` : `caução PIX de ${brl(r.U_GarValor)}: a diferença é cobrada ou devolvida`}</p>
    <div id="fMsg"></div><div class="dlg-actions"><button type="button" data-x="0">Fechar depois</button><button type="button" class="primary" data-x="1">Cobrar e fechar</button></div>`, { largo: true });
  m.oninput = (e) => {
    if (e.target.id === 'fDesc') {
      const v = total * (1 - (Number(e.target.value) || 0) / 100);
      $('#fFinal b', m).textContent = `${r.U_Acordo ? 'Total' : 'A cobrar'}: ${brl(v)}`;
    }
  };
  m.onclick = async (e) => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === '0') {
      closeModal();
      return onDone?.();
    }
    try {
      const f = await post(`/var/contratos/${id}/fechar`, { descontoPct: $('#fDesc', m).value, motivo: $('#fMot', m).value });
      closeModal();
      toast(f.aviso ? `Contrato ${f.DocNum} fechado. ${f.aviso}` : `Contrato ${f.DocNum} fechado: ${brl(f.U_Total)}${f.U_DocNumB1 ? ` · nota nº ${f.U_DocNumB1} no SAP B1` : ''}.`);
      if (f.avisoB1) toast(f.avisoB1, 'err');
      onDone?.();
    } catch (err) {
      msg('#fMsg', 'err', err.message);
    }
  };
}

/* ---------------- detalhe ---------------- */
export async function verContrato({ id }) {
  const r = await get(`/var/contratos/${id}`);
  const fotos = (k) => JSON.parse(r[k] || '[]');
  const chk = (k) => Object.entries(JSON.parse(r[k] || '{}')).filter(([, v]) => v.r !== 'OK');
  const m = modal(`<h2>Contrato de varejo ${r.DocNum} — ${esc(r.U_Placa)}</h2>
    <div class="row" style="margin-bottom:10px"><span class="badge ${COR_RAC[r.U_Status]}">${STATUS_RAC[r.U_Status]}</span>${r.atrasado ? ' <span class="badge p-URG">atrasado</span>' : ''}
      ${r.U_DocNumB1 ? `<span class="chip">${r.U_DocType === 'RAS' ? 'Esboço' : 'Nota'} nº ${r.U_DocNumB1} no SAP B1</span>` : ''}</div>
    <div class="head-info"><div><b>Cliente</b>${esc(r.U_CardName)} (${esc(r.U_CardCode)})</div><div><b>Carro</b>${esc(r.U_Ativo)} · ${esc(r.U_Placa)}</div>
      <div><b>Retirada</b>${fmtDT(r.U_DtRet)} · ${esc(r.U_LojaRet)}</div><div><b>Devolução</b>${r.U_DtDev ? `${fmtDT(r.U_DtDev)} · ${esc(r.U_LojaDev)}` : `prevista ${fmtDT(r.U_DtDevPrev)} · ${esc(r.U_LojaDevPrev)}`}</div>
      <div><b>Plano</b>${PLANOS[r.U_Plano]} · tabela ${esc(r.U_Tarifa)}</div><div><b>Km</b>${num(r.U_KmRet, 0)}${r.U_KmDev ? ` → ${num(r.U_KmDev, 0)}` : ''}</div>
      <div><b>Garantia</b>${r.U_Garantia === 'ACO' ? 'Dispensada (acordo)' : `${r.U_Garantia === 'CAR' ? 'Cartão' : 'PIX'} · ${brl(r.U_GarValor)}`}</div>${r.U_Acordo ? `<div><b>Acordo</b>${esc(r.U_Acordo)}${r.U_DocType === 'MEN' ? (r.U_DocNumB1 ? ` · fatura mensal nº ${r.U_DocNumB1}` : ' · aguardando fatura mensal') : ''}</div>` : ''}<div><b>Condutores</b>${r.SPS_LRA1Collection.map((c) => esc(c.U_Nome)).join(', ')}</div></div>
    ${r.SPS_LRA2Collection.length ? `<h3>Cobranças</h3>${tabelaCobrancas(r.SPS_LRA2Collection, r.U_Total)}${Number(r.U_Desconto) ? `<p class="sub">Desconto: ${brl(r.U_Desconto)} · ${esc(r.U_Obs)}</p>` : ''}` : ''}
    <h3>Pagamentos</h3><div class="tbl"><table><thead><tr><th>Data</th><th>Forma</th><th>Movimento</th><th class="num">Valor</th><th>Transação</th></tr></thead><tbody>
    ${r.SPS_LRA3Collection.map((p) => `<tr><td>${fmtDT(p.U_Data)}</td><td>${p.U_Forma === 'CAR' ? 'Cartão' : 'PIX'}</td><td>${esc({ PREAUT: 'Pré-autorização', CAPT: 'Captura', CAUCAO: 'Caução', PAG: 'Pagamento', DEVCAU: 'Devolução de caução', CANC: 'Pré-autorização liberada' }[p.U_Tipo] || p.U_Tipo)}</td>
      <td class="num">${brl(p.U_Valor)}</td><td><code>${esc(p.U_TransId)}</code></td></tr>`).join('')}</tbody></table></div>
    ${chk('U_ChkRet').length || chk('U_ChkDev').length ? `<h3>Vistoria: itens com observação</h3><ul>${[...chk('U_ChkRet').map(([k, v]) => `<li>Saída — ${esc(k)}: ${esc(v.r)} ${esc(v.o || '')}</li>`), ...chk('U_ChkDev').map(([k, v]) => `<li>Chegada — ${esc(k)}: ${esc(v.r)} ${esc(v.o || '')}</li>`)].join('')}</ul>` : ''}
    ${fotos('U_FotosRet').length || fotos('U_FotosDev').length ? `<h3>Fotos</h3><div class="fotos">${[...fotos('U_FotosRet'), ...fotos('U_FotosDev')].map((f) => `<figure><img src="${f.src}" alt="vistoria"></figure>`).join('')}</div>` : ''}
    ${r.U_Assinatura ? `<h3>Assinatura</h3><img src="${r.U_Assinatura}" alt="assinatura" style="max-width:320px;border:1px solid var(--line)">` : ''}
    <div class="dlg-actions"><button type="button" data-x>Fechar</button></div>`, { largo: true });
  m.onclick = (e) => e.target.closest('[data-x]') && closeModal();
}

export { acao };
