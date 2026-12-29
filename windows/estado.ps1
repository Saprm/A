# Dice si Cuadra está en marcha y, si no, ofrece arrancarla.
param([int]$Puerto = 3000)
Add-Type -AssemblyName System.Windows.Forms
function Estado { try { (Invoke-RestMethod "http://127.0.0.1:$Puerto/api/salud" -TimeoutSec 3).estado } catch { 'parada' } }
function Mostrar($texto, $botones, $icono) { [Windows.Forms.MessageBox]::Show($texto, 'Cuadra', $botones, $icono) }

if ((Estado) -eq 'en marcha') { Mostrar "Cuadra está en marcha.`nÁbrela con el icono «Cuadra» del escritorio." 'OK' 'Information' | Out-Null; exit }
if ((Mostrar "Cuadra no está en marcha. Tus datos no se han perdido.`n`n¿Quieres arrancarla ahora?" 'YesNo' 'Warning') -ne 'Yes') { exit }
schtasks /Run /TN Cuadra | Out-Null
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1
    if ((Estado) -eq 'en marcha') { Mostrar 'Listo: Cuadra ya está en marcha.' 'OK' 'Information' | Out-Null; exit }
}
Mostrar 'No ha arrancado. Cuéntaselo a Claude: «Cuadra no arranca».' 'OK' 'Error' | Out-Null
