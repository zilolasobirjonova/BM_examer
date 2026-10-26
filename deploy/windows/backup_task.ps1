<#
.SYNOPSIS
  BM_examer bazasini zaxiralaydi: `manage.py backup_db` ni chaqiradi, log yozadi, ixtiyoriy tashqi papkaga nusxalaydi.

.DESCRIPTION
  1. backend\venv\Scripts\python.exe (yoki -PythonExe) bilan `manage.py backup_db --output-dir <OutputDir> --keep <Keep>`.
  2. Natijani log faylga vaqt belgisi bilan yozadi (log 1 MB dan oshsa eskirgan qismi qirqiladi).
  3. -CopyTo berilsa (flesh, OneDrive/Dropbox papkasi) eng yangi zaxirani shu yerga nusxalaydi va u yerdagi eski
     nusxalarni ham -Keep bilan tozalaydi.
  Chiqish kodi: 0 = muvaffaqiyatli, 1 = zaxira xatosi, 2 = nusxalash xatosi (zaxira o'zi olingan).
  Media (backend\media) bu skriptda zaxiralanmaydi: papkani alohida nusxalang.

.EXAMPLE
  .\backup_task.ps1
  .\backup_task.ps1 -OutputDir D:\bm_backups -Keep 30 -CopyTo "E:\BM_zaxira"
#>
[CmdletBinding()]
param(
    [string]$BackendDir,
    [string]$PythonExe,
    [string]$OutputDir,
    [int]$Keep = 14,
    [string]$CopyTo,
    [string]$LogFile
)

$ErrorActionPreference = 'Stop'
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
if (-not $BackendDir) { $BackendDir = Join-Path $repoRoot 'backend' }
if (-not $PythonExe) { $PythonExe = Join-Path $BackendDir 'venv\Scripts\python.exe' }
if (-not $OutputDir) { $OutputDir = Join-Path $BackendDir 'backups' }
if ($Keep -lt 1) { throw "-Keep kamida 1 bo'lishi kerak." }
if (-not (Test-Path -LiteralPath $PythonExe)) { throw "Python topilmadi: $PythonExe (-PythonExe bering)." }
if (-not (Test-Path -LiteralPath (Join-Path $BackendDir 'manage.py'))) { throw "manage.py topilmadi: $BackendDir" }
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$OutputDir = (Resolve-Path -LiteralPath $OutputDir).Path
if (-not $LogFile) { $LogFile = Join-Path $OutputDir 'backup.log' }

function Write-Log([string]$msg) {
    $line = "{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
    Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
    Write-Host $line
}

# Log fayl cheksiz o'smasin: 1 MB dan oshsa oxirgi 500 qator qoladi
if ((Test-Path -LiteralPath $LogFile) -and ((Get-Item -LiteralPath $LogFile).Length -gt 1MB)) {
    $tail = Get-Content -LiteralPath $LogFile -Tail 500
    Set-Content -LiteralPath $LogFile -Value $tail -Encoding UTF8
}

$backupPattern = '^db-\d{8}-\d{6}\.(sqlite3|pgdump)$'
Write-Log "Zaxira boshlandi (OutputDir=$OutputDir, Keep=$Keep)"

# Start-Process: PowerShell 5.1 da native stderr ni 2>&1 bilan olish NativeCommandError beradi
$outTmp = [System.IO.Path]::GetTempFileName()
$errTmp = [System.IO.Path]::GetTempFileName()
try {
    $procArgs = @('manage.py', 'backup_db', '--output-dir', "`"$OutputDir`"", '--keep', $Keep)
    $p = Start-Process -FilePath $PythonExe -ArgumentList $procArgs -WorkingDirectory $BackendDir `
        -NoNewWindow -Wait -PassThru -RedirectStandardOutput $outTmp -RedirectStandardError $errTmp
    $stdout = (Get-Content -LiteralPath $outTmp -Raw -ErrorAction SilentlyContinue)
    $stderr = (Get-Content -LiteralPath $errTmp -Raw -ErrorAction SilentlyContinue)
} finally {
    Remove-Item -LiteralPath $outTmp, $errTmp -ErrorAction SilentlyContinue
}
if ($stdout) { $stdout.Trim() -split "`r?`n" | ForEach-Object { Write-Log "  $_" } }
if ($p.ExitCode -ne 0) {
    if ($stderr) { $stderr.Trim() -split "`r?`n" | ForEach-Object { Write-Log "  ERR: $_" } }
    Write-Log "XATO: backup_db kod $($p.ExitCode) bilan tugadi."
    exit 1
}

$latest = Get-ChildItem -LiteralPath $OutputDir -File | Where-Object { $_.Name -match $backupPattern } |
    Sort-Object Name | Select-Object -Last 1
if (-not $latest) { Write-Log "XATO: zaxira fayli $OutputDir da topilmadi."; exit 1 }
Write-Log ("OK: {0} ({1} bayt)" -f $latest.FullName, $latest.Length)

if ($CopyTo) {
    try {
        New-Item -ItemType Directory -Force -Path $CopyTo | Out-Null
        Copy-Item -LiteralPath $latest.FullName -Destination $CopyTo -Force
        $copied = Join-Path $CopyTo $latest.Name
        if ((Get-Item -LiteralPath $copied).Length -ne $latest.Length) { throw "nusxa hajmi mos kelmadi" }
        $old = @(Get-ChildItem -LiteralPath $CopyTo -File | Where-Object { $_.Name -match $backupPattern } |
            Sort-Object Name | Select-Object -SkipLast $Keep)
        foreach ($f in $old) { Remove-Item -LiteralPath $f.FullName -Force }
        Write-Log ("Nusxalandi: {0} (eski nusxalar o'chirildi: {1})" -f $copied, $old.Count)
    } catch {
        Write-Log "XATO: nusxalash: $($_.Exception.Message)"
        exit 2
    }
}
Write-Log 'Zaxira tugadi.'
exit 0
