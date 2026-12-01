# Agent 工作流与文件所有权

更新时间：2026-12-01（Asia/Shanghai）

本文件用于协调 Gemini/German、OpenClaw、Codex 和其他 Agent。`AGENT_HANDOFF.md` 说明项目边界；本文件说明当前由谁做什么、可以改哪些文件、如何验收和按什么顺序合并。

## 1. 当前组织方式

| 角色 | 当前职责 | 不做什么 |
|---|---|---|
| Codex（协调） | 拆任务、冻结接口、审阅证据、决定合并顺序、验收部署 | 不与执行 Agent 同时修改其文件 |
| Gemini/German（工作流 A） | 修正 v0.2 评分规范、跨文件一致性和盲评协议 | 不改网页、服务端和构建脚本 |
| OpenClaw（工作流 B） | 建立研究版评分结果的独立展示组件与演示页 | 不定义评分公式、不改模型研究文件、不接入主工作台 |

两个执行 Agent 必须使用独立分支，禁止直接推送 `main`。未经协调者验收，不互相合并对方分支。

## 2. 工作流 A：评分规范冻结

负责人：Gemini/German  
分支：`agent/refine-v02-rubric`

### 目标

把 v0.2 从“基本合理的文档”修成内部无矛盾、能够交给两名评审独立执行的规范。

### 允许修改

- `research/evaluation-model/锚点_女频重生复仇身份逆转型.md`
- `research/evaluation-model/盲评协议.md`
- 如确有术语同步需要，可最小修改：
  - `research/evaluation-model/评分模型骨架.md`
  - `research/evaluation-model/评分维度定义.csv`
  - `research/evaluation-model/README.md`

### 禁止修改

- `diagnosis.html`、`diagnosis.js`、`diagnosis.css`
- `interface-copy.js`
- `scripts/build-pages.mjs`
- 任意服务端、项目库或采购提案代码
- 案例市场表现数值和素材库

### 必须解决

1. `S_text` 必须先计算五个维度的子项均分，再对五个维度等权 `0.20`；不得把 11 个子项直接相加后除以 55。
2. “无法定位/信息不足”使用 `NA`，不能当成低质量的 `0 分`。有效评分保持 `1–5`；覆盖不足时输出“局部可评”或“不出总分”。
3. HOOK 的正式评分窗口统一为前 300 字；前 500 字只能作为补充结构观察，不能混入同一评分规则。
4. 缺失某个结构节点不自动等于 1 分；必须区分“文本确实没有”和“当前材料不足以判断”。
5. 修正错字、排重、边界和伪命中说明。
6. 盲评示例改用 `样本 A / 样本 B`，不得暗示《执笔》与《二嫁上上签》已经具备可比文本或可入回测。
7. 不新增正式阈值、爆款概率或不足 20 个同类样本时的百分位结论。

### 验收

- 给出公式演算示例，证明子项数量不同不会改变五维权重；
- 任一 `NA` 不被计算为低分；
- 全文搜索不再出现相互冲突的 300/500 字评分口径；
- `npm.cmd test` 55 项基线测试全部通过；
- 提交仅包含上述允许文件；
- 推送分支并发起 PR，不合并。

## 3. 工作流 B：研究版结果展示组件

负责人：OpenClaw  
分支：`agent/evaluation-v02-view`

### 目标

先完成一个与主工作台解耦的研究版结果展示组件，让团队能审阅信息层级和交互；暂时不把它接入真实评分流程，避免模型规范尚未冻结时反复改主页面。

### 允许新增或修改

- 新增 `evaluation-v02-view.mjs`
- 新增 `evaluation-v02-view.test.mjs`
- 新增 `evaluation-panel.js`
- 新增 `evaluation-panel.css`
- 新增 `evaluation-demo.html`
- 最小修改 `scripts/build-pages.mjs`，仅把演示页和组件加入 Pages 构建清单
- 如需演示文案，可新增 `docs/demo/evaluation-v02-fixture.json`

### 禁止修改

- `research/evaluation-model/**`
- `diagnosis.html`、`diagnosis.js`、`diagnosis.css`
- `analysis.mjs`、`chapter-review.mjs`、`review-file.mjs`
- 真实案例市场结论、采购记录和素材库
- `README.md`、`AGENT_HANDOFF.md`、本文件

### 固定输入契约

组件只接收已计算好的展示对象，不自己打分：

```js
{
  version: "v0.2-research",
  audience: "buyer" | "author",
  evidenceStatus: "complete" | "partial" | "insufficient",
  decision: "pilot" | "revise" | "hold",
  dimensions: [
    {
      id: "hook",
      label: "钩子",
      score: 1 | 2 | 3 | 4 | 5 | null,
      evidence: [{ chapter, paragraph, quote, reason }]
    }
  ],
  feasibility: {
    scenePressure,
    castPressure,
    actionVfxPressure,
    periodCostumePressure
  },
  formats: [
    { id, label, roundedScore, grade, reasons, risks }
  ],
  limitations: []
}
```

`score: null` 表示不可评，不能显示成 0 分。组件不得自行计算百分位、爆款概率或市场成功率。

### 展示要求

1. 明确显示“研究版 v0.2”，不能伪装成已验证模型；
2. 采购端与作者端切换只改变措辞，不改变底层状态；
3. 五维分数逐项附原文位置、短摘录和理由；
4. `E_text` 用“完整可评 / 局部可评 / 信息不足”徽标表达；
5. 制作可行性与文本潜力分开展示；
6. 形态推荐显示真人竖屏、2D AI 漫剧、3D 动画的排序、依据和风险；
7. 分数向用户端按 5 分档取整，不显示虚假精确度；
8. 演示只使用项目原创稿《末场放映》或虚构 fixture，不使用盐言付费全文；
9. 支持中文/英文、日间/夜间、桌面 1440px 和移动端 390px；
10. 页面中的每个按钮必须有实际作用，不增加装饰性假按钮。

### 验收

- 新增纯函数测试覆盖 `null` 分数、证据缺失、双受众措辞和格式排序；
- `npm.cmd test` 全部通过；
- 构建到一个新的空目录成功；
- 提供桌面和移动端截图；
- 提交仅包含允许文件；
- 推送分支并发起 PR，不合并。

## 4. 合并与后续顺序

1. Codex 先审阅工作流 A；通过后合并评分规范 PR。
2. Codex 再审阅工作流 B；确认没有自行发明评分规则后合并展示组件 PR。
3. 两项都合并后，才创建工作流 C：把组件接入 `diagnosis.html/js` 和续审/导出结构。
4. 工作流 C 只能由一个 Agent 独占 `diagnosis.*`，不得由两个 Agent 并行修改。
5. 接入后再做两篇同权限文本的锚点试测；没有合规文本时保持阻塞，不用不完整案例凑数。

## 5. Agent 提交格式

每个 PR 必须写明：

- 任务目标；
- 修改文件清单；
- 明确未修改的范围；
- 测试命令和结果；
- 页面截图或公式演算证据；
- 仍未解决的问题；
- 确认未提交密钥、付费全文、未授权视频和 `output/`。
