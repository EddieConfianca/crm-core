# Servidor local do CRM (PC Windows + Cloudflare Tunnel)

Este guia coloca o CRM no ar **no PC do escritório** (Windows 11, Ryzen 5 5500, 32 GB, RTX 3060)
e publica em **https://crm.colaresjur.com.br** pelo Cloudflare Tunnel. Não precisa abrir porta no
roteador nem ter IP fixo: o PC é quem liga para a Cloudflare.

Tudo roda dentro do Docker Desktop:

| Peça                       | O que é                                       | Onde acessar no PC (padrão)                               | Variável no `.env`      |
| -------------------------- | --------------------------------------------- | --------------------------------------------------------- | ----------------------- |
| app                        | o CRM (Next.js)                               | http://localhost:13000                                    | `PORTA_APP`             |
| db, auth, rest, kong, meta | Supabase (banco, login, API)                  | API em http://localhost:15421, banco em `localhost:15432` | `PORTA_API`, `PORTA_DB` |
| studio                     | painel do banco (só no PC, nunca na internet) | http://localhost:15423                                    | `PORTA_STUDIO`          |
| n8n                        | automações                                    | http://localhost:15678                                    | `PORTA_N8N`             |
| evolution + redis          | WhatsApp da conta mestre (bot, passo 12)      | http://localhost:18080                                    | `PORTA_EVOLUTION`       |
| cloudflared                | o túnel para a internet                       | —                                                         | —                       |

Todas as portas ficam presas ao próprio PC (`127.0.0.1`): ninguém na rede do escritório nem na
internet acessa direto. Só o que você cadastrar no túnel (passo 6) fica público.
Os números das portas ficam no `.env` e podem ser trocados (ver "Erro de porta" mais abaixo). Os
endereços deste guia usam os padrões; se você trocou alguma porta, use o seu número.

> **Leia antes os riscos (final da página).** PC desligado = sistema fora do ar.

> **Contas sempre em nome do escritório.** Cloudflare, Resend, Groq, Google e o domínio são
> criados no e-mail do escritório, que liga a verificação em duas etapas no celular dele. Nada
> fica em conta da consultoria, e nenhum passo deste guia exige plano pago. Anote cada conta no
> caderno de entrega (`docs/entrega/caderno-de-entrega.md`).

---

## Passo 1 — Instalar o Docker Desktop (com WSL2)

1. Clique com o botão direito no menu Iniciar > **Terminal (Administrador)** e rode:

   ```powershell
   wsl --install
   ```

   Reinicie o PC quando pedir.

2. Baixe e instale o **Docker Desktop** em https://www.docker.com/products/docker-desktop/
   (opção "Use WSL 2 instead of Hyper-V" marcada).
3. Abra o Docker Desktop, aceite os termos e espere o ícone da baleia ficar verde ("Engine running").
4. Em **Settings > General**, marque **Start Docker Desktop when you sign in to your computer**.
5. (Recomendado) limite a memória do WSL para sobrar para o Windows: crie o arquivo
   `C:\Users\SEU_USUARIO\.wslconfig` com:

   ```ini
   [wsl2]
   memory=12GB
   processors=6
   ```

   e rode `wsl --shutdown` (o Docker Desktop reinicia sozinho).

## Passo 2 — Instalar o Git

Baixe e instale o **Git for Windows** em https://git-scm.com/download/win (pode avançar com as
opções padrão).

## Passo 3 — Baixar o projeto

Abra o **PowerShell** (não precisa ser administrador) e rode:

```powershell
git clone https://github.com/EddieConfianca/crm-core.git C:\crm-core
cd C:\crm-core\infra\local
```

O repositório é privado: na primeira vez o Git abre uma janela para entrar na conta do GitHub.

## Passo 4 — Rodar o setup

Ainda em `C:\crm-core\infra\local`:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

O setup:

- confere Docker e WSL;
- cria o arquivo `.env` com todas as senhas e chaves geradas na hora (nada disso vai para o GitHub);
- pergunta o **e-mail e o nome do dono** da conta ColaresJur;
- monta o app (a primeira vez leva uns 10 minutos);
- sobe o banco, aplica as migrations e prepara a conta mestre;
- cria o login do dono e mostra **uma senha provisória** e a **chave de API do n8n**.

> **Anote na hora, no cofre de senhas:** a senha provisória do dono e a chave do n8n aparecem
> uma única vez. Guarde também uma cópia do arquivo `C:\crm-core\infra\local\.env` no cofre:
> sem ele não dá para restaurar um backup.

Pode rodar o setup de novo quando quiser (depois de atualizar o código, por exemplo): ele não
troca senhas que já existem, não repete migrations e não duplica a conta.

### Entra e desloga logo em seguida

Sintoma: o login aceita a senha, mas na tela seguinte volta para **Entrar**; o log do CRM
(`docker compose logs app --tail 30`) mostra `AuthRetryableFetchError` com `status: 502`. O kong
ficou com o endereço antigo do serviço de login. Na pasta `C:\crm-core\infra\local`:

```powershell
docker compose restart kong
```

O `setup.ps1` e o `iniciar.ps1` já fazem isso no fim; o comando acima resolve sem rodar o setup.

### Erro de porta ocupada ou reservada

Antes de subir qualquer coisa, o setup confere se cada porta do `.env` está livre. O Windows
(Hyper-V/WSL) reserva faixas de portas que nenhum programa pode usar, e às vezes outro programa já
usa a porta. Quando isso acontece, o setup para com uma mensagem assim:

```
A porta 15432 (PORTA_DB, banco Postgres) está reservada pelo Windows (faixa 15400-15499 ...). Troque no .env: PORTA_DB=15500
```

Abra `C:\crm-core\infra\local\.env` no Bloco de Notas, troque o número da variável indicada (a
sugestão já vem na mensagem), salve e rode o setup de novo. Ele continua de onde parou: não gera
senhas novas, não repete migrations e não cria a conta de novo.

Para ver as faixas reservadas: `netsh interface ipv4 show excludedportrange protocol=tcp`.

## Passo 5 — Conferir no PC

- http://localhost:13000 — o CRM abre na tela de entrar (e-mail e senha do dono).
- http://localhost:15423 — Studio: veja as tabelas em **Table Editor**.
- http://localhost:15678 — n8n: crie o usuário administrador na primeira visita.

## Passo 6 — Publicar na internet com o Cloudflare Tunnel

**Antes:** a troca dos nameservers no Registro.br (para `cheryl` e `jaziel` da Cloudflare) precisa
ter terminado. No painel da Cloudflare, o domínio `colaresjur.com.br` tem de aparecer como
**Active**. Pode levar até 24 h.

1. Entre em https://one.dash.cloudflare.com (Cloudflare **Zero Trust**). Na primeira vez ele pede
   um nome de equipe e um plano: escolha o **Free**.
2. Vá em **Networks > Tunnels > Create a tunnel** > **Cloudflared**. Nome: `crm-pc-escritorio`.
3. Na tela de instalação, escolha **Docker**. Aparece um comando com `--token eyJ...`. Copie **só o
   token** (o texto longo depois de `--token`).
4. Abra `C:\crm-core\infra\local\.env` no Bloco de Notas e cole na linha:

   ```
   CLOUDFLARE_TUNNEL_TOKEN=eyJ...
   ```

   Salve e rode de novo:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup.ps1 -SemBuild
   ```

   No painel, o túnel deve ficar **Healthy** em menos de um minuto.

5. Na aba **Public Hostname** do túnel, clique em **Add a public hostname**:
   - Subdomain: `crm` · Domain: `colaresjur.com.br`
   - Service: Type **HTTP** · URL **`app:3000`**
   - Salve. Em alguns minutos https://crm.colaresjur.com.br abre o CRM, com HTTPS da Cloudflare.

**n8n pela internet (opcional, só para editar fluxos de fora do escritório).** Faça **nesta ordem**,
para o n8n nunca ficar aberto:

1. Zero Trust > **Access > Applications > Add an application > Self-hosted**. Domínio
   `n8n.colaresjur.com.br`. Política: **Allow**, regra **Emails** com os e-mails de quem pode
   editar. Login por código no e-mail (One-time PIN).
2. Só depois, no túnel, adicione o hostname `n8n` · `colaresjur.com.br` · HTTP · **`n8n:5678`**.

Os webhooks entre Evolution, n8n e o CRM andam pela rede interna do Docker e não precisam do
túnel.

**Nunca publique** no túnel: Studio (`studio:3000`), Kong/Supabase (`kong:8000`), Evolution
(`evolution:8080`) nem o banco. Eles não têm proteção para ficar na internet.

## Passo 7 — Deixar o PC sempre ligado

1. **Configurações > Sistema > Energia** (ou "Energia e bateria"): em "Tela, suspensão e
   hibernação", coloque **Nunca** para "Colocar o dispositivo em suspensão" (na tomada). A tela
   pode desligar, isso não atrapalha. Ou, no Terminal (Administrador):

   ```powershell
   powercfg /change standby-timeout-ac 0
   powercfg /change hibernate-timeout-ac 0
   ```

2. **Windows Update > Opções avançadas > Horário ativo**: deixe ajustado para o horário do
   escritório, para o Windows não reiniciar no meio do expediente.
3. Depois de qualquer reinício, **alguém precisa entrar no Windows** com o usuário do servidor: o
   Docker Desktop só liga depois do login. Para o CRM subir sozinho depois do login, registre a
   tarefa de início (uma vez só), em `C:\crm-core\infra\local`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\iniciar.ps1 -Registrar
   ```

   Ela abre o Docker Desktop se precisar, espera ele ficar pronto (até 10 minutos) e roda
   `docker compose up -d` com as imagens já montadas. O histórico fica em
   `C:\CRM-backups\iniciar.log`. Se não subir, manda e-mail para `ALERTA_EMAIL` (passo 11).

4. Se der, ligue o PC num **nobreak**. Queda de energia = sistema fora até alguém religar e entrar.

## Passo 8 — BitLocker (disco cifrado)

O banco tem dados pessoais e de saúde. Se o PC for roubado, o disco precisa estar cifrado.

1. **Configurações > Privacidade e segurança > Criptografia do dispositivo** (Windows 11 Home) ou
   **Painel de Controle > Criptografia de Unidade de Disco BitLocker** (Windows 11 Pro) > **Ativar**.
2. Salve a **chave de recuperação** fora do PC (conta Microsoft ou impressa no cofre). Sem ela,
   se a placa-mãe der problema, os dados se perdem.

## Passo 9 — Backup diário

Registre a tarefa diária (18:00) no Agendador de Tarefas do Windows:

```powershell
powershell -ExecutionPolicy Bypass -File .\backup.ps1 -Registrar
```

E teste uma vez agora:

```powershell
powershell -ExecutionPolicy Bypass -File .\backup.ps1
```

Cada backup é uma pasta em `C:\CRM-backups\AAAA-MM-DD_HHMM` com o banco do CRM, do n8n e da
Evolution e uma cópia do `.env`. Ficam os últimos **7 dias** (mude em `BACKUP_DIAS` no `.env`). O
histórico fica em `C:\CRM-backups\backup.log`. Se o PC estava desligado às 18:00, o backup roda
assim que ele voltar. Para outro horário: `.\backup.ps1 -Registrar -Hora 20:00`. Se o backup falhar,
chega e-mail para `ALERTA_EMAIL` (passo 11).

**Cópia externa (obrigatória):** o backup no mesmo PC não protege contra roubo, incêndio ou disco
queimado. **Uma vez por semana**, copie a pasta mais recente de `C:\CRM-backups` para um **pendrive
ou HD externo cifrado com BitLocker To Go** (clique com o botão direito no pendrive > Ativar
BitLocker) e guarde fora do escritório. Não suba o backup para Google Drive/OneDrive sem cifrar:
ele tem dados pessoais e as senhas do sistema.

Uma vez por mês, faça o teste de restauração (abaixo) num PC de teste.

## Passo 10 — E-mail de "Esqueci minha senha" (Resend)

O CRM manda o e-mail de recuperação de senha pelo **Resend** (plano grátis: até 100 e-mails por
dia). Sem este passo o sistema funciona normalmente, só o "Esqueci minha senha" não manda nada
(para esse caso existe o plano B, logo abaixo).

**Antes:** o domínio `colaresjur.com.br` já precisa estar na Cloudflare (passo 6).

### 10.1 Criar a conta

1. Abra https://resend.com/signup no navegador e crie a conta com o e-mail do escritório.
2. Abra o e-mail de confirmação que o Resend mandou e clique no link.

### 10.2 Cadastrar e verificar o domínio

1. No painel do Resend, clique em **Domains** (menu da esquerda) > **Add Domain**.
2. Em **Name**, digite `colaresjur.com.br` (o domínio do remetente, `EMAIL_REMETENTE` no `.env`).
   Em **Region**, escolha **São Paulo (sa-east-1)**. Clique em **Add**.
3. O Resend mostra uma lista de registros DNS (tipo **MX** e **TXT**). Se aparecer o botão para
   configurar automaticamente na **Cloudflare**, clique nele, entre na sua conta da Cloudflare e
   autorize. Pronto, pule para o item 5.
4. Sem o botão, cadastre cada registro à mão, um por um:
   - Em outra aba, entre em https://dash.cloudflare.com > clique em `colaresjur.com.br` >
     **DNS** > **Records** > **Add record**.
   - **Type:** o mesmo do Resend (MX ou TXT). **Name:** copie o campo "Name" do Resend (ex.:
     `send` ou `resend._domainkey`). **Content:** copie o campo "Value"/"Content" do Resend
     inteiro. Para o MX, copie também a **Priority** (geralmente 10).
   - Clique em **Save**. Repita para cada linha da lista do Resend.
5. Volte ao Resend e clique em **Verify DNS Records**. O status muda para **Verified** em alguns
   minutos (pode levar algumas horas). Enquanto estiver "Pending", os e-mails não saem.

### 10.3 Criar a chave e colar no `.env`

1. No Resend, clique em **API Keys** > **Create API Key**. Nome: `crm-pc-escritorio`.
   **Permission:** "Sending access". **Domain:** `colaresjur.com.br`. Clique em **Add**.
2. Copie a chave (começa com `re_`). **Ela aparece uma vez só:** guarde também no cofre de senhas.
3. Abra o **PowerShell** (menu Iniciar > digite "PowerShell" > Enter) e entre na pasta:

   ```powershell
   cd C:\crm-core\infra\local
   ```

4. Abra o `.env` no Bloco de Notas:

   ```powershell
   notepad .env
   ```

5. Procure a linha `RESEND_API_KEY=` (Ctrl+F ajuda) e cole a chave logo depois do `=`, sem
   espaços:

   ```
   RESEND_API_KEY=re_xxxxxxxxxxxx
   ```

   Logo abaixo ficam `EMAIL_REMETENTE` (padrão `naoresponda@colaresjur.com.br`), `EMAIL_NOME`
   (padrão `ColaresJur`, o nome que aparece para quem recebe) e `EMAIL_RESPONDER_PARA` (opcional:
   para onde vão as respostas, ex.: o e-mail do escritório). O remetente precisa ser do domínio
   verificado no item 10.2. Salve (Ctrl+S) e feche o Bloco de Notas.

6. Rode o setup de novo:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup.ps1 -SemBuild
   ```

   Deve aparecer, em verde: `E-mail ligado: remetente naoresponda@colaresjur.com.br pelo Resend`.
   Se aparecer em amarelo "Sem RESEND_API_KEY no .env", a chave não foi salva: repita o item 5.

7. Teste: abra https://crm.colaresjur.com.br/esqueci-senha, digite o e-mail do dono e clique em
   **Enviar link**. O e-mail "Criar uma senha nova" chega em até alguns minutos (confira o spam).
   No Resend, em **Emails**, aparece o envio. O link vale **1 hora** e só pode ser usado uma vez.

### Esqueci a senha do dono e o e-mail não chega (plano B)

Use quando o e-mail de recuperação não resolve: Resend ainda não configurado, e-mail que não
chega, domínio pendente. Precisa ser feito **no PC do servidor**, com o sistema no ar.

1. Abra o **PowerShell** (menu Iniciar > digite "PowerShell" > Enter) e entre na pasta:

   ```powershell
   cd C:\crm-core\infra\local
   ```

2. Rode:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\redefinir-senha.ps1
   ```

3. O script procura o login do e-mail em `COLARESJUR_DONO_EMAIL` (no `.env`), cria uma senha nova
   (12 caracteres, com caractere especial) e mostra **uma vez só**, em amarelo. Anote no cofre de
   senhas, entre no CRM e troque por uma sua em **Configurações > Segurança**.

Para outro usuário, informe o e-mail: `.\redefinir-senha.ps1 -Email pessoa@colaresjur.com.br`
(dentro do mesmo comando do item 2, no lugar de `.\redefinir-senha.ps1`).

Quem está logado e lembra a senha troca sozinho em **Configurações > Segurança** (senha atual e
a nova duas vezes). Regra da senha: mínimo de 6 caracteres e pelo menos 1 caractere especial
(ex.: `! @ # $ %`).

## Passo 11 — Alertas por e-mail e monitor de disponibilidade

São dois avisos, os dois pelo Resend (passo 10):

- **Do próprio PC:** backup que falhou e sistema que não subiu depois do login. Coloque o e-mail no
  `.env` (vários: separe por vírgula):

  ```powershell
  notepad .env
  ```

  Na linha `ALERTA_EMAIL=`, escreva o e-mail depois do `=` e salve.

- **De fora do PC (monitor):** o GitHub abre `https://crm.colaresjur.com.br/entrar` a cada 10
  minutos (`.github/workflows/monitor.yml`). Se não responder em 3 tentativas, chega o e-mail "CRM
  fora do ar"; quando voltar, "CRM voltou". Só avisa quando muda, sem repetir. Pega PC desligado,
  sem internet, Docker parado e túnel caído. Precisa de dois segredos no repositório do GitHub
  (Settings > Secrets and variables > Actions): `RESEND_API_KEY` e `ALERTA_EMAIL`. O GitHub pode
  atrasar a rodada alguns minutos em horário de pico.

## Passo 12 — Bot de triagem no WhatsApp

O bot responde, no número do WhatsApp do escritório, **só quem ainda não é cliente**: faz as
perguntas da triagem (salário-maternidade ou BPC/LOAS), cria o cliente e o atendimento no funil
com o resultado e, quando precisa, uma tarefa de retorno. Quem já é cliente, ou conversa que
alguém da equipe assumiu (botão **Assumir** em Conversas), o bot não responde: a conversa só
aparece em **Conversas** para a equipe.

As mensagens vão da Evolution direto para o CRM, por dentro do Docker. Nada disso fica na
internet: o endereço do bot não passa pelo túnel.

Antes de tudo, o número do bot precisa estar conectado na Evolution:

1. Abra o **PowerShell** (menu Iniciar > digite "PowerShell" > Enter) e entre na pasta:

   ```powershell
   cd C:\crm-core\infra\local
   ```

2. Rode:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\conectar-whatsapp.ps1
   ```

   Se o número já estiver conectado, aparece em verde `WhatsApp conectado`. Se não, abre um QR
   Code na tela: no celular do número do bot, abra o WhatsApp > **Configurações** (ou os 3
   pontinhos) > **Dispositivos conectados** > **Conectar dispositivo** e aponte a câmera para o QR
   Code. No fim aparece `Pronto. Agora rode: ... setup.ps1 -SemBuild`.

3. Rode o setup (cadastra o canal no CRM e liga o webhook do bot):

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\setup.ps1 -SemBuild
   ```

   No final, em **Bot de triagem no WhatsApp**, deve aparecer em verde `Webhook ligado`. Em
   amarelo aparecem os avisos "Sem GROQ_API_KEY" (item 12.1) e "BOT_ATIVO=false" (item 12.2)
   enquanto você não fizer esses itens.

### 12.1 Chave do Groq (entender áudio e respostas soltas)

Sem a chave, o bot funciona só com as palavras-chave da triagem e, quando chega áudio, pede para
a pessoa escrever. Com a chave, ele transcreve o áudio e entende respostas escritas do jeito da
pessoa (datas, valores, "sim" ou "não"). Quem decide o resultado é sempre a regra do escritório,
nunca a IA.

1. Abra https://console.groq.com e entre (pode usar a conta Google do escritório).
2. No menu da esquerda, clique em **API Keys** > **Create API Key**. Nome: `crm-pc-escritorio`.
   Clique em **Submit**.
3. Copie a chave (começa com `gsk_`). **Ela aparece uma vez só:** guarde também no cofre de
   senhas.
4. No PowerShell, na pasta `C:\crm-core\infra\local`, abra o `.env` no Bloco de Notas:

   ```powershell
   notepad .env
   ```

5. Procure a linha `GROQ_API_KEY=` (Ctrl+F ajuda) e cole a chave logo depois do `=`, sem
   espaços:

   ```
   GROQ_API_KEY=gsk_xxxxxxxxxxxx
   ```

   Salve (Ctrl+S) e feche o Bloco de Notas.

6. Reinicie o CRM para ler a chave nova:

   ```powershell
   docker compose up -d app
   ```

   Deve aparecer `Container crm-app-1  Started` (ou `Running`).

7. Se o log mostrar `[bot] IA indisponível: Groq chat: HTTP 404` (`docker compose logs app --tail
30`), o modelo foi desligado pela Groq. Troque a linha `GROQ_MODELO=` do `.env` por um modelo
   da lista em `https://console.groq.com/docs/models` (padrão hoje: `openai/gpt-oss-120b`) e repita
   o item 6.

### 12.2 Ligar e desligar o bot

Enquanto `BOT_ATIVO=false` (o padrão), as mensagens chegam e aparecem em **Conversas**, mas o bot
**não responde ninguém**. Os textos do bot foram aprovados em 09/12
(`packages/juridico/src/triagem/mensagens.ts`). A assistente se apresenta como "Deyzi,
assistente virtual da Colares Assessoria Jurídica": o nome do escritório fica no banco (Studio >
Table Editor > `canal_whatsapp` > coluna `nome_escritorio`).

**Ligar:**

1. No PowerShell, na pasta `C:\crm-core\infra\local`, abra o `.env`:

   ```powershell
   notepad .env
   ```

2. Troque a linha `BOT_ATIVO=false` por:

   ```
   BOT_ATIVO=true
   ```

   Salve (Ctrl+S) e feche o Bloco de Notas.

3. Reinicie o CRM:

   ```powershell
   docker compose up -d app
   ```

4. Teste de outro celular (um número que **não** está cadastrado como cliente no CRM): mande "Oi"
   para o número do bot. Em alguns segundos o bot responde, e a conversa aparece em **Conversas**.

**Desligar** (ex.: algo estranho nas respostas): faça os mesmos passos com `BOT_ATIVO=false`. As
conversas que estavam com o bot ficam paradas; a equipe pode **Assumir** em **Conversas** e
responder pelo próprio WhatsApp.

Para calar o bot numa conversa só, basta clicar em **Assumir** nela, em **Conversas**.

**Se o bot não responder:** confira os registros com

```powershell
docker compose logs --tail 50 app
```

As linhas do bot começam com `[bot]` e nunca mostram o texto das mensagens (só o fim do número).
"Segredo do webhook inválido" ou nenhuma linha `[bot]`: rode o `setup.ps1 -SemBuild` de novo.

## Passo 13 — Instagram e Facebook na tela Conversas

As mensagens do Instagram (Direct) e da Página do Facebook (Messenger) chegam na mesma tela
**Conversas** do WhatsApp. A Deyzi faz a triagem e a equipe responde pelo CRM. Usa um **app da
Meta criado no portfólio do próprio escritório**: para um app que atende só a empresa dona dele, a
Meta não pede revisão. Não há custo por mensagem. Regra da Meta: o bot responde em até 24 h da
última mensagem da pessoa; a equipe, até 7 dias.

**Antes:** o Instagram precisa ser **conta profissional** e estar **ligado à Página do Facebook**
do escritório (Instagram > Configurações > Tipo de conta e ferramentas).

1. Entre em developers.facebook.com com o Facebook do dono da Página > **Meus apps** > **Criar
   app**. Caso de uso: **Interagir com clientes no Messenger** (e, se pedir, **Gerenciar mensagens
   no Instagram** com login do Facebook). Portfólio: o do escritório.
2. Em **Configurações do app > Básico**, copie a **Chave secreta** (`META_APP_SECRET`). Preencha a
   URL da política de privacidade.
3. Em **Messenger > Configurações da API**, conecte a Página e gere o **token da Página**
   (`META_PAGE_TOKEN`). Anote o **id da Página** (`META_PAGE_ID`). No Instagram, anote o **id da
   conta profissional** (`META_INSTAGRAM_ID`).
4. No PowerShell, na pasta `C:\crm-core\infra\local`, abra o `.env` (`notepad .env`), preencha as
   linhas `META_...` e invente um texto longo para `META_VERIFY_TOKEN`. Salve e rode
   `powershell -ExecutionPolicy Bypass -File setup.ps1 -SemBuild`.
5. De volta ao app da Meta, em **Webhooks** (Messenger e Instagram): URL de retorno
   `https://crm.colaresjur.com.br/api/webhooks/meta` e **Verificar token** = o mesmo
   `META_VERIFY_TOKEN`. Deve aparecer "Verificado". Assine os campos **messages** e
   **messaging_postbacks** e inscreva a Página (e o Instagram).
6. Deixe o app em modo **Ao vivo** (Live). Mande uma mensagem de teste no Direct e no Messenger: ela
   aparece em **Conversas** com o selo da rede e a Deyzi responde (se `BOT_ATIVO=true`).

## Passo 14 — Google Agenda da Deyzi (reunião online com Google Meet)

No desfecho "marcar reunião" (salário-maternidade, BPC e planejamento previdenciário), a Deyzi
oferece 3 horários livres da agenda do advogado. Quando a pessoa escolhe, o CRM cria o evento no
Google Agenda com link do Google Meet, manda o link pelo WhatsApp e registra a reunião no
atendimento. Sem agenda conectada (ou com o Google fora do ar), tudo continua como antes: a equipe
entra em contato.

Usa um **app OAuth no Google Cloud do escritório** (uma vez só). Com Gmail comum, o Google mostra
"app não verificado" na hora de conectar: é normal para uso próprio (clique em **Avançado** >
**Acessar**).

1. Entre em console.cloud.google.com com o Gmail do escritório > **Selecionar projeto** > **Novo
   projeto** (nome: `CRM ColaresJur`) > **Criar**.
2. **APIs e serviços** > **Biblioteca** > procure **Google Calendar API** > **Ativar**.
3. **APIs e serviços** > **Tela de consentimento OAuth** (ou **Google Auth Platform**) > tipo
   **Externo** > nome do app `CRM ColaresJur`, e-mail de suporte e e-mail do desenvolvedor >
   salvar. Em **Público-alvo**, clique em **Publicar app** (em "Teste", a conexão cai a cada 7 dias).
4. **APIs e serviços** > **Credenciais** > **Criar credenciais** > **ID do cliente OAuth** > tipo
   **Aplicativo da Web**. Em **URIs de redirecionamento autorizados**, adicione
   `https://crm.colaresjur.com.br/api/v1/agenda/google/retorno` > **Criar**. Copie o **ID do
   cliente** e a **Chave secreta do cliente**.
5. No PowerShell, na pasta `C:\crm-core\infra\local`, abra o `.env` (`notepad .env`), preencha
   `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`, salve e rode
   `powershell -ExecutionPolicy Bypass -File setup.ps1 -SemBuild`.
6. O advogado entra no CRM com o usuário dele > **Configurações** > **Agenda** > **Conectar minha
   agenda do Google** > escolhe a conta Google > **Avançado** > **Acessar** > marca as permissões
   > **Continuar**. Volta ao CRM com "Agenda do Google conectada" e o selo **Agenda da Deyzi**.
7. Ainda em **Agenda**, ajuste os dias, as faixas (padrão: seg. a sex., 9h–12h e 14h–17h), a
   duração (30 min) e a antecedência (2 h) e clique em **Salvar horários**.

Antes de marcar, a Deyzi pede o e-mail da pessoa: ela vira convidada do evento e recebe o convite
do Google (sem e-mail, recebe só o link pelo WhatsApp). O token do Google fica cifrado com a mesma
`DADOS_SENSIVEIS_CHAVE` do CPF e do laudo. A pessoa vê o título e a descrição do evento: só o nome
dela, o do escritório e um texto genérico (nada do caso). Para desligar: em
**Agenda**, **Desconectar** (revoga o acesso no Google).

## Passo 15 — Publicações e andamento dos processos (DJEN e DataJud)

**Publicações (DJEN):** não precisa de conta nem de chave. No CRM, entre como dono ou admin >
**Configurações** > **Publicações** > preencha o nome do advogado, o número da OAB (só números) e a
UF > **Acompanhar**. Em até 1 minuto as publicações dos últimos 30 dias aparecem no menu
**Publicações**; depois o sistema busca sozinho a cada 6 horas.

**Andamento (DataJud):** as movimentações do tribunal vêm da API pública do CNJ, que pede uma
chave pública, a mesma para todo mundo.

1. Abra no navegador `https://datajud-wiki.cnj.jus.br/api-publica/acesso` e copie a chave que
   aparece depois de `APIKey` (um texto longo terminando em `==`).
2. Menu Iniciar > digite "PowerShell" > Enter. Vá para a pasta do servidor:

   ```powershell
   cd C:\crm-core\infra\local
   ```

3. Abra o `.env`:

   ```powershell
   notepad .env
   ```

4. Na linha `DATAJUD_CHAVE=`, cole a chave logo depois do `=`, sem espaço. Salve (Ctrl+S) e feche.
5. Aplique:

   ```powershell
   powershell -ExecutionPolicy Bypass -File setup.ps1 -SemBuild
   ```

   O setup não mostra mais o aviso "Sem DATAJUD_CHAVE".

6. No CRM, abra um cliente > cartão **Processos** > **+ Ligar processo** > cole o número (20
   dígitos) > **Ligar**. Em até 1 minuto a página do processo mostra as fases e o andamento.
   Depois o sistema consulta uma vez por dia (o DataJud costuma ter alguns dias de atraso);
   **Atualizar agora** consulta na hora.

Se o CNJ trocar a chave, a página do processo mostra "Última consulta falhou: DataJud respondeu
401": repita os passos 1 a 5 com a chave nova. Processos em segredo de justiça não aparecem no
DataJud.

## Passo 16 — Assinatura digital (contrato, procuração, declaração)

Não precisa de conta nova: usa o WhatsApp da Deyzi (passo 12), o e-mail do Resend (passo 10, como
reserva do código) e a chave dos dados sensíveis que o setup já criou (cifra os PDFs e as selfies).

1. No CRM, entre como dono ou admin > **Configurações** > **Assinatura**. O cartão **No servidor**
   mostra um ✓ verde em cada item pronto. Item com "falta configurar" diz em qual passo resolver.
2. Ainda em **Assinatura**, abra cada documento (Contrato de honorários, Procuração, Declaração),
   troque o texto de exemplo pelo texto do escritório e clique em **Salvar modelo**. Os campos entre
   chaves, como `{nome}` e `{cpf}`, viram os dados da ficha.
3. Para testar: abra um cliente com WhatsApp > cartão **Documentos** > **+ Enviar para assinatura** >
   escolha o documento > **Enviar pela Deyzi**. O cliente recebe o link no WhatsApp e assina pelo
   celular (código, selfie, nome e localização). O cartão mostra cada passo.
4. Quem recebe um documento assinado confere em `https://crm.colaresjur.com.br/verificar` com o
   código do certificado ou enviando o PDF.

A cidade no certificado vem do OpenStreetMap (grátis). Para desligar e mostrar só as coordenadas:
`notepad .env` > linha `GEOCODIFICACAO_URL=` vazia > salvar > `powershell -ExecutionPolicy Bypass
-File setup.ps1 -SemBuild`.

## Mudar o CRM de PC

Para levar tudo (dados, logins, bot e WhatsApp) para outro PC, use o pacote de migração: [MIGRAR.md](MIGRAR.md) (`exportar.ps1` no PC antigo, `importar.ps1` no novo).

## Restaurar um backup

Num PC com o passo 1 a 3 feitos (ou no mesmo PC depois de um problema), em `infra\local`:

```powershell
# 1. Volte o .env do backup (senhas e chaves originais)
Copy-Item C:\CRM-backups\AAAA-MM-DD_HHMM\env.txt .env
# 2. Suba só o banco, vazio
docker compose up -d db
# 3. Mande os arquivos do backup para o contêiner e restaure
docker compose cp C:\CRM-backups\AAAA-MM-DD_HHMM\. db:/tmp/crm-restaurar
docker compose exec -T db bash /crm/db/restaurar.sh
# 4. Suba o resto (não cria nada novo: dono e migrations já estão no backup)
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

A sessão do WhatsApp (Evolution) não vai no backup: depois de restaurar, leia o QR code de novo.

## Atualizar o sistema

```powershell
cd C:\crm-core
git pull
cd infra\local
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

O setup acrescenta sozinho ao `.env` as variáveis novas do `.env.example` (com o valor padrão) e
nunca troca as que já existem.

**Atualização de 09/12 (uma vez só):** antes do `git pull`, apague ou renomeie o
`redefinir-senha.ps1` antigo que foi criado à mão nesta pasta (agora ele vem do repositório). Se
não fizer, o `git pull` para com a mensagem "untracked working tree files would be overwritten
by merge: infra/local/redefinir-senha.ps1". Para renomear:

```powershell
Rename-Item C:\crm-core\infra\local\redefinir-senha.ps1 redefinir-senha-antigo.ps1
```

Depois disso o `git pull` funciona. As linhas `SMTP_...` antigas do `.env` não são mais usadas e
podem ser apagadas.

**Atualização do bot do WhatsApp (09/12, uma vez só):** o `conectar-whatsapp.ps1` que você criou
à mão nesta pasta agora vem do repositório, com o mesmo nome. Antes do `git pull`, renomeie o
antigo (senão o `git pull` para com "untracked working tree files would be overwritten by merge:
infra/local/conectar-whatsapp.ps1"):

```powershell
Rename-Item C:\crm-core\infra\local\conectar-whatsapp.ps1 conectar-whatsapp-antigo.ps1
```

Depois rode o `git pull` e o `setup.ps1` normalmente e siga o passo 12. O número que já está
conectado continua conectado (a instância `colaresjur` é a mesma).

## Comandos úteis (em `C:\crm-core\infra\local`)

```powershell
docker compose ps                  # o que está rodando
docker compose logs -f app         # registros do CRM (Ctrl+C para sair)
docker compose restart app         # reinicia só o CRM
docker compose down                # para tudo (os dados ficam guardados)
docker compose up -d               # sobe tudo de novo
```

**Nunca rode `docker compose down -v`**: o `-v` apaga o banco.

## Riscos e limites (leia)

- **PC desligado, sem internet, sem luz ou reiniciando = sistema fora do ar** (CRM, bot e
  automações). Não há segundo servidor.
- **Um servidor só.** Para reduzir o risco: nobreak, PC sempre ligado (passo 7), backup externo
  semanal e o monitor de disponibilidade (passo 11). Nuvem (ex.: Hostinger) só se o escritório
  quiser contratar e pagar direto.
- A internet do escritório vira a internet do sistema: upload lento ou instável deixa o CRM lento.
- O PC precisa ficar com usuário logado; quem usar o PC no dia a dia não pode desligar o Docker
  Desktop nem "Encerrar" o Windows no fim do dia.
- Backup só protege se a cópia externa for feita toda semana.
- Sem BitLocker, roubo do PC = vazamento de dados pessoais e de saúde (LGPD).
- E-mail de recuperação de senha depende do Resend (passo 10). Sem ele, use o plano B
  (`redefinir-senha.ps1`).
- Ainda falta o monitor de disponibilidade que avise quando o site cair.
- O bot usa o WhatsApp por uma conexão não oficial (Evolution/Baileys): o WhatsApp pode
  bloquear o número. Mensagens que chegam com o CRM parado são respondidas junto com a próxima
  mensagem da pessoa.
