// Standalone QA. Run from frontend with node ../../audit-probes.cjs. No application files are edited.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const requireApp=require("node:module").createRequire(path.join(process.cwd(),"package.json"));
const React=requireApp("react");
global.React=React;
const {renderToStaticMarkup}=requireApp("react-dom/server");
require.extensions[".css"]=()=>{};
const j=requireApp("jiti").createJiti(path.join(process.cwd(),"package.json"),{jsx:true,fsCache:false});
const src=n=>j("./src/data/"+n+".ts");
const map=new Map();
global.localStorage=new Proxy({get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}, {
  ownKeys:()=>[...map.keys()],getOwnPropertyDescriptor:()=>({configurable:true,enumerable:true})
});
global.location={hash:"#/projects"};
function hook(fn){let captured;function Probe(){captured=fn();return null}renderToStaticMarkup(React.createElement(Probe));return captured}
const reports=[];
async function check(name,fn){try{let evidence=await fn(); reports.push({name,ok:true,evidence});}
catch(e){reports.push({name,ok:false,error:String(e.stack??e)});}}
async function main(){
 const demo=await src("workspace").loadWorkspace();
 const {useLocalWorkspace,localWorkspaceKey:root}=src("useLocalWorkspace");
 const {usePersonalMemory}=src("usePersonalMemory"); const {useTeam}=src("useTeam");
 const {useTaskProgress}=src("useTaskProgress");const {useChat}=src("useChat");
 const skills=src("skillProposals"), pref=src("appPreferences"), keys=src("workspaceStorage");
 const tm=src("teamModel"), on=src("onboarding"), svc=src("taskService"), notes=src("notifications");
 const persisted=()=>src('useLocalWorkspace').readStoredWorkspace(demo.user);
 const get=()=>hook(()=>useLocalWorkspace(demo.user));
 const mem=(id,guest=false)=>hook(()=>usePersonalMemory(id,guest));
 const team=d=>hook(()=>useTeam(d));
 const taskStore=()=>hook(()=>useTaskProgress(demo.user.id,demo.project.id));
 const rec=()=>svc.recommendTask(demo.tasks,demo.user.id,taskStore().get)?.id;
 const chat=(d=demo,m)=>{const tasks=taskStore();return hook(()=>useChat(d,tasks,tm.defaultTeamSettings,m))};
 let owner,member,id,scopeA,scopeB,keep;
 await check("Ordinary user, draft, role, activation and restore",()=>{
  assert.equal(get().data.session.mode,"welcome");assert(get().createProfile("QA Alice"));owner=get().profile.id;
  const draft=get().createDraft();id=draft.id;assert(!get().openProject(id,true));
  const setup=on.setupFor(draft);setup.step=5;setup.reached=5;setup.roles[owner]=[{id:"role-a",title:"QA",responsibility:"Review"}];
  assert(get().updateDraft({...draft,details:{...draft.details,name:"QA project",goal:"Audit",stage:on.projectStages[0]},setup,stepComplete:true}));
  assert(get().openProject(id,true));global.location.hash="#/";assert.equal(get().data.session.projectId,id);
  scopeA=src("localProject").localProjectWorkspace(get().data.drafts[0],get().profile,get().data.profiles);
  assert.equal(scopeA.onboarding.members[0].role,"QA");assert.equal(scopeA.tasks.length,0);return {phase:"active",roles:["QA"],tasks:0};
 });
 await check("Two members in one real project, private memory and scoped settings",()=>{
  global.location.hash="#/projects";assert.equal(mem(owner).save({text:"QA private",category:"workflow"}),"");
  assert(get().createProfile("QA Boris"));member=get().profile.id;assert(get().joinProject(on.projectCode(get().data.drafts[0])));
  assert(get().openProject(id));assert.equal(mem(member).entries.length,0);assert(mem(owner).entries.some(x=>x.text==="QA private"));
  assert(get().updatePreferences({...pref.defaultPreferences,scale:125}));assert.equal(get().preferences.scale,125);
  assert(get().openProfile(owner));assert.equal(get().preferences.scale,100);
  scopeB=src("localProject").localProjectWorkspace(get().data.drafts[0],get().data.profiles.find(x=>x.id===member),get().data.profiles);
  assert.equal(scopeB.onboarding.members.length,2);return {members:2,ownerScale:100,memberScale:125};
 });
 await check("F02 Published team council entry is visible to both members in an ordinary project",()=>{
  const proposal=team(scopeA).createProposal({title:"QA public meeting",proposed:"Review schedule",reason:"For the team",taskIds:[],materialIds:[]});
  assert(proposal);const own=team(scopeA).proposals.some(x=>x.id===proposal);const other=team(scopeB).proposals.some(x=>x.id===proposal);
  assert.equal(own,true);assert.equal(other,true);return {sameProject:scopeA.project.id===scopeB.project.id,creatorSees:own,secondMemberSees:other};
 });
 await check("Switch ordinary project to demo and back",()=>{
  assert(get().joinDemo(on.demoInvitation));assert(get().openDemo(true));assert.equal(persisted().session.mode,"demo");
  assert(get().openProject(id));assert.equal(persisted().session.projectId,id);return {projectRestored:true};
 });
 await check("FE-12 lifecycle across stores, including rejected review and rework",async()=>{
  const t=demo.tasks.find(x=>x.id==="FE-12");const items=[];
  const log=(name)=>items.push(name);const progress=()=>taskStore().get(t);const update=fn=>assert(taskStore().update(t,fn));
  assert.equal(rec(),"FE-12");assert(svc.documentsFor(t).length);log("FE-12 + linked document");
  assert(svc.createAgentPrompt(t,"guided").includes("FE-12"));update(p=>({...p,prompt:"QA handoff",mode:"guided",status:"in-progress"}));log("custom prompt + work started");
  const work={description:"QA v1",output:"fixture",link:"",comment:""};update(p=>svc.saveWorkResult(p,work,false));assert.equal(progress().result.description,"QA v1");
  update(p=>svc.saveWorkResult(p,work,true));assert.equal(svc.canComplete(t,progress()),false);log("v1 persisted and submitted");
  update(p=>({...p,reviews:{[t.criteria[0].id]:{status:"insufficient",comment:"Clarify"}},status:"in-progress"}));
  update(p=>svc.saveWorkResult(p,work,true));assert.equal(progress().reviews[t.criteria[0].id].comment,"Clarify");log("rework with unchanged v1 retains review");
  update(p=>({...p,status:"in-progress"}));update(p=>svc.saveWorkResult(p,{...work,description:"QA v2"},true));assert.deepEqual(progress().reviews,{});log("edited v2 clears old review");
  update(p=>({...p,reviews:Object.fromEntries(t.criteria.map(c=>[c.id,{status:"passed",comment:"ok"}]))}));assert(svc.canComplete(t,progress()));
  update(p=>({...p,status:"done"}));assert.equal(progress().resultVersion,2);assert.equal(progress().status,"done");assert(progress().completedAt);
  assert(notes.notificationEvents(demo,[],taskStore().get).some(e=>e.id==="completed:FE-12"));assert.equal(rec(),"FE-13");
  const a=await src("chatService").answerFromWorkspace({text:"",intent:"recommendation",context:{}},demo,taskStore().get,tm.defaultTeamSettings,[]);
  assert(JSON.stringify(a).includes("FE-13"));log("all criteria passed, FE-12 done, notification, FE-13 in recommendation and chat");
  return items;
 });
 await check("Personal skill decision and demo reset preserve unrelated data",()=>{
  global.location.hash="#/";assert(get().openDemo());const offer=get().data.skillProposals.find(x=>x.demo&&x.status==="pending");
  assert.equal(get().decideSkillProposal(offer.id,"accepted"),"");assert.equal(get().data.demoProfile.personal.skills.find(s=>s.id===offer.skillId).level,3);
  assert.equal(mem("artem",true).save({text:"Guest QA memory",category:"skills"}),"");assert(keys.resetDemoState(demo));
  assert.equal(taskStore().get(demo.tasks[0]).status,"available");assert.equal(get().data.skillProposals.find(x=>x.id===offer.id).status,"accepted");
  assert(mem("artem",true).entries.some(e=>e.text==="Guest QA memory"));assert(get().data.drafts.some(d=>d.id===id));assert(mem(owner).entries.length);
  return {guestLevel:3,ordinaryProject:true,ownerMemory:true,guestMemory:true,taskReset:true};
 });
 await check("Personal chat, publication, accept and decline stay separate from raw dialogue",async()=>{
  const store=chat();const dialog=store.send(undefined,"Изменить приоритет FE-12?",{});await new Promise(r=>setImmediate(r));
  const message=chat().dialogues.find(d=>d.id===dialog).messages[0];assert.equal(message.reply.state,"ready");
  assert.equal(tm.sharedChatProposals(chat().dialogues).length,0);chat().shareProposal(dialog,message.id);
  assert.equal(tm.sharedChatProposals(chat().dialogues).length,1);chat().resolveProposal(dialog,message.id,"accepted");
  assert.equal(tm.sharedChatProposals(chat().dialogues)[0].status,"accepted");
  const second=chat().send(undefined,"Приоритет FE-12",{});await new Promise(r=>setImmediate(r));const m=chat().dialogues.find(d=>d.id===second).messages[0];chat().resolveProposal(second,m.id,"rejected");
  assert.equal(chat().dialogues.find(d=>d.id===second).messages[0].reply.answer.proposal.status,"rejected");return {privateBeforePublish:true,accepted:true,rejected:true};
 });
 await check("F05 Proposal uses supplied priority and handles missing priority",async()=>{
  const t=demo.tasks.find(x=>x.id==="FE-12");
  const a=await src("chatService").answerFromWorkspace({text:"приоритет FE-12",context:{}},demo,taskStore().get,tm.defaultTeamSettings,[]);
  assert.equal(t.priority,1);assert.equal(a.proposal.current,"Приоритет: 1");
  const missing={...demo,tasks:demo.tasks.map(x=>({...x,priority:undefined}))};
  const b=await src("chatService").answerFromWorkspace({text:"приоритет FE-12",context:{}},missing,taskStore().get,tm.defaultTeamSettings,[]);
  assert.equal(b.proposal.current,"Приоритет не указан");return {actualData:t.priority,displayed:a.proposal.current};
 });
 await check("All five scale values, web setting and desktop bridge dispatch",()=>{
  const dispatched=[];const rootElement={dataset:{}};global.document={documentElement:rootElement,dispatchEvent(){}};
  global.window={dispatchEvent(){}};for(const scale of pref.interfaceScales){pref.applyAppearance({...pref.defaultPreferences,scale},false);assert.equal(rootElement.dataset.scale,String(scale))}
  global.window.teamLeadDesktop={setScale:v=>dispatched.push(v)};for(const scale of pref.interfaceScales)pref.applyAppearance({...pref.defaultPreferences,scale},false);
  assert.deepEqual(dispatched,[.8,.9,1,1.1,1.25]);return {web:pref.interfaceScales,desktopBridge:dispatched,geometryMeasured:false};
 });
 await check("F01 stale writer preserves both profiles and the first draft",()=>{
  keep=new Map(map);map.clear();global.location.hash="#/projects";const tabA=get(),tabB=get();
  assert(tabA.createProfile("Window A"));assert(get().createDraft());const before=persisted();
  assert.equal(before.drafts.length,1);assert(tabB.createProfile("Window B"));const after=persisted();
  assert.equal(after.drafts.length,1);assert.deepEqual(after.profiles.map(p=>p.name).sort(),["Window A","Window B"]);
  map.clear();for(const [k,v] of keep) map.set(k,v);
  return {before:{profiles:before.profiles.map(p=>p.name),drafts:before.drafts.length},after:{profiles:after.profiles.map(p=>p.name),drafts:after.drafts.length}};
 });
 await check("F03 malformed draft is isolated and retained",()=>{
  const previous=new Map(map);const v=persisted();map.clear();delete v.drafts[0].setup.intake;
  const raw=JSON.stringify(v);map.set(root,raw);const s=get();assert(s.error);assert.equal(s.data.profiles.length,v.profiles.length);assert.equal(s.openDemo(),true);assert.equal(map.get(root),raw);
  map.clear();for(const [k,val] of previous)map.set(k,val);return {storedProfiles:v.profiles.length,shown:s.data.profiles.length,canOpenGuest:true,bytesPreserved:true,error:s.error};
 });
 await check("F06 missing review map renders unchecked",()=>{
  const t=demo.tasks.find(x=>x.id==="FE-12");const key=keys.taskProgressKey("artem","trainer");const old=map.get(key);
  map.set(key,JSON.stringify({[t.id]:{...svc.initialProgress(t),status:"in-review",result:{...svc.emptyResult,description:"QA"},resultVersion:1,reviewVersion:1,reviews:undefined}}));
  const progress=taskStore().get(t);const {TaskResult}=j("./src/pages/tasks/TaskDialogs.tsx");let msg;
  try {renderToStaticMarkup(React.createElement(TaskResult,{task:t,progress,editable:false}));}catch(e){msg=String(e.message)}
  assert.equal(msg,undefined);assert.deepEqual(progress.reviews,{});assert.equal(svc.canComplete(t,progress),false);if(old===undefined)map.delete(key);else map.set(key,old);return {storeReadSucceeded:true,formError:msg};
 });
 await check("Invalid personal memory is isolated and kept intact",()=>{
  const key=src("personalMemory").personalMemoryKey(member,false),old=map.get(key);map.set(key,"incomplete-json");const s=mem(member);
  assert.equal(s.available,false);assert(s.error);assert(mem(owner).available);assert.equal(map.get(key),"incomplete-json");
  if(old===undefined)map.delete(key);else map.set(key,old);return {affectedUnavailable:true,secondProfileAvailable:true};
 });
 await check("F07 store rejects whitespace; field feedback covered by Chromium",()=>{
  const old=team(scopeA).proposals.length;const result=team(scopeA).createProposal({title:"   ",proposed:"Hello",reason:"Reason",taskIds:[],materialIds:[]});
  assert.equal(result,undefined);assert.equal(team(scopeA).proposals.length,old);assert.equal(team(scopeA).error,"");return {proposalCreated:false,saveError:""};
 });
 const passed=reports.filter(x=>x.ok).length;console.log(JSON.stringify({passed,total:reports.length,reports},null,2));
 if(passed<reports.length)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});
