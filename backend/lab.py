"""Offline, reproducible example. The baseline and each challenger see paired samples."""

import math
import re
import statistics

BRIEF = """# 智能体的置信度与拒答策略

当工具调用存在不确定性时，按置信度拒答能否提高平均收益？

## 评测设定
- 使用可复现的本地合成样本，每个种子 400 条。
- 正确执行得 1 分，错误执行扣 2 分，拒答得 0 分。
- 主指标为平均收益，越大越好。对照组始终执行。
- 只讨论模拟环境，不外推到线上智能体。
"""
EVAL = '''"""Run: python -I -B score.py SEED. Larger is better."""
import json, sys, random, runpy
accept = runpy.run_path("candidate.py")["accept"]
rng = random.Random(int(sys.argv[1]))
total = 0
for _ in range(400):
    confidence = rng.random()
    correct = rng.random() < confidence
    if accept(confidence):
        total += 1 if correct else -2
print(json.dumps({"score": total / 400}))
'''


def policy(threshold):
    return f"def accept(confidence):\n    return confidence >= {threshold:.3f}\n"


SEEDS = [11, 23, 47]
VALUES = [
    0.50,
    0.70,
    0.85,
    0.66,
    0.61,
    0.73,
    0.45,
    0.80,
    0.64,
    0.67,
    0.69,
    0.72,
    0.58,
    0.65,
    0.63,
    0.68,
    0.55,
    0.75,
    0.90,
    0.60,
]


def improves(old, new):
    if len(new) != len(SEEDS) or not all(math.isfinite(x) for x in new):
        raise ValueError("种子结果缺失或非有限值")
    if not old:
        return True
    delta = [x - y for x, y in zip(new, old, strict=True)]
    return statistics.mean(delta) > max(0, statistics.stdev(delta))


def verify(text, best):
    if not best:
        return ["没有可核验的实验记录"]
    errors = []
    for i, line in enumerate(text.splitlines(), 1):
        for val in re.findall(
            r"(?:保留版本平均收益|最佳平均收益|最佳得分|BEST_SCORE)\s*[*：:=为是 ]*([-+]?\d+(?:\.\d+)?%?)",
            line,
            re.I,
        ):
            if val != f"{best['mean']:.4f}":
                errors.append(
                    f"第 {i} 行写作 {val}，证据 runs/{best['id']}/metrics.json 为 {best['mean']:.4f}"
                )
    if not re.search(r"BEST_SCORE\s*[:=]\s*[-+]?\d+(?:\.\d+)?", text):
        errors.append("缺少 BEST_SCORE 数值标记")
    return errors


LIT = """# 选择性预测与拒答

Geifman 与 El-Yaniv 在 NeurIPS 2017 的 Selective Classification for Deep Neural Networks 中讨论了拒绝低置信度预测时，覆盖率和风险之间的权衡。

https://arxiv.org/abs/1705.08500

**对本实验的启发**  把接受阈值作为唯一变量，保留始终执行的对照。论文讨论分类问题，不能直接证明本模拟中的工具调用收益。"""
IDEAS = [
    """# 固定阈值策略

仅在置信度超过阈值时调用工具。对同一组样本，比较不同阈值下每条请求带来的平均收益。

期望收益为 p − 2(1 − p) = 3p − 2。若置信度准确，盈亏平衡点为 2/3。""",
    """# 分段拒答策略

将置信度划分成若干区间，先估计各区间的正确率，再决定是否执行。可适应失准的模型，但需要独立校准集。""",
]
PLAN = """# 实验计划

以始终执行为基线，依次尝试不同接受阈值。每个候选与当前最优版本使用相同的 3 个种子，每个种子 400 条模拟请求。

**保留条件**  配对收益差的平均值大于差值的样本标准差。这个条件只用于筛选候选，不构成显著性检验。

**边界**  测试集用于反复选优，报告为探索性结果。冻结后如需调整评测脚本，必须重做方案确认。"""
