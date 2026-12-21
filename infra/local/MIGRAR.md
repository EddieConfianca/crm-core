# Mudar o CRM de PC (pacote de migração)

Este manual leva o CRM inteiro de um PC Windows para outro. Leva os clientes, as conversas, as tarefas, a agenda, os logins, o bot e o WhatsApp do bot. O site continua no mesmo endereço (`https://crm.colaresjur.com.br`). O bot continua no mesmo número.

O pacote é feito de duas ferramentas que já vêm no projeto, em `C:\crm-core\infra\local`:

| Ferramenta     | Onde roda     | O que faz                                                           |
| -------------- | ------------- | ------------------------------------------------------------------- |
| `exportar.ps1` | PC **antigo** | Para o atendimento e junta tudo numa pasta `pacote-AAAA-MM-DD_HHMM` |
| `importar.ps1` | PC **novo**   | Confere o pacote, restaura tudo e sobe o CRM                        |

O que vai dentro do pacote:

| Arquivo                                                      | Para que serve                                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `banco\postgres.dump`                                        | Todos os dados do CRM: clientes, conversas, tarefas, agenda, logins, auditoria   |
| `banco\n8n.dump`, `banco\evolution.dump`, `banco\papeis.sql` | Bancos do n8n e da Evolution, e os usuários do banco                             |
| `evolution_instancias.tgz`                                   | Sessão do WhatsApp do bot (no PC novo **não** precisa ler o QR code)             |
| `n8n_dados.tgz`                                              | Configuração do n8n                                                              |
| `env.txt`                                                    | O arquivo `.env`: senhas, chaves (Groq, Resend, Meta, Google) e o token do túnel |
| `manifesto.txt`                                              | Data, PC de origem, versão do código e a conferência de cada arquivo (SHA-256)   |

> **Atenção.**
>
> - **Tem dados pessoais e todas as senhas.** O pacote leva os dados pessoais dos clientes e todas as senhas do sistema. Leve só num **pendrive ou HD externo com BitLocker To Go** (Passo 0). Nunca mande por e-mail, WhatsApp, Google Drive ou outra nuvem pessoal.
> - **Nunca os dois PCs ao mesmo tempo.** O túnel do Cloudflare e o WhatsApp do bot não podem ficar ligados nos dois PCs. Se ficarem, o site e o bot respondem às vezes de um PC, às vezes do outro, e os dados se perdem. O `exportar.ps1` já desliga o PC antigo.

Tempo total: cerca de 1 hora. O site e o bot ficam fora do ar desde o começo da parte 2 até o fim da parte 3.

---

## Parte 1 — Preparar (sem parar nada)

### Passo 0 — Pendrive cifrado

1. Ponha o pendrive (ou HD externo) no PC antigo.
2. Abra o **Explorador de Arquivos**, clique com o botão direito no pendrive e escolha **Ativar o BitLocker**.
3. Marque **Usar uma senha para desbloquear a unidade** e crie uma senha forte. Guarde essa senha no cofre de senhas.
4. Salve a chave de recuperação no cofre também.
5. Espere a cifragem terminar.

Deve aparecer um cadeado no ícone do pendrive.

### Passo 1 — PC novo pronto

No PC **novo**, faça os passos 1, 2 e 3 do [README](README.md): instalar o Docker Desktop com WSL2, instalar o Git e baixar o projeto em `C:\crm-core`.

**Não** rode o `setup.ps1` (passo 4 do README): quem roda o setup é o `importar.ps1`.

No fim, o Docker Desktop tem que mostrar **Engine running** no canto de baixo.

Deixe também o PC novo pronto para ficar sempre ligado (README, passo 7) e com BitLocker no disco (README, passo 8).

### Passo 2 — Ensaio (recomendado)

O ensaio gera um pacote sem desligar nada, para conferir que funciona.

No PC **antigo**, abra o PowerShell: menu Iniciar, digite `PowerShell` e aperte Enter.

```powershell
cd C:\crm-core\infra\local
```

```powershell
powershell -ExecutionPolicy Bypass -File .\exportar.ps1 -ManterLigado
```

Deve aparecer, nessa ordem:

- `==> 1/5 Parando o atendimento`
- `==> 5/5 Conferindo` e depois `Pacote pronto: C:\CRM-migracao\pacote-...`
- `Ensaio: este PC voltou a atender.`

O site fica fora do ar por 1 a 3 minutos durante o ensaio.

Depois do ensaio, apague a pasta do ensaio. É um pacote de verdade, com dados pessoais.

```powershell
Remove-Item -Recurse -Force C:\CRM-migracao
```

---

## Parte 2 — Gerar o pacote (no PC antigo)

Escolha um horário com pouco movimento: à noite ou no fim de semana.

### Passo 3 — Exportar

1. Ponha o pendrive cifrado no PC antigo e desbloqueie com a senha.
2. Veja a letra dele no Explorador de Arquivos. Nos exemplos abaixo é `E:`.
3. No PowerShell:

```powershell
cd C:\crm-core\infra\local
```

```powershell
powershell -ExecutionPolicy Bypass -File .\exportar.ps1 -Destino E:\
```

Deve aparecer, no fim:

- `Pacote pronto: E:\pacote-AAAA-MM-DD_HHMM (... MB)`
- `Este PC parou de atender e não liga sozinho ao reiniciar.`

A partir daqui, o site e o bot ficam fora do ar até o fim da parte 3.

Se aparecer `ERRO:`, o script religa o PC antigo sozinho. Nada foi apagado. Copie a tela e mande para o suporte.

4. No Explorador de Arquivos, clique com o botão direito no pendrive e escolha **Ejetar**.

---

## Parte 3 — Restaurar (no PC novo)

### Passo 4 — Importar

1. Ponha o pendrive no PC **novo** e desbloqueie com a senha.
2. Confira que o Docker Desktop está aberto, com **Engine running**.
3. Abra o PowerShell: menu Iniciar, digite `PowerShell` e aperte Enter.

```powershell
cd C:\crm-core\infra\local
```

Troque o nome da pasta abaixo pelo nome do seu pacote. Ele aparece no pendrive.

```powershell
powershell -ExecutionPolicy Bypass -File .\importar.ps1 -Pacote E:\pacote-AAAA-MM-DD_HHMM
```

Deve aparecer, nessa ordem:

- `Todos os arquivos conferem com o manifesto.`
- `Banco restaurado.`
- `evolution_instancias` e `n8n_dados`
- As telas do `setup.ps1`. A montagem das imagens demora de 10 a 20 minutos na primeira vez.
- `Migração concluída.`

Sobre o aviso `pg_restore terminou com avisos` no passo 4/6: é esperado (objetos internos do Supabase já existem). Só é problema se o setup falhar depois.

Se aparecer `Arquivos estragados na cópia`, copie a pasta do pacote de novo do PC antigo. Ele ainda está lá, em `C:\CRM-migracao` ou no pendrive.

---

## Parte 4 — Conferir e terminar

### Passo 5 — Ligar sozinho e backup diário

No PowerShell do PC **novo**, ainda em `C:\crm-core\infra\local`:

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1 -Registrar
```

Deve aparecer: `Tarefa 'CRM ColaresJur - iniciar' registrada`.

```powershell
powershell -ExecutionPolicy Bypass -File .\backup.ps1 -Registrar
```

Deve aparecer: `Tarefa 'CRM ColaresJur - backup diario' registrada para todo dia às 18:00.`

### Passo 6 — Conferir

1. Abra `https://crm.colaresjur.com.br` e entre com o seu login de sempre. A senha é a mesma.
2. Confira que os clientes e as conversas de ontem estão lá.
3. De outro celular, mande "oi" para o WhatsApp do bot. A Deyzi tem que responder em até 1 minuto, e a conversa aparece na tela Conversas.
4. Em **Configurações › Agenda**, confira que a agenda do Google continua conectada.
5. Se usa Instagram e Facebook, mande uma mensagem de teste pelo Instagram e confira em Conversas.

Se o bot não responder:

```powershell
powershell -ExecutionPolicy Bypass -File .\conectar-whatsapp.ps1
```

Se pedir, leia o QR code com o celular do número do bot. O caminho no celular é **WhatsApp › Aparelhos conectados**.

### Passo 7 — Fechar o PC antigo

Espere **uma semana** com o PC novo funcionando. Depois:

1. No PC antigo, apague a pasta `C:\CRM-migracao`, se existir. Ela tem dados pessoais.
2. Apague os backups antigos em `C:\CRM-backups`.
3. Se o PC antigo for sair do escritório, formate o disco.

Guarde o pendrive com o pacote em lugar seguro até o primeiro backup diário do PC novo dar certo. Depois apague o pacote do pendrive.

---

## Voltar atrás (desistir da migração)

Se algo der errado no PC novo e for preciso voltar ao antigo:

1. No PC **novo**, desligue o CRM:

```powershell
cd C:\crm-core\infra\local
```

```powershell
docker compose stop
```

2. No PC **antigo**, abra o PowerShell e religue o CRM:

```powershell
cd C:\crm-core\infra\local
```

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```

3. Ainda no PC antigo, religue as tarefas automáticas:

```powershell
Enable-ScheduledTask -TaskName 'CRM ColaresJur - iniciar'
```

```powershell
Enable-ScheduledTask -TaskName 'CRM ColaresJur - backup diario'
```

O que entrou no PC novo depois da importação, como mensagens novas, **não** volta para o antigo. Por isso, decida cedo.

---

## Perguntas comuns

**Preciso mudar algo no Cloudflare, no Google ou na Meta?**
Não. O token do túnel, as chaves do Google e da Meta vão no `env.txt`, e o endereço do site não muda.

**O PC novo pode ter outro nome ou outra pasta?**
O nome do PC pode mudar. A pasta precisa ser `C:\crm-core`, porque as tarefas automáticas e os manuais usam esse caminho.

**O código precisa ser da mesma versão?**
Pode ser igual ou mais novo (`git pull` no PC novo antes do `importar.ps1`). O `importar.ps1` avisa quando as versões são diferentes. As mudanças novas no banco entram sozinhas no setup.

**Posso usar o pacote como backup?**
Ele serve, mas o backup diário (`backup.ps1`) já faz isso todo dia. O pacote é para mudar de PC.
