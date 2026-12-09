# Plano B da senha: cria uma senha nova para o dono sem depender de e-mail.
#
#   powershell -ExecutionPolicy Bypass -File .\redefinir-senha.ps1
#
# Quando usar: o dono esqueceu a senha e o "Esqueci minha senha" não resolve (RESEND_API_KEY
# vazia no .env, e-mail não chegou, Resend fora do ar). Precisa ser rodado no PC do servidor,
# com o sistema no ar.
#
# O que faz:
#  1. lê COLARESJUR_DONO_EMAIL e a chave service_role do .env;
#  2. procura o id desse login em auth.users (pelo db/psql.sh, dentro do contêiner do banco);
#  3. gera uma senha que cumpre a regra do CRM (mínimo 6, pelo menos 1 caractere especial) e grava
#     pela API admin do Auth;
#  4. registra a troca na auditoria (sem a senha) e mostra a senha UMA vez.
#
# Outro usuário: -Email pessoa@exemplo.com.br

[CmdletBinding()]
param(
    [string]$Email
)

. (Join-Path $PSScriptRoot 'comum.ps1')
Set-Location $Pasta

if (-not (Test-Path $ArquivoEnv)) { Falhar 'Não achei o .env nesta pasta. Rode o setup.ps1 antes.' }
$envLinhas = Ler-Env
if (-not $Email) { $Email = Valor-Env $envLinhas 'COLARESJUR_DONO_EMAIL' }
if (-not $Email) { Falhar 'COLARESJUR_DONO_EMAIL está vazio no .env. Use -Email para informar o login.' }
$servico = Valor-Env $envLinhas 'SUPABASE_SERVICE_ROLE_KEY'
if (-not $servico) { Falhar 'SUPABASE_SERVICE_ROLE_KEY está vazia no .env. Rode o setup.ps1 antes.' }
$urlApi = "http://127.0.0.1:$(Porta-Env $envLinhas 'PORTA_API')"

Escrever-Passo "Procurando o login $Email"
$consulta = "select id from auth.users where lower(email) = lower(:'email');"
try {
    $id = Compose-Saida -Entrada $consulta `
        -Argumentos @('exec', '-T', 'db', 'bash', '/crm/db/psql.sh', '-tA', '-v', "email=$Email")
} catch {
    Falhar 'Não consegui falar com o banco. O sistema está no ar? Abra o Docker Desktop e rode o setup.ps1 -SemBuild.'
}
if ($id -notmatch '^[0-9a-fA-F-]{36}$') {
    Falhar "Não existe login com o e-mail $Email. Confira COLARESJUR_DONO_EMAIL no .env."
}
Escrever-Ok 'Login encontrado'

Escrever-Passo 'Gravando a senha nova'
$senha = Nova-Senha
$corpo = @{ password = $senha } | ConvertTo-Json -Compress
try {
    Invoke-RestMethod -Method Put -Uri "$urlApi/auth/v1/admin/users/$id" `
        -Headers @{ apikey = $servico; Authorization = "Bearer $servico" } `
        -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($corpo)) | Out-Null
} catch {
    Falhar "O Auth não aceitou a senha nova: $($_.Exception.Message). Confira se o sistema está no ar (docker compose ps)."
}

# Auditoria (regra 8 do CLAUDE.md): só o fato, nunca a senha. Autor vazio = troca feita no servidor.
$auditoria = "insert into public.registro_auditoria (conta_id, entidade, entidade_id, acao, campo) " +
    "select conta_id, 'usuario', id, 'atualizar', 'senha' from public.usuario where id = :'id';"
try {
    Compose-Saida -Entrada $auditoria `
        -Argumentos @('exec', '-T', 'db', 'bash', '/crm/db/psql.sh', '-q', '-v', "id=$id") | Out-Null
} catch {
    Escrever-Aviso 'A senha foi trocada, mas não consegui gravar a auditoria.'
}

Write-Host ''
Write-Host '    Senha nova criada. ANOTE AGORA no cofre de senhas (não aparece de novo):' -ForegroundColor Yellow
Write-Host "      e-mail: $Email" -ForegroundColor Yellow
Write-Host "      senha:  $senha" -ForegroundColor Yellow
Write-Host '    Depois de entrar, troque em Configurações > Segurança.' -ForegroundColor Yellow
