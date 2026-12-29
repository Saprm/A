# Instala Cuadra en este PC. Se puede repetir: no borra datos ni cambia claves.
# Necesita permiso de administrador (si no lo tiene, lo pide).
param([string]$Datos = "$env:ProgramData\Cuadra", [int]$Puerto = 3000, [string]$Usuario = "$env:USERDOMAIN\$env:USERNAME")
$ErrorActionPreference = 'Stop'
$Proyecto = Split-Path $PSScriptRoot -Parent

$yo = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $yo.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    # El usuario se pasa aparte: el permiso puede darlo otra cuenta de administrador
    $p = Start-Process powershell -Verb RunAs -Wait -PassThru -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Datos', "`"$Datos`"", '-Puerto', $Puerto, '-Usuario', "`"$Usuario`"")
    exit $p.ExitCode
}

New-Item -ItemType Directory -Force $Datos | Out-Null
Start-Transcript -Path "$Datos\instalacion.log" -Append | Out-Null

function Paso($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Comprobar($t) { if ($LASTEXITCODE -ne 0) { throw "$t (código $LASTEXITCODE)" } }
function Actualizar-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }

try {
    Paso 'Carpeta de datos'
    # Solo la persona que usa el programa, los administradores y el sistema
    icacls $Datos /inheritance:r /grant "${Usuario}:(OI)(CI)M" '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' | Out-Null
    Comprobar 'No se han podido poner los permisos de la carpeta'

    Paso 'Node.js'
    $version = try { [version]((& node -v) -replace '^v', '') } catch { $null }
    if (-not $version -or $version -lt [version]'22.12.0') {
        winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
        Comprobar 'No se ha podido instalar Node.js'
        Actualizar-Path
    }
    Write-Host "Node.js $(& node -v)"

    Paso 'PostgreSQL'
    $claveAdmin = "$Datos\postgres-administrador.txt"
    $servicio = Get-Service 'postgresql*' -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $servicio) {
        $bytes = New-Object byte[] 24
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $clave = -join ($bytes | ForEach-Object { $_.ToString('x2') })
        Set-Content -Path $claveAdmin -Value $clave -NoNewline -Encoding ascii
        icacls $claveAdmin /inheritance:r /grant '*S-1-5-32-544:F' '*S-1-5-18:F' | Out-Null
        winget install --id PostgreSQL.PostgreSQL.18 -e --accept-package-agreements --accept-source-agreements --override "--mode unattended --unattendedmodeui none --superpassword $clave --serverport 5432 --enable-components server,commandlinetools"
        Comprobar 'No se ha podido instalar PostgreSQL'
        $servicio = Get-Service 'postgresql*' | Select-Object -First 1
    }
    if (-not (Test-Path $claveAdmin)) { throw "Este PC ya tenía PostgreSQL y no conozco su contraseña de administrador. No se ha cambiado nada." }
    Set-Service $servicio.Name -StartupType Automatic
    if ($servicio.Status -ne 'Running') { Start-Service $servicio.Name }
    $exe = (Get-CimInstance Win32_Service -Filter "Name='$($servicio.Name)'").PathName
    if ($exe -notmatch '^"?(.+?)\\pg_ctl\.exe') { throw 'No se encuentra la carpeta de PostgreSQL.' }
    $env:PG_BIN = $Matches[1]
    $env:PG_ADMIN_URL = "postgres://postgres:$(Get-Content $claveAdmin -Raw)@127.0.0.1:5432/postgres"
    Write-Host "$($servicio.Name) en marcha"

    Paso 'Programa'
    Set-Location $Proyecto
    if (Get-ScheduledTask -TaskName 'Cuadra' -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName 'Cuadra' }
    $env:CUADRA_DATOS = $Datos
    $env:PUERTO = $Puerto
    & npm.cmd ci; Comprobar 'No se han podido descargar las piezas del programa'
    & npm.cmd run bd:preparar; Comprobar 'No se ha podido preparar la base de datos'
    & npm.cmd run build; Comprobar 'No se ha podido compilar el programa'
    # Lo creado aquí es del administrador: se da acceso a quien usará el programa
    icacls $Proyecto /grant "${Usuario}:(OI)(CI)M" /T /C /Q | Out-Null
    icacls "$Proyecto\.env" /inheritance:r /grant "${Usuario}:M" '*S-1-5-32-544:F' '*S-1-5-18:F' | Out-Null

    Paso 'Arranque con Windows'
    $node = (Get-Command node).Source
    $accion = New-ScheduledTaskAction -Execute $node -Argument 'node_modules\tsx\dist\cli.mjs scripts\arrancar.ts --registro' -WorkingDirectory $Proyecto
    $cuando = New-ScheduledTaskTrigger -AtStartup
    $quien = New-ScheduledTaskPrincipal -UserId $Usuario -LogonType S4U -RunLevel Limited
    $como = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName 'Cuadra' -Description 'Pone en marcha Cuadra al encender el PC' -Action $accion -Trigger $cuando -Principal $quien -Settings $como -Force | Out-Null
    # Permite pararlo y arrancarlo al actualizar sin pedir permiso de administrador
    $servicioTareas = New-Object -ComObject Schedule.Service
    $servicioTareas.Connect()
    $tarea = $servicioTareas.GetFolder('\').GetTask('Cuadra')
    $sid = (New-Object Security.Principal.NTAccount($Usuario)).Translate([Security.Principal.SecurityIdentifier]).Value
    $tarea.SetSecurityDescriptor($tarea.GetSecurityDescriptor(4) + "(A;;GRGX;;;$sid)", 0)
    Start-ScheduledTask -TaskName 'Cuadra'

    Paso 'Accesos directos'
    $escritorio = [Environment]::GetFolderPath('CommonDesktopDirectory')
    $shell = New-Object -ComObject WScript.Shell
    $abrir = $shell.CreateShortcut("$escritorio\Cuadra.lnk")
    $abrir.TargetPath = "$env:WINDIR\explorer.exe"
    $abrir.Arguments = "http://localhost:$Puerto"
    $abrir.IconLocation = "$Proyecto\windows\cuadra.ico"
    $abrir.Save()
    $estado = $shell.CreateShortcut("$escritorio\Estado de Cuadra.lnk")
    $estado.TargetPath = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
    $estado.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Proyecto\windows\estado.ps1`" -Puerto $Puerto"
    $estado.IconLocation = "$Proyecto\windows\cuadra.ico"
    $estado.Save()

    Paso 'Comprobación'
    $bien = $false
    for ($i = 0; $i -lt 60 -and -not $bien; $i++) {
        Start-Sleep -Seconds 1
        try { $bien = (Invoke-RestMethod "http://127.0.0.1:$Puerto/api/salud" -TimeoutSec 3).estado -eq 'en marcha' } catch { }
    }
    if (-not $bien) { throw "El programa no responde. Mira $Datos\registro\programa.log" }
    Write-Host "`nCuadra está en marcha en http://localhost:$Puerto" -ForegroundColor Green
    $codigo = 0
} catch {
    Write-Host "`nNo se ha completado la instalación: $_" -ForegroundColor Red
    $codigo = 1
}
Stop-Transcript | Out-Null
exit $codigo
