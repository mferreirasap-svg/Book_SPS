# Pontos da Macromaq na rescisão com a Loc1 × Áster Rental

> Origem: e-mail "Notificação de Rescisão Contratual - Projeto B1, Loc1 e Macromaq" (06/11/2026) e a resposta da Loc1 (30/11/2026).
> Situação conferida no código do protótipo (versão 7). Legenda: ✅ atende · ◐ atende em parte · ❌ não atende · ➖ fora do escopo do Áster.

| # | Ponto da Macromaq | Áster | Como atende / o que falta |
|---|---|---|---|
| 1 | Leads ficam no Salesforce | ✅ | Áster não faz CRM. **API com chave**: o Salesforce cria/atualiza o contrato pelo código da oportunidade (`U_ExtId`), sem duplicar. |
| 1 | Todo contrato precisa começar por proposta | ✅ | O contrato nasce direto (rascunho → ativo → entrega). |
| 2 | Gestor técnico / equipe no contrato | ✅ | Gestor (usuário), equipe técnica e região no contrato; passam para chamados e OS. |
| 3 | Previsão de faturamento e saldo a faturar | ✅ | **Carteira**: previsão por mês e contrato (6/12/24 meses), saldo até o fim da vigência, exportação para Excel. Excedente e horas aparecem como "variável". |
| 3 | Reajuste por índice manual | ✅ | Tabela de índices mensais, data-base no contrato, painel de reajustes com acumulado de 12 meses, aplicação manual ou automática ao faturar (`REAJ_AUTO`), histórico. |
| 3 | Faturado a menos não vira pendência | ✅ | Na conferência: "cobrar no mês seguinte" (total ou parte); no desconto: "cobrar a diferença no mês seguinte". A diferença entra sozinha na próxima parcela; refaturar desfaz. Tela de pendências. |
| 4 | Itens vinculados à série (acessórios/kit) | ❌ | Não implementado. Entender a expectativa (acessórios que acompanham a máquina? kit por série?). |
| 4 | Campos de marca, modelo, configuração | ◐ | Marca, modelo, ano, série, placa, chassi, Renavam. Falta campo livre de "configuração". |
| 4 | QR Code das máquinas | ✅ | Etiqueta QR impressa; quem está na obra abre o chamado sem login. |
| 4 | Horímetro manual, contrato a contrato | ✅ | Celular com foto e conferência, planilha, leitura na entrega/OS e **telemetria pela API** (vale direto). |
| 5 | Cadastro lento em várias etapas | ✅ | Uma tela só (itens, grupos, mão de obra, gestão). |
| 5 | Agenda de programação | ◐ | Agenda de técnicos, mapa da equipe, disponibilidade com reservas. Falta programação logística de entregas/retiradas. |
| 6 | Lançar mão de obra realizada | ✅ | OS com peças, mão de obra, deslocamento, terceiros, orçamento e cobrança; operador no contrato. |
| 6 | Máquina parada / indisponibilidade | ✅ | Parada desconta os dias da mensalidade automaticamente. |
| 6 | Filtro por equipe, região, gestor | ✅ | Filtros em contratos, chamados e OS; técnico com equipe. |
| 6 | Vínculo da série com o chamado | ✅ | Escolhe o equipamento (código/placa/série) e o contrato vem sozinho; QR já vem preenchido. |
| 6 | Chamado de quem não é cliente | ✅ | Na tela (marcar "ainda não é cliente") e pelo formulário público `#chamado`; depois vincula a um cliente ou cria **lead** no SAP. |
| 7 | Chat com o cliente | ◐ | Conversa no chamado pelo portal; não é chat em tempo real/WhatsApp. |
| 7 | Geolocalização | ✅ | Check-in/out da OS com distância da obra, mapa e rota (rastreio contínuo opcional, LGPD). |
| 7 | Funcionar offline | ❌ | O módulo de locação ainda não usa o offline da plataforma Áster. Ligar técnico e leiturista ao offline do Áster. |
| 8 | Relatórios sem depender do SAP | ◐ | Telas e indicadores sem usuário SAP; exportação para Excel no faturamento e na carteira; API para BI. Sem gerador de relatórios. |
| 8 | Painéis | ◐ | Painel geral, pós-venda, NPS, manutenção, carteira. Não personalizáveis. |
| — | Gestão de empréstimos e financiamentos | ➖ | Fica no SAP B1 (financeiro). O B1 padrão não tem contrato de empréstimo com parcelas/juros: precisa de add-on ou desenvolvimento do lado do B1. |
| — | Custo de licenças | ⚠️ | Confirmar com a SAP/canal a regra de acesso indireto (Service Layer) antes de prometer economia de licenças. |
| — | Pós-venda | ✅ | Módulo completo (chamados com SLA, OS, preventivas, NPS, portal, QR). |

**Placar:** 15 ✅ · 5 ◐ · 2 ❌ (acessórios por série; offline) · empréstimos fora do escopo.

## Estruturas novas no SAP (versão 7)

| Tipo | Nome | Para quê |
|---|---|---|
| Tabela de usuário | `@SPS_LIND` | Índices de reajuste mensais |
| Tabela de usuário | `@SPS_LREJ` | Reajustes aplicados (antes/depois) |
| Tabela de usuário | `@SPS_LPEN` | Pendências de faturamento (diferenças a cobrar) |
| Campos | `@SPS_LCTR`: Gestor, Equipe, Regiao, DtBase, UltReaj, ExtId · `@SPS_LCHA`: Equipe, Regiao, Gestor, Empresa, CNPJ · `@SPS_LOS`: Equipe, Regiao, Gestor · `@SPS_LTEC`: Equipe | Gestão do contrato e filtros |
| Cadastro nativo | Parceiro de negócio tipo **Lead** (`cLid`) | Chamado de não cliente que vira cadastro |

Chaves de API ficam no banco do Áster (só o hash), não no SAP.
