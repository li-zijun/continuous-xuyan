import React, { useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Boxes,
  Copy,
  Workflow,
  Check,
} from "lucide-react";
import { slotName, SkillPicker, lookupSkill } from "./Skills";
import { FALLBACK_EFFORTS, effortLabel } from "./effort";
import { AppleSelect } from "./AppleSelect";
const item = (title = "", instruction = "", slot = 0, gate = false) => ({
  title,
  instruction,
  slot,
  gate,
  model: "",
  effort: "",
  skills: null,
});
export const presets = {
  "Harness 工程闭环": [
    item(
      "规划 Plan",
      "先调查项目材料与共享目录现状，输出清晰的改动范围、分步任务清单、验收标准（DoD）和风险点，等待人工确认后再实施。",
      0,
      true,
    ),
    item(
      "执行 Work",
      "严格按已确认的计划逐步实现，给出具体改动与验证结果；所有文件变更必须经过审批确认。",
      0,
      true,
    ),
    item(
      "独立审查 Review",
      "作为独立审查者只读复核上一步交付，按「必须改 / 建议改」列出具体问题、复现方式与安全检查结果。",
      1,
      false,
    ),
    item(
      "状态同步 Sync",
      "对照最初计划与审查意见，汇总已完成项、剩余遗留项以及最终发布核对清单。",
      1,
      false,
    ),
  ],
  周报整理: [
    item(
      "提炼进展",
      "从项目材料里提取本周完成的工作、阻塞和待确认项，保留日期和负责人。",
    ),
    item(
      "撰写周报",
      "根据上一步的进展，写一份适合向团队同步的简洁周报。不要补充没有依据的数字。",
      1,
    ),
  ],
  方案评估: [
    item(
      "列出方案",
      "依据项目目标提出两种方案，从成本、收益、可逆性三个角度比较。",
      0,
      true,
    ),
    item(
      "独立复核",
      "核实上一步的假设，指出遗漏的约束，给出推荐方案和下一步行动。",
      1,
    ),
  ],
  代码检查: [
    item(
      "分析变更",
      "阅读导入的源码或差异文件，说明业务意图、可能的回归以及依据。",
    ),
    item(
      "设计测试",
      "结合源文件和上一步的分析，列出优先级最高的测试用例，标明输入、预期结果和边界条件。",
      1,
    ),
  ],
};
export function FlowEditor({ p, api, lib, notify, run, close }) {
  const [steps, set] = useState<any[]>(p.stages),
    [current, select] = useState(
      Math.max(0, Math.min(p.idx, p.stages.length - 1)),
    ),
    [pick, P] = useState(false),
    [busy, B] = useState(false);
  const s = steps[current];
  const patch = (change) =>
    set(steps.map((x, i) => (i === current ? { ...s, ...change } : x)));
  function move(delta) {
    const next = [...steps],
      j = current + delta;
    [next[current], next[j]] = [next[j], next[current]];
    set(next);
    select(j);
  }
  function add(rows) {
    set([...steps, ...rows]);
    select(steps.length);
  }
  if (pick)
    return (
      <SkillPicker
        {...{ api, lib, notify }}
        provider={p.panes[s.slot].provider}
        value={s.skills ?? p.panes[s.slot].skills}
        persist={false}
        save={(skills) => {
          patch({ skills });
          P(false);
        }}
        back={() => P(false)}
      />
    );
  return (
    <div className="flowEdit">
      <div className="presetLine">
        <small>追加模板</small>
        {Object.keys(presets).map((k) => (
          <button
            key={k}
            disabled={steps.length >= 31}
            onClick={() => add(presets[k])}
          >
            <Plus />
            {k}
          </button>
        ))}
      </div>
      <div className="flowGrid">
        <div className="order">
          {steps.map((x, i) => (
            <button
              key={i}
              className={i === current ? "selected" : ""}
              onClick={() => select(i)}
            >
              <span>{i + 1}</span>
              <div>
                <b>{x.title || "未命名步骤"}</b>
                <small>
                  {slotName(p, x.slot)}
                  {x.gate ? " · 待确认" : ""}
                </small>
              </div>
            </button>
          ))}
          <button disabled={steps.length >= 32} onClick={() => add([item()])}>
            <Plus />
            添加步骤
          </button>
        </div>
        {!s ? (
          <div className="empty">
            <Workflow />
            <b>按自己的方式安排工作</b>
            <p>添加一个步骤，或者先选模板再调整。留空也能直接对话。</p>
            <button className="light" onClick={() => add([item()])}>
              <Plus />
              从空白开始
            </button>
          </div>
        ) : (
          <div className="flowBody" key={current}>
            <div className="flowTools">
              <b>步骤 {current + 1}</b>
              <div className="grow" />
              <button
                className="icon"
                title="上移"
                onClick={() => move(-1)}
                disabled={!current}
              >
                <ArrowUp />
              </button>
              <button
                className="icon"
                title="下移"
                onClick={() => move(1)}
                disabled={current === steps.length - 1}
              >
                <ArrowDown />
              </button>
              <button
                className="icon"
                title="复制步骤"
                disabled={steps.length >= 32}
                onClick={() => add([{ ...s }])}
              >
                <Copy />
              </button>
              <button
                className="icon"
                title="移除步骤"
                onClick={() => {
                  set(steps.filter((_, i) => i !== current));
                  select(Math.max(0, current - 1));
                }}
              >
                <Trash2 />
              </button>
            </div>
            <label>
              步骤名称
              <input
                maxLength={100}
                placeholder="例如，提取会议决定"
                value={s.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>
            <div className="fields">
              <div className="fieldRow">
                <span className="fieldLabel">执行窗格</span>
                <AppleSelect
                  ariaLabel="执行窗格"
                  className="block"
                  value={String(s.slot)}
                  onChange={(v) =>
                    patch({ slot: Number(v), model: "", effort: "" })
                  }
                  options={p.panes.map((x, i) => ({
                    value: String(i),
                    label: slotName(p, i),
                  }))}
                />
              </div>
              <label>
                模型 ID · 可选
                <input
                  value={s.model}
                  onChange={(e) => patch({ model: e.target.value })}
                  placeholder={p.panes[s.slot].model || "跟随窗格"}
                />
              </label>
              <div className="fieldRow">
                <span className="fieldLabel">推理等级 · 可选</span>
                <AppleSelect
                  ariaLabel="步骤推理等级"
                  className="block"
                  value={s.effort || ""}
                  onChange={(v) => patch({ effort: v })}
                  options={[
                    { value: "", label: "跟随窗格" },
                    ...(
                      FALLBACK_EFFORTS[p.panes[s.slot].provider] ||
                      FALLBACK_EFFORTS.codex
                    ).map((opt) => ({
                      value: opt.id,
                      label: effortLabel(opt.id),
                    })),
                  ]}
                />
              </div>
            </div>
            <label>
              任务指令
              <textarea
                maxLength={24000}
                placeholder="要完成什么？输出什么格式？已完成步骤的结果会自动传入。"
                value={s.instruction}
                onChange={(e) => patch({ instruction: e.target.value })}
              />
            </label>
            <div className="inline">
              <button className="light" onClick={() => P(true)}>
                <Boxes />
                选择技能
              </button>
              <small>
                {s.skills === null
                  ? "跟随窗格"
                  : s.skills.length
                    ? s.skills.map((k) => lookupSkill(lib.items, k)).join("、")
                    : "此步不指定"}
              </small>
              {s.skills !== null && (
                <button
                  className="link"
                  onClick={() => patch({ skills: null })}
                >
                  跟随窗格
                </button>
              )}
            </div>
            <label className="inline tickLabel">
              <input
                type="checkbox"
                checked={s.gate}
                onChange={(e) => patch({ gate: e.target.checked })}
              />
              完成后等我确认
            </label>
          </div>
        )}
      </div>
      <div className="actions">
        <small>
          按顺序读取项目材料并生成文本。修改已完成步骤会重置后续进度，保留历史文件。
        </small>
        <div className="grow" />
        <button className="light" onClick={close}>
          取消
        </button>
        <button
          className="solid"
          disabled={busy}
          onClick={async () => {
            const bad = steps.findIndex(
              (t) => !t.title.trim() || !t.instruction.trim(),
            );
            if (bad >= 0) {
              select(bad);
              notify("请填写步骤名称和任务指令");
              return;
            }
            B(true);
            if (await run("workflow", { steps }, "工作流已保存")) close();
            B(false);
          }}
        >
          <Check />
          保存工作流
        </button>
      </div>
    </div>
  );
}
