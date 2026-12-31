# 研序的设计与边界

## 一条任务如何流转

浏览器通过同源 HTTP 发出操作，后端将任务状态与事件写入 SQLite。WebSocket 推送版本变化，界面再取得当前项目快照。即使刷新时漏掉增量，也能依据后端状态重新显示。应用只面向本地单用户。默认只绑定 127.0.0.1，检查 Host、Origin 和随机生成的 HttpOnly 会话 Cookie，前端不在地址栏或存储中保存登录凭据。静态页面与会话初始化入口独立于数据接口。此设计不能隔离同一台电脑上拥有同等权限的其他本地程序。

```text
React 工作台 ── 受保护的 HTTP / WebSocket ── FastAPI
                                         ├─ Engine · 阶段、审批、预算、中断
                                         │   ├─ Codex App Server / stdio
                                         │   ├─ Antigravity ACP / stdio
                                         │   └─ 本地演示
                                         ├─ Store · SQLite + Git + files/ 或 research/
                                         └─ Runner · 只读 WASI / 固定示例
```

| 模块 | 负责的工作 |
| --- | --- |
| backend/server.py | 浏览器会话、项目 API、推送、导入导出 |
| backend/storage.py | 项目快照、事件、路径约束、版本与工作树 |
| backend/agents.py | 官方进程、JSON-RPC、流式文本、权限与取消 |
| backend/engine.py | 独立会话、串行流程、交叉审查、盲评、实验和阶段确认 |
| backend/skills.py | 本地技能库、客户端发现、原生参数与指令模式 |
| backend/workflows.py | 可选步骤、结果交接、确认、改序和重跑 |
| backend/runner.py、guest.py | 冻结校验、配对比较、进程回收和只读执行 |
| backend/lab.py | 可复现的离线示例和结构化数字核查 |
| backend/literature.py | 用户主动发起的 Crossref 文献检索与 DOI 去重 |

## 通用任务和研究项目（统一工作台主骨架 + 可组合科研覆盖层）

系统按软件工程中的单一职责（SRP）、正交性（Orthogonality）、单一事实来源（SSOT）与组合优于重复（Composition over Duplication）原则重构，消除通用任务与 Auto-Research 之间的双套代码与能力割裂：

1. **统一主骨架（Workbench Backbone）**：所有项目（`kind="general"` 与 `kind="research"`）共享同一套前端壳层（`Workspace.tsx` + 统一 `Pane`）与后端能力总线（`server.py` + `engine.py`）。无论通用任务还是真实研究项目，四个窗格的 `p["panes"][0..3]` 均为客户端（Codex / Antigravity / Claude Code）、模型 ID、推理档位（Effort）、角色与技能列表的唯一事实来源，并统一享有共享工作目录、Git Worktree 隔离、三级权限策略、Harness 工程模式、文件差异预览与一键回滚、多栏实时共享上下文（增量水位线同步）、底部多栏直选胶囊与一键转交。
2. **可组合科研覆盖层（Composable Research Overlay）**：科研专属流程不再另起一整套独立顶栏与侧栏，而是通过 `ResearchOverlay.tsx` 以插件式覆盖层组合到统一壳层中：
   - 顶部紧凑 7 阶段横向进度条（`ResearchPipelineBar`），支持点击任意阶段展开阶段详情、查看产物、重置至此或单步运行；
   - 科研欢迎/任务书提示与 3 个人工闸门确认卡（`ResearchBanners`）；
   - 右侧可折叠 5 标签页审查抽屉（`ResearchInspector`：产物树、draft/main 变更 diff、实验棘轮指标图、结论与数字溯源、运行账本）。
3. **双向同步与科研严谨性不变量**：在研究项目中调整窗格的 Codex / Antigravity 模型或推理档位时，自动与 `p["settings"]` 双向同步，确保自动流水线与侧边直聊一致；同时严格保留科研不变量——`eval/`、`inputs/` 与 `candidate.py` 冻结哈希校验、`runs/`/`handoffs/`/`reviews/`/`claims.md`/`decisions.md` 只读保护、独立审查生成 `reviews/*.md` 证据文件，以及 `draft → main` 人工终审后手动合入。演示项目不触发真实模型。

客户端通过 skills/list 返回本次可发现的技能。服务端将登记的文件路径转换为稳定 ID，拒绝未登记的选择。Codex 原生调用把 skill 条目和任务文本放在同一个回合。指令模式读取选中的正文并传给客户端，不安装插件。官方账户、连接器和本机依赖仍由原客户端管理。

## 关键取舍

**工作区与交接。** 项目使用独立本地仓库。客户端在临时 detached worktree 中工作，控制台从当前提交读取原文，按路径组成冻结的输入快照。审查者不接收执行者的对话。盲评时只提供任务书和 A、B 两份候选。选择结果和理由保存在 reviews/race.md。对话中的文件建议先展示差异，只有批准后才由控制台应用。未约定的工作树写入不会复制回项目，回合结束会检查工作目录变化并清理临时工作树。工作树提供版本隔离，无法替代操作系统安全边界。

**会话。** 每次活动回合启动官方进程。保存 Codex thread ID 或 ACP session ID，下次直聊重新连接。流水线与独立审查使用新会话。Codex 使用 read-only 以及按角色区分的审批策略。Antigravity 采用带 sandbox 的 ACP，审查使用 plan 模式并拒绝权限回调。任何拒绝或缺失完成标志都会阻止成功状态。当前版本不自动切换无头客户端，避免丢失审批。直接对话的四个窗格可同时活动，流程执行时保留该项目独占权。

**恢复。** 保存阶段索引、人工确认、会话 ID、每次实验结果和已落盘消息。重启不会重送失效的授权请求。中断回合需要重新执行，不恢复 Python 进程的内存。通用任务按单次对话或步骤计时。研究项目另有总时长、审核轮数和实验次数限制。阶段确认期间不计运行时长，挂起的工具审批计入阶段限时。活动时长按项目墙钟计算，并行任务不重复累加。用量只展示客户端已报告的数值，不估算账户余额。

**证据。** 冻结 eval 和 inputs 的内容摘要。每个种子在运行前后检查，发生变化直接作废。实验目录保留命令、代码、日志、配置和指标。选优更新 draft 上的 candidate.py，被拒绝的实验保留记录。修改论文后须重审。模型分数不等于科学结论，人工最后确认后仍须独立点击「合并草稿」才能让内部 main 指向草稿提交。

## 数据接口

- SQLite 的 `projects(id, state, updated)` 记录可恢复 JSON 快照。`events(seq, pid, at, kind, payload)` 用自增序号记录事件。界面取每个窗格最近 50 条，快照每窗格保留 120 条，已入库事件独立保存。
- `POST /session` 从同源页面初始化会话。随后 `POST /api/{action}` 传入 JSON，pid 指定项目。state、create、chat、review、new_session 处理会话。start、reset、rerun、gate、answer、pause、stop 控制流程。read、write、diff、merge、lookup、export 管理文件与数据。变更文件带 old 可进行版本检查。
- `/events` 建立同源 WebSocket。推送示例为 `{"rev":42}`。服务端事件包含 started、tool、assistant、approval_request、approval_result、stage_started、human_gate、trial、turn_done、task_failed 等。打字过程按内存增量刷新，完成后记录正文。
- 通用工作台的 pane、models、skills、skill_preview、skill_create、workflow 分别提供窗格配置、模型列表、技能列表、预览、新建技能和工作流编辑。
- Auto-Research 的单步执行和重跑沿用该项目已保存的 YAML 配置。该实现是七个已定义阶段的工作流，修改阶段类型或任意增加自定义 DAG 节点需要对应实现。自动审查分数默认至少 7 分且必改列表为空，最多四轮。选题默认比较文字方案，实验候选通过量化指标选择。

## 协议参考

实现核对了 [Codex App Server](https://developers.openai.com/codex/app-server.md)、[Antigravity ACP](https://antigravity.google/docs/cli/acp.md)、[无头模式的退出与权限](https://antigravity.google/docs/cli/headless.md) 和 [官方条款第 6 条](https://antigravity.google/terms/)。运行时坚持官方 CLI，不提取凭据或建立原始模型代理。工作区参考 [Git worktree](https://git-scm.com/docs/git-worktree)，本机通道参考 [OWASP WebSocket 指南](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html)。执行器参考 [Wasmtime 安全模型](https://docs.wasmtime.dev/security.html)，书目入口使用 [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/)。方法参考 [ARIS](https://arxiv.org/abs/2605.03042) 与 [autoresearch](https://github.com/karpathy/autoresearch)。示例背景参考 [Selective Classification for Deep Neural Networks](https://arxiv.org/abs/1705.08500)，收益函数和示例结果是本地模拟。
