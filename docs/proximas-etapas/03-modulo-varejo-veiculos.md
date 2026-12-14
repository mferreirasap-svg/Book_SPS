# Áster Rental — módulo de varejo de veículos (escopo)

> Proposta de escopo para atender locadoras de carro de balcão (aluguel por diária para pessoa física e empresas).
> Hoje o Áster cobre locação de máquinas e frota para empresas (contrato mensal, franquia de km). Este módulo
> acrescenta o que muda no varejo: reserva por categoria, balcão, cartão/caução, proteções, devolução em outra loja e sinistro.
> Tamanhos: P (pequeno), M (médio), G (grande). As estimativas são de ordem de grandeza, a validar.

## 1. O que muda em relação ao que já temos

| | Frota para empresas (hoje) | Varejo de veículos (novo) |
|---|---|---|
| Cliente | Empresa, contrato longo | Pessoa física ou empresa, locação de dias |
| O que se aluga | Um veículo específico (placa) | Uma **categoria** (o carro é escolhido na retirada) |
| Preço | Mensalidade + franquia de km | **Tarifário** por categoria, loja, período, canal e plano de km |
| Garantia | Crédito / contrato | **Caução ou pré-autorização no cartão** |
| Cobrança | Fatura mensal (SAP) | Na devolução, no cartão, com fechamento imediato |
| Local | Obra / base do cliente | **Lojas**: retira numa, pode devolver em outra |
| Risco | Avaria na devolução | **Proteções** vendidas no balcão e **sinistro** |

## 2. Processo de ponta a ponta

1. **Reserva** (balcão, telefone, site/app, agências e parceiros): categoria, loja e datas de retirada e devolução, plano de km, proteções, acessórios.
2. **Retirada no balcão**: cadastro rápido do cliente e dos condutores (CNH), garantia no cartão, escolha do carro da categoria (ou upgrade), vistoria com fotos, contrato assinado.
3. **Contrato aberto**: prorrogação, troca de carro, avarias, chamados (pneu, pane) — o pós-venda atual serve.
4. **Devolução** (mesma ou outra loja): km, combustível, horário (tolerância e horas extras), limpeza, avarias.
5. **Fechamento**: cálculo final, cobrança no cartão, documento no SAP, liberação ou captura da caução.
6. **Depois**: multas (já temos), pedágio, sinistro e cobrança de avarias.

## 3. Funcionalidades

### 3.1 Cadastros — M
- **Lojas** (ligadas a filial e depósito do SAP), horário de funcionamento, taxa de devolução em outra loja (matriz loja × loja).
- **Categorias/grupos** de carro (ex.: econômico, intermediário, SUV, utilitário), com o padrão ACRISS opcional; reaproveita "famílias".
- **Tarifário**: diária, semanal e mensal por categoria × loja × temporada × canal; km livre ou controlado (franquia por dia e valor do km);
  hora extra e tolerância; acordos corporativos (tarifa negociada por cliente).
- **Proteções e adicionais**: proteção do carro (com franquia), terceiros, acidentes pessoais, condutor adicional, cadeirinha, GPS, taxa de lavagem e de reabastecimento.

### 3.2 Reservas e disponibilidade — G
- Disponibilidade por **categoria × loja × período** (carros da loja, chegadas previstas, em manutenção), com limite de overbooking configurável.
- Reserva com cotação, confirmação por e-mail/WhatsApp, alteração, cancelamento e **no-show** (regra de cobrança).
- Upgrade gratuito ou pago na retirada.
- API de reservas para site/app e parceiros (a API com chave da versão 7 é a base).

### 3.3 Balcão: retirada — G
- Cliente pessoa física ou jurídica (parceiro de negócio no SAP), condutores com **CNH** (validade, categoria, tempo mínimo de habilitação e idade mínima por categoria).
- **Garantia**: pré-autorização no cartão (via gateway, sem guardar o número do cartão) ou caução por PIX.
- Escolha do carro na categoria, **vistoria com fotos e combustível** (já temos), assinatura do contrato (já temos), contrato de adesão impresso ou digital.
- Funciona no tablet do balcão e do pátio (e offline, com o offline da plataforma Áster).

### 3.4 Devolução e fechamento — M
- Leitura de km e combustível, horário, vistoria comparada com a da retirada (fotos lado a lado), avarias.
- Cálculo final: diárias, horas extras, km excedente, combustível, devolução em outra loja, adicionais, avarias (orçamento ou tabela).
- Cobrança no cartão (captura da pré-autorização e diferença), recibo, documento no SAP, baixa da caução.
- Carro volta para "disponível" na loja de devolução (transferência de depósito no SAP quando muda de loja).

### 3.5 Sinistro e avarias — M
- Registro do sinistro: data, local, boletim de ocorrência, fotos, terceiros envolvidos, carro reserva.
- Cobrança da **franquia** da proteção contratada (ou do valor total sem proteção), acordo de parcelamento.
- Acompanhamento com seguradora/oficina (reaproveita OS e oficina da versão 6) e indisponibilidade do carro.

### 3.6 Multas e pedágio — P
- Multas: já temos a identificação do condutor pela placa e data. Acrescentar a **indicação do condutor ao órgão** (prazo) e a taxa administrativa.
- Pedágio e estacionamento por tag: importação do extrato e repasse ao contrato do período.

### 3.7 Frota no varejo — M
- Ocupação por categoria e loja, **transferência entre lojas** (equilíbrio de frota).
- Ciclo de vida: compra, emplacamento, preventivas por km (já temos), documentação (já temos), **desmobilização e venda de seminovos**
  (ativo imobilizado no SAP: baixa e nota de venda).
- Telemetria/rastreador pela API (já temos a entrada de leituras).

### 3.8 Indicadores — P
- Ocupação (frota alugada ÷ disponível), diária média, receita por carro disponível, no-show, km médio por locação,
  receita de proteções e adicionais, avarias e sinistros por categoria.

## 4. O que se reaproveita do Áster atual

| Já existe | Uso no varejo |
|---|---|
| Ativos tipo Veículo (placa, chassi, Renavam), famílias | Frota e categorias |
| Movimentação com checklist, fotos, combustível e assinatura | Vistoria de retirada e devolução |
| Regras de cobrança e memória de cálculo | Base para o tarifário e o fechamento |
| Multas com identificação do condutor | Multas do varejo |
| Documentação de veículos, preventivas, oficina | Frota |
| Pós-venda (chamados, OS), portal, QR | Assistência durante a locação |
| Integração SAP (parceiros, filiais, depósitos, documentos) e API com chave | Lojas, clientes, cobrança, canais |

Estimativa: cerca de **40% reaproveitado**; reserva, balcão, tarifário, cartão e sinistro são novos.

## 5. Integrações necessárias

| Integração | Para quê | Observação |
|---|---|---|
| Gateway de pagamento (adquirente) | Pré-autorização, captura, estorno, link de pagamento | Tokenização: o Áster nunca guarda o número do cartão (PCI) |
| PIX | Caução e pagamento | Pelo mesmo gateway ou banco |
| Consulta de CNH e de crédito | Validar condutor e risco | Serviço contratado pela locadora |
| Assinatura digital | Contrato à distância | Opcional; no balcão a assinatura na tela já existe |
| Canais de venda (site, app, agências, comparadores) | Reservas | Pela API de reservas |
| Tag de pedágio | Repasse de pedágio | Importação de extrato |
| SAP B1 | Cliente, recebimento com cartão, documento fiscal, transferência entre lojas, ativo imobilizado | Recebimento e conciliação de cartão no financeiro do B1 |

## 6. Pontos legais e fiscais a validar

- **Documento fiscal**: locação de bem móvel não é serviço (sem ISS), então o documento costuma ser fatura/recibo de locação; as proteções e adicionais podem ter outro tratamento. **Validar com o contador.**
- **LGPD**: CNH, documentos e fotos do cliente; prazo de guarda e consentimento.
- **Código de Defesa do Consumidor**: contrato de adesão claro, regras de caução, no-show e franquia informadas antes da reserva.
- **Cartão (PCI-DSS)**: só token do gateway.

## 7. Fases sugeridas

| Fase | Conteúdo | Tamanho |
|---|---|---|
| 1 — Balcão | Lojas, categorias, tarifário, reserva interna, retirada (CNH, caução, vistoria, contrato), devolução e fechamento com cobrança por link/cartão | G |
| 2 — Canais e riscos | Proteções e adicionais completos, sinistro, multas com indicação ao órgão, pedágio, devolução em outra loja com transferência | M + M |
| 3 — Escala | API de reservas para site/app e agências, upgrade e overbooking, indicadores de receita, seminovos | M + M |

## 8. Perguntas para decidir antes de começar

1. O público é só varejo ou também corporativo de curto prazo (acordos tarifários)?
2. Quantas lojas e quantos carros? Há franquias (lojas de terceiros)?
3. Qual adquirente/gateway a locadora usa? Caução por cartão, PIX ou os dois?
4. Proteções próprias ou de seguradora parceira?
5. Venda online desde o início ou só balcão na fase 1?
6. Como é emitido hoje o documento fiscal da locação e das proteções?
7. Precisa vender seminovos pelo mesmo sistema?
