# Conecta o número do bot (WhatsApp) na Evolution API deste PC. Pode rodar de novo quando
# quiser: se o número já estiver conectado, só confere e liga o webhook do bot.
#
#   powershell -ExecutionPolicy Bypass -File .\conectar-whatsapp.ps1
#
# O que faz:
#  1. sobe a Evolution (se não estiver no ar);
#  2. cria a instância do bot (EVOLUTION_INSTANCIA do .env, padrão colaresjur) se não existir;
#  3. mostra o QR Code para ler no celular do bot e espera conectar;
#  4. grava o número e a instância no .env (COLARESJUR_NUMERO e COLARESJUR_INSTANCIA);
#  5. liga o webhook de mensagens recebidas para o CRM (rede interna do Docker).
# Depois rode o setup.ps1 -SemBuild para cadastrar o canal na conta ColaresJur.

[CmdletBinding()]
param(
    # Quanto tempo esperar a leitura do QR Code, em minutos.
    [int]$Minutos = 5
)

. (Join-Path $PSScriptRoot 'comum.ps1')
Set-Location $Pasta

$envLinhas = Ler-Env
if (-not (Valor-Env $envLinhas 'EVOLUTION_API_KEY')) {
    Falhar 'O .env não tem EVOLUTION_API_KEY. Rode o setup.ps1 primeiro.'
}
$instancia = Instancia-Bot $envLinhas

Escrever-Passo 'Subindo a Evolution API'
Compose up -d redis evolution
if (-not (Esperar-Evolution $envLinhas)) {
    Falhar 'A Evolution não respondeu em 3 minutos. Veja: docker compose logs evolution'
}
Escrever-Ok 'Evolution no ar'

Escrever-Passo "Instância $instancia"
$situacao = Situacao-Instancia $envLinhas $instancia
if (-not $situacao) {
    Chamar-Evolution $envLinhas 'Post' '/instance/create' @{
        instanceName = $instancia
        integration  = 'WHATSAPP-BAILEYS'
        qrcode       = $true
    } | Out-Null
    Escrever-Ok "Instância $instancia criada"
    $situacao = @{ Estado = 'connecting'; Numero = '' }
} else {
    Escrever-Ok "Instância $instancia já existe (situação: $($situacao.Estado))"
}

if ($situacao.Estado -ne 'open') {
    Escrever-Passo 'Ler o QR Code no celular do bot'
    Write-Host '    No celular do número do bot: WhatsApp > Configurações (ou os 3 pontinhos) >' -ForegroundColor Yellow
    Write-Host '    Dispositivos conectados > Conectar dispositivo, e aponte a câmera para o QR Code' -ForegroundColor Yellow
    Write-Host '    que vai abrir na tela. O QR Code muda a cada 40 segundos (abre de novo sozinho).' -ForegroundColor Yellow
    $arquivo = Join-Path $env:TEMP 'whatsapp-qrcode.png'
    $fim = (Get-Date).AddMinutes($Minutos)
    $proximoQr = Get-Date
    while ((Get-Date) -lt $fim) {
        if ((Get-Date) -ge $proximoQr) {
            $qr = Chamar-Evolution $envLinhas 'Get' "/instance/connect/$instancia" $null
            $base64 = $qr.base64
            if ($base64) {
                $base64 = $base64 -replace '^data:image/[a-z]+;base64,', ''
                [IO.File]::WriteAllBytes($arquivo, [Convert]::FromBase64String($base64))
                Start-Process $arquivo
            }
            $proximoQr = (Get-Date).AddSeconds(40)
        }
        Start-Sleep -Seconds 3
        $situacao = Situacao-Instancia $envLinhas $instancia
        if ($situacao -and $situacao.Estado -eq 'open') { break }
    }
    Remove-Item $arquivo -ErrorAction SilentlyContinue
    if (-not $situacao -or $situacao.Estado -ne 'open') {
        Falhar "O WhatsApp não conectou em $Minutos minutos. Rode este script de novo."
    }
}
Escrever-Ok 'WhatsApp conectado'

# O número às vezes demora alguns segundos para aparecer depois de conectar.
for ($i = 0; $i -lt 10 -and -not $situacao.Numero; $i++) {
    Start-Sleep -Seconds 3
    $situacao = Situacao-Instancia $envLinhas $instancia
}
if ($situacao.Numero) {
    $envLinhas = Definir-Env $envLinhas 'EVOLUTION_INSTANCIA' $instancia
    $envLinhas = Definir-Env $envLinhas 'COLARESJUR_INSTANCIA' $instancia
    $envLinhas = Definir-Env $envLinhas 'COLARESJUR_NUMERO' $situacao.Numero
    Gravar-Env $envLinhas
    Escrever-Ok "Número $($situacao.Numero) gravado no .env"
} else {
    Escrever-Aviso 'Não consegui ler o número conectado. O setup.ps1 tenta de novo.'
}

Escrever-Passo 'Webhook do bot (mensagens recebidas -> CRM)'
if (-not (Valor-Env $envLinhas 'BOT_WEBHOOK_SEGREDO')) {
    Escrever-Aviso 'O .env ainda não tem BOT_WEBHOOK_SEGREDO: rode o setup.ps1, que gera o segredo e liga o webhook.'
} else {
    Ligar-WebhookBot $envLinhas $instancia
    Escrever-Ok 'Webhook ligado'
}

Write-Host ''
Write-Host 'Pronto. Agora rode: powershell -ExecutionPolicy Bypass -File .\setup.ps1 -SemBuild' -ForegroundColor Green
Write-Host '(cadastra o canal de WhatsApp na conta ColaresJur).' -ForegroundColor Green
