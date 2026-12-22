// Movimentação: entrega, devolução, substituição e manutenção, com checklist e assinatura.
// Cada envio leva uma chave de idempotência: clicar duas vezes não grava duas movimentações.
import { $, $$, esc, num, fmtD, UN, DOM, options, toast, msg, uuid, hoje, confirmar, acao } from '../util.js';
import { get, post, qs } from '../api.js';
import { S } from '../state.js';
import { imprimirTermo } from '../print.js';
import { reduzirFoto, seloFoto, fotoDoItem } from '../campo.js';

const LN = 'SPS_LCT1Collection';
const COMBUST = ['', 'Vazio', '1/4', '1/2', '3/4', 'Cheio'];
let F; // formulário
let ctx;

const novoForm = (p = {}) => ({ tipo: p.tipo || 'ENT', ctr: p.ctr || '', linha: p.linha || '', ativo: '', ativoNovo: '', data: hoje(), leitura: '', leituraNovo: '',
  combustivel: '', destino: 'DIS', checklist: {}, avarias: '', responsavel: '', documento: '', assinatura: '', abrirOS: false, fotos: [], key: uuid() });

export async function render(root, params, c) {
  ctx = c;
  if (!F || params.ctr || params.tipo) F = novoForm(params);
  const [ativos, suspensos] = await Promise.all([get('/contracts?status=ATV&size=200'), get('/contracts?status=SUS&size=200')]);
  const contratos = [...ativos.items, ...suspensos.items];
  const precisa = F.tipo === 'ENT' ? 'PEN' : 'LOC';
  const candidatos = contratos.filter((x) => (F.tipo !== 'ENT' || x.U_Status === 'ATV') && (x[LN] || []).some((l) => l.U_StatusL === precisa));
  const ctr = candidatos.find((x) => String(x.DocEntry) === String(F.ctr));
  const linhas = ctr ? ctr[LN].filter((l) => l.U_StatusL === precisa) : [];
  const linha = linhas.find((l) => String(l.LineId) === String(F.linha));
  let ativo = null;
  let opcoes = [];
  if (linha?.U_Ativo) ativo = await get(`/assets/${encodeURIComponent(linha.U_Ativo)}`);
  if (linha && (F.tipo === 'SUB' || (F.tipo === 'ENT' && !linha.U_Ativo))) {
    const av = await get(`/assets/availability${qs({ ini: F.data, fim: F.data, familia: linha.U_Familia })}`);
    opcoes = av.filter((a) => a.status === 'DIS');
    if (F.tipo === 'ENT') ativo = F.ativo ? await get(`/assets/${encodeURIComponent(F.ativo)}`).catch(() => null) : null;
  }
  const pedeChecklist = ['ENT', 'DEV', 'SUB'].includes(F.tipo);
  const ck = ativo && pedeChecklist ? await get(`/checklist/${ativo.U_Tipo}${qs({ familia: ativo.U_Familia || '' })}`) : { itens: [], fotos: [] };
  const itens = ck.itens;
  const pedeFoto = new Set(ck.fotos || []);
  const hist = await get('/movements?size=15');

  root.innerHTML = `<div class="card"><h2>Registrar movimentação</h2><div class="grid">
    <div><label>Tipo</label><select data-m="tipo">${options(DOM.tipoMov, F.tipo)}</select></div>
    <div class="span2"><label>Contrato</label><select data-m="ctr"><option value="">Selecione…</option>${candidatos.map((x) => `<option value="${x.DocEntry}" ${String(x.DocEntry) === String(F.ctr) ? 'selected' : ''}>${x.DocNum} — ${esc(x.U_CardName)}</option>`).join('')}</select></div>
    <div class="span2"><label>Item do contrato</label><select data-m="linha"><option value="">Selecione…</option>${linhas.map((l) => `<option value="${l.LineId}" ${String(l.LineId) === String(F.linha) ? 'selected' : ''}>${esc(l.U_Ativo || `Família ${l.U_Familia}`)} — ${esc(l.U_AtvDesc || '')}</option>`).join('')}</select></div>
    <div><label>Data</label><input type="date" data-m="data" value="${esc(F.data)}"></div>
    ${F.tipo === 'ENT' && linha && !linha.U_Ativo ? `<div class="span2"><label>Equipamento a entregar (família ${esc(linha.U_Familia)})</label><select data-m="ativo"><option value="">Selecione…</option>${opcoes.map((a) => `<option value="${esc(a.Code)}" ${a.Code === F.ativo ? 'selected' : ''}>${esc(a.Code)} — ${esc(a.Name)}${a.U_Placa ? ` · ${esc(a.U_Placa)}` : ''}</option>`).join('')}</select></div>` : ''}
  </div>
  ${ativo ? `<div class="msg info">${esc(ativo.Code)} · ${esc(ativo.Name)}${ativo.U_Placa ? ` · placa ${esc(ativo.U_Placa)}` : ''}${ativo.U_Serie ? ` · série ${esc(ativo.U_Serie)}` : ''} · última leitura ${num(ativo.U_Medidor, 1)} ${UN(ativo.U_Tipo)}</div>
  <div class="grid">
    <div><label>${ativo.U_Tipo === 'VEI' ? 'Hodômetro (km)' : 'Horímetro (h)'}</label><input type="number" min="0" step="0.1" inputmode="decimal" data-m="leitura" value="${esc(F.leitura)}" placeholder="${esc(ativo.U_Medidor ?? '')}"></div>
    <div><label>Combustível</label><select data-m="combustivel">${COMBUST.map((v) => `<option ${F.combustivel === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    ${['DEV', 'SUB'].includes(F.tipo) ? `<div><label>O equipamento devolvido vai para</label><select data-m="destino">${options({ DIS: 'Disponível', MAN: 'Manutenção' }, F.destino)}</select></div>` : ''}
    ${F.tipo === 'SUB' ? `<div class="span2"><label>Equipamento substituto</label><select data-m="ativoNovo"><option value="">Selecione…</option>${opcoes.map((a) => `<option value="${esc(a.Code)}" ${a.Code === F.ativoNovo ? 'selected' : ''}>${esc(a.Code)} — ${esc(a.Name)}</option>`).join('')}</select></div>
      <div><label>Leitura do substituto</label><input type="number" min="0" step="0.1" data-m="leituraNovo" value="${esc(F.leituraNovo)}"></div>` : ''}
  </div>
  ${pedeChecklist ? `<h3>Checklist <span class="sub">${esc(ck.checklist || '')}</span></h3><table class="chk"><tbody>${itens.map((it, i) => `<tr><td>${esc(it)}${pedeFoto.has(it) ? seloFoto(it, F.fotos) : ''}</td><td style="white-space:nowrap">
    ${['OK', 'NOK', 'NA'].map((o) => `<label><input type="radio" name="chk${i}" data-chk="${esc(it)}" value="${o}" ${F.checklist[it]?.r === o ? 'checked' : ''}> ${{ OK: 'OK', NOK: 'Não OK', NA: 'N/A' }[o]}</label>`).join('')}</td>
    <td><input data-chko="${esc(it)}" value="${esc(F.checklist[it]?.o || '')}" placeholder="observação"></td></tr>`).join('')}</tbody></table>` : ''}
  <div class="grid" style="margin-top:10px">
    <div class="span2"><label>${F.tipo === 'MAN' ? 'Motivo da manutenção' : 'Avarias / observações'}</label><textarea data-m="avarias">${esc(F.avarias)}</textarea></div>
    ${pedeChecklist ? `<div><label>Responsável do cliente</label><input data-m="responsavel" value="${esc(F.responsavel)}"></div>
    <div><label>Documento (CPF/RG)</label><input data-m="documento" value="${esc(F.documento)}"></div>` : ''}
    ${['DEV', 'SUB'].includes(F.tipo) ? `<div class="span2"><label class="chk-inline"><input type="checkbox" id="abrirOS" ${F.abrirOS ? 'checked' : ''}> Abrir OS de reparo da avaria
      (pós-venda avalia e, se for mau uso, cobra do cliente com orçamento aprovado)</label></div>` : ''}
  </div>
  <h3>Fotos do equipamento <span class="sub">(até 6 — laterais, painel/horímetro, avarias; ficam no termo)</span></h3>
  <div class="fotos">${F.fotos.map((f, n) => `<figure><img src="${f.src}" alt="${esc(f.legenda || `foto ${n + 1}`)}">
    <figcaption><input data-fl="${n}" value="${esc(f.legenda || '')}" placeholder="legenda"><button type="button" class="mini danger" data-delfoto="${n}">×</button></figcaption></figure>`).join('')}
    ${F.fotos.length < 6 ? '<label class="chk-inline" style="align-self:center"><input type="file" accept="image/*" capture="environment" id="movFoto" style="max-width:240px"></label>' : ''}</div>
  ${pedeChecklist ? `<h3>Assinatura do responsável</h3><canvas class="sig" id="sig" width="1040" height="320"></canvas>
    <div class="row"><button type="button" class="mini" data-a="limpar">Limpar assinatura</button></div>` : ''}
  <div id="movMsg"></div>
  <div class="row" style="margin-top:12px"><span class="spacer"></span><button type="button" data-a="reset">Limpar</button>
    <button type="button" class="primary" data-a="registrar">Registrar ${esc(DOM.tipoMov[F.tipo].toLowerCase())}</button></div>`
    : `<p class="sub" style="margin-top:12px">${candidatos.length ? 'Escolha o contrato e o item.' : 'Nenhum contrato com itens para este tipo de movimentação.'}</p>`}
  </div>
  <div class="card"><h2>Últimas movimentações</h2><div class="tbl"><table><thead><tr><th>Nº</th><th>Data</th><th>Tipo</th><th>Cliente</th><th>Equipamento</th><th class="num">Leitura</th><th>Usuário</th><th>SAP B1</th><th></th></tr></thead><tbody>
  ${hist.items.map((m) => `<tr><td>${m.DocNum}</td><td>${fmtD(m.U_Data)}</td><td>${esc(DOM.tipoMov[m.U_Tipo] || m.U_Tipo)}</td><td>${esc(m.U_CardName)}</td>
    <td>${esc(m.U_Ativo)}${m.U_AtivoNovo ? ` → ${esc(m.U_AtivoNovo)}` : ''}</td><td class="num">${num(m.U_Medidor, 1)}</td><td>${esc(m.U_Usuario || '')}</td><td>${m.U_DocNumB1 ? `${esc({ ENTREGA: 'Remessa', DEVOLUCAO: 'Retorno', TRANSF: 'Transf.' }[m.U_DocTipo] || String(m.U_DocTipo || '').replace(/ENTREGA/g, 'Remessa').replace(/DEVOLUCAO/g, 'Retorno'))} ${m.U_DocNumB1}` : '—'}</td>
    <td class="right"><button type="button" class="mini" data-termo="${m.DocEntry}">Termo</button></td></tr>`).join('') || '<tr><td colspan="9" class="empty">Nenhuma.</td></tr>'}
  </tbody></table></div></div>`;

  assinatura(root);
  root.onchange = async (ev) => {
    if (ev.target.dataset.fotoitem != null && ev.target.files?.[0]) {
      ler(root);
      try {
        await fotoDoItem(ev.target, F.fotos, 6);
      } catch (e) {
        toast(e.message, 'err');
      }
      return render(root, {}, ctx);
    }
    if (ev.target.id === 'movFoto' && ev.target.files?.[0]) {
      ler(root);
      try {
        F.fotos.push({ src: await reduzirFoto(ev.target.files[0]), legenda: '' });
      } catch (e) {
        toast(e.message, 'err');
      }
      return render(root, {}, ctx);
    }
    const k = ev.target.dataset.m;
    if (!k) return;
    ler(root);
    if (k === 'tipo') Object.assign(F, { ctr: '', linha: '', ativo: '', ativoNovo: '', checklist: {} });
    if (k === 'ctr') Object.assign(F, { linha: '', ativo: '', checklist: {} });
    if (k === 'linha') Object.assign(F, { ativo: '', ativoNovo: '', checklist: {} });
    if (['tipo', 'ctr', 'linha', 'ativo', 'data'].includes(k)) render(root, {}, ctx);
  };
  root.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.a === 'limpar') {
      const cv = $('#sig', root);
      cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
      cv.dataset.dirty = '';
      F.assinatura = '';
    }
    if (b.dataset.delfoto) {
      ler(root);
      F.fotos.splice(Number(b.dataset.delfoto), 1);
      return render(root, {}, ctx);
    }
    if (b.dataset.a === 'reset') {
      F = novoForm();
      render(root, {}, ctx);
    }
    if (b.dataset.a === 'registrar') registrar(root);
    if (b.dataset.termo) termo(b.dataset.termo);
  };
}

function ler(root) {
  $$('[data-m]', root).forEach((e) => (F[e.dataset.m] = e.value));
  $$('[data-fl]', root).forEach((e) => (F.fotos[Number(e.dataset.fl)].legenda = e.value));
  if ($('#abrirOS', root)) F.abrirOS = $('#abrirOS', root).checked;
  $$('[data-chk]', root).forEach((e) => {
    if (e.checked) F.checklist[e.dataset.chk] = { ...(F.checklist[e.dataset.chk] || {}), r: e.value };
  });
  $$('[data-chko]', root).forEach((e) => {
    if (e.value || F.checklist[e.dataset.chko]) F.checklist[e.dataset.chko] = { ...(F.checklist[e.dataset.chko] || {}), o: e.value };
  });
  const cv = $('#sig', root);
  if (cv?.dataset.dirty === '1') F.assinatura = cv.toDataURL('image/png');
}

function assinatura(root) {
  const cv = $('#sig', root);
  if (!cv) return;
  const g = cv.getContext('2d');
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.strokeStyle = '#1d3557';
  if (F.assinatura) {
    const img = new Image();
    img.onload = () => g.drawImage(img, 0, 0);
    img.src = F.assinatura;
    cv.dataset.dirty = '1';
  }
  let desenhando = false;
  const pos = (e) => {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height];
  };
  cv.onpointerdown = (e) => {
    desenhando = true;
    cv.setPointerCapture(e.pointerId);
    g.beginPath();
    g.moveTo(...pos(e));
  };
  cv.onpointermove = (e) => {
    if (!desenhando) return;
    g.lineTo(...pos(e));
    g.stroke();
    cv.dataset.dirty = '1';
  };
  cv.onpointerup = cv.onpointercancel = () => (desenhando = false);
}

async function registrar(root) {
  ler(root);
  const body = { tipo: F.tipo, contrato: Number(F.ctr), linha: Number(F.linha), ativo: F.ativo, ativoNovo: F.ativoNovo, data: F.data, leitura: F.leitura,
    leituraNovo: F.leituraNovo, combustivel: F.combustivel, destino: F.destino, checklist: F.checklist, avarias: F.avarias, responsavel: F.responsavel,
    documento: F.documento, assinatura: F.assinatura, abrirOS: F.abrirOS, fotos: F.fotos };
  const temAvaria = Object.values(F.checklist).some((v) => v.r === 'NOK');
  if (['DEV', 'SUB'].includes(F.tipo) && temAvaria && !F.abrirOS) {
    body.abrirOS = await confirmar({ titulo: 'Itens com avaria', texto: 'O checklist tem itens "Não OK". Deseja abrir uma OS de reparo para o pós-venda avaliar e, se for o caso, cobrar o cliente?', ok: 'Abrir OS de reparo' });
  }
  try {
    const r = await post('/movements', body, { 'Idempotency-Key': F.key });
    const doc = r.integracao?.documentos?.map((d) => `${{ ENTREGA: 'NF de remessa', DEVOLUCAO: 'NF de retorno', TRANSF: 'Transferência' }[d.tipo] || d.tipo} nº ${d.docNum}`).join(' e ');
    toast(`${DOM.tipoMov[F.tipo]} registrada (nº ${r.DocNum}).${doc ? ` SAP B1: ${doc}.` : ''}${r.os ? ` OS de reparo ${r.os.DocNum} aberta.` : ''}`);
    if (r.integracao && !r.integracao.ok) toast(`Movimentação registrada, mas o documento no SAP B1 falhou: ${r.integracao.erro} Veja em Integração SAP B1 › Monitor.`, 'err');
    if (r.avisoOS) toast(r.avisoOS, 'err');
    F = novoForm();
    await render(root, {}, ctx);
    if (['ENT', 'DEV', 'SUB'].includes(r.tipo) && (await confirmar({ titulo: 'Imprimir termo', texto: 'Deseja imprimir o termo para assinatura física ou arquivo?', ok: 'Imprimir' }))) termo(r.DocEntry);
  } catch (e) {
    msg('#movMsg', 'err', e.message);
  }
}

async function termo(id) {
  await acao(async () => {
    const m = await get(`/movements/${id}`);
    const [c, at, nv] = await Promise.all([get(`/contracts/${m.U_CtrEntry}`).catch(() => null), get(`/assets/${encodeURIComponent(m.U_Ativo)}`).catch(() => null),
      m.U_AtivoNovo ? get(`/assets/${encodeURIComponent(m.U_AtivoNovo)}`).catch(() => null) : null]);
    imprimirTermo(m, { empresa: S.cfg.EMPRESA, contrato: c, ativo: at, novo: nv });
  });
}
