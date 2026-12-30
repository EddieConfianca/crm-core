# Instala ou atualiza o CRM neste PC. Pode rodar quantas vezes quiser (idempotente).
#
#   powershell -ExecutionPolicy Bypass -File .\setup.ps1
#
# O que faz:
#  1. confere Docker Desktop (WSL2) e Docker Compose;
#  2. cria o .env a partir do .env.example, acrescenta as variáveis novas do modelo e gera os segredos
#     que faltarem (nunca troca os que já existem); confere o e-mail (Resend);
#  3. monta as imagens do app e das ferramentas;
#  4. sobe o banco, cria os bancos do n8n e da Evolution, sobe o Supabase;
#  5. aplica as migrations de supabase/migrations que ainda não rodaram;
#  6. cria o login do dono (se ainda não existir), lê o número do bot na Evolution e roda o seed
#     da conta mestre (com o canal de WhatsApp);
#  7. sobe tudo (com o túnel, se houver token do Cloudflare);
#  8. liga o webhook do bot na instância do WhatsApp e avisa se o bot está desligado ou sem IA.

[CmdletBinding()]
param(
    # Pula a montagem das imagens (mais rápido quando o código não mudou).
    [switch]$SemBuild
)

. (Join-Path $PSScriptRoot 'comum.ps1')
Set-Location $Pasta

# ------------------------------------------------------------------ 1. pré-requisitos
Escrever-Passo 'Conferindo Docker e WSL'
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Falhar 'Docker não encontrado. Instale o Docker Desktop (README, passo 1) e abra-o uma vez.'
}
if (Get-Command wsl.exe -ErrorAction SilentlyContinue) {
    try { Nativo -Programa 'wsl.exe' -Argumentos @('--status') -Silencioso; Escrever-Ok 'WSL ok' }
    catch { Falhar 'WSL2 não está pronto. Rode "wsl --install" como administrador e reinicie o PC.' }
} else {
    Falhar 'WSL não encontrado. Rode "wsl --install" como administrador e reinicie o PC.'
}
try { Nativo -Programa 'docker' -Argumentos @('info') -Silencioso }
catch { Falhar 'O Docker Desktop não está rodando. Abra o Docker Desktop, espere ficar verde e rode de novo.' }
try { Nativo -Programa 'docker' -Argumentos @('compose', 'version') -Silencioso }
catch { Falhar 'Docker Compose não encontrado. Atualize o Docker Desktop.' }
Escrever-Ok 'Docker ok'

# ------------------------------------------------------------------ 2. .env e segredos
Escrever-Passo 'Preparando o .env'
if (-not (Test-Path $ArquivoEnv)) {
    # Banco já existe sem .env: gerar senhas novas deixaria o banco inacessível.
    $volume = (& docker volume ls -q --filter 'name=^crm_db_dados$' | Out-String).Trim()
    if ($volume) {
        Falhar ('Já existe um banco (volume crm_db_dados), mas não há .env. Copie o env.txt do ' +
            'backup mais recente para infra\local\.env e rode de novo.')
    }
    Copy-Item (Join-Path $Pasta '.env.example') $ArquivoEnv
    Escrever-Ok '.env criado a partir do .env.example'
}
$envLinhas = Ler-Env
# Variáveis novas do .env.example (ex.: as de e-mail, 09/12) entram com o valor do modelo.
$completo = Completar-Env $envLinhas
$envLinhas = $completo.Linhas
foreach ($nome in $completo.Novos) { Escrever-Ok "$nome acrescentado ao .env (valor do .env.example)" }

$geradosHex = @{
    'POSTGRES_PASSWORD'     = 24
    'JWT_SECRET'            = 32
    'N8N_ENCRYPTION_KEY'    = 32
    'N8N_DB_PASSWORD'       = 24
    'EVOLUTION_API_KEY'     = 32
    'EVOLUTION_DB_PASSWORD' = 24
    'BOT_WEBHOOK_SEGREDO'   = 32
    'DADOS_SENSIVEIS_CHAVE' = 32
}
$jwtNovo = $false
foreach ($nome in $geradosHex.Keys) {
    if (-not (Valor-Env $envLinhas $nome)) {
        $envLinhas = Definir-Env $envLinhas $nome (Segredo-Hex $geradosHex[$nome])
        if ($nome -eq 'JWT_SECRET') { $jwtNovo = $true }
        Escrever-Ok "$nome gerado"
        if ($nome -eq 'DADOS_SENSIVEIS_CHAVE') {
            Escrever-Aviso 'DADOS_SENSIVEIS_CHAVE é a chave do CPF e do laudo: guarde o .env no cofre de senhas agora.'
        }
    }
}
$jwt = Valor-Env $envLinhas 'JWT_SECRET'
foreach ($par in @(@('SUPABASE_ANON_KEY', 'anon'), @('SUPABASE_SERVICE_ROLE_KEY', 'service_role'))) {
    if ($jwtNovo -or -not (Valor-Env $envLinhas $par[0])) {
        $envLinhas = Definir-Env $envLinhas $par[0] (Nova-ChaveSupabase $jwt $par[1])
        Escrever-Ok "$($par[0]) gerada"
    }
}

# Portas: cria as que faltam e troca as que ainda estão no valor antigo (antes de 08/12 eram
# fixas e batiam em faixas reservadas do Windows). Valor escolhido à mão é mantido.
foreach ($nome in $Portas.Keys) {
    $atual = Valor-Env $envLinhas $nome
    if (-not $atual -or $atual -eq [string]$Portas[$nome].Antiga) {
        $envLinhas = Definir-Env $envLinhas $nome ([string]$Portas[$nome].Padrao)
        Escrever-Ok "$nome=$($Portas[$nome].Padrao)"
    }
}
if ((Valor-Env $envLinhas 'API_EXTERNAL_URL') -eq 'http://127.0.0.1:54321') {
    # Vazio = http://127.0.0.1:PORTA_API (docker-compose.yml).
    $envLinhas = Definir-Env $envLinhas 'API_EXTERNAL_URL' ''
    Escrever-Ok 'API_EXTERNAL_URL passa a seguir PORTA_API'
}

$email = Valor-Env $envLinhas 'COLARESJUR_DONO_EMAIL'
while ($email -notmatch '^[^@\s''"]+@[^@\s''"]+\.[^@\s''"]+$') {
    $email = (Read-Host 'E-mail do dono da conta ColaresJur (vai ser o login)').Trim()
}
$envLinhas = Definir-Env $envLinhas 'COLARESJUR_DONO_EMAIL' $email
$nomeDono = Valor-Env $envLinhas 'COLARESJUR_DONO_NOME'
if (-not $nomeDono) {
    $nomeDono = (Read-Host 'Nome do dono (Enter para pular)').Trim()
    if ($nomeDono) { $envLinhas = Definir-Env $envLinhas 'COLARESJUR_DONO_NOME' $nomeDono }
}

# Túnel do Cloudflare: liga o perfil "tunel" só quando houver token.
$perfis = @((Valor-Env $envLinhas 'COMPOSE_PROFILES') -split ',' | Where-Object { $_ -and $_ -ne 'tunel' })
if (Valor-Env $envLinhas 'CLOUDFLARE_TUNNEL_TOKEN') {
    $perfis += 'tunel'
    Escrever-Ok 'Token do Cloudflare encontrado: o túnel vai subir'
} else {
    Escrever-Aviso 'Sem CLOUDFLARE_TUNNEL_TOKEN no .env: o sistema sobe só neste PC (README, passo 6).'
}
$envLinhas = Definir-Env $envLinhas 'COMPOSE_PROFILES' ($perfis -join ',')

# Endereço do CRM: base dos links dos e-mails (o Auth não sobe sem ele).
if (-not (Valor-Env $envLinhas 'DOMINIO_CRM')) {
    Falhar "DOMINIO_CRM está vazio no .env. Preencha com o endereço do CRM (ex.: crm.seudominio.com.br) e rode de novo."
}
# E-mail de recuperação de senha (Resend). Sem a chave o sistema funciona, só não manda e-mail.
if (Valor-Env $envLinhas 'RESEND_API_KEY') {
    if (-not (Valor-Env $envLinhas 'EMAIL_REMETENTE')) {
        Falhar 'RESEND_API_KEY está preenchida, mas EMAIL_REMETENTE está vazio no .env. Preencha o remetente e rode de novo.'
    }
    Escrever-Ok "E-mail ligado: remetente $(Valor-Env $envLinhas 'EMAIL_REMETENTE') pelo Resend"
} else {
    Escrever-Aviso ('Sem RESEND_API_KEY no .env: a recuperação de senha por e-mail fica desligada ' +
        '(README, passo 10). Até lá, para trocar a senha do dono use redefinir-senha.ps1.')
}
Gravar-Env $envLinhas
Escrever-Ok ".env salvo em $ArquivoEnv (guarde uma cópia no cofre de senhas)"

# ------------------------------------------------------------------ portas livres
# Antes de subir qualquer coisa: cada porta tem de estar livre e fora das faixas reservadas.
Escrever-Passo 'Conferindo as portas'
$faixas = Faixas-Reservadas
$doCrm = Portas-DoCrm
$configuradas = @()
foreach ($nome in $Portas.Keys) {
    $v = Porta-Env $envLinhas $nome
    if ($v -match '^\d+$') { $configuradas += [int]$v }
}
$vistas = @{}
$erros = @()
foreach ($nome in $Portas.Keys) {
    $texto = Porta-Env $envLinhas $nome
    if ($texto -notmatch '^\d+$' -or [int]$texto -lt 1024 -or [int]$texto -gt 65535) {
        $erros += "$nome=$texto não é uma porta válida (use um número entre 1024 e 65535)."
        continue
    }
    $porta = [int]$texto
    if ($vistas.ContainsKey($porta)) {
        $erros += "$nome e $($vistas[$porta]) estão com a mesma porta ($porta). Troque uma delas."
        continue
    }
    $vistas[$porta] = $nome
    $motivo = Problema-Porta $porta $faixas $doCrm
    if ($motivo) {
        $sugestao = Sugerir-Porta $porta $faixas $doCrm $configuradas
        $configuradas += $sugestao
        $erros += "A porta $porta ($nome, $($Portas[$nome].Uso)) está $motivo. Troque no .env: $nome=$sugestao"
    }
}
if ($erros.Count) {
    foreach ($e in $erros) { Write-Host "    $e" -ForegroundColor Red }
    Falhar "Edite $ArquivoEnv (Bloco de Notas), salve e rode o setup de novo. Ele continua de onde parou."
}
Escrever-Ok "Portas livres: $(($Portas.Keys | ForEach-Object { "$_=$(Porta-Env $envLinhas $_)" }) -join ', ')"
$portaApi = Porta-Env $envLinhas 'PORTA_API'
$urlApi = "http://127.0.0.1:$portaApi"

$anon = Valor-Env $envLinhas 'SUPABASE_ANON_KEY'
$servico = Valor-Env $envLinhas 'SUPABASE_SERVICE_ROLE_KEY'

# ------------------------------------------------------------------ 3. imagens
if (-not $SemBuild) {
    Escrever-Passo 'Montando as imagens do app e das ferramentas (a primeira vez demora)'
    Compose --profile ferramentas build app ferramentas
}

# ------------------------------------------------------------------ 4. banco e Supabase
Escrever-Passo 'Subindo o banco'
Compose up -d db
$pronto = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        Compose-Saida -Argumentos @('exec', '-T', 'db', 'pg_isready', '-U', 'postgres', '-h', 'localhost') | Out-Null
        $pronto = $true
        break
    }
    catch { Start-Sleep -Seconds 3 }
}
if (-not $pronto) { Falhar 'O banco não respondeu em 3 minutos. Veja: docker compose logs db' }
# Na primeira vez o banco reinicia depois de criar os esquemas; espera estabilizar.
Start-Sleep -Seconds 5
Compose exec -T db bash /crm/db/preparar-bancos.sh

Escrever-Passo 'Subindo o Supabase (auth, rest, kong, meta)'
Compose up -d auth rest kong meta
$pronto = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri "$urlApi/auth/v1/health" `
            -Headers @{ apikey = $anon } | Out-Null
        $pronto = $true
        break
    } catch { Start-Sleep -Seconds 3 }
}
if (-not $pronto) { Falhar 'O Supabase não respondeu em 3 minutos. Veja: docker compose logs auth kong' }
Escrever-Ok 'Supabase no ar'

# ------------------------------------------------------------------ 5. migrations
Escrever-Passo 'Aplicando migrations (supabase/migrations)'
Compose exec -T db bash /crm/db/aplicar-migrations.sh

# ------------------------------------------------------------------ 6. dono e seed
Escrever-Passo 'Conta mestre ColaresJur'
$consulta = "select count(*) from public.usuario where lower(email) = lower(:'email') and papel = 'dono';"
$temDono = Compose-Saida -Entrada $consulta `
    -Argumentos @('exec', '-T', 'db', 'bash', '/crm/db/psql.sh', '-tA', '-v', "email=$email")
if ($temDono -eq '0') {
    $senha = Nova-Senha
    $metadados = @{ nome_empresa = 'ColaresJur' }
    if ($nomeDono) { $metadados.nome = $nomeDono }
    $corpo = @{ email = $email; password = $senha; email_confirm = $true; user_metadata = $metadados } |
        ConvertTo-Json -Compress
    try {
        Invoke-RestMethod -Method Post -Uri "$urlApi/auth/v1/admin/users" `
            -Headers @{ apikey = $servico; Authorization = "Bearer $servico" } `
            -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) | Out-Null
    } catch {
        Falhar "Não consegui criar o login $email no Auth: $($_.Exception.Message). Se o e-mail já existe sem conta, apague-o no Studio (Authentication) e rode de novo."
    }
    Write-Host ''
    Write-Host '    Login do dono criado. ANOTE AGORA no cofre de senhas (não aparece de novo):' -ForegroundColor Yellow
    Write-Host "      e-mail: $email" -ForegroundColor Yellow
    Write-Host "      senha provisória: $senha" -ForegroundColor Yellow
    Write-Host '    Depois de entrar, troque em Configurações > Segurança.' -ForegroundColor Yellow
} else {
    Escrever-Ok "Dono $email já existe"
}

# Número do bot: lido da instância conectada na Evolution (conectar-whatsapp.ps1), para o seed
# cadastrar o canal de WhatsApp da conta.
Escrever-Passo 'WhatsApp do bot (Evolution)'
$instancia = Instancia-Bot $envLinhas
$situacao = $null
Compose up -d redis evolution
if (Esperar-Evolution $envLinhas) {
    try { $situacao = Situacao-Instancia $envLinhas $instancia }
    catch { Escrever-Aviso "Não consegui consultar a Evolution: $($_.Exception.Message)" }
} else {
    Escrever-Aviso 'A Evolution não respondeu em 3 minutos. Veja: docker compose logs evolution'
}
if (-not $situacao) {
    Escrever-Aviso "Instância $instancia não existe na Evolution: rode .\conectar-whatsapp.ps1 para conectar o número do bot."
} elseif ($situacao.Estado -ne 'open') {
    Escrever-Aviso "O WhatsApp da instância $instancia está desconectado ($($situacao.Estado)): rode .\conectar-whatsapp.ps1."
} elseif ($situacao.Numero) {
    if ((Valor-Env $envLinhas 'COLARESJUR_NUMERO') -ne $situacao.Numero -or
        (Valor-Env $envLinhas 'COLARESJUR_INSTANCIA') -ne $instancia) {
        $envLinhas = Definir-Env $envLinhas 'COLARESJUR_INSTANCIA' $instancia
        $envLinhas = Definir-Env $envLinhas 'COLARESJUR_NUMERO' $situacao.Numero
        Gravar-Env $envLinhas
    }
    Escrever-Ok "WhatsApp conectado: instância $instancia, número $($situacao.Numero)"
}

# Seed idempotente. --gerar-chave só cria a chave do n8n se a conta não tiver uma ativa,
# e mostra o valor uma única vez: guardar no cofre de credenciais do n8n.
Compose --profile ferramentas run --rm ferramentas pnpm db:seed:colaresjur --gerar-chave

# ------------------------------------------------------------------ 7. tudo no ar
Escrever-Passo 'Subindo app, n8n, Evolution, Studio e túnel'
Compose up -d --remove-orphans
# O túnel guarda conexões abertas com o app; quando o app é recriado (novo build), elas ficam
# apontando para o contêiner antigo e o domínio dá erro 524 (tempo esgotado). Reiniciar o
# cloudflared depois de subir tudo resolve.
if ($perfis -contains 'tunel') { Compose restart cloudflared }
# O kong guarda o endereço interno do auth. Quando o auth é recriado (setup, troca do .env), o
# endereço muda e o kong responde 502: o login entra e desloga em seguida. Reiniciar o kong depois
# de subir tudo faz ele achar o endereço novo (problema visto em 30/12).
Compose restart kong
Compose ps

# ------------------------------------------------------------------ 8. bot do WhatsApp
Escrever-Passo 'Bot de triagem no WhatsApp'
if ($situacao) {
    try {
        Ligar-WebhookBot $envLinhas $instancia
        Escrever-Ok "Webhook ligado: mensagens da instância $instancia vão para o CRM"
    } catch {
        Escrever-Aviso "Não consegui ligar o webhook na instância ${instancia}: $($_.Exception.Message)"
    }
}
if (-not (Valor-Env $envLinhas 'GROQ_API_KEY')) {
    Escrever-Aviso ('Sem GROQ_API_KEY no .env: o bot entende só as palavras-chave e pede para escrever ' +
        'quando chegar áudio (README, passo 12.1).')
}
if (-not (Valor-Env $envLinhas 'DATAJUD_CHAVE')) {
    Escrever-Aviso ('Sem DATAJUD_CHAVE no .env: a página do processo mostra as publicações do DJEN, ' +
        'mas não as movimentações do tribunal (README, passo 15).')
}
if ((Valor-Env $envLinhas 'BOT_ATIVO') -ne 'true') {
    Escrever-Aviso ('BOT_ATIVO=false: as mensagens aparecem em Conversas, mas o bot NÃO responde. ' +
        'Para ligar: README, passo 12.2.')
} else {
    Escrever-Ok 'BOT_ATIVO=true: o bot responde contatos novos.'
}

Write-Host ''
Write-Host 'Pronto. Neste PC:' -ForegroundColor Green
Write-Host "  CRM ............ http://localhost:$(Porta-Env $envLinhas 'PORTA_APP')"
Write-Host "  Studio (banco) . http://localhost:$(Porta-Env $envLinhas 'PORTA_STUDIO')"
Write-Host "  n8n ............ http://localhost:$(Porta-Env $envLinhas 'PORTA_N8N')"
Write-Host "  Evolution API .. http://localhost:$(Porta-Env $envLinhas 'PORTA_EVOLUTION')"
if ($perfis -contains 'tunel') {
    Write-Host "  Na internet .... https://$(Valor-Env $envLinhas 'DOMINIO_CRM')"
}
Write-Host ''
Write-Host 'Próximo passo: backup diário -> powershell -ExecutionPolicy Bypass -File .\backup.ps1 -Registrar'
