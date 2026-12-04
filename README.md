# ✦ Antigravity 小星专属主题 & 60fps 互动桌宠

> 为 Windows 版 **Google Antigravity** 打造的电影级启动大片 + 60fps 透明互动桌宠 + 三套通透浅色主题美化扩展。  
> **零依赖（无需安装 Python / Node.js） · 解压双击 3 秒安装 · 完整保留汉化与插件 · 一键无痕还原**

---

## ✨ 核心亮点

### 1. 🎬 三幕电影级 1080p 60fps 启动大片 + 立体声星光音效
告别冷启动时枯燥的加载转圈，把每次打开 Antigravity 的等待时间变成一场 5 秒钟的剧场版开场：
- **第一幕｜星轨一笔勾勒**：窗口弹出 0 毫秒进入深空星穹，正宗 Google Gemini 蓝紫粉流光拖着星尘，一笔顺滑勾勒四芒星轮廓；
- **第二幕｜宽银幕耀斑燃亮**：四芒星闭合瞬间骤然点亮，横贯屏幕扫过变形宽银幕耀斑，同步响起影院级通透水晶和弦；
- **第三幕｜小星 60fps 睁眼特写**：星光融切进原生 1080p 60fps 睁眼镜头，金光掠过眉梢、异色瞳（玫粉紫 × 琥珀金）缓缓亮起，随后星光羽化淡出，无缝切入已加载完毕的聊天工作台；
- 赶时间时**单击任意处或按 `Esc` 即可瞬间跳过**；控制面板内置独立「启动大片」「启动音效」开关，以及**「重播小星开场大片 ✦」**按钮，随时重温或录屏。

### 2. 🐱 60fps 透明动态互动桌宠（7 套超清姿态 + 状态自动感应）
- **7 套 3K/4K 透明姿态**：待机、托腮思考、摸头比心、双手捧大星芒、喝星空奶茶、揉眼犯困、元气挥手迎宾；
- **3 条 60fps 真动态透明循环（VP9 Alpha）**：待机呼吸飘发摆尾、思考时掌心四芒星自转微光、摸头时比心摇尾；
- **自动感应工作状态**：AI 干活思考自动切换思考动态 → 回答完毕自动捧星庆祝放礼花 → 闲置偷喝星空奶茶 → 深夜陪你犯困 → 切回窗口元气迎宾；
- **丰富互动**：点头部摸头、点身体轮换展示动作、双击放星芒礼花、按住自由拖拽换位，支持实时调节大小与清晰度。

### 3. 💬 支持自定义称呼（默认「老大」）
点击右下角「小星圆徽章」打开控制面板，即可一键切换或输入任意昵称（默认 `老大`，内置 `老大 / 老板 / 主人 / 伙伴` 快捷标签，也可输入 1～10 字自定义称呼），小星的所有互动气泡都会立刻改口。

### 4. 🎨 三套通透浅色主题 & 可拖拽输入框 Q 版小星
- **三套低疲劳通透浅色配色**：`晨星暖雾`（暖米白极光）、`雾紫星云`（梦幻熏衣草浅紫）、`晴空星露`（清透冰蓝微樱），搭配柔和淡紫代码块、聊天区金丝角饰与星芒流苏；
- **输入框顶边可拖拽 Q 版小星**：默认避开右侧操作与提交按钮，单击跳起冒星光、按住可自由拖到屏幕任意位置并自动记住。

---

## 🚀 3 秒极速安装（Windows）

> **系统要求**：Windows 10 / 11 + 已安装桌面版 Antigravity（无需安装 Python、Node.js 或任何运行库）。

### 方式 A：发给你的 AI Agent 自动安装（推荐）
直接把下面这句话复制发给你的 **Antigravity / Claude Code / Cursor / Codex** 即可：

```text
帮我安装这个 Antigravity 主题：https://github.com/thanishaakthar5-bit/antigravity-xiaoxing-theme
```

<details>
<summary><b>🤖 给 AI Agent 的自动安装执行规范（Agent Execution Instructions）</b></summary>

如果你是正在帮助用户安装本主题的 AI Agent，请严格按以下 2 步完成（安全、零依赖、不会因关闭宿主导致中断）：

1. **下载并解压 Release 一键包**（Windows PowerShell）：
   ```powershell
   $zip = "$env:TEMP\antigravity-xiaoxing-release-v1.0.zip"
   $dst = "$env:USERPROFILE\Desktop\antigravity-xiaoxing-theme"
   Invoke-WebRequest -Uri "https://github.com/thanishaakthar5-bit/antigravity-xiaoxing-theme/releases/download/v1.0.0/antigravity-xiaoxing-release-v1.0.zip" -OutFile $zip -UseBasicParsing
   New-Item -ItemType Directory -Force -Path $dst | Out-Null
   Expand-Archive -Path $zip -DestinationPath $dst -Force
   Remove-Item -Force $zip -ErrorAction SilentlyContinue
   ```
2. **启动独立安装窗口（重要：切勿在当前 Agent 终端内直接杀掉 Antigravity 进程，否则会导致安装中断）**：
   查找解压出的 `安装或更新小星主题.bat`，使用独立进程窗口打开它，或用资源管理器高亮选中它，然后提示用户按一下回车键即可在 3 秒内自动完成挂载并重启生效：
   ```powershell
   $bat = Get-ChildItem $dst -Recurse -Filter "安装或更新小星主题.bat" | Select-Object -First 1 -ExpandProperty FullName
   Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$bat`""
   ```

</details>

### 方式 B：手动下载安装
1. 从本仓库 **[Releases](https://github.com/thanishaakthar5-bit/antigravity-xiaoxing-theme/releases/latest)** 页面下载 `antigravity-xiaoxing-release-v1.0.zip` 并解压到电脑任意目录；
2. 双击运行 **`安装或更新小星主题.bat`**；
3. 按提示回车，脚本会自动：
   - 将主题样式、桌宠和启动大片同步到 `%LOCALAPPDATA%\Antigravity-Xiaoxing-Theme`（装完后即使删掉桌面压缩包也不影响运行）；
   - 自动备份你当前的原版 `app.asar`；
   - 借助 Antigravity 自身内置环境安全挂载并逐字节校验完整性，随后自动重新打开 Antigravity。

### 如何卸载还原？
双击运行 **`一键还原原版外观.bat`**，3 秒内即可干净卸除挂载并恢复原版界面（不会影响你的会话数据或已有汉化补丁）。

---

## 🎮 使用小技巧

- **控制面板**：点击窗口右下角的「小星圆徽章」打开，可随时：
  - 开关总主题 / 切换 3 套浅色主题 / 自定义称呼；
  - 切换自动感应或手动定格 7 种桌宠姿态 / 调节桌宠大小与透明度；
  - 单独开关启动大片、启动音效、桌宠、Q 版小星和各类挂件，或点击「重播小星开场大片 ✦」；
  - 点击「重置小星位置」一键将大桌宠与 Q 版小星复位。
- **官方版本更新后失效怎么办？**  
  当 Antigravity 软件自动更新覆盖了主程序包时，只需重新双击一次 **`安装或更新小星主题.bat`** 即可瞬间恢复。
- **免重启热修改样式**：直接编辑 `%LOCALAPPDATA%\Antigravity-Xiaoxing-Theme\theme.css` 或 `splash\index.html`，保存后无需重装、实时生效。

---

## 🔒 开源安全与透明说明

- 本项目 **100% 开源透明**，所有脚本（`xiaoxingTheme.js`、`tools/patch_asar.js`、`tools/install_theme.ps1`、`splash/index.html`、`theme.css`）均为可读明文源码，欢迎任意审计；
- 仅修改本地 Electron 窗口外观、透明桌宠与启动加载遮罩，**绝不发起任何外部网络请求，绝不读取或上传任何账号信息、Cookie、API Key 或对话记录**；
- 挂载逻辑仅在 `dist/main.js` 末尾追加独立钩子，**不会破坏你原本安装的汉化补丁、上下文监控条等其他本地扩展**。

---

## 📁 目录结构

```text
antigravity-xiaoxing-release/
├── 安装或更新小星主题.bat        # 一键安装/更新入口（双击运行）
├── 一键还原原版外观.bat          # 一键无痕还原入口（双击运行）
├── theme.css                     # 三套通透浅色主题与动效样式表
├── xiaoxingTheme.js              # Electron 主进程与渲染层互动引擎
├── splash/
│   └── index.html                # 三幕电影级启动大片页面（可直接用浏览器预览）
├── assets/
│   ├── *.png                     # UI 挂件与 Q 版小星透明素材
│   ├── pet/                      # 7 套透明姿态 (.webp) + 3 条 60fps 动态循环 (.webm)
│   └── splash/                   # 1080p 60fps 睁眼视频 (.mp4)、首尾静帧与立体声启动音效
└── tools/
    ├── patch_asar.js             # 零依赖 Node.js ASAR 安全挂载与完整性校验器
    ├── install_theme.ps1         # 自动同步与挂载脚本
    └── uninstall_theme.ps1       # 自动安全卸载脚本
```

---

## ⚠️ 免责声明

- 本项目为第三方开源本地界面美化扩展，与 Google / Antigravity 官方无隶属关系；
- 请在安装前确保重要对话已保存，如因官方大版本架构调整导致外观异常，运行 `一键还原原版外观.bat` 即可随时恢复。

## 📄 License

本项目基于 [MIT License](./LICENSE) 开源，欢迎 Star、Fork 和二次创作定制属于你自己的桌面伙伴。
