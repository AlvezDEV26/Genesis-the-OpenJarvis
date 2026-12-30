<#
Instala/rega o Genesis Computer Control MCP no OpenCode do usuário.
- Cria/atualiza .venv e dependências do MCP (uv + requirements.lock)
- Faz backup do opencode.jsonc
- Mescla mcp.servers.genesis e a regra de permissão genesis_* (padrão SAFE=ask)
- Não remove outros servidores/regras
- Reutiliza o mecanismo JARVIS/SAFE existente (Genesis-Mode.ps1) e o aplica em SAFE por padrão
#>
param(
  [string]$OpenCodeConfig = (Join-Path $env:USERPROFILE '.config\opencode\opencode.jsonc'),
  [switch]$SetJarvis,
  [switch]$SkipShortcuts
)
$ErrorActionPreference = 'Stop'
$suite = Split-Path -Parent $MyInvocation.MyCommand.Path
$mcp = Join-Path $suite 'Genesis-MCP'
$modeScriptSource = Join-Path $suite 'config\Genesis-Mode.ps1'

if (!(Test-Path -LiteralPath $OpenCodeConfig)) {
  throw "Config do OpenCode não encontrada: $OpenCodeConfig. Abra o OpenCode ao menos uma vez ou informe -OpenCodeConfig."
}
if (!(Test-Path -LiteralPath $modeScriptSource)) {
  throw "Genesis-Mode.ps1 não encontrado em: $modeScriptSource"
}

# 1) Instala MCP
Set-Location -LiteralPath $mcp
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:PYTHONPYCACHEPREFIX = Join-Path $mcp '.local\pycache'
$env:UV_CACHE_DIR = Join-Path $mcp '.local\uv'
$tmp = Join-Path $mcp '.local\tmp'
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$env:TEMP = $tmp; $env:TMP = $tmp
if (!(Get-Command uv -ErrorAction SilentlyContinue)) { throw 'uv não encontrado no PATH. Instale uv e execute novamente.' }
if (!(Test-Path -LiteralPath (Join-Path $mcp '.venv\Scripts\python.exe'))) {
  & uv venv --python 3.15 --no-python-downloads .venv
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao criar .venv (Python 3.15 x64).' }
}
& uv pip install --python .\.venv\Scripts\python.exe -r requirements.lock
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências do MCP.' }
& uv pip check --python .\.venv\Scripts\python.exe
if ($LASTEXITCODE -ne 0) { throw 'uv pip check falhou.' }

$py = (Resolve-Path -LiteralPath (Join-Path $mcp '.venv\Scripts\python.exe')).Path.Replace('\\','/')
$run = (Resolve-Path -LiteralPath (Join-Path $mcp 'run.py')).Path.Replace('\\','/')

# 2) Backup
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$original = $utf8.GetString([IO.File]::ReadAllBytes($OpenCodeConfig))
$backup = "$OpenCodeConfig.bak-genesis-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
[IO.File]::WriteAllBytes($backup, $utf8.GetBytes($original))
Write-Host "Backup: $backup"

# 3) Mescla estrutural via JSONC -> objeto -> JSON.
# Observação: esse passo remove comentários/formatação do JSONC, mas preserva os dados.
$json = [regex]::Replace($original, '"(?:\\.|[^"\\])*"|//[^\r\n]*|/\*(?s:.*?)\*/', {
  param($m) if ($m.Value.StartsWith('"')) { $m.Value } else { (' ' * $m.Length) }
}).TrimStart([char]0xFEFF)
$config = ConvertFrom-Json -InputObject $json

if ($null -eq $config.mcp) { $config | Add-Member -NotePropertyName mcp -NotePropertyValue ([pscustomobject]@{}) }
if ($null -eq $config.mcp.servers) { $config.mcp | Add-Member -NotePropertyName servers -NotePropertyValue ([pscustomobject]@{}) }

$genesis = [pscustomobject]@{
  type = 'local'
  command = @($py,'-E','-s','-B',$run)
  codemode = $false
  timeout = [pscustomobject]@{ startup=30000; catalog=15000; execution=30000 }
}
$config.mcp.servers | Add-Member -Force -NotePropertyName genesis -NotePropertyValue $genesis

if ($null -eq $config.permissions) { $config | Add-Member -NotePropertyName permissions -NotePropertyValue @() }
$rules = @($config.permissions)
$existing = @($rules | Where-Object { $_.action -ceq 'genesis_*' -and $_.resource -ceq '*' })
if ($existing.Count -eq 0) {
  $rules += [pscustomobject]@{ action='genesis_*'; resource='*'; effect='ask' }
} elseif ($existing.Count -gt 1) {
  throw 'Mais de uma regra genesis_*/* encontrada. Revise manualmente o opencode.jsonc (backup criado).'
} else {
  if ($existing[0].effect -notin @('ask','allow')) { $existing[0].effect = 'ask' }
}
$config.permissions = $rules

if ($null -eq $config.mcp.servers.genesis.command -or $config.mcp.servers.genesis.command.Count -lt 5) {
  throw 'Config gerada inválida para genesis.command.'
}

$out = $config | ConvertTo-Json -Depth 100
[IO.File]::WriteAllText($OpenCodeConfig, $out, $utf8)

# 4) Instala o mecanismo JARVIS/SAFE existente (script inalterado) no local padrão do OpenCode.
$targetModeDir = Split-Path -Parent $OpenCodeConfig
$targetMode = Join-Path $targetModeDir 'Genesis-Mode.ps1'
if (!(Test-Path -LiteralPath $targetMode)) {
  Copy-Item -LiteralPath $modeScriptSource -Destination $targetMode -Force
  Write-Host "Genesis-Mode.ps1 instalado em: $targetMode"
} else {
  Write-Host "Genesis-Mode.ps1 já existe (não sobrescrito): $targetMode"
}

# 5) Cria os atalhos existentes (mesmo padrão) adaptando apenas o caminho para esta instalação.
if (-not $SkipShortcuts) {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $w = New-Object -ComObject WScript.Shell
  foreach($item in @(
    @{Name='Genesis - SAFE MODE.lnk'; Mode='SAFE'; Icon='C:\WINDOWS\System32\shell32.dll,77'; Desc='Genesis MCP - Solicitar autorização para cada chamada'},
    @{Name='Genesis - JARVIS MODE.lnk'; Mode='JARVIS'; Icon='C:\WINDOWS\System32\shell32.dll,78'; Desc='Genesis MCP - Controle automático sem confirmação individual'}
  )){
    $lnkPath = Join-Path $desktop $item.Name
    $lnk = $w.CreateShortcut($lnkPath)
    $lnk.TargetPath = 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe'
    $lnk.Arguments = "-NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File `"$targetMode`" -Mode $($item.Mode) -Show"
    $lnk.WorkingDirectory = $targetModeDir
    $lnk.IconLocation = $item.Icon
    $lnk.Description = $item.Desc
    $lnk.Save()
    Write-Host "Atalho criado/atualizado: $lnkPath"
  }
}

# 6) Garante SAFE por padrão, a menos que usuário peça JARVIS explicitamente.
$desired = if ($SetJarvis) { 'JARVIS' } else { 'SAFE' }
& $targetMode -Mode $desired
if ($LASTEXITCODE -ne 0) { throw "Falha ao aplicar modo $desired." }

Write-Host ''
Write-Host 'Instalação concluída.' -ForegroundColor Green
Write-Host 'Próximos passos: abra o OpenCode, rode `opencode mcp list` e confirme `genesis connected`.'
Write-Host 'Modo padrão: SAFE (pede confirmação). Para JARVIS: use o atalho Genesis - JARVIS MODE ou execute Genesis-Mode.ps1 -Mode JARVIS.'
