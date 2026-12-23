# PrismFlow Windows 10/11 & Microsoft Store 一键构建脚本
# 请在 Windows PowerShell 中运行： .\scripts\build-windows-store.ps1

$ErrorActionPreference = "Stop"

Write-Host "==> 1/4 安装项目依赖与 Windows Electron 打包工具..." -ForegroundColor Cyan
npm install
npm install -D electron electron-builder

Write-Host "==> 2/4 检查本地 bin/ffmpeg.exe（用于离线 NVIDIA NVENC / Intel QSV / AMD AMF 加速）..." -ForegroundColor Cyan
if (-Not (Test-Path "bin\ffmpeg.exe")) {
    New-Item -ItemType Directory -Force -Path "bin" | Out-Null
    Write-Host "提示：未检测到 bin\ffmpeg.exe。请从 https://www.gyan.dev/ffmpeg/builds/ 下载 essentials 版并将 ffmpeg.exe 与 ffprobe.exe 放入 bin\ 目录以支持完全离线运行。" -ForegroundColor Yellow
}

Write-Host "==> 3/4 编译前端生产资源..." -ForegroundColor Cyan
npm run build

Write-Host "==> 4/4 生成 Microsoft Store (.appx / .msix) 与 Windows 安装包 (.exe)..." -ForegroundColor Cyan
npx electron-builder --win --config electron-builder.yml

Write-Host "构建完成！输出安装包位于 release\ 目录，可直接上传至 Microsoft Partner Center。" -ForegroundColor Green
