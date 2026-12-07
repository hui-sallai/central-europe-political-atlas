# 模型工作台 338 项浏览器验收对应的提交

本轮验收对应本地研究分支 `research/codex-model-workbench-acceptance` 的交付提交 **`cb452fe721e354b0bd0d9a499b4b31bf1103492f`**。其父提交为开发包起点 `2cddc47ba7ddd7284116aa2f9a9affd6be02bbe2`。

2026-12-08 上海时间 06:36:55 至 06:38:51，Playwright 对本地候选工作树的静态构建运行了 21 个规格文件。Chromium 桌面 1440 像素和手机 390 像素各通过 169 项，共 338 项。原始 JSON 为每项记录一次执行，重试序号为 0。失败、跳过及 flaky 均为 0。随后两个专题的断言还核对了目标页面中的实际数值。Git 于 06:40:15 收录代码、测试及[验收表](model-workbench-acceptance.md)。原始报告没有嵌入提交 SHA，故以上为候选工作树与交付提交的对应关系。后续问题入口改动的测试单独记录。

| 保留的原始证据 | 范围 | SHA-256 |
| --- | --- | --- |
| `ui-final.json` | 338 项主验收，含逐项结果和时间 | `28da5ca9d019170efe6824ece478f16325e94b5b7b098d12a56e847b19840d85` |
| `method-var-final.log` | 4 项 VAR 规格切换与登记系数复验，4 项通过 | `4bf3e210001136f2b0ea948d173238f8f6f9c89c2d8b21b8322a596893b070d8` |
| `sources-final.json` | 8 项 FDI、FIGARO 专题数据跳转复验，8 项通过 | `543ba10b76a3c8e809ae08053bddac19aeb3b4183df51fe547b76ddbc94b3bdf` |

主验收和两次复验有重叠。原始报告保留在本地 `model-acceptance-20261208` 证据目录。交付树对象为 `42f12ce9d67c1ed5df32902b229ae39a3ad7124f`。以下命令可分别核对 Git 对象和原始证据字节。完整构建与浏览器复验命令见上述验收表。

```sh
# 在仓库中
git show -s --format='%H %T %P %cI' cb452fe721e354b0bd0d9a499b4b31bf1103492f

# 在保存原始报告的目录中
shasum -a 256 ui-final.json method-var-final.log sources-final.json
```
