# OpenClaw 项目交接

更新时间：2026-12-01（Asia/Shanghai）

## 1. 唯一正确的项目仓库

- 本机仓库：`C:\Users\Muton\Documents\ChatGPT\知乎大湾区黑客松\story-diagnosis`
- GitHub：<https://github.com/MTMT0111/yanxuan-adaptation-studio>
- 默认分支：`main`
- 在线体验：<https://mtmt0111.github.io/yanxuan-adaptation-studio/>
- Pages 构建：`.github/workflows/pages.yml`

不要在外层目录 `C:\Users\Muton\Documents\ChatGPT\知乎大湾区黑客松` 提交本项目。外层目录是另一个 Git 仓库，远程地址为 `yanwai-meaningops`；在那里运行 `git push` 会推到错误项目。

Pages 公开入口是站点根地址和页面内的 hash 导航。不要假设 `/diagnosis.html` 一定公开存在；当前该路径返回 404。

## 2. 项目做什么

产品当前定位是面向 IP 编辑和短剧制作团队的故事改编初评工作台：

1. 导入一篇已授权稿件；
2. 按章节、场景和节拍审阅；
3. 每条判断回到具体原文位置；
4. 选出一场值得先试改的戏；
5. 输出采购初评、作者沟通和真人/AIGC 试做条件；
6. 用历史案例做证据回测，不用市场结果反推文本得分。

比赛版首先服务知乎盐言故事，但产品范围不限定为知乎内容。不得爬取、提交或公开盐言付费全文。

## 3. 先读哪些文件

按以下顺序建立上下文：

1. `README.md`：产品主线、页面能力、启动方式和数据边界；
2. `改编开发服务与产品决策.md`：用户、交付物与商业验证；
3. `TEAM_BRIEF.md`：团队协作和当前产品口径；
4. `赛事资源核查.md`：知乎能力、额度和已核查边界；
5. `research/evaluation-model/README.md`：评分模型 v0.2 的权威入口；
6. `research/evaluation-model/评分模型骨架.md`；
7. `research/evaluation-model/评分维度定义.csv`；
8. `research/evaluation-model/锚点_女频重生复仇身份逆转型.md`；
9. `research/evaluation-model/盲评协议.md`；
10. `research/素材库来源.md`、`改编案例研究.md`、`screen-studies.json`：素材和案例证据链。

## 4. 数据与资料在哪里

### 仓库内（可版本控制）

- 评分模型：`research/evaluation-model/`
- 素材来源说明：`research/素材库来源.md`
- 案例总览：`cases.json`、`material-library.json`
- 成片时码研究：`screen-studies.json`、`study-media/`
- 观众研究：`audience-library.json`、`audience-research.md`
- 原著书架元数据：`reference-shelf.json`
- 每日来源线索：`research/daily-sources.json`
- 演示材料：`docs/demo/`
- 可安装工作流：`skills/`

### 本机研究收件箱（不自动发布）

- OpenClaw/Codex 候选资料：`C:\Users\Muton\Desktop\盐选短剧改编研究\_inbox\codex`
- 原评分模型工作目录：`C:\Users\Muton\Desktop\盐选短剧改编研究\_模型`

从本次交接开始，评分模型的 Git 权威版本是仓库内 `research/evaluation-model/`。桌面 `_模型` 仅作为原始交付/备份，不要同时编辑两份。需要更新时直接改仓库内版本。

付费原文、未授权视频、私密截图和本机授权素材不得提交。`local-library/`、`reference-media/`、`dist/`、`.env*` 已被忽略或应保持本机使用。

## 5. 主要代码入口

- 首页：`index.html`
- 工作台页面：`diagnosis.html`
- 主交互：`diagnosis.js`
- 本机服务：`server.mjs`
- 文本解析：`manuscript.mjs`
- 结构分析：`analysis.mjs`
- 章节审阅：`chapter-review.mjs`、`chapter-review-panel.js`
- 深度审阅与校验：`review-file.mjs`、`review-transfer.js`
- 项目库：`project-store.js`、`project-library.js`
- 采购与作者协作：`cooperation.js`
- 素材库：`material-library.json`、`material-library.js`
- 页面构建：`scripts/build-pages.mjs`

## 6. 当前评分模型口径

- 文本分 `S_text`：钩子、冲突推进、情绪兑现、人物与关系、影像外化能力，v0.2 暂时等权 `0.20`；
- 制作可行性 `F`：独立于文本分；
- `E_text`：决定当前稿件能否可靠评审；
- `E_market`：只决定历史案例能否进入回测；
- 采购输出：建议进入试改 / 建议补强后复审 / 建议暂缓开发；
- 作者输出：改编优势明确 / 关键环节待优化 / 当前版本暂不建议推进改编；
- 少于 20 个同品类样本时不显示百分位；
- 不输出爆款概率、预期分账或未经验证的成功率；
- 所有评分必须带原文位置、摘录和理由，无法定位的评分无效。

## 7. 当前下一步

优先级从高到低：

1. 审阅并完善 `锚点_女频重生复仇身份逆转型.md`，检查维度排重、边界情况和伪命中；
2. 把 v0.2 模型接入网页结果结构，但保持“研究版”标识，不能把假设阈值写成产品事实；
3. 准备两篇同品类、同权限、同长度的授权文本，去标识后做锚点试测；
4. 两篇文本只检查逐项一致率，不计算 ICC；同品类至少 10 篇后再计算正式评分者一致性；
5. 市场数据只能在分数锁定后揭盲并用于回测，不能倒调文本分；
6. 后续再扩甜宠、悬疑、现实题材锚点。

## 8. 本地运行与验证

需要 Node.js 22 或更高版本。

```powershell
cd "C:\Users\Muton\Documents\ChatGPT\知乎大湾区黑客松\story-diagnosis"
npm ci
npm test
npm start
```

本机默认地址：<http://127.0.0.1:4175/>

构建 Pages 静态产物：

```powershell
node scripts/build-pages.mjs --output dist/pages
```

提交前至少运行 `npm test`。涉及页面时还要检查：导入稿件、章节审阅、项目保存恢复、采购提案、中文/英文、日间/夜间和窄屏布局。

## 9. Git 协作方式

本机当前通过 GitHub 账号 `MTMT0111` 登录，但任何令牌都不得复制到文档、聊天或仓库。

推荐每项工作使用独立分支：

```powershell
cd "C:\Users\Muton\Documents\ChatGPT\知乎大湾区黑客松\story-diagnosis"
git fetch origin
git switch main
git pull --ff-only origin main
git switch -c openclaw/<简短任务名>

# 修改并验证
npm test
git status --short
git add <明确文件>
git commit -m "<清楚描述本次变化>"
git push -u origin openclaw/<简短任务名>
```

不要使用 `git add .`，不要提交 `output/`、本机素材、密钥或无关文件。若需要直接推送 `main`，必须先确认远端没有新提交并完成测试；优先通过分支和 Pull Request 交接。

当前可见的 GitHub 协作者为 `chnoorlee`、`slashzyc`、`fioluuuna` 和仓库所有者 `MTMT0111`。如果 OpenClaw 在同一台机器上运行，可使用现有本机 Git 登录；如果在另一环境运行，必须用它自己的 GitHub 账号获得仓库写权限，不能共享现有令牌。

## 10. 完成一项任务时必须报告

1. 修改了哪些文件；
2. 为什么修改；
3. 运行了哪些测试及结果；
4. 提交哈希和分支；
5. 是否已经推送；
6. Pages 是否完成部署；
7. 哪些结论仍是研究假设或待核证据。

