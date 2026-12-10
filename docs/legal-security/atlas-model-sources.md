# Atlas 研究模型的来源和许可

核对日期：2026-12-08。包括本版电价情景、增长—失业率回归和登记 VAR 的复算。

电价来自 Eurostat 的[居民表 nrg_pc_204](https://doi.org/10.2908/NRG_PC_204)和[非居民表 nrg_pc_205](https://doi.org/10.2908/NRG_PC_205)。2026 年 12 月 8 日访问两表，核对本版十国 2023–2024 年的 80 个半年值。用电分配、价格变动和支出换算由 Atlas 完成；Eurostat 对这些计算及其解释不承担责任。[Eurostat 再利用及引用条件](https://ec.europa.eu/eurostat/help/copyright-notice)

回归输入来自世界银行《世界发展指标》。GDP 增速来源包括各国统计机构或央行、OECD 国民账户和世界银行工作人员估计。失业率来自国际劳工组织 ILOSTAT 的 ILOEST。两个指标页均列明 CC BY 4.0。Atlas 对齐国家与年份、计算失业率差分并估计回归。这里的许可适用于指明的输入数据。仓库对世界银行原始数据包再分发另有规定。[GDP 指标](https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG) · [失业率指标](https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [世界银行数据条款](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets) · [ILO 数据条款](https://www.ilo.org/rights-and-permissions)

两项规格由 Atlas 实现，增长与失业率模型复用项目已有的面板引擎。奥肯关系的研究文献与本项目的回归设定见[模型说明](../atlas-model-core.md)。独立复算通过本地安装的 NumPy 2.3.5 和 SciPy 1.17.0 调用数值计算接口，补丁只分发 Atlas 的复算脚本。若以后随产品分发上游源码、二进制或科学计算环境，需随相应发行物保留其版权声明、许可条件和免责条款，核对随包组件的许可。[NumPy 许可](https://numpy.org/doc/2.3/license.html) · [SciPy 1.17.0 许可](https://github.com/scipy/scipy/blob/v1.17.0/LICENSE.txt) · [SciPy 随包组件](https://github.com/scipy/scipy/blob/v1.17.0/LICENSES_bundled.txt)

今后遇到计算难点，先定位公式、数据或数值实现的问题，再决定是否引入外部实现。对准备接入的具体版本，留存上游链接、许可证、所取文件和计划用途。分别核对执行、修改、网站使用与提供下载的权利。引入预训练模型时还要查权重、附带数据及 API 条款。缺少相应用途授权时，选用条款清楚的替代件，或基于公开方法独立实现并注明文献。Atlas 自身代码的分发沿用项目既有权利安排。

## VAR 登记估计的原始观测版本

网站以研究包中已有的 `macro-dynamics/var_model_registry.json` 为准复算登记系数。该登记表生成于 2026 年 9 月 3 日，含五个正式结果和五个探索性结果。`/var-registered-inputs.json` 从每次估计的溯源记录提取原始观测，同时保留差分所需的上月值。Atlas 对这些输入执行变换与估计。Eurostat 对 Atlas 的计算和解释不承担责任。

2026 年 12 月 8 日，按观测 ID 将十次估计所用的 3,029 个不同数值与仓库修订 `db51762b` 中 2026 年 8 月 22 日的月度观测逐一核对，全部相同。10 月 19 日的观测版本中有 232 个值不同。登记估计使用 8 月版本，自定义规格使用当前观测。涉及的七个国家为奥地利、捷克、德国、匈牙利、波兰、罗马尼亚和斯洛文尼亚。

来源为 Eurostat。HICP 指数保留 2015 = 100（I15），HICP 同比率保留月度同比百分比（RCH_A）。另两项输入为月度工业生产和月度失业率。上述欧盟成员国的汇总统计适用 Eurostat 注明来源的再利用条件。2026 年 12 月 8 日核对原数据字典与再利用说明。[HICP 月度表](https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table) · [工业生产月度表](https://ec.europa.eu/eurostat/databrowser/view/sts_inpr_m/default/table) · [失业率月度表](https://ec.europa.eu/eurostat/databrowser/view/une_rt_m/default/table) · [Eurostat 再利用说明](https://ec.europa.eu/eurostat/help/copyright-notice)

## 统一研究工作区的端点与下载

2026 年 12 月 10 日核对了下列发布方条款、三个静态端点和工作区下载。以下范围限于已收录的指标、国家、版本与用途。研究模型的生产准入和文件登记仍由来源闭合检查决定。

| 端点或操作 | 实际提供的内容 | 复用范围和随附说明 |
| --- | --- | --- |
| `/atlas-model-data/electricity-cost.json` 和电费 JSON | 40 条国家、年份和用户档位记录，保留 80 个半年原价及各自查询链接。下载只引用选定电价表。 | Eurostat 允许注明来源的统计数据复用。提供表 DOI、核对日期、条款、Atlas 加权与情景计算说明和免责提示。 |
| `/atlas-model-data/growth-unemployment.json` 和回归 JSON | 2015–2025 年 10 国、2 项共 220 条标准化观测。2015 年失业率用于构造 2016 年差分。下载保留入样点、参数和来源 URL。 | WDI 两个指标页各自标明 CC BY 4.0。随附 The World Bank、World Development Indicators、各指标数据提供方、许可、下游条款和 Atlas 处理说明。仅提供项目筛选、对齐的字段，原 API 响应包的再分发仍按登记排除。 |
| `/var-registered-inputs.json` 和系数 JSON | 10 组登记输入，去重后 3,029 个观测标识。各组保留原始元组和样本期，下载按实际变量列出所用表。 | Eurostat 同一复用规则适用于各表。输入来源和 Atlas 转换说明随组提供。既有估计、系数准入和正式动态响应限制继续适用。 |
| 塞尔维亚 HICP 与工业电价情景 CSV | HICP 保留当月和上年同月指数、条件变动及观测 ID。工业情景保留逐项输入来源与调整值。 | Eurostat 行注明来源、条款和 Atlas 计算责任。涉及对德出口依赖时，UN Comtrade 输入为已经计算的份额。 |
| 德国出口情景 CSV | 以已报告世界总额为基数的指数、伙伴份额、条件变化额和百分比。 | 保留联合国统计司署名、来源 URL 和 Atlas 计算声明。沿用项目非商业研究范围，原始双边金额逐项下载和批量接口均在范围外。 |
| 德国选举问题 CSV | 原始官方序列及结果 URL、原发布份额、Atlas 计算的届间差值与席位占比。 | 附 Die Bundeswahlleiterin, Wiesbaden 及更改说明。按每届核验的发布方条件处理。 |
| 塞尔维亚 IPA II 年度查询 | 欧盟委员会 C(2018) 5064 附件 1 的指示性分配额。 | 保留文件标题、机构和原文链接，直接查阅已有分配记录。 |
| 事件窗口 JSON | 原始月值、缺月、观测 ID、窗口均值和变化。 | 根据实际入选 ID 提取 Eurostat 表名或宏观驱动的发布方和原链接。仅附相应发布方的署名、条件和 Atlas 的处理说明。 |
| 面板局部投影 JSON 与既有单国局部投影 CSV | Atlas 响应估计、区间、样本诊断和可选拟合结果。 | JK 冲击沿用既有已发布结果路径。下载不提供原始 ECB 事件观测、作者附件或冲击输入文件。 |

### 条款与证据

- 事件窗口可手动选取 BIS 利率或汇率，以及世界银行 Pink Sheet 商品价格。BIS 结果随附来源和非官方翻译说明。Pink Sheet 仅使用准入的标准化观测，保留世界银行条款和对应来源链接，第三方权利限制继续有效。此处未授权转发原始工作簿。[BIS 统计复用条款](https://www.bis.org/about/legal/permitted-use-statistics) · [世界银行数据条款](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets)

- Eurostat 的统计数据条款要求注明来源，变换时标明处理及 Eurostat 免责。申请入盟国家也列入相应地理范围，单项第三方特别声明优先。塞尔维亚指数采用 Eurostat 发布的 HICP。[统计数据复用与引用](https://ec.europa.eu/eurostat/help/copyright-notice) · [HICP 口径](../../src/data/high-frequency/hicp_migration_manifest.json)
- 世界银行要求列明数据集和已知供应方，并将署名条件传递给下游。GDP 提供方包括各国统计机构、央行、OECD 及世界银行。失业率来自 ILOSTAT 的 ILOEST 模型估计。两个指标页与下游条款链接见上文。仓库登记中的 `src-worldbank` 限制适用于原始数据包。[数据权利登记](source_rights_registry.json)
- UN Comtrade 对经实质计算的指标及分析允许免分发费再利用。这里保留原有非商业使用限制及对原始数据再分发的约束。[联合国统计司分发规则](https://uncomtrade.org/docs/re-dissemination-of-data/) · [情景口径与复算](../atlas-scenario-alternatives.md)
- 德国联邦选举机构要求注明出版者并披露摘取与改算。欧盟委员会对自行持有权利的内容一般采用 CC BY 4.0，具体文件另有规定时以文件为准。[德国官方署名条款](https://www.bundeswahlleiterin.de/info/impressum.html) · [逐届权利核对](../political-data/germany_source_licence_review.json) · [欧盟委员会法律声明](https://commission.europa.eu/legal-notice_en) · [IPA II 原始记录](../../public/research-data/eu_funding_observations.json)

用 Node 24 在仓库根目录执行 `node --test tests/tooling/atlas-model-attribution.test.mjs tests/tooling/atlas-model-runner.test.mjs tests/tooling/political-series-comparison.test.mjs`，核对端点归属、模型复算和官方序列比较。
