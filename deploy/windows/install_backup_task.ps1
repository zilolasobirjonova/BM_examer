<#
.SYNOPSIS
  Task Scheduler da kunlik zaxira vazifasini o'rnatadi / olib tashlaydi (administrator huquqi KERAK EMAS).

.DESCRIPTION
  Vazifa joriy foydalanuvchi nomidan, "faqat tizimga kirgan bo'lsa" rejimda ishlaydi (RunLevel Limited).
  Kompyuter 03:00 da o'chiq bo'lsa, yoqilgach birinchi imkoniyatda ishga tushadi (StartWhenAvailable).
  Kompyuter o'chiq va foydalanuvchi tizimga kirmagan bo'lsa ishlamaydi: server sifatida ishlatilsa, tizimga
  avto-kirishni yoqing yoki Linux/Docker variantidan foydalaning (deploy\README.md).

.EXAMPLE
  .\install_backup_task.ps1 -WhatIf                       # faqat nima qilinishini ko'rsatadi
  .\install_backup_task.ps1 -Time 02:30 -CopyTo "E:\BM_zaxira" -Keep 30
  .\install_backup_task.ps1 -Remove                       # vazifani olib tashlash
#>
[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [string]$TaskName = 'BM_Examer_Backup',
    [string]$Time = '03:00',
    [string]$CopyTo,
    [int]$Keep = 14,
    [string]$OutputDir,
    [string]$PythonExe,
    [switch]$Remove
)

$ErrorActionPreference = 'Stop'

if ($Remove) {
    if (-not (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) {
        Write-Host "Vazifa topilmadi: $TaskName"
        return
    }
    if ($PSCmdlet.ShouldProcess($TaskName, 'Unregister-ScheduledTask')) {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        Write-Host "Vazifa olib tashlandi: $TaskName"
    }
    return
}

$at = [datetime]::MinValue
if (-not [datetime]::TryParseExact($Time, 'HH:mm', [Globalization.CultureInfo]::InvariantCulture, 'None', [ref]$at)) {
    throw "-Time formati HH:mm bo'lishi kerak (masalan 03:00)."
}
$script = Join-Path $PSScriptRoot 'backup_task.ps1'
if (-not (Test-Path -LiteralPath $script)) { throw "Topilmadi: $script" }

$argList = "-NoProfile -ExecutionPolicy Bypass -File `"$script`" -Keep $Keep"
if ($OutputDir) { $argList += " -OutputDir `"$OutputDir`"" }
if ($PythonExe) { $argList += " -PythonExe `"$PythonExe`"" }
if ($CopyTo) { $argList += " -CopyTo `"$CopyTo`"" }

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argList -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Daily -At $at
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew
$user = "$env:USERDOMAIN\$env:USERNAME"
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

Write-Host "Vazifa:   $TaskName"
Write-Host "Vaqt:     har kuni $Time (o'chiq bo'lsa keyin ishga tushadi)"
Write-Host "Foydalanuvchi: $user (administrator shart emas)"
Write-Host "Buyruq:   powershell.exe $argList"

if ($PSCmdlet.ShouldProcess($TaskName, 'Register-ScheduledTask')) {
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
        -Principal $principal -Description 'BM_examer: kunlik baza zaxirasi (manage.py backup_db)' -Force | Out-Null
    Write-Host "O'rnatildi. Hozir sinash:  Start-ScheduledTask -TaskName $TaskName"
    Write-Host "Natija logi: <OutputDir>\backup.log (default: backend\backups\backup.log)"
}
