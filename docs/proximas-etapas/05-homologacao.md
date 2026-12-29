# Áster Rental: roteiro de homologação

> Para o time de implantação da SPS e a área de negócio do cliente (primeiro cliente: Macromaq).
> Cada caso diz o que fazer no Áster, **o que conferir no SAP B1** (tela nativa) e o critério de aceite.
> Rode na **base de homologação** do B1 (cópia da produção). Nunca na produção: os casos criam documentos.

## 1. Pré-requisitos

| Item | Como conferir | Responsável |
|---|---|---|
| Base de homologação do SAP B1 com Service Layer ativo (HTTPS) | `https://<servidor>:50000/b1s/v1/Login` responde | TI do cliente |
| Usuário técnico do B1 para o Áster, com licença e permissão nos objetos usados | Login pelo Service Layer com o usuário | TI do cliente |
| Conexão configurada | Integração SAP B1 › Conexão: "Testar conexão" com todos os passos OK, depois "Salvar e usar o SAP B1" (guia: docs/integracao-b1/02-conexao-service-layer.md) | SPS |
| Estruturas criadas (UDT, UDF, UDO `SPS_L*`) | Integração SAP B1 › Prontidão › Criar o que falta no B1 (ou `npm run install-b1`): tudo verde | SPS |
| Prontidão da integração | Integração SAP B1 › Prontidão: sem item vermelho (séries, depósitos, itens de serviço, condição de pagamento) | SPS + fiscal |
| De-para preenchido | Integração SAP B1 › De-para: série da NF, depósito da obra, item de locação, centro de custo | SPS + fiscal |
| Segmento e módulos | Configurações › Segmento e módulos (Macromaq: Máquinas e equipamentos) | Negócio |
| Parâmetros revisados | Configurações › Parâmetros, um grupo por vez, inclusive os **por filial** | Negócio |
| Usuários e perfis | Administração › Usuários: um por perfil (Administrador, Faturamento, Gestor, Leiturista, Técnico) | SPS |
| Dados de teste | 2 clientes, 3 equipamentos com número de série, 1 obra, tabela de preço | Negócio |

Ambiente do Áster: `NODE_ENV=production`, `APP_SECRET_KEY` definida, HTTPS na frente (ver README › Implantação). Os dados do B1 entram pela tela Conexão.

## 2. Casos de teste funcionais

Legenda: **Aceite** = o que precisa ser verdade para marcar OK. Anote o nº do documento B1 em cada caso.

### 2.1 Cadastros e contrato

| # | Passos no Áster | Conferir no SAP B1 | Aceite |
|---|---|---|---|
| C1 | Cadastrar equipamento com nº de série e família | Itens › Números de série: série existe no item | Ativo aparece com status Disponível |
| C2 | Criar contrato: cliente, obra, 2 itens (mensal e com franquia de horas) | Tabela de usuário do contrato (`@SPS_LCTR`) | Contrato grava; datas e preços conferem |
| C3 | Tentar cliente ou item que não existe no B1 | — | Áster recusa com mensagem clara (validação nativa) |

### 2.2 Movimentação (remessa e retorno)

| # | Passos | Conferir no SAP B1 | Aceite |
|---|---|---|---|
| M1 | Entregar o equipamento ao cliente, com 2 fotos | **Entrega** (ou Transferência, conforme o de-para) com a série; anexos se `B1_ANEXOS=S` | Série sai do depósito; documento ligado ao contrato |
| M2 | Tentar entregar a mesma série de novo | — | B1 recusa ("not available in warehouse"); Áster mostra o erro e não duplica |
| M3 | Devolver o equipamento | **Devolução** com a série | Série volta ao depósito |
| M4 | Integração SAP B1 › Conferência de séries | — | Todas as séries "OK"; uma divergência criada de propósito aparece como DIV |
| M5 | Cancelar no B1 o documento de M1 e rodar a conferência | — | Linha aparece como "DOC" com botão para gerar de novo |

### 2.3 Leituras e faturamento

| # | Passos | Conferir no SAP B1 | Aceite |
|---|---|---|---|
| F1 | Leiturista lança horímetro com foto pelo celular | — | Fica "a conferir"; sem foto é recusado |
| F2 | Escritório aprova a leitura | — | Leitura entra no cálculo |
| F3 | Faturamento › mês: abrir prévia do contrato | — | Memória de cálculo confere com a planilha do cliente (franquia, excedente, pró-rata) |
| F4 | Conferência: abonar uma linha acima da alçada com perfil Faturamento | — | Bloqueado; com perfil Gestor libera (alçada **da filial** se configurada) |
| F5 | Gerar o faturamento | **NF de saída** (ou esboço/pedido, conforme o modo de faturamento do contrato) com série, condição, centro de custo e projeto | Valor da NF = valor da prévia; nº gravado na parcela |
| F6 | Contrato com mão de obra e `MO_DOC_SEPARADO=S` | Duas notas: locação e serviço | Cada uma com seu item e série |
| F7 | Aviso de fatura (se `MSG_FATURA` ligado) | — | Configuração › Avisos enviados mostra a mensagem com nº e valor certos |

### 2.4 Pós-venda e portal

| # | Passos | Conferir no SAP B1 | Aceite |
|---|---|---|---|
| P1 | Abrir chamado pelo portal do cliente com foto | **Chamada de serviço** com anexo (se `B1_ANEXOS=S`) | Prazo de solução pela SLA (da filial, se houver) |
| P2 | Técnico conclui a OS no celular com checklist e fotos | — | Fotos obrigatórias conforme a filial |
| P3 | Pesquisa de satisfação | — | Link chega no aviso; resposta aparece em Satisfação (NPS) |
| P4 | Portal › Financeiro | NF e pagamentos do cliente | Só títulos do próprio cliente; situação (pago/aberto/vencido) confere com o Contas a receber |
| P5 | Portal › Boleto e 2ª via (com o adaptador do banco) | Boleto registrado no banco | Linha digitável igual à do banco; 2ª via com multa e juros iguais aos do financeiro |

### 2.5 Varejo de veículos (se o módulo estiver ligado)

| # | Passos | Conferir no SAP B1 | Aceite |
|---|---|---|---|
| V1 | Reserva, retirada com caução e devolução | — | Caução e km conferem |
| V2 | Fechamento | **NF de saída** e **Recebimento** | Totais iguais ao recibo |
| V3 | Acordo corporativo com faturamento mensal | Uma NF por empresa no fim do mês | Uma linha por locação |
| V4 | Importar extrato de pedágio | NF de repasse | Passagem fora de locação fica como "empresa assume" |

### 2.6 Parametrização

| # | Passos | Aceite |
|---|---|---|
| X1 | Desligar um módulo (ex.: Avisos) | Menu e rotas somem; dados existentes ficam |
| X2 | Valor por filial (ex.: SLA de urgente na filial 2) | Chamado da filial 2 usa o valor dela; as outras usam o geral |
| X3 | Trocar um texto de aviso com `{campos}` | Próxima mensagem sai com o texto novo |

## 3. Teste de carga

Objetivo: confirmar que o Áster e o Service Layer aguentam o uso do dia a dia com folga.

**Como rodar** (de uma máquina na mesma rede do servidor):

```bash
# no servidor do Áster, durante o teste: RATE_LIMIT_MAX=100000 (o limitador é por endereço)
node scripts/carga.mjs --url https://aster.cliente.com.br --usuarios 20 --minutos 10 \
  --login carga --senha '...' --cotacoes --meta-p95 800
# portal: --perfil portal --portal-email ... --portal-codigo ...   misto: --perfil misto
```

O script só lê (a cotação do varejo calcula sem gravar), então pode rodar na base de homologação.
Ele mostra, por tela: requisições, erros, p50, p95, p99 e máximo. Sai com código 1 se a meta não for atingida.

**Cenários e critérios de aceite**

| Cenário | Usuários | Duração | Aceite |
|---|---|---|---|
| Dia normal | 20 internos | 10 min | p95 ≤ 800 ms, erros < 1% |
| Pico (fechamento do mês) | 40 internos | 10 min | p95 ≤ 1.500 ms, erros < 1% |
| Portal | 50 clientes | 10 min | p95 ≤ 800 ms |
| Faturamento em lote | 1 usuário gera o mês inteiro | — | Termina sem erro; tempo anotado (referência: ≤ 2 s por contrato) |

**Referência medida no protótipo** (base simulada, sem rede; serve só para comparar):
30 usuários, 1 min, cerca de 115 requisições/s, 0 erros, p95 de 6 ms. Na homologação, o tempo é dominado pelo Service Layer.
Se o p95 passar da meta, olhe a tela mais lenta na tabela do script e o log do Service Layer antes de mexer no Áster.

## 4. Segurança e operação

| # | Verificação | Aceite |
|---|---|---|
| S1 | Login errado 5 vezes | Usuário bloqueado por 15 min |
| S2 | Perfil Leiturista tenta abrir Faturamento | 403 |
| S3 | Cliente A tenta abrir título ou chamado do cliente B no portal (trocando o nº na URL) | 404 |
| S4 | Administração › Auditoria | Alterações de parâmetro, faturamento e abonos registrados com usuário e data |
| S5 | Derrubar o Service Layer e tentar faturar | Mensagem clara; nada gravado pela metade; reprocessar depois funciona |
| S6 | Backup do banco interno (`data/aster-rental.db`) e restauração | Usuários e auditoria voltam |

## 5. Aceite

| Bloco | Resultado | Pendências | Responsável do cliente | Data |
|---|---|---|---|---|
| Cadastros e contrato | | | | |
| Movimentação | | | | |
| Leituras e faturamento | | | | |
| Pós-venda e portal | | | | |
| Varejo (se aplicável) | | | | |
| Parametrização | | | | |
| Carga | | | | |
| Segurança e operação | | | | |

Pendência bloqueante = impede ir para produção. As demais entram no plano da implantação com data.
