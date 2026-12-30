# Compila o mod com o csc do .NET 3.5 (ja vem no Windows) contra as DLLs do jogo
# e instala em %LOCALAPPDATA%\Colossal Order\Cities_Skylines\Addons\Mods\ModernCSL.
# Uso:  .\build.ps1            (compila e instala)
#       .\build.ps1 -NoInstall (so compila em .\bin)
param(
    [string]$GameDir = "C:\Program Files (x86)\Steam\steamapps\common\Cities_Skylines",
    [switch]$NoInstall
)
$ErrorActionPreference = "Stop"
$managed = Join-Path $GameDir "Cities_Data\Managed"
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v3.5\csc.exe"
if (-not (Test-Path $csc)) { $csc = "$env:WINDIR\Microsoft.NET\Framework\v3.5\csc.exe" }
if (-not (Test-Path $managed)) { throw "Pasta Managed nao encontrada: $managed (use -GameDir)" }

$out = Join-Path $PSScriptRoot "bin"
New-Item -ItemType Directory -Force $out | Out-Null
$refs = "mscorlib","System","System.Core","UnityEngine","ICities","ColossalManaged","Assembly-CSharp" |
    ForEach-Object { "/reference:`"$managed\$_.dll`"" }
$refs += "/reference:`"$(Join-Path $PSScriptRoot "lib\UnifiedUILib.dll")`""
$src = Get-ChildItem (Join-Path $PSScriptRoot "src") -Filter *.cs | ForEach-Object { "`"$($_.FullName)`"" }

$res = "botao.png","botao-hover.png","botao-press.png","uui.png" | ForEach-Object { "/resource:`"$(Join-Path $PSScriptRoot "icones\$_")`",$_" }   # icones do botao, embutidos na DLL
& $csc /nologo /noconfig /nostdlib+ /target:library /optimize+ "/out:$out\ModernCSL.dll" @refs @res @src
if ($LASTEXITCODE -ne 0) { throw "Falha na compilacao" }
Write-Host "OK: $out\ModernCSL.dll"

# visualizador (o app web) dentro do mod: o botao do jogo o serve em http://127.0.0.1
$viewer = Join-Path $out "viewer"
if (Test-Path $viewer) { Remove-Item -Recurse -Force $viewer }
Copy-Item -Recurse (Join-Path $PSScriptRoot "viewer") $viewer

if (-not $NoInstall) {
    $dest = Join-Path $env:LOCALAPPDATA "Colossal Order\Cities_Skylines\Addons\Mods\ModernCSL"
    New-Item -ItemType Directory -Force $dest | Out-Null
    Copy-Item "$out\ModernCSL.dll" $dest -Force
    Copy-Item (Join-Path $PSScriptRoot "lib\UnifiedUILib.dll") $dest -Force   # botao no menu do UnifiedUI (MIT, kianzarrin)
    Copy-Item (Join-Path $PSScriptRoot "docs\workshop\preview.png") (Join-Path $dest "PreviewImage.png") -Force   # capa do Workshop (quadrada; a 16:9 vai na galeria)
    $dv = Join-Path $dest "viewer"
    if (Test-Path $dv) { Remove-Item -Recurse -Force $dv }
    Copy-Item -Recurse $viewer $dest
    Copy-Item (Join-Path $PSScriptRoot "LICENSE"), (Join-Path $PSScriptRoot "LICENSE-EXCEPTION.md"), (Join-Path $PSScriptRoot "THIRD-PARTY-NOTICES.md") $dest -Force   # as licencas pedem o aviso junto do mod
    Write-Host "Instalado em: $dest"
}
