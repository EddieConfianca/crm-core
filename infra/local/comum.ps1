# Funções usadas por setup.ps1, backup.ps1 e redefinir-senha.ps1. Não rodar sozinho.
# Compatível com o Windows PowerShell 5.1 que já vem no Windows 11.

$ErrorActionPreference = 'Stop'
$Pasta = $PSScriptRoot
$ArquivoEnv = Join-Path $Pasta '.env'

function Escrever-Passo([string]$texto) {
    Write-Host ''
    Write-Host "==> $texto" -ForegroundColor Cyan
}

function Escrever-Ok([string]$texto) { Write-Host "    $texto" -ForegroundColor Green }
function Escrever-Aviso([string]$texto) { Write-Host "    $texto" -ForegroundColor Yellow }

function Falhar([string]$texto) {
    Write-Host ''
    Write-Host "ERRO: $texto" -ForegroundColor Red
    exit 1
}

# Roda um programa externo (docker) e para tudo se ele falhar.
# A saída de erro do docker (barra de progresso) vai direto para a tela e não é tratada como erro.
function Nativo {
    param([Parameter(Mandatory)][string]$Programa, [string[]]$Argumentos, [switch]$Silencioso)
    $anterior = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        if ($Silencioso) { & $Programa @Argumentos *> $null } else { & $Programa @Argumentos }
        $codigo = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $anterior
    }
    if ($codigo -ne 0) { throw "Falhou: $Programa $($Argumentos -join ' ') (código $codigo)" }
}

# docker compose sempre a partir desta pasta (lê o .env daqui). Função simples de propósito:
# os argumentos (-T, -v, -d...) passam direto para o docker, sem o PowerShell interpretar.
function Compose {
    Nativo -Programa 'docker' -Argumentos (@('compose', '-f', (Join-Path $Pasta 'docker-compose.yml'), '--project-directory', $Pasta) + $args)
}

# Igual a Compose, mas devolve a saída (texto) em vez de mostrar na tela.
# -Entrada (opcional) é mandado para a entrada padrão do comando.
function Compose-Saida {
    param([string[]]$Argumentos, [string]$Entrada)
    $todos = @('compose', '-f', (Join-Path $Pasta 'docker-compose.yml'), '--project-directory', $Pasta) + $Argumentos
    $anterior = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        if ($Entrada) { $saida = $Entrada | & docker @todos } else { $saida = & docker @todos }
        $codigo = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $anterior
    }
    if ($codigo -ne 0) { throw "Falhou: docker $($todos -join ' ') (código $codigo)" }
    return (($saida | Out-String).Trim())
}

# ------------------------------------------------------------------ .env
# Lê o .env mantendo a ordem e os comentários.
function Ler-Env {
    if (-not (Test-Path $ArquivoEnv)) { return ,@() }
    return ,@([IO.File]::ReadAllLines($ArquivoEnv))
}

function Valor-Env([string[]]$linhas, [string]$nome) {
    foreach ($l in $linhas) {
        if ($l -match "^\s*$([regex]::Escape($nome))=(.*)$") { return $Matches[1].Trim() }
    }
    return ''
}

function Definir-Env([string[]]$linhas, [string]$nome, [string]$valor) {
    $achou = $false
    $novas = foreach ($l in $linhas) {
        if ($l -match "^\s*$([regex]::Escape($nome))=") { $achou = $true; "$nome=$valor" } else { $l }
    }
    if (-not $achou) { $novas = @($novas) + "$nome=$valor" }
    return ,@($novas)
}

# Acrescenta ao .env as variáveis que existem no .env.example e ainda faltam nele (com o valor
# do modelo). Valores já preenchidos nunca mudam. Devolve @{ Linhas; Novos }.
function Completar-Env([string[]]$linhas) {
    $novos = @()
    foreach ($l in [IO.File]::ReadAllLines((Join-Path $Pasta '.env.example'))) {
        if (-not ($l -match '^\s*([A-Za-z0-9_]+)=')) { continue }
        $nome = $Matches[1]
        $padrao = "^\s*$([regex]::Escape($nome))="
        if (-not ($linhas | Where-Object { $_ -match $padrao })) {
            $linhas = @($linhas) + $l.Trim()
            $novos += $nome
        }
    }
    return @{ Linhas = @($linhas); Novos = $novos }
}

# Grava em UTF-8 sem BOM e com LF (o Docker Compose lê melhor assim).
function Gravar-Env([string[]]$linhas) {
    $texto = ($linhas -join "`n") + "`n"
    [IO.File]::WriteAllText($ArquivoEnv, $texto, (New-Object Text.UTF8Encoding($false)))
}

# ------------------------------------------------------------------ segredos
function Bytes-Aleatorios([int]$n) {
    $b = New-Object byte[] $n
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($b)
    $rng.Dispose()
    return ,$b
}

# Só letras e números (hexadecimal): seguro dentro de URLs de conexão.
function Segredo-Hex([int]$bytes = 32) {
    return ((Bytes-Aleatorios $bytes) | ForEach-Object { $_.ToString('x2') }) -join ''
}

# Número aleatório entre 0 e n-1, sem viés.
function Indice-Aleatorio([int]$n) {
    $limite = 256 - (256 % $n)
    while ($true) {
        $b = (Bytes-Aleatorios 1)[0]
        if ($b -lt $limite) { return $b % $n }
    }
}

# Senha que cumpre a regra do CRM (mínimo 6 caracteres e pelo menos 1 caractere especial):
# 12 caracteres, 2 deles especiais, sem letras e números que se confundem (0/O, 1/l/I).
function Nova-Senha {
    $letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    $especiais = '@#%&*!?-'
    $c = New-Object 'System.Collections.Generic.List[char]'
    for ($i = 0; $i -lt 10; $i++) { $c.Add($letras[(Indice-Aleatorio $letras.Length)]) }
    for ($i = 0; $i -lt 2; $i++) {
        $c.Insert((Indice-Aleatorio ($c.Count + 1)), $especiais[(Indice-Aleatorio $especiais.Length)])
    }
    return (-join $c)
}

function Base64Url([byte[]]$b) {
    return [Convert]::ToBase64String($b).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

# Chave do Supabase: JWT HS256 com o papel (anon ou service_role), válido por 10 anos.
function Nova-ChaveSupabase([string]$segredo, [string]$papel) {
    $utf8 = [Text.Encoding]::UTF8
    $agora = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $expira = $agora + 10 * 365 * 24 * 3600
    $cabecalho = '{"alg":"HS256","typ":"JWT"}'
    $corpo = '{"role":"' + $papel + '","iss":"supabase","iat":' + $agora + ',"exp":' + $expira + '}'
    $semAssinatura = (Base64Url $utf8.GetBytes($cabecalho)) + '.' + (Base64Url $utf8.GetBytes($corpo))
    $hmac = New-Object Security.Cryptography.HMACSHA256 -ArgumentList (, $utf8.GetBytes($segredo))
    $assinatura = Base64Url $hmac.ComputeHash($utf8.GetBytes($semAssinatura))
    $hmac.Dispose()
    return "$semAssinatura.$assinatura"
}

# ------------------------------------------------------------------ portas
# Portas publicadas no PC: variável do .env, padrão atual e valor antigo (até 08/12 eram fixas).
$Portas = [ordered]@{
    PORTA_DB        = @{ Padrao = 15432; Antiga = 54322; Uso = 'banco Postgres' }
    PORTA_API       = @{ Padrao = 15421; Antiga = 54321; Uso = 'API do Supabase' }
    PORTA_STUDIO    = @{ Padrao = 15423; Antiga = 54323; Uso = 'Studio' }
    PORTA_APP       = @{ Padrao = 13000; Antiga = 3000; Uso = 'CRM' }
    PORTA_N8N       = @{ Padrao = 15678; Antiga = 5678; Uso = 'n8n' }
    PORTA_EVOLUTION = @{ Padrao = 18080; Antiga = 8080; Uso = 'Evolution API' }
}

function Porta-Env([string[]]$linhas, [string]$nome) {
    $v = Valor-Env $linhas $nome
    if ($v) { return $v }
    return [string]$Portas[$nome].Padrao
}

# Faixas que o Windows (Hyper-V/WSL) reservou: nenhum programa consegue usar essas portas.
function Faixas-Reservadas {
    $faixas = @()
    $anterior = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { $saida = & netsh interface ipv4 show excludedportrange protocol=tcp 2>$null } catch { $saida = @() }
    finally { $ErrorActionPreference = $anterior }
    foreach ($l in $saida) {
        if ($l -match '^\s*(\d+)\s+(\d+)') { $faixas += , @([int]$Matches[1], [int]$Matches[2]) }
    }
    return , $faixas
}

# Portas já publicadas pelos contêineres deste projeto: rodar o setup de novo não pode acusá-las.
function Portas-DoCrm {
    $anterior = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { $saida = & docker ps --filter 'label=com.docker.compose.project=crm' --format '{{.Ports}}' 2>$null }
    finally { $ErrorActionPreference = $anterior }
    $portas = @()
    foreach ($m in [regex]::Matches(($saida | Out-String), '127\.0\.0\.1:(\d+)->')) {
        $portas += [int]$m.Groups[1].Value
    }
    return , $portas
}

# Devolve $null se a porta está livre, ou o motivo de não estar.
function Problema-Porta([int]$porta, $faixas, $doCrm) {
    if ($doCrm -contains $porta) { return $null }
    foreach ($f in $faixas) {
        if ($porta -ge $f[0] -and $porta -le $f[1]) {
            return "reservada pelo Windows (faixa $($f[0])-$($f[1]) de 'netsh interface ipv4 show excludedportrange protocol=tcp')"
        }
    }
    if (Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue) {
        return 'em uso por outro programa'
    }
    return $null
}

# Próxima porta livre depois de $porta, fora de $evitar.
function Sugerir-Porta([int]$porta, $faixas, $doCrm, $evitar) {
    for ($q = $porta + 1; $q -le 65535; $q++) {
        foreach ($f in $faixas) { if ($q -ge $f[0] -and $q -le $f[1]) { $q = $f[1] + 1 } }
        if ($q -gt 65535) { break }
        if ($evitar -contains $q) { continue }
        if (-not (Problema-Porta $q $faixas $doCrm)) { return $q }
    }
    return $null
}

# Manda um e-mail pelo Resend (RESEND_API_KEY, EMAIL_REMETENTE e EMAIL_NOME do .env) para
# ALERTA_EMAIL. Sem chave ou sem destinatário, só avisa na tela. Nunca derruba quem chamou.
function Enviar-Alerta([string]$assunto, [string]$texto) {
    try {
        $linhas = Ler-Env
        $chave = Valor-Env $linhas 'RESEND_API_KEY'
        $para = Valor-Env $linhas 'ALERTA_EMAIL'
        if (-not $chave -or -not $para) {
            Escrever-Aviso 'Alerta por e-mail desligado (falta RESEND_API_KEY ou ALERTA_EMAIL no .env).'
            return
        }
        $de = Valor-Env $linhas 'EMAIL_REMETENTE'
        if (-not $de) { $de = 'naoresponda@colaresjur.com.br' }
        $nome = Valor-Env $linhas 'EMAIL_NOME'
        if (-not $nome) { $nome = 'ColaresJur' }
        $corpo = @{
            from    = "$nome <$de>"
            to      = @($para -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
            subject = $assunto
            text    = "$texto`n`nPC: $env:COMPUTERNAME`nHora: $(Get-Date -Format 'dd/MM/yyyy HH:mm')"
        } | ConvertTo-Json -Compress
        Invoke-RestMethod -Method Post -Uri 'https://api.resend.com/emails' `
            -Headers @{ Authorization = "Bearer $chave" } `
            -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) | Out-Null
        Escrever-Ok "Alerta enviado para $para"
    } catch {
        Escrever-Aviso "Não consegui mandar o alerta por e-mail: $($_.Exception.Message)"
    }
}

# ------------------------------------------------------------------ Evolution API (WhatsApp)
# Usadas por setup.ps1 e conectar-whatsapp.ps1. A Evolution só escuta em 127.0.0.1 neste PC.

function Url-Evolution([string[]]$linhas) {
    return "http://127.0.0.1:$(Porta-Env $linhas 'PORTA_EVOLUTION')"
}

function Instancia-Bot([string[]]$linhas) {
    $nome = Valor-Env $linhas 'EVOLUTION_INSTANCIA'
    if ($nome) { return $nome }
    return 'colaresjur'
}

# Chama a API da Evolution com a chave do .env. Corpo (opcional) vai como JSON em UTF-8.
function Chamar-Evolution([string[]]$linhas, [string]$metodo, [string]$caminho, $corpo) {
    $parametros = @{
        Method  = $metodo
        Uri     = "$(Url-Evolution $linhas)$caminho"
        Headers = @{ apikey = (Valor-Env $linhas 'EVOLUTION_API_KEY') }
        TimeoutSec = 20
    }
    if ($null -ne $corpo) {
        $json = $corpo | ConvertTo-Json -Depth 6 -Compress
        $parametros.ContentType = 'application/json; charset=utf-8'
        $parametros.Body = [Text.Encoding]::UTF8.GetBytes($json)
    }
    return Invoke-RestMethod @parametros
}

# Espera a Evolution responder (até 3 minutos). Devolve $true se respondeu.
function Esperar-Evolution([string[]]$linhas) {
    for ($i = 0; $i -lt 60; $i++) {
        try { Chamar-Evolution $linhas 'Get' '/instance/fetchInstances' $null | Out-Null; return $true }
        catch { Start-Sleep -Seconds 3 }
    }
    return $false
}

# Situação da instância do bot: $null se não existe; senão @{ Estado = 'open'|'connecting'|'close';
# Numero = '5596...' (só quando conectada) }.
function Situacao-Instancia([string[]]$linhas, [string]$instancia) {
    $resposta = Chamar-Evolution $linhas 'Get' "/instance/fetchInstances?instanceName=$instancia" $null
    # O PowerShell 5.1 devolve a lista do JSON como um item só: abre os dois níveis.
    $lista = foreach ($x in $resposta) { foreach ($y in $x) { $y } }
    $item = $lista | Where-Object { $_.name -eq $instancia -or $_.instance.instanceName -eq $instancia } |
        Select-Object -First 1
    if (-not $item) { return $null }
    $estado = $item.connectionStatus
    if (-not $estado) { $estado = $item.instance.status }
    $dono = $item.ownerJid
    if (-not $dono) { $dono = $item.instance.owner }
    $numero = ''
    if ($dono) { $numero = ($dono -replace '@.*$', '') -replace '\D', '' }
    return @{ Estado = $estado; Numero = $numero }
}

# Liga, na instância, o webhook de mensagens recebidas para o app (rede interna do Docker).
function Ligar-WebhookBot([string[]]$linhas, [string]$instancia) {
    $segredo = Valor-Env $linhas 'BOT_WEBHOOK_SEGREDO'
    $corpo = @{
        webhook = @{
            enabled  = $true
            url      = "http://app:3000/api/interno/whatsapp?segredo=$segredo"
            byEvents = $false
            base64   = $false
            events   = @('MESSAGES_UPSERT')
        }
    }
    Chamar-Evolution $linhas 'Post' "/webhook/set/$instancia" $corpo | Out-Null
}
