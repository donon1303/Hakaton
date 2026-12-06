// Isolated React render and event-handler checks. DOM geometry/clipboard/native events are not simulated.
const a=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const r=require("node:module").createRequire(path.join(process.cwd(),"package.json"));
const React=global.React=r("react"),{renderToStaticMarkup:render}=r("react-dom/server"),{MemoryRouter}=r("react-router-dom");
require.extensions[".css"]=()=>{};const j=r("jiti").createJiti(path.join(process.cwd(),"package.json"),{jsx:true,fsCache:false});
const mod=(n)=>j("./src/"+n),data=(n)=>mod("data/"+n+".ts");
const h=React.createElement, storage=new Map();let writes=[];
global.localStorage=new Proxy({get length(){return storage.size},key:i=>[...storage.keys()][i]??null,getItem:k=>storage.get(k)??null,setItem:(k,v)=>{writes.push(Buffer.byteLength(String(v)));storage.set(k,String(v))},removeItem:k=>storage.delete(k)}, {
  ownKeys:()=>[...storage.keys()],getOwnPropertyDescriptor:()=>({configurable:true,enumerable:true})
});
global.location={hash:"#/"};global.window={};global.document={activeElement:null};global.HTMLElement=class {};
function hook(fn){let value;function P(){value=fn();return null}render(h(P));return value}
function nodes(x,fn,out=[]){if(Array.isArray(x)){x.forEach(v=>nodes(v,fn,out));return out}if(!React.isValidElement(x))return out;if(fn(x))out.push(x);nodes(x.props.children,fn,out);return out}
function text(x){if(typeof x==="string")return x;if(Array.isArray(x))return x.map(text).join("");return x?.props?text(x.props.children):""}
function one(tree,p){let xs=nodes(tree,p);a.equal(xs.length,1,"singular React element: "+String(p));return xs[0]}
const button=(tree,label)=>one(tree,x=>x.type==="button"&&text(x).trim()===label);
function phase(path,view,steps){let i=0;function Runner(){const [,next]=React.useReducer(n=>n+1,0);const tree=view();if(i<steps.length){steps[i++](tree);next()}return null}render(h(MemoryRouter,{initialEntries:[path]},h(Runner)));a.equal(i,steps.length)}
const records=[]; async function check(name,fn){try{const evidence=await fn();records.push({name,ok:true,evidence})}catch(e){records.push({name,ok:false,error:String(e.stack)})}}
async function main(){
 const demo=await data("workspace").loadWorkspace(), task=demo.tasks.find(t=>t.id==="FE-12");
 const {useTaskProgress}=data("useTaskProgress"),{TaskDetails}=mod("pages/tasks/TaskDetails.tsx"),{TaskResult,TaskDialog,AgentPrompt}=mod("pages/tasks/TaskDialogs.tsx"), {TaskMentor}=mod("pages/tasks/TaskMentor.tsx");
 const taskHook=()=>useTaskProgress(demo.user.id,demo.project.id);
 const status=()=>hook(taskHook).get(task);
 const card=()=>TaskDetails({task,decision:demo.decision,store:taskHook()});
 const cardPath="/tasks/FE-12";function resultProps(){let props;phase(cardPath,card,[t=>{const btn=nodes(t,x=>x.type==="button"&&text(x)==="Открыть ручную приёмку")[0];if(btn)btn.props.onClick();else one(t,x=>x.type===TaskMentor).props.onResult()},t=>{props=one(t,x=>x.type===TaskResult).props}]);return props}
 const field=tree=>one(tree,x=>x.type==="label"&&text(x).includes("Описание выполненной работы"));
 const typeDescription=(tree,v)=>one(field(tree),x=>x.type==="textarea").props.onChange({target:{value:v}});
 await check("FE-12 actual React callbacks: document, brief, start, save, reject, resubmit, accept, next recommendation",async()=>{
  phase(cardPath,card,[t=>button(t,"Спецификация API").props.onClick(),t=>{a.equal(one(t,x=>x.type===TaskDialog).props.title,"Спецификация API");one(t,x=>x.type===TaskDialog).props.onClose()},t=>button(t,"Начать выполнение").props.onClick()]);
  a.equal(status().status,"in-progress");
  phase(cardPath+"?panel=agent",card,[t=>one(t,x=>x.type===AgentPrompt).props.onChange("FE-12 QA handoff"),t=>a.equal(one(t,x=>x.type===AgentPrompt).props.prompt,"FE-12 QA handoff")]);
  let props=resultProps();phase(cardPath,()=>TaskResult(props),[t=>typeDescription(t,"QA v1"),t=>button(t,"Сохранить результат").props.onClick(),t=>button(t,"Проверить результат").props.onClick()]);
  a.equal(status().status,"in-review");props=resultProps();
  phase(cardPath,()=>TaskResult(props),[t=>{a(button(t,"Завершить задачу").props.disabled);nodes(t,x=>x.type==="select")[0].props.onChange({target:{value:"failed"}})},t=>button(t,"Вернуть на доработку").props.onClick()]);
  a.equal(status().status,"in-progress");props=resultProps();phase(cardPath,()=>TaskResult(props),[t=>typeDescription(t,"QA v2"),t=>button(t,"Проверить результат").props.onClick()]);
  a.equal(status().resultVersion,2);a.deepEqual(status().reviews,{});props=resultProps();phase(cardPath,()=>TaskResult(props),[t=>nodes(t,x=>x.type==="select").forEach(s=>s.props.onChange({target:{value:"passed"}}))]);
  props=resultProps();phase(cardPath,()=>TaskResult(props),[t=>{const b=button(t,"Завершить задачу");a.equal(b.props.disabled,false);b.props.onClick()}]);
  a.equal(status().status,"done");a.equal(status().result.description,"QA v2");
  const home=mod("pages/home/HomePage.tsx").HomePage,st=hook(taskHook);const rec=data("taskService").recommendTask(demo.tasks,demo.user.id,st.get);
  const html=render(h(MemoryRouter,{},h(home,{data:demo,recommendation:rec,progressFor:st.get,onQuestion:()=>false})));
  a(html.includes("FE-13"));const out=await data("chatService").answerFromWorkspace({text:"",context:{},intent:"recommendation"},demo,st.get,data("teamModel").defaultTeamSettings,[]);
  a(JSON.stringify(out).includes("FE-13"));a(data("notifications").notificationEvents(demo,[],st.get).some(n=>n.id==="completed:FE-12"));
  return {completed:"FE-12",version:2,next:rec.id,acceptanceEvent:true,clipboardAndGeometry:false};
 });
 await check("F04 dirty result requests discard confirmation",()=>{
  data("workspaceStorage").resetDemoState(demo);
  phase(cardPath,card,[t=>button(t,"Начать выполнение").props.onClick()]);
  const props=resultProps();phase(cardPath,()=>TaskResult(props),[t=>typeDescription(t,"Unsaved result"),t=>a.equal(one(field(t),x=>x.type==="textarea").props.value,"Unsaved result")]);
  phase(cardPath,card,[t=>one(t,x=>x.type===TaskMentor).props.onResult(),t=>{one(t,x=>x.type===TaskResult).props.onDirty(true);one(t,x=>x.type===TaskDialog).props.onClose()},t=>{a.equal(nodes(t,x=>x.type===TaskDialog).length,2);button(t,"Не сохранять").props.onClick()},t=>a.equal(nodes(t,x=>x.type===TaskDialog).length,0)]);
  const fresh=resultProps();let value;phase(cardPath,()=>TaskResult(fresh),[t=>value=one(field(t),x=>x.type==="textarea").props.value]);
  a.equal(value,"");return {before:"Unsaved result",after:value,storedResult:!!status().result};
 });
 await check("Static React markup for five main routes and primary overlays",()=>{
  const {App}=mod("app/App.tsx");const no=()=>{},prefs=data("appPreferences").defaultPreferences,dev={offers:[],decide:()=>"",sourceFor:()=>undefined};
  const profileActions={onEdit:no,onSettings:no,onMemory:no,onSwitch:no,onProjects:no,onSignOut:no};
  const result={};for(const p of ["/","/tasks","/assistant","/project","/team"]){
   const out=render(h(MemoryRouter,{initialEntries:[p]},h(App,{data:demo,preferences:prefs,development:dev,picker:{options:[demo.project],onSelect:no,onProjects:no},profileActions})));
   a(out.includes("<h1"));result[p]=out.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]?.replace(/<[^>]*>/g,"");}
  const profile=data("skillProposals").defaultDemoProfile(demo.user),mm=hook(()=>data("usePersonalMemory").usePersonalMemory(demo.user.id,true));
  const overlays=[
   [mod("pages/onboarding/PersonalProfile.tsx").PersonalProfile,{profile,development:dev,onSave:()=>"",onClose:no}],
   [mod("pages/preferences/AppSettings.tsx").AppSettings,{preferences:prefs,guest:true,onChange:()=>true,onClose:no}],
   [mod("pages/memory/PersonalMemoryDialog.tsx").PersonalMemoryDialog,{memory:mm,guest:true,isSourceAvailable:()=>true,onClose:no}],
   [mod("components/DemoResetDialog.tsx").DemoResetDialog,{onClose:no,onReset:()=>true}]];
  for(const [Component,props] of overlays){const out=render(h(MemoryRouter,{},h(Component,props)));a(out.includes("<dialog"));result[Component.name]=out.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1]?.replace(/<[^>]*>/g,"")}
  return result;
 });
 await check("Avatar input validation before successful image decoding",async()=>{
  const {prepareAvatar}=data("avatar");const msgs=[];
  for(const file of [new File(["QA"],"test.txt",{type:"text/plain"}),new File([new Uint8Array([255,216,255,1])],"wrong.png",{type:"image/png"}),new File([new Uint8Array([255,216,255]),new Uint8Array(5*1024*1024)],"large.jpg",{type:"image/jpeg"})]){
   let msg;try{await prepareAvatar(file)}catch(e){msg=e.message};a(/PNG|5 МБ/.test(msg));msgs.push(msg)}
  return msgs;
 });
 await check("F08 synchronous workspace writes for typing 30 characters",()=>{
  const {useLocalWorkspace,localWorkspaceKey}=data("useLocalWorkspace"),on=data("onboarding");
  const draft=on.blankDraft("bench","owner"),profiles=Array.from({length:20},(_,i)=>({id:i?"u"+i:"owner",name:"QA "+i,profileLabel:"QA",personal:{...on.emptyPersonalDetails,about:"a".repeat(900),learningGoals:"g".repeat(700),skills:Array.from({length:25},(_,s)=>({id:"s"+s,name:"Skill "+s,level:2}))}}));
  const doc={drafts:[draft],profiles,session:{profileId:"owner",mode:"projects"}};storage.set(localWorkspaceKey,JSON.stringify(doc));global.location.hash="#/projects";writes=[];
  for(let i=1;i<=30;i++){const ws=hook(()=>useLocalWorkspace(demo.user));const d=ws.data.drafts[0];a(ws.updateDraft({...d,details:{...d.details,goal:"x".repeat(i)}}))}
  // The first edit also saves the byte-exact legacy backup. Count it separately.
  const backupBytes=Buffer.byteLength(JSON.stringify(doc));a.equal(writes.shift(),backupBytes);
  a.equal(writes.length,30);a(writes.reduce((n,x)=>n+x,0)<1679745);return {backupBytes,profiles:20,skillsPerProfile:25,keystrokes:30,synchronousWrites:writes.length,totalUtf8Bytes:writes.reduce((n,x)=>n+x,0),firstPayloadBytes:writes[0],lastPayloadBytes:writes.at(-1),wallTimeMeasured:false};
 });
 await check("Catalog skill addition and five levels using the editor callbacks",()=>{
  global.requestAnimationFrame=()=>1;
  const {ProfileSkills}=mod("pages/onboarding/ProfileSkills.tsx");let skills=[];
  const btnArgs={currentTarget:{},detail:1};const view=()=>ProfileSkills({skills,onChange:s=>{skills=s}});
  phase("/profile",view,[t=>button(t,"+ Добавить навык").props.onClick(btnArgs),t=>button(t,"React").props.onClick(),t=>{
   const levels=nodes(t,x=>x.type==="button");const middle=levels.find(x=>text(x).includes("Средний"));a(middle);middle.props.onClick();
  }]);
  a.equal(skills.length,1);a.equal(skills[0].name,"React");a.equal(skills[0].level,3);const id=skills[0].id;
  phase("/profile",view,[t=>one(t,x=>x.type==="button"&&x.props["aria-label"]?.startsWith("React")).props.onClick({currentTarget:{},detail:1}),t=>{
   const opts=nodes(t,x=>x.type==="input"&&x.props.type==="radio");a.equal(opts.length,5);opts[4].props.onChange();
  }]);a.equal(skills[0].level,5);a.equal(skills[0].id,id);return {skill:"React",startingLevel:3,changedLevel:5,sameId:true};
 });
 await check("Large lists and long labels render in React",()=>{
  const skills=Array.from({length:150},(_,i)=>({id:"s"+i,name:"Skill "+i+" "+"я".repeat(90),level:4}));
  const tasks=Array.from({length:300},(_,i)=>({...task,id:"QA-"+i,title:"Задача "+i+" "+"я".repeat(120)}));
  const memory=Array.from({length:250},(_,i)=>({id:"m"+i,category:"workflow",ownerId:"fixture",text:"Запись "+i+" "+"я".repeat(200),source:{kind:"manual"},createdAt:"2026-12-01T10:00:00Z",updatedAt:"2026-12-01T10:00:00Z"}));
  const out1=render(h(mod("pages/onboarding/ProfileSkills.tsx").ProfileSkills,{skills,onChange(){}}));
  const out2=render(h(MemoryRouter,{},h(mod("pages/tasks/TaskOverview.tsx").TaskOverview,{tasks,store:{get:data("taskService").initialProgress,error:""}})));
  const out3=render(h(mod("pages/memory/PersonalMemoryDialog.tsx").PersonalMemoryDialog,{memory:{entries:memory,enabled:true,available:true},guest:false,isSourceAvailable:()=>true,onClose(){}}));
  a(out1.includes("Skill 149"));a(out2.includes("QA-299"));a(out3.includes("Запись 249"));
  return {skills:150,tasks:300,memory:250,geometryMeasured:false};
 });
 await check("Reading project and personal notifications persists across scoped demo reset",()=>{
  const d=data("notifications"),keys=data("workspaceStorage"),preferences=data("appPreferences").defaultPreferences;
  const events=[{id:"decision:qa",category:"decisions"},{id:"personal-skill:qa",category:"recommendations"}];
  const load=(project)=>hook(()=>d.useNotifications({...demo,project:{...demo.project,id:project}},events,preferences));
  load("trainer").markRead(events.map(e=>e.id));a.equal(load("trainer").unread.length,0);
  a.deepEqual(load("qa2").unread.map(e=>e.id),["decision:qa"]);keys.resetDemoState(demo);
  a.deepEqual(load("trainer").unread.map(e=>e.id),["decision:qa"]);return {personalReadPreserved:true,projectReadReset:true};
 });

 console.log(JSON.stringify({passed:records.filter(x=>x.ok).length,total:records.length,records},null,2));if(records.some(x=>!x.ok))process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});
