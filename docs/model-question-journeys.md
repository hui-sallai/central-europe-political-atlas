# 从研究问题到结果

中文的 `/workspaces/`、`/models/`、`/scenarios/` 和对应的 `/en/` 路径共用问题选择器。选择问题后，可以先看到方法和可改参数，再进入已有工作台。下表区分重新估计、调整假设和查阅历史记录。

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

### 2026 年 12 月 8 日本地记录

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
