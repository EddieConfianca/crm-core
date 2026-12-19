# Pacote de migração, parte 2 (no PC NOVO): restaura o pacote do exportar.ps1 e sobe o CRM.
# Manual: infra\local\MIGRAR.md. Antes: Docker Desktop, Git e o projeto em C:\crm-core
# (passos 1 a 3 do README) e o PC antigo já parado pelo exportar.ps1.
#
#   powershell -ExecutionPolicy Bypass -File .\importar.ps1 -Pacote E:\pacote-2026-12-19_0930

[CmdletBinding()]
param(
    # Pasta do pacote (a que tem manifesto.txt).
    [Parameter(Mandatory)][string]$Pacote
)

. (Join-Path $PSScriptRoot 'comum.ps1')
Set-Location $Pasta

Escrever-Passo '1/6 Conferindo o pacote'
$Pacote = (Resolve-Path $Pacote).Path
$manifesto = Join-Path $Pacote 'manifesto.txt'
foreach ($f in @('manifesto.txt', 'env.txt', 'banco\postgres.dump', 'evolution_instancias.tgz', 'n8n_dados.tgz')) {
    if (-not (Test-Path (Join-Path $Pacote $f))) { Falhar "Falta $f no pacote. Use a pasta pacote-... inteira." }
}
$ruins = @()
foreach ($l in (Get-Content $manifesto -Encoding UTF8)) {
    if ($l -match '^([0-9A-F]{64})  (.+)$') {
        $arq = Join-Path $Pacote $Matches[2]
        if (-not (Test-Path $arq) -or (Get-FileHash $arq -Algorithm SHA256).Hash -ne $Matches[1]) { $ruins += $Matches[2] }
    }
}
if ($ruins.Count) { Falhar "Arquivos estragados na cópia: $($ruins -join ', '). Copie o pacote de novo." }
Escrever-Ok 'Todos os arquivos conferem com o manifesto.'
$origem = (Get-Content $manifesto -Encoding UTF8 | Where-Object { $_ -match '^código:' }) -replace '^código:\s*', ''
$aqui = ''
try { $aqui = (& git -C (Split-Path (Split-Path $Pasta)) rev-parse HEAD 2>$null) } catch { }
if ($origem -and $aqui -and $origem -ne $aqui) {
    Escrever-Aviso "O código aqui ($($aqui.Substring(0,7))) é diferente do PC antigo ($($origem.Substring(0,7)))."
    Escrever-Aviso 'Tudo bem se este for mais novo (git pull): as migrations novas entram no passo 6.'
}

Escrever-Passo '2/6 Conferindo o Docker'
try { Nativo -Programa 'docker' -Argumentos @('info') -Silencioso } catch { Falhar 'O Docker Desktop não está aberto. Abra e espere ficar "Engine running".' }
Escrever-Ok 'Docker pronto.'

Escrever-Passo '3/6 Configuração (.env do PC antigo)'
if (Test-Path $ArquivoEnv) {
    $guardado = "$ArquivoEnv.antes-da-migracao-$(Get-Date -Format 'yyyyMMdd_HHmm')"
    Copy-Item $ArquivoEnv $guardado
    Escrever-Aviso "Já havia um .env aqui; guardei em $guardado"
}
Copy-Item (Join-Path $Pacote 'env.txt') $ArquivoEnv -Force
Escrever-Ok '.env copiado (mesmas senhas, chaves e token do túnel).'

Escrever-Passo '4/6 Restaurando o banco'
Compose up -d db
$pronto = $false
for ($i = 0; $i -lt 60; $i++) {
    try { Compose-Saida -Argumentos @('exec', '-T', 'db', 'pg_isready', '-U', 'postgres', '-h', 'localhost') | Out-Null; $pronto = $true; break }
    catch { Start-Sleep -Seconds 3 }
}
if (-not $pronto) { Falhar 'O banco não respondeu em 3 minutos. Veja: docker compose logs db' }
Start-Sleep -Seconds 5
Compose cp (Join-Path $Pacote 'banco\.') 'db:/tmp/crm-restaurar'
Compose exec -T db bash /crm/db/restaurar.sh
Escrever-Ok 'Banco restaurado.'

Escrever-Passo '5/6 Restaurando a sessão do WhatsApp e o n8n'
foreach ($vol in @('evolution_instancias', 'n8n_dados')) {
    Nativo -Programa 'docker' -Argumentos @('volume', 'create', '--label', 'com.docker.compose.project=crm',
        '--label', "com.docker.compose.volume=$vol", "crm_$vol") -Silencioso
    Nativo -Programa 'docker' -Argumentos @('run', '--rm', '-v', "crm_${vol}:/v", '-v', "${Pacote}:/pacote:ro",
        'redis:7.4-alpine', 'sh', '-c', "find /v -mindepth 1 -delete; tar xzf /pacote/$vol.tgz -C /v")
    Escrever-Ok $vol
}

Escrever-Passo '6/6 Montando e subindo o CRM (setup.ps1; a primeira vez demora)'
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Pasta 'setup.ps1')
if ($LASTEXITCODE -ne 0) { Falhar 'O setup.ps1 parou com erro (veja acima). O banco já está restaurado: rode o setup de novo.' }

Write-Host ''
Write-Host '    Migração concluída. Falta (MIGRAR.md, parte 4):' -ForegroundColor Yellow
Write-Host '      iniciar.ps1 -Registrar   (liga sozinho com o Windows)' -ForegroundColor Yellow
Write-Host '      backup.ps1 -Registrar    (backup diário)' -ForegroundColor Yellow
Write-Host '      abrir https://crm.colaresjur.com.br e mandar um "oi" para o WhatsApp do bot' -ForegroundColor Yellow
