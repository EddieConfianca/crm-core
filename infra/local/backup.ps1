# Backup diário do CRM (banco do CRM, n8n e Evolution) com rotação.
#
#   powershell -ExecutionPolicy Bypass -File .\backup.ps1              # faz um backup agora
#   powershell -ExecutionPolicy Bypass -File .\backup.ps1 -Registrar   # agenda todo dia às 18:00
#
# Cada backup vira uma pasta AAAA-MM-DD_HHMM dentro de BACKUP_DIR (padrão C:\CRM-backups) com:
#   postgres.dump, n8n.dump, evolution.dump  (pg_dump, formato custom)
#   papeis.sql                               (papéis do Postgres)
#   env.txt                                  (cópia do .env: sem ele não dá para restaurar)
# Pastas com mais de BACKUP_DIAS dias (padrão 7) são apagadas.
#
# ATENÇÃO: o backup tem dados pessoais e os segredos do sistema. Cópia externa só em disco
# cifrado (pendrive/HD com BitLocker To Go). Ver README, passo 9.

[CmdletBinding()]
param(
    # Registra a tarefa diária no Agendador de Tarefas do Windows.
    [switch]$Registrar,
    # Horário da tarefa diária (HH:mm).
    [string]$Hora = '18:00'
)

. (Join-Path $PSScriptRoot 'comum.ps1')
Set-Location $Pasta

$NomeTarefa = 'CRM ColaresJur - backup diario'

if ($Registrar) {
    $script = Join-Path $Pasta 'backup.ps1'
    $acao = New-ScheduledTaskAction -Execute 'powershell.exe' `
        -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`"" `
        -WorkingDirectory $Pasta
    $gatilho = New-ScheduledTaskTrigger -Daily -At $Hora
    # StartWhenAvailable: se o PC estava desligado na hora, roda assim que voltar.
    $config = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries `
        -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
    Register-ScheduledTask -TaskName $NomeTarefa -Action $acao -Trigger $gatilho -Settings $config `
        -Description 'pg_dump do CRM, n8n e Evolution com rotação (infra/local/backup.ps1)' -Force | Out-Null
    Escrever-Ok "Tarefa '$NomeTarefa' registrada para todo dia às $Hora."
    Escrever-Ok 'Para conferir: Agendador de Tarefas > Biblioteca. Para testar agora: rode este script sem -Registrar.'
    exit 0
}

$envLinhas = Ler-Env
if (-not $envLinhas.Count) { Falhar "Não achei $ArquivoEnv. Rode o setup.ps1 primeiro." }
$destinoBase = Valor-Env $envLinhas 'BACKUP_DIR'
if (-not $destinoBase) { $destinoBase = 'C:\CRM-backups' }
$dias = 7
$diasEnv = Valor-Env $envLinhas 'BACKUP_DIAS'
if ($diasEnv -match '^\d+$' -and [int]$diasEnv -gt 0) { $dias = [int]$diasEnv }

New-Item -ItemType Directory -Force -Path $destinoBase | Out-Null
$log = Join-Path $destinoBase 'backup.log'
function Registrar-Log([string]$texto) {
    $linha = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $texto"
    Add-Content -Path $log -Value $linha -Encoding UTF8
    Write-Host $linha
}

$nome = Get-Date -Format 'yyyy-MM-dd_HHmm'
$destino = Join-Path $destinoBase $nome
try {
    Registrar-Log "início -> $destino"
    New-Item -ItemType Directory -Force -Path $destino | Out-Null
    # Os dumps são gerados dentro do contêiner e copiados como arquivo (sem passar pelo
    # redirecionamento do PowerShell, que estragaria o binário).
    Compose exec -T db bash /crm/db/backup.sh
    Compose cp 'db:/tmp/crm-backup/.' $destino
    Compose exec -T db rm -rf /tmp/crm-backup
    Copy-Item $ArquivoEnv (Join-Path $destino 'env.txt')

    $dump = Join-Path $destino 'postgres.dump'
    if (-not (Test-Path $dump) -or (Get-Item $dump).Length -lt 1024) {
        throw 'postgres.dump não foi gerado ou está vazio.'
    }
    $tamanho = '{0:N1} MB' -f (((Get-ChildItem $destino | Measure-Object Length -Sum).Sum) / 1MB)
    Registrar-Log "ok ($tamanho)"
} catch {
    Registrar-Log "FALHOU: $($_.Exception.Message)"
    Enviar-Alerta 'CRM: o backup diário FALHOU' "O backup do CRM falhou: $($_.Exception.Message)`nVeja $log no PC do escritório."
    exit 1
}

# Rotação: apaga só pastas no formato AAAA-MM-DD_HHMM mais antigas que $dias dias.
$limite = (Get-Date).AddDays(-$dias)
Get-ChildItem -Path $destinoBase -Directory |
    Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{4}$' } |
    Where-Object { [datetime]::ParseExact($_.Name, 'yyyy-MM-dd_HHmm', $null) -lt $limite } |
    ForEach-Object {
        Remove-Item -Recurse -Force $_.FullName
        Registrar-Log "rotação: apagado $($_.Name)"
    }
