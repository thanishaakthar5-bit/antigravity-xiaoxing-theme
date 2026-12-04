$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = '小星专属主题 · 一键还原原版外观'

$InstallDir = Join-Path $env:LOCALAPPDATA 'Antigravity-Xiaoxing-Theme'
$PatchScript = Join-Path $PSScriptRoot 'patch_asar.js'

function Find-AntigravityExe {
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\Antigravity.exe'),
        (Join-Path $env:ProgramFiles 'Antigravity\Antigravity.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Antigravity\Antigravity.exe')
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    return $null
}

Write-Host ''
Write-Host '============================================================' -ForegroundColor Yellow
Write-Host '          ★ Antigravity 小星主题 · 一键还原工具 ★' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Yellow
Write-Host ''
Write-Host '本工具将安全卸载小星主题挂载并恢复原版界面（不会影响你的汉化与数据）。'
Write-Host ''

$ExePath = Find-AntigravityExe
if (-not $ExePath) {
    $Manual = Read-Host '未在默认目录找到 Antigravity.exe，请拖入其路径后按回车'
    $Manual = $Manual.Trim('"').Trim()
    if (-not $Manual -or -not (Test-Path $Manual)) {
        Write-Host '[已取消] 未找到有效的 Antigravity.exe。' -ForegroundColor Red
        exit 1
    }
    $ExePath = $Manual
}

$AppDir = Split-Path -Parent $ExePath
$AsarPath = Join-Path $AppDir 'resources\app.asar'
if (-not (Test-Path $AsarPath)) {
    Write-Host "[错误] 未找到主程序包: $AsarPath" -ForegroundColor Red
    Read-Host '按回车键关闭窗口'
    exit 1
}

Write-Host '注意：还原前会短暂关闭 Antigravity，请按回车键继续...' -ForegroundColor Yellow
[void](Read-Host)

Write-Host ''
Write-Host '[1/3] 正在关闭运行中的 Antigravity...' -ForegroundColor Cyan
Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
for ($i = 0; $i -lt 25; $i++) {
    if (-not (Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue)) { break }
    Start-Sleep -Milliseconds 300
}
Start-Sleep -Milliseconds 800

Write-Host '[2/3] 正在安全卸除小星主题挂载并校验原程序完整性...' -ForegroundColor Cyan
$env:ELECTRON_RUN_AS_NODE = '1'
$env:ELECTRON_NO_ASAR = '1'
try {
    $argLine = ('"{0}" uninstall "{1}" "{2}"' -f $PatchScript, $AsarPath, $InstallDir)
    $proc = Start-Process -FilePath "explorer.exe" -ArgumentList "`"$ExePath`"" -ArgumentList $argLine -Wait -PassThru -NoNewWindow
    $patchCode = $proc.ExitCode
} finally {
    Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    Remove-Item Env:ELECTRON_NO_ASAR -ErrorAction SilentlyContinue
}

if ($patchCode -ne 0) {
    Write-Host '[失败] 卸载过程出现异常，请检查文件权限或重试。' -ForegroundColor Red
    Read-Host '按回车键关闭窗口'
    exit 1
}

Write-Host '[3/3] 正在重新启动 Antigravity...' -ForegroundColor Cyan
Start-Process -FilePath "explorer.exe" -ArgumentList "`"$ExePath`""

Write-Host ''
Write-Host '★ 已还原为 Antigravity 原版外观！★' -ForegroundColor Green
Write-Host '按回车键关闭本窗口...'
[void](Read-Host)
