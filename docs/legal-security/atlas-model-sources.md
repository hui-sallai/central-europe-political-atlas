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
