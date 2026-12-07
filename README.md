# 神秘大地 · 全扩中文桌面版 (Terra Mystica — Full Expansion Web Edition)

[![License: MIT](https://img.shields.io/badge/License-MIT-d9a536.svg)](LICENSE)
[![Online Play](https://img.shields.io/badge/在线试玩-GitHub%20Pages-1f5c3c.svg)](https://forvividm-sketch.github.io/terra-mystica-cn/)
[![Releases](https://img.shields.io/badge/绿色免安装下载-Releases-8c5d08.svg)](https://github.com/forvividm-sketch/terra-mystica-cn/releases)

纯前端零外部运行时依赖的《神秘大地》（*Terra Mystica*）中文全扩电子桌面版，支持**单机人机 / 同机多人热座 / 官方单人盒 Automa / 局域网联机（含断线恢复与跨电脑迁移）**。全部 208 项木制棋具、地图地貌、派系纹章与牌面均为本地原创矢量/模型渲染，单机模式双击网页即可离线畅玩。

- **立即在线试玩（单机全功能）**：https://forvividm-sketch.github.io/terra-mystica-cn/
- **绿色免安装桌面包（含局域网开房脚本）**：前往 [Releases](https://github.com/forvividm-sketch/terra-mystica-cn/releases) 下载最新 `.zip` 解压即玩

---

## 核心特性

### 1. 完整规则与全扩展收录
- **基础版 +《火与冰》+《海洋商人》+ Promo 迷你扩**：
  - 完整支持基础版 14 族、《火与冰》6 族（含可变顺位、4 种额外终局计分牌与 40 分纸面竞拍）、《海洋商人》船厂/市场、运河、移动贸易与 12 张海商回合牌。
  - 收录 2013/2015 迷你扩 Promo 城镇板块（**双钥之城** 四教 +2 与双钥匙、**荣誉之城** 11 分、**帆渡之城 / 飞毯之城**）及 `MX-01` 航运奖励卷（开局牌池选 `基础 v3.0` 即可启用）。
- **迷你扩展 20 种专属特殊地形**：原版 20 族各配专属特殊地形（宁静之树、渡鸦之巢、营帐、幽暗工坊、桥塔陆桥、大隧道、珊瑚礁、临冬城、水上宫殿等）。
- **正式出版 20 个粉丝派系（合计 40 个可选派系）**：完整实装 Feuerland / Capstone 正式出版的 14 个基础粉丝派系 + 6 个火冰粉丝派系。
- **独立五张官方地图**：基础原图、修订基础图、火冰地图、湖区地图、峡湾地图均可独立选用，并按官方 B03/B04 地图起始分表赋分。
- **官方单人盒（Solo Automa）**：内置 10 个 Automa 派系、5 档难度与全部 42 面双面决策轮牌，同时支持「两名真人 + 简朴族」三人模式。

### 2. 实体桌游级交互体验
- **宽屏分区与自由折叠**：左列「回合奖励」、中央「大地图 + 七/九色地形铲费轮盘」、右列原版风格「信仰轨 + 顺位 + 行动台」，下方「公共行动 + 挑板子 + 玩家面板」，全部 7 个面板支持独立收起或一键切换全景大地图。
- **实时终局分预测（`估XX👑`）**：顺位栏实时计算假设此刻终局的连通群、四教排名、余源折算与扩展终局牌总分，点「估分明细」可展开完整分项拆解与「本轮待领让过分」提示。
- **可控电脑节奏与落点回放留痕**：
  - 顶部支持一键切换 **`电脑:正常 / 慢速 / 快速 / 暂停`**，暂停模式下提供 **`▸ 单步`** 按钮逐手观看 AI 推演。
  - 地图自动用琥珀光圈标出对手 **`刚动`** 地块，触发吸魔时用紫金光圈标出 **`⚡魔源`** 并注明来源建筑，右侧同步汇总可点击定位的「对手刚完成」简报。
- **内置三档离线 AI + 可选大模型托管 + 下一步行动建议**：
  - 纯本地「简单 / 标准 / 困难」AI 毫秒级响应，轮到真人行动时提供可折叠的**行动建议**与「定位此步」一键预填。
  - 支持在「大模型 AI」面板接入任意兼容 OpenAI Chat Completions 的本地（Ollama / vLLM）或云端接口接管困难 AI（密钥仅存浏览器本地，绝不写入存档）。
- **离线程序化音效与桌游背景乐**：基于 Web Audio API 实时合成木质落子、铲土、金币、魔力充能、神庙钟声、建城号角与中世纪酒馆竖琴背景乐，搭配棋子回弹、金色波纹与得分飘字动效。
- **多槽位本地存档管理**：每步自动保存，另提供多槽位「存档管理」（含新局自动备份上一局、导出/导入 `.tmsave.json` 文件与 `TMSAVE1:` 文本存档码）。

---

## 快速开始

### 方式一：单机离线运行（零依赖）
无需安装 Node.js 或任何依赖，克隆或下载仓库后直接用浏览器（Edge / Chrome / Firefox / Safari）打开：
- 仓库根目录 [`index.html`](index.html)，或 [`game/index.html`](game/index.html)

### 方式二：局域网多人联机
仅**房主电脑**需要安装 [Node.js](https://nodejs.org/)（推荐 Node 20+ / 24 LTS，零第三方 npm 运行时依赖）；同局域网来宾只需手机、平板或电脑浏览器：

```bash
# 在仓库根目录启动局域网房间（Windows 也可直接双击 game/启动局域网房间.cmd）
node game/lan/host.cjs
```

- 终端会输出**房主本机地址**与**同网来宾访问地址**。
- 完整联机流程、断线重连一次性恢复码、多桌备份与换电脑接任房主说明请见：
  - [开局与联机说明](work/full-expansion-release-v1/开局与联机说明.md)
  - [详细模块与规则实现说明](game/README.md)

---

## 开发与测试

规则引擎、AI 策略与局域网服务完全使用原生 JavaScript（ES Modules / CommonJS 双兼容 UMD）编写，使用 Node.js 内置测试运行器：

```bash
# 运行全部 Node 单元测试（规则、牌池、40 派系、单人盒、存档兼容、终局估分等）
node --test game/tests/*.test.cjs game/lan/*.test.cjs

# 运行浏览器端到端回归测试（需本地已安装 playwright）
node --test game/tests/desktop-widescreen.browser.cjs

# 重新打包独立桌面发布目录与 ZIP 压缩包（Windows PowerShell）
powershell -ExecutionPolicy Bypass -File work/full-expansion-release-v1/package.ps1
```

---

## 目录结构

```text
├── index.html                          # 静态入口（在线试玩与本地直开跳转）
├── game/
│   ├── index.html                      # 游戏目录入口
│   ├── slices/frontier-v2/             # 全扩桌面版主程序（规则引擎、AI、UI、动效与音效）
│   ├── slices/build-leech-v1/          # 基础教学单步切片
│   ├── src/                            # 六角棋盘 SVG 渲染器与素材目录加载器
│   ├── lan/                            # 零依赖 Node.js 局域网房间、持久化存档库与跨机迁移
│   ├── assets/classic-v1.0.1/          # 208 项原创木制棋具、地貌 SVG、纹章与插画牌面
│   ├── tests/                          # 单元测试、基准对局与 Playwright 浏览器测试套件
│   ├── ART_SOURCES.md                  # 视觉资产来源与字体轮廓说明
│   └── README.md                       # 各扩展模块规则核验与技术细节文档
└── work/
    ├── full-expansion-release-v1/      # 绿色桌面版打包脚本与开局联机说明
    └── atelier-art-v2/                 # 程序化 SVG 棋具与牌面生成脚本
```

---

## 美术来源与非官方声明

- 本项目代码采用 [MIT License](LICENSE) 开源；仓库内包含的全部棋具模型、SVG 地貌、纹章与牌面图形均为独立原创程序化/矢量重绘资产（详见 [`game/ART_SOURCES.md`](game/ART_SOURCES.md)），不包含原版桌游扫描图、官方数字版提取物或受版权保护的规则书 PDF。
- *Terra Mystica*（《神秘大地》）原版桌游由 Jens Drögemüller 与 Helge Ostertag 设计，Feuerland Spiele 出版。本项目为爱好者非商业规则实现与技术研究项目，与原出版商无官方关联或授权关系；如喜欢本作，强烈推荐购买支持实体正版桌游！
