<#
.SYNOPSIS
  Oxirgi zaxirani vaqtinchalik papkaga tiklab, yaroqliligini tekshiradi (haqiqiy bazaga TEGMAYDI).

.DESCRIPTION
  SQLite zaxirasi: nusxa vaqtinchalik papkaga olinadi, sqlite3 bilan ochiladi, PRAGMA integrity_check,
  jadvallar soni va foydalanuvchilar soni (accounts_user) chop etiladi. Tugagach vaqtinchalik fayl o'chiriladi.
  PostgreSQL (.pgdump): pg_restore --list bilan tarkib tekshiriladi (pg_restore PATH da bo'lishi kerak).
  Chiqish kodi: 0 = yaroqli, 1 = yaroqsiz yoki topilmadi.

.EXAMPLE
  .\restore_check.ps1
  .\restore_check.ps1 -BackupDir "E:\BM_zaxira"
  .\restore_check.ps1 -File D:\bm_backups\db-20261023-030000.sqlite3
#>
[CmdletBinding()]
param(
    [string]$BackupDir,
    [string]$File,
    [string]$PythonExe
)

$ErrorActionPreference = 'Stop'
$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$backend = Join-Path $repoRoot 'backend'
if (-not $PythonExe) { $PythonExe = Join-Path $backend 'venv\Scripts\python.exe' }
if (-not $BackupDir) { $BackupDir = Join-Path $backend 'backups' }
if (-not (Test-Path -LiteralPath $PythonExe)) { throw "Python topilmadi: $PythonExe (-PythonExe bering)." }

if (-not $File) {
    if (-not (Test-Path -LiteralPath $BackupDir)) { Write-Host "XATO: papka yo'q: $BackupDir"; exit 1 }
    $latest = Get-ChildItem -LiteralPath $BackupDir -File |
        Where-Object { $_.Name -match '^db-\d{8}-\d{6}\.(sqlite3|pgdump)$' } | Sort-Object Name | Select-Object -Last 1
    if (-not $latest) { Write-Host "XATO: $BackupDir da zaxira (db-*.sqlite3|pgdump) topilmadi."; exit 1 }
    $File = $latest.FullName
}
if (-not (Test-Path -LiteralPath $File)) { Write-Host "XATO: fayl topilmadi: $File"; exit 1 }
$src = Get-Item -LiteralPath $File
Write-Host ("Tekshiriladigan zaxira: {0} ({1} bayt, {2})" -f $src.FullName, $src.Length, $src.LastWriteTime)

$tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("bm_restore_check_" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmpDir | Out-Null
try {
    $copy = Join-Path $tmpDir $src.Name
    Copy-Item -LiteralPath $src.FullName -Destination $copy

    if ($src.Extension -eq '.pgdump') {
        if (-not (Get-Command pg_restore -ErrorAction SilentlyContinue)) {
            Write-Host "XATO: pg_restore topilmadi (postgresql-client o'rnating)."; exit 1
        }
        $list = & pg_restore --list $copy
        if ($LASTEXITCODE -ne 0) { Write-Host "XATO: pg_restore --list muvaffaqiyatsiz."; exit 1 }
        $tables = @($list | Where-Object { $_ -match ' TABLE ' }).Count
        Write-Host "OK (PostgreSQL dump): TABLE yozuvlari: $tables. To'liq tiklashni deploy\README.md dagi pg_restore bilan sinang."
        exit 0
    }

    $py = @'
import sqlite3, sys
con = sqlite3.connect('file:' + sys.argv[1].replace('\\', '/') + '?mode=ro', uri=True)
integrity = con.execute('PRAGMA integrity_check').fetchone()[0]
tables = [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]
users = con.execute('SELECT COUNT(*) FROM accounts_user').fetchone()[0] if 'accounts_user' in tables else None
print('integrity_check=%s' % integrity)
print('tables=%d' % len(tables))
print('users=%s' % users)
sys.exit(0 if integrity == 'ok' and users is not None and len(tables) > 0 else 1)
'@
    $pyFile = Join-Path $tmpDir 'check.py'
    Set-Content -LiteralPath $pyFile -Value $py -Encoding ASCII
    $out = & $PythonExe -I $pyFile $copy
    $code = $LASTEXITCODE
    $out | ForEach-Object { Write-Host "  $_" }
    if ($code -eq 0) { Write-Host "OK: zaxira yaroqli (ochiladi, butunlik tekshiruvi o'tdi)."; exit 0 }
    Write-Host "XATO: zaxira yaroqsiz yoki bo'sh."
    exit 1
} finally {
    Remove-Item -LiteralPath $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
}
