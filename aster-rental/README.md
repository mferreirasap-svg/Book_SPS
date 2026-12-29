# Áster Rental

Gestão de locadoras de máquinas, equipamentos e veículos integrada ao **SAP Business One**.
Contratos, entregas e devoluções com checklist e assinatura, leituras de uso, motor de cobrança
(por item, agrupada, por consumo, pró-rata, tolerância), faturamento em lote no B1, multas e painéis.

NF e boleto continuam sendo emitidos no SAP B1. O Áster Rental cria o documento de venda
(rascunho de NF, pré-fatura ou NF) e acompanha a parcela.

## Arquitetura

```
Navegador (tela em web/)  ──HTTPS──►  Backend Node.js (server/)  ──TLS──►  Service Layer  ──►  SAP B1
                                      · login, perfis, auditoria            (rede privada)
                                      · regras de negócio e cobrança
                                      · banco interno SQLite (usuários, sessões, auditoria, tarefas)
```

- A tela **nunca** fala com o SAP B1 e não tem senha do B1: tudo passa pelo backend.
- Dados de negócio ficam no B1, em tabelas e objetos de usuário `SPS_L*`; documentos fiscais são nativos do B1.
- Operações com várias gravações vão num único `$batch` da Service Layer: tudo ou nada.

| Pasta | Conteúdo |
| --- | --- |
| `server/src/app.js` | Montagem da API: segurança, sessão, rotas, arquivos da tela |
| `server/src/b1/` | Cliente da Service Layer (pool de sessões, `$batch`, erros), B1 simulado, esquema e instalador |
| `server/src/domain/billing/engine.js` | Motor de cobrança (função pura, testada) |
| `server/src/services/` | Contratos, movimentações, faturamento, leituras, multas, painel |
| `server/src/routes/` | Endpoints REST em `/api` |
| `server/src/auth/` | Usuários, sessões, perfis e permissões |
| `server/test/` | Testes do motor, da camada B1 e da API de ponta a ponta |
| `web/` | Tela (HTML, CSS e JavaScript em módulos, sem etapa de build) |

## Como abrir o sistema (modo demonstração, sem SAP B1)

O sistema precisa rodar num computador com **Node.js 22.13 ou mais novo** (baixe a versão LTS em https://nodejs.org).
O endereço `http://localhost:3000` só funciona **no próprio computador onde o programa está rodando**.

**Windows:** baixe a pasta `aster-rental` e dê dois cliques em `iniciar-demo.cmd`. Na primeira vez ele instala
as dependências (alguns minutos) e depois abre o navegador sozinho.

**Linux / Mac:** `sh iniciar-demo.sh` dentro da pasta `aster-rental` e abra http://localhost:3000.

Entre com usuário **admin** e senha **Demo2026senha** (aparece também na janela preta ao iniciar).
Os dados de exemplo ficam salvos em `data/`; para começar do zero, apague essa pasta ou use
**Administração › SAP B1 › Restaurar dados de demonstração**.

### Problemas comuns

| O que acontece | Causa e solução |
| --- | --- |
| "O Áster Rental precisa do Node.js 22.13…" | Node.js antigo. Instale a versão LTS atual e rode de novo. |
| `'node' não é reconhecido` | Node.js não instalado (ou o computador não foi reiniciado depois da instalação). |
| A página `localhost:3000` não abre | O programa não está rodando nesse computador. Deixe a janela preta aberta enquanto usa. |
| Abri o `index.html` com dois cliques e a tela ficou em branco | A tela precisa do servidor. Use `iniciar-demo.cmd` e abra pelo endereço `http://localhost:3000`. |
| "Login ou senha inválidos" | Use admin / Demo2026senha. Se trocou a senha e esqueceu, apague a pasta `data/`. |
| Porta 3000 ocupada | Crie um arquivo `.env` com `PORT=3001` e abra `http://localhost:3001`. |

Para desenvolver com recarga automática: `npm install` e `npm run dev`.

## Pacote de apresentação (localhost, sem instalar nada)

`npm run pacote` gera `Aster-Rental-apresentacao.zip`, com:
- `Aster Rental.html`: o sistema inteiro num arquivo, que roda sem internet.
- `Abrir Aster Rental.cmd`: no Windows, abre em http://localhost:8080 pelo PowerShell que já vem no sistema.
- O atalho para Mac.
- O roteiro da apresentação.

No modo simulado, a base nova recebe dados de apresentação (`server/src/b1/apresentacao.js`), montados pelas próprias regras do sistema:
- contratos em várias situações;
- entregas e devoluções com documentos no B1;
- faturamento de meses anteriores;
- chamados, OS e pesquisas com histórico;
- um erro de integração proposital, para mostrar o reprocessamento.

`DEMO_DADOS=basico` usa só a base mínima. Administração › SAP B1 › Restaurar dados de demonstração volta ao início.

## Demonstração online (sem instalar nada)

Link: https://claude.ai/artifact/CFpHB5EPyuaWBds43PEYcy (usuário `admin`, senha `Demo2026senha`).

A mesma tela roda sem servidor: quando `/api/health` não responde, `web/js/api.js` carrega
`web/js/demo/backend.js`, que executa no navegador as mesmas rotas e serviços do servidor
(`server/src/routes`, `server/src/services`) sobre a Service Layer simulada. Os dados ficam só no
navegador de quem abriu (localStorage). A impressão vira pré-visualização.

Para gerar os arquivos publicados: `npm run build-demo` (saída em `dist-demo/`, fora do Git).

## Testes

```bash
npm test
```

São 82 testes: os exemplos numéricos do motor de cobrança, filtros OData e `$batch`, o fluxo da API (login, bloqueio,
perfis, CSRF, contrato, entrega com idempotência, leitura, faturamento sem duplicidade, conferência, alçada por filial),
pós-venda, portal (financeiro, boleto e 2ª via), integração com o B1 (séries, anexos), varejo (acordos, pedágio, avisos)
e o instalador.

**Teste de carga e homologação:** `node scripts/carga.mjs --url ... --usuarios 20 --minutos 10 --senha ...` (só leituras;
mostra p50/p95/p99 por tela e sai com erro se a meta de p95 não for atingida). O roteiro completo de homologação, com casos,
conferência nas telas do B1 e critérios de aceite, está em `docs/proximas-etapas/05-homologacao.md`. No servidor, durante o
teste, use `RATE_LIMIT_MAX` alto: o limitador é por endereço.

## Implantação

1. Copie `.env.example` para `.env` e preencha o servidor (`ADMIN_PASSWORD`, domínios do Áster, `APP_SECRET_KEY`).
   Os dados do SAP B1 podem ficar fora do `.env`: são informados pela tela (passo 3).
2. Suba com Docker (`docker compose up -d --build`; o volume `aster-rental-data` guarda o banco interno) e coloque um proxy
   com HTTPS na frente (nginx, Traefik ou IIS).
3. Entre como administrador. Sem SAP B1 configurado, o sistema abre em **Integração SAP B1 › Conexão**:
   endereço do Service Layer, base da empresa, usuário, senha e, se houver, o certificado da CA interna.
   **Testar conexão** mostra passo a passo o que funcionou e a causa provável do que falhou; **Salvar e usar o SAP B1**
   troca na hora, sem reiniciar. Guia: `docs/integracao-b1/02-conexao-service-layer.md`.
4. **Prontidão › Criar o que falta no B1** cria as estruturas `SPS_L` pela Service Layer (ou `npm run install-b1`).
5. **De-para**: filial, depósitos, séries, itens de serviço, condição e forma de pagamento. **Equipamentos do B1**: traz as séries.
6. Homologue com `docs/proximas-etapas/05-homologacao.md`.

Em produção o servidor não aceita o modo demonstração nem cookie sem HTTPS. A senha do B1 salva pela tela fica cifrada
(AES-256-GCM) com a chave `APP_SECRET_KEY` (ou, se não houver, um arquivo `.chave-aster` gerado ao lado do banco interno:
inclua-o no backup). O que foi salvo pela tela vale sobre o `.env`; para fixar a conexão só no `.env`, use
`B1_CONEXAO_PELA_TELA=false`.

### Integração com o portal Áster

O sistema pode abrir dentro do Áster (iframe) ou como link. Libere o domínio do Áster em
`FRAME_ANCESTORS` e `ALLOWED_ORIGINS`.

## Segurança (resumo)

| Requisito | Como está atendido |
| --- | --- |
| Senha do B1 fora do navegador | Usuário técnico só no backend; tela não acessa a Service Layer |
| Sessão | Cookie HttpOnly, SameSite=Strict, Secure; expira em 30 min parado e 12 h no máximo |
| Senhas | bcrypt; mínimo de 10 caracteres com letras e números; bloqueio de 15 min após 5 erros |
| Perfis | Administrador, Gestor, Comercial, Faturamento, Pátio, Operação; checados em toda rota |
| Filiais | Usuário vê e grava só nas filiais liberadas |
| CSRF | Cabeçalho obrigatório em gravações + conferência de origem |
| XSS | Texto sempre escapado; CSP sem script inline |
| Injeção OData | Filtros montados só pelo backend, com escape |
| Auditoria | Quem, quando, IP, antes e depois; assinatura e senhas não vão para o log |
| Limite de requisições | Global e mais restrito no login |
| Concorrência | Versão do registro: quem grava por cima recebe aviso (409) |
| Duplicidade | Parcela travada por contrato e competência; movimentação com chave de idempotência |

## Pós-venda

Menu **Pós-venda** (referência de escopo e decisões em `docs/pos-venda/01-pesquisa-auvo.md`):

| Tela | Resumo |
|---|---|
| Chamados | Abertura por telefone, e-mail, WhatsApp ou portal; SLA de 1ª resposta e de solução por prioridade; conversa com o cliente; gera OS |
| Ordens de serviço | Corretiva, preventiva, entrega técnica, vistoria e reparo de avaria; técnico e agenda; checklist, peças e serviços, fotos, laudo e assinatura; orçamento aprovado pelo cliente; relatório |
| Agenda da equipe | Semana por técnico e fila sem agenda |
| Preventivas | Planos por família (horas/km e dias); vencidas e próximas pela leitura atual; gera a OS com o checklist do plano |
| Satisfação (NPS) | Link público por token (`#/pesquisa/<código>`), NPS geral e por técnico; nota 0–6 abre chamado de reclamação |
| Técnicos e planos | Técnico ligado ao usuário (perfil "Técnico de campo" vê só as próprias OS) e planos preventivos |

Integrações com o que já existia:
- **Equipamento parado no cliente** vira "dias fora" no contrato, e o faturamento já desconta esses dias. A parada fecha quando a OS é concluída. Conserto no mesmo dia não gera desconto.
- **Concluir a OS** atualiza o horímetro (com leitura para o consumo do contrato), resolve o chamado, cria **rascunho de NF no SAP B1** com os itens cobráveis aprovados (`U_SPS_OsEntry`) e envia a pesquisa.
- **Devolução ou substituição com avaria** pode abrir a OS de reparo já ligada ao contrato e ao cliente.
- **Ativos › Histórico** reúne contratos, movimentações, chamados, OS e leituras do equipamento.

Estruturas novas no B1 (versão 3): `SPSLCHA` (chamados e interações), `SPSLOS` (OS e itens), `@SPS_LTEC`, `@SPS_LPLN` e `@SPS_LPES`. Rode a instalação de novo em Administração › SAP B1.

## Portal do cliente

**Locadora:** menu **Pós-venda › Portal do cliente**.
- Cria o acesso do contato do cliente: e-mail + código de 8 caracteres, mostrado uma única vez.
- Gera e imprime as etiquetas QR dos equipamentos.
- O botão "Ver o portal como o cliente" abre a visão do cliente.

**Cliente:** endereço `#portal`.
- Vê os próprios chamados e conversa com a locadora. As notas internas nunca aparecem para ele.
- Abre chamado com fotos.
- Aprova ou recusa orçamentos.
- Vê os equipamentos locados, com a próxima preventiva.

**Etiqueta QR:** endereço `#qr-<código>`. Quem está na obra abre o chamado sem login, com equipamento, cliente e obra já preenchidos.

**Segurança:**
- Só o resumo SHA-256 do código e da sessão fica gravado (UDT `@SPS_LPOR`).
- Bloqueio de 15 minutos depois de 5 tentativas erradas.
- Sessão com prazo (parâmetro `PORTAL_HORAS`).
- Desativar o acesso derruba a sessão aberta.
- Cada cliente só vê os dados do próprio CardCode.

**Demonstração:** `marcos@serraazul.example` / `SERRA2026`.

Preventivas: botão "Gerar OS de todas as vencidas". Com o parâmetro `PREV_AUTO = S`, a leitura que vence uma preventiva já abre a OS.

## Campo, faturamento conferido, frota e mapa (versão 6 — pedidos da Macromaq)

Detalhes e decisões a validar: `docs/proximas-etapas/01-levantamento-macromaq.md`.

- **Fotos nas movimentações:** até 6 por entrega/devolução/substituição; saem no termo.
- **Leitura de campo:** menu *Lançar leitura (campo)*, pensado para celular (perfil **Leiturista**). Foto do mostrador obrigatória;
  a leitura fica "a conferir" e o escritório aprova em *Leituras* comparando com a foto (`LEIT_CONFERENCIA`, `LEIT_FOTO_OBRIG`).
- **Mão de obra:** linha de operador no contrato (hora, diária ou mês; jornada; hora extra). Horas lançadas e aprovadas em
  *Horas do operador*; cobradas em documento de serviço separado (`ITEM_MO`, `MO_DOC_SEPARADO`). Operadores em *Técnicos e planos*.
- **Conferência do faturamento:** contratos variáveis passam por *Conferir…* (cobrar/abonar/ajustar com motivo, alçada `FAT_ALCADA_ABONO`)
  antes de gerar (`FAT_CONFERENCIA`; o contrato pode forçar "sempre conferir" ou "liberar direto").
- **Documentação de veículos:** licenciamento/IPVA pelo calendário da UF e final da placa, alertas, comprovante e esboço de nota de entrada no B1.
- **Manutenção da frota:** disponibilidade, custo por equipamento e por hora, quebras; OS interna com baixa de peças (Saída de mercadorias),
  terceiros (Pedido de compra) e centro de custo do equipamento. Ativo enviado para "Manutenção" abre a OS interna.
- **Mapa da equipe:** posição no início/fim da OS (termo LGPD), alerta de check-in longe da obra, rota sugerida e link para o Google Maps
  (`GEO_MODO`, `GEO_RAIO_M`, `GEO_RETENCAO_DIAS`, `GEO_BASE`). As posições ficam no banco do Áster, fora do SAP.
- **Portal do cliente › Financeiro:** notas pagas, em aberto e vencidas, e extrato do mês.

Demonstração: `leiturista` / `Demo2026senha` mostra a visão do funcionário de campo.

## Gestão do contrato, carteira, reajuste e integrações (versão 7 — pontos da rescisão com a Loc1)

Análise ponto a ponto: `docs/proximas-etapas/02-pontos-rescisao-loc1.md`.

- **Gestor, equipe e região** no contrato; vão para chamados e OS; filtros nas três telas ("Meus contratos").
- **Carteira e reajustes** (menu Locação): previsão de faturamento por mês e saldo até o fim dos contratos (exporta para Excel);
  contratos com reajuste vencendo e o acumulado de 12 meses do índice; tabela de índices. `REAJ_AUTO = S` aplica sozinho ao faturar.
- **Pendências de faturamento:** na conferência, "cobrar no mês seguinte"; na geração, "o desconto é só adiamento". A diferença entra na próxima parcela.
- **Chamado de não cliente:** na tela (marcar "ainda não é cliente") ou pelo formulário público `#chamado`; vira **lead** no SAP com um clique.
- **API com chave** (Administração › Chaves de API): `Authorization: Bearer ak_…`. Salesforce cria contrato por `U_ExtId`
  (`POST /api/integration/api/contracts`), telemetria envia horímetro (`POST /api/integration/api/readings`), site/sistemas abrem chamados.

## Produto configurável por cliente (versão 8)

Menu **Configuração › Configurações** (permissão `admin.parametros`). Fonte única: `server/src/config/catalogo.js`.

- **Segmento e módulos:** o segmento (máquinas, frota para empresas, misto, varejo de veículos) sugere os módulos. Cada módulo
  (máquinas, veículos, multas, documentação, leitura de campo, mão de obra, carteira, pós-venda, portal, oficina, mapa, API) pode ser ligado ou desligado,
  respeitando dependências. Módulo desligado some do menu e das telas, e as rotas dele respondem 403 no servidor.
- **Parâmetros:** organizados por módulo e grupo, com tipo (opções, número, valor, prazo de SLA, coordenada), padrão do produto,
  marca de "alterado" e "voltar ao padrão". O servidor valida pelo catálogo e recusa o lote inteiro se algum valor for inválido.
- **Listas:** equipes, regiões e índices com editor próprio (incluir, ordenar, remover).
- **Checklists:** cadastro próprio (`@SPS_LCHK`), por uso (movimentação ou tipo de OS), tipo de ativo e família, com itens que pedem foto.
  Vale o mais específico: família > tipo de ativo > geral.
- **Vistoria com foto obrigatória** (`VIST_FOTO_OBRIG`): itens do checklist marcados "pede foto" ganham um botão de câmera; com o parâmetro em
  "obrigatória", entrega, devolução, troca, OS e retirada/devolução do varejo só concluem com a foto de cada um desses itens (legenda = nome do item).
- O de-para técnico com o SAP B1 continua em Integração SAP B1 › De-para e mostra só os campos dos módulos ligados.

Para incluir um parâmetro novo: declarar em `CFG_DEFAULTS` (schema) e no catálogo (`PARAMETROS`, com módulo, grupo, rótulo e tipo). A tela se monta sozinha.

## Varejo de veículos (versão 9 — fase 1)

Módulo **VAR** (depende de veículos), ligado pelo segmento "Varejo de veículos" ou à mão em Configurações. Especificação em
`docs/proximas-etapas/04-especificacao-varejo-veiculos.md`. Menu **Varejo**:

- **Balcão da loja:** retiradas do dia, devoluções (atrasadas em destaque), contratos a fechar e a frota do pátio (disponível, em preparação, alugado).
- **Retirada:** cliente (cria o parceiro no SAP se for novo), condutores com CNH (idade e anos de habilitação pela categoria), carro da categoria ou upgrade,
  vistoria pelo checklist da família, fotos, garantia (pré-autorização no cartão ou caução PIX) e assinatura.
- **Devolução e fechamento:** diárias pela faixa (diária, 7+ e 30+ dias), horas extras com tolerância e virada de diária, km excedente no plano controlado,
  combustível, taxa de devolução em outra loja, proteções e adicionais com teto, avarias limitadas à franquia; desconto com alçada por loja;
  nota (ou esboço) e contas a receber no SAP B1 com `U_SPS_RacEntry`. Falha no SAP não desfaz o fechamento: fica o aviso para reprocessar.
- **Reservas:** cotação com disponibilidade por categoria (frota + chegadas − reservas, com overbooking), cancelamento e não comparecimento.
- **Lojas e tarifas:** lojas (filial e depósito do B1), categorias (ACRISS, idade, garantia, item da diária), tabelas de preço por canal, loja e acordo
  corporativo, proteções e adicionais, taxas entre lojas.
- **Boleto e 2ª via no portal:** o cliente abre o boleto do título em aberto ou a 2ª via do vencido (multa e juros por dia
  até hoje, parametrizáveis em Portal › Boleto e 2ª via). Adaptador por provedor em `server/src/services/cobranca.js`; o `SIMULADO`
  gera linha digitável e código de barras no padrão FEBRABAN (dígitos verificadores e fator de vencimento corretos) para
  homologar a tela sem banco. No cliente, o adaptador lê o boleto registrado pelo add-on bancário.
- **Avisos por e-mail e WhatsApp (módulo Avisos):** pesquisa de satisfação, fatura emitida, chamado aberto, reserva confirmada e recibo do varejo.
  Para cada evento: não avisar, e-mail, WhatsApp ou os dois; o texto é editável com campos (`{nome}`, `{valor}`...). O envio passa por um
  adaptador por provedor (`server/src/services/mensagens.js`); nesta versão só o `SIMULADO`, que registra sem enviar. Tudo fica em
  Configuração › Avisos enviados (`@SPS_LMSG`), com botão de teste. Erro no provedor nunca desfaz a operação.
- **Fotos como anexos nativos:** com `B1_ANEXOS = S` (Integração › De-para), as fotos da entrega/devolução vão para o `Attachments2` (upload multipart
  para a pasta de anexos do B1) e a NF de remessa/retorno ou a transferência aponta para elas (`AttachmentEntry`); idem as fotos do chamado na
  chamada de serviço e as fotos de saída e devolução do varejo na nota do fechamento. Nome do arquivo: `ASTER-MOV-<nº>-<ordem>-<legenda>`.
  Exige a pasta de anexos configurada no B1 (Inicialização › Geral › Caminho). As fotos continuam no Áster.
- **Conferência de séries:** em Integração SAP B1 › Conferência de séries, cada equipamento com item e nº de série mostra onde o Áster diz que ele está
  e o último documento nativo (entrega, devolução ou transferência). Locado sem remessa válida, ou no pátio sem o retorno, aparece com o botão
  "Gerar no B1"; documento cancelado no B1 também é apontado. O simulador do B1 recusa remessa de série que já está com cliente, como o B1 real.
- **Parâmetros por filial (locação para empresas):** em Configurações › Parâmetros, "Valores para" lista as filiais do SAP B1 (BusinessPlaces).
  Valem por filial (`NOME@F<BPLId>`): nome nos impressos, conferência e alçada de abono do faturamento, conferência e foto da leitura de campo,
  foto obrigatória na vistoria e os prazos de SLA. A regra usa a filial do contrato, da OS ou do chamado (`daFilial` em `server/src/config/catalogo.js`).
- **Parâmetros por loja:** em Configurações › Parâmetros › Varejo, os parâmetros marcados podem ter valor próprio por loja (`NOME@LOJA`); vazio usa o geral.
- **Multas:** a multa de um carro do varejo encontra a locação pela data e hora e traz o condutor principal com a CNH (para a indicação).
  "Repassar" emite na hora a nota da multa mais a taxa administrativa (`VAR_MULTA_TAXA`, item `VAR_ITEM_MULTA`) para o cliente no SAP B1.
- **Acordos corporativos:** a empresa (cliente do SAP) tem tabela de preço própria e pode dispensar a garantia. Na retirada pelo acordo o cliente
  do contrato é a empresa e o condutor é o funcionário. Com fatura mensal, o fechamento não cobra no balcão; em Contratos de varejo ›
  Fatura mensal dos acordos sai uma nota por empresa no SAP B1, com uma linha por cobrança (contrato, placa e condutor). Estrutura `@SPS_LACO`.
- **Pedágios:** em Varejo › Pedágios importa-se o extrato da tag (placa; data e hora; praça; valor — colado ou arquivo CSV; repetidas são ignoradas).
  Cada passagem acha a locação pela placa e pelo horário: carro em uso entra na devolução; devolvido ou de acordo ainda não faturado entra no contrato;
  fechado é repassado em nota própria no SAP B1 (item `VAR_ITEM_PEDAGIO`, taxa `VAR_PED_TAXA` por passagem); sem locação no horário é custo da empresa.
  Estrutura `@SPS_LPED`.
- **Painel:** com o varejo ligado, o painel ganha o bloco da loja (ocupação, diária média, receita por carro/dia, venda de proteções, não comparecimento,
  carros parados em preparação — alerta `VAR_PREP_ALERTA_H` —, receita extra na devolução e equilíbrio entre lojas). Os carros do varejo saem
  da ocupação da locação para empresas, e no segmento só varejo o painel mostra apenas o bloco do varejo.
- **Gateway de pagamento:** em aberto (`VAR_GATEWAY`). O adaptador `SIMULADO` (`server/src/services/pagamentos.js`) aprova tudo, menos cartão final 0000;
  o adaptador real implementa `preAutorizar`, `capturar`, `cancelar`, `cobrarPix` e `devolverPix`.
- Estruturas: `@SPS_LLOJ`, `@SPS_LCAT`, `@SPS_LTAR`/`@SPS_LTA1`, `@SPS_LADI`, `@SPS_LTRL`, UDOs `SPSLRES` (reserva) e `SPSLRAC` (contrato, com condutores,
  cobranças e pagamentos). Rotas em `/api/var/*`. Perfis novos: Atendente de balcão e Supervisor de loja.

## Integração com o SAP B1 (telas nativas)

Mapa completo, pré-requisitos e roteiro de homologação em `docs/integracao-b1/01-mapa-nativo.md`.
Resumo: o B1 recebe o que tem tela própria, e o Áster guarda só as regras de locação.

| Evento no Áster | Objeto nativo no B1 |
|---|---|
| Entrega / devolução / substituição | Entrega (NF de remessa) e Devolução ligada à entrega, com nº de série; ou Transferência de estoque |
| Faturamento | Esboço, pedido ou NF com série, boleto (forma de pagamento), condição, vendedor, projeto e endereço de entrega do contrato |
| Chamado | Chamada de serviço (Cartão de equipamento, relatórios de serviço) |
| OS agendada | Atividade do técnico, ligada à chamada |
| OS com cobrança | Esboço de NF de serviço |

Tela **Configuração › Integração SAP B1**:
- **Prontidão**: verifica, sem gravar nada, as estruturas, o de-para e os cadastros nativos, e cria o que falta.
- **De-para**: listas vindas do B1.
- **Monitor**: falha no B1 não desfaz a operação do Áster; o envio fica para reprocessar.
- **Equipamentos do B1**: cria ativos a partir dos números de série.

## API (principais rotas)

`/api/auth/*` · `/api/dashboard` · `/api/assets` · `/api/assets/availability` · `/api/families` · `/api/rules` ·
`/api/contracts` · `/api/contracts/:id/status` · `/api/movements` · `/api/readings` · `/api/readings/import` ·
`/api/fines` · `/api/billing` · `/api/billing/generate` · `/api/billing/installment/:code/release` · `/api/jobs/:id` · `/api/admin/*` ·
`/api/tickets` · `/api/tickets/:id/interactions` · `/api/tickets/:id/order` · `/api/orders` · `/api/orders/:id/{schedule,start,quote,conclude,cancel}` ·
`/api/preventive` · `/api/technicians` · `/api/plans` · `/api/surveys` · `/api/assets/:code/history` · `/api/aftersales/dashboard` ·
`/api/public/survey/:code` (sem login) ·
`/api/b1/lists` · `/api/b1/addresses/:card` · `/api/integration/{structure,readiness,log,serials}` · `/api/integration/log/:code/retry` · `/api/integration/serials/import` ·
`/api/readings/{field,review,rented,mine}` · `/api/readings/:code/review` · `/api/timesheet` · `/api/operators` · `/api/billing/liberar` ·
`/api/vehicle-docs` · `/api/vehicle-docs/{calendar,:code/pay,:code/exempt}` · `/api/maintenance/indicators` · `/api/geo/{policy,accept,position,map}` · `/api/alerts` ·
`/api/portal/accesses` · `/api/portal/qr-labels` · `/api/public/portal/*` e `/api/public/qr/:tk` (portal do cliente, sem login interno) · `/api/preventive/overdue` ·
`/api/config` · `/api/var/{cadastros,tarifas,disponibilidade,cotacao,reservas,quadro,contratos}` · `/api/var/contratos/:id/{devolver,fechar}` · `/api/var/carros/:code/liberar`

## Próximos passos

- Modo offline no celular.
- Proposta e pré-contrato a partir de cotação e pedido do B1.
- Adaptadores reais de e-mail (SMTP ou serviço) e WhatsApp Business (modelos aprovados) para os avisos.
- Pós-venda, próxima etapa: app do técnico offline, SLA em horário comercial, mapa com serviço de mapas licenciado e contrato de manutenção de equipamento do cliente.
- Adaptador do boleto real (add-on bancário da Macromaq) no lugar do simulado; a tela e as regras de 2ª via já estão prontas.
- Varejo, fase 2: gateway de pagamento definido, reserva pelo site/app.
- Teste de carga, teste de invasão e homologação com cliente piloto.
