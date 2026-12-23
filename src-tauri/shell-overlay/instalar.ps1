# Instala (o quita, con -Quitar) los iconos de estado de KronoGit. Pide permisos de administrador.
# Compilar antes con: cargo build --release
param([switch]$Quitar, [switch]$Elevado)
$ErrorActionPreference = 'Stop'

# Por identificador y no por nombre: el grupo se llama distinto en cada idioma.
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
    # Tope: si ya se pidio elevar y sigue sin permisos, se termina en vez de volver a abrirse.
    if ($Elevado) { Write-Error 'No se obtuvieron permisos de administrador.'; exit 1 }
    $argumentos = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Elevado"
    if ($Quitar) { $argumentos += ' -Quitar' }
    $p = Start-Process powershell -ArgumentList $argumentos -Verb RunAs -Wait -PassThru
    exit $p.ExitCode
}

# En Program Files: el Explorador de todos los usuarios carga esta DLL, nadie sin permisos debe poder cambiarla.
$destino = Join-Path $env:ProgramFiles 'KronoGit\overlay'
$lista = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\ShellIconOverlayIdentifiers'
# Windows solo carga las primeras de la lista (orden alfabetico): los espacios iniciales las adelantan.
$iconos = @(
    @{ Nombre = '   KronoGit1Conflicto';  Id = '{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A04}' },
    @{ Nombre = '   KronoGit2Modificado'; Id = '{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A02}' },
    @{ Nombre = '   KronoGit3Nuevo';      Id = '{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A03}' },
    @{ Nombre = '   KronoGit4SinCambios'; Id = '{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A01}' }
)

foreach ($i in $iconos) {
    Remove-Item -LiteralPath "$lista\$($i.Nombre)" -Recurse -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath "HKLM:\SOFTWARE\Classes\CLSID\$($i.Id)" -Recurse -ErrorAction SilentlyContinue
}
if ($Quitar) {
    # La DLL sigue cargada hasta reiniciar el Explorador; si no se puede borrar ahora, queda sin usar.
    Remove-Item $destino -Recurse -Force -ErrorAction SilentlyContinue
    exit 0
}

New-Item -ItemType Directory -Force $destino | Out-Null
$dll = Join-Path $destino 'kronogit_overlay.dll'
# Una DLL en uso no se puede sobrescribir, pero si renombrar.
if (Test-Path $dll) { Move-Item $dll "$dll.$(Get-Random).old" }
Copy-Item (Join-Path $PSScriptRoot 'target\release\kronogit_overlay.dll') $dll
Copy-Item (Join-Path $PSScriptRoot 'icons\*.ico') $destino -Force

foreach ($i in $iconos) {
    $clase = "HKLM:\SOFTWARE\Classes\CLSID\$($i.Id)\InprocServer32"
    New-Item -Path $clase -Force | Out-Null
    Set-ItemProperty -LiteralPath $clase -Name '(default)' -Value $dll
    Set-ItemProperty -LiteralPath $clase -Name 'ThreadingModel' -Value 'Apartment'
    New-Item -Path "$lista\$($i.Nombre)" -Force | Out-Null
    Set-ItemProperty -LiteralPath "$lista\$($i.Nombre)" -Name '(default)' -Value $i.Id
}
