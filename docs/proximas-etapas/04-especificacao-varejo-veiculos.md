# Áster Rental — Varejo de veículos: especificação técnica

> **Para:** time de desenvolvimento · **Origem:** escopo em `03-modulo-varejo-veiculos.md` · **Situação:** fase 1 implementada no protótipo (versão 9; gateway de pagamento em aberto, adaptador simulado)
> **Base:** segue as convenções do Áster Rental (servidor Node, SAP B1 pela Service Layer, prefixo `SPS_L`, instalador idempotente,
> parâmetros em `@SPS_LCFG`, auditoria, controle de versão do registro `U_Versao`, chave de idempotência nas gravações).

## Sumário

1. [Objetivo e escopo](#1-objetivo-e-escopo)
2. [Princípios de arquitetura](#2-princípios-de-arquitetura)
3. [Processos e estados](#3-processos-e-estados)
4. [Modelo de dados no SAP B1](#4-modelo-de-dados-no-sap-b1)
5. [Integração com o SAP B1 por evento](#5-integração-com-o-sap-b1-por-evento)
6. [Parametrização](#6-parametrização)
7. [Regras de cálculo](#7-regras-de-cálculo)
8. [Integrações externas](#8-integrações-externas)
9. [Permissões e perfis](#9-permissões-e-perfis)
10. [API](#10-api)
11. [Telas](#11-telas)
12. [Requisitos não funcionais](#12-requisitos-não-funcionais)
13. [Critérios de aceite](#13-critérios-de-aceite)
14. [Plano de entregas](#14-plano-de-entregas)
15. [Pontos em aberto](#15-pontos-em-aberto)

---

## 1. Objetivo e escopo

Permitir que o Áster atenda **locadoras de veículos de balcão**: aluguel por categoria, em lojas, por diárias, com garantia no
cartão, proteções, devolução em outra loja e sinistro. O módulo convive com a locação B2B atual (contratos mensais) na mesma base.

**Dentro do escopo:** lojas, categorias, tarifário, adicionais e proteções, reservas, balcão (retirada e devolução), fechamento e
cobrança, pagamentos (cartão, PIX, faturado), transferência entre lojas, sinistro, multas e pedágio, indicadores, integração SAP B1.

**Fora do escopo (nesta versão):** programa de fidelidade, assinatura de carro (já coberta pelo contrato mensal B2B),
precificação dinâmica automática (revenue management), aplicativo próprio do cliente final (a API atende o site/app da locadora).

**Glossário**

| Termo | Significado |
|---|---|
| Categoria | Grupo de carros equivalentes que o cliente reserva (ex.: econômico com ar). Código ACRISS opcional. |
| Reserva | Pedido de um carro de uma categoria, em uma loja e período. Não tem carro definido. |
| Contrato de varejo (RAC) | Contrato aberto na retirada, com o carro definido. Fechado na devolução. |
| Garantia | Pré-autorização no cartão ou caução (PIX/dinheiro) que cobre o risco da locação. |
| Proteção | Adicional que limita a responsabilidade do cliente em avaria/roubo a uma franquia. |
| Loja | Ponto de retirada/devolução. Corresponde a uma filial e a um depósito no SAP B1. |

---

## 2. Princípios de arquitetura

1. **Objeto nativo primeiro.** Cliente, documento de cobrança, recebimento, transferência, ativo imobilizado e plano de contas ficam
   em objetos nativos do B1. Tabelas de usuário só para o que o B1 não tem (reserva, contrato de varejo, tarifário, sinistro).
2. **Tudo pela Service Layer**, nunca no banco. Falha no B1 não desfaz a operação do balcão: vai para o **monitor de integração**
   (`@SPS_LINT`) e é reprocessada (mesmo mecanismo atual).
3. **Toda regra é parâmetro ou cadastro** (seção 6). Nenhum valor de negócio fixo no código.
4. **Parâmetro por loja.** Os parâmetros do módulo aceitam valor geral e valor por loja (seção 6.1).
5. **Dados sensíveis fora do B1:** número de cartão nunca é gravado (só o token do gateway); fotos da CNH e da vistoria vão para
   anexos (`Attachments2`); posições de GPS e logs de alto volume no banco do Áster.
6. **Reaproveitamento:** ativos (`@SPS_LATV`), movimentações com vistoria (`@SPS_LMOV`), multas (`@SPS_LMUL`), chamados e OS,
   oficina, documentação de veículos, preventivas, monitor de integração, API com chave e auditoria.
7. **Concorrência:** reserva de carro e abertura de contrato usam `U_Versao` (bloqueio otimista) e trava do ativo, como na entrega B2B.

---

## 3. Processos e estados

### 3.1 Fluxo principal

```
Cotação ─► Reserva ─► Retirada (abre RAC) ─► Contrato aberto ─► Devolução ─► Fechamento ─► Pós-locação
                │                               │                                        (multas, pedágio, sinistro, avarias)
                └► Cancelamento / No-show       └► Prorrogação / troca de carro / sinistro
```

### 3.2 Estados

| Objeto | Estados | Transições |
|---|---|---|
| Reserva (`U_Status`) | `PEN` aguardando garantia · `CNF` confirmada · `ATD` atendida (virou contrato) · `CAN` cancelada · `NSH` no-show | PEN→CNF (garantia ok ou dispensada) · CNF→ATD (retirada) · PEN/CNF→CAN · CNF→NSH (após tolerância) |
| Contrato de varejo (`U_Status`) | `ABE` aberto · `DEV` devolvido (vistoria feita) · `FEC` fechado (cobrado) · `CAN` cancelado | ABE→DEV→FEC · ABE→CAN (só antes de sair da loja) · FEC→ABE (reabrir, com permissão) |
| Ativo (`@SPS_LATV.U_Status`) | atuais `DIS` `LOC` `MAN` `RES` `BAI` + **novos** `PRE` em preparação (limpeza/abastecimento) · `TRA` em trânsito entre lojas · `VEN` à venda | DIS→LOC (retirada) · LOC→PRE (devolução) · PRE→DIS (liberado) · DIS→TRA→DIS (transferência) · DIS→VEN→BAI |
| Pagamento (`@SPS_LRA3.U_Status`) | `PEN` `OK` `NEG` (negado) `EST` (estornado) `EXP` (pré-autorização expirada) | via gateway e webhook |
| Sinistro | `ABE` · `ANL` em análise · `ACO` acordo com cliente · `SEG` com seguradora · `ENC` encerrado | |

---

## 4. Modelo de dados no SAP B1

Convenção: tabelas `@SPS_L*`; tipo **MasterData** (cadastro com `Code`), **Document** (numeração automática, `DocEntry`/`DocNum`,
linhas filhas `DocumentLines`) ou **NoObject** (tabela simples). Tipos de campo: A = alfanumérico (tamanho), N = inteiro,
D = data, M = medida/decimal, P = preço, S = valor, T = texto longo. Datas com hora são gravadas em A16 (`AAAA-MM-DDTHH:MM`), como no restante do Áster.

### 4.1 Objetos nativos usados

| Objeto B1 | Tabela | Uso no varejo |
|---|---|---|
| Parceiros de negócio | OCRD / CRD1 | Cliente pessoa física/jurídica, empresa pagadora (corporativo), agências (fornecedor), seguradoras |
| Filiais | OBPL | Cada loja pertence a uma filial |
| Depósitos | OWHS | Cada loja = um depósito (posição da frota) |
| Itens | OITM | Itens de faturamento (diária por categoria, km, taxas, proteções, adicionais); veículo como item com nº de série ou ativo imobilizado |
| Esboço / Nota fiscal de saída | ODRF / OINV | Documento de cobrança do contrato de varejo |
| Contas a receber (recebimento) | ORCT (+ RCT3 cartão) | Pagamentos em cartão, PIX e dinheiro; caução recebida por conta |
| Contas a pagar (pagamento) | OVPM | Devolução de caução em PIX/dinheiro |
| Cartões de crédito | OCRC / OCRP | Bandeiras e formas de pagamento (mapeadas no parâmetro) |
| Transferência de estoque | OWTR | Carro mudando de loja (opcional, parâmetro) |
| Ativo imobilizado | OITM (itFixedAssets) / OACQ / ORTI | Compra, depreciação e baixa/venda de seminovo (conforme versão e localização) |
| Anexos | OATC | Fotos da vistoria, CNH, BO, comprovantes |
| Chamada de serviço / Atividade | OSCL / OCLG | Já usados pelo pós-venda |

### 4.2 Campos de usuário em objetos nativos

| Tabela | Campo | Tipo | Descrição |
|---|---|---|---|
| OCRD | `U_SPS_Varejo` | A1 (S/N) | Cliente cadastrado pelo balcão/varejo |
| OCRD | `U_SPS_DtNasc` | D | Data de nascimento (pessoa física) |
| OCRD | `U_SPS_Bloqueio` | A100 | Motivo de bloqueio para locação (vazio = liberado) |
| OCRD | `U_SPS_Acordo` | A30 | Tarifário corporativo do cliente (código em `@SPS_LTAR`) |
| OWHS | `U_SPS_Loja` | A20 | Loja do Áster ligada ao depósito |
| OINV / ODRF | `U_SPS_RacEntry` | N | Contrato de varejo de origem |
| OINV / ODRF | `U_SPS_SinEntry` | N | Sinistro de origem (cobrança de franquia/dano) |
| ORCT / OVPM | `U_SPS_RacEntry` | N | Contrato de varejo |
| ORCT / OVPM | `U_SPS_TransId` | A60 | Identificador da transação no gateway |
| OWTR | `U_SPS_TrfCode` | A30 | Transferência entre lojas (`@SPS_LTRF`) |

### 4.3 Campos novos em tabelas do Áster

| Tabela | Campo | Tipo | Descrição |
|---|---|---|---|
| `@SPS_LATV` | `CatVar` | A20 | Categoria de varejo do veículo |
| `@SPS_LATV` | `Loja` | A20 | Loja onde o carro está (ou para onde vai) |
| `@SPS_LATV` | `Tanque` | M | Capacidade do tanque (litros) — cálculo de combustível |
| `@SPS_LATV` | `Tag` | A30 | Número da tag de pedágio |
| `@SPS_LATV` | `DtCompra` / `KmVenda` | D / M | Ciclo de vida: compra e km para desmobilizar |
| `@SPS_LATV` | `Varejo` | A1 | Carro disponível para o varejo (S/N) — a mesma frota pode servir B2B e varejo |
| `@SPS_LMOV` | `RacEntry` | N | Movimentação (vistoria) ligada ao contrato de varejo |
| `@SPS_LMOV` | `Loja` | A20 | Loja da vistoria |
| `@SPS_LMUL` | `RacEntry` | N | Multa de contrato de varejo |
| `@SPS_LMUL` | `DtIndic` / `IndicSt` | D / A3 | Indicação do condutor ao órgão (data e situação) |
| `@SPS_LMUL` | `TaxaAdm` | S | Taxa administrativa cobrada |
| `@SPS_LCHA`, `@SPS_LOS` | `RacEntry` / `SinEntry` | N | Ligação com contrato de varejo e sinistro |

### 4.4 Tabelas e objetos novos

#### `@SPS_LLOJ` — Lojas (MasterData)

| Campo | Tipo | Descrição |
|---|---|---|
| Code / Name | — | Código e nome da loja |
| `Filial` | N | Filial (BPLId) |
| `Deposito` | A8 | Depósito (WhsCode) |
| `Endereco`, `Cidade`, `UF`, `Fone`, `Email` | A | Contato |
| `Lat`, `Lon` | A20 | Coordenadas (mapa, rota de transferência) |
| `Horario` | T | Horário de funcionamento por dia da semana (JSON) |
| `Aeroporto` | A1 | Loja em aeroporto (para taxa e tarifário) |
| `AceitaDev` | A1 | Recebe devolução de outras lojas |
| `Ativa` | A1 | |

#### `@SPS_LCAT` — Categorias (MasterData)

| Campo | Tipo | Descrição |
|---|---|---|
| Code / Name | — | Código interno e nome comercial |
| `Acriss` | A4 | Código ACRISS (opcional) |
| `Exemplo` | A100 | "Ex.: Onix, HB20 ou similar" |
| `Passag`, `Portas`, `Malas` | N | Capacidade |
| `Cambio` | A1 | M/A |
| `ArCond` | A1 | S/N |
| `IdadeMin` | N | Idade mínima do condutor (sobrepõe o parâmetro) |
| `HabMin` | N | Anos mínimos de habilitação (sobrepõe o parâmetro) |
| `CnhCat` | A2 | Categoria de CNH exigida (B, C, D…) |
| `Ordem` | N | Posição na escada de upgrade |
| `Garantia` | S | Valor de garantia padrão da categoria |
| `ItemDiaria` | A50 | Item SAP da diária desta categoria |
| `Foto` | T | Imagem para site/app |
| `Ativa` | A1 | |

#### `@SPS_LTAR` / `@SPS_LTA1` — Tarifário (MasterData com linhas)

Cabeçalho:

| Campo | Tipo | Descrição |
|---|---|---|
| Code / Name | — | Ex.: `BALCAO-ALTA-2027` |
| `Canal` | A3 | `BAL` balcão · `SIT` site/app · `AGE` agência · `COR` corporativo · vazio = todos |
| `Loja` | A20 | Vazio = todas |
| `CardCode` | A15 | Acordo corporativo (cliente/empresa) |
| `VigIni` / `VigFim` | D | Vigência (temporada) |
| `DiasSem` | A7 | Dias da semana da retirada em que vale (ex.: `1234567`) |
| `Prioridade` | N | Desempate quando mais de uma tabela vale |
| `Ativa` | A1 | |

Linhas (`@SPS_LTA1`):

| Campo | Tipo | Descrição |
|---|---|---|
| `Categoria` | A20 | |
| `Plano` | A3 | `KML` km livre · `KMC` km controlado |
| `Diaria` | P | Valor da diária |
| `Semanal` / `Mensal` | P | Valor da diária a partir de 7 / 30 dias (vazio = usa a diária) |
| `KmDia` | M | Franquia de km por diária (plano KMC) |
| `VlrKm` | P | Valor do km excedente |
| `HoraExtra` | P | Valor da hora extra (vazio = fração da diária, ver parâmetro) |
| `DiasMin` / `DiasMax` | N | Faixa de dias em que a linha vale |

#### `@SPS_LADI` — Adicionais, proteções e taxas (MasterData)

| Campo | Tipo | Descrição |
|---|---|---|
| Code / Name | — | Ex.: `PROT-BASICA`, `CADEIRINHA`, `COND-ADIC`, `TX-RETORNO` |
| `Tipo` | A4 | `PROT` proteção · `ACES` acessório · `COND` condutor adicional · `TAXA` taxa · `SERV` serviço |
| `Cobranca` | A3 | `DIA` por diária · `LOC` por locação · `KM` · `PCT` percentual sobre as diárias |
| `Valor` | P | |
| `Teto` | P | Valor máximo por locação (opcional) |
| `Franquia` | S | Responsabilidade do cliente com esta proteção (tipo PROT) |
| `Cobre` | A30 | O que cobre: `CAR`, `ROUBO`, `TERC`, `VIDRO`, `APP` (lista) |
| `Obrig` | A1 | Obrigatório na locação |
| `Categorias` | A254 | Categorias em que vale (vazio = todas) |
| `Estoque` | N | Quantidade por loja controlada? (acessórios) |
| `ItemCode` | A50 | Item SAP de faturamento |
| `Canais` | A20 | Canais em que pode ser vendido |
| `Ativo` | A1 | |

#### `@SPS_LTRL` — Devolução em outra loja (NoObject)

`LojaOrig` A20 · `LojaDest` A20 · `Valor` P · `Permitido` A1.

#### `@SPS_LOVB` — Limite de reserva acima da frota (NoObject)

`Loja` A20 · `Categoria` A20 · `Pct` M (overbooking permitido) — vazio usa o parâmetro geral.

#### `@SPS_LRES` / `@SPS_LRE1` — Reserva (Document com linhas)

| Campo | Tipo | Descrição |
|---|---|---|
| `CardCode` | A15 | Cliente (opcional na reserva; obrigatório na retirada) |
| `Nome`, `Doc`, `Email`, `Fone` | A | Dados do cliente quando ainda não cadastrado |
| `Canal` | A3 | Origem da reserva |
| `Agencia` / `Voucher` | A15 / A50 | Agência ou parceiro e número do voucher (pré-pago) |
| `Categoria` | A20 | |
| `LojaRet` / `DtRet` | A20 / A16 | Retirada |
| `LojaDev` / `DtDev` | A20 / A16 | Devolução prevista |
| `Tarifa` / `Plano` | A30 / A3 | Tabela e plano de km aplicados na cotação |
| `ValorPrev` | S | Valor previsto (cotação congelada) |
| `Garantia` / `PreAutId` | A3 / A60 | Tipo de garantia e token da pré-autorização (se exigida na reserva) |
| `Status` | A3 | Seção 3.2 |
| `RacEntry` | N | Contrato gerado |
| `CorpCard` | A15 | Empresa pagadora (corporativo) |
| `Obs`, `Versao`, `Filial` | | |

Linhas `@SPS_LRE1` (adicionais da reserva): `Adicional` A30 · `Qtd` N · `Valor` P.

#### `@SPS_LRAC` / `@SPS_LRA1..3` — Contrato de varejo (Document com linhas)

Cabeçalho:

| Campo | Tipo | Descrição |
|---|---|---|
| `ResEntry` | N | Reserva de origem (vazio = walk-in) |
| `CardCode` / `CardName` | A15 / A100 | Cliente |
| `CorpCard` | A15 | Empresa pagadora (faturado) |
| `Canal` | A3 | |
| `LojaRet` / `DtRet` | A20 / A16 | Retirada efetiva |
| `LojaDevPrev` / `DtDevPrev` | A20 / A16 | Devolução prevista (muda na prorrogação) |
| `LojaDev` / `DtDev` | A20 / A16 | Devolução efetiva |
| `Categoria` / `CatCobrada` | A20 | Categoria reservada e categoria cobrada (upgrade) |
| `Ativo` / `Placa` | A50 / A10 | Carro entregue |
| `KmRet` / `KmDev` | M | |
| `CombRet` / `CombDev` | N | Nível em oitavos (0–8) ou litros, conforme parâmetro |
| `Tarifa` / `Plano` | A30 / A3 | |
| `MovRet` / `MovDev` | N | Vistorias (`@SPS_LMOV`) |
| `Garantia` | A3 | `CAR` cartão · `PIX` · `DIN` dinheiro · `FAT` faturado · `NEN` dispensada (com permissão) |
| `GarValor` / `PreAutId` / `PreAutSt` | S / A60 / A3 | Valor, token e situação da pré-autorização |
| `Total` / `Pago` / `Saldo` | S | |
| `DocType` / `DocEntry` / `DocNum` | A3 / N / N | Documento no SAP |
| `Termo` | A10 | Versão do contrato de adesão aceito |
| `Assinatura` | T | Assinatura na tela (PNG) |
| `Status`, `Versao`, `Filial`, `Obs` | | |

Linhas:

| Tabela | Campos | Uso |
|---|---|---|
| `@SPS_LRA1` Condutores | `Nome` A100 · `Doc` A20 · `DtNasc` D · `CNH` A20 · `CnhCat` A2 · `CnhVal` D · `CnhPrim` D (1ª habilitação) · `Principal` A1 · `Validado` A3 (consulta) · `Anexo` N | Condutor principal e adicionais |
| `@SPS_LRA2` Cobranças | `Tipo` A4 · `Descr` A150 · `Qtd` M · `Preco` P · `Total` S · `ItemCode` A50 · `Ref` A30 · `Memoria` T | Diárias, horas extras, km, combustível, retorno, adicionais, proteções, avarias, limpeza, multas, pedágio, descontos |
| `@SPS_LRA3` Pagamentos | `Data` A16 · `Forma` A3 · `Tipo` A6 (`PREAUT` `CAPT` `EST` `PAG` `CAUCAO` `DEVCAU`) · `Valor` S · `TransId` A60 · `Nsu` A30 · `Bandeira` A20 · `Parcelas` N · `Status` A3 · `DocB1` N | Movimento financeiro do contrato |

Tipos de cobrança (`@SPS_LRA2.Tipo`): `DIA` diárias · `HEX` horas extras · `KM` km excedente · `COMB` combustível · `RET` devolução em outra loja ·
`ADIC` adicional · `PROT` proteção · `AVA` avaria · `LIMP` limpeza · `MUL` multa · `PED` pedágio · `TAXA` outras taxas · `DESC` desconto (negativo).

#### `@SPS_LSIN` — Sinistro (Document)

| Campo | Tipo | Descrição |
|---|---|---|
| `RacEntry` / `Ativo` | N / A50 | |
| `Data` / `Local` | A16 / A150 | |
| `Tipo` | A3 | `COL` colisão · `ROU` roubo · `FUR` furto · `VID` vidros · `TER` dano a terceiro · `OUT` |
| `BO` | A50 | Boletim de ocorrência |
| `Terceiros` | T | Dados dos envolvidos (JSON) |
| `Protecao` / `Franquia` | A30 / S | Proteção contratada e franquia aplicável |
| `VlrDano` / `VlrCliente` | S | Orçamento do dano e valor cobrado do cliente |
| `Seguradora` / `NumSeg` | A15 / A50 | Parceiro e número do sinistro na seguradora |
| `OsEntry` | N | OS da oficina (versão 6) |
| `Reserva` | N | Contrato do carro reserva |
| `Status`, `Fotos` (anexos), `Obs` | | |

#### Outras tabelas

| Tabela | Tipo | Campos | Uso |
|---|---|---|---|
| `@SPS_LTRF` | NoObject | `Ativo` · `LojaOrig` · `LojaDest` · `DtSaida` · `DtCheg` · `Motorista` · `KmSai` · `KmCheg` · `Status` · `DocB1` | Transferência de carro entre lojas |
| `@SPS_LPED` | NoObject | `Placa` · `DataHora` · `Local` · `Valor` · `RacEntry` · `Status` (`REP` a repassar · `FAT` cobrado · `SEM` sem contrato) · `Lote` | Pedágio e estacionamento por tag |
| `@SPS_LTER` | NoObject | Code = versão · `Texto` T · `VigIni` D | Versões do contrato de adesão |
| `@SPS_LAVT` | NoObject | `Peca` · `Gravidade` · `Valor` · `Categoria` | Tabela de avarias (valor padrão por peça e gravidade) |

**Total do módulo:** 13 tabelas novas (6 com objeto de usuário), ~25 campos em tabelas do Áster e ~12 campos em objetos nativos.
Tudo entra no instalador (`Integração SAP B1 › Prontidão`), que cria só o que falta.

---

## 5. Integração com o SAP B1 por evento

| # | Evento no Áster | Objeto B1 (Service Layer) | Quando | Conteúdo | Se falhar |
|---|---|---|---|---|---|
| 1 | Cliente novo no balcão | `BusinessPartners` (cCustomer) | Na gravação | `FederalTaxID` (CPF/CNPJ), endereço, e-mail, telefone, `GroupCode` = `VAR_GRUPO_BP`, `PayTermsGrpCode` = `VAR_COND_PGTO`, UDFs 4.2. Busca por documento antes de criar (sem duplicar). | Bloqueia a retirada (cliente é obrigatório no documento) |
| 2 | Caução PIX/dinheiro recebida | `IncomingPayments` por conta (sem nota) | Na retirada | `CardCode`, `TransferAccount`/`CashAccount` dos parâmetros, `U_SPS_RacEntry`, `U_SPS_TransId` | Monitor; contrato segue |
| 3 | Pré-autorização no cartão | — (só gateway) | Na retirada | Nada no B1 até a captura | — |
| 4 | Carro muda de loja | `StockTransfers` (se `VAR_TRF_DOC_B1 = S`) | Na chegada | Item/série do bem, depósito origem → destino, `U_SPS_TrfCode` | Monitor |
| 5 | Fechamento do contrato | `Drafts` ou `Invoices` (`VAR_DOC_B1`) | No fechamento | Linhas de `@SPS_LRA2` com `ItemCode` de cada tipo; `BPL_IDAssignedToInvoice` da loja; `Usage`/série dos parâmetros; `U_SPS_RacEntry`. Proteções em documento separado se `VAR_PROT_DOC_SEPARADO = S`. Faturado: `CardCode` = empresa pagadora e condição do acordo. | Contrato fica `FEC` com pendência no monitor |
| 6 | Captura do cartão / pagamento | `IncomingPayments` com `PaymentCreditCards` | Após o documento | `CreditCard` pela bandeira (`VAR_CARTAO_MAP`), `VoucherNum` = NSU, `NumOfPayments`, `PaymentInvoices` → documento do item 5 | Monitor (pagamento já capturado no gateway) |
| 7 | Caução usada para pagar | Reconciliação do recebimento por conta (item 2) com a nota | No fechamento | `InternalReconciliations` ou recebimento novo usando o saldo | Monitor |
| 8 | Devolução de caução | `VendorPayments`/pagamento ao cliente ou estorno do recebimento | No fechamento | Valor não usado | Monitor |
| 9 | Multa / pedágio após o fechamento | `Invoices` (ou rascunho) + cobrança no cartão tokenizado ou boleto (`VAR_MULTA_COBRANCA`) | Ao repassar | Item da multa/pedágio + taxa administrativa | Monitor |
| 10 | Sinistro: reparo | OS da oficina → `InventoryGenExits` (peças) e `PurchaseOrders` (terceiros) — já existe na versão 6 | Na conclusão da OS | Centro de custo do carro | Monitor |
| 11 | Sinistro: cobrança | `Invoices` ao cliente (franquia/dano) e/ou à seguradora | No acordo | `U_SPS_SinEntry` | Monitor |
| 12 | Venda de seminovo | Nota de saída do item de ativo e baixa do ativo (`AssetRetirement`/documento equivalente da versão do B1 do cliente) | Na venda | Item `itFixedAssets`, valor de venda | Validar por versão/localização |
| 13 | Chamados e OS durante a locação | `ServiceCalls` / `Activities` (já existe) | Como hoje | `U_SPS_RacEntry` | Monitor |

Leituras do B1 (listas e validações): filiais, depósitos, grupos de clientes, condições de pagamento, cartões (`CreditCards`),
contas (PIX/caixa), utilizações, séries, itens de faturamento. A tela **De-para** ganha a seção "Varejo".

---

## 6. Parametrização

### 6.1 Como funciona

- **Parâmetro geral:** `@SPS_LCFG`, `Code` = nome do parâmetro (ex.: `VAR_TOLER_MIN`).
- **Parâmetro por loja:** mesmo nome com sufixo `@LOJA` (ex.: `VAR_TOLER_MIN@CNF01`). O serviço lê primeiro o da loja, depois o geral, depois o padrão do código.
- **Por cadastro:** categoria (idade, habilitação, garantia), tarifário, adicionais, taxas entre lojas, tabela de avarias e overbooking por loja × categoria.
- **Tela:** Administração › Parâmetros › Varejo, com filtro "geral / por loja" e histórico na auditoria.

### 6.2 Parâmetros

| Parâmetro | Padrão | Por loja | O que controla |
|---|---|---|---|
| **Geral** | | | |
| `VAR_ATIVO` | `N` | | Liga o módulo de varejo |
| `VAR_CANAIS` | `BAL;SIT;AGE;COR` | | Canais de venda em uso |
| **Reserva** | | | |
| `VAR_RES_GARANTIA` | `N` | ✓ | Exigir garantia já na reserva |
| `VAR_OVERBOOKING_PCT` | `0` | ✓ | % de reservas acima da frota disponível (sobreposto por `@SPS_LOVB`) |
| `VAR_CANCEL_GRATIS_H` | `24` | | Horas antes da retirada para cancelar sem cobrança |
| `VAR_NOSHOW_MODO` | `NAO` | ✓ | `NAO` · `DIARIA` (cobra 1 diária) · `VALOR` (cobra `VAR_NOSHOW_VALOR`) |
| `VAR_NOSHOW_VALOR` | `0` | ✓ | |
| `VAR_NOSHOW_TOLER_MIN` | `120` | ✓ | Minutos após o horário para virar no-show |
| `VAR_UPGRADE_AUTO` | `S` | ✓ | Sem carro na categoria, oferecer a próxima (`Ordem`) sem custo |
| **Condutor** | | | |
| `VAR_IDADE_MIN` | `21` | | Idade mínima (categoria pode exigir mais) |
| `VAR_HAB_MIN_ANOS` | `2` | | Tempo mínimo de habilitação |
| `VAR_CNH_CONSULTA` | `N` | | Consultar CNH no serviço contratado |
| `VAR_COND_ADIC_ITEM` | `COND-ADIC` | | Adicional cobrado por condutor extra |
| **Garantia e pagamento** | | | |
| `VAR_GARANTIA_FORMAS` | `CAR;PIX` | ✓ | Formas aceitas |
| `VAR_GARANTIA_VALOR` | `categoria` | ✓ | `categoria` (usa `@SPS_LCAT.Garantia`) ou valor fixo |
| `VAR_GARANTIA_PCT` | `0` | | % do valor previsto somado à garantia |
| `VAR_PREAUT_DIAS` | `28` | | Validade da pré-autorização; acima disso, renovar |
| `VAR_CAUCAO_DEV_DIAS` | `0` | | Dias após o fechamento para devolver caução (aguardar multas) |
| `VAR_DISPENSA_GARANTIA` | `N` | | Permitir dispensa (exige permissão `var.dispensar_garantia`) |
| `VAR_PARCELAS_MAX` | `1` | | Parcelamento no cartão |
| **Tempo e quilometragem** | | | |
| `VAR_DIARIA_MODO` | `24H` | | `24H` (diárias de 24 h a partir da retirada) ou `CAL` (dia de calendário) |
| `VAR_TOLER_MIN` | `59` | ✓ | Tolerância na devolução antes da hora extra |
| `VAR_HORAS_VIRA_DIARIA` | `5` | | A partir de quantas horas extras cobra uma diária |
| `VAR_HORA_EXTRA_FRAC` | `0,2` | | Fração da diária por hora extra (quando a tarifa não define) |
| `VAR_KM_ARRED` | `1` | | Arredondamento do km excedente |
| **Combustível e limpeza** | | | |
| `VAR_COMB_MODO` | `OITAVOS` | | `OITAVOS` ou `LITROS` |
| `VAR_COMB_PRECO_L` | `6,50` | ✓ | Preço do litro para reabastecimento |
| `VAR_COMB_TAXA` | `0` | ✓ | Taxa de serviço de reabastecimento |
| `VAR_LIMPEZA_ITEM` | `TX-LIMPEZA` | | Adicional cobrado em limpeza especial |
| **Devolução e vistoria** | | | |
| `VAR_DEV_OUTRA_LOJA` | `S` | | Permitir devolução em outra loja (`@SPS_LTRL` define valor e pares) |
| `VAR_VISTORIA_FOTOS_MIN` | `4` | ✓ | Fotos mínimas na retirada e na devolução |
| `VAR_AVARIA_MODO` | `TABELA` | | `TABELA` (`@SPS_LAVT`) ou `ORCAMENTO` (OS) |
| `VAR_PRE_LIBERA` | `MANUAL` | ✓ | Carro devolvido vai para `PRE` e é liberado `MANUAL` ou `AUTO` |
| **Documento e SAP B1** | | | |
| `VAR_DOC_B1` | `FAT` | | `RAS` rascunho · `FAT` nota · `NAO` só recebimento |
| `VAR_PROT_DOC_SEPARADO` | `N` | | Proteções em documento separado |
| `VAR_GRUPO_BP` | — | | Grupo de cliente no B1 |
| `VAR_COND_PGTO` | — | | Condição de pagamento padrão |
| `VAR_ITEM_KM`, `VAR_ITEM_HEX`, `VAR_ITEM_COMB`, `VAR_ITEM_RET`, `VAR_ITEM_AVA`, `VAR_ITEM_DESC` | — | | Itens de faturamento por tipo de cobrança |
| `VAR_USAGE`, `VAR_SERIE` | — | ✓ | Utilização e série do documento |
| `VAR_CONTA_PIX`, `VAR_CONTA_CAIXA` | — | ✓ | Contas contábeis do recebimento |
| `VAR_CARTAO_MAP` | `{}` | | Bandeira → código do cartão no B1 (JSON) |
| `VAR_TRF_DOC_B1` | `N` | | Gerar transferência de estoque entre lojas |
| **Pós-locação** | | | |
| `VAR_MULTA_TAXA_ADM` | `0` | | Taxa administrativa da multa |
| `VAR_MULTA_PRAZO_INDIC` | `30` | | Dias para indicar o condutor ao órgão |
| `VAR_MULTA_COBRANCA` | `CARTAO` | | `CARTAO` (token) · `BOLETO` · `MANUAL` |
| `VAR_PEDAGIO_TAXA` | `0` | | Taxa por passagem repassada |
| **Comercial** | | | |
| `VAR_DESC_ALCADA` | `10` | ✓ | % de desconto que o balcão dá sem supervisor |
| `VAR_TERMO_VERSAO` | — | | Versão vigente do contrato de adesão |
| `VAR_ASSINATURA` | `TELA` | | `TELA` ou `DIGITAL` (serviço externo) |

---

## 7. Regras de cálculo

### 7.1 Escolha da tarifa
Para (categoria, loja, canal, cliente, data de retirada, dias):
1. tabela do **acordo corporativo** do cliente (`OCRD.U_SPS_Acordo` ou `@SPS_LTAR.CardCode`);
2. tabelas ativas com `Canal` e `Loja` iguais (vazio = qualquer), vigência que contém a data e `DiasSem` com o dia da retirada;
3. maior `Prioridade`; empate: a mais específica (loja > canal > geral);
4. linha da categoria e plano com `DiasMin ≤ dias ≤ DiasMax`.
A cotação é **congelada na reserva** (`ValorPrev` e `Tarifa`); na retirada vale a tarifa da reserva, salvo mudança de categoria/período.

### 7.2 Diárias
- `VAR_DIARIA_MODO = 24H`: `dias = ceil((devolução − retirada − tolerância) / 24 h)`, mínimo 1.
- Horas além do último bloco de 24 h, acima da tolerância: até `VAR_HORAS_VIRA_DIARIA` horas = horas extras; acima = mais uma diária.
- Valor da diária pela faixa de dias da tarifa (diária, semanal, mensal).

### 7.3 Quilometragem
`km = KmDev − KmRet`; plano KMC: `excedente = max(0, km − KmDia × dias)`, arredondado por `VAR_KM_ARRED`, × `VlrKm`.

### 7.4 Combustível
`falta = CombRet − CombDev` (oitavos) → `litros = falta / 8 × Tanque` → `litros × VAR_COMB_PRECO_L + VAR_COMB_TAXA` (só se falta > 0).

### 7.5 Adicionais e proteções
`DIA` × dias (limitado ao `Teto`) · `LOC` uma vez · `KM` × km · `PCT` × total de diárias. Condutor adicional = adicional `COND` × condutores extras.

### 7.6 Devolução em outra loja
Valor de `@SPS_LTRL` (origem, destino); se o par não existir e `VAR_DEV_OUTRA_LOJA = S`, bloqueia a devolução para decisão do supervisor.

### 7.7 Avarias
`TABELA`: soma de `@SPS_LAVT` pelas avarias novas (comparando as vistorias); limitada à **franquia da proteção** contratada que cobre o tipo de dano.
`ORCAMENTO`: abre OS de reparo (fluxo atual) e a cobrança sai do sinistro/acordo.

### 7.8 Garantia
`garantia = valor da categoria (ou fixo) + VAR_GARANTIA_PCT × ValorPrev`. Pré-autorização no início; no fechamento: captura do total
(até o valor pré-autorizado; diferença cobrada à parte) e liberação do restante.

Toda linha de cobrança grava a **memória de cálculo** (`@SPS_LRA2.Memoria`), como no faturamento atual.

---

## 8. Integrações externas

| Integração | Interface no Áster | Observações |
|---|---|---|
| Gateway de pagamento | `pagamentos.preAutorizar / capturar / cancelar / estornar / cobrarToken / linkPagamento` + webhook `POST /api/public/pagamentos/webhook` (assinatura verificada) | Adaptador por adquirente; só tokens; idempotência por `TransId` |
| PIX | `pagamentos.pix(valor)` → QR e webhook de confirmação | Mesmo adaptador |
| Consulta de CNH / crédito | `condutor.validar(doc, cnh)` | Opcional (`VAR_CNH_CONSULTA`); resultado em `@SPS_LRA1.Validado` |
| Assinatura digital | `contrato.enviarAssinatura()` | Opcional (`VAR_ASSINATURA = DIGITAL`) |
| Site/app e agências | API de reservas (seção 10) com chave de API | Já existe o mecanismo de chave (versão 7) |
| Tag de pedágio | Importação de extrato (CSV/API do provedor) | Casa placa + data/hora com o contrato |
| Rastreador | `POST /api/integration/api/readings` (já existe) | km e posição |

---

## 9. Permissões e perfis

| Permissão | Descrição |
|---|---|
| `var.reservar` | Cotar e reservar |
| `var.balcao` | Abrir e fechar contratos de varejo |
| `var.vistoriar` | Vistoria de retirada/devolução e liberação do carro |
| `var.desconto` | Dar desconto acima de `VAR_DESC_ALCADA` |
| `var.dispensar_garantia` | Abrir contrato sem garantia |
| `var.reabrir` | Reabrir contrato fechado |
| `var.tarifario` | Manter categorias, tarifário, adicionais e taxas |
| `var.sinistro` | Registrar e tratar sinistros |
| `var.transferir` | Transferir carros entre lojas |

| Perfil | Permissões |
|---|---|
| Atendente de balcão | `var.reservar`, `var.balcao`, `var.vistoriar` |
| Supervisor de loja | + `var.desconto`, `var.dispensar_garantia`, `var.reabrir`, `var.transferir` |
| Central de reservas | `var.reservar` |
| Pátio | `var.vistoriar`, `var.transferir`, `leituras.lancar` |
| Comercial / revenue | `var.tarifario`, `carteira.ver` |
| Sinistros | `var.sinistro`, `os.editar` |

Usuário com **loja** definida só vê e opera a própria loja (mesmo mecanismo das filiais).

---

## 10. API

Interna (tela) e externa (chave de API, perfil `integracao-varejo`):

| Método e rota | Uso |
|---|---|
| `GET /api/var/disponibilidade?loja&categoria&ret&dev` | Disponibilidade por categoria |
| `POST /api/var/cotacao` | Cotação (tarifa, adicionais, total, memória) |
| `POST /api/var/reservas` · `GET/PUT /api/var/reservas/:id` · `POST /:id/cancelar` | Reservas (idempotência por `Idempotency-Key`) |
| `POST /api/var/contratos` (retirada) · `GET /api/var/contratos/:id` | Abertura do contrato |
| `POST /api/var/contratos/:id/prorrogar` · `/trocar-carro` · `/devolver` · `/fechar` · `/reabrir` | Ciclo do contrato |
| `POST /api/var/contratos/:id/pagamentos` | Pré-autorização, captura, PIX, dinheiro |
| `POST /api/public/pagamentos/webhook` | Retorno do gateway |
| `GET/POST /api/var/sinistros` · `/transferencias` · `/pedagios/importar` | Pós-locação e frota |
| `GET/POST /api/var/lojas` · `/categorias` · `/tarifas` · `/adicionais` | Cadastros |
| `GET /api/var/indicadores?de&ate&loja` | Indicadores |

Erros no padrão atual (`{ error, requestId }`), códigos 400/401/403/404/409.

---

## 11. Telas

| Tela | Conteúdo principal |
|---|---|
| Balcão (tablet) | Busca de reserva/cliente, cadastro rápido, condutores e CNH, escolha do carro, garantia, adicionais, vistoria, assinatura |
| Reservas | Agenda por loja e categoria, cotação, confirmação, cancelamento, no-show |
| Quadro da loja | Retiradas e devoluções do dia, carros em preparação, disponíveis, em trânsito, atrasados |
| Devolução | Km, combustível, vistoria comparada (fotos lado a lado), avarias, cálculo, cobrança |
| Contratos de varejo | Lista e detalhe (cobranças, pagamentos, vistorias, multas, pedágios, sinistro) |
| Tarifário | Tabelas por canal/loja/temporada/categoria, simulador de cotação |
| Categorias, adicionais, lojas, taxas entre lojas, tabela de avarias | Cadastros |
| Sinistros | Registro, fotos, BO, franquia, seguradora, OS, cobrança |
| Transferências | Programação e chegada |
| Indicadores | Ocupação, diária média, receita por carro, no-show, adicionais, avarias |
| Administração › Parâmetros › Varejo | Seção 6, geral e por loja |
| Integração SAP B1 › De-para › Varejo | Contas, cartões, grupos, itens, séries |

---

## 12. Requisitos não funcionais

- **Concorrência:** dois atendentes não entregam o mesmo carro (trava do ativo + `U_Versao`); reservas contam disponibilidade em transação.
- **Idempotência:** toda chamada de pagamento e de abertura/fechamento com `Idempotency-Key`; webhook processado uma vez por `TransId`.
- **Offline:** vistoria e checklist no pátio funcionam sem sinal pela plataforma Áster; pagamento exige conexão.
- **Volume:** projetar para 1.000+ contratos/mês por loja; listas paginadas; consultas por índice (loja, status, datas).
- **Segurança:** PCI (só token), LGPD (consentimento, prazo de guarda de CNH e fotos, exportação/exclusão a pedido), auditoria de descontos, dispensas e reaberturas.
- **Disponibilidade do B1:** balcão não para se o SAP estiver fora; documentos ficam no monitor e são reprocessados.

---

## 13. Critérios de aceite (amostra)

1. Reserva de categoria em loja sem carro disponível é recusada, salvo dentro do overbooking da loja × categoria.
2. Retirada com condutor abaixo da idade mínima da categoria é bloqueada; supervisor não consegue dispensar idade (só garantia).
3. Devolução 50 min depois do horário com tolerância de 59 min não cobra hora extra; 3 h depois cobra 3 horas extras; 6 h depois cobra mais uma diária (`VAR_HORAS_VIRA_DIARIA = 5`).
4. Plano KMC com 100 km/dia, 3 dias e 420 km rodados cobra 120 km excedentes.
5. Tanque de 50 L entregue cheio (8/8) e devolvido com 6/8 cobra 12,5 L × preço + taxa.
6. Fechamento gera a nota no SAP com uma linha por tipo de cobrança, o recebimento em cartão vinculado à nota e libera o saldo da pré-autorização.
7. SAP fora do ar: o contrato fecha, a cobrança no cartão acontece e a nota fica no monitor; ao reprocessar, não duplica.
8. Mudar `VAR_TOLER_MIN@LOJA02` altera só a loja 02.
9. Multa recebida depois do fechamento é cobrada no cartão tokenizado com a taxa administrativa e gera nota no SAP.
10. Avaria nova na devolução com proteção de franquia R$ 2.000 e dano de R$ 3.500 cobra R$ 2.000.

---

## 14. Plano de entregas

| Fase | Entregas | Depende de |
|---|---|---|
| **0 — Fundação** | Estruturas no B1 (instalador), parâmetros com escopo por loja, lojas, categorias, ativo com categoria/loja, de-para | — |
| **1 — Balcão** | Tarifário e cotação, reservas internas, retirada (cliente, CNH, garantia PIX/cartão, vistoria, contrato), devolução, fechamento, nota e recebimento no B1, quadro da loja | Gateway escolhido |
| **2 — Riscos e lojas** | Proteções e adicionais completos, avarias (tabela), sinistro, devolução em outra loja, transferências, multas com indicação e cobrança no token, pedágio | Fase 1 |
| **3 — Canais e gestão** | API de reservas para site/app e agências, acordos corporativos, overbooking e upgrade, no-show, indicadores, seminovos | Fase 2 |

Cada fase entrega: estruturas no instalador, serviços com testes (mesmo padrão de `server/test`), telas, dados de demonstração,
roteiro de teste e atualização da documentação.

---

## 15. Pontos em aberto

| # | Pergunta | Impacto |
|---|---|---|
| 1 | Qual adquirente/gateway? Aceita pré-autorização de até quantos dias? | Seção 8, `VAR_PREAUT_DIAS` |
| 2 | Documento fiscal da locação e das proteções (contador) | `VAR_DOC_B1`, `VAR_PROT_DOC_SEPARADO`, itens |
| 3 | O veículo é item com número de série, ativo imobilizado ou ambos no B1 do cliente? | Eventos 4 e 12 |
| 4 | Proteções próprias ou de seguradora parceira? | Sinistro e documento |
| 5 | Caução: recebimento por conta ou adiantamento de cliente? | Eventos 2, 7 e 8 |
| 6 | Versão do SAP B1 (para baixa de ativo pela Service Layer) | Evento 12 |
| 7 | Consulta de CNH/crédito: qual serviço? | `VAR_CNH_CONSULTA` |
| 8 | Lojas franqueadas (outra empresa no B1)? | Multiempresa |
