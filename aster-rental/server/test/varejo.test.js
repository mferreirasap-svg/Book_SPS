// Varejo de veículos: regras de cálculo (critérios de aceite da especificação) e fluxo reserva → retirada → devolução → fechamento.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, client } from './helpers.js';
import { calcularLocacao, periodo } from '../src/domain/varejo/calculo.js';
import { agora, addHoras } from '../src/lib/util.js';

const TAR = { U_Plano: 'KMC', U_Diaria: 100, U_Semanal: 0, U_Mensal: 0, U_KmDia: 100, U_VlrKm: 1, U_HoraExtra: 0 };
const P = { tolerMin: 59, horasViraDiaria: 5, horaExtraFrac: 0.2, combPrecoL: 6, combTaxa: 0, itens: {} };

test('cálculo: tolerância, horas extras e diária extra', () => {
  assert.deepEqual(periodo('2026-01-01T10:00', '2026-01-04T10:50', P), { minutos: 4370, dias: 3, horasExtras: 0 });
  assert.equal(periodo('2026-01-01T10:00', '2026-01-04T13:00', P).horasExtras, 3);
  const seis = periodo('2026-01-01T10:00', '2026-01-04T16:00', P);
  assert.equal(seis.dias, 4);
  assert.equal(seis.horasExtras, 0);
  assert.equal(periodo('2026-01-01T10:00', '2026-01-01T12:00', P).dias, 1, 'mínimo de uma diária');
});

test('cálculo: km controlado, combustível, avaria limitada à franquia', () => {
  const r = calcularLocacao({ ret: '2026-01-01T10:00', dev: '2026-01-04T10:00', tarifa: TAR, categoria: { Name: 'Econômico' }, params: P, km: 420, combFalta: 2, tanque: 50,
    avarias: [{ descr: 'Para-choque', valor: 3500 }], franquia: 2000, taxaRetorno: 120,
    adicionais: [{ Code: 'CAD', Name: 'Cadeirinha', U_Tipo: 'ACES', U_Cobranca: 'DIA', U_Valor: 60, U_Teto: 149, qtd: 1 }] });
  const t = (tipo) => r.linhas.filter((l) => l.tipo === tipo).reduce((s, l) => s + l.total, 0);
  assert.equal(t('DIA'), 300);
  assert.equal(t('KM'), 120, '420 km − 300 de franquia = 120 km');
  assert.equal(t('COMB'), 12.5 * 6, '2/8 de 50 L = 12,5 L');
  assert.equal(t('AVA'), 2000, 'dano de 3.500 limitado à franquia de 2.000');
  assert.equal(t('RET'), 120);
  assert.equal(t('ADIC'), 149, '3 diárias × 60 limitado ao teto de 149');
});

let app;
let b1;
let admin;
before(async () => {
  ({ app, b1 } = await makeApp());
  admin = client(app);
  assert.equal((await admin.login()).status, 200);
});
after(() => app.close());

const condutor = { nome: 'Ana Souza', doc: '123.456.789-09', dtNasc: '1990-05-10', cnh: '01234567890', cnhCat: 'B', cnhVal: '2030-01-01', cnhPrim: '2010-03-01' };
const okChk = async (familia = 'CARRO') => Object.fromEntries((await admin.get(`/api/checklist/VEI?familia=${familia}`)).body.itens.map((i) => [i, { r: 'OK' }]));

test('fluxo: reserva, retirada com garantia no cartão, devolução em outra loja e fechamento com nota e recebimento no SAP', async () => {
  const ret = agora();
  const dev = addHoras(ret, 72 + 2);
  const cot = await admin.post('/api/var/cotacao', { categoria: 'ECO', lojaRet: 'CNF', lojaDev: 'SAV', dtRet: ret, dtDev: dev, plano: 'KML', adicionais: 'CADEIRINHA:1' });
  assert.equal(cot.status, 200, JSON.stringify(cot.body));
  assert.ok(cot.body.linhas.some((l) => l.tipo === 'PROT'), 'proteção obrigatória entra sozinha');
  assert.ok(cot.body.linhas.some((l) => l.tipo === 'RET'), 'taxa de devolução em outra loja');
  const res = await admin.post('/api/var/reservas', { categoria: 'ECO', lojaRet: 'CNF', lojaDev: 'SAV', dtRet: ret, dtDev: dev, plano: 'KML', nome: 'Ana Souza', fone: '31999990000' });
  assert.equal(res.status, 200, JSON.stringify(res.body));

  const jovem = await admin.post('/api/var/contratos', { reserva: res.body.DocEntry, ativo: 'VAR-001', cliente: { nome: 'Ana Souza', doc: '12345678909' },
    condutores: [{ ...condutor, dtNasc: '2007-01-01' }], garantia: { forma: 'CAR', cartao: { bandeira: 'Visa', final: '4242' } }, checklist: await okChk() });
  assert.equal(jovem.status, 400, 'idade mínima');
  const negado = await admin.post('/api/var/contratos', { reserva: res.body.DocEntry, ativo: 'VAR-001', cliente: { nome: 'Ana Souza', doc: '12345678909' },
    condutores: [condutor], garantia: { forma: 'CAR', cartao: { bandeira: 'Visa', final: '0000' } }, checklist: await okChk() });
  assert.match(negado.body.error, /negada/);
  const r = await admin.post('/api/var/contratos', { reserva: res.body.DocEntry, ativo: 'VAR-001', cliente: { nome: 'Ana Souza', doc: '12345678909', email: 'ana@example.com' },
    condutores: [condutor], garantia: { forma: 'CAR', cartao: { bandeira: 'Visa', final: '4242' } }, checklist: await okChk(), combRet: 8 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.U_Status, 'ABE');
  assert.equal(b1.db.sets.SPSLATV.find((a) => a.Code === 'VAR-001').U_Status, 'LOC');
  assert.equal(b1.db.sets.SPSLRES.find((x) => x.DocEntry === res.body.DocEntry).U_Status, 'ATD');
  assert.ok(b1.db.sets.BusinessPartners.some((b) => b.CardCode === 'V12345678909'), 'cliente criado no SAP');

  const km = r.body.U_KmRet + 380;
  const d = await admin.post(`/api/var/contratos/${r.body.DocEntry}/devolver`, { loja: 'SAV', dtDev: addHoras(ret, 73), km, combDev: 6, checklist: await okChk() });
  assert.equal(d.status, 200, JSON.stringify(d.body));
  assert.equal(d.body.U_Status, 'DEV');
  assert.ok(d.body.SPS_LRA2Collection.some((l) => l.U_Tipo === 'HEX'), 'uma hora extra');
  assert.ok(d.body.SPS_LRA2Collection.some((l) => l.U_Tipo === 'COMB'));
  const car = b1.db.sets.SPSLATV.find((a) => a.Code === 'VAR-001');
  assert.equal(car.U_Status, 'PRE');
  assert.equal(car.U_Loja, 'SAV');

  const caixa = client(app);
  await admin.post('/api/admin/users', { login: 'balcao1', name: 'Balcão', password: 'SenhaBalcao123', profile: 'balcao' });
  await caixa.login('balcao1', 'SenhaBalcao123');
  assert.equal((await caixa.post(`/api/var/contratos/${r.body.DocEntry}/fechar`, { descontoPct: 15, motivo: 'cliente' })).status, 403, 'acima da alçada');
  const f = await caixa.post(`/api/var/contratos/${r.body.DocEntry}/fechar`, { descontoPct: 5, motivo: 'Cliente frequente' });
  assert.equal(f.status, 200, JSON.stringify(f.body));
  assert.equal(f.body.U_Status, 'FEC');
  assert.ok(f.body.U_DocNumB1 > 0, 'nota no SAP');
  assert.equal(b1.db.sets.IncomingPayments.at(-1).U_SPS_RacEntry, r.body.DocEntry);
  assert.ok(f.body.SPS_LRA3Collection.some((p) => p.U_Tipo === 'CAPT'));
  assert.equal((await admin.post('/api/var/carros/VAR-001/liberar')).status, 200);
  assert.equal(b1.db.sets.SPSLATV.find((a) => a.Code === 'VAR-001').U_Status, 'DIS');
});

test('disponibilidade e parâmetro por loja', async () => {
  const d = (await admin.get('/api/var/disponibilidade?loja=CTG')).body;
  assert.equal(d.find((x) => x.categoria === 'ECO').frota, 1);
  const ok = await admin.put('/api/config/parameters', { 'VAR_TOLER_MIN@CNF': '120' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(b1.db.sets.U_SPS_LCFG.find((r) => r.Code === 'VAR_TOLER_MIN@CNF').U_Valor, '120');
  const ret = agora();
  const c1 = (await admin.post('/api/var/cotacao', { categoria: 'ECO', lojaRet: 'CNF', dtRet: ret, dtDev: addHoras(ret, 25.5) })).body;
  assert.equal(c1.horasExtras, 0, '90 min dentro da tolerância de 120 da loja CNF');
  const c2 = (await admin.post('/api/var/cotacao', { categoria: 'ECO', lojaRet: 'SAV', dtRet: ret, dtDev: addHoras(ret, 25.5) })).body;
  assert.equal(c2.horasExtras, 2, 'na loja SAV vale a tolerância geral de 59 min');
  assert.equal((await admin.put('/api/config/parameters', { 'VAR_HORAS_VIRA_DIARIA@CNF': '3' })).status, 200);
  assert.equal(b1.db.sets.U_SPS_LCFG.find((r) => r.Code === 'VAR_HORAS_VIRA_DIARIA@CNF'), undefined, 'parâmetro sem valor por loja é ignorado');
});

test('foto obrigatória nos itens do checklist que pedem foto (parâmetro de vistoria)', async () => {
  const ret = agora();
  const base = { ativo: 'VAR-003', categoria: 'ECO', lojaRet: 'CNF', lojaDev: 'CNF', dtRet: ret, dtDevPrev: addHoras(ret, 48), cliente: { nome: 'Rui Prado', doc: '52998224725' },
    condutores: [condutor], garantia: { forma: 'PIX' }, checklist: await okChk() };
  const pedem = (await admin.get('/api/checklist/VEI?familia=CARRO')).body.fotos;
  assert.ok(pedem.length > 0);
  assert.equal((await admin.put('/api/config/parameters', { VIST_FOTO_OBRIG: 'S' })).status, 200);
  const sem = await admin.post('/api/var/contratos', base);
  assert.equal(sem.status, 400);
  assert.match(sem.body.error, /Fotografe/);
  const foto = 'data:image/png;base64,iVBORw0KGgo=';
  const com = await admin.post('/api/var/contratos', { ...base, fotos: pedem.map((legenda) => ({ src: foto, legenda })) });
  assert.equal(com.status, 200, JSON.stringify(com.body));
  assert.equal((await admin.put('/api/config/parameters', { VIST_FOTO_OBRIG: 'N' })).status, 200);
});

test('multa de carro do varejo: identifica a locação e o condutor; repassar emite a nota com a taxa no SAP', async () => {
  const dia = agora().slice(0, 10);
  const look = (await admin.get(`/api/fines/lookup?ativo=VAR-003&data=${dia}&hora=23:59`)).body;
  assert.ok(look?.varejo, JSON.stringify(look));
  assert.match(look.U_Condutor, /Ana Souza/);
  const m = await admin.post('/api/fines', { ativo: 'VAR-003', data: dia, hora: '23:59', ait: 'AB123456', valor: 195.23, descricao: 'Excesso de velocidade' });
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.ok(m.body.U_RacEntry > 0);
  assert.equal(m.body.U_CNH, '01234567890');
  const r = await admin.post(`/api/fines/${m.body.Code}/status`, { status: 'REP' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.U_Status, 'FAT');
  const nota = b1.db.sets.Invoices.find((i) => i.DocNum === r.body.U_DocB1);
  assert.equal(nota.DocumentLines.reduce((s, l) => s + l.UnitPrice, 0), 245.23, 'multa + taxa administrativa de 50');
});

test('painel do varejo: indicadores por loja e carros do varejo fora da ocupação de empresas', async () => {
  const v = (await admin.get('/api/var/indicadores?dias=30')).body;
  assert.ok(v.frota.total >= 12);
  assert.ok(v.contratosFechados >= 1, 'o fluxo fechou um contrato');
  assert.ok(v.diariaMedia > 0 && v.receitaCarroDia > 0);
  assert.ok(v.equilibrio.some((e) => e.loja === 'CNF'));
  const cnf = (await admin.get('/api/var/indicadores?loja=CTG')).body;
  assert.equal(cnf.frota.total, 1);
  const d = (await admin.get('/api/dashboard')).body;
  const varejo = b1.db.sets.SPSLATV.filter((a) => a.U_Varejo === 'S').length;
  const todos = b1.db.sets.SPSLATV.filter((a) => a.U_Status !== 'BAI').length;
  assert.equal(d.ativos.total, todos - varejo);
});

test('acordo corporativo: tarifa da empresa, sem garantia, fecha sem cobrança e sai numa fatura mensal', async () => {
  const ret = agora();
  const cot = (await admin.post('/api/var/cotacao', { categoria: 'ECO', lojaRet: 'CNF', dtRet: ret, dtDev: addHoras(ret, 48), acordo: 'SERRAZUL' })).body;
  assert.equal(cot.tabela.Code, 'CORP-SERRAZUL');
  assert.equal(cot.garantia, 0);
  const r = await admin.post('/api/var/contratos', { ativo: 'VAR-011', categoria: 'ECO', lojaRet: 'CTG', lojaDev: 'CTG', dtRet: ret, dtDevPrev: addHoras(ret, 48), acordo: 'SERRAZUL',
    condutores: [{ ...condutor, nome: 'Eng. Paulo Serra' }], checklist: await okChk() });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.U_CardCode, 'C0002');
  assert.equal(r.body.U_Garantia, 'ACO');
  await admin.post(`/api/var/contratos/${r.body.DocEntry}/devolver`, { loja: 'CTG', dtDev: addHoras(ret, 48), km: r.body.U_KmRet + 300, combDev: 8, checklist: await okChk() });
  const notasAntes = b1.db.sets.Invoices.length;
  const f = await admin.post(`/api/var/contratos/${r.body.DocEntry}/fechar`, {});
  assert.equal(f.status, 200, JSON.stringify(f.body));
  assert.equal(f.body.U_DocType, 'MEN');
  assert.equal(b1.db.sets.Invoices.length, notasAntes, 'nada faturado no balcão');
  const comp = addHoras(ret, 48).slice(0, 7).replace('-', '');
  const previa = (await admin.get(`/api/var/acordos/fatura?comp=${comp}`)).body;
  const ac = previa.acordos.find((a) => a.acordo === 'SERRAZUL');
  assert.ok(ac.contratos.some((c) => c.DocEntry === r.body.DocEntry));
  const g = await admin.post('/api/var/acordos/fatura', { comp });
  assert.equal(g.status, 200, JSON.stringify(g.body));
  const nota = b1.db.sets.Invoices.find((i) => i.DocNum === g.body.acordos[0].nota);
  assert.equal(nota.CardCode, 'C0002');
  assert.ok(nota.DocumentLines.every((l) => /Loc\. \d+/.test(l.FreeText)));
  assert.equal((await admin.get(`/api/var/acordos/fatura?comp=${comp}`)).body.acordos.length, 0, 'não fatura duas vezes');
});

test('pedágio: extrato da tag acha a locação, entra na devolução, repassa contrato fechado e o resto é custo da empresa', async () => {
  await admin.put('/api/config', { VAR_PED_TAXA: '2' }).catch(() => {});
  const carro = b1.db.sets.SPSLATV.find((a) => a.Code === 'VAR-012');
  const placa = carro.U_Placa;
  const ret = addHoras(agora(), -30);
  const r = await admin.post('/api/var/contratos', { ativo: 'VAR-012', categoria: carro.U_CatVar, lojaRet: carro.U_Loja, lojaDev: carro.U_Loja, dtRet: ret, dtDevPrev: addHoras(ret, 48),
    cliente: { nome: 'Ana Souza', doc: '12345678909' }, condutores: [condutor], checklist: await okChk(), garantia: { forma: 'PIX' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const br = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 16)}`;
  const extrato = ['placa;data;praça;valor', `${placa};${br(addHoras(ret, 2))};Praça Betim;12,40`, `${placa};${br(addHoras(ret, -72))};Praça Sete Lagoas;9,10`,
    `${placa};${br(addHoras(ret, 2))};Praça Betim;12,40`].join('\n');
  const imp = await admin.post('/api/var/pedagios/importar', { texto: extrato });
  assert.equal(imp.status, 200, JSON.stringify(imp.body));
  assert.equal(imp.body.importadas, 2);
  assert.equal(imp.body.repetidas, 1, 'a mesma passagem não entra duas vezes');
  assert.equal(imp.body.porSituacao.EMP, 1, 'sem locação na hora: custo da empresa');
  assert.equal(imp.body.porSituacao.PEN, 1);
  const dev = await admin.post(`/api/var/contratos/${r.body.DocEntry}/devolver`, { dtDev: addHoras(ret, 26), km: r.body.U_KmRet + 100, combDev: 8, checklist: await okChk() });
  assert.equal(dev.status, 200, JSON.stringify(dev.body));
  const ped = dev.body.SPS_LRA2Collection.filter((l) => l.U_Tipo === 'PED');
  assert.equal(ped.reduce((s, l) => s + l.U_Total, 0), 12.4 + (ped.length > 1 ? 2 : 0));
  await admin.post(`/api/var/contratos/${r.body.DocEntry}/fechar`, {});
  // passagem que chega depois do fechamento: repasse em nota própria
  const tarde = await admin.post('/api/var/pedagios/importar', { texto: `${placa};${br(addHoras(ret, 20))};Praça Igarapé;7,30` });
  assert.equal(tarde.body.porSituacao.PEN, 1);
  const rep = await admin.post('/api/var/pedagios/repassar', { rac: r.body.DocEntry });
  assert.equal(rep.status, 200, JSON.stringify(rep.body));
  const nota = b1.db.sets.Invoices.find((i) => i.DocNum === rep.body.nota);
  assert.equal(nota.U_SPS_RacEntry, r.body.DocEntry);
  const lista = (await admin.get('/api/var/pedagios')).body.filter((p) => p.U_Placa === placa);
  assert.deepEqual(lista.map((p) => p.U_Status).sort(), ['COB', 'EMP', 'FAT']);
});

test('parâmetro por filial: a filial do contrato vale sobre o geral; vazio volta ao geral', async () => {
  const cat = (await admin.get('/api/config')).body;
  assert.ok(cat.filiais.length >= 2, 'filiais do SAP B1 no catálogo');
  assert.ok(cat.parametros.find((p) => p.k === 'FAT_ALCADA_ABONO').porFilial);
  const r = await admin.put('/api/config/parameters', { 'FAT_ALCADA_ABONO@F2': '900', 'VAR_PED_TAXA@F2': '5', 'FAT_ALCADA_ABONO@XX': '1' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const { daFilial } = await import('../src/config/catalogo.js');
  const c0 = (await admin.get('/api/config')).body.porLoja;
  assert.equal(c0['FAT_ALCADA_ABONO@F2'], '900');
  assert.equal(c0['VAR_PED_TAXA@F2'], undefined, 'parâmetro sem porFilial não aceita valor de filial');
  assert.equal(daFilial({ FAT_ALCADA_ABONO: '200', 'FAT_ALCADA_ABONO@F2': '900' }, 2).FAT_ALCADA_ABONO, '900');
  assert.equal(daFilial({ FAT_ALCADA_ABONO: '200', 'FAT_ALCADA_ABONO@F2': '' }, 2).FAT_ALCADA_ABONO, '200');
  assert.equal(daFilial({ FAT_ALCADA_ABONO: '200', 'FAT_ALCADA_ABONO@F2': '900' }, 1).FAT_ALCADA_ABONO, '200');
});

test('avisos: reserva confirmada sai por e-mail e WhatsApp (simulado) com o texto parametrizado; teste valida o destino', async () => {
  await admin.put('/api/config/parameters', { MSG_RESERVA: 'AMB', MSG_TPL_RESERVA: 'Oi {nome}, reserva {reserva} na {loja}. {inexistente}' });
  const ret = addHoras(agora(), 72);
  const r = await admin.post('/api/var/reservas', { categoria: 'ECO', lojaRet: 'CNF', dtRet: ret, dtDev: addHoras(ret, 48), nome: 'Bia Lopes', email: 'bia@example.com', fone: '(31) 98888-7777' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const msgs = (await admin.get('/api/messages?evento=RESERVA')).body.filter((m) => m.U_Ref === `RES-${r.body.DocNum}`);
  assert.deepEqual(msgs.map((m) => m.U_Canal).sort(), ['EMA', 'WPP']);
  assert.equal(msgs.find((m) => m.U_Canal === 'WPP').U_Para, '5531988887777');
  assert.ok(msgs.every((m) => m.U_Status === 'SIM'));
  assert.match(msgs[0].U_Corpo, /^Oi Bia Lopes, reserva \d+ na Aeroporto de Confins\. \{inexistente\}$/);
  assert.equal((await admin.post('/api/messages/test', { canal: 'EMA', para: 'x' })).status, 400);
  const t = await admin.post('/api/messages/test', { canal: 'WPP', para: '31 97777-6666' });
  assert.equal(t.status, 200, JSON.stringify(t.body));
  assert.equal(t.body.U_Status, 'SIM');
  // desligado: não registra
  await admin.put('/api/config/parameters', { MSG_RESERVA: 'N' });
  const r2 = await admin.post('/api/var/reservas', { categoria: 'ECO', lojaRet: 'CNF', dtRet: ret, dtDev: addHoras(ret, 48), nome: 'Caio', email: 'caio@example.com' });
  assert.equal((await admin.get('/api/messages?evento=RESERVA')).body.filter((m) => m.U_Ref === `RES-${r2.body.DocNum}`).length, 0);
});
