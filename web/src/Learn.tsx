import React,{useRef,useState,useLayoutEffect,useEffect} from "react"
import {ArrowRight,ArrowLeft,ArrowUpRight,Check,FileText,Mail,Columns2,X,BookOpen,Play,Feather,ClipboardList,CornerDownLeft,Monitor,NotebookPen,ShieldCheck} from "lucide-react"
import { useI18n } from "./i18n"

export function Plane(){
return <svg className="flight" viewBox="0 0 226 96" aria-hidden="true" fill="none">
 <defs>
 <linearGradient id="wing" x1="0" y1="0" x2=".45" y2="1"><stop stopColor="#b2efdb"/><stop offset="1" stopColor="#66c5ae"/></linearGradient>
 <linearGradient id="under" x1="0" y1="0" x2=".4" y2="1"><stop stopColor="#4db79e"/><stop offset="1" stopColor="#0c806c"/></linearGradient>
 </defs>
 <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
 <path opacity=".6" strokeWidth="1.4" strokeDasharray="3.2 4.8" d="M10 62c15 5 49 12 58-4 9-17-12-18-14-3C50 79 78 85 103 64"/>
 <g transform="rotate(-7 120 49)">
 <path d="m83 36 84-17-34 58-15-19-15 9 2-19z" fill="url(#wing)" stroke="#248c74" strokeWidth="1.15"/>
 <path d="m105 48 62-29-53 35-11 13z" fill="url(#under)" stroke="#18816c"/>
 <path d="m114 54-11 13 15-9" fill="#0d6b5c" stroke="#0d6b5c"/>
 <path d="m114 54 53-35-34 58z" fill="url(#wing)" stroke="#23836f" strokeWidth="1.15"/>
 <path d="m85 36 76-15-56 26z" fill="#e4fcf2"/>
 <path d="m116 54 46-31" stroke="#d0ffec" strokeWidth="1.4"/>
 </g>
 <g fill="currentColor" stroke="none"><path d="M69 17q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8Z"/><path d="M176 48q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7Z" opacity=".55"/><circle cx="51" cy="17" r="1.75" opacity=".6"/><circle cx="192" cy="32" r="2" opacity=".4"/></g>
 <path d="M39 38h6m-3-3v6M160 72h5m-2.5-2.5v5" strokeWidth="1.6" opacity=".45"/>
 </g>
</svg>
}
const samples=[
 {icon:ClipboardList,title:"整理会议纪要",subtitle:"从笔记中提取待办",prompt:"帮我把会议记录整理成待办清单，列出负责人和截止时间。没有提到的信息写“待确认”。",example:"周一的碰头会上，小林说周三前能改完首页。小陈周五前整理完用户反馈。大家还想约一次测试，时间没定。",resultTitle:"本周待办",rows:[["事项","负责人","截止时间"],["修改首页","小林","周三前"],["整理用户反馈","小陈","周五前"],["安排测试","待确认","待确认"]],next:"换成自己的会议笔记，或继续追问“哪些事情需要我跟进？”"},
 {icon:Mail,title:"起草一封邮件",subtitle:"把想法写成得体的回复",prompt:"给小林写一封简短、自然的改期邮件。交代原因，提出新时间，并给对方留出选择。",example:"周四下午的讨论和部门培训冲突了，我周五上午 10 点有空。",resultTitle:"关于本周讨论时间的调整",body:"小林，你好！\n\n周四下午的讨论和部门培训时间撞上了。我们改到周五上午 10 点方便吗？如果你那会儿有安排，也可以告诉我你方便的时间。\n\n谢谢！",next:"换掉收件人、时间和语气。研序只会生成草稿，发出前由你检查。"},
 {icon:ShieldCheck,harness:true,title:"用 Harness 做方案规划",subtitle:"拆解步骤、风险与验收标准",prompt:"进入 Harness 规划模式：把“给本地工作台增加一键备份功能”拆成实施计划，写明范围、验收标准和潜在风险，先不要改代码。",example:"项目数据保存在 data/ 目录下的 SQLite 和 workspace 文件夹。希望用户点一下就能导出完整备份包，且不能中断正在运行的任务。",resultTitle:"Harness 规划契约（spec + Plans）",rows:[["阶段","目标产物","验收标准"],["1. 安全校验","检查无活动任务再打包","运行中点击会提示先暂停"],["2. 原子导出","打包 SQLite 与工作区为 ZIP","解压后可完整恢复且不含临时锁文件"],["3. 独立审查","只读检查路径越界与脱敏","确保备份不含外部敏感目录"]],next:"开启底部「Harness」开关即可在真实项目里按 规划 → 执行 → 审查 → 同步 推进。"}
]
export function Examples({show,onDismiss}:{show:(i:number)=>void;onDismiss?:()=>void}){
 const { t } = useI18n()
 return <section className="tryit" aria-label={t("tryTitle")}><div className="tryLabel"><b>{t("tryTitle")}</b><span>{t("trySubtitle")}</span>{onDismiss&&<button type="button" className="tryCloseBtn" title="不再显示" aria-label="隐藏示例卡片" onClick={onDismiss}><X/></button>}</div>
 <div className="exampleGrid">{samples.map(({icon:I,harness},i)=><button key={i} className={harness?"harnessCard":""} onClick={()=>show(i)}><span className="exampleIcon"><I/></span><div><b>{t(`sample${i}Title`)}</b><small>{t(`sample${i}Sub`)}</small></div><ArrowUpRight/></button>)}</div></section>
}
export function Sample({index,insert}){
 const { t } = useI18n()
 const [show,set]=useState(false)
 const row=samples[index]
 return <div className="practice">
 <div className="practiceLabel"><Monitor/>{t("sampleBadge")}</div>
 <h4>{t("samplePromptLabel")}</h4>
 <div className="exampleAsk"><p>{row.prompt}</p><p>{row.example}</p></div>
 {show&&<div className="practiceAnswer" role="status">
 <h4>{t("sampleResultLabel")}</h4>
 <b>{row.resultTitle}</b>
 {row.rows?<table><tbody>{row.rows.map((r,j)=><tr key={j}>{r.map((c,k)=>j?<td key={k}>{c}</td>:<th key={c}>{c}</th>)}</tr>)}</tbody></table>:<p>{row.body}</p>}
 <div className="practiceNext"><Feather/>{row.next}</div>
 </div>}
 <div className="actions">
 {show?<><button className="link" onClick={()=>set(false)}><ArrowLeft/>{t("sampleBack")}</button><div className="grow"/><button className="solid" onClick={()=>insert(row.prompt+"\n\n"+row.example,row.example.length)}>{t("sampleInsert")}<ArrowRight/></button></>:<><small>{t("sampleHint")}</small><div className="grow"/><button className="solid" onClick={()=>set(true)}>{t("sampleViewResult")}<ArrowRight/></button></>}
 </div></div>
}
export const sampleTitle=(i)=>samples[i].title

export function Walkthrough({done,sample}){
 const [step,S]=useState(0),[rect,B]=useState<DOMRect|null>(null)
 const card=useRef<HTMLDivElement>(null)
 const steps=[
  [".composer","写下想完成的事","说清楚你有什么材料、想要什么结果。例如“把这段话整理成三条待办”。按 Enter 发送，Shift + Enter 换行。"],
  [".chooseSkill, .paneSkill","选一种做事方法","技能是可以反复使用的工作方法，也支持粘贴 GitHub 链接直接预览并安装。普通对话可以跳过这步。"],
  [".viewSwitch","需要第二个意见时","打开双栏对比默认「同时发给全部」，还可一键对齐两边的推理档位，并把一条回答转交给另一位助手复核。"],
  [".resumeBtn","跨助手接力并共享目录","在这里直接读取 Codex、Antigravity 或 Continuous 研序的已有任务。勾选共享原目录（Git 仓库自动分窗格 Worktree 隔离），改文件前仍会弹窗等你确认并支持一键回滚。"],
  [".guideBtn","随时查阅使用说明书","内置说明书支持按关键词搜索步骤与常见问题（按 ⌘/ 也能随时打开）。现在先试一个零额度本地示例看看效果。"]
 ]
 const [selector,title,text]=steps[step]
 useLayoutEffect(()=>{
   const element=document.querySelector(".workdesk "+selector.split(", ").join(", .workdesk "))
   const measure=()=>B(element?.getBoundingClientRect()??null)
   measure()
   const ro=new ResizeObserver(measure)
   if(element)ro.observe(element)
   window.addEventListener("resize",measure)
   return ()=>{ro.disconnect();window.removeEventListener("resize",measure)}
 },[step])
 const last=step===steps.length-1
 const next=()=>last?sample():S(step+1)
 useEffect(()=>{
   const key=(e:KeyboardEvent)=>{
    if(e.key==="Escape"){e.preventDefault();done()}
    else if(e.key==="ArrowRight"){e.preventDefault();next()}
    else if(e.key==="ArrowLeft"){e.preventDefault();S(Math.max(0,step-1))}
    else if(e.key==="Tab"){
     const focus=Array.from(card.current?.querySelectorAll("button")??[])
     const n=focus.indexOf(document.activeElement as HTMLButtonElement)
     e.preventDefault();focus[(n+(e.shiftKey?-1:1)+focus.length)%focus.length]?.focus()
    }
    e.stopPropagation()
   }
   window.addEventListener("keydown",key,true)
   card.current?.querySelector<HTMLButtonElement>(".solid")?.focus()
   return ()=>window.removeEventListener("keydown",key,true)
 },[step])
 const r=rect||new DOMRect(innerWidth/2,innerHeight/2,0,0)
 const aside=r.left<260 && r.width<300
 const left=aside?r.right+22:Math.min(innerWidth-366,Math.max(16,r.left+(r.width-348)/2))
 const placeAbove=!aside && r.bottom+250>innerHeight
 const cardStyle:React.CSSProperties=aside
   ? {left,top:Math.max(14,Math.min(innerHeight-250,r.top-84))}
   : placeAbove
     ? {left,bottom:Math.max(16,innerHeight-r.top+18)}
     : {left,top:r.bottom+18}
 return <div className="walk" role="dialog" aria-label="快速入门" aria-modal="true" onMouseDown={e=>{if(e.target===e.currentTarget)done()}}>
 <div className="highlight" style={{left:r.left-5,top:r.top-5,width:r.width+10,height:r.height+10}}/>
 <div className="walkCard" ref={card} style={cardStyle}>
 <div className="inline"><small>快速入门　{step+1} / {steps.length}</small><div className="grow"/><button type="button" className="icon" aria-label="退出引导" onClick={e=>{e.stopPropagation();done()}}><X/></button></div>
 <h3>{title}</h3><p>{text}</p>
 <div className="actions"><button type="button" onClick={e=>{e.stopPropagation();done()}}>{last?"结束引导":"跳过引导"}</button><div className="grow"/>{step>0&&<button type="button" onClick={e=>{e.stopPropagation();S(step-1)}}>上一步</button>}<button type="button" className="solid" onClick={e=>{e.stopPropagation();next()}}>{last?"试用示例":"下一步"}<ArrowRight/></button></div>
 </div></div>
}
