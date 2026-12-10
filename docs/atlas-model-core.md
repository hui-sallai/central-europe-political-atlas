# Atlas 计算模型开发版

从仓库根目录运行。Node 24.22.3 已验证。命令行计算只使用 Node 自带模块和仓库快照。可用 `pnpm models:run` 代替 `node scripts/atlas-models/run.mjs`。本开发版提供命令行和中英文分析工作台。

```bash
node scripts/atlas-models/run.mjs list
node scripts/atlas-models/run.mjs electricity-cost --country serbia --year 2024 \
  --sector household --kwh 3000 --shock 20
node scripts/atlas-models/run.mjs growth-unemployment --countries all \
  --from 2016 --to 2025 > growth-result.json
```

## 塞尔维亚电价变化 20%，一年多付多少欧元？

选择国家、年份、居民或非居民用户，输入含税终端电价变动百分比。输入年用电量后，模型另算全年支出。只有单位价格时，输出以欧元/kWh 和欧元/MWh 表示。全年用电量的默认分配为上下半年各半，`--first-half-share 0.65` 表示全年 65% 的用电发生在上半年。价格下调可输入 `--shock=-20`。

输入来自 Eurostat 的两个半年价。居民 DC 档适用于每年 2,500 至不到 5,000 kWh，非居民 IC 档适用于 500,000 至不到 2,000,000 kWh。两档都使用含各项税费的终端单价。非居民支出按含税金额计算，企业抵扣增值税后的净成本需要另外的税务口径。令 `w` 为上半年用电占比，`s` 为价格变化比例，`Q` 为全年用电量，则基线单价为 `w × P₁ + (1−w) × P₂`，支出差额为 `Q × 基线单价 × s`。两个半年使用同一变动比例。用户如调整半年占比，结果按新占比重算。覆盖十国的 2023、2024 年，共 40 条年度档位价格记录。

| 塞尔维亚 2024 年，均分上下半年用电 | 上半年 / 下半年单价（欧元/kWh） | 基线年支出 | 涨价 20% 后 | 差额 |
|---|---|---:|---:|---:|
| 居民，3,000 kWh | 0.1082 / 0.1108 | €328.50 | €394.20 | +€65.70 |
| 非居民，1,000,000 kWh | 0.1835 / 0.1593 | €171,400 | €205,680 | +€34,280 |

单价是该用电档次的全国平均水平。年用电量和价格变化是用户假设，实际账单取决于合约、用电时段和收费结构。结果的适用范围是用电量固定时的直接支出。通胀、需求调整和工业产出的响应需要各自的模型与数据。

下载官方居民电价快照用于核对。文件中的 `value` 与 `dimension.time.category.index` 配合使用。非居民数据用 `nrg_pc_205` 并把 `nrg_cons` 改为 `MWH500-1999`。

```bash
curl --fail --show-error --location --get \
  'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/nrg_pc_204' \
  --data 'geo=RS&freq=S&siec=E7000&nrg_cons=KWH2500-4999&unit=KWH&tax=I_TAX&currency=EUR&sinceTimePeriod=2024-S1&untilTimePeriod=2024-S2' \
  --output serbia-household-2024.json
```

[Eurostat 电价口径](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Electricity_price_statistics) · [OECD 对塞尔维亚上半年居民电价的交叉引用](https://www.oecd.org/en/publications/2025/05/energy-prices-and-subsidies-in-the-western-balkans_41eed42b/full-report/energy-prices-and-subsidies-in-serbia_21f25a2f.html)

## 经济增长较快的年份，失业率通常怎样变化？

使用实际 GDP 年增速与相邻年度失业率之差。回归式为 `Δuᵢₜ = αᵢ + λₜ + βgᵢₜ + εᵢₜ`。国家固定效应允许各国失业率的平均年度变化不同，年份固定效应吸收十国同年的共同波动。所有完整国家年度权重相等，估计一个共同斜率。此规格依据奥肯关系的一阶差分形式设计，采用世界银行公布的实际 GDP 年增长率及 ILO 模型估计失业率。

2016–2025 年有 100 个完整的国家年度。2015 年失业率用于求 2016 年的差。GDP 增速高 1 个百分点，失业率年度变化的点估计相差 −0.00956 个百分点。按国家聚类的 CR1 标准误为 0.02911，采用 9 个自由度的 t 分布得到近似 95% 区间 [−0.07541, +0.05629]。逐一剔除国家后的点估计在 −0.03871 至 +0.00602 之间。这个样本对关系的方向给不出清晰判断。用户可选择国家和年份，原有面板引擎要求样本覆盖至少 8 国、8 年。缺失年份不跨年作差，定义不同或失业率两期修订日期不同的观测剔除。

[世界银行 GDP 增速](https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG) · [世界银行失业率定义](https://databank.worldbank.org/metadataglossary/world-development-indicators/series/SL.UEM.TOTL.ZS) · [Ball、Leigh 和 Loungani 的奥肯关系研究](https://www.nber.org/papers/w18668)

## 用第二套程序复算

在仓库根目录使用 Python 3.11 或更新版本。下面的软件包版本与本次复核一致。Python 单独读取已经提交的世界银行数据，重新对齐年份，使用 QR 分解、国家聚类协方差和 t 临界值复算，逐项核对样本规模、系数、区间及拟合指标。它也打印每次去掉一国后系数的上下界。

```bash
python3 -m venv .venv
.venv/bin/python -m pip install 'numpy==2.3.5' 'scipy==1.17.0'
node scripts/atlas-models/run.mjs growth-unemployment --countries all \
  --from 2016 --to 2025 > growth-result.json
.venv/bin/python scripts/atlas-models/check-reference.py --compare growth-result.json
node --test tests/tooling/atlas-electricity.test.mjs \
  tests/tooling/atlas-growth-employment.test.mjs tests/tooling/atlas-model-runner.test.mjs
```

[NumPy 安装说明](https://numpy.org/install/) · [SciPy QR 分解](https://docs.scipy.org/doc/scipy/reference/generated/scipy.linalg.qr.html)

## 接入工作台

`src/lib/atlasModels/index.ts` 导出 `atlasModels` 与 `runAtlasModel(request, sources)`。前者提供两个可运行问题的中英文名称、模型类型、版本、研究阶段和数据路径。后者按所选问题读取一张观测表，返回参数、模型元数据和计算结果。命令行还记录原始数据文件的 SHA-256。每个年度支出结果可追溯到两个半年价，每个回归散点可追溯到 GDP 和两条失业率观测。无效选择或证据不足会产生明确错误，命令行用非零状态退出。

本地启动 `pnpm dev` 后，在分析工作台的选择器中选择问题，或者直接打开 `/models/?tab=run&skill=electricity-cost` 和 `/models/?tab=run&skill=growth-unemployment`。英文入口使用 `/en/models/`。功能页从对应模型的静态数据端点按需加载观测，在浏览器内计算。此分支用于本地验收。

模型许可与数据署名见[仓库来源记录](legal-security/atlas-model-sources.md)。
