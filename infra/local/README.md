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
| evolution + redis          | WhatsApp da conta mestre                      | http://localhost:18080                                    | `PORTA_EVOLUTION`       |
| cloudflared                | o túnel para a internet                       | —                                                         | —                       |

Todas as portas ficam presas ao próprio PC (`127.0.0.1`): ninguém na rede do escritório nem na
internet acessa direto. Só o que você cadastrar no túnel (passo 6) fica público.
Os números das portas ficam no `.env` e podem ser trocados (ver "Erro de porta" mais abaixo). Os
endereços deste guia usam os padrões; se você trocou alguma porta, use o seu número.

> **Leia antes os riscos (final da página).** PC desligado = sistema fora do ar. Use só para o
> piloto fechado.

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

- http://localhost:13000 — o CRM responde (a tela de login ainda está em construção).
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
   Docker Desktop só liga depois do login, e aí todos os serviços voltam sozinhos
   (`restart: unless-stopped`).
4. Se der, ligue o PC num **nobreak**. Queda de energia = sistema fora até alguém religar e entrar.

## Passo 8 — BitLocker (disco cifrado)

O banco tem dados pessoais e de saúde. Se o PC for roubado, o disco precisa estar cifrado.

1. **Configurações > Privacidade e segurança > Criptografia do dispositivo** (Windows 11 Home) ou
   **Painel de Controle > Criptografia de Unidade de Disco BitLocker** (Windows 11 Pro) > **Ativar**.
2. Salve a **chave de recuperação** fora do PC (conta Microsoft ou impressa no cofre). Sem ela,
   se a placa-mãe der problema, os dados se perdem.

## Passo 9 — Backup diário

Registre a tarefa diária (03:00) no Agendador de Tarefas do Windows:

```powershell
powershell -ExecutionPolicy Bypass -File .\backup.ps1 -Registrar
```

E teste uma vez agora:

```powershell
powershell -ExecutionPolicy Bypass -File .\backup.ps1
```

Cada backup é uma pasta em `C:\CRM-backups\AAAA-MM-DD_HHMM` com o banco do CRM, do n8n e da
Evolution e uma cópia do `.env`. Ficam os últimos **7 dias** (mude em `BACKUP_DIAS` no `.env`). O
histórico fica em `C:\CRM-backups\backup.log`. Se o PC estava desligado às 03:00, o backup roda
assim que ele voltar.

**Cópia externa (obrigatória):** o backup no mesmo PC não protege contra roubo, incêndio ou disco
queimado. **Uma vez por semana**, copie a pasta mais recente de `C:\CRM-backups` para um **pendrive
ou HD externo cifrado com BitLocker To Go** (clique com o botão direito no pendrive > Ativar
BitLocker) e guarde fora do escritório. Não suba o backup para Google Drive/OneDrive sem cifrar:
ele tem dados pessoais e as senhas do sistema.

Uma vez por mês, faça o teste de restauração (abaixo) num PC de teste.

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
- **Só para piloto fechado.** Antes de abrir para tráfego real, voltar a avaliar servidor em
  nuvem (plano B: Hostinger mensal).
- A internet do escritório vira a internet do sistema: upload lento ou instável deixa o CRM lento.
- O PC precisa ficar com usuário logado; quem usar o PC no dia a dia não pode desligar o Docker
  Desktop nem "Encerrar" o Windows no fim do dia.
- Backup só protege se a cópia externa for feita toda semana.
- Sem BitLocker, roubo do PC = vazamento de dados pessoais e de saúde (LGPD).
- Ainda faltam: tela de login no domínio, e-mail (SMTP) para login e troca de senha, e monitor de
  disponibilidade que avise quando o site cair.
