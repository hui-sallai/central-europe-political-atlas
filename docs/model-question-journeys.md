# 从研究问题到结果

中文的 `/workspaces/`、`/models/`、`/scenarios/` 和对应的 `/en/` 路径共用问题选择器。选中问题后直接打开已有工作台，定位到参数与实际结果。电价、出口和物价假设可直接调整；回归更换样本后点击“估计”重新计算。下表区分重新估计、调整假设和查阅历史记录。

| 研究问题 | 方法 | 可调输入 | 如何理解结果 |
| --- | --- | --- | --- |
| 经济增长较快的年份，失业率通常怎样变化？ | 国家与年份固定效应回归 | 国家样本、起止年份 | 系数表示实际 GDP 增速相差 1 个百分点对应的失业率年度变化差异。十国 2016–2025 年的系数约为 −0.010，近似 95% 区间跨过零，方向不确定。 |
| 电价调整时，用电量相同的用户一年多付或少付多少钱？ | 按消费档、含税半年电价和用电量计算支出 | 国家、年份、用户类型、调价幅度、年用电量和上下半年分布 | 德国 2024 年非居民年用电 1,000 MWh、上下半年各半，若涨价 20%，全年多付 56,320 欧元。用电量留空时输出单价。 |
| 所选外国市场购买的德国货物减少，德国总出口额会怎样变化？ | 同一报告年度的目的地货物出口额乘以假设降幅，再与德国对世界的出口总额比较 | 年份、外国市场、该市场购买额降幅 | 题目与结果显示所选市场。假设其余目的地的销售和出口价格固定，2025 年美国购买额减少 5% 会使德国货物总出口减少约 0.469%。 |
| 塞尔维亚同比通胀再高若干个百分点，当月物价指数会是多少？ | 从上年同月 HICP 指数和调整后的指数隐含同比率换算 | 月份、同比增幅（百分点） | 2026 年 9 月同比增幅再高 2 个百分点，指数由 163.81 升至 166.9544（2015=100）。缺少可比的上年同月值时无法换算。 |
| 工业电价上涨时，产业依赖指数会变多少？ | 保留既有指标权重、标准化范围和合格年份，按变动后的价格重算 0–100 分指数 | 国家、工业电价涨幅 | 分差表示固定规则对假设的敏感度。德国的原指数缺少足够权重的可比指标，可另选非居民电费计算。 |
| 查看入盟前援助分配额 | 查阅欧盟委员会塞尔维亚 IPA II 指示性分配记录 | 分配年份 | 2020 年为 2.369 亿欧元。要判断款项迟付多久，还需逐笔到期与实付日期及金额。 |
| 两届德国联邦选举之间，各党的第二票得票率怎样变化？ | 以官方身份序列匹配名单，对两届均已公布的得票率计算百分点差 | 基准届次、比较届次 | 2002 与 2025 年间，9 个可比序列中 3 个上升、4 个下降、2 个按公布精度持平。只在一届出现的序列保留其缺口。 |

## 来源与复算

电价、增长与失业、塞尔维亚 HICP 和德国出口均复用仓库快照与既有计算实现。用以下命令从仓库根目录复现代表性数值。原始数据的版本、分母、权利范围以及 Python 独立验算步骤见[模型来源与许可](legal-security/atlas-model-sources.md)、[增长和电价规格](atlas-model-core.md)、[情景定义与独立复算](atlas-scenario-alternatives.md)。

```sh
node scripts/atlas-models/run.mjs growth-unemployment --countries all --from 2016 --to 2025
node scripts/atlas-models/run.mjs electricity-cost --country germany --year 2024 --sector non_household --kwh 1000000 --first-half-share 0.5 --shock 20
node scripts/atlas-models/run.mjs german-export-exposure --year 2025 --partner usa --shock=-5
node scripts/atlas-models/run.mjs serbia-hicp-index --month 2026-09 --shock 2
node --test tests/tooling/atlas-scenario-journeys.test.mjs tests/tooling/atlas-scenario-alternatives.test.mjs
```

塞尔维亚拨款使用委员会 IPA II 战略文件，德国的第二票比较使用联邦选举机构已核实的政党身份序列及当届公布的结果。原始出处、再使用条件与统计归属分别见[资金资料和取得方法](research-energy-funding/README.md)、[既有数据权利登记](legal-security/source_rights_registry.json)、[德国官方身份映射](political-data/germany_official_series_links.json)及[德国选举来源与许可](political-data/germany_source_licence_review.json)。

## 本地页面验收

安装锁定依赖，构建静态站点，再运行聚焦于问题选择、参数传递、图表与结果的双语桌面/手机用例。

```sh
pnpm install --frozen-lockfile
pnpm build:site --webpack
pnpm exec playwright test --workers=4 --retries=0 research-question-entry scenario-question-answers \
  question-election-result atlas-model-workbench model-research-answers atlas-scenario-journeys \
  workspace-model-handoffs political-verified-comparison energy-funding monthly-comparison
```

此前 338 项浏览器验收对应的提交、范围和报告校验值见[原验收溯源](model-workbench-acceptance-provenance.md)。

### 2026 年 12 月 8 日首次问题入口的本地记录（提交 5633f8bd）

在仓库的静态服务上，最终界面通过以上 10 个规格文件的 120 项检查，桌面与手机各 60 项，含中文和英文。失败、跳过和重试均为 0。原始 Playwright 报告 `accepted-ui.json` 的 SHA-256 为 `cdbc94b33aa7d306fa573b5fc9dcab4836432c0d39cce3220281adf98e247ad1`。

较早的两次执行分别为 87/120 和 108/120。复现后修正了比较页切回模型时遗失调价幅度的问题，以及新增测试对交互图和届次选择器的定位。终验实测：塞尔维亚同一 2024 年居民用量按 +10% 计算增加 €32.85，德国 2024 年非居民 1,000 MWh 按 +35% 计算增加 €98,560。切换国家、市场和报告期后分别核对结果和图表。

31 项模型与情景工具测试、22 个改动脚本文件的 ESLint、双语界面检查和 108 路由静态构建通过。法律与隐私扫描通过。VAR 发布边界 41 项检查通过。生产来源闭合检查仍拦截研究分支的新页面和模型文件；本次审阅包保留该检查。

审阅包包含 `research/codex-model-workbench-acceptance` 和 `research/codex-model-question-journeys`。在已有共同基线 `e663b8beb0c65877ab06b3b59b9649fe1b608c35` 的 Atlas 仓库内，可用下列命令核对并读取两个分支：

```sh
git bundle verify ./atlas-model-question-review.bundle
git bundle list-heads ./atlas-model-question-review.bundle
git fetch ./atlas-model-question-review.bundle 'refs/heads/research/*:refs/remotes/atlas-review/research/*'
git log --oneline atlas-review/research/codex-model-workbench-acceptance..atlas-review/research/codex-model-question-journeys
```

## 七个问题直达结果的验收

本轮基线为 `5633f8bd081ac7240726324369e1a40f2c2c7953`。改动前，在三个入口选择问题，仅显示方法与“打开”链接；电费还要在目标工作台调整或确认。现在从研究、分析和情景任一入口选择问题，会定位到同一份表单。可在本地静态站点访问以下路径，英文版加 `/en` 前缀。

| 操作 | 可复现结果 |
| --- | --- |
| 打开 `/workspaces/energy_dependency_transition/?country=germany` 的电费链接；选择 2024 年、非居民、1,000 MWh、上半年占 50%，调价 +35% | 全年支出从 €281,600 增至 €380,160，差 €98,560。去比较页再回选电费，可以恢复计算参数、图表与 JSON。 |
| 增长回归保留完整十国样本，将 2016–2025 改为 2017–2025 并估计 | 样本由 100 变为 90 个国家年度。系数由 −0.009563 变为 −0.023406，近似 95% 区间分别为 [−0.075413, 0.056287] 和 [−0.102906, 0.056093]。两段历史样本均不足以确定关联方向。单国专题会标明来源国，并单列参与估计的国家。 |
| 查看塞尔维亚入盟前援助，选 2019 年 | IPA II 计划分配额为 2.294 亿欧元。年份选择、图中选点与官方来源相对应。 |
| 比较德国 2002 与 2025 年联邦选举，再把比较届次改为 2021 年 | 同时有官方第二票份额的政党序列从 9 个变为 10 个。图、份额差值和已有 CSV 使用同一对届次。 |

电费与回归的命令行复算、数据许可和方法见上节。验收使用 Node 24、锁定的 pnpm 依赖及仓库的静态服务。以下命令使用项目原有的桌面和手机 Chromium 配置。

```sh
pnpm build:site --webpack
pnpm exec playwright test --workers=4 --retries=0 research-question-entry scenario-question-answers \
  question-election-result atlas-model-workbench model-research-answers atlas-scenario-journeys \
  workspace-model-handoffs political-verified-comparison energy-funding monthly-comparison \
  exploratory-annual-panel comparison-upgrade
node --test tests/tooling/atlas-*.test.mjs
pnpm ui-language:qa
pnpm var:publication-boundary-validate
```

最终候选在桌面（1440 像素）与手机（390 像素）各通过 123 项浏览器检查，共 246/246，失败、跳过和重试均为 0。其中特定问题入口的 84 条路径覆盖三种入口、七个问题、两种语言及两种视口，检查了首屏的主要结果、改参后的图表和已有下载。调试时发现比较页延迟写入网址会覆盖后退恢复的电费参数；修正后，比较、回选、刷新与连续后退均纳入回归。最终 Playwright 报告 `final-ui.json` 的 SHA-256 为 `65e79b96ae7f15f4bad4ef65d37545bee1a5ec9018725e4bfaf762ee57e9c1df`。

31 项工具测试、双语文案检查、108 条路由的静态构建和 VAR 发布边界的 41 项检查均通过。法律与隐私检查通过。生产来源闭合检查仍要求单独登记受保护的模型与展示文件；本记录用于本地分支评审。

## 研究、分析和情景页的本地视觉验收

起点为 `6845fb07eb72030450db51810feab2ed0caf9d2b`，该提交保留上一轮 246 项浏览器检查。对照画面使用相同地址、选择和滚动位置，在 1440 × 900 和 390 × 844 下分别打开中文和英文页面。

| 页面 | 实际验收 |
| --- | --- |
| 研究首页 | 一个选择器直达七个问题；八个专题及原有研究案例链接可访问。 |
| 区域发展 | 选择匈牙利、2016–2025，20 个区域有可比数据的年份为 2018–2020，Williamson 指数由 0.512 变为 0.525。单年图只标对应年份，缺少可比数据时明确提示。 |
| 贸易网络 | 匈牙利 2022 年出口伙伴 HHI 为 0.0874，最大目的地德国占有效伙伴出口额的 25.22%。变更指标及进出口方向后，核对指标定义、趋势图与 CSV。 |
| 情景 | 波兰工业电价上调 30% 时，产业依赖得分从 41.5 变为 45.3（满分 100）。键盘可展开默认收起的计算记录，表内电价从 0.2573 变为约 0.334 欧元/kWh。 |

最终定向浏览器验收 284 项，另有 2 项研究首页标题回归。桌面和手机各通过 143 项，均无失败、跳过和重试。改动前实测发现英文手机情景页控件超出视口，修正后四个页面的双语布局、筛选器与图表位置检查均通过。静态构建生成 108 条路由，31 项工具测试和 41 项 VAR 发布边界检查通过。对照截图独立保存，既有发布截图基线与阈值保留。
