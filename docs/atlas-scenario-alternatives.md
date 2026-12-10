# 四类情景的数值验收与替代问题

本次于 2026-12-08 读取研究分支的既有快照。结果可通过下方命令复算。原情景均以综合指数分为输出。

| 原问题与输入范围 | 十国默认值 | 全部可选档位，出数 / 拒算 | 拒算原因与可用入口 |
|---|---|---:|---|
| 通胀回升，0 至 5 个百分点，步长 0.5 | +2 个百分点，9 国出数 | 99 / 11 | 塞尔维亚的年度 HICP 观测待补。2021–2025 每年仅失业率合格，权重 50%，低于居民压力指数的 75% 门槛。按月研究价格水平可用下文的 HICP 指数计算。 |
| 欧盟资金延迟，财政余额恶化 0 至 3 个 GDP 百分点，步长 0.25 | 恶化 1 个 GDP 百分点，9 国出数 | 117 / 13 | 成员国规格对塞尔维亚不适用。财政余额变化由用户假定。塞尔维亚的 IPA II 可查看年度指示性分配，未取得同一计划的到期、实付日期和金额。 |
| 工业电价涨幅，0 至 50%，步长 5 | +20%，9 国出数 | 99 / 11 | 德国对本国的出口依赖不适用。德国 2023、2024 年符合口径的产业指数输入权重各为 70%，2025 年为 25%，低于 75% 门槛。固定用电量下可算电费。 |
| 德国进口需求变化，−20% 至 0，步长 1 | −5%，9 国出数 | 189 / 21 | 德国本国没有“出口到德国”的外需暴露分母。要测德国出口对国外买家的暴露，可另选一个外国目的地，见下文。 |

每个默认值的基线分、情景分、差值和状态均与已导出的 40 条记录一致。全部 560 个国家与档位组合中，504 个出数，56 个拒算。80 次额外的上下越界计算与对应端点逐项核对，保留请求值和截断状态。[发布快照](../public/research-data/scenario_results.json) · [完整档位与端点测试](../tests/tooling/atlas-scenario-journeys.test.mjs)

16 个非零组合的标准化输入触顶，其中 11 个比上一个相邻档位继续加大冲击时，指数维持相同。罗马尼亚通胀增加 3.5 个百分点时跨过 10% 上限，指数为 70.5。波兰财政余额恶化 2.75 个 GDP 百分点和罗马尼亚恶化 2.25 个 GDP 百分点时分别越过 −10% 下界，指数为 74.8 和 74.6。匈牙利工业电价上涨 45%、克罗地亚上涨 35% 时分别越过 0.40 欧元/kWh 上限，指数为 52.1 和 20.9。德国需求情景在可选档位内均未触顶。

越界请求截断为零时，原交互计算曾按未经截断的请求值决定是否保留原始精度。例如，塞尔维亚工业电价请求 −5%，有效涨幅为零，0.1714 欧元/kWh 经三位小数舍入后曾使指数由 22.5 变为 22.4。修复后，判断依据为有效冲击。该例保持 0.1714 和 22.5，差值严格为零。[交互计算](../src/lib/liveScenario.ts)

## 四个缺口分别能得到什么

- **塞尔维亚的月度 HICP。** Eurostat `prc_hicp_minr` 全项目指数采用 ECOICOP 2、`I15`、2015=100 和未经季调口径。该快照标注更新日为 2026-10-19。基期分母是同一序列上年同月的指数。2026 年 9 月为 163.81，2025 年 9 月为 157.22，据此算得同比为 4.19158%。另行公布的单月同比序列 `RCH_A` 将该月列为 4.2%。对指数隐含同比加 2 个百分点，当月指数为 166.9544，相差 3.1444 个指数点。2016-01 至 2026-09 共 129 对月份，覆盖 11 档冲击、1,419 次复算。年度居民压力使用的年均通胀仍缺。Source: Eurostat. [Eurostat 数据表](https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table) · [仓库的口径迁移记录](../src/data/high-frequency/hicp_migration_manifest.json)
- **塞尔维亚的欧盟资金。** 欧盟委员会 2018 年修订的 IPA II 战略文件附件 1 给出 2020 年指示性分配额 236.9 百万欧元。原表另列 2014–2020 规划期总额 1,539.1 百万欧元，仓库记录的读取日期为 2026-12-02。跨境 Interreg 是多个国家共享的项目。对“某年推迟了多少现金”的核算，需要同一笔对塞尔维亚支付的计划到期金额和日期、实际支付金额和日期及观测截止日。用分配额无法识别现金延误。此项保留可检查的金额和年份，计入观测入口。[欧盟委员会战略文件，附件 1](https://enlargement.ec.europa.eu/document/download/a8cc71ff-9522-4b9f-b41c-d8ec09501345_en?filename=20180817-revised-indicative-strategy-paper-2014-2020-for-serbia.pdf) · [资金观测及阶段说明](../public/research-data/eu_funding_observations.json)
- **德国非居民电费。** Eurostat `nrg_pc_205` 含税 IC 档的 2024 年上下半年价格分别为 0.2798 和 0.2834 欧元/kWh，快照标注更新日为 2026-08-12。每年固定 1,000,000 kWh、上下半年用电量各半，均价为 0.2816 欧元/kWh。两期价格同时上涨 20% 时，年支出从 281,600 增至 337,920 欧元，差额 56,320 欧元。Source: Eurostat. [电价计算与消费档](./atlas-model-core.md)
- **德国对一个国外目的地的出口暴露。** 报告国固定为德国，选择同年、全部货物、出口流向、当年美元计价的两条 UN Comtrade 记录。分子为所选目的地金额，分母为公布的世界总额。选择范围是每年摘要已展示、通过覆盖检查的前 15 个出口目的地。2025 年对美国出口 166,261,126,389.504 美元，世界总额 1,773,844,706,381.987 美元。美国占 9.372925%。假定对美销售额下降 5%、出口价格和对其余目的地的销售额固定，情景总额为 1,765,531,650,062.512 美元，减少 8,313,056,319.475 美元，约占原总额的 0.468646%。可用年份为 2015–2025，每年 15 个目的地、21 档变化，共 3,465 次复算。该算式以外国买家的采购额为输入，德国本国需求对产出的传导需要另行识别。快照提取日为 2026-08-21。Source: UN Comtrade (United Nations Statistics Division). [数据提取清单](../src/data/network/network_acquisition_manifest.json) · [UN Comtrade](https://comtradeplus.un.org/)

两个新增计算读取网站已提供的快照。上述 HICP 指数变化、出口占比与假设情景均由 Atlas 计算。项目的许可登记要求保留来源及改动说明，UN Comtrade 原数值沿用既有非商业可视化范围。未新增软件包或原始贸易数据发行包。[来源许可登记](./legal-security/source_rights_registry.json) · [UN Comtrade 使用条件](https://uncomtrade.org/docs/faqs-on-use-and-re-dissemination/) · [Eurostat 使用条件](https://ec.europa.eu/eurostat/help/copyright-notice)

## 独立复算

以下两个命令输出模型结果与所读快照的 SHA-256。数值测试从原始观测级别的独立文件重新构造同月同比和世界出口总额，并覆盖重号、缺项、错误单位、覆盖失败、真实零值与端点。

```bash
node scripts/atlas-models/run.mjs serbia-hicp-index --month 2026-09 --shock 2
node scripts/atlas-models/run.mjs german-export-exposure --year 2025 --partner usa --shock=-5
node --test tests/tooling/atlas-{scenario-alternatives,scenario-journeys,model-runner}.test.mjs
```

这段 Python 只用标准库，从仓库的正式月度观测和贸易边记录独立复核上述两个默认值。HICP 按新同比水平反推指数。出口按“其余目的地金额 + 调整后的目的地金额”重算。

```python
import json
from decimal import Decimal as D
from pathlib import Path

def records(path):
    return json.loads(Path(path).read_text(), parse_float=D)["records"]

hicp = {r["period"]: r["value"] for r in records("src/data/high-frequency/high_frequency_observations.json")
        if r["country"] == "serbia" and r["indicator"] == "hicp_monthly_index" and r["unit"] == "I15"}
previous, current = hicp["2025-09"], hicp["2026-09"]
index = previous * (current / previous + D("0.02"))
assert index == D("166.9544") and index - current == D("3.1444")

exports = {r["partner_country"]: r["trade_value"] for r in records("src/data/network/trade_edges.json")
           if r["reporter_country"] == "germany" and r["flow"] == "exports" and r["year"] == 2025
           and r["sector"] == "TOTAL" and r["currency"] == "current USD"}
world, partner = exports["world"], exports["usa"]
scenario = (world - partner) + D("0.95") * partner
assert scenario == D("1765531650062.51180") and scenario - world == D("-8313056319.47520")
```
