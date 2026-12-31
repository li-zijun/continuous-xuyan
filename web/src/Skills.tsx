import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Boxes,
  ChartNoAxesCombined,
  Check,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  CloudDownload,
  CodeXml,
  ExternalLink,
  FilePenLine,
  GitBranch,
  GraduationCap,
  Layers,
  LayoutGrid,
  Link2,
  ListTodo,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { AppleSelect } from "./AppleSelect";
import "./skill-polish.css";

export const who = (v) =>
  v === "codex" ? "Codex" : v === "claude" ? "Claude Code" : "Antigravity";
export const slotName = (p, i) => "ABCD"[i] + " · " + who(p.panes[i].provider);
export const skillMode = (v, i) =>
  v === "codex" && i.native ? "原生" : "指令";
export const lookupSkill = (items, id) =>
  items.find((x) => x.id === id)?.name || "未找到";

const categories = {
  harness: { name: "Harness 套件", icon: ShieldCheck },
  design: { name: "Apple 与设计", icon: Palette },
  writing: { name: "写作与办公", icon: FilePenLine },
  planning: { name: "计划与协作", icon: ListTodo },
  code: { name: "编程与测试", icon: CodeXml },
  data: { name: "数据与表格", icon: ChartNoAxesCombined },
  research: { name: "论文与科研", icon: GraduationCap },
  tools: { name: "进阶工具", icon: Settings2 },
  other: { name: "其他技能", icon: Layers },
} as const;
type Category = keyof typeof categories;
type Skill = {
  id: string;
  name: string;
  description: string;
  source: string;
  native: boolean;
  path: string;
  repo?: string;
  version?: string;
  license?: string;
  url?: string;
};
type Localized = {
  title: string;
  purpose: string;
  category: Category;
  tags: string;
};
const descriptions = new Map<string, Localized>();
// Use these labels only for recognized installed packages. User-defined skills
// retain their own names and instructions, even when a name happens to match.
function group(category: Category, rows: [string, string, string, string?][]) {
  for (const [name, title, purpose, tags = ""] of rows)
    descriptions.set(name.toLowerCase(), { title, purpose, category, tags });
}
group("design", [
  [
    "apple-design",
    "Apple 流体界面设计",
    "把 Apple WWDC / HIG 流体交互、毛玻璃层次、光学排版与触感反馈落到界面与网页。",
    "apple macos hig 苹果 风格 毛玻璃 动效 UI 设计",
  ],
  [
    "emil-design-eng",
    "设计工程精修（Emil）",
    "以顶尖前端设计工程标准打磨微交互、视觉对齐、细节质感与动效克制。",
    "emil 前端 质感 交互 细节 设计工程",
  ],
  [
    "improve-animations",
    "动效与过渡优化",
    "诊断生硬卡顿动画，用合理缓动与弹簧参数提升流畅度与帧率。",
    "动画 动效 弹簧 过渡 流畅",
  ],
  [
    "prototype",
    "快速交互原型",
    "快速搭建可点击、可感受真实交互的界面原型以验证设计方案。",
    "原型 demo 交互 界面",
  ],
  [
    "frontend-design",
    "高质感前端设计（Anthropic）",
    "拒绝千篇一律模板感，设计层次鲜明、排版克制且完成度高的前端页面。",
    "anthropic 前端 网页 美观 界面设计",
  ],
  [
    "canvas-design",
    "视觉海报与画布设计",
    "创作结构清晰、配色考究的视觉海报与信息图版面。",
    "海报 视觉 设计 画布",
  ],
  [
    "theme-factory",
    "主题色板工坊",
    "为文档、幻灯片或应用生成和谐统一的浅色与深色主题配色方案。",
    "主题 配色 深色 浅色 风格",
  ],
]);
group("writing", [
  [
    "doc-coauthoring",
    "结构化协同写稿（Anthropic）",
    "分阶段收集背景、搭建提纲、打磨表述并做读者视角校验。",
    "写作 文档 协写 报告 方案",
  ],
  [
    "docx",
    "Word 文档处理（Anthropic）",
    "生成、排版或修订专业 Word（.docx）文档，保持结构与格式一致。",
    "word docx 报告 排版",
  ],
  [
    "pdf",
    "PDF 处理与整理（Anthropic）",
    "提取、汇总、批注或编排 PDF 材料内容。",
    "pdf 文档 提取 整理",
  ],
  [
    "pptx",
    "演示文稿制作（Anthropic）",
    "把零散材料组织为视觉清晰的 PPT 汇报结构与页面文案。",
    "ppt pptx 演示 幻灯片 汇报",
  ],
  [
    "xlsx",
    "电子表格分析（Anthropic）",
    "规范整理表格数据结构、公式校验与汇总分析。",
    "excel xlsx 表格 数据",
  ],
  [
    "internal-comms",
    "团队内部沟通文案（Anthropic）",
    "起草清晰克制的团队公告、周报、进展同步与 FAQ。",
    "周报 公告 沟通 汇报 邮件",
  ],
  [
    "anti-defensive-writing",
    "润色文字",
    "删掉反复解释和多余的铺垫，保留原意与必要的限定。",
    "写作 文章 改写 修改 精简 简洁 降低 防御性 表达 英文",
  ],
  [
    "customer-support:draft-response",
    "起草客户回复",
    "根据问题和沟通背景，拟一封语气合适的回复邮件。",
    "回信 写信 邮件 邮箱 写邮件 回邮件 客服 投诉",
  ],
  [
    "design:ux-copy",
    "改进界面文案",
    "写按钮文字、操作提示和错误信息，让下一步更清楚。",
    "交互 设计 微文案 UI 网站 app 空状态 新手引导 可用性",
  ],
  [
    "engineering:standup",
    "整理工作进展",
    "把近期工作整理成已完成、接下来要做和需要协助的事项。",
    "日报 周报 进度 汇报 会议 站会 早会 记录 总结 任务",
  ],
  [
    "documents:documents",
    "制作 Word 文档",
    "创建或编辑文档，调整内容和排版。",
    "word docx 报告 撰写 简历",
  ],
  [
    "presentations:presentations",
    "制作演示文稿",
    "把材料组织成 PowerPoint 或 Google 幻灯片。",
    "ppt pptx powerpoint 演示 汇报 答辩 幻灯片 讲稿",
  ],
  [
    "pdf:pdf",
    "处理 PDF 文档",
    "阅读、制作 PDF，检查页面渲染效果。",
    "pdf 文件 报告 阅读",
  ],
  [
    "codex-ppt",
    "制作图文幻灯片",
    "把文章、报告或论文做成风格统一的图片式演示文稿。",
    "ppt pptx powerpoint 汇报 答辩",
  ],
  [
    "engineering:documentation",
    "编写技术说明",
    "为产品或程序撰写使用指南、接口说明和维护文档。",
    "教程 说明书 指南 编程 README",
  ],
  [
    "customer-support:kb-article",
    "编写帮助文章",
    "把已解决的问题整理成可复用的操作步骤和常见问答。",
    "知识库 FAQ 说明书 教程",
  ],
  [
    "template-creator:template-creator",
    "制作个人模板",
    "参考已有材料，创建或更新可重复使用的模板。",
    "报告 样式",
  ],
  [
    "pdf-viewer:view-pdf",
    "查看 PDF",
    "在支持交互式预览的环境中浏览 PDF 文件。",
    "文件 文档 阅读",
  ],
]);
group("planning", [
  [
    "plan:plan",
    "比较方案",
    "一起梳理目标和取舍，写出一份简短的行动计划。",
    "规划 选择 决策 项目 策划 比较 安排",
  ],
  [
    "productivity:task-management",
    "整理待办事项",
    "用共享的任务清单记录工作，跟踪进度。",
    "整理 任务 清单 待办 todo 计划 安排",
  ],
  ["goal", "设定目标", "为 Codex 设定需要持续推进的目标。", "任务 计划 执行"],
  [
    "productivity:start",
    "搭建工作看板",
    "初始化任务管理工具，打开工作看板。",
    "任务 初始化 开始",
  ],
  [
    "productivity:update",
    "同步工作进度",
    "结合近期活动更新待办事项和工作记录。",
    "任务 跟进 日报",
  ],
  [
    "productivity:memory-management",
    "整理工作背景",
    "管理常用简称、同事和项目信息，帮助理解后续任务。",
    "记忆 信息",
  ],
  [
    "customer-support:ticket-triage",
    "给客户问题分级",
    "判断工单的紧急程度，安排优先顺序。",
    "客服 工单 优先级",
  ],
  [
    "customer-support:customer-escalation",
    "整理待升级的问题",
    "把复杂客户问题和影响整理给工程、产品或管理人员。",
    "客服 工单 转交 升级",
  ],
  [
    "customer-support:customer-research",
    "调查客户问题",
    "对照多个来源，整理客户问题的背景和证据。",
    "客服 工单 调研",
  ],
  [
    "harness-plan",
    "规划开发项目",
    "调研需求，拆分任务并跟踪开发计划。",
    "开发 规划 编程",
  ],
  [
    "harness-plan-brief",
    "制作项目计划简报",
    "在动手实施前，把开发方案做成易读的网页简报。",
    "汇报 规划",
  ],
  [
    "harness-progress",
    "制作项目进度页",
    "生成网页进度表，便于查看开发任务的完成情况。",
    "项目 进度 汇报",
  ],
  [
    "harness-accept",
    "制作验收演示",
    "在交付前做一份面向使用者的网页演示。",
    "开发 验收 项目",
  ],
  [
    "harness-sync",
    "核对任务进度",
    "比对开发计划和当前实现，找出未同步的改动。",
    "任务 项目",
  ],
]);
group("data", [
  [
    "data:analyze",
    "分析数据",
    "从一组数字或一张表中找出变化，并解释结果。",
    "数据分析 比较 趋势 汇总 数字 营收 销量 统计",
  ],
  [
    "spreadsheets:spreadsheets",
    "制作电子表格",
    "创建或修改电子表格，准备 Excel 或 Google 表格文件。",
    "Excel xlsx csv 整理表格 工作表 表格制作 公式",
  ],
  [
    "data:explore-data",
    "检查数据概况",
    "查看字段分布、缺失值和异常记录。",
    "数据清洗 数据分析 表格 统计",
  ],
  [
    "data:build-dashboard",
    "制作数据看板",
    "把图表、筛选器和明细表放到可交互的网页上。",
    "图表 可视化 数据分析 仪表盘",
  ],
  [
    "data:statistical-analysis",
    "做统计分析",
    "计算描述性统计量，检查趋势、异常值和差异。",
    "数据分析 统计学 相关性",
  ],
  [
    "data:validate-data",
    "复核分析结果",
    "核对计算方法、数据准确性和潜在偏差。",
    "校验 数据分析 质检",
  ],
  [
    "data:create-viz",
    "绘制数据图表",
    "用 Python 把查询结果或数据整理成清晰的图表。",
    "可视化 画图 折线图 柱状图 统计图 数据分析",
  ],
  [
    "data:data-visualization",
    "选择图表并绘制",
    "用 Python 制作适合展示数据规律的可视化图形。",
    "图表 可视化 画图 折线图 柱状图 数据分析",
  ],
  [
    "spreadsheets:excel-live-control",
    "操作桌面 Excel",
    "在能连接到 Excel 的环境中操作已打开的工作簿。",
    "表格 工作表",
  ],
  [
    "data:sql-queries",
    "编写数据库查询",
    "根据所用数据库的语法撰写 SQL 查询。",
    "代码 sql 数据库 数据分析",
  ],
  [
    "data:write-query",
    "优化 SQL 查询",
    "把问题转成适合目标数据库的查询语句。",
    "代码 sql 数据库 数据分析",
  ],
  [
    "data:data-context-extractor",
    "整理业务数据知识",
    "提炼业务术语和数据背景，帮助团队复用分析方法。",
    "指标 数据分析",
  ],
]);
group("design", [
  [
    "drawio:drawio",
    "绘制流程图",
    "把步骤、系统结构或关系画成可编辑的示意图。",
    "架构图 拓扑图 画图 流程图 思维导图 draw.io",
  ],
  [
    "imagegen",
    "生成或修改图片",
    "根据描述制作配图，或按要求编辑已有图片。",
    "画图 生图 插图 图片生成 修图 绘图",
  ],
  [
    "design:design-critique",
    "评审界面设计",
    "检查页面是否好用、重点是否突出、样式是否一致。",
    "可用性 UI 体验 视觉 美观",
  ],
  [
    "design:user-research",
    "规划用户访谈",
    "确定用户调研的目标、提问方式和分析方法。",
    "访谈问卷 调研 体验 访谈",
  ],
  [
    "design:research-synthesis",
    "整理访谈记录",
    "从用户调研材料中归纳共同问题和改进建议。",
    "纪要 总结 调研 用户 体验",
  ],
  [
    "design:accessibility-review",
    "检查无障碍体验",
    "对照无障碍标准检查界面，找出阅读和操作障碍。",
    "可用性 UI 设计",
  ],
  [
    "design:design-system",
    "整理设计规范",
    "检查并记录界面中的组件、样式和使用规则。",
    "美观 UI 设计系统",
  ],
  [
    "design:design-handoff",
    "准备设计交付说明",
    "从设计稿提取开发人员实现页面所需的细节。",
    "UI 标注 开发",
  ],
  [
    "drawio-live",
    "协作编辑示意图",
    "在浏览器里与助手轮流修改 draw.io 图形。",
    "架构图 拓扑图 画图 流程图",
  ],
  [
    "visualize:visualize",
    "制作互动图示",
    "把概念或数据做成可以操作和探索的图形。",
    "图表 可视化 画图 图解",
  ],
  [
    "visualize",
    "绘制简明图解",
    "用小型图表或示意图解释一段内容。",
    "可视化 图表 图解 画图",
  ],
  [
    "canvas",
    "创建交互页面",
    "在支持 Codex 画布的环境中制作可操作的 React 页面。",
    "网页 原型 界面",
  ],
]);
group("research", [
  [
    "research-paper-writing",
    "撰写和修改论文",
    "起草学术论文，或逐段改进已有章节的表达。",
    "文章 写作 润色 英文 摘要 学术 文献 论文写作",
  ],
  [
    "academic-research-suite",
    "辅助学术研究",
    "按研究阶段选用学术工作流程，帮助整理和推进课题。",
    "调研 文献 学术 研究 综述 论文 科研",
  ],
  [
    "scientific-visualization",
    "制作科研图表",
    "绘制或检查论文中的数据图，关注准确性和可读性。",
    "学术 画图 可视化 科学 绘图",
  ],
  [
    "figgenie-paper-diagram",
    "绘制论文方法图",
    "用 SVG 表达论文里的系统架构或方法概览。",
    "论文 架构图 方法图 流程图 画图 绘图",
  ],
  [
    "paper-spine",
    "串联论文任务",
    "按 PaperSpine 的研究流程组织论文相关工作。",
    "研究 写作 论文",
  ],
  [
    "autoresearch",
    "围绕目标反复改进",
    "设定目标，根据每一轮的结果继续尝试和调整。",
    "自动研究 实验 迭代 自动化",
  ],
]);
group("code", [
  [
    "engineering:code-review",
    "检查代码",
    "检查代码改动中的逻辑错误、性能和安全问题。",
    "代码审查 编程 开发 bug 评审",
  ],
  [
    "engineering:debug",
    "排查程序报错",
    "复现错误、定位原因，提出修复和验证方法。",
    "调试 修复 bug 代码 开发 编程 故障",
  ],
  [
    "engineering:testing-strategy",
    "设计测试方案",
    "为程序列出测试重点、验证方式和边界情况。",
    "用例 质量 开发 编程 代码",
  ],
  [
    "engineering:system-design",
    "设计系统架构",
    "规划系统各部分的职责、连接方式和取舍。",
    "架构 方案 开发 编程",
  ],
  [
    "engineering:architecture",
    "记录架构决策",
    "说明技术方案的选择依据、备选方案和影响。",
    "方案 开发 编程",
  ],
  [
    "engineering:tech-debt",
    "整理技术债",
    "找出影响维护的遗留问题，并排定改进顺序。",
    "代码 重构 开发",
  ],
  [
    "engineering:incident-response",
    "处理系统故障",
    "整理故障情况、应对步骤和后续复盘。",
    "事故 排错 复盘 开发",
  ],
  [
    "engineering:deploy-checklist",
    "上线前检查",
    "逐项核对发布前应完成的准备工作。",
    "部署 清单 代码 开发",
  ],
  [
    "review",
    "复查代码改动",
    "调用专门的代码审查助手检查本次修改。",
    "代码 评审 编程",
  ],
  [
    "review-agent",
    "查找代码缺陷",
    "在改动中查找具体可修复的问题。",
    "代码 评审 bug 编程",
  ],
  [
    "review-bugbot",
    "用 Bugbot 查错",
    "请 Bugbot 审核代码变化，定位潜在缺陷。",
    "代码 评审 bug 编程",
  ],
  [
    "review-security",
    "检查代码安全",
    "请安全审查助手核对代码改动中的风险。",
    "代码 评审 编程",
  ],
  [
    "ci",
    "排查自动构建失败",
    "检查持续集成中的测试和构建错误。",
    "流水线 报错 自动化",
  ],
  [
    "autopilot",
    "跟进合并请求",
    "处理代码评审意见、冲突和自动测试错误。",
    "PR 代码 开发",
  ],
  [
    "split-to-prs",
    "把改动拆成多次提交",
    "把当前工作划分成便于逐一审查的合并请求。",
    "PR 代码 开发",
  ],
  [
    "cursor-ask",
    "向 Cursor 提问",
    "只读分析代码、设计或实现思路。",
    "编程 开发",
  ],
  [
    "cursor-do",
    "交给 Cursor 修改",
    "在独立工作区中交给 Cursor 处理一项修改。",
    "代码 编程 开发",
  ],
  [
    "cursor-review",
    "用 Cursor 复核代码",
    "请 Cursor 针对改动提供另一份审查意见。",
    "代码 编程 开发",
  ],
  [
    "harness-review",
    "多角度审查项目",
    "核对代码、任务范围和交付质量。",
    "代码 评审 测试",
  ],
  [
    "breezing",
    "协作执行开发任务",
    "按 Harness 工作流程分配并执行开发任务。",
    "开发 多助手",
  ],
  [
    "harness-work",
    "执行开发计划",
    "按项目计划推进代码实现与验证。",
    "编程 开发 自动化",
  ],
  [
    "harness-release",
    "自动发布项目版本",
    "根据变更记录和代码仓库准备版本发布。",
    "版本 开发 自动化",
  ],
  [
    "deploy-with-vercel",
    "发布到 Vercel",
    "将代码仓库连接到 Vercel 项目并部署。",
    "网页 部署 发布 开发",
  ],
  [
    "new-repo",
    "新建代码仓库",
    "给当前项目创建 Codex 托管仓库并推送代码。",
    "开发 git",
  ],
  [
    "sdk",
    "接入 Codex 开发工具",
    "为应用、脚本或自动化流程集成 Codex SDK。",
    "编程 开发",
  ],
]);
group("tools", [
  [
    "automate",
    "创建自动化任务",
    "为 Codex 配置按条件或时间运行的任务。",
    "自动执行 定时 提醒 重复",
  ],
  [
    "loop",
    "定期重复操作",
    "按固定或可变间隔重复一条指令或一个技能。",
    "定时 自动化 循环",
  ],
  [
    "agent-browser",
    "操作浏览器",
    "通过 agent-browser 工具浏览页面，执行网页操作。",
    "网页 浏览 自动化 网站",
  ],
  [
    "openai-docs",
    "查询 OpenAI 用法",
    "解答 Codex、ChatGPT 使用和 API 初次配置问题。",
    "说明书 教程 帮助",
  ],
  ["skill-creator", "设计技能", "帮助创建或更新一个技能。", "创建 自定义 新建"],
  [
    "create-skill",
    "编写 Codex 技能",
    "组织技能指令并编写 SKILL.md 文件。",
    "创建 自定义 新建",
  ],
  [
    "skill-installer",
    "安装 Codex 技能",
    "从官方列表或代码仓库安装技能。",
    "下载 导入",
  ],
  [
    "migrate-to-skills",
    "把已有规则转成技能",
    "迁移 Codex 规则和快捷命令。",
    "转换 指令",
  ],
  [
    "create-subagent",
    "创建专用助手",
    "为特定工作定制另一个助手。",
    "角色 多助手",
  ],
  [
    "create-hook",
    "设置自动触发操作",
    "配置 Codex 在特定事件发生时执行的动作。",
    "自动化 脚本",
  ],
  [
    "create-rule",
    "保存长期规则",
    "设置反复使用的 Codex 工作偏好。",
    "指令 偏好",
  ],
  [
    "create-statusline",
    "制作命令行状态栏",
    "为 Codex 终端创建自定义状态信息。",
    "技术 配置",
  ],
  [
    "statusline",
    "调整终端状态栏",
    "设置命令行界面底部显示的信息。",
    "技术 配置",
  ],
  [
    "update-cli-config",
    "修改命令行配置",
    "查看和更新 Codex 命令行设置。",
    "技术 配置",
  ],
  [
    "update-cursor-settings",
    "修改编辑器设置",
    "调整 Cursor 或 VS Code 的用户偏好。",
    "技术 配置",
  ],
  [
    "cursor-setup",
    "配置 Cursor 连接",
    "安装或检查 Harness 使用的 Cursor 服务。",
    "技术 配置",
  ],
  [
    "harness-setup",
    "初始化 Harness 项目",
    "配置开发工具、技能和项目记忆。",
    "开发 初始化",
  ],
  [
    "harness-loop",
    "持续运行开发任务",
    "交给 Harness 在后台反复执行较长的开发流程。",
    "自动化 编程",
  ],
  [
    "cc-update-review",
    "检查工具升级影响",
    "核对 Claude 或 Codex 更新后的功能衔接。",
    "开发 版本",
  ],
  [
    "failure-codifier",
    "归纳反复出现的错误",
    "从执行日志中提取常见的失败模式。",
    "复盘 日志",
  ],
  [
    "maintenance",
    "整理开发记录",
    "清理和归档开发计划、会话日志等项目记录。",
    "文件 归档",
  ],
  ["memory", "管理项目记忆", "整理决策和常用信息，便于跨工具查找。", "记录"],
  [
    "onboard",
    "设置 Codex 初始偏好",
    "根据工作习惯配置初始使用方式。",
    "新手 入门 设置",
  ],
  [
    "origin",
    "维护仓库命令行工具",
    "安装、登录或修复托管仓库的 origin 工具。",
    "配置 git",
  ],
  ["rename-chat", "重命名对话", "根据对话内容修改当前会话标题。", "聊天 标题"],
  ["session-send", "向其他会话发消息", "给另一场会话传递通知或请求。", "转交"],
  [
    "share",
    "备份或分享项目",
    "在 Codex 中创建有版本记录的项目副本。",
    "保存 仓库",
  ],
  ["shell", "运行终端命令", "直接执行用户明确指定的命令行操作。", "脚本 代码"],
  [
    "cowork-plugin-management:cowork-plugin-customizer",
    "定制协作插件",
    "根据团队工具和工作方式修改现有插件。",
    "设置 配置",
  ],
  [
    "cowork-plugin-management:create-cowork-plugin",
    "创建协作插件",
    "从零开始编写 Cowork 插件。",
    "设置 配置",
  ],
]);

group("planning", [
  [
    "define-goal",
    "目标与成功标准界定（OpenAI）",
    "开工前把模糊想法落成可度量的目标、边界与完成条件。",
    "openai 目标 需求 边界 规划",
  ],
  [
    "idea-refine",
    "想法打磨与追问（Addy）",
    "通过结构化追问暴露假设盲区，把初步点子打磨成可执行方案。",
    "构思 头脑风暴 方案 规划",
  ],
  [
    "spec-driven-development",
    "规格驱动开发（Spec-Driven）",
    "先写清晰规格与接口契约，再围绕规格分步实现与验证。",
    "spec 规格 架构 工程 开发",
  ],
  [
    "planning-and-task-breakdown",
    "任务拆解与排期（Addy）",
    "将复杂工程拆成依赖清晰、可独立验证的小步骤。",
    "拆解 计划 任务 工程",
  ],
  [
    "context-engineering",
    "上下文工程优化（Addy）",
    "精简与组织给 AI 代理的上下文材料，提升准确率并减少冗余 token。",
    "context 提示词 上下文 agent 优化",
  ],
]);
group("code", [
  [
    "code-review-and-quality",
    "深度代码审查（Addy）",
    "系统检查逻辑缺陷、边界条件、性能与可维护性，给出最小修改建议。",
    "审查 review 代码 质量",
  ],
  [
    "debugging-and-error-recovery",
    "系统化排错与恢复（Addy）",
    "先复现并定位根因，再做最小可靠修复，避免盲目试错。",
    "debug 排错 报错 修复 bug",
  ],
  [
    "security-and-hardening",
    "安全审计与加固（Addy）",
    "核查权限越界、注入风险、凭据泄露与本地服务暴露问题。",
    "安全 审计 权限 加固",
  ],
  [
    "webapp-testing",
    "Web 应用端到端测试（Anthropic）",
    "针对本地 Web 应用设计自动化验证流程与关键路径断言。",
    "测试 浏览器 验证 web",
  ],
  [
    "mcp-builder",
    "MCP 服务开发（Anthropic）",
    "规范设计与实现高质量 MCP 工具接口、参数校验与错误处理。",
    "mcp 插件 工具 开发",
  ],
  [
    "cli-creator",
    "CLI 命令行工具设计（OpenAI）",
    "设计易用、参数规范、报错清晰的命令行程序。",
    "cli 终端 命令行 工具",
  ],
  [
    "gh-fix-ci",
    "GitHub CI 失败诊断（OpenAI）",
    "分析持续集成失败日志，定位根因并给出修复方案。",
    "github ci 报错 修复",
  ],
  [
    "gh-address-comments",
    "处理 PR 审查意见（OpenAI）",
    "逐条核对并妥善处理 Pull Request 中的代码评审意见。",
    "github pr 评审 审查",
  ],
  [
    "jupyter-notebook",
    "Jupyter 实验笔记本（OpenAI）",
    "编写结构清晰、可复现的 Python 数据分析与实验 Notebook。",
    "jupyter notebook python 数据 实验",
  ],
  [
    "skill-creator",
    "编写高质量 Skill（Anthropic）",
    "按开放 SKILL.md 规范编写清晰、低噪音、可复用的自定义技能。",
    "skill 技能 模板 创建",
  ],
]);

group("harness", [
  [
    "harness-plan",
    "Harness 规划（Plan）",
    "先调查现状，产出 spec 范围、拆解步骤（Plans.md）、验收标准与风险清单，确认后再动手。",
    "harness plan 规划 方案 拆解 验收标准",
  ],
  [
    "harness-work",
    "Harness 执行（Work）",
    "严格按已确认计划推进实现与验证，支持单任务到多步执行，结果附真实校验记录。",
    "harness work 实现 执行 开发 落地",
  ],
  [
    "harness-review",
    "Harness 独立审查（Review）",
    "与实现者隔离的只读审查，从安全、边界、正确性与可维护性列出必改与建议项。",
    "harness review 审查 代码检查 安全",
  ],
  [
    "harness-sync",
    "Harness 状态同步（Sync）",
    "核对计划清单与当前代码实现，找出进度偏移、遗漏项与下一步最小动作。",
    "harness sync 同步 进度 核对",
  ],
  [
    "harness-release",
    "Harness 验收发布（Release）",
    "只基于已跑通的实测证据整理版本变更日志、回归核对表与发布前检查。",
    "harness release 发布 验收 changelog",
  ],
  [
    "harness-accept",
    "Harness 验收核对（Accept）",
    "逐条对照验收标准检查交付物与证据，防止漏项或未测先结。",
    "harness accept 验收 核查",
  ],
  [
    "harness-loop",
    "Harness 自动迭代环（Loop）",
    "在明确边界内执行“实现 → 测试 → 修正”受控循环，直至达标或触发止损。",
    "harness loop 循环 自动修复 迭代",
  ],
  [
    "harness-plan-brief",
    "Harness 需求简报",
    "把模糊想法快速提炼成简洁清晰的立项简报与约束边界。",
    "harness brief 需求 简报",
  ],
  [
    "harness-progress",
    "Harness 进度追踪",
    "汇总当前计划的执行状态、阻塞项与已完成里程碑。",
    "harness progress 进度 追踪",
  ],
  [
    "harness-setup",
    "Harness 项目初始化",
    "为仓库配置 Harness 规范、边界规则与计划文件结构。",
    "harness setup 初始化 配置",
  ],
]);

const starters = [
  "harness-plan",
  "harness-work",
  "harness-review",
  "apple-design",
  "frontend-design",
  "emil-design-eng",
  "spec-driven-development",
  "code-review-and-quality",
  "doc-coauthoring",
  "anti-defensive-writing",
  "engineering:standup",
  "data:analyze",
  "design:ux-copy",
  "plan:plan",
  "engineering:code-review",
  "research-paper-writing",
  "customer-support:draft-response",
  "productivity:task-management",
  "drawio:drawio",
  "presentations:presentations",
  "spreadsheets:spreadsheets",
  "documents:documents",
  "engineering:debug",
  "design:design-critique",
  "data:explore-data",
];
const order = [...descriptions.keys()];
function describe(x: Skill) {
  const key = x.name.toLowerCase();
  const entry = x.source === "自建" ? undefined : descriptions.get(key);
  const category = entry?.category ?? "other";
  const title = entry?.title || x.name;
  const purpose =
    entry?.purpose || x.description || "打开说明查看这项技能的具体用法。";
  const rank = entry
    ? starters.includes(key)
      ? starters.indexOf(key)
      : starters.length + order.indexOf(key)
    : x.source === "自建"
      ? -1
      : 1000;
  const words = [
    key,
    x.source,
    x.description,
    title,
    purpose,
    entry?.tags,
    categories[category].name,
  ]
    .join(" ")
    .toLowerCase();
  return { ...x, category, title, purpose, rank, words };
}

export function useLibrary(api, online) {
  const [data, set] = useState<any>({ items: [] }),
    [loading, setLoading] = useState(true);
  async function refresh(force = false) {
    setLoading(true);
    try {
      set(await api("skills", { refresh: force }));
    } catch (e: any) {
      set((previous) => ({ ...previous, notice: e.message }));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (online) refresh();
  }, [online]);
  return { ...data, loading, refresh, set };
}
type Filter = "all" | "favorites" | "chosen" | Category;
export function SkillPicker({
  lib,
  api,
  provider,
  value,
  save,
  back,
  notify,
  persist = true,
  initialFresh = false,
  temporary = undefined as undefined | ((skills: string[], fresh: boolean) => void),
}) {
  const [q, Q] = useState(""),
    [chosen, C] = useState<string[]>(value),
    [fresh, setFresh] = useState<boolean>(initialFresh),
    [filter, F] = useState<Filter>("all"),
    [source, setSource] = useState(""),
    [detail, D] = useState<any>(null),
    [form, A] = useState<any>(null),
    [ghModal, setGhModal] = useState<any>(null),
    [syncPreview, setSyncPreview] = useState<any>(null),
    [diffSlug, setDiffSlug] = useState<string>(""),
    [busy, B] = useState(false),
    [showHelp, H] = useState(false);
  const [stars, S] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.yxStars || "[]");
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  });
  const input = useRef<HTMLInputElement>(null),
    results = useRef<HTMLDivElement>(null),
    lastScroll = useRef(0);
  const entries = useMemo(
    () => (lib.items as Skill[]).map(describe),
    [lib.items],
  );
  const sources = [...new Set(entries.map((x) => x.source))];
  const keyword = q.trim().toLowerCase();
  const terms = keyword.split(/\s+/);
  const subset = entries.filter(
    (x) =>
      (!source || source === x.source) &&
      terms.every((t) => x.words.includes(t)),
  );
  const match = (x, f: Filter) =>
    f === "all" ||
    (f === "chosen"
      ? chosen.includes(x.id)
      : f === "favorites"
        ? stars.includes(x.id)
        : x.category === f);
  const score = (x) =>
    Number(stars.includes(x.id)) * 2000 -
    x.rank +
    (keyword
      ? x.name.toLowerCase() === keyword || x.title === keyword
        ? 20000
        : x.title.includes(keyword) || x.name.toLowerCase().includes(keyword)
          ? 10000
          : x.purpose.includes(keyword)
            ? 6000
            : 0
      : 0);
  const filtered = subset
    .filter((x) => match(x, filter))
    .sort((a, b) => score(b) - score(a));
  const toggle = (id: string) => {
    if (chosen.includes(id)) {
      C(chosen.filter((k) => k !== id));
      return true;
    }
    if (chosen.length >= 8) {
      notify("最多可选 8 个技能，先移除一个再试。");
      return false;
    }
    C([...chosen, id]);
    return true;
  };
  function favorite(id: string) {
    const next = stars.includes(id)
      ? stars.filter((k) => k !== id)
      : [id, ...stars];
    S(next);
    try {
      localStorage.yxStars = JSON.stringify(next);
    } catch {
      notify("只能在当前页面保存收藏。");
    }
  }
  function remember() {
    lastScroll.current = results.current?.scrollTop || 0;
  }
  useEffect(() => {
    if (!detail && !form && results.current)
      results.current.scrollTop = lastScroll.current;
  }, [detail, form]);
  async function view(x) {
    remember();
    try {
      D({ ...x, ...(await api("skill_preview", { id: x.id })) });
    } catch (e: any) {
      notify(e.message);
    }
  }
  const [syncing, setSyncing] = useState(false);
  async function previewOfficialSync() {
    setSyncing(true);
    try {
      const preview = await api("skill_sync_preview", {});
      const changed = (preview.items || [])
        .filter((x: any) => x.status !== "unchanged")
        .map((x: any) => x.slug);
      setSyncPreview({ ...preview, selected: changed });
      setDiffSlug(changed[0] || "");
    } catch (e: any) {
      notify(e.message);
    } finally {
      setSyncing(false);
    }
  }
  async function applyOfficialSync() {
    if (!syncPreview) return;
    setSyncing(true);
    try {
      const result = await api("skill_sync_apply", {
        token: syncPreview.token,
        slugs: syncPreview.selected,
      });
      lib.set(result);
      setSyncPreview(null);
      notify(`已应用 ${result.synced} 项官方技能更新`);
    } catch (e: any) {
      notify(e.message);
    } finally {
      setSyncing(false);
    }
  }
  async function previewGithubInstall(rawUrl: string) {
    if (!rawUrl.trim()) return;
    setGhModal((prev: any) => ({ ...prev, loading: true, error: "" }));
    try {
      const preview = await api("skill_install_preview", { url: rawUrl.trim() });
      const slugs = (preview.items || []).map((x: any) => x.slug);
      setGhModal({
        url: rawUrl.trim(),
        loading: false,
        error: "",
        preview,
        selected: slugs,
      });
      setDiffSlug(slugs[0] || "");
    } catch (e: any) {
      setGhModal((prev: any) => ({
        ...prev,
        loading: false,
        error: e.message || "解析 GitHub 链接失败",
      }));
    }
  }
  async function applyGithubInstall() {
    if (!ghModal?.preview) return;
    setGhModal((prev: any) => ({ ...prev, applying: true, error: "" }));
    try {
      const res = await api("skill_install_apply", {
        token: ghModal.preview.token,
        slugs: ghModal.selected,
      });
      lib.set(res);
      const added = (res.installedIds || []).filter(
        (id: string) => !chosen.includes(id),
      );
      if (added.length) {
        C([...chosen, ...added].slice(0, 8));
      }
      setGhModal(null);
      notify(
        `已安装 ${res.installed?.length || 0} 项技能并加入技能库` +
          (added.length ? "（已自动勾选）" : ""),
      );
    } catch (e: any) {
      setGhModal((prev: any) => ({
        ...prev,
        applying: false,
        error: e.message || "安装失败",
      }));
    }
  }
  async function create() {
    B(true);
    try {
      const result = await api("skill_create", form);
      lib.set(result);
      A(null);
      F("all");
      setSource("自建");
      Q("");
      lastScroll.current = 0;
      if (chosen.length < 8) {
        C([...chosen, result.created]);
        notify("已保存到技能库，并加入当前选择。");
      } else notify("已保存到技能库。请先移除一个已选技能。");
    } catch (e: any) {
      notify(e.message);
    } finally {
      B(false);
    }
  }
  function resetSearch() {
    F("all");
    setSource("");
    Q("");
    input.current?.focus();
  }
  const tabs: [Filter, string, typeof Star][] = [
    ["all", "全部技能", LayoutGrid],
    ["favorites", "我的收藏", Star],
    ["chosen", "已选", CheckCheck],
  ];
  const navItem = ([key, name, Icon]: [Filter, string, typeof Star]) => (
    <button key={key} aria-pressed={filter === key} onClick={() => F(key)}>
      <Icon />
      <span>{name}</span>
      <small>{subset.filter((x) => match(x, key)).length}</small>
    </button>
  );
  const modeDescription =
    provider === "codex"
      ? "原生技能由 Codex 直接调用。指令模式会把技能说明随任务发给模型。"
      : "Antigravity 使用指令模式，会把技能说明随任务发给模型。";
  const example = {
    name: "整理会议纪要",
    description: "把讨论记录变成方便跟进的清单",
    body: "先用一句话概括会议结论，再按「待办、负责人、截止日期」列出表格。原文没提到的信息写待确认。最后单列还没有结论的问题。",
  };
  if (ghModal)
    return (
      <div className="skillForm skillInstall">
        <button
          type="button"
          className="link"
          disabled={ghModal.loading || ghModal.applying}
          onClick={() => setGhModal(null)}
        >
          <ArrowLeft />
          返回技能库
        </button>
        <div className="skillHeading">
          <h3>从 GitHub 安装技能 / Harness</h3>
        </div>
        <p className="muted">
          粘贴 GitHub 仓库、子目录或 `SKILL.md` 链接（例如 `https://github.com/owner/repo`），系统会自动扫描并先展示差异、来源、版本与许可证，确认后才落盘。
        </p>
        <div className="ghUrlRow">
          <input
            autoFocus
            spellCheck={false}
            placeholder="https://github.com/owner/repo 或 owner/repo"
            value={ghModal.url || ""}
            disabled={ghModal.loading || ghModal.applying}
            onChange={(e) =>
              setGhModal((prev: any) => ({ ...prev, url: e.target.value }))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                void previewGithubInstall(ghModal.url || "");
              }
            }}
          />
          <button
            type="button"
            className="solid"
            disabled={ghModal.loading || ghModal.applying || !(ghModal.url || "").trim()}
            onClick={() => void previewGithubInstall(ghModal.url || "")}
          >
            {ghModal.loading ? "正在解析…" : "解析并预览"}
          </button>
        </div>
        <div className="ghPresets">
          <small>常用官方仓库：</small>
          {[
            "Chachamaru127/claude-code-harness",
            "anthropics/skills",
            "openai/skills",
            "emilkowalski/skills",
            "addyosmani/agent-skills",
          ].map((repo) => (
            <button
              type="button"
              key={repo}
              onClick={() => {
                setGhModal((prev: any) => ({ ...prev, url: "https://github.com/" + repo }));
                void previewGithubInstall("https://github.com/" + repo);
              }}
            >
              {repo}
            </button>
          ))}
        </div>
        {ghModal.error && <p className="skillAlert">{ghModal.error}</p>}
        {ghModal.preview && (
          <div className="ghPreviewBox">
            <div className="ghMetaBar">
              <GitBranch />
              <b>{ghModal.preview.repo}</b>
              <span className="provTag">版本 {ghModal.preview.version}</span>
              <span className="provTag">许可证 {ghModal.preview.license}</span>
              <div className="grow" />
              <small>发现 {ghModal.preview.items.length} 项技能</small>
            </div>
            <div className="ghItemList">
              {ghModal.preview.items.map((item: any) => {
                const checked = (ghModal.selected || []).includes(item.slug);
                const showing = diffSlug === item.slug;
                return (
                  <div className="ghItemRow" key={item.slug}>
                    <div className="ghItemHead">
                      <label>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setGhModal((prev: any) => ({
                              ...prev,
                              selected: checked
                                ? prev.selected.filter((s: string) => s !== item.slug)
                                : [...prev.selected, item.slug],
                            }))
                          }
                        />
                        <b>{item.name}</b>
                        <span className={"ghStatus " + item.status}>
                          {item.status === "new"
                            ? "新增"
                            : item.status === "updated"
                              ? "有更新"
                              : "已是最新"}
                        </span>
                      </label>
                      <button
                        type="button"
                        className="link"
                        onClick={() => setDiffSlug(showing ? "" : item.slug)}
                      >
                        {showing ? "收起内容" : item.diff ? "查看差异" : "查看指令"}
                      </button>
                    </div>
                    {item.description && <small>{item.description}</small>}
                    {showing && (
                      <pre className="diff ghDiff">
                        {item.diff || item.bodyPreview}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="actions">
              <small>仅安装纯文本 SKILL.md，不执行外部脚本。</small>
              <div className="grow" />
              <button
                type="button"
                className="light"
                onClick={() => setGhModal(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="solid"
                disabled={ghModal.applying || !(ghModal.selected || []).length}
                onClick={applyGithubInstall}
              >
                <Check />
                {ghModal.applying
                  ? "正在安装…"
                  : `确认安装所选 · ${(ghModal.selected || []).length}`}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  if (syncPreview) {
    const changedItems = (syncPreview.items || []).filter(
      (x: any) => x.status !== "unchanged",
    );
    return (
      <div className="skillForm skillInstall">
        <button
          type="button"
          className="link"
          disabled={syncing}
          onClick={() => setSyncPreview(null)}
        >
          <ArrowLeft />
          返回技能库
        </button>
        <div className="skillHeading">
          <h3>官方技能更新差异预览</h3>
          <small>
            新增 {syncPreview.summary.new} · 有改动 {syncPreview.summary.updated} · 无变化{" "}
            {syncPreview.summary.unchanged}
          </small>
        </div>
        <p className="muted">
          技能会直接影响助手的行为与文件编辑建议，请先核对变动内容，确认后再写入本机技能库。
        </p>
        {!changedItems.length ? (
          <div className="empty">
            <CheckCheck />
            <b>所有官方精选与 Harness 技能均为最新版本</b>
            <p>无需覆盖任何文件。</p>
          </div>
        ) : (
          <div className="ghItemList">
            {changedItems.map((item: any) => {
              const checked = (syncPreview.selected || []).includes(item.slug);
              const showing = diffSlug === item.slug;
              return (
                <div className="ghItemRow" key={item.slug}>
                  <div className="ghItemHead">
                    <label>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSyncPreview((prev: any) => ({
                            ...prev,
                            selected: checked
                              ? prev.selected.filter((s: string) => s !== item.slug)
                              : [...prev.selected, item.slug],
                          }))
                        }
                      />
                      <b>{item.slug}</b>
                      <span className={"ghStatus " + item.status}>
                        {item.status === "new" ? "新增" : "有改动"}
                      </span>
                      <span className="provTag">{item.repo}</span>
                      <span className="provTag">{item.license || "官方"}</span>
                    </label>
                    <button
                      type="button"
                      className="link"
                      onClick={() => setDiffSlug(showing ? "" : item.slug)}
                    >
                      {showing ? "收起差异" : "查看 Diff"}
                    </button>
                  </div>
                  {showing && (
                    <pre className="diff ghDiff">{item.diff || "无文本差异"}</pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <div className="actions">
          <div className="grow" />
          <button
            type="button"
            className="light"
            onClick={() => setSyncPreview(null)}
          >
            关闭
          </button>
          {changedItems.length > 0 && (
            <button
              type="button"
              className="solid"
              disabled={syncing || !(syncPreview.selected || []).length}
              onClick={applyOfficialSync}
            >
              <Check />
              {syncing
                ? "正在应用…"
                : `确认应用更新 · ${(syncPreview.selected || []).length}`}
            </button>
          )}
        </div>
      </div>
    );
  }
  if (form)
    return (
      <div className="skillForm skillCreate">
        <button className="link" disabled={busy} onClick={() => A(null)}>
          <ArrowLeft />
          返回技能库
        </button>
        <div className="skillHeading">
          <h3>自建技能</h3>
          <button
            className="light"
            disabled={busy || !!(form.name || form.body || form.description)}
            onClick={() => A(example)}
          >
            填入会议纪要示例
          </button>
        </div>
        <label>
          名称
          <input
            autoFocus
            maxLength={60}
            placeholder="例如，每周复盘"
            value={form.name}
            onChange={(e) => A({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          用途 <small>选填</small>
          <input
            maxLength={500}
            placeholder="什么时候会用到它？"
            value={form.description}
            onChange={(e) => A({ ...form, description: e.target.value })}
          />
        </label>
        <label>
          希望助手怎么做？
          <textarea
            maxLength={40000}
            placeholder="例如，按本周完成、遇到的困难、下周计划整理我的工作记录。原文没提到的信息写待确认。"
            value={form.body}
            onChange={(e) => A({ ...form, body: e.target.value })}
          />
        </label>
        <div className="actions">
          <small>保存在这台 Mac 上。使用时，指令会随任务发给模型。</small>
          <div className="grow" />
          <button
            className="solid"
            disabled={busy || !form.name.trim() || !form.body.trim()}
            onClick={create}
          >
            {busy ? "正在保存…" : "保存技能"}
          </button>
        </div>
      </div>
    );
  if (detail)
    return (
      <div className="skillForm skillDetail">
        <button className="link" autoFocus onClick={() => D(null)}>
          <ArrowLeft />
          返回技能库
        </button>
        <div className="skillHeading">
          <h3>{detail.title}</h3>
          <small>
            {detail.source} · {skillMode(provider, detail)}
          </small>
        </div>
        {(detail.repo || detail.version || detail.license) && (
          <div className="skillProvBar">
            {detail.repo && <span className="provTag">来源：{detail.repo}</span>}
            {detail.version && <span className="provTag">版本：{detail.version}</span>}
            {detail.license && <span className="provTag">许可证：{detail.license}</span>}
            {detail.url && (
              <a href={detail.url} target="_blank" rel="noreferrer" className="provLink">
                查看源仓库
                <ExternalLink />
              </a>
            )}
          </div>
        )}
        <p>{detail.purpose}</p>
        <details>
          <summary>查看原始名称和本机路径</summary>
          <b>{detail.name}</b>
          <small className="detailpath">{detail.path}</small>
          {detail.description && detail.description !== detail.purpose && (
            <small>{detail.description}</small>
          )}
        </details>
        <h4>原始指令</h4>
        <pre tabIndex={0}>{detail.body}</pre>
        <div className="actions">
          <small>
            {skillMode(provider, detail) === "原生"
              ? "由 Codex 原生调用。"
              : "使用时，这份指令会随任务发给模型。"}
            所需工具须另行配置。
          </small>
          <div className="grow" />
          <button
            className="solid"
            onClick={() => {
              if (toggle(detail.id)) D(null);
            }}
          >
            {chosen.includes(detail.id) ? "取消选择" : "选用此技能"}
          </button>
        </div>
      </div>
    );
  return (
    <div className="skillPicker skillLibrary">
      <div className="skillSearch">
        <div>
          <Search />
          <input
            ref={input}
            autoFocus
            type="search"
            aria-label="搜索技能"
            placeholder="想做什么？试试「周报」「润色」「检查代码」"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </div>
        <button
          className="icon"
          title="重新扫描本机技能"
          aria-label="刷新技能库"
          disabled={lib.loading}
          onClick={() => lib.refresh(true)}
        >
          <RefreshCw className={lib.loading ? "spin" : ""} />
        </button>
        <button
          className="light"
          title="粘贴任意 GitHub 技能或 Harness 仓库链接，先预览差异再安装"
          onClick={() => {
            remember();
            setGhModal({ url: "", loading: false, error: "", preview: null, selected: [] });
          }}
        >
          <Link2 />
          从 GitHub 安装
        </button>
        <button
          className="light"
          title="检查 Anthropic、OpenAI、Claude Code Harness 等官方仓库更新并先展示差异"
          disabled={syncing || lib.loading}
          onClick={previewOfficialSync}
        >
          <CloudDownload className={syncing ? "spin" : ""} />
          {syncing ? "检查更新…" : "更新官方技能"}
        </button>
        <button
          className="light"
          onClick={() => {
            remember();
            A({ name: "", description: "", body: "" });
          }}
        >
          <Plus />
          自建技能
        </button>
      </div>
      <div className="skillWorkspace">
        <nav className="skillNav" aria-label="按用途筛选技能">
          {tabs.map(navItem)}
          <div className="skillNavTitle">按用途浏览</div>
          {(Object.keys(categories) as Category[])
            .filter((key) => entries.some((x) => x.category === key))
            .map((key) =>
              navItem([key, categories[key].name, categories[key].icon]),
            )}
        </nav>
        <div className="skillBrowse">
          <div className="skillTools">
            <span>
              {keyword || source
                ? "找到 " + filtered.length + " 个技能"
                : filter === "all"
                  ? "选择做事方法，可多选"
                  : filter === "favorites"
                    ? "收藏的技能"
                    : filter === "chosen"
                      ? "再次点击即可移除"
                      : categories[filter].name}
            </span>
            <div className="grow" />
            <AppleSelect
              ariaLabel="按来源筛选"
              value={source}
              onChange={setSource}
              className="compact"
              menuAlign="right"
              menuMinWidth={150}
              options={[
                { value: "", label: "全部来源" },
                ...sources.map((x) => ({ value: x, label: x })),
              ]}
            />
            <button
              className="skillHelp"
              aria-expanded={showHelp}
              onClick={() => H(!showHelp)}
            >
              <CircleHelp />
              怎么用
            </button>
          </div>
          {showHelp && (
            <div className="skillExplanation">
              <button
                className="icon"
                title="收起说明"
                onClick={() => H(false)}
              >
                <X />
              </button>
              <b>例如，想把周记整理成周报？</b>
              <p>
                搜索「周报」，勾选「整理工作进展」，应用后把周记粘贴到输入框并发送。也可以不选技能，直接对话。
              </p>
              <p>{modeDescription}技能依赖的外部工具需要另行配置。</p>
            </div>
          )}
          {lib.notice && <p className="skillAlert">{lib.notice}</p>}
          <div className="skillResults" ref={results} key={q + filter + source}>
            {!filtered.length && (
              <div className="empty">
                <Boxes />
                <b>
                  {lib.loading
                    ? "正在读取技能库…"
                    : q || source
                      ? "没找到符合条件的技能"
                      : filter === "favorites"
                        ? "点技能右侧的星标，就能在这里找到它"
                        : filter === "chosen"
                          ? "还没有选择技能"
                          : "没有可用的技能"}
                </b>
                {!lib.loading && (
                  <button className="link" onClick={resetSearch}>
                    查看全部技能
                  </button>
                )}
              </div>
            )}
            {filtered.map((x) => {
              const selected = chosen.includes(x.id),
                star = stars.includes(x.id),
                mode = skillMode(provider, x);
              return (
                <div
                  key={x.id}
                  className={"skillRow" + (selected ? " picked" : "")}
                >
                  <button
                    className="skillPick"
                    role="checkbox"
                    aria-checked={selected}
                    onClick={() => toggle(x.id)}
                  >
                    <span className="tick">{selected && <Check />}</span>
                    <span>
                      <span className="skillName">
                        <b>{x.title}</b>
                        {x.name !== x.title && (
                          <span title={x.name}>{x.name}</span>
                        )}
                      </span>
                      <small>{x.purpose}</small>
                      {(x.repo || x.version || x.license) && (
                        <span className="skillProvInline">
                          {[x.repo, x.version, x.license].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </button>
                  <span
                    className="skillOrigin"
                    title={
                      mode === "原生"
                        ? "由 Codex 直接调用"
                        : "将技能指令随任务发给模型"
                    }
                  >
                    {x.source} · {mode}
                  </span>
                  <button
                    className="icon"
                    title="查看技能指令、来源和路径"
                    aria-label={"查看" + x.title + "的指令和路径"}
                    onClick={() => view(x)}
                  >
                    <BookOpen />
                  </button>
                  <button
                    className="icon"
                    title={star ? "取消收藏" : "收藏"}
                    aria-pressed={star}
                    aria-label={(star ? "取消收藏" : "收藏") + x.title}
                    onClick={() => favorite(x.id)}
                  >
                    <Star className={star ? "starred" : ""} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="skillBottom">
        <div className="skillSelection">
          <span>已选 {chosen.length} / 8</span>
          <div className="chosen">
            {chosen.map((id) => {
              const x = entries.find((x) => x.id === id);
              return (
                <button
                  key={id}
                  title={x?.name || "未找到此技能"}
                  onClick={() => toggle(id)}
                >
                  {x?.title || "已失效"}
                  <X />
                </button>
              );
            })}
          </div>
          <button
            className="link"
            disabled={!chosen.length}
            onClick={() => C([])}
          >
            清空选择
          </button>
        </div>
        <div className="actions">
          {temporary ? (
            <label className="freshContextCheck">
              <input
                type="checkbox"
                checked={fresh}
                onChange={(e) => setFresh(e.target.checked)}
              />
              <span>不带历史上下文（独立新语境）</span>
            </label>
          ) : (
            <small>
              {persist
                ? "更改后会开启新对话，旧消息仍保留在这里。"
                : "只对当前步骤生效。清空并应用，这一步就不指定技能。"}
            </small>
          )}
          <div className="grow" />
          <button onClick={back}>取消</button>
          {temporary && (
            <button
              className="light"
              disabled={busy}
              title="所选技能仅对下一条消息生效；是否带入聊天记录由左侧开关单独控制"
              onClick={() => temporary(chosen, fresh)}
            >
              仅本条使用
            </button>
          )}
          <button
            className="solid"
            disabled={busy || (temporary && !chosen.length && !value.length)}
            onClick={async () => {
              B(true);
              try {
                await save(chosen);
              } finally {
                B(false);
              }
            }}
          >
            <Check />
            {temporary
              ? !chosen.length && value.length > 0
                ? "清除默认"
                : `设为窗格默认 · ${chosen.length}`
              : !chosen.length && value.length > 0
                ? "清除技能"
                : `应用选择 · ${chosen.length}`}
          </button>
        </div>
      </div>
    </div>
  );
}
