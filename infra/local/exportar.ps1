# Pacote de migração, parte 1 (no PC ANTIGO): para o atendimento e junta num pacote tudo o
# que o PC novo precisa para continuar de onde este parou. Manual: infra\local\MIGRAR.md.
#
#   powershell -ExecutionPolicy Bypass -File .\exportar.ps1                    # pacote em C:\CRM-migracao
#   powershell -ExecutionPolicy Bypass -File .\exportar.ps1 -Destino E:\       # direto no pendrive
#   powershell -ExecutionPolicy Bypass -File .\exportar.ps1 -ManterLigado      # ensaio: volta a ligar no fim
#
# O pacote (pasta pacote-AAAA-MM-DD_HHMM) leva:
#   banco\                    postgres.dump, n8n.dump, evolution.dump, papeis.sql (backup.sh)
#   evolution_instancias.tgz  sessão do WhatsApp do bot (o PC novo não precisa ler o QR code)
#   n8n_dados.tgz             configuração e chave de cifra do n8n
#   env.txt                   o .env (senhas, chaves, token do túnel): sem ele nada abre
#   manifesto.txt             data, PC de origem, versão do código e conferência (SHA-256)
#
# ATENÇÃO: o pacote tem dados pessoais de clientes e todos os segredos do sistema. Só em
# pendrive/HD com BitLocker To Go, nunca por e-mail, WhatsApp ou nuvem pessoal.

[CmdletBinding()]
param(
    # Pasta onde o pacote é criado (pode ser o pendrive cifrado).
    [string]$Destino = 'C:\CRM-migracao',
    # Ensaio: depois de gerar o pacote, liga tudo de novo neste PC.
    [switch]$ManterLigado
)

. (Join-Path $PSScriptRoot 'comum.ps1')
Set-Location $Pasta

$envLinhas = Ler-Env
if (-not $envLinhas.Count) { Falhar "Não achei $ArquivoEnv. Este PC não tem o CRM instalado." }

$nome = 'pacote-' + (Get-Date -Format 'yyyy-MM-dd_HHmm')
$dir = Join-Path $Destino $nome
New-Item -ItemType Directory -Force -Path (Join-Path $dir 'banco') | Out-Null

# Serviços que atendem gente (param antes da cópia para nada mudar no meio dela).
$atendimento = @('cloudflared', 'app', 'n8n', 'evolution')
function Parar-Atendimento {
    foreach ($s in $atendimento) {
        try { Compose-Saida -Argumentos @('stop', $s) | Out-Null } catch { }
    }
}

try {
    Escrever-Passo '1/5 Parando o atendimento (site, bot, n8n e túnel)'
    Parar-Atendimento
    Escrever-Ok 'Site e bot parados. O banco continua ligado para a cópia.'

    Escrever-Passo '2/5 Copiando o banco (CRM, n8n e Evolution)'
    Compose up -d db
    Compose exec -T db bash /crm/db/backup.sh
    Compose cp 'db:/tmp/crm-backup/.' (Join-Path $dir 'banco')
    Compose exec -T db rm -rf /tmp/crm-backup
    $dump = Join-Path $dir 'banco\postgres.dump'
    if (-not (Test-Path $dump) -or (Get-Item $dump).Length -lt 1024) {
        throw 'postgres.dump não foi gerado ou está vazio.'
    }
    Escrever-Ok 'Banco copiado.'

    Escrever-Passo '3/5 Copiando a sessão do WhatsApp e o n8n'
    foreach ($vol in @('evolution_instancias', 'n8n_dados')) {
        Nativo -Programa 'docker' -Argumentos @('run', '--rm', '-v', "crm_${vol}:/v:ro", '-v', "${dir}:/saida",
            'redis:7.4-alpine', 'sh', '-c', "tar czf /saida/$vol.tgz -C /v .")
        Escrever-Ok "$vol.tgz"
    }

    Escrever-Passo '4/5 Configuração e manifesto'
    Copy-Item $ArquivoEnv (Join-Path $dir 'env.txt')
    $commit = ''
    try { $commit = (& git -C (Split-Path (Split-Path $Pasta)) rev-parse HEAD 2>$null) } catch { }
    $linhas = @(
        'Pacote de migração do CRM ColaresJur',
        "criado em:   $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
        "PC de origem: $env:COMPUTERNAME",
        "código:       $commit",
        '',
        'Conferência (SHA-256):'
    )
    Get-ChildItem -Path $dir -Recurse -File | Where-Object { $_.Name -ne 'manifesto.txt' } | Sort-Object FullName |
        ForEach-Object {
            $rel = $_.FullName.Substring($dir.Length + 1)
            $linhas += "$((Get-FileHash $_.FullName -Algorithm SHA256).Hash)  $rel"
        }
    Set-Content -Path (Join-Path $dir 'manifesto.txt') -Value $linhas -Encoding UTF8

    Escrever-Passo '5/5 Conferindo'
    $tamanho = '{0:N1} MB' -f (((Get-ChildItem $dir -Recurse -File | Measure-Object Length -Sum).Sum) / 1MB)
    Escrever-Ok "Pacote pronto: $dir ($tamanho)"
} catch {
    Escrever-Aviso "Deu erro: $($_.Exception.Message)"
    Escrever-Aviso 'Ligando o atendimento de novo neste PC (nada foi apagado).'
    try { Compose up -d } catch { }
    Falhar 'O pacote NÃO ficou pronto. Mande o texto acima para o suporte.'
}

if ($ManterLigado) {
    Compose up -d
    Escrever-Aviso 'Ensaio: este PC voltou a atender. NÃO ligue o PC novo com este pacote enquanto este estiver ligado.'
    exit 0
}

# Fim de verdade: este PC não pode voltar sozinho (o túnel e o WhatsApp não podem estar em dois PCs).
Compose stop
foreach ($t in @('CRM ColaresJur - iniciar', 'CRM ColaresJur - backup diario')) {
    try { Disable-ScheduledTask -TaskName $t -ErrorAction Stop | Out-Null; Escrever-Ok "Tarefa desligada: $t" } catch { }
}
Write-Host ''
Write-Host '    Este PC parou de atender e não liga sozinho ao reiniciar.' -ForegroundColor Yellow
Write-Host "    Leve a pasta $nome para o PC novo e siga o MIGRAR.md, parte 3." -ForegroundColor Yellow
Write-Host '    Para desistir e voltar a atender aqui: iniciar.ps1 (MIGRAR.md, "Voltar atrás").' -ForegroundColor Yellow
