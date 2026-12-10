# 模型工作台：问题、可算范围与本地验收

研究分支以开发包提交 `2cddc47b` 为起点。下表区分重新估计、假设重算和查看已发布结果。描述性比较可以重新计算差值，但计算差值本身不能识别政策或选举的因果影响。界面以相对路径列出，英文在路径前加 `/en`。

| 问题与入口 | 用户实际可做的事 | 数值、验收口径或保留的缺口 |
|---|---|---|
| 更快的增长对应怎样的失业率变化？ `/models/?tab=run&skill=growth-unemployment` | 重估双向固定效应，选择至少八个国家、八年；看系数、区间、样本和带来源的 JSON | 2016–2025 十国 100 个国家年度。GDP 增速相差 1 个百分点，对应失业率年度变化相差 −0.00956 个百分点。国家聚类标准误 0.02911，近似 95% 区间 [−0.07541, 0.05629]。方向不确定。切换为 2017–2025 后下载含 90 行。 |
| 电价改变多少电费？ `/models/?tab=run&skill=electricity-cost` | 在 Eurostat 居民或非居民用量档内，调整国家、年份、电价、年用量和两半年用量分配；看图和下载同一结果 | 德国 2024 年非居民 1,000 MWh、上下半年各半，+20% 时 €281,600→€337,920；改为 +10% 后增加 €28,160。留空用量时只给单价。塞尔维亚同年居民 3,000 kWh、+20% 时增加 €65.70。 |
| 塞尔维亚通胀回升 `/scenarios/?scenario=inflation_resurgence&country=serbia` | 原居民压力指数缺输入；可明确选用 HICP 指数情景，调整月份和同比增幅 | 2026-09 指数 163.81；上年同月 157.22，同比再加 2 个百分点得到 166.9544（2015=100）。没有同月分母则不计算。 |
| 塞尔维亚欧盟资金延迟 `/scenarios/?scenario=eu_funds_delay&country=serbia` | 可查看有年份、单位和来源的 IPA II 指示性分配 | 2020 年 €236.9m。估计现金延迟还缺同一笔对塞支付的到期和实付日期、金额及截止日；成员国口径不适用。 |
| 德国能源涨价 `/scenarios/?scenario=energy_price_shock&country=germany` | 产业依赖原指数缺可比覆盖；可选择上面的德国非居民电费计算。跳转保留已选冲击、消费档和用量 | 电费是特定档位用电支出的算术变化。要回答产业依赖原问题，德国同年必须达到原模型的可比指标权重门槛。 |
| 德国需求放缓 `/scenarios/?scenario=germany_demand_slowdown&country=germany` | 原问题不以德国对自己的出口衡量；可选择德国对某一**外国**目的地的销售额情景，改变年份、目的地及跌幅 | 2025 年对美国销售减少 5%，其他目的地和出口价格固定，德国货物总出口减少约 83.13 亿当年美元（0.46865%）。不估计德国国内总需求弹性。 |
| 原四类情景、居民／财政／外部／产业指数 | 有可比基线时按固定规则重算；冲击到达归一化上限时显示限制。可下载情景并带参数进入对应分析模型 | 四类原情景各 9 国可算，默认 36/40；全部档位合计 504/560 可算。其余 56 组来自上述四个缺口。重算 0 必须复现原基线。 |
| 年度面板、探索面板与滞后 `skill=panel_econometrics` | 在既有准入范围内重估系数，切换国家、年份和解释变量；重新运行后下载 | 2015–2025 双向固定效应、110 个国家年度的通胀与失业项系数分别为 −0.20399、−0.37047；仅国家固定效应时为 +0.02323、+0.05404。独立去均值复算。探索规格按共同样本及日历年滞后比较。 |
| 月度向量自回归 `skill=reduced_form_var` | 估计可用规格的系数，按样本窗、准则和滞后设置核对导出 | 登记规格按原始输入版本、时期和滞后选择准则复算；自选规格使用当前观测。五国正式基准可查系数，正式动态响应和 IRF 的发布资格均为零。 |
| 单国／面板局部投影与货币政策冲击 `local_projections`、`panel_local_projections`、`monetary_policy_identification` | 查看已发布国家、冲击分量、期限、组别和逐期区间；直接查看带日期的 MP/CBI 月值和原序列 | 德国失业率 CBI 冲击的既有单国响应在 h=6 为 +0.26739 个百分点；八国面板 h=0 两组之差为 −0.19536 个百分点，逐期 90% 区间 [−0.34875, −0.04197]。2022-07 已发布 ECB 信息冲击为 +0.06828821 个百分点。 |
| 事件窗口、宏观驱动、贸易网络 `event_window_analysis`、`macro_driver_explorer`、`network_dependency` | 重算事件窗口均值与差值；按条件查看贸易份额、集中度和宏观序列并计算差值，核对单位与下载 | 捷克 2023-10 的 HICP 同比率为 9.5%，同月 HICP 指数为 148.14（2015=100）；匈牙利 2026-07 政策利率月变动 −50 基点。事件与经济观测的时间顺序不能确定事件影响。 |
| 十国经济与区域比较 `/models/?tab=compare`、`/map/` | 选择年度、月度、可比指标、地域、参照时期；查阅图与实际观察 CSV | 重新对照十国 2024 年真实 GDP 增长数据，含德国 −0.5%、奥地利 −0.7%、塞尔维亚 +3.9%。月度指标单列，区域比较保留地理与年份边界。 |
| 政治制度与选举 `/politics/?election=el-de-bt-2002-09-22&compare=el-de-bt-2025-02-23` | 切换选举、制度维度、国家；核对数据来源、经核实政党序列、票份和席位 | 德国 PDS／Die Linke 可比序列的得票份额差为 +4.8 个百分点，下载也保留两次选举日期、相同差值和来源。跨国结果保留各国制度及名单口径，不作胜选预测。 |
| 通胀、贸易、财政、区域四个研究专题 `/workspaces/` | 从专题进入相应的月度 ECB 冲击、贸易伙伴与集中度、增长—失业率重估、区域收敛 | 财政专题保留选定年份，提示实际配对区间；十国估计明确区别于专题单国资料。贸易配置导出与实际观测分开。 |
| 能源、欧盟资金、FDI、产业政策四个研究专题 `/workspaces/` | 从专题进入所选国家电费、资金阶段、FDI 可比期或 FIGARO 行业数据 | 验收包括塞尔维亚电费、捷克 2025 年 RRF 收款占分配额 70.5%、匈牙利与波兰 2017 年内向 FDI 头寸（分别为 207,218.3、203,527 百万欧元）、匈牙利行业 FIGARO 的 24.59% 入口。 |
| 仅登记／受限方法 | 可查方法状态和所需证据；历史 VAR 别名指向现有系数工作台 | SVAR、贝叶斯 VAR、因果政策分析与另行登记的事件研究不产生新估计。实时预测回测仍缺当时可取得的数据版本。 |

## 复算与运行

从此工作树根目录运行，工具版本见 `package.json` 和 `pnpm-lock.yaml`。网页从仓库现有快照按需加载；详细来源、许可、取得与复算步骤见[原两项模型](atlas-model-core.md)、[许可记录](legal-security/atlas-model-sources.md)和[四项缺口的分母、数据与独立复算](atlas-scenario-alternatives.md)。

页面读取开发包中的固定输入。要取得同一版本供本机核对，可以从该提交提取以下两个已准入的运行包。公开数据源可能修订；新下载的上游数据应另行注明版本和日期。德国商品出口使用 UN Comtrade 既有非商业使用范围，页面新提供的 CSV 只含派生情景值及署名。没有添加第三方计算库或模型权重。

```sh
git show 2cddc47b:public/research-data/high_frequency_runtime.json > /tmp/atlas-hicp-input.json
git show 2cddc47b:public/research-data/network_ui_pack.json > /tmp/atlas-trade-input.json
```

```sh
pnpm install --frozen-lockfile
node --test tests/tooling/atlas-*.test.mjs
node scripts/atlas-models/run.mjs growth-unemployment --countries all --from 2016 --to 2025 > /tmp/atlas-growth.json
python3 scripts/atlas-models/check-reference.py --compare /tmp/atlas-growth.json
pnpm build:site --webpack
pnpm exec playwright test --retries=0 model-research-answers atlas-scenario-journeys atlas-model-workbench workspace-model-handoffs analysis-operations method-results-integrity transparent-model-research household-research trade-network event-analysis energy-funding figaro-research fdi-thematic trade-workspace politics-cross-country political-verified-comparison institution-comparison atlas-usability monthly-comparison dynamic-panel-lags exploratory-annual-panel
pnpm var:publication-boundary-validate
pnpm political-source-closure:validate --checkpoint
```

本次独立计算使用 NumPy 2.5.2 和 SciPy 1.18.1；两者只用于开发验算。此前验证过的环境安装命令见原两项模型说明。预览可运行 `node scripts/serve-out.mjs 4418` 后打开 `http://127.0.0.1:4418/models/`。

## 2026-12-08 本地验收记录

- 数值与工具测试 31 项通过。两项替代问题另与原始观测逐项复算，共 4,884 组参数；增长模型使用独立 Python 线性代数实现核对了系数、聚类标准误和区间。
- 静态构建和 TypeScript 检查通过。对同一静态站点在 Chromium 的 1440 桌面和 390 手机视口执行中英文操作。21 个规格文件共 338 项通过，失败、跳过和重试均为 0。补强 VAR 复现及 FDI、FIGARO 目标页的数值断言后，相关 4 项和 8 项分别通过；这些是复验。
- 首次整合检查记录了 25 项失败。修复了输入与网址状态不同步导致的复选框回退，以及自定义 VAR 与登记版本混用的问题；测试还纠正了事件窗口存储精度和控件定位。最终验收保留零重试。
- 四类情景 × 十国，36 个可算组合在每种语言和屏宽都实际进入了对应模型，共 144 次带参数跳转。其余四组验证了原口径的拒算理由与替代计算或证据页。十国比较打开并读取 CSV；两种自研模型下载的 JSON 保留假设、结果、数值单位或样本、观测来源。
- 使用限制与密钥扫描通过。VAR 发布边界 41 项检查通过，允许发布正式动态响应的国家数为 0。未改动正式经济或政治观测、冻结结果、发布检查脚本及截图基线。
- **上线前仍需审阅。** 来源闭合检查会拒绝当前生产名录以外的页面和模型文件。这个状态与开发包交接记录一致，工作分支保留该检查。这里的通过项只代表本地功能验收。
