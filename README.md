<div align="center">

<img src="./src-tauri/icons/128x128.png" width="76" height="76" alt="随心 Logo" />

# 随心 (SuiXin)

**一款极简、轻量、纯本地离线的 Windows 工作计划、可选时间段日程、随心记与每日总结工具**

[![Release](https://img.shields.io/badge/Release-v0.2.1-0ea5e9?style=flat-square)](https://github.com/Feijianchen/suixin/releases/latest)
[![Online Demo](https://img.shields.io/badge/在线体验-GitHub%20Pages-10b981?style=flat-square)](https://feijianchen.github.io/suixin/)
[![Installer Size](https://img.shields.io/badge/Windows%20安装包-~1.7%20MB-6366f1?style=flat-square)](https://github.com/Feijianchen/suixin/releases/latest)
[![Tech Stack](https://img.shields.io/badge/Built%20with-Tauri%20v2%20%2B%20React%20%2B%20Rust-f59e0b?style=flat-square)](https://v2.tauri.app/)

**[🌐 在线体验窗口（免安装）](https://feijianchen.github.io/suixin/) · [⬇️ 下载 Windows 安装包](https://github.com/Feijianchen/suixin/releases/latest) · [📖 功能介绍](#-核心功能一览)**

</div>

---

## 🚀 立即开始使用

### 方式一：🌐 在线体验窗口（无需安装，打开即用）
- **在线预览地址**：👉 **[https://feijianchen.github.io/suixin/](https://feijianchen.github.io/suixin/)**
- 首次打开自动预置了一组示例任务、子任务、随心记与每日总结，可直接体验四栏拖拽/折叠、一周快捷切换、可选时间段、Markdown 总结、文档预览与导出等交互（数据保存在各自浏览器本地）。

### 方式二：💻 下载 Windows 桌面正式版（推荐，约 1.7 MB）
- 前往 **[GitHub Releases 最新版本页面](https://github.com/Feijianchen/suixin/releases/latest)** 下载 `随心_0.2.1_x64-setup.exe`，双击一步安装即可使用，无需安装任何运行环境（Windows 10 / 11 自带 WebView2）。
- 相比网页预览版，**桌面正式版**额外提供完整原生能力：
  - 桌面**置顶/半透明迷你悬浮窗** + `Alt + K` 全局呼出快捷键
  - **系统托盘常驻**与日程**到点桌面原生通知提醒**
  - **真实本地文档托管归档**（拖拽 Word / PDF / Markdown / 图片自动备份到按日期分类的本地文件夹，一键调用系统默认软件打开）
  - **100% 纯离线本地存储** + 每日自动滚动备份，支持自定义数据目录（放入坚果云 / OneDrive 即可多机同步）

> **安装提示**：由于个人开源项目未购买商业代码签名证书，首次双击安装包时 Windows Defender 可能会提示「Windows 已保护你的电脑」，点击 **「更多信息」→「仍要运行」** 即可正常安装。

---

## 🖼️ 界面展示

### 浅色极简主题（四栏自由拖拽 · 可各自折叠）
![随心浅色主题主界面](./docs/screenshots/main-light.png)

### 深色护眼主题
![随心深色主题主界面](./docs/screenshots/main-dark.png)

---

## ✨ 核心功能一览

「随心」在保留 **Kite 待办**极简、轻量、无广告、纯单机离线基因的基础上，重点补齐了日常办公中最常用的三块能力：

| 模块 | 核心特性 |
| :--- | :--- |
| **📅 日计划 & 可选时间段** | • **零阻力录入**：默认输入事件回车即建普通待办；<br>• **时间段完全可选**：点击「时间段」手动选起止时间与到点提醒，或直接输入 `14:00-16:00 评审方案` / `14点至16点评审方案` 自动识别；<br>• **智能分区**：带时间的任务自动按时间轴排序，未限时待办支持拖拽排序；<br>• **一周快捷条 + 迷你月历**：顶部周一至周日一键切换，左侧月历支持前后切月与点击年月速选。 |
| **☑️ 任务内嵌子任务** | • 鼠标移至任意任务点击 **`+`** 即可原地拆分多条子任务；<br>• 自动统计完成进度（如 `2/3`），支持展开/折叠、双击编辑、勾选与删除，并在悬浮窗与导出结果中完整同步。 |
| **✨ 随心记（跨天常驻 + 按天归档）** | • 专门存放**没有具体时间限制、但想到就要尽快做**的临时事项，作为独立竖栏常驻右侧；<br>• **未勾选永远留在面板上**（不随切日期消失），支持标星置顶、一键转入指定日期的日计划；<br>• **勾选即消失**，自动归档至「归档」面板并**按完成日期分天存放**，随时可按天回看或一键恢复。 |
| **📝 每日总结 & 文档提交归档** | • 右侧每日总结支持 **Markdown 书写与实时预览**、自动保存、一键**「引入已完成」**汇总当天成果；<br>• 支持点击「提交文档」或**直接拖拽文件到窗口**（支持 Word、PDF、Markdown、Excel、图片等），自动拷贝归档至本地 `attachments/YYYY-MM-DD/` 目录，内置预览文本/Markdown/图片或一键用系统默认软件打开。 |
| **🪟 自由工作台 & 经典效率工具** | • **全板块自由缩放与折叠**：侧边栏、随心记、每日总结及文档区均支持拖拽调节大小（双击分隔线恢复默认）与一键折叠收起；<br>• **桌面迷你悬浮窗**：置顶锁定、透明度调节、`Alt + K` 全局呼出，支持切换「今日计划 / 随心记」；<br>• **月历总览 & 批量管理**：支持月历格子视图与整月批量勾选/删除；<br>• **番茄钟 & 自定义倒计时**：可关联今日任务、切页面后台持续计时；<br>• **一键导出**：按单日/本周/本月/自定义范围导出 Markdown 或纯文本（合并任务、子任务、当日完成的随心记、每日总结与归档文档清单）。 |

---

## ⌨️ 快捷操作与技巧

| 操作 | 效果 |
| :--- | :--- |
| `Alt + K`（桌面版） | 全局一键呼出 / 隐藏桌面迷你悬浮窗（可在设置中自定义） |
| `Ctrl + K` | 打开全局搜索，秒搜历史计划、子任务、随心记、总结正文与文档名 |
| 输入 `14:00-16:00 评审` 或 `14点至16点评审` | 自动识别并划定具体时间段，无需手动点选 |
| 双击任意面板分隔线 | 一键将对应面板恢复为默认宽度 / 高度 |
| 双击任务 / 子任务 / 随心记文字 | 快速原位编辑内容 |
| 将文件直接拖进应用窗口 | 自动将文档提交并归档至当前选中的日期 |

---

## 🔒 本地数据与隐私安全

桌面版完全离线运行，不注册账号、不收集任何数据。所有内容保存在本地统一数据目录中（可在「导出与设置」中随时一键打开或迁移到自定义目录）：

```text
<数据目录>/
├── suixin-data.json              # 计划、子任务、随心记、每日总结与设置（原子写入）
├── backups/
│   └── suixin-2026-12-15.json    # 每日自动滚动备份（最多保留 14 份）
└── attachments/
    └── 2026-12-15/               # 按日期托管归档的提交文档
```

---

## 🛠️ 本地开发与自行打包

如果你想基于源码二次开发：

- **环境要求**：Node.js 20+、`pnpm`、Rust（Windows 下支持 MSVC 或 `stable-x86_64-pc-windows-gnu` 工具链）

```bash
# 1. 克隆仓库并安装依赖
git clone https://github.com/Feijianchen/suixin.git
cd suixin
pnpm install

# 2. 仅启动浏览器在线预览（毫秒级热更新）
pnpm dev:web

# 3. 启动 Tauri 桌面端开发调试
pnpm tauri:dev

# 4. 打包 Windows 轻量独立安装包（产出位于 src-tauri/target/release/bundle/nsis/）
pnpm tauri:build
```

---

## 📄 技术架构

- **桌面壳与原生层**：[Tauri v2](https://v2.tauri.app/) + Rust（系统托盘、全局快捷键、多窗口悬浮窗、原生通知、文件对话框与系统打开）
- **前端界面**：React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Lucide Icons + `react-markdown`
