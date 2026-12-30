# Sobe o CRM quando o Windows liga: espera o Docker Desktop ficar pronto e roda
# "docker compose up -d" com as imagens já montadas (não monta de novo).
#
#   powershell -ExecutionPolicy Bypass -File .\iniciar.ps1              # sobe agora
#   powershell -ExecutionPolicy Bypass -File .\iniciar.ps1 -Registrar   # sobe sozinho ao entrar no Windows
#
# O histórico fica em C:\CRM-backups\iniciar.log (pasta do BACKUP_DIR). Se não subir em 10 minutos,
# manda e-mail para ALERTA_EMAIL (se o Resend estiver configurado no .env).

[CmdletBinding()]
param(
    # Registra a tarefa "ao fazer logon" no Agendador de Tarefas do Windows.
    [switch]$Registrar,
    # Quanto tempo esperar pelo Docker Desktop, em minutos.
    [int]$Minutos = 10
)

. (Join-Path $PSScriptRoot 'comum.ps1')
Set-Location $Pasta

$NomeTarefa = 'CRM ColaresJur - iniciar'

if ($Registrar) {
    $script = Join-Path $Pasta 'iniciar.ps1'
    $acao = New-ScheduledTaskAction -Execute 'powershell.exe' `
        -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`"" `
        -WorkingDirectory $Pasta
    $gatilho = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
    # Dá 1 minuto para o Windows e o Docker Desktop começarem a abrir.
    $gatilho.Delay = 'PT1M'
    $config = New-ScheduledTaskSettingsSet -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries `
        -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
    Register-ScheduledTask -TaskName $NomeTarefa -Action $acao -Trigger $gatilho -Settings $config `
        -Description 'Sobe o CRM depois do login (infra/local/iniciar.ps1)' -Force | Out-Null
    Escrever-Ok "Tarefa '$NomeTarefa' registrada: o CRM sobe sozinho depois que você entrar no Windows."
    Escrever-Ok 'Para conferir: Agendador de Tarefas > Biblioteca. Para testar agora: rode este script sem -Registrar.'
    exit 0
}

$envLinhas = Ler-Env
if (-not $envLinhas.Count) { Falhar "Não achei $ArquivoEnv. Rode o setup.ps1 primeiro." }
$pastaLog = Valor-Env $envLinhas 'BACKUP_DIR'
if (-not $pastaLog) { $pastaLog = 'C:\CRM-backups' }
New-Item -ItemType Directory -Force -Path $pastaLog | Out-Null
$log = Join-Path $pastaLog 'iniciar.log'
function Registrar-Log([string]$texto) {
    $linha = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $texto"
    Add-Content -Path $log -Value $linha -Encoding UTF8
    Write-Host $linha
}

function Docker-Pronto {
    $anterior = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & docker info *> $null; return ($LASTEXITCODE -eq 0) }
    catch { return $false }
    finally { $ErrorActionPreference = $anterior }
}

Registrar-Log 'início'

# Abre o Docker Desktop se ele ainda não estiver aberto.
if (-not (Docker-Pronto) -and -not (Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {
    $caminhos = @(
        (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe')
    )
    $exe = $caminhos | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($exe) {
        Registrar-Log "abrindo o Docker Desktop ($exe)"
        Start-Process -FilePath $exe
    } else {
        Registrar-Log 'Docker Desktop não encontrado nos caminhos padrão'
    }
}

$limite = (Get-Date).AddMinutes($Minutos)
while (-not (Docker-Pronto)) {
    if ((Get-Date) -gt $limite) {
        Registrar-Log "FALHOU: o Docker não ficou pronto em $Minutos minutos"
        Enviar-Alerta 'CRM: não consegui ligar o sistema' "O Docker Desktop não ficou pronto em $Minutos minutos depois do login. Abra o Docker Desktop no PC do escritório e rode o iniciar.ps1."
        exit 1
    }
    Start-Sleep -Seconds 10
}
Registrar-Log 'Docker pronto'

try {
    # Sem --build: usa as imagens já montadas pelo setup.ps1. Os perfis (ex.: túnel) vêm do
    # COMPOSE_PROFILES do .env.
    Compose up -d --remove-orphans
    # Mesmo motivo do setup.ps1: se o auth foi recriado, o kong precisa achar o endereço novo.
    Compose restart kong
    Registrar-Log 'ok: CRM no ar'
} catch {
    Registrar-Log "FALHOU: $($_.Exception.Message)"
    Enviar-Alerta 'CRM: não consegui ligar o sistema' "O docker compose up falhou: $($_.Exception.Message)`nVeja $log no PC do escritório."
    exit 1
}
