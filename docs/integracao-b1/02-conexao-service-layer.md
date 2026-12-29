# Conexão do Áster Rental com o SAP B1 (Service Layer)

> Para quem implanta: o que pedir à TI do cliente, como preencher a tela **Integração SAP B1 › Conexão**
> e o que fazer quando um passo do teste falha.

## 1. O que pedir à TI do cliente

| Item | Exemplo | Observação |
|---|---|---|
| Endereço do Service Layer | `https://srv-b1:50000/b1s/v1` | HTTPS, porta 50000 (padrão). Precisa abrir a partir do servidor do Áster (firewall e VPN). |
| Base da empresa (CompanyDB) | `SBO_MACROMAQ_HOMOLOG` | Nome técnico. Comece **sempre** pela base de homologação. |
| Usuário técnico | `aster.integracao` | Só para o Áster, com licença (Professional ou Limited conforme os módulos) e autorização nos objetos usados. |
| Senha | — | Digitada direto na tela; não mande por e-mail. |
| Certificado da CA (se interno) | arquivo `.crt` / `.pem` | Se o Service Layer usa certificado da própria empresa. |
| Superusuário (só para criar estruturas) | — | Criar tabelas e campos de usuário exige superusuário; depois pode voltar ao usuário técnico. |

## 1b. Testar do seu computador (antes de ter servidor)

O link da demonstração roda só no navegador e **não alcança** o SAP (o teste lá é simulado). Para conectar de verdade:

1. Instale o Node.js 22 LTS (nodejs.org).
2. Baixe a pasta `aster-rental` do repositório e dê dois cliques em `iniciar-demo.cmd` (Windows) ou rode `sh iniciar-demo.sh`
   (Mac/Linux). Na primeira vez ele instala as dependências.
3. O navegador abre em `http://localhost:3000`. Entre com `admin` / `Demo2026senha` (modo demonstração).
4. **Integração SAP B1 › Conexão**: preencha com os dados da base de **homologação** e siga a seção 2.
5. O seu computador precisa alcançar o servidor do B1 (rede da empresa ou VPN). Se o teste parar em
   "Servidor do Service Layer", é rede ou firewall.
6. Para voltar aos dados de exemplo: **Voltar para a demonstração**. Para apagar tudo: feche o Áster e apague a pasta `data`.

## 2. Preencher e testar

1. Entre no Áster como administrador. Sem SAP configurado, ele abre direto em **Integração SAP B1 › Conexão**.
2. Preencha endereço, base, usuário e senha. Colando só `srv-b1:50000`, o Áster completa `https://` e `/b1s/v1`.
3. **Testar conexão**. O teste não grava nada no B1 e encerra a sessão ao terminar. Passos:

| Passo | O que confere |
|---|---|
| Servidor do Service Layer | Rede, porta e certificado |
| Login no B1 | Base, usuário, senha e licença; mostra a versão do Service Layer |
| Dados da empresa | Nome, país e moeda da base |
| Leitura de cadastros | Se o usuário lê parceiros de negócio |
| Estruturas do Áster | Quantas tabelas `SPS_L` já existem (aviso, não erro, numa base nova) |

4. **Salvar e usar o SAP B1**: testa de novo e, se passar, o Áster passa a ler e gravar nessa base na hora, sem reiniciar.
   **Voltar para a demonstração** desfaz (fora de produção). A conexão fica salva.

## 3. Quando um passo falha

| Mensagem | Causa provável | O que fazer |
|---|---|---|
| Nome do servidor não encontrado | DNS | Usar o IP ou corrigir o nome |
| Servidor recusou a conexão | Service Layer parado ou porta errada | Conferir o serviço e a porta 50000 |
| Sem resposta no tempo limite | Firewall/VPN | Liberar a rota do servidor do Áster até o B1 |
| Conexão caiu na negociação | `http://` numa porta HTTPS (ou o contrário) | Conferir o esquema e a porta |
| Certificado não reconhecido | Certificado interno/autoassinado | Colar o certificado da CA. Só em homologação: desmarcar "Verificar certificado" |
| Base da empresa não encontrada | CompanyDB errado | Usar o nome técnico da base |
| Usuário ou senha recusados | Credencial ou usuário sem licença | Conferir no B1 (Gestão › Licença) |
| Não lê parceiros de negócio | Autorização do usuário | Revisar as autorizações gerais do usuário no B1 |

## 4. Segurança

- A senha fica cifrada (AES-256-GCM) no banco interno do Áster, nunca volta para a tela e não entra na auditoria.
- A chave vem de `APP_SECRET_KEY` (recomendado) ou do arquivo `.chave-aster` ao lado do banco. Sem a chave, a senha
  precisa ser informada de novo (a tela avisa).
- Só perfis com permissão de instalação (Administrador) veem e alteram a conexão. Cada teste, gravação e troca de modo
  fica na auditoria.
- Para fixar a conexão no `.env` e bloquear a tela: `B1_CONEXAO_PELA_TELA=false`.
- Em produção, deixe "Verificar certificado" marcado.

## 5. Depois de conectar

**Prontidão** (criar estruturas) → **De-para** → **Equipamentos do B1** → roteiro de homologação
(`docs/proximas-etapas/05-homologacao.md`).
