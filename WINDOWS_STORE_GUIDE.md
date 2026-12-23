# PrismFlow 发布到 Windows 微软商店（Microsoft Store）指南

本项目同时支持 **两种微软商店官方上架路径**，你可以根据需求任选其一：

---

## 方案一：原生 Windows 离线桌面版（推荐 · Electron + MSIX）

特点：内置本地 FFmpeg 引擎，**直接调用用户 Windows 电脑的 NVIDIA NVENC / Intel QSV / AMD AMF 独立显卡**，100% 离线转换、无文件体积限制、支持右键「打开方式」关联视频文件。

### 构建与上架步骤
1. 注册 [Microsoft Partner Center](https://partner.microsoft.com/) 个人/企业开发者账号（个人约 $19 一次性终身费用），新建应用并预留名称，获取：
   - **包标识名称**（`IdentityName`）
   - **发布者 ID**（`Publisher`，格式为 `CN=xxxxxxxx-...`）
   - **发布者显示名称**（`PublisherDisplayName`）
2. 将上述 3 项填入项目根目录的 `electron-builder.yml` 中的 `appx:` 字段。
3. 在项目根目录新建 `bin/` 文件夹，放入 Windows 版 `ffmpeg.exe` 与 `ffprobe.exe`（推荐使用 GPL/LGPL 合规构建版，微软商店审核建议优先选择 LGPL 构建或附带开源声明）。
4. 在 Windows PowerShell 中执行：
   ```powershell
   .\scripts\build-windows-store.ps1
   ```
5. 构建完成后，在 `release/` 目录找到 `.appx` / `.msix` 包，上传到 Microsoft Partner Center 提交审核即可（商店会自动完成正式数字签名）。

---

## 方案二：微软官方 PWABuilder 极速打包（零本地编译）

特点：本项目已完整集成 **PWA Manifest + Service Worker + 多尺寸标准 PNG 图标**，可直接用微软官方工具生成商店安装包。

### 上架步骤
1. 将本应用部署到正式 HTTPS 域名（或直接使用 AI Studio 发布后的线上地址）。
2. 打开微软官方 [PWABuilder](https://www.pwabuilder.com/)，输入你的应用网址。
3. 点击 **Package For Stores → Windows → Generate Package**，填入 Partner Center 中的 Package ID 与 Publisher ID，下载生成的 `.msixbundle` 包。
4. 直接上传到 Microsoft Partner Center 提交审核即可上线微软商店。
