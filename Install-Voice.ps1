<#
Instala o Gênesis Voice (cópia portátil) e ajusta settings.json.
Não inclui modelos NeMo (Magpie/NanoCodec) nem NeMoSpeech runtime/binários.
#>
param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'GenesisSuite\Genesis-Voice'),
  [string]$NemoBin = (Join-Path $env:USERPROFILE 'AppData\Local\Programs\NeMoSpeech\bin'),
  [string]$Models = (Join-Path $env:USERPROFILE 'AppData\Local\NeMoSpeech\models\nvidia')
)
$ErrorActionPreference = 'Stop'
$suite = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $suite 'Genesis-Voice\bin'
if (!(Test-Path -LiteralPath $src)) { throw "Pacote Voice não encontrado: $src" }

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
robocopy $src $InstallDir /E /XO /XN /XC /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
$rc = $LASTEXITCODE
if ($rc -ge 8) { throw "robocopy falhou (código $rc)." }

$settingsPath = Join-Path $InstallDir 'settings.json'
if (Test-Path -LiteralPath $settingsPath) {
  $s = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
  $s.NemoBin = $NemoBin
  $s.Models = $Models
  $names = @($s.PSObject.Properties.Name)
  foreach($legacy in 'Workspace','Agent'){ if ($names -contains $legacy) { $s.PSObject.Properties.Remove($legacy) } }
  $json = $s | ConvertTo-Json -Depth 20
  [IO.File]::WriteAllText($settingsPath, $json, [Text.UTF8Encoding]::new($false))
  Write-Host "settings.json atualizado: NemoBin/Models"
}

if (!(Test-Path -LiteralPath (Join-Path $NemoBin 'nemo_speech_tts.dll'))) {
  Write-Warning "nemo_speech_tts.dll não encontrado em $NemoBin. O Voice vai falhar ao falar até isso ser corrigido."
}
if (!(Test-Path -LiteralPath (Join-Path $Models 'magpie_tts_multilingual_357m'))) {
  Write-Warning "Modelos Magpie não encontrados em $Models."
}

Write-Host "Gênesis Voice instalado em: $InstallDir" -ForegroundColor Green
Write-Host 'Selecione a sessão do OpenCode no menu da bandeja antes de falar.'
