$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = '小星专属主题 · 一键安装/更新工具 (零依赖版)'

$PkgDir = Split-Path -Parent $PSScriptRoot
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
Write-Host '============================================================' -ForegroundColor Magenta
Write-Host '        ★ Antigravity 小星专属主题 & 60fps 互动桌宠 ★' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Magenta
Write-Host ''
Write-Host '本工具零依赖（无需 Python / Node.js），将会：'
Write-Host '  1. 将主题样式、60fps 互动桌宠与电影级启动大片同步到用户目录'
Write-Host '  2. 自动备份你当前的 Antigravity 主程序包（完整保留已有汉化与插件）'
Write-Host '  3. 安全挂载小星主题并逐字节校验完整性，完成后自动启动 Antigravity'
Write-Host ''

$ExePath = Find-AntigravityExe
if (-not $ExePath) {
    Write-Host '[提示] 未在默认目录找到 Antigravity.exe。' -ForegroundColor Yellow
    $Manual = Read-Host '请将 Antigravity.exe 拖入此窗口后按回车（或直接回车退出）'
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

Write-Host "检测到 Antigravity：$ExePath" -ForegroundColor Gray
Write-Host ''
Write-Host '注意：安装前会短暂关闭 Antigravity，请按回车键开始...' -ForegroundColor Yellow
[void](Read-Host)

Write-Host ''
Write-Host '[1/4] 正在同步小星主题与启动大片素材到固定目录...' -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Copy-Item -Force (Join-Path $PkgDir 'theme.css') (Join-Path $InstallDir 'theme.css')
Copy-Item -Force (Join-Path $PkgDir 'xiaoxingTheme.js') (Join-Path $InstallDir 'xiaoxingTheme.js')
foreach ($sub in @('assets', 'splash')) {
    $srcSub = Join-Path $PkgDir $sub
    $dstSub = Join-Path $InstallDir $sub
    if (Test-Path $dstSub) { Remove-Item -Recurse -Force $dstSub }
    Copy-Item -Recurse -Force $srcSub $dstSub
}
Write-Host "  已同步至：$InstallDir（装完后即使删掉本压缩包也不影响运行）" -ForegroundColor DarkGray

Write-Host '[2/4] 正在关闭运行中的 Antigravity 并等待文件释放...' -ForegroundColor Cyan
Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
for ($i = 0; $i -lt 25; $i++) {
    if (-not (Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue)) { break }
    Start-Sleep -Milliseconds 300
}
Start-Sleep -Milliseconds 800

Write-Host '[3/4] 正在安全挂载小星主题并校验文件完整性...' -ForegroundColor Cyan
$env:ELECTRON_RUN_AS_NODE = '1'
$env:ELECTRON_NO_ASAR = '1'
try {
    $argLine = ('"{0}" install "{1}" "{2}"' -f $PatchScript, $AsarPath, $InstallDir)
    $proc = Start-Process -FilePath "explorer.exe" -ArgumentList "`"$ExePath`"" -ArgumentList $argLine -Wait -PassThru -NoNewWindow
    $patchCode = $proc.ExitCode
} finally {
    Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    Remove-Item Env:ELECTRON_NO_ASAR -ErrorAction SilentlyContinue
}

if ($patchCode -ne 0) {
    Write-Host ''
    Write-Host '[失败] 挂载过程出现异常，原版程序未被破坏。' -ForegroundColor Red
    Write-Host '按回车键关闭窗口...'
    [void](Read-Host)
    exit 1
}

Write-Host '[4/4] 正在重新启动 Antigravity，准备欣赏小星开场大片...' -ForegroundColor Cyan
Start-Process -FilePath "explorer.exe" -ArgumentList "`"$ExePath`""

Write-Host ''
Write-Host '============================================================' -ForegroundColor Green
Write-Host '  ★ 安装成功！欢迎体验小星专属主题 & 60fps 互动桌宠 ★' -ForegroundColor Green
Write-Host '  • 右下角点击「小星圆徽章」可切换配色、形态、称呼与重播大片' -ForegroundColor Cyan
Write-Host '  • 桌宠与输入框 Q 版小星均支持单击互动、按住自由拖拽换位' -ForegroundColor Cyan
Write-Host '============================================================' -ForegroundColor Green
Write-Host ''
Write-Host '按回车键关闭本窗口...'
[void](Read-Host)
