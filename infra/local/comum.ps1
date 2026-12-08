# Funções usadas por setup.ps1 e backup.ps1. Não rodar sozinho.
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
