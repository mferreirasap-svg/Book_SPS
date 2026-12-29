// Conexão com o SAP B1 na demonstração do navegador: a tela é a mesma do Áster instalado, mas daqui não há como
// alcançar o servidor do B1 (o navegador não abre conexão com outro servidor). O teste confere o preenchimento e simula
// as respostas; os dados ficam só nesta sessão do navegador e a senha nunca é guardada.
const PEM = /-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----/;

export function createConexaoDemo() {
  let salvo = { url: '', empresa: '', usuario: '', temSenha: false, tlsVerificar: true, temCertificado: false, sessoes: 4, tempoLimiteS: 60 };
  let ultimo = null;
  const ler = (d = {}) => {
    let url = String(d.url ?? salvo.url).trim().replace(/\/+$/, '');
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
    if (url && !/\/b1s\/v[12]$/i.test(url)) url += '/b1s/v1';
    if (d.certificado && !PEM.test(d.certificado)) {
      const e = new Error('O certificado deve estar no formato PEM (começa com -----BEGIN CERTIFICATE-----).');
      e.statusCode = 400;
      throw e;
    }
    return { url, empresa: String(d.empresa ?? salvo.empresa).trim(), usuario: String(d.usuario ?? salvo.usuario).trim(), temSenha: Boolean(d.senha) || salvo.temSenha,
      tlsVerificar: d.tlsVerificar ?? salvo.tlsVerificar, temCertificado: d.certificado === undefined ? salvo.temCertificado : Boolean(d.certificado),
      sessoes: Number(d.sessoes ?? salvo.sessoes) || 4, tempoLimiteS: Number(d.tempoLimiteS ?? salvo.tempoLimiteS) || 60 };
  };
  const estado = () => ({ modo: 'mock', origem: salvo.url ? 'tela' : 'padrão', pelaTela: true, producao: false, demoPermitida: true, demonstracaoNavegador: true,
    conexao: { ...salvo, senhaIlegivel: false }, ultimoTeste: ultimo, alteradoPor: '', alteradoEm: '' });
  async function testar(req, d) {
    const c = ler(d);
    const falta = [!c.url && 'endereço do Service Layer', !c.empresa && 'base da empresa', !c.usuario && 'usuário', !c.temSenha && 'senha'].filter(Boolean);
    const passos = falta.length ? [{ passo: 'Dados da conexão', ok: false, detalhe: `Preencha: ${falta.join(', ')}.` }] : [
      { passo: 'Dados da conexão', ok: true, detalhe: `${c.url} · base ${c.empresa} · usuário ${c.usuario}` },
      { passo: 'Servidor do Service Layer', ok: true, simulado: true, detalhe: 'Simulado: na demonstração do navegador não há como alcançar o seu servidor. No Áster instalado, este passo abre a conexão de verdade.' },
      { passo: 'Login no B1', ok: true, simulado: true, detalhe: `Simulado: login de ${c.usuario} na base ${c.empresa}.` },
      { passo: 'Dados da empresa', ok: true, simulado: true, detalhe: 'Simulado: nome, país e moeda da empresa viriam do B1.' },
      { passo: 'Leitura de cadastros', ok: true, simulado: true, detalhe: 'Simulado: confere se o usuário lê parceiros de negócio.' },
      { passo: 'Estruturas do Áster', ok: true, simulado: true, aviso: true, detalhe: 'Simulado: numa base nova, as tabelas do Áster ainda não existem e são criadas pela aba Prontidão.' },
    ];
    ultimo = { ok: passos.every((p) => p.ok), simulado: true, em: new Date().toISOString(), por: req.user?.login || '', url: c.url, empresa: c.empresa, passos };
    return ultimo;
  }
  async function salvar(req, d, { usar }) {
    if (usar) {
      const e = new Error('Na demonstração do navegador não dá para usar um SAP B1 real. Rode o Áster como servidor (iniciar-demo.cmd, iniciar-demo.sh ou npm start) e use esta mesma tela lá.');
      e.statusCode = 400;
      throw e;
    }
    salvo = ler(d);
    return estado();
  }
  async function usarModo(req, modo) {
    if (modo === 'mock') return estado();
    const e = new Error('Na demonstração do navegador só existe o modo demonstração.');
    e.statusCode = 400;
    throw e;
  }
  return { estado, testar, salvar, usarModo };
}
