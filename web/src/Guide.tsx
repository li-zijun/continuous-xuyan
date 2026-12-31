import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Check,
  ChevronRight,
  Columns2,
  Copy,
  FlaskConical,
  FolderOpen,
  LifeBuoy,
  History,
  Play,
  Search,
  ShieldCheck,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import "./guide.css";

type Chapter =
  | "start"
  | "harness"
  | "skills"
  | "compare"
  | "files"
  | "workflow"
  | "research"
  | "history"
  | "trouble";
type Action = Exclude<Chapter, "start" | "trouble"> | "sample" | "tour";
type Entry = [string, string];
type Topic = {
  id: Chapter;
  icon: LucideIcon;
  label: string;
  title: string;
  intro: string;
  keywords: string;
  action?: [Action, string];
  steps?: Entry[];
  example?: Entry;
  questions: Entry[];
};

const topics: Topic[] = [
  {
    id: "start",
    icon: BookOpen,
    label: "快速上手",
    title: "从第一条消息开始",
    intro:
      "想先看看效果？点「试用示例」再选「查看示例结果」。示例保存在本机，不消耗模型额度。",
    keywords: "新手 入门 第一次 教程 操作 发送 提示词 快捷键 对话 例子 不会用",
    action: ["sample", "试用示例"],
    steps: [
      [
        "说出你想做的事",
        "在输入框写下目标、材料和期望的格式。也可以在示例中点「带入输入框」，再改成自己的内容。",
      ],
      [
        "发送并检查结果",
        "按 Enter 发送，Shift + Enter 换行。想改一下，就在同一对话里接着说，比如“再短一点，保留日期”。",
      ],
      [
        "留下有用的回答",
        "点回答下方的「另存为文件」，确认文件名和内容后保存。之后可以从「项目文件」重新打开。",
      ],
    ],
    example: [
      "可以这样问",
      "把这条会议记录整理成待办清单，列出事项、负责人和截止时间。缺失的信息写“待确认”。\n周三前小林发新版报价单。下周安排客户回访，负责人还没定。",
    ],
    questions: [
      [
        "什么时候需要新建任务？",
        "换一个主题，或不希望带入上次的材料时，点侧栏的「新任务」。不同任务的聊天和文件分开保存。",
      ],
      [
        "使用真实模型需要什么？",
        "请先登录你要使用的 Codex 或 Antigravity，并保持联网。真实请求会消耗相应账户的额度，也可能发送当前任务里的文件。",
      ],
    ],
  },
  {
    id: "harness",
    icon: ShieldCheck,
    label: "Harness 工程模式",
    title: "先定方案、再实施、后独立审查",
    intro:
      "内置 Claude Code Harness v5.16.0 工程闭环。开启后自动装载对应阶段技能，把「规划 → 执行 → 审查 → 同步 → 发布验收」变成一键切换。",
    keywords:
      "harness plan work review sync release 工程 规范 规划 审查 验收 闭环 claude-code-harness",
    action: ["harness", "开启 Harness 模式"],
    steps: [
      [
        "一键开启 Harness",
        "点侧栏「Harness 工程」或输入框下方的「Harness」胶囊按钮，顶部会出现 5 个阶段切换条（规划 Plan / 执行 Work / 审查 Review / 同步 Sync / 验收 Release）。",
      ],
      [
        "先规划再动手",
        "默认停在「规划 Plan」：助手会先读你的共享目录和材料，产出清晰范围、拆解步骤和验收标准，等你确认后切到「执行 Work」再实施。",
      ],
      [
        "跨模型独立审查或一键闭环",
        "切到「审查 Review」会自动强制只读模式，不能改文件，专心挑刺。也可点顶部条的「套用闭环工作流」，直接生成带人工确认门的 4 步自动化闭环。",
      ],
    ],
    example: [
      "在「规划 Plan」阶段可以这样写",
      "请先阅读共享目录里的源码，为“导出 PDF 报告”功能出一份简明计划，列出改动文件、验证方式和两个主要风险，等我确认后再动代码。",
    ],
    questions: [
      [
        "Codex 和 Antigravity 都能用 Harness 模式吗？",
        "都可以。研序已内置最新 v5.16.0 Harness 技能包：Codex 会自动优先原生调用，Antigravity 会自动注入完整阶段指令，且两边的代码修改依然都要经过差异弹窗确认。",
      ],
      [
        "如何把官方最新的技能同步进研序？",
        "打开侧栏「技能库」，点顶部「更新官方技能」，即可从 Anthropic、OpenAI、Claude Code Harness、Emil Kowalski 与 Addy Osmani 等官方公开仓库拉取最新纯文本 SKILL.md。",
      ],
    ],
  },
  {
    id: "skills",
    icon: Boxes,
    label: "选择与安装技能",
    title: "让 AI 记住一套做法（支持 GitHub 安装）",
    intro:
      "技能是一组可以重复使用的说明。支持内置 36 套官方精选与 Harness 技能、自建技能，也支持直接粘贴 GitHub URL 预览差异后一键安装。",
    keywords: "技能库 收藏 使用方法 预览 星标 自定义 提示词 模板 缺失 插件 github 安装 url 许可证",
    action: ["skills", "打开技能库"],
    steps: [
      [
        "挑选技能或从 GitHub URL 安装",
        "点输入框旁的「选择技能」，搜索现有技能，或点「从 GitHub 安装」粘贴仓库/SKILL.md 链接，先查看来源、版本、许可证与差异再确认落盘。",
      ],
      [
        "把「用几次」和「带不带上下文」分开控",
        "「仅本条使用」默认保留当前聊天记录；如果希望这条消息完全独立，不读取原对话，可单独勾选「不带历史上下文」。",
      ],
      [
        "设为默认或清除默认",
        "点「设为窗格默认」后后续消息自动沿用；清空全部已选后再点「清除默认」即可取消。",
      ],
    ],
    example: [
      "自建 Skill 时可用的指令",
      "把会议原文分为“已决定”“待跟进”“待确认”。每条待跟进事项写清负责人和截止时间。原文没说的内容请留空。",
    ],
    questions: [
      [
        "怎样创建自己的 Skill？",
        "点「自建 Skill」，填写名称和执行指令，例如取名“周会记录”，再粘贴上面的示例。保存后选用即可。自建技能保存在这台电脑上。",
      ],
      [
        "原生和指令有什么区别？",
        "原生表示由 Codex 直接接收所选技能。指令模式会把技能说明随任务发给模型，适用于 Antigravity 和自建技能。需要额外工具的技能仍要先配置好相应工具。",
      ],
      [
        "能同时用几个？怎样取消？",
        "每次最多选 8 个。建议先用一个，避免要求互相冲突。要取消默认选择，点「清空选择」再设为窗格默认。更改默认配置会开始新对话，旧消息仍可查看。",
      ],
    ],
  },
  {
    id: "compare",
    icon: Columns2,
    label: "双栏对比与转交",
    title: "让两个助手一起工作",
    intro:
      "想看两种答案，就把同一问题发给两栏。想让另一位助手接着改，用「转交」。",
    keywords:
      "多模型 窗格 多窗口 对比 比较 切换 模型选择 并行 角色 设置 互审 交接 分屏 讨论 推理等级 effort ultra 极高 思考深度",
    action: ["compare", "双栏对比"],
    steps: [
      [
        "选好两个助手",
        "点顶部「双栏对比」。点击模型名称，可以分别选择 Codex 或 Antigravity，或给两栏安排不同角色。",
      ],
      [
        "对比两种答案",
        "在发送目标里选择全部窗格，再输入同一个问题。各栏会分别调用模型，分别使用账户额度。",
      ],
      [
        "让另一栏接着处理",
        "点一条回答下方的「转交」，指定接手的栏，写下要它做的事。它会收到这条回答和项目材料，不会带走整段聊天。",
      ],
    ],
    example: [
      "转交时可以这样写",
      "请从客户的角度复核这份报价说明。列出三处可能产生误解的表述，并给出更清楚的写法。",
    ],
    questions: [
      [
        "可以用同一个模型吗？",
        "可以。在两栏选择同一模型，再分别设置角色，例如一栏起草邮件，另一栏专门检查日期、数字和语气。",
      ],
      [
        "如何调整模型的推理等级（低 / 中 / 高 / 极高 / Ultra）？",
        "在输入框右侧直接点击「推理 · 默认」胶囊即可一键切换（Codex 支持最高 7 档含极高、Max、Ultra、持久；Antigravity 按模型动态显示低 / 中 / 高 / 极高）。仅调整推理等级不会重置当前对话上下文。",
      ],
      [
        "换了模型，为什么它不记得之前说过什么？",
        "更换模型、角色或默认 Skill 后会开启新对话。需要沿用的内容可以另存为项目文件，或转交一条现有回答。",
      ],
    ],
  },
  {
    id: "history",
    icon: History,
    label: "跨助手接力",
    title: "读取旧任务，跨助手共享目录",
    intro:
      "不用从零复制聊天或重新上传代码。直接读取本机 Codex、Antigravity 或 Continuous 研序的已有任务，把工作目录和上下文交给另一位助手接着做。",
    keywords:
      "历史记录 以前 之前 旧任务 会话 消息 目录 路径 跨助手 跨平台 同步 分享 恢复 Codex Antigravity Agent 共享目录 worktree",
    action: ["history", "打开跨助手接力"],
    steps: [
      [
        "找到之前的任务",
        "点侧栏「历史与接力」，在顶部切换 Codex、Antigravity 或研序，搜索并打开想继续的任务。",
      ],
      [
        "勾选「共享原工作目录」与关键消息",
        "如果原任务关联了本机项目文件夹，默认已勾选共享原工作目录。接手助手可以直接读取里面的代码与文档，无需手动搬运文件。",
      ],
      [
        "选接手助手或开启双栏协作",
        "可以交给 Antigravity、Codex，或者选「双栏协作」让两者在同一共享目录下同时工作。也可以点「复制跨平台交接卡」粘贴到外部客户端。",
      ],
    ],
    example: [
      "交接后第一句话可以这样写",
      "请直接阅读共享目录里的现有代码和交接单，先指出当前方案最容易出问题的两处，再给出最小修改建议。",
    ],
    questions: [
      [
        "共享工作目录安全吗？助手会乱改我的原文件吗？",
        "不会。共享目录默认给助手只读权限，用于直接查看代码和资料；如果助手建议修改原目录中的任何文件，工作台都会先弹出差异对比，只有你点「仅批准本次」后才会写入。系统目录、~/.ssh、~/.codex、~/.gemini 等敏感路径已自动拦截。",
      ],
      [
        "不通过历史任务，也能给普通对话绑定本地目录吗？",
        "可以。点输入框下方的「绑定目录」，输入或粘贴项目文件夹路径即可（访达中选中文件夹按 ⌘⌥C 可快速复制路径）。随时可在顶部条点击「管理」更换或解除绑定。",
      ],
      [
        "想把任务分享到外部独立的 Codex 或 Antigravity App 怎么办？",
        "在交接单页面点「复制跨平台交接卡」，会生成带有原工作路径和关键背景的完整卡片，直接粘贴到任意客户端即可接着聊。",
      ],
    ],
  },
  {
    id: "files",
    icon: FolderOpen,
    label: "文件与隐私",
    title: "把材料放进当前任务",
    intro:
      "先确认左侧选中了正确的任务。同一任务里的材料可以供多轮对话和工作流使用。",
    keywords:
      "上传 导入 导出 文档 资料 附件 下载 保存 备份 路径 共享 分享 本地 网络 隐私 安全 PDF Word Excel 表格",
    action: ["files", "打开项目文件"],
    steps: [
      [
        "添加文字材料",
        "点输入框旁的回形针，选一个文本文件，预览后保存。也可以在「项目文件」里新建文件，粘贴文字。",
      ],
      [
        "说明要处理哪份文件",
        "发消息时写上文件名和目标。文件较多时，可以说明要比较哪些内容，或哪些段落可以忽略。",
      ],
      [
        "保存或带走成果",
        "点回答下的「另存为文件」保留结果。在「项目文件」点「导出项目」，可把项目打包为 ZIP。",
      ],
    ],
    example: [
      "按文件名提问",
      "请读“访谈记录.txt”，按出现频率整理用户最常提到的三个问题。每个问题附一句原话，找不到依据就注明。",
    ],
    questions: [
      [
        "哪些内容会发给模型？",
        "真实任务会把任务说明、已保存的文本材料、当前流程已完成步骤的结果交给所选客户端。指令模式还会附上技能正文。请先移除密码、密钥和不适合上传的内容。",
      ],
      [
        "可以上传 PDF、Word 或图片吗？",
        "通用任务支持纯文本，单个文件最多 300 KB，自动附带的材料合计最多 12 万字符。可以从文档中复制所需段落，或先转为 TXT、Markdown 等文本格式。",
      ],
      [
        "导出的 ZIP 里有什么？",
        "通用任务的 ZIP 包含项目文件、工作流、各栏配置和近期保留的聊天。分享前先检查内容。研究项目只导出研究文件和项目说明。",
      ],
    ],
  },
  {
    id: "workflow",
    icon: Workflow,
    label: "编排工作流",
    title: "把重复工作变成几个步骤",
    intro:
      "例如每周先整理进展，再起草周报。前一步的结果会自动交给后一步，不用来回复制。",
    keywords:
      "流程 多步 自动 步骤 模板 每周 周报 顺序 暂停 重跑 继续 人工 确认",
    action: ["workflow", "打开工作流"],
    steps: [
      [
        "先放好原始材料",
        "把本周的记录保存到「项目文件」。如果材料只在聊天里，先把相关回答另存为文件。",
      ],
      [
        "选择模板，再按需修改",
        "点顶部「工作流」，选择「周报整理」或自己添加步骤。每一步都可指定助手和 Skill。想先检查结果，可勾选「完成后等我确认」。",
      ],
      [
        "从第一步开始试",
        "保存后再打开工作流，点「只跑一步」。检查结果后继续，也可以选择连续运行。生成的文件会保留在「项目文件」里。",
      ],
    ],
    example: [
      "第二步的任务可以这样写",
      "根据上一步整理的进展，写一份 200 字以内的团队周报。分为已完成、待协调、下周计划三段，保留原始日期。",
    ],
    questions: [
      [
        "如何重复使用这套流程？",
        "创建新任务时选择已有任务的配置，复用其步骤、模型、角色和 Skill。聊天记录和项目文件仍留在原任务里。",
      ],
      [
        "重新运行会覆盖之前的结果吗？",
        "修改已完成的步骤或从该步重跑，会重置这一步和后续进度。旧输出仍在项目文件中，后续步骤默认使用本次结果。",
      ],
      [
        "自动步骤可以做哪些事？",
        "通用工作流最多 32 步，按顺序读取材料并生成文本。各步独立运行，默认每步限时 30 分钟。自动步骤不会替你运行外部脚本。",
      ],
    ],
  },
  {
    id: "research",
    icon: FlaskConical,
    label: "Auto-Research",
    title: "体验一遍研究流程",
    intro:
      "需要从文献调研一路做到实验和终审时，再打开 Auto-Research。普通写作和资料整理直接用对话即可。",
    keywords: "研究 论文 文献 实验 七阶段 离线 示例 模拟 研究任务书 指标 审核",
    action: ["research", "打开研究项目"],
    steps: [
      [
        "从离线示例开始",
        "打开 Auto-Research，选「置信度与拒答策略」或新建离线示例。示例使用预置对话和本机计算，不消耗在线模型额度。",
      ],
      [
        "运行并确认关键决定",
        "点「运行流程」。选题、实验方案和终审会等你确认。先查看这一阶段的成果，再决定继续还是退回。",
      ],
      [
        "查看结果",
        "右侧「指标」显示实验结果，「变更」可以查看文件改动。合并草稿只更新本地项目，不会投稿。点左上角「工作台」返回。",
      ],
    ],
    example: [
      "研究问题示例",
      "当模型不确定时，允许它暂不作答，能否减少错误？请在相同测试集上比较不同阈值，同时记录答题比例和正确率。",
    ],
    questions: [
      [
        "怎样开始真实研究？",
        "点「新建研究项目」，写下研究问题、数据来源、评价标准和约束。启动后会使用相应模型的网络与额度。运行实验前需核对评分脚本和基线程序。",
      ],
      [
        "可以直接训练大型模型吗？",
        "当前研究实验在受限的本地 Python 环境里运行，适合小型实验。不支持 GPU 训练和需要额外第三方库的程序。",
      ],
      [
        "离线示例的结论可以当作论文结果吗？",
        "示例用于熟悉操作，模型对话和审查分数是预置的，实验基于示例数据。正式使用前需要独立核对数据、引用和实验记录。",
      ],
    ],
  },
  {
    id: "trouble",
    icon: LifeBuoy,
    label: "常见问题",
    title: "遇到问题时",
    intro: "先看工作台显示的提示。拿不准原因时，可以先试用本机示例。",
    keywords: "帮助 出错 失败 报错 问题 排查 恢复 连接 运行 异常 卡住 不能用",
    questions: [
      [
        "发不出去，或一直显示重新连接中",
        "检查输入框是否有内容，以及当前助手是否还在工作。若连接未恢复，先复制未发送的文字，再按 ⌘R 重新连接。仍无响应时，重新打开桌面的研序 App。",
      ],
      [
        "已经连接，为什么 Codex 提示额度用尽或无法回复？",
        "研序直连本机官方 Codex 与 Antigravity 客户端，并会实时读取 Codex 的 5 小时与 7 天配额状态。当你的 ChatGPT/Codex 账号达到阶段额度上限时，顶部会显示预计恢复时间；此时可点「切到 Antigravity」继续当前工作，恢复后再切回 Codex。",
      ],
      [
        "任务超时或中途暂停，怎么办？",
        "已保存的文件会保留。先核对当前步骤是否在等你确认。超时后可以缩短材料、拆分任务，再从当前步骤继续。直接对话需要重新发送。",
      ],
      [
        "找不到刚装好的 Skill",
        "打开「选择 Skill」，清空搜索和筛选，点刷新重新扫描。本机文件移动或升级后，可能需要重新选择。如果需要外部工具，请确认对应客户端已配置该工具。",
      ],
      [
        "为什么要我批准文件写入？",
        "助手建议修改文件时，你可以先点「查看详情」核对文件名和改动。符合预期再点「仅批准本次」，不确定就选「拒绝」。",
      ],
      [
        "关闭窗口后，工作还会继续吗？",
        "在 Mac 上按 ⌘W 只关闭窗口，正在执行的任务可以继续。按 ⌘1 可返回工作台。如果退出 App 并停止它启动的服务，运行中的任务将中断。",
      ],
    ],
  },
];

function GuideExample({ entry }: { entry: Entry }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [status, setStatus] = useState("复制");
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy() {
    const el = paragraph.current;
    if (!el) return;
    window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(entry[1]);
      setStatus("已复制");
    } catch {
      // Some WebKit configurations allow selection but not programmatic clipboard access.
      if (!el.isConnected) return;
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setStatus("按 ⌘C 复制");
    }
    timer.current = window.setTimeout(() => setStatus("复制"), 2600);
  }
  return (
    <div className="guide-example">
      <div>
        <b>{entry[0]}</b>
        <button type="button" onClick={copy} aria-live="polite">
          {status === "已复制" ? <Check /> : <Copy />}
          {status}
        </button>
      </div>
      <p ref={paragraph}>{entry[1]}</p>
    </div>
  );
}

const searchable = (text: string) => text.toLowerCase().replace(/[\s·-]+/g, "");
function topicScore(topic: Topic, terms: string[]) {
  const title = searchable(topic.label + " " + topic.title);
  const summary = searchable(topic.keywords + " " + topic.intro);
  const body = searchable(
    [...(topic.steps ?? []), ...topic.questions, topic.example ?? []]
      .flat()
      .join(" "),
  );
  let score = 0;
  for (const term of terms) {
    if (title.includes(term)) score += 6;
    else if (summary.includes(term)) score += 4;
    else if (body.includes(term)) score += 1;
    else return 0;
  }
  return score;
}

export function Guide({
  initial = "start",
  go,
}: {
  initial?: Chapter;
  go: (action: Action) => void;
}) {
  const [active, setActive] = useState<Chapter>(initial);
  const [query, setQuery] = useState("");
  const [selectedResult, selectResult] = useState<Chapter | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const terms = query.trim().split(/\s+/).map(searchable).filter(Boolean);
  const results = terms.length
    ? topics
        .map((topic) => ({ topic, score: topicScore(topic, terms) }))
        .filter(({ score }) => score > 0)
        .sort((a, b) => b.score - a.score)
        .map(({ topic }) => topic)
    : topics;
  const current =
    results.find(
      (item) => item.id === (terms.length ? selectedResult : active),
    ) ?? results[0];
  const matches = (entry: Entry) =>
    terms.length > 0 &&
    terms.some((t) => searchable(entry.join(" ")).includes(t));

  function filter(value: string) {
    setQuery(value);
    selectResult(null);
  }
  function reset() {
    filter("");
    input.current?.focus();
  }
  function selectTopic(id: Chapter) {
    setActive(id);
    selectResult(id);
  }
  useEffect(() => {
    setActive(initial);
    setQuery("");
    selectResult(null);
  }, [initial]);
  return (
    <div className="guide-layout">
      <aside className="guide-index">
        <div className="guide-search">
          <Search aria-hidden="true" />
          <input
            ref={input}
            type="text"
            placeholder="搜索说明书（如：共享目录、双栏、技能）"
            aria-label="搜索使用说明书"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => filter(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape" && query) {
                e.stopPropagation();
                reset();
              }
              if (current && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                e.preventDefault();
                const delta = e.key === "ArrowDown" ? 1 : -1;
                const index =
                  (results.indexOf(current) + results.length + delta) %
                  results.length;
                selectTopic(results[index].id);
              }
            }}
          />
          {query && (
            <button aria-label="清空搜索" onClick={reset}>
              <X />
            </button>
          )}
        </div>
        <nav aria-label="使用说明书目录">
          {results.map(({ id, icon: Icon, label }) => (
            <button
              type="button"
              key={id}
              onClick={() => selectTopic(id)}
              aria-current={id === current?.id ? "page" : undefined}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
        {terms.length > 0 && (
          <button className="guide-reset" onClick={reset}>
            显示全部章节
          </button>
        )}
      </aside>
      {!current ? (
        <div className="guide-missing" role="status">
          <Search />
          <b>没有找到相关说明</b>
          <p>试试“上传”“技能”或“登录”等关键词。</p>
          <button onClick={reset}>清空搜索</button>
        </div>
      ) : (
        <div
          className="guide-page"
          key={current.id}
          role="region"
          aria-label={current.label}
          tabIndex={0}
        >
          <div className="guide-heading">
            <h2>{current.title}</h2>
            {current.action && (
              <button
                type="button"
                className="guide-go"
                onClick={() => go(current.action![0])}
              >
                {current.action[1]}
                <ArrowRight />
              </button>
            )}
          </div>
          <p className="guide-intro">{current.intro}</p>
          {current.steps && (
            <ol className="guide-steps">
              {current.steps.map(([name, detail], index) => (
                <li key={name}>
                  <span aria-hidden="true">{index + 1}</span>
                  <div>
                    <b>{name}</b>
                    <p>{detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {current.example && <GuideExample entry={current.example} />}
          {current.id === "start" && (
            <button
              type="button"
              className="guide-tour"
              onClick={() => go("tour")}
            >
              <Play />
              跟着引导走一遍
            </button>
          )}
          <div className="guide-faq" key={query}>
            {current.questions.map(([title, answer], index) => (
              <details
                key={title}
                open={
                  terms.length
                    ? matches([title, answer])
                    : current.id === "trouble" && index === 0
                }
              >
                <summary>
                  <ChevronRight aria-hidden="true" />
                  {title}
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
          {current.id === "trouble" && (
            <button
              type="button"
              className="guide-tour"
              onClick={() => go("sample")}
            >
              <Play />
              试用示例
            </button>
          )}
        </div>
      )}
    </div>
  );
}
