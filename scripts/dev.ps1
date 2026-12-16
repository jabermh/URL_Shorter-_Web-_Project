param(
  [switch]$WhatIf
)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$nodeDirectory = $env:SHORTY_NODE_DIR

if (-not $nodeDirectory) {
  $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($nodeCommand) {
    $nodeDirectory = Split-Path -Parent $nodeCommand.Source
  }
}

if (-not $nodeDirectory) {
  $userNodeDirectory = Join-Path $env:LOCALAPPDATA "Programs\nodejs"
  if (Test-Path (Join-Path $userNodeDirectory "node.exe")) {
    $nodeDirectory = $userNodeDirectory
  }
}

if (-not $nodeDirectory -or -not (Test-Path (Join-Path $nodeDirectory "node.exe"))) {
  throw "Node.js was not found. Install Node.js 20.19+ or set SHORTY_NODE_DIR to its folder."
}

$npmCommand = Join-Path $nodeDirectory "npm.cmd"
if (-not (Test-Path $npmCommand)) {
  throw "npm.cmd was not found beside node.exe in $nodeDirectory"
}

function ConvertTo-PowerShellLiteral([string]$Value) {
  return "'" + $Value.Replace("'", "''") + "'"
}

$nodeLiteral = ConvertTo-PowerShellLiteral $nodeDirectory
$npmLiteral = ConvertTo-PowerShellLiteral $npmCommand
$serverLiteral = ConvertTo-PowerShellLiteral (Join-Path $projectRoot "server")
$clientLiteral = ConvertTo-PowerShellLiteral (Join-Path $projectRoot "client")
$apiCommand = "`$env:PATH = $nodeLiteral + ';' + `$env:PATH; Set-Location -LiteralPath $serverLiteral; & $npmLiteral start"
$clientCommand = "`$env:PATH = $nodeLiteral + ';' + `$env:PATH; Set-Location -LiteralPath $clientLiteral; & $npmLiteral run dev -- --host 127.0.0.1"

if ($WhatIf) {
  Write-Output "Node.js: $nodeDirectory"
  Write-Output "API command: $apiCommand"
  Write-Output "Client command: $clientCommand"
  exit 0
}

function Start-CommandWindow([string]$Command) {
  $encodedCommand = [Convert]::ToBase64String(
    [Text.Encoding]::Unicode.GetBytes($Command)
  )
  Start-Process -FilePath "powershell.exe" -ArgumentList @(
    "-NoExit",
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-EncodedCommand",
    $encodedCommand
  )
}

Start-CommandWindow $apiCommand
Start-CommandWindow $clientCommand

Write-Output "Started Shorty API and client in separate PowerShell windows."
Write-Output "Client: http://127.0.0.1:5173"
Write-Output "API docs: http://127.0.0.1:8080/api-docs"
