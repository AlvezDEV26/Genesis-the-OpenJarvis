# Windows PowerShell 5.1 ou PowerShell 7
[CmdletBinding()]
param(
    [ValidateSet('JARVIS','SAFE','STATUS')]
    [string]$Mode = 'STATUS',
    [switch]$Show
)
$ErrorActionPreference = 'Stop'
$configPath = Join-Path $PSScriptRoot 'opencode.jsonc'
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$tools = 'mouse_move','mouse_click','type_text','press_key','scroll','clipboard_read',
         'clipboard_write','web_open','system_info','list_processes'

function Get-GenesisState([string]$Source) {
    # Mascarar comentários sem mudar índices nem confundir // dentro de URLs.
    $json = [regex]::Replace($Source, '"(?:\\.|[^"\\])*"|//[^\r\n]*|/\*(?s:.*?)\*/', {
        param($m)
        if ($m.Value.StartsWith('"')) { return $m.Value }
        return (' ' * $m.Length)
    })
    $json = $json.TrimStart([char]0xFEFF)
    $config = ConvertFrom-Json -InputObject $json
    if ($null -eq $config.mcp.servers.genesis) { throw 'Servidor genesis ausente.' }
    $rules = @($config.permissions)
    $found = @($rules | Where-Object { $_.action -ceq 'genesis_*' -and $_.resource -ceq '*' })
    if ($found.Count -ne 1 -or $found[0].effect -cnotin 'allow','ask') {
        throw 'Esperada uma regra global genesis_* com recurso * e efeito ask ou allow.'
    }
    # A última regra correspondente vence. Não contornar exceções posteriores.
    foreach ($tool in $tools) {
        $winner = $null
        foreach ($rule in $rules) {
            $pattern = [regex]::Escape([string]$rule.action).Replace('\*','.*').Replace('\?','.')
            if ("genesis_$tool" -match ('^' + $pattern + '$')) { $winner = $rule }
        }
        if (![object]::ReferenceEquals($winner, $found[0])) {
            throw "Regra posterior pode sobrescrever genesis_$tool. Verifique a precedência."
        }
    }
    foreach ($name in $config.mcp.servers.PSObject.Properties.Name) {
        if ($name -cne 'genesis' -and ($name -replace '[^a-zA-Z0-9_]', '_') -like 'genesis_*') {
            throw 'Outro servidor pode compartilhar o prefixo genesis_.'
        }
    }
    # Alterar somente o valor de effect do objeto correto, preservando formatação e BOM.
    $objects = [regex]::Matches($json, '\{(?:[^{}"]|"(?:\\.|[^"\\])*")*\}')
    $targets = @($objects | Where-Object {
        $_.Value -cmatch '"action"\s*:\s*"genesis_\*"' -and $_.Value -cmatch '"resource"\s*:\s*"\*"'
    })
    if ($targets.Count -ne 1) { throw 'Não foi possível localizar a regra sem ambiguidade.' }
    $effects = [regex]::Matches($targets[0].Value, '"effect"\s*:\s*"(allow|ask)"')
    if ($effects.Count -ne 1 -or $effects[0].Groups[1].Value -cne $found[0].effect) {
        throw 'Efeito ausente ou ambíguo.'
    }
    [pscustomobject]@{
        Effect = $found[0].effect
        Offset = $Source.Length - $json.Length + $targets[0].Index + $effects[0].Groups[1].Index
    }
}

function Read-GenesisConfig {
    return $utf8.GetString([IO.File]::ReadAllBytes($configPath))
}

$exitCode = 0
$tempPath = $null
$mutex = [Threading.Mutex]::new($false, 'Local\Genesis-OpenCode-Mode')
$locked = $false
try {
    $locked = $mutex.WaitOne(5000)
    if (!$locked) { throw 'Outra alteração está em andamento.' }
    $original = Read-GenesisConfig
    $state = Get-GenesisState $original
    $desired = switch ($Mode) {
        'SAFE'   { 'ask' }
        'JARVIS' { 'allow' }
        'STATUS' { $state.Effect }
    }
    if ($desired -cne $state.Effect) {
        $updated = $original.Remove($state.Offset, $state.Effect.Length).Insert($state.Offset, $desired)
        if ((Get-GenesisState $updated).Effect -cne $desired) { throw 'Falha ao validar a alteração.' }
        $tempPath = Join-Path $PSScriptRoot ([IO.Path]::GetRandomFileName())
        [IO.File]::WriteAllBytes($tempPath, $utf8.GetBytes($updated))
        if (![string]::Equals((Read-GenesisConfig), $original)) { throw 'Configuração alterada por outro programa. Tente novamente.' }
        [IO.File]::Replace($tempPath, $configPath, [NullString]::Value)
        $tempPath = $null
        $state = Get-GenesisState (Read-GenesisConfig)
        if ($state.Effect -cne $desired) { throw 'Não foi possível confirmar a mudança.' }
    }
    if ($state.Effect -ceq 'allow') {
        Write-Host 'JARVIS MODE  |  genesis_* = allow' -ForegroundColor Yellow
        Write-Host 'Controle automático do computador e acesso ao clipboard sem confirmação individual.'
    } else {
        Write-Host 'SAFE MODE  |  genesis_* = ask' -ForegroundColor Green
        Write-Host 'Para confirmar a cada chamada, escolha Permitir uma vez.'
    }
    Write-Host 'Modo global. Regras de projeto, agente e aprovações salvas podem mudar o resultado.'
    Write-Host 'Se a sessão não atualizar, reinicie o OpenCode.'
} catch {
    Write-Host ('Falha ao verificar ou aplicar o modo: ' + $_.Exception.Message) -ForegroundColor Red
    $exitCode = 1
} finally {
    if ($tempPath -and [IO.File]::Exists($tempPath)) { [IO.File]::Delete($tempPath) }
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
if ($Show) { [void](Read-Host 'Pressione Enter para fechar') }
exit $exitCode