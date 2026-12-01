/* BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201 | UX-R3 linked operations and Dry Run comparisons; NO Jira production write */
'use strict';
const $=(id)=>document.getElementById(id);
const state={autoRunning:false,stopRequested:false,profiles:[], accounts:[],selectedAccountId:null,selectedId:null, defaults:null, rules:[], activeTab:'automation',dryRulePreference:'__BASE__',busy:false,runCreatePending:false,selectedRunId:null,dryViewMode:'workflow',evalOffset:0,evalFilter:'PROPOSED',evalQuery:'',runs:[],ruleSchema:null,ruleDrafts:[],ruleTemplates:[],templateSource:null,editingRuleId:null,draftConditions:[],composerSchema:null,composerDrafts:[],composerDraftsStatus:'loading',editingComposerId:null,composerConditions:[],composerActions:[],composerPreviewRevision:0,lastComposerPreviewRule:null,lastComposerPreviewRevision:0,composerSavedSignature:null,composerPreviewSignature:null,composerPreviewIsJira:false,composerAdvisorySignature:null,composerAdvisoryCount:0,composerValidationPending:false,composerExportSnapshot:null,composerReviewRows:null,composerReviewSelection:new Set(),automationMode:'conditions',automationScreen:'library',libraryView:'drafts',templateFilter:'ALL',editorOrigin:'new',composerReviewOpen:false,basicSavedSignature:null,composerCapabilities:null,capabilityRequest:0,composerIssueCapabilities:null,issueCapabilityRequest:0,operationsRequestSequence:0,runsRequestSequence:0,operationsRunGuide:null,operationsAttentionExpanded:false,operationsRecoveryExpanded:false,uxr2Handoff:null,uxr2DryLocation:'prepare',baseRuleConditionsStatus:'loading',baseRulePending:null};
let uxr3PendingCompare=null; // one-shot profile-scoped UI navigation; never computes or runs automatically
let dryCompareDetailSequence=0;
let dryCompareDetailOffset=0;
let dryCompareDetailTotal=0;
let dryCompareDetailIssueQuery='';
let dryCompareDetailRuleQuery='';
let dryCompareExportEvidence=null;
let dryCompareExportState='idle';
const format=(value)=>value?new Date(value).toLocaleString('ko-KR',{hour12:false}):'—';
const csv=(value)=>value.split(',').map(x=>x.trim()).filter(Boolean);
const text=(v)=>document.createTextNode(String(v??''));
function el(tag, cls, content) {const node=document.createElement(tag);if(cls)node.className=cls;if(content!==undefined)node.append(text(content));return node;}
async function api(path,method='GET',payload){
 const options={method,headers:{'X-JSA-Client':'local-ui',...(method!=='GET'?{'Content-Type':'application/json'}:{})}};
 if(method!=='GET')options.body=JSON.stringify(payload??{});
 const response=await fetch(path,options);
 let result;try{result=await response.json();}catch{throw new Error('서버 응답을 해석할 수 없습니다.');}
 if(!response.ok)throw new Error(result.error||`HTTP ${response.status}`);
 return result;
}
function notify(message,error=false){const box=$('alert');box.textContent=message;box.classList.toggle('error',!!error);box.hidden=false;}
function clearNotify(){$('alert').hidden=true;}
const pageMeta={
 dryrun:['Dry Run','선택한 기본 룰 또는 사용자 정의 룰의 변경 후보를 읽기 전용으로 검토합니다. Jira 변경은 차단됩니다.'],
 operations:['예약 실행 · Slack','영업일 자동 Dry Run 및 선택형 Slack 요약 알림을 관리합니다.'],
 inspect:['Jira 연결·조회 진단','선택 프로젝트의 연결 및 검색 범위를 읽기 전용으로 검증합니다.'],
 history:['Jira 조회 기록','Dry Run 실행 이력이 아닌 Jira 읽기 전용 조회 검증 기록입니다.'],
 automation:['자동화 규칙','로컬 초안을 찾고 작성한 뒤 예상 변경을 미리 확인합니다. Jira 실제 변경은 차단됩니다.'],
 conditions:['자동화 규칙','기본 룰 적용 조건을 편집합니다.'],
 composer:['자동화 규칙','새 사용자 정의 룰을 편집합니다.'],
 rules:['기본 룰 참조','제공된 RULE-001~006 정의를 확인합니다.'],
 config:['프로젝트 설정','Jira 필드와 상태, 적용할 규칙을 프로젝트별로 설정합니다.'],
 accounts:['Jira 계정 관리','사이트·이메일·API 토큰을 안전하게 등록하고 연결 상태를 확인합니다.']
};
/* G3-C18-E: contextual route navigation; it never mutates saved rules or executes Jira writes. */
const workspaceNavigationGroups={
 rules:{label:'규칙',description:'기본 룰 정의를 참고하거나 규칙 라이브러리로 이동합니다.',views:['automation','rules']},
 dryrun:{label:'Dry Run',description:'실행 준비·완료 기록·비교는 이 화면 상단에서 바로 접근합니다.',views:['dryrun']},
 operations:{label:'운영',description:'예약 Dry Run과 Slack의 상태·설정을 확인합니다.',views:['operations']},
 settings:{label:'설정 및 연결',description:'프로젝트·Jira 계정·연결 진단·조회 기록을 확인합니다.',views:['config','accounts','inspect','history']}
};
const uxr1PrimaryTabs={automation:'automation',rules:'automation',dryrun:'dryrun',operations:'operations',config:'config',accounts:'config',inspect:'config',history:'config'};
// In-memory, project-scoped context only. No saved data or automatic Run is created.
const uxr1DryContexts=new Map();
function captureDryContext(){
 if(!state.selectedId)return;
 uxr1DryContexts.set(state.selectedId,{
  mode:state.dryViewMode,runId:state.selectedRunId,
  filter:$('dry-history-filter')?.value||'COMPLETE',
  before:$('dry-compare-before')?.value||'',after:$('dry-compare-after')?.value||''
 });
}
function restoreDryContext(profileId){
 const ctx=uxr1DryContexts.get(profileId);
 state.dryViewMode=ctx?.mode==='history'?'history':'workflow';
 state.selectedRunId=ctx?.runId||null;
 if($('dry-history-filter'))$('dry-history-filter').value=ctx?.filter==='ALL'?'ALL':'COMPLETE';
 // Comparison output is never restored without fresh read-only validation.
 for(const [id,value] of [['dry-compare-before',ctx?.before||''],['dry-compare-after',ctx?.after||'']]){
  const field=$(id);if(field){field.value=value;field.dataset.uxr1Restore=value;}
 }
}
function syncWorkspaceQuickNavigation(tab){
 const nav=$('workspace-quick-nav');
 if(!nav)return;
 const group=Object.values(workspaceNavigationGroups).find(item=>item.views.includes(tab));
 // The automation library already owns a dedicated sticky tab bar.
 nav.hidden=!group||tab==='automation'||tab==='dryrun';
 const opsJump=$('ops-section-jump');
 if(opsJump)opsJump.hidden=tab!=='operations';
 if(nav.hidden)return;
 $('workspace-quick-title').textContent=group.label;
 $('workspace-quick-description').textContent=group.description;
 document.querySelectorAll('[data-workspace-view]').forEach(button=>{
  const visible=group.views.includes(button.dataset.workspaceView);
  button.hidden=!visible;
  button.classList.toggle('is-active',visible&&button.dataset.workspaceView===tab);
  button.setAttribute('aria-current',visible&&button.dataset.workspaceView===tab?'page':'false');
 });
 if(tab==='operations')updateOpsSectionJump();
}
/* G3-C18-J: navigation-only scroll and focus, no API calls or settings changes. */
function setOpsSectionCurrent(section){
 document.querySelectorAll('[data-ops-section]').forEach(button=>{
  const active=button.dataset.opsSection===section;
  button.dataset.current=active?'true':'false';
  button.setAttribute('aria-current',active?'location':'false');
 });
}
/* G3-C19-E: four in-page landmarks; navigation and focus only, never triggers execution. */
const opsSectionRegions=[
 ['summary','.ops-cluster-overview','ops-overview-title'],
 ['records','.ops-cluster-records','ops-records-title'],
 ['diagnostic','.ops-cluster-diagnostic','ops-diagnostic-title'],
 ['settings','#ops-form','ops-settings-title']
];
function updateOpsSectionJump(){
 if(state.activeTab!=='operations')return;
 const nav=$('workspace-quick-nav');
 if(!nav)return;
 const threshold=nav.getBoundingClientRect().bottom+26;
 let currentSection='summary';
 for(const [name,selector] of opsSectionRegions){
  const region=document.querySelector(selector);
  if(region&&region.getBoundingClientRect().top<=threshold)currentSection=name;
 }
 setOpsSectionCurrent(currentSection);
}
function jumpToOpsSection(section){
 if(state.activeTab!=='operations')return;
 const entry=opsSectionRegions.find(item=>item[0]===section);
 if(!entry)return;
 const region=document.querySelector(entry[1]),target=$(entry[2]);
 if(!target||!region)return;
 setOpsSectionCurrent(section);
 target.focus({preventScroll:true});
 const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 region.scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'start'});
}
function selectTab(tab){
 if(!pageMeta[tab])return;
 if(tab!=='automation'&&state.activeTab==='automation'&&!confirmDiscardBaseRulePending())return;
 const requestedMode=tab==='conditions'||tab==='composer'?tab:null;
 if(requestedMode)tab='automation';
 if(state.activeTab==='automation'&&state.automationScreen==='editor'){
  if(!confirmLeaveAutomationEditor())return;
  showAutomationScreen('library');
 }
 if(requestedMode)state.automationMode=requestedMode;
 if(state.activeTab==='dryrun'&&tab!=='dryrun')state.operationsRunGuide=null;
 state.activeTab=tab;
 document.querySelectorAll('[data-tab]').forEach(x=>{const active=x.dataset.tab===uxr1PrimaryTabs[tab];x.classList.toggle('active',active);x.setAttribute('aria-current',active?'page':'false');});
 document.querySelectorAll('[data-panel]').forEach(x=>x.hidden=x.dataset.panel!==tab);
 /* G3-C18-D: view-only layout context. Other panels retain their layout. */
 document.querySelector('.main')?.setAttribute('data-active-panel',tab);
 syncWorkspaceQuickNavigation(tab);
 $('page-title').textContent=pageMeta[tab][0];$('page-section').textContent=pageMeta[tab][0];$('page-desc').textContent=pageMeta[tab][1];
 clearNotify();document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});window.scrollTo({top:0,behavior:'instant'});
 if(tab==='operations')loadOperationSettings();if(tab==='history')loadHistory();if(tab==='rules')showRules();if(tab==='dryrun'){loadDryRuleOptions();loadRuns();}if(tab==='automation'){state.libraryView='drafts';state.templateFilter='ALL';switchAutomationMode(state.automationMode,true);showAutomationScreen('library');setLibraryView('drafts');setTemplateFilter('ALL');loadAutomationDrafts();}
}
/* G3-C18-C — local, sticky, accessible navigation. No API/DB mutations. */
function updateLibraryNavigationCounts(){
 const draftCount=state.ruleDrafts.length+state.composerDrafts.length;
 const templateCount=4+state.ruleTemplates.length;
 const d=$('ux-nav-draft-total'),t=$('ux-nav-template-total');
 if(d)d.textContent=String(draftCount);
 if(t)t.textContent=String(templateCount);
 const project=$('automation-nav-project'),p=current();
 if(project)project.textContent=p?`${p.name} · ${p.projectKey}`:'프로젝트 미선택';
}
function setTemplateFilter(next){
 if(!['ALL','BUILTIN','CUSTOM'].includes(next))return;
 state.templateFilter=next;
 const basic=document.querySelector('.ux-library-quickstart');
 const custom=document.querySelector('.ux-user-templates');
 if(basic)basic.hidden=next==='CUSTOM';
 if(custom)custom.hidden=next==='BUILTIN';
 document.querySelectorAll('[data-template-filter]').forEach(btn=>{
  const active=btn.dataset.templateFilter===next;
  btn.classList.toggle('is-active',active);
  btn.setAttribute('aria-pressed',String(active));
 });
}
function setLibraryView(next,{focus=false,resetScroll=false}={}){
 if(!['drafts','templates'].includes(next))return;
 state.libraryView=next;
 for(const btn of document.querySelectorAll('[data-library-view]')){
  const active=btn.dataset.libraryView===next;
  btn.classList.toggle('is-active',active);
  btn.setAttribute('aria-selected',String(active));
  btn.tabIndex=active?0:-1;
 }
 $('ux-pane-drafts').hidden=next!=='drafts';
 $('ux-pane-templates').hidden=next!=='templates';
 updateLibraryNavigationCounts();
 if(resetScroll){document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});window.scrollTo({top:0,behavior:'instant'});}
 if(focus)$('ux-tab-'+next).focus({preventScroll:true});
}
for(const btn of document.querySelectorAll('[data-library-view]')){
 btn.addEventListener('click',()=>setLibraryView(btn.dataset.libraryView,{focus:true,resetScroll:true}));
 btn.addEventListener('keydown',event=>{
  const keys=['ArrowLeft','ArrowRight','Home','End'];
  if(!keys.includes(event.key))return;
  event.preventDefault();
  let next=state.libraryView;
  if(event.key==='Home')next='drafts';
  else if(event.key==='End')next='templates';
  else next=state.libraryView==='drafts'?'templates':'drafts';
  setLibraryView(next,{focus:true,resetScroll:true});
 });
}
for(const btn of document.querySelectorAll('[data-template-filter]')){
 btn.addEventListener('click',()=>setTemplateFilter(btn.dataset.templateFilter));
}

/* G3-C17-B: library and editor are exclusive; unsaved edits cannot be silently discarded. */
/* G3-C17-C: a distinct review surface backed solely by the verified, in-memory preview.
   Existing engine, CSV builders and Jira GET endpoints are unchanged. */
function leaveComposerReviewScreen(){
 if(!state.composerReviewOpen)return;
 state.composerReviewOpen=false;
 $('automation-editor-screen').classList.remove('is-composer-review');
 updateAutomationEditorHeading();
}
function showComposerReviewScreen(){
 const snap=state.composerExportSnapshot;
 if(state.automationMode!=='composer'||state.automationScreen!=='editor'||
    !snap||snap.profileId!==state.selectedId||snap.signature!==composerSignature()||
    state.composerPreviewSignature!==snap.signature){
  notify('현재 규칙과 일치하는 미리보기가 없습니다. 먼저 변경 영향 미리보기를 실행하세요.',true);return;
 }
 state.composerReviewOpen=true;
 $('automation-editor-screen').classList.add('is-composer-review');
 updateAutomationEditorHeading();
 document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});
 window.scrollTo({top:0,behavior:'instant'});
 const target=$('composer-result-section');target.focus({preventScroll:true});
}
function setupComposerReviewWorkspace(){
 const result=$('composer-result-section');
 const heading=result.querySelector('.composer-result-heading');
 const overview=el('div','ux-review-overview');
 for(const id of ['composer-preview-metrics','composer-sample-summary','composer-preview-coverage'])overview.append($(id));
 heading.after(overview);
 const layout=el('div','ux-review-layout');
 const main=el('section','ux-review-main');
 main.setAttribute('aria-label','일감별 변경 상세 검토');
 const mainHeading=el('div','ux-review-pane-heading');
 mainHeading.append(el('strong','','상세 결과 검토'),el('span','','검색·선택은 표시된 최대 50건만 대상으로 합니다.'));
 main.append(mainHeading,$('composer-review-controls'),$('composer-review-selection'),result.querySelector('.composer-preview-table'));
 const side=el('aside','ux-review-side');side.setAttribute('aria-label','검토 결과 도구');
 const sideHeading=el('div','ux-review-pane-heading');
 sideHeading.append(el('strong','','검토 결과 활용'),el('span','','선택 CSV와 전체 CSV는 실행·승인 기능이 아닙니다.'));
 side.append(sideHeading,$('composer-export-panel'),$('composer-issue-advisory'));
 layout.append(main,side);result.append(layout);
}
setupComposerReviewWorkspace();
$('ux-review-back-library').addEventListener('click',()=>$('automation-back-library').click());
$('ux-review-back-edit').addEventListener('click',()=>{
 leaveComposerReviewScreen();
 document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});
 window.scrollTo({top:0,behavior:'instant'});
 $('composer-validate').focus({preventScroll:true});
});
function isAutomationDirty(mode=state.automationMode){
 if(mode==='conditions'){
  if(!state.ruleSchema)return false;
  const currentSig=JSON.stringify(draftFromForm());
  if(state.basicSavedSignature!==null)return currentSig!==state.basicSavedSignature;
  const form=draftFromForm();
  return !!(form.name||form.conditions.length||form.trigger!=='MANUAL'||form.match!=='ALL'||form.actionRuleId!=='RULE-001');
 }
 if(mode==='composer'){
  if(!state.composerSchema)return false;
  const currentSig=composerSignature();
  if(state.composerSavedSignature!==null)return currentSig!==state.composerSavedSignature;
  const form=draftComposer();
  return !!(form.name||form.conditions.length||form.trigger!=='MANUAL'||form.match!=='ALL'||form.actions.length!==1||form.actions[0]?.type!=='ADD_LABEL'||form.actions[0]?.value);
 }
 return false;
}
function confirmLeaveAutomationEditor(){
 return !isAutomationDirty()||confirm('저장되지 않은 변경사항이 있습니다. 저장하지 않고 이동하시겠습니까?');
}
/* UX-R2: explicit save -> Dry Run handoff. No automatic Run creation or Jira mutation. */
function hideUxr2Handoff(){
 state.uxr2Handoff=null;
 const area=$('uxr2-handoff');if(area)area.hidden=true;
}
function showUxr2Handoff(mode,draft){
 if(!state.selectedId||!draft?.id)return hideUxr2Handoff();
 state.uxr2Handoff={profileId:state.selectedId,mode,draftId:draft.id};
 const area=$('uxr2-handoff');if(!area)return;
 $('uxr2-handoff-detail').textContent=mode==='conditions'
  ?'기본 RULE 조건 초안을 저장했습니다. Dry Run에서 기본 제공 규칙을 확인하고 직접 실행하세요.'
  :'사용자 정의 룰 초안을 저장했습니다. Dry Run에서 해당 룰과 조회 범위를 확인하고 직접 실행하세요.';
 area.hidden=false;
}
function prepareSavedRuleDryRun(){
 const item=state.uxr2Handoff,profile=current();
 if(!item||!profile||profile.id!==item.profileId){hideUxr2Handoff();notify('프로젝트가 변경되어 규칙 검증 준비를 취소했습니다.',true);return;}
 if(isAutomationDirty()){notify('미저장 변경사항이 있습니다. 초안을 저장한 뒤 Dry Run으로 이동하세요.',true);return;}
 if(state.busy||state.runCreatePending){notify('실행 중인 작업을 먼저 마무리하세요.',true);return;}
 const previous=state.dryRulePreference;
 state.dryRulePreference=item.mode==='conditions'?'__BASE__':item.draftId;
 selectTab('dryrun');
 if(state.activeTab!=='dryrun'){state.dryRulePreference=previous;return;}
 prepareNewDryRun();
 setDryCreateFeedback('규칙 초안의 검증 준비 화면입니다. 프로젝트·룰·조회 상한을 확인한 다음 Dry Run 실행을 직접 선택하세요. 자동 실행은 하지 않았습니다.','warning');
}
function showAutomationScreen(target){
 if(target!=='library'&&target!=='editor')return;
 if(target==='library'){leaveComposerReviewScreen();closeTemplateCreate();}
 if(target==='editor')hideUxr2Handoff();
 state.automationScreen=target;
 $('automation-library-screen').hidden=target!=='library';
 $('automation-editor-screen').hidden=target!=='editor';
 if(target==='library')setLibraryView(state.libraryView);
 if(target==='editor')updateAutomationEditorHeading();
}
function updateAutomationEditorHeading(){
 if(state.composerReviewOpen&&state.automationMode==='composer'){
  $('automation-editor-title').textContent='변경 영향 검토';
  $('automation-editor-description').textContent='현재 규칙의 예상 변경을 확인하고 검토할 일감을 선택합니다. 실행 승인·Jira 변경은 아닙니다.';
  $('automation-editor-status').textContent='읽기 전용 결과 · 실제 변경 0건';
  return;
 }
 const mode=state.automationMode,composer=mode==='composer';
 const editing=composer?state.editingComposerId:state.editingRuleId;
 const origin=editing?'edit':state.editorOrigin==='copy'?'copy':state.editorOrigin==='template'?'template':'new';
 const name=(composer?$('composer-name').value:$('rule-name').value).trim();
 const kind=composer?'사용자 정의 룰':'기본 룰 조건';
 const title=origin==='edit'?'기존 초안 수정':origin==='copy'?'복제본으로 새 초안 작성':origin==='template'?'템플릿으로 새 초안 작성':'새 초안 작성';
 $('automation-editor-title').textContent=`${title} · ${name||kind}`;
 $('automation-editor-description').textContent=origin==='edit'
  ?'저장된 기존 초안을 수정하는 중입니다. 저장하면 이 초안의 내용이 업데이트됩니다. 새로운 초안이 생성되지는 않습니다.'
  :origin==='copy'?'원본을 복제한 새 미저장 초안입니다. 저장하면 원본과 별개의 초안이 생성됩니다.'
  :origin==='template'?'사용자 템플릿을 불러온 미저장 초안입니다. 원본 초안이나 템플릿은 변경되지 않습니다.'
  :'새 로컬 초안을 작성 중입니다. 저장하면 새 초안이 추가됩니다.';
 $('automation-editor-status').textContent=`${origin==='edit'?'기존 초안 수정':origin==='copy'?'복제본 · 미저장':origin==='template'?'템플릿 기반 · 미저장':'새 초안 · 미저장'} · ${kind} · Jira 변경 차단`;
 $('rule-save').textContent=state.editingRuleId?'기존 조건 초안 변경사항 저장':'새 조건 초안 저장';
 $('composer-save').textContent=state.editingComposerId?'기존 룰 초안 변경사항 저장':'새 룰 초안 저장';
 const banner=$('automation-editor-edit-hint');
 if(banner){
  banner.dataset.mode=origin;
  banner.querySelector('strong').textContent=origin==='edit'?'기존 초안을 수정하고 있습니다':origin==='copy'?'복제본으로 새 초안을 작성하고 있습니다':origin==='template'?'템플릿으로 새 초안을 작성하고 있습니다':'새 초안을 작성하고 있습니다';
  banner.querySelector('span').textContent=origin==='edit'
   ?'기존 초안을 저장하면 같은 초안 ID의 내용이 변경됩니다. 새 룰이 추가되지 않습니다.'
   :origin==='copy'?'저장 전에는 복제본이 생성되지 않습니다. 저장하면 원본과 별개로 추가됩니다.'
   :origin==='template'?'템플릿을 복사한 미저장 규칙입니다. 저장해야 새 로컬 초안이 생성됩니다. 기본 룰 조건은 저장 시 다음 Dry Run에 영향을 줄 수 있습니다.'
   :'저장 전까지는 미저장 상태이며, 저장하면 새로운 로컬 초안이 생성됩니다.';
 }
}

function openAutomationEditor(mode){
 switchAutomationMode(mode,true);
 showAutomationScreen('editor');
 document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});
 window.scrollTo({top:0,behavior:'instant'});
 $('automation-editor-title').focus({preventScroll:true});
}
/* G3-C16D: unified presentation, existing draft types and APIs unchanged. */
function switchAutomationMode(mode,force=false){
 if(!force&&state.automationScreen==='editor'&&mode!==state.automationMode&&!confirmLeaveAutomationEditor())return;

 if(mode!=='conditions'&&mode!=='composer')return;
 if(mode!=='composer')leaveComposerReviewScreen();
 if(state.automationMode!==mode)hideUxr2Handoff();
 state.automationMode=mode;
 document.querySelectorAll('[data-automation-mode]').forEach(view=>{view.hidden=view.dataset.automationMode!==mode;});
 document.querySelectorAll('[data-automation-switch]').forEach(btn=>{const selected=btn.dataset.automationSwitch===mode;btn.classList.toggle('selected',selected);btn.setAttribute('aria-pressed',String(selected));});
 renderUnifiedDraftList();
 if(state.automationScreen==='editor')updateAutomationEditorHeading();
 if(mode==='composer')loadComposerCapabilities();
}
async function loadAutomationDrafts(){await Promise.all([loadRuleDrafts(),loadComposerDrafts(),loadRuleTemplates()]);}
/* G3-C16M: list/search and copy only. Both draft types remain independent. */
function cloneDraftPayload(mode,d){
 const suffix=' · 복사본';
 const name=Array.from(d.name).slice(0,100-Array.from(suffix).length).join('')+suffix;
 const data={profileId:d.profileId,name,trigger:d.trigger,match:d.match,
  conditions:d.conditions.map(c=>({field:c.field,operator:c.operator,value:c.value}))};
 if(mode==='conditions')return {...data,actionRuleId:d.actionRuleId};
 if(mode==='composer')return {...data,actions:d.actions.map(a=>({...a}))};
 throw new Error('지원하지 않는 규칙 초안 유형입니다.');
}
function openDuplicatedDraft(mode,d){
 const profile=current();
 if(!profile||profile.id!==d.profileId){notify('규칙이 저장된 프로젝트를 다시 선택하세요.',true);return;}
 const copy=cloneDraftPayload(mode,d);
 // IMPORTANT: basic-rule drafts feed the latest-rule filter into Dry Run.
 // Do NOT silently POST a clone: require explicit user save to adopt any new filter.
 switchAutomationMode(mode,true);
 state.editorOrigin='copy';
 if(mode==='conditions')setDraft({...copy,id:null});
 else{
  setComposerDraft({...copy,id:null});
  state.composerSavedSignature=null;
  renderComposerFlow();
 }
 renderUnifiedDraftList();
 openAutomationEditor(mode);
 notify(mode==='conditions'
  ?'복제본을 새 작성 내용으로 열었습니다. 저장 전에는 원본과 기본 룰 적용 조건이 바뀌지 않습니다. 저장하면 해당 RULE의 최신 조건으로 사용될 수 있습니다.'
  :'복제본을 새 작성 내용으로 열었습니다. 이름과 작업을 확인한 뒤 저장하세요. 원본은 유지되며 Jira 실행은 차단됩니다.');
}
// Present the next actionable step instead of an inert empty-list message.
// No write occurs until the user explicitly saves an editor draft.
function renderAutomationDraftEmpty(root,filtered){
 const box=el('div','ux-library-empty');box.setAttribute('role','status');
 const title=el('strong','',filtered?'검색 결과가 없습니다':'아직 저장된 규칙이 없습니다');
 const hint=el('p','',filtered?'검색어 또는 작성 방식을 변경하면 저장된 규칙을 다시 볼 수 있습니다.':'빠른 시작 템플릿을 선택하거나 새 규칙을 작성해 보세요. Jira 실제 변경은 차단됩니다.');
 const button=el('button','button'+(filtered?'':' primary'),filtered?'검색 조건 초기화':'새 규칙 만들기');
 button.type='button';
 button.addEventListener('click',()=>{
  if(filtered){$('automation-draft-query').value='';$('automation-draft-type').value='ALL';$('automation-draft-usage').value='ALL';$('automation-draft-sort').value='RECENT';renderUnifiedDraftList();$('automation-draft-query').focus();}
  else document.querySelector('[data-ux-new-rule="composer"]').click();
 });
 box.append(title,hint,button);root.append(box);
}
function openExistingDraft(mode,d){
 const profile=current();
 if(!profile||profile.id!==d.profileId){notify('현재 프로젝트의 규칙 초안만 수정할 수 있습니다.',true);return;}
 switchAutomationMode(mode,true);
 state.editorOrigin='edit';
 if(mode==='conditions')setDraft(d);else setComposerDraft(d);
 openAutomationEditor(mode);
 notify(`기존 초안 ‘${d.name}’ 수정 화면입니다. 저장 시 원본 초안이 업데이트됩니다. Jira 실행은 차단됩니다.`);
}
async function deleteLibraryDraft(mode,d,button){
 const profile=current();
 if(!profile||profile.id!==d.profileId){notify('현재 프로젝트의 규칙 초안만 삭제할 수 있습니다.',true);return;}
 // A base-rule's latest saved draft is consumed by later Dry Runs. Removing it
 // can re-enable the prior saved conditions or the built-in default filter.
 const impact=mode==='conditions'
  ?`기본 룰 조건 초안 ‘${d.name}’ (${d.actionRuleId})을 삭제하시겠습니까?\n\n이 초안이 해당 RULE의 최신 조건이라면 이전에 저장된 조건 또는 기본 조건이 적용될 수 있습니다. Jira 일감은 변경되지 않습니다.`
  :`사용자 정의 룰 초안 ‘${d.name}’을 삭제하시겠습니까?\n\n로컬에 저장된 이 초안이 삭제되며 복구할 수 없습니다. Jira 일감은 변경되지 않습니다.`;
 if(!confirm(impact))return;
 await busyRun(button,async()=>{
  const url=mode==='conditions'?`/api/rule-drafts/${d.id}`:`/api/composed-rules/${d.id}`;
  const result=await api(url,'DELETE',{});
  if(result.deleted!==true)throw new Error('초안이 이미 삭제되었거나 존재하지 않습니다. 목록을 새로고침하세요.');
  if(mode==='conditions'&&state.editingRuleId===d.id)resetDraft();
  if(mode==='composer'&&state.editingComposerId===d.id)resetComposer();
  await loadAutomationDrafts();
  notify(`‘${d.name}’ 초안을 삭제했습니다. Jira 일감은 변경되지 않았습니다.`);
 });
}
/* G3-C18-A: The server selects the first (newest) saved basic condition draft
   per RULE ID for later Dry Runs. Preserve the API's ordered list when assigning
   usage. Sorting/filtering this library must never change that selection. */
function classifyLibraryDrafts(ruleDrafts,composerDrafts){
 const seenRuleIds=new Set();
 const records=[];
 for(const d of ruleDrafts){
  const latest=!seenRuleIds.has(d.actionRuleId);
  seenRuleIds.add(d.actionRuleId);
  records.push({mode:'conditions',draft:d,usage:latest?'BASE_CURRENT':'BASE_PREVIOUS'});
 }
 for(const d of composerDrafts)records.push({mode:'composer',draft:d,usage:'COMPOSER_DRAFT'});
 return records;
}
function draftUsageLabel(usage){
 return usage==='BASE_CURRENT'?'기본 룰 Dry Run 현재 조건':
  usage==='BASE_PREVIOUS'?'기본 룰 이전 조건 초안':'저장된 신규 룰 초안 · 실행 미연결';
}
/* UX-R5-A: catalog rules are always visible, while enabledRules is per-project.
   Never conflate defaultEnabled with the saved project setting, and never imply Jira writes. */
function renderBaseRuleOverview(){
 const root=$('uxr5-base-list'),context=$('uxr5-base-context');
 if(!root||!context)return;
 root.replaceChildren();
 const p=current();
 const savedIds=p&&Array.isArray(p.enabledRules)?p.enabledRules:null;
 const pending=state.baseRulePending?.profileId===p?.id?state.baseRulePending:null;
 const conditionState=state.baseRuleConditionsStatus;
 const latestConditions=new Map();
 if(conditionState==='ready'){
  for(const d of state.ruleDrafts){
   if(d.profileId===p?.id&&!latestConditions.has(d.actionRuleId))latestConditions.set(d.actionRuleId,d);
  }
 }
 const rules=state.rules;
 $('uxr5-base-total').textContent=rules.length+'개';
 context.textContent=!p?'프로젝트를 선택하면 활성 상태와 현재 조건을 확인할 수 있습니다.':
  `${p.name} (${p.projectKey}) · Dry Run 대상 ${savedIds?savedIds.filter(id=>rules.some(r=>r.id===id)).length+'개 활성':'확인 불가'} · Jira 실제 변경 차단`;
 if(!rules.length){root.append(el('p','uxr5-base-placeholder','기본 제공 룰을 불러오는 중입니다.'));return;}
 for(const rule of rules){
  const enabled=savedIds?savedIds.includes(rule.id):null;
  const planned=pending?pending.enabledRules.includes(rule.id):enabled;
  const changed=pending&&planned!==enabled;
  const row=el('div','uxr5-base-row');row.setAttribute('role','listitem');
  const info=el('div','uxr5-base-info');
  info.append(el('span','uxr5-base-id',rule.id),el('strong','uxr5-base-name',rule.name));
  const details=el('details','uxr5-base-details');
  const summary=el('summary','','설명 보기');
  details.append(summary,el('p','',rule.description));
  info.append(details);
  const states=el('div','uxr5-base-states');
  const status=el('span','uxr5-base-badge',enabled===true?'Dry Run 대상 ON':enabled===false?'Dry Run 대상 OFF':'프로젝트 상태 미확인');
  status.dataset.tone=enabled===true?'enabled':enabled===false?'disabled':'unknown';
  if(changed)row.dataset.pending='true';
  const saved=latestConditions.get(rule.id);
  const condition=el('span','uxr5-base-condition',!p?'프로젝트 선택 전':
   conditionState==='loading'?'조건 조회 중':conditionState==='error'?'조건 확인 불가':
   saved?`최신 저장 조건 · ${saved.conditions.length}개`:'기본 조건 사용');
  states.append(status,condition);
  const actions=el('div','uxr5b-row-actions');
  const toggleLabel=el('label','uxr5b-toggle');
  const toggle=el('input');toggle.type='checkbox';toggle.checked=planned===true;
  toggle.disabled=!p||!savedIds||p.sourceMode==='DEMO'||state.busy;
  toggle.setAttribute('aria-label',`${rule.id} Dry Run 대상 사용`);
  toggle.dataset.ruleId=rule.id;
  if(typeof toggle.addEventListener==='function')toggle.addEventListener('change',()=>stageBaseRuleEnabled(rule.id,toggle.checked));
  toggleLabel.append(toggle,el('span','',changed?'저장 전':'사용'));
  const edit=el('button','button uxr5b-row-button','조건 편집');edit.type='button';edit.disabled=!p||conditionState!=='ready';
  if(typeof edit.addEventListener==='function')edit.addEventListener('click',()=>openBaseRuleCondition(rule.id));
  const dry=el('button','button uxr5b-row-button','Dry Run 준비');dry.type='button';dry.disabled=!p;
  if(typeof dry.addEventListener==='function')dry.addEventListener('click',()=>prepareBaseRuleDryRun());
  actions.append(toggleLabel,edit,dry);
  if(saved&&conditionState==='ready'){
   const history=el('button','button uxr5c-history-action','조건 이력');history.type='button';
   history.setAttribute('aria-label',`${rule.id} 조건 이력 보기`);
   if(typeof history.addEventListener==='function')history.addEventListener('click',()=>openUxr5cRuleHistory(rule.id));
   actions.append(history);
  }
  row.append(info,states,actions);root.append(row);
  }
 if($('uxr5b-pending'))renderBaseRulePendingControls();
}
/* UX-R5-C: primary custom drafts and advanced condition history are presentation-only.
   Existing save/copy/delete handlers preserve their explicit local mutation contract. */
function renderUxr5cCustomRules(){
 const root=$('uxr5c-custom-list'),count=$('uxr5c-custom-count');
 if(!root||!count)return;
 root.replaceChildren();
 const p=current(),status=state.composerDraftsStatus;
 if(!p){count.textContent='프로젝트 미선택';root.append(el('p','uxr5c-custom-empty','프로젝트를 선택하면 저장된 사용자 규칙을 확인할 수 있습니다.'));return;}
 if(status==='loading'||status==='unavailable'){
  count.textContent='조회 중';root.append(el('p','uxr5c-custom-empty','사용자 규칙을 불러오는 중입니다.'));return;
 }
 if(status==='error'){
  count.textContent='확인 불가';root.append(el('p','uxr5c-custom-empty','사용자 규칙을 조회하지 못했습니다. 0건으로 표시하지 않습니다.'));return;
 }
 const all=state.composerDrafts.filter(d=>d.profileId===p.id);
 const query=$('uxr5c-custom-query')?.value.trim().toLocaleLowerCase('ko-KR')||'';
 const shown=all.filter(d=>String(d.name||'').toLocaleLowerCase('ko-KR').includes(query));
 count.textContent=query?`${shown.length} / ${all.length}개`:`${all.length}개`;
 if(!all.length){
  const empty=el('div','uxr5c-custom-empty');empty.append(el('strong','','저장된 사용자 규칙이 없습니다.'),el('p','','기본 룰 6개는 위에서 관리할 수 있습니다. 새 규칙은 템플릿 또는 새 규칙 만들기에서 작성하세요.'));
  root.append(empty);return;
 }
 if(!shown.length){root.append(el('p','uxr5c-custom-empty','검색 조건에 일치하는 사용자 규칙이 없습니다.'));return;}
 for(const d of shown){
  const row=el('div','uxr5c-custom-row');row.setAttribute('role','listitem');
  const info=el('div','uxr5c-custom-info');info.append(el('strong','',d.name),el('small','',`조건 ${d.conditions?.length||0}개 · 작업 ${d.actions?.length||0}개 · ${format(d.updatedAt)}`));
  const stateLabel=el('span','uxr5c-custom-state','저장된 초안 · 자동 실행 미연결');
  const buttons=el('div','uxr5c-custom-actions');
  for(const [label,cls,callback] of [
   ['수정','automation-draft-edit',()=>openExistingDraft('composer',d)],
   ['복제','automation-draft-clone',()=>openDuplicatedDraft('composer',d)],
   ['템플릿 저장','automation-draft-template',()=>openTemplateCreate('composer',d)],
   ['삭제','automation-draft-delete danger-text',(button)=>deleteLibraryDraft('composer',d,button)]
  ]){
   const button=el('button','button '+cls,label);button.type='button';button.setAttribute('aria-label',`${d.name} ${label}`);
   button.addEventListener('click',()=>callback(button));buttons.append(button);
  }
  row.append(info,stateLabel,buttons);root.append(row);
 }
}
function openUxr5cRuleHistory(ruleId){
 const rule=state.rules.find(r=>r.id===ruleId);
 if(!rule||state.baseRuleConditionsStatus!=='ready')return;
 const history=$('uxr5c-history');if(!history)return;
 history.open=true;
 $('automation-draft-query').value=rule.id;
 $('automation-draft-type').value='conditions';
 $('automation-draft-usage').value='ALL';
 $('automation-draft-sort').value='RECENT';
 renderUnifiedDraftList();
 history.scrollIntoView({behavior:'auto',block:'start'});
 $('automation-draft-query').focus({preventScroll:true});
}
function renderUnifiedDraftList(){
 renderBaseRuleOverview();
 if(typeof renderUxr5cCustomRules==='function')renderUxr5cCustomRules();
 const root=$('automation-draft-list');if(!root)return;root.replaceChildren();
 // getBaseRuleFilterSnapshot uses the same newest-first ruleDrafts order.
 const records=classifyLibraryDrafts(state.ruleDrafts,state.composerDrafts);
 const query=$('automation-draft-query').value.trim().toLocaleLowerCase('ko-KR');
 const filter=$('automation-draft-type').value;
 const usageFilter=$('automation-draft-usage').value;
 const sort=$('automation-draft-sort').value;
 const visible=records.filter(({mode,draft:d,usage})=>(filter==='ALL'||filter===mode)&&
  (usageFilter==='ALL'||usage===usageFilter)&&
  (!query||[d.name,d.actionRuleId,mode==='conditions'?'기본 룰 조건':'새 룰',draftUsageLabel(usage)]
   .some(v=>String(v||'').toLocaleLowerCase('ko-KR').includes(query))));
 if(sort==='NAME')visible.sort((a,b)=>a.draft.name.localeCompare(b.draft.name,'ko-KR')||
  String(b.draft.updatedAt||'').localeCompare(String(a.draft.updatedAt||'')));
 else visible.sort((a,b)=>String(b.draft.updatedAt||'').localeCompare(String(a.draft.updatedAt||'')));
 const currentCount=records.filter(r=>r.usage==='BASE_CURRENT').length;
 const priorCount=records.filter(r=>r.usage==='BASE_PREVIOUS').length;
 const composerCount=records.filter(r=>r.usage==='COMPOSER_DRAFT').length;
 $('automation-draft-count').textContent=`저장 ${records.length}건 · 표시 ${visible.length}건`;
 updateLibraryNavigationCounts();
 $('automation-draft-state-count').textContent=`기본 룰 현재 조건 ${currentCount} · 이전 조건 ${priorCount} · 신규 룰 초안 ${composerCount}`;
 const historyCount=$('uxr5c-history-count');if(historyCount)historyCount.textContent=state.baseRuleConditionsStatus==='error'?'조건 확인 불가':state.baseRuleConditionsStatus==='loading'?'조건 조회 중':`현재 ${currentCount} · 이전 ${priorCount}`;
 const hasSearch=!!query||filter!=='ALL'||usageFilter!=='ALL'||sort!=='RECENT';
 $('automation-draft-reset').disabled=!hasSearch;
 if(!records.length){renderAutomationDraftEmpty(root,false);return;}
 if(!visible.length){renderAutomationDraftEmpty(root,true);return;}
 for(const {mode,draft:d,usage} of visible){
  const row=el('div','automation-draft-row');row.dataset.usage=usage;
  const item=el('div','rule-draft-item automation-draft-entry');
  const selected=mode==='conditions'?state.editingRuleId===d.id:state.editingComposerId===d.id;
  item.classList.toggle('selected',selected&&state.automationMode===mode);
  const content=el('span','rule-draft-content');
  const detail=mode==='conditions'?`${d.actionRuleId} · 조건 ${d.conditions.length}`:
   `작업 ${d.actions.length} · 조건 ${d.conditions.length}`;
  content.append(el('strong','',d.name),el('small','',`${detail} · 마지막 저장 ${format(d.updatedAt)}`));
  item.append(content,el('span','draft-status ux-draft-usage',draftUsageLabel(usage)));
  const actions=el('div','automation-draft-actions');
  const edit=el('button','button automation-draft-edit','수정');edit.type='button';
  edit.setAttribute('aria-label',`${d.name} 기존 초안 수정`);
  edit.addEventListener('click',()=>openExistingDraft(mode,d));
  const copy=el('button','button automation-draft-clone','복제');copy.type='button';
  copy.setAttribute('aria-label',`${d.name} 새 초안으로 복제`);
  copy.addEventListener('click',()=>openDuplicatedDraft(mode,d));
  const saveTemplate=el('button','button automation-draft-template','템플릿 저장');saveTemplate.type='button';
  saveTemplate.setAttribute('aria-label',`${d.name} 사용자 템플릿으로 저장`);
  saveTemplate.addEventListener('click',()=>openTemplateCreate(mode,d));
  const remove=el('button','button danger-text automation-draft-delete','삭제');remove.type='button';
  remove.setAttribute('aria-label',`${d.name} 저장된 초안 삭제`);
  remove.addEventListener('click',()=>deleteLibraryDraft(mode,d,remove));
  actions.append(edit,copy,saveTemplate,remove);
  row.append(item,actions);root.append(row);
 }
}
$('uxr5c-custom-query').addEventListener('input',renderUxr5cCustomRules);
$('automation-draft-query').addEventListener('input',renderUnifiedDraftList);
$('automation-draft-type').addEventListener('change',renderUnifiedDraftList);
$('automation-draft-usage').addEventListener('change',renderUnifiedDraftList);
$('automation-draft-sort').addEventListener('change',renderUnifiedDraftList);
$('automation-draft-reset').addEventListener('click',()=>{
 $('automation-draft-query').value='';$('automation-draft-type').value='ALL';$('automation-draft-usage').value='ALL';$('automation-draft-sort').value='RECENT';renderUnifiedDraftList();
});
/* G3-C18-B local user templates are frozen, project-scoped and never executable. */
function closeTemplateCreate(){
 state.templateSource=null;
 const form=$('automation-template-create');if(form)form.hidden=true;
 const feedback=$('automation-template-create-feedback');if(feedback)feedback.textContent='';
}
function openTemplateCreate(mode,draft){
 const p=current();if(!p||draft.profileId!==p.id){notify('현재 프로젝트의 저장된 초안만 등록할 수 있습니다.',true);return;}
 state.templateSource={mode,draftId:draft.id,profileId:p.id};
 setLibraryView('templates',{resetScroll:true});setTemplateFilter('CUSTOM');
 $('automation-template-create').hidden=false;
 $('automation-template-origin').textContent=`원본: ${draft.name} · ${mode==='conditions'?'기본 룰 조건':'사용자 정의 룰'} · 원본은 변경되지 않습니다.`;
 $('automation-template-name').value=draft.name;
 $('automation-template-create-feedback').textContent='';
 $('automation-template-name').focus();
}
async function loadRuleTemplates(){
 const p=current();state.ruleTemplates=[];renderRuleTemplates();
 if(!p)return;
 try{
  const response=await api('/api/rule-templates?profileId='+encodeURIComponent(p.id));
  if(current()?.id!==p.id)return; // late response from a previous project is not rendered
  state.ruleTemplates=response.templates;
 }catch(e){if(current()?.id!==p.id)return;notify('사용자 템플릿을 조회하지 못했습니다. '+e.message,true);}
 renderRuleTemplates();
}
function renderRuleTemplates(){
 const root=$('automation-template-list');if(!root)return;root.replaceChildren();
 const templates=state.ruleTemplates;
 $('automation-template-count').textContent=`저장 ${templates.length}개`;
 updateLibraryNavigationCounts();
 if(!templates.length){root.append(el('p','ux-template-empty','사용자 템플릿이 없습니다. 아래 저장된 규칙에서 ‘템플릿 저장’을 눌러 추가할 수 있습니다.'));return;}
 for(const template of templates){
  const row=el('div','ux-user-template-item');
  const label=el('div','ux-user-template-label');
  label.append(el('strong','',template.name),el('small','',`${template.sourceType==='conditions'?'기본 룰 조건':'사용자 정의 룰'} · ${template.sourceType==='composer'?`작업 ${template.definition.actions.length}개 · `:''}조건 ${template.definition.conditions.length}개 · 저장 ${format(template.createdAt)}`));
  const buttons=el('div','ux-user-template-actions');
  const use=el('button','button','이 템플릿으로 작성');use.type='button';
  use.setAttribute('aria-label',`${template.name} 템플릿으로 새 초안 작성`);
  use.addEventListener('click',()=>startFromRuleTemplate(template));
  const remove=el('button','button danger-text','삭제');remove.type='button';
  remove.setAttribute('aria-label',`${template.name} 사용자 템플릿 삭제`);
  remove.addEventListener('click',()=>deleteRuleTemplate(template,remove));
  buttons.append(use,remove);row.append(label,buttons);root.append(row);
 }
}
function startFromRuleTemplate(template){
 const p=current();if(!p||p.id!==template.profileId){notify('현재 프로젝트와 다른 템플릿입니다.',true);return;}
 const mode=template.sourceType;
 // Explicitly omit saved IDs. Templates must never become editing a previous draft.
 const raw=template.definition;
 const input={profileId:p.id,name:raw.name,trigger:raw.trigger,match:raw.match,
  conditions:raw.conditions.map(c=>({...c})),
  ...(mode==='conditions'?{actionRuleId:raw.actionRuleId}:{actions:raw.actions.map(a=>({...a}))})};
 if(mode==='conditions'){resetDraft();setDraft(input);state.basicSavedSignature=null;}
 else{resetComposer();setComposerDraft({...input,id:null});state.composerSavedSignature=null;}
 state.editorOrigin='template';openAutomationEditor(mode);
 notify(`사용자 템플릿 ‘${template.name}’을 미저장 규칙으로 열었습니다. 검토 후 저장하세요. Jira 실행은 차단됩니다.`);
}
async function deleteRuleTemplate(template,button){
 const p=current();if(!p||p.id!==template.profileId){notify('현재 프로젝트의 템플릿만 삭제할 수 있습니다.',true);return;}
 if(!confirm(`사용자 템플릿 ‘${template.name}’을 삭제하시겠습니까?\n원본 초안 및 기존 규칙은 삭제되지 않습니다.`))return;
 await busyRun(button,async()=>{
  const result=await api('/api/rule-templates/'+template.id,'DELETE',{profileId:p.id});
  if(result.deleted!==true)throw new Error('템플릿 삭제 결과가 올바르지 않습니다.');
  await loadRuleTemplates();
  notify(`사용자 템플릿 ‘${template.name}’을 삭제했습니다. 원본 초안은 유지됩니다.`);
 });
}
$('automation-template-cancel').addEventListener('click',closeTemplateCreate);
$('automation-template-name').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeTemplateCreate();}});
$('automation-template-create').addEventListener('submit',event=>{
 event.preventDefault();
 const source=state.templateSource,p=current();
 if(!source||!p||source.profileId!==p.id){$('automation-template-create-feedback').textContent='프로젝트 또는 등록할 원본 초안을 다시 선택하세요.';return;}
 const name=$('automation-template-name').value.trim();
 const btn=$('automation-template-submit');
 busyRun(btn,async()=>{
  try{
   await api('/api/rule-templates','POST',{profileId:p.id,sourceType:source.mode,sourceDraftId:source.draftId,name});
   closeTemplateCreate();await loadRuleTemplates();
   notify(`‘${name}’ 사용자 템플릿을 저장했습니다. 실제 규칙·기본 조건·Jira 데이터는 변경되지 않았습니다.`);
  }catch(e){$('automation-template-create-feedback').textContent=e.message;}
 });
});
for(const btn of document.querySelectorAll('[data-automation-switch]'))btn.addEventListener('click',()=>switchAutomationMode(btn.dataset.automationSwitch));
for(const btn of document.querySelectorAll('[data-ux-new-rule]'))btn.addEventListener('click',()=>{
 const mode=btn.dataset.uxNewRule;
 if(state.automationScreen==='editor'&&!confirmLeaveAutomationEditor())return;
 if(mode==='composer')resetComposer();else resetDraft();
 state.editorOrigin='new';
 openAutomationEditor(mode);
});
for(const btn of document.querySelectorAll('[data-ux-template]'))btn.addEventListener('click',()=>{
 resetComposer();
 state.editorOrigin='new';
 $('composer-template').value=btn.dataset.uxTemplate;
 exampleComposer();
 openAutomationEditor('composer');
 notify('템플릿을 미저장 규칙으로 열었습니다. 조건과 실행 작업을 확인한 뒤 저장하세요. Jira 변경은 차단됩니다.');
});
$('uxr2-handoff-dry').addEventListener('click',prepareSavedRuleDryRun);
$('automation-back-library').addEventListener('click',()=>{
 if(!confirmLeaveAutomationEditor())return;
 showAutomationScreen('library');
 renderUnifiedDraftList();
 document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});
 window.scrollTo({top:0,behavior:'instant'});
 $('ux-tab-'+state.libraryView).focus({preventScroll:true});
});
window.addEventListener('beforeunload',event=>{
 if(state.activeTab!=='automation'||state.automationScreen!=='editor'||!isAutomationDirty())return;
 event.preventDefault();event.returnValue='';
});
function current(){return state.profiles.find(p=>p.id===state.selectedId)||null;}
function rememberCurrentProfile(){try{localStorage.setItem('jsa-last-profile-id',state.selectedId||'');}catch{}}
function showLauncher(){
 if(!confirmDiscardBaseRulePending())return;
 if(state.activeTab==='automation'&&state.automationScreen==='editor'&&!confirmLeaveAutomationEditor())return;
 if(state.busy||state.runCreatePending){notify('진행 중인 Dry Run을 중지한 뒤 프로젝트 선택 화면으로 돌아가세요.',true);return;}
 if(state.activeTab==='automation'&&state.automationScreen==='editor')showAutomationScreen('library');
 $('launcher-screen').hidden=false;$('workspace-layout').hidden=true;
 renderLauncher();
}
function enterWorkspace(tab='automation'){
 $('launcher-screen').hidden=true;$('workspace-layout').hidden=false;
 selectTab(tab);
}
function renderLauncher(){
 const list=$('launcher-profiles');list.replaceChildren();
 const profiles=[...state.profiles].sort((a,b)=>Number(b.id===state.selectedId)-Number(a.id===state.selectedId));
 if(!profiles.length)list.append(el('p','launcher-empty','등록된 프로젝트가 없습니다. 새 프로젝트 설정 또는 계정 관리를 시작하세요.'));
 for(const p of profiles){
  const selected=p.id===state.selectedId;
  const btn=el('button','launcher-profile'+(selected?' active':''));btn.type='button';btn.setAttribute('aria-pressed',String(selected));
  btn.append(el('strong','',p.name),el('small','',p.projectKey+' · '+(p.sourceMode==='DEMO'?'데모 데이터':p.jiraBaseUrl||'Jira 연결 필요')));
  btn.addEventListener('click',()=>changeActiveProfile(p.id));list.append(btn);
 }
 $('launcher-enter').disabled=!current();
 const p=current();$('launcher-selection').textContent=p?'선택됨 · '+p.name+' / '+p.projectKey+' · '+(p.sourceMode==='DEMO'?'DEMO':p.jiraBaseUrl||'Jira 사이트 미설정'):'프로젝트를 선택해 주세요.';
}
function changeActiveProfile(id){
 if(id!==state.selectedId&&!confirmDiscardBaseRulePending())return;
 if(id!==state.selectedId&&state.activeTab==='automation'&&state.automationScreen==='editor'&&!confirmLeaveAutomationEditor())return;
 if(state.busy||state.runCreatePending){notify('Dry Run 진행 중에는 프로젝트를 변경할 수 없습니다. 진행 중지 후 다시 시도하세요.',true);return;}
 if(state.selectedId!==id){state.baseRulePending=null;uxr3PendingCompare=null;hideUxr2Handoff();captureDryContext();resetDryRunCandidateDetails();state.operationsAttentionExpanded=false;state.operationsRecoveryExpanded=false;state.operationsRecoveryActions=null;const g=$('ops-action-guide');if(g)g.hidden=true;closeTemplateCreate();state.ruleTemplates=[];state.ruleDrafts=[];state.composerDrafts=[];state.composerDraftsStatus='loading';state.baseRuleConditionsStatus='loading';if($('uxr5c-custom-query'))$('uxr5c-custom-query').value='';if($('uxr5c-history'))$('uxr5c-history').open=false;$('automation-draft-query').value='';$('automation-draft-type').value='conditions';$('automation-draft-usage').value='ALL';$('automation-draft-sort').value='RECENT';state.libraryView='drafts';state.templateFilter='ALL';resetComposerCapability();state.selectedId=id;state.selectedRunId=null;state.dryViewMode='workflow';restoreDryContext(id);state.evalOffset=0;rememberCurrentProfile();resetReleasePrecheck();resetMockExecution();renderUnifiedDraftList();renderRuleTemplates();setTemplateFilter('ALL');setLibraryView('drafts');}
 renderSidebar();fillForm(current());updateSelected();renderLauncher();
 if(state.activeTab==='automation'){resetDraft();resetComposer();showAutomationScreen('library');loadAutomationDrafts();}
 if(state.activeTab==='dryrun'){loadDryRuleOptions();loadRuns();}
 if(state.activeTab==='operations'){
  // Project changes must not leave the previous project's run counts visible.
  $('ops-overview-run').textContent='조회 중';$('ops-overview-attention').textContent='조회 중';
  $('ops-overview-recent-list').replaceChildren();
  $('ops-next-check').hidden=true;$('ops-next-check-list').replaceChildren();
  $('ops-attention-list').replaceChildren(el('p','ops-overview-empty','선택한 프로젝트의 확인 필요 항목 조회 중'));
  $('ops-attention-count').textContent='조회 중';
  $('ops-attention-boundary').hidden=true;
  $('ops-attention-toggle').hidden=true;
  loadOperationSettings();
 }
}

function renderSidebar(){const context=$('sidebar-current-project');if(context)context.textContent=current()?current().name+' · '+current().projectKey:'프로젝트 미선택';const list=$('profile-list');list.replaceChildren();if(!state.profiles.length){list.append(el('p','empty','등록된 프로젝트가 없습니다.'));return;}
 state.profiles.forEach(p=>{const btn=el('button','profile-row'+(p.id===state.selectedId?' active':''));btn.type='button';const info=el('span','');info.append(el('span','',p.name),el('small','',p.projectKey));btn.append(info,el('span','profile-code'+(p.sourceMode==='DEMO'?' demo':''),p.sourceMode==='DEMO'?'DEMO':'JIRA'));btn.addEventListener('click',()=>changeActiveProfile(p.id));list.append(btn);});}
function renderAccountOptions(selected=''){
 const select=$('p-account');
 select.replaceChildren();addOption(select,'','미지정 · 기존 CMD 인증 사용');
 state.accounts.forEach(a=>addOption(select,a.id,a.name+' · '+a.siteUrl+(a.hasToken?'':' · 토큰 없음')));
 select.value=state.accounts.some(a=>a.id===selected)?selected:'';
 updateProfileSiteMode();
}
function updateProfileSiteMode(){
 const account=state.accounts.find(a=>a.id===$('p-account').value);
 const linked=!!account;
 $('p-url-row').hidden=linked;
 $('p-url').required=!linked;
 $('p-url').readOnly=linked || current()?.sourceMode==='DEMO';
 const detail=$('p-site-info');detail.hidden=!linked;
 if(linked){
  $('p-url').value=account.siteUrl;
  detail.textContent='연결된 Jira 사이트: '+account.siteUrl+' · 계정 관리에서 설정한 주소가 자동 적용됩니다.';
 }else{detail.textContent='';}
}
function setProfileSaveFeedback(message,kind='idle'){
 const target=$('profile-save-feedback');target.dataset.kind=kind;target.textContent=message;
}
function setAccountFeedback(message,kind='idle'){const box=$('account-feedback');box.dataset.kind=kind;box.textContent=message;}
function setAccountMode(){const scoped=$('a-mode').value==='scoped';$('a-cloud-row').hidden=!scoped;$('a-cloud').required=scoped;}
function fillAccountForm(a){
 const edit=!!a;state.selectedAccountId=a?.id||null;
 $('account-form-title').textContent=edit?'계정 편집 · '+a.name:'새 Jira 계정';
 $('a-name').value=a?.name||'';$('a-email').value=a?.email||'';$('a-site').value=a?.siteUrl||'';
 $('a-mode').value=a?.authMode||'classic';$('a-cloud').value=a?.cloudId||'';$('a-token').value='';
 $('a-token').required=!edit;$('a-token-required').textContent=edit?'(변경 시에만 입력)':'*';
 $('a-token-note').textContent=edit?'토큰을 유지하려면 비워 두세요. 사이트·이메일·토큰 종류 변경 시에는 새 토큰이 필수입니다.':'토큰은 Windows 현재 사용자 DPAPI로 암호화합니다. DB에는 저장하지 않습니다.';
 $('a-test').hidden=!edit;$('a-delete').hidden=!edit;setAccountMode();
 setAccountFeedback(edit?(a.hasToken?'저장된 API 토큰이 있습니다. 실제 연결 상태는 [연결 다시 확인]을 눌러 확인하세요.':'API 토큰 파일이 없습니다. 새 토큰을 입력한 후 [계정 저장]을 누르세요.'):'사이트, 이메일, 토큰을 입력하세요.');
 renderAccounts();
}
function renderAccounts(){const list=$('account-list');list.replaceChildren();if(!state.accounts.length){list.append(el('p','empty','등록된 계정이 없습니다.'));return;}
 for(const a of state.accounts){const btn=el('button','account-row'+(a.id===state.selectedAccountId?' active':''));btn.type='button';
  btn.append(el('strong','',a.name),el('span','',a.email),el('small','',a.siteUrl+' · '+(a.authMode==='scoped'?'범위 지정':'일반')+(a.hasToken?' · 저장됨':' · 토큰 재등록 필요')));
  btn.addEventListener('click',()=>fillAccountForm(a));list.append(btn);
 }
}
async function loadAccounts(){const data=await api('/api/accounts');state.accounts=data.accounts;renderAccounts();if(state.selectedAccountId){const a=state.accounts.find(x=>x.id===state.selectedAccountId);if(a)fillAccountForm(a);else fillAccountForm(null);}else renderAccountOptions(current()?.accountId||'');}
const fieldIds={name:'p-name',projectKey:'p-key',jiraBaseUrl:'p-url',extraJql:'p-jql',startDateField:'p-start',dueDateField:'p-due',milestoneField:'p-milestone-field',targetMilestone:'p-milestone'};
const csvIds={doneStatuses:'p-done',progressStatuses:'p-progress',excludedStatuses:'p-excluded',allowedEditorEmails:'p-allowed-email',allowedEditorDisplayNames:'p-allowed-name'};
function fillForm(p){setProfileSaveFeedback('입력한 내용을 저장하면 이곳에 결과가 표시됩니다.');const d=p||state.defaults||{};Object.entries(fieldIds).forEach(([k,id])=>{$(id).value=d[k]||'';});$('p-scope-milestone').checked=!!d.scopeToMilestone;Object.entries(csvIds).forEach(([k,id])=>{$(id).value=(d[k]||[]).join(',');});$('form-title').textContent=p?`프로필 편집 · ${p.projectKey}`:'새 프로젝트 등록';$('delete-profile').hidden=!p||p.sourceMode==='DEMO';$('save-profile').disabled=!!p&&p.sourceMode==='DEMO';$('profile-form').querySelectorAll('input').forEach(x=>x.readOnly=!!p&&p.sourceMode==='DEMO');$('p-scope-milestone').disabled=!!p&&p.sourceMode==='DEMO';renderProfileRules(d);renderAccountOptions(d.accountId||'');$('p-account').disabled=!!p&&p.sourceMode==='DEMO';}
function renderProfileRules(d){const root=$('profile-rule-checkboxes');root.replaceChildren();for(const rule of state.rules){const label=el('label','rule-check');const input=el('input');input.type='checkbox';input.name='enabledRule';input.value=rule.id;input.checked=(d.enabledRules||[]).includes(rule.id);label.append(input,el('span','',`${rule.id} · ${rule.name}`));root.append(label);}}
function readForm(){const d={...Object.fromEntries(Object.entries(fieldIds).map(([k,id])=>[k,$(id).value])),...Object.fromEntries(Object.entries(csvIds).map(([k,id])=>[k,csv($(id).value)]))};d.accountId=$('p-account').value;const linked=state.accounts.find(a=>a.id===d.accountId);if(linked)d.jiraBaseUrl=linked.siteUrl;d.scopeToMilestone=$('p-scope-milestone').checked;d.enabledRules=[...document.querySelectorAll('[name="enabledRule"]:checked')].map(x=>x.value);return d;}
function updateSelected(){const p=current();$('selected-profile-name').textContent=p?`${p.name} (${p.projectKey})`:'프로젝트 없음';$('scoped-jql').textContent=p?`project = "${p.projectKey}"${p.extraJql?` AND (${p.extraJql})`:''}${p.scopeToMilestone&&p.targetMilestone?` AND (${p.milestoneField==='fixVersions'?'fixVersion':(p.milestoneField||'').replace(/^customfield_(\d+)$/,'cf[$1]')} = "${p.targetMilestone.replace(/"/g,'\\"')}")`:''} ORDER BY key ASC`:'—';const available=!!p&&p.sourceMode!=='DEMO';
const estimateFeedback=$('dry-scope-estimate-feedback');
if(estimateFeedback.dataset.profileId!==(p?.id||'')){estimateFeedback.dataset.profileId=p?.id||'';estimateFeedback.dataset.kind='idle';estimateFeedback.textContent=available?'조회 상한과 실제 대상 JQL을 확인하려면 [대상 건수 미리 확인]을 누르세요.':'실제 Jira 프로젝트에서만 대상 건수를 미리 확인할 수 있습니다.';}
const setup=$('core-setup-status');
if(setup){
 const linked=p&&state.accounts.find(x=>x.id===p.accountId);
 setup.textContent=!p?'프로젝트 미선택 · [계정 관리] 또는 [프로젝트 설정]에서 시작하세요.':p.sourceMode==='DEMO'?'DEMO 프로젝트 · 실제 Jira 연결을 검증하려면 Jira 계정을 선택하세요.':linked&&!linked.hasToken?'계정 API 토큰이 없습니다 · [계정 관리]에서 재등록하세요.':linked?'선택된 프로젝트: '+p.projectKey+' · 계정 '+linked.name+' (실제 연결은 계정 관리에서 확인)':'선택된 프로젝트: '+p.projectKey+' · 기존 CMD 인증 사용';
}
$('connection-test').disabled=!available;$('run-inspection').disabled=!available;$('dry-create').disabled=!p||state.busy||state.runCreatePending;syncDryActionControls();$('dry-profile-name').textContent=p?`${p.name} (${p.projectKey})`:'프로젝트 없음';$('designer-project').textContent=p?`${p.name} (${p.projectKey})`:'프로젝트 없음';$('composer-project').textContent=p?`${p.name} (${p.projectKey})`:'프로젝트 없음';$('header-project').textContent=p?`${p.name} · ${p.projectKey}`:'프로젝트 없음';$('rule-save').disabled=!p;$('composer-save').disabled=!p;}
async function loadProfiles(){resetComposerCapability();const data=await api('/api/profiles');if(state.baseRulePending){const synced=data.profiles.find(p=>p.id===state.baseRulePending.profileId);if(!synced||synced.updatedAt!==state.baseRulePending.updatedAt)state.baseRulePending=null;}state.profiles=data.profiles;state.defaults=data.defaults;let previous='';try{previous=localStorage.getItem('jsa-last-profile-id')||'';}catch{}if(!state.profiles.some(p=>p.id===state.selectedId))state.selectedId=state.profiles.find(p=>p.id===previous)?.id||state.profiles[0]?.id||null;renderSidebar();fillForm(current());updateSelected();renderLauncher();renderBaseRuleOverview();if(state.activeTab==='automation'&&state.automationMode==='composer')loadComposerCapabilities();}
async function showRules(){const root=$('rule-list');root.replaceChildren();state.rules.forEach(r=>{const row=el('div','rule-row');row.append(el('span','rule-code',r.id),el('span','rule-title',r.name+(r.defaultEnabled?'':' · 기본 OFF')),el('span','rule-desc',r.description));root.append(row);});}
async function loadHistory(){try{const result=await api('/api/inspections');const rows=$('history-rows');rows.replaceChildren();if(!result.inspections.length){const tr=el('tr');const td=el('td','empty-cell','조회 이력이 없습니다.');td.colSpan=6;tr.append(td);rows.append(tr);return;}result.inspections.forEach(r=>{const tr=el('tr');const values=[format(r.createdAt),`${r.profileName} (${r.projectKey})`,r.status,r.issueCount,format(r.finishedAt),r.error||(r.isTruncated?'조회 상한 도달':'읽기 전용')];values.forEach((v,i)=>{const td=el('td',i===2?(r.status==='SUCCESS'?'status-ok':r.status==='FAIL'?'status-fail':''):'' ,v);tr.append(td);});rows.append(tr);});}catch(e){notify(e.message,true);}}
function showIssues(rows){const root=$('issue-rows');root.replaceChildren();if(!rows.length){const tr=el('tr');const td=el('td','empty-cell','조회된 일감이 없습니다.');td.colSpan=8;tr.append(td);root.append(tr);return;}rows.slice(0,100).forEach(r=>{const tr=el('tr');[r.key,r.summary,r.issueType,r.status,r.parentKey||'—',r.startDate||'—',r.dueDate||'—',(r.components||[]).join(', ')||'—'].forEach(x=>tr.append(el('td','',x)));root.append(tr);});}
async function busyRun(button,work){if(state.busy||state.runCreatePending)return;state.busy=true;button.disabled=true;syncDryActionControls();const old=button.textContent;button.textContent='처리 중...';clearNotify();try{await work();}catch(e){notify(e.message,true);}finally{state.busy=false;button.textContent=old;button.disabled=false;updateSelected();syncDryActionControls();}}
async function loadDryRuleOptions(){
 const p=current(),select=$('dry-rule-select'),old=state.dryRulePreference;select.replaceChildren();
 addOption(select,'','조회 관찰 전용 (규칙 평가 없음)');
 addOption(select,'__BASE__','기본 제공 RULE-001~006 · 프로젝트 활성화 규칙');
 if(!p)return;
 const results=await api('/api/composed-rules?profileId='+encodeURIComponent(p.id));
 results.drafts.forEach(d=>addOption(select,d.id,d.name+' · '+d.actions.length+'개 작업'));
 if(old==='__BASE__'||old===''||results.drafts.some(d=>d.id===old))select.value=old;
 else if(p.sourceMode==='DEMO'&&results.drafts.length)select.value=results.drafts[0].id;
 else select.value='__BASE__';
}
// Dry Run creation is an explicit UI state machine; control access never relies on initial HTML defaults.
function setDryCreateFeedback(message,kind='idle'){
 const target=$('dry-create-feedback');if(!target)return;
 target.dataset.kind=kind;target.textContent=message;target.hidden=kind==='idle';
}
// G3-C16H1: render only the currently relevant workflow surface. The selected Run
// remains the single source of truth, including when opened from history.
function syncUxr2DryShortcuts(){
 const currentView=state.dryViewMode==='history'?(state.uxr2DryLocation==='compare'?'compare':'history'):state.uxr2DryLocation==='review'?'review':'prepare';
 for(const button of document.querySelectorAll('[data-uxr1-dry]')){
  const active=button.dataset.uxr1Dry===currentView;
  button.classList.toggle('is-current',active);
  button.setAttribute('aria-pressed',String(active));
 }
}
function renderDryFlow(){
 const panel=document.querySelector('[data-panel="dryrun"]');if(!panel)return;
 const run=state.runs.find(r=>r.id===state.selectedRunId&&r.profileId===state.selectedId);
 const complete=!!run&&run.status==='SUCCESS'&&run.stage==='COMPLETE';
 const interrupted=!!run&&!complete&&!['PAUSED','RUNNING'].includes(run.status);
 const phase=!run?'prepare':complete?'review':interrupted?'interrupted':'execute';
 panel.dataset.flowPhase=phase;
 panel.dataset.dryMode=state.dryViewMode;
 $('dry-workflow-screen').hidden=state.dryViewMode==='history';
 $('dry-history-screen').hidden=state.dryViewMode!=='history';
 const newBtn=$('dry-new-run');newBtn.hidden=!run||state.dryViewMode==='history';newBtn.disabled=state.busy||state.runCreatePending;
 const resume=$('dry-resume-all');resume.hidden=!run||run.status!=='PAUSED'||state.autoRunning;
 const stop=$('dry-stop-auto');stop.hidden=!state.autoRunning;
 const debug=document.querySelector('.dry-debug-controls');if(debug)debug.hidden=phase!=='execute';
 const progress=document.querySelector('.dry-progress-track');if(progress)progress.hidden=!state.autoRunning;
 const resultButton=$('uxr2-result-shortcut');
 if(resultButton){resultButton.disabled=!complete||state.busy||state.runCreatePending;resultButton.title=complete?'완료된 Run의 변경 후보 결과로 이동합니다':'완료된 Run을 선택하면 이용할 수 있습니다';}
 const compareShortcut=$('uxr3-compare-selected');if(compareShortcut){compareShortcut.disabled=!complete||state.busy||state.runCreatePending;compareShortcut.title=complete?'이 완료 Run을 비교 대상으로 지정합니다. 비교는 직접 실행해야 합니다.':'완료된 Run을 선택한 뒤 이용할 수 있습니다';}
 syncUxr2DryShortcuts();
 const notice=$('dry-flow-message');
 notice.hidden=!interrupted;
 if(interrupted)notice.textContent=`이 실행은 ${run.status} 상태로 종료되었습니다. ${run.lastError||'새 실행 준비 또는 실행 이력을 확인하세요.'}`;
 const steps=panel.querySelectorAll('[data-flow-step]');
 for(const step of steps){const active=step.dataset.flowStep===(phase==='interrupted'?'execute':phase);step.classList.toggle('active',active);step.setAttribute('aria-current',active?'step':'false');}
 const title=document.querySelector('.selected-run-group h3');if(title)title.textContent=complete?'평가 완료':state.autoRunning?'평가 진행 중':phase==='execute'?'진행 대기 · 이어서 실행':'선택한 Run';
 const context=document.querySelector('.selected-run-group .content-group-heading p');if(context)context.textContent=complete?'완료된 실행의 결과를 확인하고 있습니다.':state.autoRunning?'Jira 데이터를 읽고 규칙별 변경 후보를 계산하고 있습니다.':phase==='execute'?'저장된 체크포인트부터 이어서 실행할 수 있습니다.':'선택한 실행의 현재 상태입니다.';
}
function showDryHistory(){
 if(state.busy||state.runCreatePending)return;
 state.uxr2DryLocation='history';state.dryViewMode='history';renderDryFlow();
 document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});
 loadRuns();
}
function chooseDryRun(runId){
 if(state.busy||state.runCreatePending)return;
 state.operationsRunGuide=null;state.uxr2DryLocation='prepare';state.selectedRunId=runId||null;state.dryViewMode='workflow';state.evalOffset=0;
 state.evalFilter='PROPOSED';$('eval-filter').value='PROPOSED';$('eval-search').value='';
 resetReleasePrecheck();loadRuns();
 document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});
}
function prepareNewDryRun(){
 if(state.busy||state.runCreatePending)return;
 state.operationsRunGuide=null;state.uxr2DryLocation='prepare';state.selectedRunId=null;state.dryViewMode='workflow';state.evalOffset=0;
 resetReleasePrecheck();loadRuns();
 document.querySelector('.main')?.scrollTo({top:0,behavior:'instant'});
}
function syncDryActionControls(){
 const run=state.runs.find(r=>r.id===state.selectedRunId&&r.profileId===state.selectedId);
 const blocked=state.busy||state.runCreatePending;
 $('dry-next').disabled=blocked||!run||run.status!=='PAUSED';
 $('dry-resume-all').disabled=blocked||!run||run.status!=='PAUSED';
 $('dry-cancel').disabled=blocked||!run||!['PAUSED','RUNNING'].includes(run.status);
 $('dry-create').disabled=blocked||!current();$('dry-scope-estimate').disabled=blocked||current()?.sourceMode!=='JIRA';
 $('dry-create').setAttribute('aria-busy',state.runCreatePending?'true':'false');
 $('dry-stop-auto').disabled=!state.autoRunning||state.stopRequested;
 if($('run-choice'))renderSelectedRun();
}
function renderSelectedRun(){
 const list=$('run-choice'),run=state.runs.find(r=>r.id===state.selectedRunId&&r.profileId===state.selectedId);
 const previous=run?.id||'';list.replaceChildren();
 list.append(new Option('Run을 선택하세요 (자동 선택하지 않음)',''));
 for(const r of state.runs.filter(x=>x.profileId===state.selectedId))list.append(new Option(`${format(r.createdAt)} · ${r.status} / ${r.stage} · ${r.id}`,r.id));
 list.value=previous;
 // One visible source of truth: the selected Run drives its status, detail and preflight target.
 const complete=!!run&&run.status==='SUCCESS'&&run.stage==='COMPLETE';
 const phase=run?(complete?'review':'execute'):'prepare';
 const flow=document.querySelector('[data-panel="dryrun"] .workflow-track');if(flow)flow.dataset.phase=phase;
 const pill=$('run-status-pill'),stage=$('run-stage-label');
 if(pill){
  pill.dataset.state=!run?'none':complete?'success':run.status==='PAUSED'?'paused':run.status==='RUNNING'?'running':run.status==='CANCELLED'?'cancelled':'error';
  pill.textContent=!run?'Run 미선택':complete?'완료':run.status==='PAUSED'?'일시정지':run.status==='RUNNING'?'진행 중':run.status==='CANCELLED'?'취소':run.status;
 }
 if(stage)stage.textContent=!run?'새 Dry Run 생성 또는 실행 이력에서 선택':complete?'SUCCESS / COMPLETE · 결과 확인 가능':`${run.status} / ${run.stage} · ${stageLabels[run.stage]||run.stage}`;
 $('run-context-status').textContent=run?`ID ${run.id} · ${format(run.createdAt)} · ${run.runKind==='BASE_RULE_EVAL'?'기본 RULE-001~006':run.runKind==='RULE_EVAL'?'사용자 규칙':'조회 관찰'} · 조회 ${Number(run.issueCount||0).toLocaleString('ko-KR')}건`:'현재 선택된 Run이 없습니다. 생성하거나 위 목록에서 명시적으로 선택해야 결과와 사전점검을 볼 수 있습니다.';
 const canReview=complete&&run.runKind==='BASE_RULE_EVAL'&&!state.busy;
 $('g3c14-check').disabled=!canReview;
 const target=$('preflight-run-target');if(target)target.textContent=run?`현재 점검 대상 · ${run.id} · ${run.status} / ${run.stage}${canReview?' · 사전점검 가능':' · 완료된 기본 룰 실행 필요'}`:'점검 대상 Run 없음 · 현재 Run을 먼저 선택하세요.';
 if(!run)$('g3c14-feedback').textContent='Run이 선택되지 않았습니다. 기본 규칙으로 완료한 Run을 먼저 선택하세요.';
 else if(!canReview)$('g3c14-feedback').textContent='현재 Run은 사전점검 대상이 아닙니다. 기본 RULE 평가로 SUCCESS / COMPLETE된 Run이 필요합니다.';
 renderDryFlow();
}
/* G3-C20-E: show precisely which filters have been applied before exporting.
   The summary never performs I/O or changes a Run; stale input must be applied first. */
function describeDryCompareExportScope(evidence,inputs,phase='idle'){
 const labels={ALL:'전체 차이',NEW:'새 후보',REMOVED:'소멸 후보',VALUE_CHANGED:'후보값 변경'};
 const names={idle:'검색 실행 전',loading:'조회 중',dirty:'조건 미적용',blocked:'비교 불가',ready:'내보내기 가능',exporting:'CSV 준비 중'};
 const dirty=!!evidence&&(inputs.issue.trim()!==evidence.issue||inputs.rule.trim()!==evidence.rule||inputs.kind!==evidence.kind);
 const status=dirty?'dirty':phase;
 const ready=!!evidence&&!dirty&&(status==='ready'||status==='exporting');
 if(!ready){
  const messages={idle:'검색 실행 후 적용된 조건과 전체 건수가 표시됩니다.',loading:'후보 차이를 읽는 중입니다. 조회 완료 후 CSV 범위를 확인할 수 있습니다.',dirty:'입력값이 변경되었습니다. 검색을 눌러 조건을 적용해야 CSV를 저장할 수 있습니다.',blocked:'비교 결과를 확인하지 못했습니다. 실행 조건을 확인하고 다시 조회하세요.'};
  return {status,label:names[status]||names.idle,text:messages[status]||messages.idle};
 }
 const total=Number(evidence.total);
 const count=Number.isInteger(total)&&total>=0?`${total.toLocaleString('ko-KR')}건`:'건수 확인 불가';
 const zero=total===0?' · 결과 0건(메타데이터만 저장)':'';
 return {status,label:names[status],text:`변화 유형 ${labels[evidence.kind]||'전체 차이'} · 일감 ${evidence.issue||'전체'} · 규칙 ${evidence.rule||'전체'} · 내보낼 결과 ${count}${zero}`};
}
function renderDryCompareExportScope(phase='idle'){
 dryCompareExportState=phase;
 const status=$('dry-compare-export-state'),scope=$('dry-compare-export-scope');
 if(!status||!scope)return;
 const inputs={issue:$('dry-compare-detail-issue').value,rule:$('dry-compare-detail-rule').value,kind:$('dry-compare-detail-kind').value};
 const description=describeDryCompareExportScope(dryCompareExportEvidence,inputs,phase);
 status.dataset.status=description.status;status.textContent=description.label;
 scope.textContent=description.text;
}
function isDryCompareExportCountConsistent(header,total){
 return typeof header==='string'&&/^(0|[1-9]\d*)$/.test(header)&&Number.isSafeInteger(total)&&total>=0&&Number(header)===total;
}
/* G3-C20-A — Compare bounded GET /api/runs metadata only; never claim issue-level parity. */
function compareCompletedDryRuns(before,after){
 if(!before||!after)return {ok:false,reason:'완료된 Run 2건을 선택해 주세요.'};
 if(before.id===after.id)return {ok:false,reason:'서로 다른 Run을 선택해야 합니다.'};
 if(before.profileId!==after.profileId)return {ok:false,reason:'서로 다른 프로젝트의 실행은 비교할 수 없습니다.'};
 if(before.status!=='SUCCESS'||after.status!=='SUCCESS'||before.stage!=='COMPLETE'||after.stage!=='COMPLETE')return {ok:false,reason:'완료 상태(SUCCESS / COMPLETE)의 Run만 비교할 수 있습니다.'};
 if(before.truncated||after.truncated)return {ok:false,reason:'조회 상한에 도달한 실행이 포함되어 집계를 비교할 수 없습니다.'};
 const kind=r=>r.runKind||'SCOPE_ONLY';
 if(kind(before)!==kind(after)||String(before.ruleName||'')!==String(after.ruleName||''))return {ok:false,reason:'실행 유형 또는 룰 이름이 서로 달라 집계를 비교할 수 없습니다.'};
 if(Number(before.issueLimit)!==Number(after.issueLimit))return {ok:false,reason:'조회 상한 설정이 서로 달라 비교할 수 없습니다.'};
 const rules=r=>JSON.stringify([...(Array.isArray(r.enabledRules)?r.enabledRules:[])].sort());
 if(rules(before)!==rules(after))return {ok:false,reason:'실행 당시 활성화된 기본 룰 구성이 서로 다릅니다.'};
 const metrics=[['조회 일감','issueCount'],['관찰 일감','workCount']];
 if(kind(before)!=='SCOPE_ONLY')metrics.push(['평가 일감','evaluatedCount'],['변경 후보','proposedCount'],['제외','skippedCount']);
 return {ok:true,metrics:metrics.map(([label,key])=>({label,before:Number(before[key]||0),after:Number(after[key]||0),delta:Number(after[key]||0)-Number(before[key]||0)})),note:'동일 프로젝트·룰 이름·조회 상한 기준의 집계 차이입니다. 일감 구성·규칙 세부 설정·조회 시점이 같다는 보장은 없으며, 실제 Jira 변경은 0건입니다.'};
}
function resetDryRunCandidateDetails(){
 dryCompareDetailSequence++;
 dryCompareDetailOffset=0;dryCompareDetailTotal=0;
 dryCompareDetailIssueQuery='';dryCompareDetailRuleQuery='';
 dryCompareExportEvidence=null;
 if($('dry-compare-export'))$('dry-compare-export').disabled=true;
 if($('dry-compare-export-feedback')){$('dry-compare-export-feedback').textContent='';$('dry-compare-export-feedback').hidden=true;}
 renderDryCompareExportScope('idle');
 for(const id of ['dry-compare-detail-issue','dry-compare-detail-rule'])if($(id))$(id).value='';
 const panel=$('dry-compare-detail'),button=$('dry-compare-detail-action');
 if(panel)panel.hidden=true;
 if(button){button.disabled=true;button.textContent='일감별 후보 차이 확인';}
 if($('dry-compare-detail-kind'))$('dry-compare-detail-kind').value='ALL';
 if($('dry-compare-detail-rows'))$('dry-compare-detail-rows').replaceChildren();
}
/* UX-R3: choose only a verified, older and contract-compatible Run as a suggestion.
   This never performs the comparison, fetches candidates or starts a Dry Run. */
function planUxr3RunComparison(runs,profileId,targetId){
 const list=Array.isArray(runs)?runs:[];
 const target=list.find(r=>r.id===targetId&&r.profileId===profileId&&r.status==='SUCCESS'&&r.stage==='COMPLETE');
 if(!target)return {ok:false,reason:'선택한 프로젝트의 완료 Run이 최근 이력에 없습니다. 이력을 다시 확인해 주세요.'};
 const time=Date.parse(target.createdAt);
 const before=list.filter(r=>r.profileId===profileId&&r.id!==target.id&&r.status==='SUCCESS'&&r.stage==='COMPLETE'
   &&Number.isFinite(time)&&Number.isFinite(Date.parse(r.createdAt))&&Date.parse(r.createdAt)<time
   &&compareCompletedDryRuns(r,target).ok).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0];
 return {ok:true,afterId:target.id,beforeId:before?.id||'',suggested:!!before};
}
function renderDryRunCompareOptions(){
 resetDryRunCandidateDetails();
 const a=$('dry-compare-before'),b=$('dry-compare-after'),btn=$('dry-compare-action');
 if(!a||!b||!btn)return;
 const candidates=state.runs.filter(r=>r.profileId===state.selectedId&&r.status==='SUCCESS'&&r.stage==='COMPLETE');
 const prevA=a.value,prevB=b.value;
 for(const select of [a,b]){select.replaceChildren(new Option('실행을 선택하세요',''));for(const r of candidates){const mode=r.runKind==='BASE_RULE_EVAL'?'기본 룰':r.runKind==='RULE_EVAL'?'사용자 룰':'조회 관찰';select.add(new Option(`${format(r.createdAt)} · ${mode} · 조회 ${Number(r.issueCount||0).toLocaleString('ko-KR')}건`,r.id));}}
 const restoredA=a.dataset.uxr1Restore||'',restoredB=b.dataset.uxr1Restore||'';
 delete a.dataset.uxr1Restore;delete b.dataset.uxr1Restore;
 a.value=candidates.some(r=>r.id===restoredA)?restoredA:candidates.some(r=>r.id===prevA)?prevA:candidates[1]?.id||'';
 b.value=candidates.some(r=>r.id===restoredB)?restoredB:candidates.some(r=>r.id===prevB)?prevB:candidates[0]?.id||'';
 const pending=uxr3PendingCompare;
 let plan=null;
 if(pending&&pending.profileId===state.selectedId){
  plan=planUxr3RunComparison(state.runs,state.selectedId,pending.runId);
  a.value=plan.ok?plan.beforeId:'';
  b.value=plan.ok?plan.afterId:'';
  uxr3PendingCompare=null;
 }
 btn.disabled=candidates.length<2;
 const output=$('dry-compare-result');output.replaceChildren();
 output.dataset.kind='idle';
 const prompt=plan?(plan.ok?(plan.suggested
  ?'선택한 완료 Run과 동일 조건의 이전 Run을 제안했습니다. 두 실행을 확인하고 집계 비교를 직접 누르세요.'
  :'선택한 완료 Run을 비교 대상으로 지정했습니다. 일치하는 이전 실행을 찾지 못했습니다. 조건을 확인한 뒤 기준 Run을 직접 선택하세요.')
  :plan.reason):(candidates.length<2?'비교 가능한 완료 Run이 2건 미만입니다. 현재 선택 프로젝트의 최근 최대 40건 이력에서 확인합니다.':'비교할 두 Run을 확인한 뒤 집계 비교를 누르세요.');
 output.append(text(prompt));
}
function renderDryRunComparison(){
 resetDryRunCandidateDetails();
 const output=$('dry-compare-result');if(!output)return;
 output.replaceChildren();
 const before=state.runs.find(r=>r.id===$('dry-compare-before').value&&r.profileId===state.selectedId);
 const after=state.runs.find(r=>r.id===$('dry-compare-after').value&&r.profileId===state.selectedId);
 const result=compareCompletedDryRuns(before,after);
 output.dataset.kind=result.ok?'success':'warning';
 if(!result.ok){output.append(el('p','dry-compare-warning',result.reason));return;}
 const grid=el('div','dry-compare-grid');
 for(const metric of result.metrics){
  const cell=el('div','dry-compare-metric');cell.append(el('span','',metric.label));
  const nums=el('div','dry-compare-values');nums.append(el('strong','',metric.before.toLocaleString('ko-KR')+' → '+metric.after.toLocaleString('ko-KR')));
  const delta=el('b','dry-compare-delta',`${metric.delta>0?'+':''}${metric.delta.toLocaleString('ko-KR')}건`);
  delta.dataset.trend=metric.delta>0?'up':metric.delta<0?'down':'same';nums.append(delta);cell.append(nums);grid.append(cell);
 }
 output.append(grid,el('p','dry-compare-disclaimer',result.note));
 if(before.runKind!=='SCOPE_ONLY')$('dry-compare-detail-action').disabled=false;
 else $('dry-compare-detail-action').textContent='조회 관찰 Run은 상세 후보 없음';
}
async function loadRuns(){
 const seq=++state.runsRequestSequence,profileId=state.selectedId;
 try {
  const response=await api('/api/runs');
  if(seq!==state.runsRequestSequence||profileId!==state.selectedId)return;
  state.runs=response.runs;
  if(!state.runs.some(r=>r.id===state.selectedRunId&&r.profileId===state.selectedId))state.selectedRunId=null;
  renderSelectedRun();
  const table=$('dry-run-rows');table.replaceChildren();
  const visibleRuns=state.runs.filter(r=>r.profileId===state.selectedId&&($('dry-history-filter').value==='ALL'||(r.status==='SUCCESS'&&r.stage==='COMPLETE')));
  if(!visibleRuns.length){const row=el('tr');const td=el('td','empty-cell','선택한 프로젝트의 실행 이력이 없습니다.');td.colSpan=7;row.append(td);table.append(row);}
  for(const r of visibleRuns){const row=el('tr',r.id===state.selectedRunId?'selected-run':'');row.tabIndex=0;row.role='button';
   const vals=[format(r.createdAt),r.projectName||r.profileName,r.status,r.stage,`${r.issueCount}/${r.issueLimit}`,r.workCount,r.lastError||(r.truncated?'조회 상한 도달':'—')];
   vals.forEach((v,i)=>row.append(el('td',i===2?(r.status==='SUCCESS'?'status-ok':r.status==='CANCELLED'?'status-fail':''):'' ,v)));
   row.addEventListener('click',()=>chooseDryRun(r.id));
   row.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseDryRun(r.id);}});table.append(row);
  }
  renderDryRunCompareOptions();
  await loadRunDetails();
  if(seq!==state.runsRequestSequence||profileId!==state.selectedId)return;
  syncDryActionControls();renderOperationRunGuide();
  // Creation feedback is scoped to the create action; selected Run state is shown above only.
 }catch(e){
  if(seq!==state.runsRequestSequence||profileId!==state.selectedId)return;
  syncDryActionControls();renderOperationRunGuide(true);notify(e.message,true);
 }
}
/* G3-C20-B: separate opt-in GET of persisted SQLite candidates, never runs or applies Jira changes. */
async function loadDryRunCandidateDetails(){
 const panel=$('dry-compare-detail'),status=$('dry-compare-detail-status'),tbody=$('dry-compare-detail-rows');
 const before=$('dry-compare-before').value,after=$('dry-compare-after').value;
 const profileId=state.selectedId;
 if(!before||!after||$('dry-compare-detail-action').disabled)return;
 const seq=++dryCompareDetailSequence;
 dryCompareExportEvidence=null;
 $('dry-compare-export').disabled=true;
 $('dry-compare-export-feedback').hidden=true;
 renderDryCompareExportScope('loading');
 panel.hidden=false;
 status.textContent='선택한 두 실행의 후보 차이를 확인 중입니다.';
 tbody.replaceChildren();
 $('dry-compare-detail-prev').disabled=true;$('dry-compare-detail-next').disabled=true;
 const filter=$('dry-compare-detail-kind').value;
 const issueQuery=dryCompareDetailIssueQuery,ruleQuery=dryCompareDetailRuleQuery;
 try{
  const result=await api(`/api/runs/candidate-diff?before=${encodeURIComponent(before)}&after=${encodeURIComponent(after)}&offset=${dryCompareDetailOffset}&limit=40&kind=${filter}&issue=${encodeURIComponent(issueQuery)}&rule=${encodeURIComponent(ruleQuery)}`);
  if(seq!==dryCompareDetailSequence||profileId!==state.selectedId||before!==$('dry-compare-before').value||after!==$('dry-compare-after').value)return;
  if(result.readOnly!==true||result.productionWritesEnabled!==false)throw new Error('읽기 전용 응답을 확인하지 못했습니다.');
  dryCompareDetailTotal=Number(result.total||0);
  const exportFiltersApplied=$('dry-compare-detail-issue').value.trim()===issueQuery&&$('dry-compare-detail-rule').value.trim()===ruleQuery;
  dryCompareExportEvidence=exportFiltersApplied?{profileId,before,after,kind:filter,issue:issueQuery,rule:ruleQuery,total:dryCompareDetailTotal}:null;
  $('dry-compare-export').disabled=!exportFiltersApplied;
  if(!exportFiltersApplied){const feedback=$('dry-compare-export-feedback');feedback.hidden=false;feedback.textContent='검색어가 바뀌었습니다. 검색 버튼으로 적용한 후 CSV를 저장하세요.';}
  renderDryCompareExportScope(exportFiltersApplied?'ready':'dirty');
  const c=result.counts;
  const narrowed=!!(issueQuery||ruleQuery);
  status.textContent=`전체 변화 ${result.unfilteredTotal}건 · 변화 유형 ${result.kindTotal}건 · ${narrowed?'검색 일치':'표시 대상'} ${dryCompareDetailTotal}건 (새 후보 ${c.NEW} · 소멸 ${c.REMOVED} · 후보값 변경 ${c.VALUE_CHANGED})`;
  if(!result.rows.length){const tr=el('tr'),td=el('td','dry-compare-detail-empty',narrowed?'검색 결과가 없습니다. 일감 키·규칙명 또는 변화 유형을 확인하세요.':'선택한 변화 유형의 후보 차이가 없습니다.');td.colSpan=5;tr.append(td);tbody.append(tr);}
  const kindLabel={NEW:'새 후보',REMOVED:'소멸 후보',VALUE_CHANGED:'후보값 변경'};
  for(const item of result.rows){
   const tr=el('tr');tr.dataset.kind=item.kind;
   for(const [index,cell] of [kindLabel[item.kind]||'차이',item.issueKey,`${item.ruleName} · ${item.field}`,item.previousCandidate??'—',item.currentCandidate??'—'].entries()){
    const td=el('td',index===1?'dry-compare-issue-key':index===2?'dry-compare-rule-field':'',cell);
    tr.append(td);
   }
   tbody.append(tr);
  }
  const start=dryCompareDetailTotal?dryCompareDetailOffset+1:0;
  $('dry-compare-detail-page').textContent=`${start}–${Math.min(dryCompareDetailOffset+result.rows.length,dryCompareDetailTotal)} / ${dryCompareDetailTotal}`;
  $('dry-compare-detail-prev').disabled=dryCompareDetailOffset===0;
  $('dry-compare-detail-next').disabled=dryCompareDetailOffset+result.rows.length>=dryCompareDetailTotal;
 }catch(e){
  if(seq!==dryCompareDetailSequence||profileId!==state.selectedId)return;
  tbody.replaceChildren();
  dryCompareExportEvidence=null;$('dry-compare-export').disabled=true;
  renderDryCompareExportScope('blocked');
  status.textContent='상세 비교 불가 · '+e.message+' 기존 집계 결과는 참고용으로만 사용하세요.';
  $('dry-compare-detail-page').textContent='비교 차단';
  $('dry-compare-detail-prev').disabled=true;$('dry-compare-detail-next').disabled=true;
 }
}
/* G3-C20-D: export current APPLIED filters, never raw unapplied input or only visible page. */
async function exportDryRunCandidateCsv(){
 const evidence=dryCompareExportEvidence,button=$('dry-compare-export'),feedback=$('dry-compare-export-feedback');
 if(!evidence||button.disabled||evidence.profileId!==state.selectedId)return;
 const seq=dryCompareDetailSequence;
 button.disabled=true;feedback.hidden=false;feedback.textContent='적용된 조건의 전체 결과를 CSV로 준비하고 있습니다.';
 renderDryCompareExportScope('exporting');
 try{
  const params=new URLSearchParams({before:evidence.before,after:evidence.after,kind:evidence.kind,
   issue:evidence.issue,rule:evidence.rule,format:'csv'});
  const response=await fetch('/api/runs/candidate-diff?'+params.toString(),{headers:{'X-JSA-Client':'local-ui'}});
  if(!response.ok){const obj=await response.json().catch(()=>({}));throw new Error(obj.error||`CSV 요청 오류 HTTP ${response.status}`);}
  if(!String(response.headers.get('content-type')).includes('text/csv')||response.headers.get('x-jsa-read-only')!=='true')
   throw new Error('읽기 전용 CSV 응답을 확인하지 못했습니다.');
  if(!isDryCompareExportCountConsistent(response.headers.get('x-jsa-export-count'),evidence.total))throw new Error('화면 확인 건수와 CSV 서버 응답 건수가 다릅니다. 다시 검색한 후 저장하세요.');
  const contents=await response.blob();
  if(seq!==dryCompareDetailSequence||evidence!==dryCompareExportEvidence||evidence.profileId!==state.selectedId||
   evidence.before!==$('dry-compare-before').value||evidence.after!==$('dry-compare-after').value)return;
  const filename=`JSA_DRYRUN_DIFF_${evidence.before.slice(0,8)}_${evidence.after.slice(0,8)}.csv`;
  const href=URL.createObjectURL(contents),a=document.createElement('a');
  try{a.href=href;a.download=filename;document.body.append(a);a.click();a.remove();}
  finally{URL.revokeObjectURL(href);}
  feedback.textContent=`CSV 다운로드 요청 완료 · 적용된 전체 조건 ${evidence.total}건. 파일에는 업무 정보가 포함되어 있으므로 보관에 주의하세요.`;
  renderDryCompareExportScope('ready');
 }catch(e){
  if(seq!==dryCompareDetailSequence||evidence!==dryCompareExportEvidence||evidence.profileId!==state.selectedId)return;
  feedback.textContent='CSV 내보내기 실패 · '+e.message;
  renderDryCompareExportScope('ready');
 }finally{
  if(seq===dryCompareDetailSequence&&evidence===dryCompareExportEvidence&&evidence.profileId===state.selectedId)button.disabled=false;
 }
}
const stageLabels={SNAPSHOT:'대상 일감 조회',CONTEXT:'전체 참조 계층 조회',PARENTS:'대상 계층 누락 부모 보완 조회',HISTORY:'상태·날짜 변경 이력 수집',LEDGER:'일감 기록 생성',EVALUATE:'룰 평가',VERIFY:'전환 가능 여부 검증',COMPLETE:'완료'};
function setRunProgress(run,steps=0,detail=''){
 const target=$('dry-progress');if(!target)return;
 if(!run){target.dataset.kind='idle';target.textContent='실행을 선택하면 단계별 진행 상황이 표시됩니다.';return;}
 const parts=[`현재 단계: ${stageLabels[run.stage]||run.stage}`,`상태: ${run.status}`,
  `대상 조회 ${run.issueCount||0}/${run.issueLimit||0}건`];
 if(run.contextCount)parts.push(`계층 ${run.contextCount}건`);
 if(run.auditCount)parts.push(`이력 ${run.auditCount}건`);
 if(run.evaluatedCount)parts.push(`평가 ${run.evaluatedCount}건`);
 if(steps)parts.push(`이번 실행 ${steps}단계`);
 if(run.lastError)parts.push(`오류: ${run.lastError}`);
 if(detail)parts.push(detail);
 if(run.status==='PAUSED'&&run.lastError)parts.push('저장된 체크포인트부터 재개할 수 있습니다.');
 if(run.status==='SUCCESS')parts.push('Dry Run 완료 · 결과 표 확인');
 target.dataset.kind=run.lastError?'error':run.status==='SUCCESS'?'success':state.autoRunning?'pending':'selected';
 target.textContent=parts.join(' · ');
}
function setRunMetrics(run){
 for(const [id,val] of Object.entries({'metric-issues':run?.issueCount,'metric-evaluated':run?.evaluatedCount,'metric-proposed':run?.proposedCount,'metric-skipped':run?.skippedCount})){
   $(id).textContent=val===undefined||val===null?'—':Number(val).toLocaleString('ko-KR');
 }
}
const reasonKorean={NO_CHANGE:'변경할 값 없음',NOT_EPIC:'Epic 유형 아님',NO_CHILDREN:'하위 일감 없음',NOT_APPLICABLE:'적용 대상 아님',PROGRESS_HISTORY_NOT_LOADED:'진행 이력 미수집',DONE_HISTORY_NOT_LOADED:'완료 이력 미수집',DATE_CHANGELOG_NOT_LOADED:'날짜 변경 이력 미수집',DATE_MANUAL_EDIT_PROTECTED:'수동 날짜 변경 보호',TRANSITION_NOT_AVAILABLE:'전환 불가/권한 없음',TRANSITION_REQUIRES_FIELDS:'전환 필수 입력 필요',TRANSITION_AVAILABLE:'워크플로 확인',TRANSITION_CHAIN_UNVERIFIED:'연속 전환 미확인',DEPENDENT_TRANSITION_BLOCKED:'하위 전환 실패로 상위 완료 보류',NO_DESCENDANTS:'후손 일감 없음',INCOMPLETE_HIERARCHY:'계층 정보 불완전'};
function showDryView(name){
 for(const b of document.querySelectorAll('[data-dry-view-button]')){const active=b.dataset.dryViewButton===name;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active?'true':'false');}
 for(const v of document.querySelectorAll('[data-dry-view]'))v.hidden=v.dataset.dryView!==name;
}
function applyEvaluationFilter(){
 const filter=state.evalFilter,q=$('eval-search').value.trim().toLowerCase();let visible=0;
 for(const row of $('dry-eval-rows').querySelectorAll('tr.evaluation-row')){
   const matches=(filter==='ALL'||row.dataset.outcome===filter)&&(!q||row.dataset.search.includes(q));row.hidden=!matches;if(matches)visible++;
 }
 $('eval-visible-count').textContent=`현재 페이지 ${visible}건 표시 · 전체 Run 판정 필터 적용`;
 $('eval-no-match').hidden=visible>0||!$('dry-eval-rows').querySelector('.evaluation-row');
}
let detailReturnFocus=null;
function closeEvaluationDetail(){
 const drawer=$('detail-drawer');if(drawer.hidden)return;
 drawer.hidden=true;$('detail-backdrop').hidden=true;document.body.style.overflow='';
 if(detailReturnFocus&&detailReturnFocus.isConnected)detailReturnFocus.focus();
}
function openEvaluationDetail(e,trigger){
 detailReturnFocus=trigger;
 $('detail-title').textContent=e.issueKey||'평가 결과';$('detail-rule').textContent=e.ruleName||'—';
 $('detail-outcome').textContent=e.outcome==='PROPOSED'?'변경 후보':e.outcome==='SKIP'?'제외 · 변경 없음':e.outcome;
 $('detail-outcome').classList.toggle('skip',e.outcome!=='PROPOSED');
 $('detail-field').textContent=(e.actionType==='NONE'?'조건 평가':e.actionType)+' · '+(e.field||'적용 필드 없음');
 $('detail-before').textContent=e.before||'—';$('detail-after').textContent=e.after||'—';$('detail-reason').textContent=e.reason||'사유 정보가 없습니다.';
 $('detail-drawer').hidden=false;$('detail-backdrop').hidden=false;document.body.style.overflow='hidden';$('detail-close').focus();
}
function resetReleasePrecheck(){
 const feedback=$('g3c14-feedback'),checks=$('g3c14-checks');if(!feedback||!checks)return;
 feedback.dataset.kind='idle';feedback.textContent='선택한 Run의 운영 전환 사전점검을 실행하세요.';
 const recheck=$('g3c15-recheck');if(recheck)recheck.disabled=true;
 if($('g3c15-feedback')){$('g3c15-feedback').dataset.kind='idle';$('g3c15-feedback').textContent='G3-C14 사전점검 통과 후 현재값을 확인할 수 있습니다.';}
 if($('g3c15-details')){$('g3c15-details').hidden=true;$('g3c15-details').replaceChildren();}
 checks.hidden=true;checks.replaceChildren();
}
async function checkReleasePreflight(){
 const runId=state.selectedRunId;
 if(!runId){notify('먼저 현재 선택된 Run 영역에서 기본 RULE Dry Run을 선택하세요.',true);return;}
 const selected=state.runs.find(r=>r.id===runId&&r.profileId===state.selectedId);
 if(!selected||selected.runKind!=='BASE_RULE_EVAL'||selected.status!=='SUCCESS'||selected.stage!=='COMPLETE'){notify('사전점검은 SUCCESS / COMPLETE된 기본 RULE Dry Run만 실행할 수 있습니다.',true);return;}
 const button=$('g3c14-check'),feedback=$('g3c14-feedback'),detail=$('g3c14-checks');
 $('g3c15-recheck').disabled=true;$('g3c15-details').hidden=true;$('g3c15-details').replaceChildren();
 button.disabled=true;feedback.dataset.kind='pending';feedback.textContent='읽기 전용 사전점검 중입니다.';
 try{
  const result=await api(`/api/runs/${runId}/release-precheck`);
  if(state.selectedRunId!==runId){resetReleasePrecheck();return;}
  const ready=result.gate==='G3C14_REVIEW_CANDIDATE';
  feedback.dataset.kind=ready?'warning':result.blockers?'error':'idle';
  feedback.textContent=`${ready?'후보 검토 가능 · 운영 반영 차단':result.gate} · 후보 ${result.proposedCount}건 / 일감 ${result.uniqueIssueCount}건 · 차단 ${result.blockers}건 · 경고 ${result.warnings}건 · Jira 실제 변경 0건`;
  $('g3c15-recheck').disabled=!ready;
  detail.replaceChildren();detail.hidden=false;
  for(const check of result.checks)detail.append(el('p','',`${check.status} · ${check.code} · ${check.message}`));
  detail.append(el('p','',`후보 식별자(SHA256): ${result.candidateFingerprint}`));
  detail.append(el('p','',result.note));
 }catch(e){feedback.dataset.kind='error';feedback.textContent='사전점검 실패: '+e.message;detail.hidden=true;}
 finally{renderSelectedRun();}
}
async function recheckLiveCandidates(){
 const runId=state.selectedRunId,button=$('g3c15-recheck'),feedback=$('g3c15-feedback'),detail=$('g3c15-details');
 if(!runId||button.disabled)return;
 button.disabled=true;feedback.dataset.kind='pending';feedback.textContent='Jira의 최신 필드값을 읽는 중입니다. 실제 변경은 하지 않습니다.';
 detail.hidden=true;detail.replaceChildren();
 try{
  const result=await api(`/api/runs/${runId}/live-recheck`,'POST',{});
  if(state.selectedRunId!==runId){resetReleasePrecheck();return;}
  const matched=result.gate==='G3C15_FIELD_MATCH_REVIEW_ONLY';
  feedback.dataset.kind=matched?'warning':'error';
  feedback.textContent=`${matched?'현재 필드 일치 · 적용 승인 아님':'현재값 불일치 · 새 Dry Run 필요'} · 일치 ${result.matched}건 / 변경 ${result.changed}건 / 이미 목표값 ${result.alreadyTarget}건 / 미조회 ${result.notFound}건`;
  for(const row of result.sample||[])detail.append(el('p','',`${row.verdict} · ${row.issueKey} · ${row.field} · 기존: ${row.before||'—'} / 현재: ${row.current||'—'} / 목표: ${row.after||'—'}`));
  if(result.executionPlan){
    const plan=result.executionPlan,simulation=result.simulation;
    detail.append(el('p','',`G3-C16 실행 계획 · ${plan.gate} · 후보 ${plan.candidateCount}건 / 일감 ${plan.uniqueIssues}건 · Jira 실제 변경 0건`));
    if(simulation)detail.append(el('p','',`메모리 모의 검증 · ${simulation.gate} · 검증 ${simulation.applied}건 / 차단 ${simulation.blocked}건 (운영 반영 아님)`));
    if(result.executionReview)detail.append(el('p','',`G3-C16B 검토 원장 저장 · ${result.executionReview.commandCount}건 · ID ${result.executionReview.id.slice(0,8)} · 15분 후 만료 · 승인 전 / Jira 변경 0건`));
    await loadMockExecution(runId);
    for(const cmd of plan.commands||[])detail.append(el('p','',`미리보기 · ${cmd.issueKey} · ${cmd.actionType} · ${cmd.field}: ${cmd.before||'—'} → ${cmd.after||'—'} · ${cmd.method} (${cmd.resolve})`));
    for(const reason of plan.blockers||[])detail.append(el('p','',`모의 실행 차단 · ${reason}`));
  }
  detail.append(el('p','',result.note));detail.hidden=false;
 }catch(e){if(state.selectedRunId===runId){feedback.dataset.kind='error';feedback.textContent='현재값 확인 실패: '+e.message;}}
 // A previously checked result is not a durable approval; require G3-C14 precheck again to refresh.
 finally{button.disabled=true;}
}
// G3-C16C: optional, local-only follow-up for a completed Run (not a Jira write approval).
function resetMockExecution(){
 $('mock-feedback').dataset.kind='idle';$('mock-feedback').textContent='완료된 Run을 선택하고 Jira 현재값 재확인을 실행하세요.';
 $('mock-commands').hidden=true;$('mock-commands').replaceChildren();
 for(const id of ['mock-approve','mock-step','mock-pause','mock-resume','mock-cancel'])$(id).disabled=true;
}
async function loadMockExecution(runId=state.selectedRunId){
 if(!runId||state.selectedRunId!==runId){resetMockExecution();return;}
 const result=await api(`/api/runs/${runId}/mock-execution`);
 if(state.selectedRunId!==runId)return;
 const review=result.review,previousMock=result.mock,mock=previousMock?.reviewId===review?.id?previousMock:null,ready=review?.status==='PREPARED_REVIEW_ONLY'&&!mock;
 $('mock-approve').disabled=!ready;
 $('mock-step').disabled=!mock||!['APPROVED','RUNNING'].includes(mock.status);
 $('mock-pause').disabled=!mock||!['APPROVED','RUNNING'].includes(mock.status);
 $('mock-resume').disabled=!mock||mock.status!=='PAUSED';
 $('mock-cancel').disabled=!mock||!['APPROVED','RUNNING','PAUSED'].includes(mock.status);
 const box=$('mock-feedback'),commands=$('mock-commands');commands.replaceChildren();
 if(mock){
  const labels={APPROVED:'모의 승인 완료',RUNNING:'모의 실행 중',PAUSED:'일시중지',COMPLETE:'모의 검증 완료',CANCELLED:'종료',INVALIDATED:'조건 변경으로 무효화',EXPIRED:'원장 만료',BLOCKED:'모의 검증 차단'};
  box.dataset.kind=mock.status==='COMPLETE'?'success':['BLOCKED','INVALIDATED','EXPIRED'].includes(mock.status)?'error':'warning';
  box.textContent=`${labels[mock.status]||mock.status} · ${mock.completedCount}/${mock.commandCount}건 · Jira 실제 변경 0건${mock.lastError?' · '+mock.lastError:''}`;
  for(const c of mock.commands)commands.append(el('p','',`${c.ordinal}. ${c.issueKey} · ${c.field} · ${c.status}${c.error?' · '+c.error:''}`));
  commands.hidden=false;
 }else{
  box.dataset.kind=ready?'warning':'idle';
  box.textContent=ready?`검토 원장 ${review.commandCount}건 준비됨 · ${format(review.expiresAt)} 만료 · 로컬 모의 승인 가능 (운영 승인 아님)`:
   review?`현재 검토 원장: ${review.status} · 다시 Jira 최신값 재확인이 필요합니다.`:'아직 검토 원장이 없습니다. 사전점검 후 Jira 현재값을 재확인하세요.';
  commands.hidden=true;
 }
}
async function performMockAction(action){
 const runId=state.selectedRunId;if(!runId)return notify('Run을 먼저 선택하세요.',true);
 if(action==='APPROVE_MOCK'&&!confirm('로컬 모의 실행만 승인합니다. SQLite 복사값만 변경하며 실제 Jira에는 어떤 값도 반영되지 않습니다. 진행하시겠습니까?'))return;
 const buttons={APPROVE_MOCK:'mock-approve',STEP_MOCK:'mock-step',PAUSE_MOCK:'mock-pause',RESUME_MOCK:'mock-resume',CANCEL_MOCK:'mock-cancel'};
 await busyRun($(buttons[action]),async()=>{
  await api(`/api/runs/${runId}/mock-execution`,'POST',{action});
  if(state.selectedRunId===runId)await loadMockExecution(runId);
 });
}
for(const [id,action] of [['mock-approve','APPROVE_MOCK'],['mock-step','STEP_MOCK'],['mock-pause','PAUSE_MOCK'],['mock-resume','RESUME_MOCK'],['mock-cancel','CANCEL_MOCK']])
 $(id).addEventListener('click',()=>performMockAction(action));
async function loadRunDetails(){
 const id=state.selectedRunId;
 const summary=$('dry-summary'),table=$('dry-work-rows'),evalTable=$('dry-eval-rows');table.replaceChildren();evalTable.replaceChildren();
 if(!id){
  $('dry-eval-page').textContent='0건';$('dry-eval-prev').disabled=true;$('dry-eval-next').disabled=true;
  for(const [root,colspan,message] of [[evalTable,8,'Run을 선택하면 평가 결과가 표시됩니다.'],[table,7,'Run을 선택하면 조회 스냅샷이 표시됩니다.']]){const tr=el('tr');const td=el('td','empty-cell',message);td.colSpan=colspan;tr.append(td);root.append(tr);}
  $('eval-no-match').hidden=true;
  resetReleasePrecheck();resetMockExecution();$('dry-run-scope').textContent='실행을 선택하면 실행 당시의 JQL·마일스톤 필터·조회 상한이 표시됩니다.';setRunProgress(null);syncDryActionControls();state.parityRunId=null;currentParityReport=null;renderParityReport(null);renderLivePreflight(null);renderG3C7Gate(null);$('live-preflight-feedback').textContent='실제 Jira 프로젝트의 완료된 기본 룰 Dry Run을 선택하세요.';summary.textContent='실행을 생성하거나 이전 실행을 선택하세요.';setRunMetrics(null);$('dry-reason-summary').textContent='실행을 선택하면 규칙별 제외 사유가 나타납니다.';$('eval-visible-count').textContent='';return;}
 const data=await api('/api/runs/'+id+'?offset='+state.evalOffset+'&outcome='+encodeURIComponent(state.evalFilter));
 if(state.selectedRunId!==id||data.run.profileId!==state.selectedId)return;
 const r=data.run;
 const scope=data.scope;
 $('dry-run-scope').dataset.kind=scope?.truncated?'error':scope?.profileChangedAfterRun?'warning':'idle';
 $('dry-run-scope').textContent=scope?`실행 당시 범위 · ${scope.milestoneScoped?'마일스톤 ON: '+scope.targetMilestone:'마일스톤 OFF'} · 조회 ${scope.issueCount}/${scope.issueLimit}건 · ${scope.truncated?'상한 도달(동등성 검증 차단)':'미절단'} · ${scope.profileChangedAfterRun?'현재 설정과 다름 · ':''}JQL: ${scope.effectiveJql} · ${scope.nextAction}`:'조회 범위 정보 없음';
 setRunMetrics(r);if(!state.autoRunning)setRunProgress(r);
 if(state.parityRunId!==id){resetReleasePrecheck();resetMockExecution();loadMockExecution(id).catch(()=>{});state.parityRunId=id;currentParityReport=null;renderParityReport(null);renderLivePreflight(null);renderG3C7Gate(null);setParityFeedback('새 실행이 선택됐습니다. 운영판 비교 파일을 확인한 후 실행하세요.');refreshParityHistory().catch(()=>{});}
 summary.textContent=['RULE_EVAL','BASE_RULE_EVAL'].includes(r.runKind)
  ?`${r.profileName} · ${r.projectKey} | ${r.status} / ${r.stage} | 룰: ${r.ruleName} | 기준일 ${r.referenceDate} | 조회 ${r.issueCount}건 | 평가 ${r.evaluatedCount}건 | ${r.runKind==='BASE_RULE_EVAL'?'변경 후보 포함 일감':'조건 일치'} ${r.matchedCount}건 | 변경 후보 ${r.proposedCount}건 | 스킵 ${r.skippedCount}건 | 실제 Jira 변경 0건${r.runKind==='BASE_RULE_EVAL'&&r.contextCount?' | 전체 계층 '+r.contextCount+'건 · 이력 '+r.auditCount+'건':''}${r.runKind==='BASE_RULE_EVAL'&&r.transitionCheckedCount?' | 워크플로 확인 '+r.transitionCheckedCount+'건 · 전환 제외 '+r.transitionBlockedCount+'건':''}${r.stage==='VERIFY'?' | Jira 워크플로 검증 진행 중':''}${r.truncated?' | 일부 조회 경고':''}${r.lastError?' | 오류: '+r.lastError:''}`
  :`${r.profileName} · ${r.projectKey} | ${r.status} / ${r.stage} | 조회 ${r.issueCount}/${r.issueLimit}건 | Work ${r.workCount}건 | Jira 변경 예상 0건(관찰 전용)${r.truncated?' | 일부 조회 경고':''}${r.lastError?' | 오류: '+r.lastError:''}`;
 $('dry-reason-summary').textContent=r.runKind==='BASE_RULE_EVAL'
 ?'제외 사유: '+(data.reasonCounts||[]).slice(0,6).map(x=>`${reasonKorean[x.code]||x.code} ${x.count}건`).join(' · ')+(r.truncated?(r.hierarchyVerified?' · 대상 조회 상한 도달(참조 계층은 별도 수집됨)':' · 조회 상한 도달: 전체 계층 검증 필요'):'')
 :' ';
 syncDryActionControls();
 if(!data.works.length){const row=el('tr');const td=el('td','empty-cell','관찰 기록이 아직 없습니다.');td.colSpan=7;row.append(td);table.append(row);}
 for(const w of data.works){const row=el('tr');[w.issueKey,w.payload.issueType,w.payload.status,w.payload.parentKey||'—',w.payload.startDate||'—',w.payload.dueDate||'—',w.status].forEach(v=>row.append(el('td','',v)));table.append(row);}
  if(!data.evaluations?.length){const row=el('tr');const td=el('td','empty-cell',r.status==='SUCCESS'&&state.evalFilter==='PROPOSED'?'변경 후보가 없습니다. 다른 결과를 보려면 필터를 변경하세요.':r.runKind==='RULE_EVAL'?'평가 단계가 진행되면 결과가 표시됩니다.':'선택한 조건에 해당하는 규칙 판정이 없습니다.');td.colSpan=8;row.append(td);evalTable.append(row);}
 $('dry-eval-page').textContent=data.evaluationTotal?`${state.evalOffset+1}–${Math.min(state.evalOffset+100,data.evaluationTotal)} / ${data.evaluationTotal}건`:'0건';
 $('dry-eval-prev').disabled=state.evalOffset<=0;
 $('dry-eval-next').disabled=state.evalOffset+100>=data.evaluationTotal;
 for(const e of (data.evaluations||[])){
  const row=el('tr','evaluation-row');row.tabIndex=0;row.role='button';
  row.setAttribute('aria-label',`${e.issueKey} · ${e.ruleName} · ${e.outcome==='PROPOSED'?'변경 후보':'제외'} · 상세 보기`);
  row.dataset.outcome=e.outcome;row.dataset.search=`${e.issueKey} ${e.ruleName} ${e.field||''} ${e.reason||''}`.toLowerCase();
  [e.issueKey,e.ruleName,e.actionType==='NONE'?'제외':e.actionType,e.field||'—',e.before||'—',e.after||'—',e.outcome==='PROPOSED'?'변경 후보':e.outcome==='SKIP'?'제외':e.outcome,e.reason].forEach((v,i)=>{
    const td=el('td',i===6?(e.outcome==='PROPOSED'?'status-proposed':'status-skip'):'',i===7?undefined:v);if(i===7){td.title=String(v||'');td.append(el('span','eval-reason',v));}row.append(td);
  });
  row.addEventListener('click',()=>openEvaluationDetail(e,row));
  row.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();openEvaluationDetail(e,row);}});
  evalTable.append(row);
 }
 applyEvaluationFilter();
}
async function advanceSelected(repeat){
 const id=state.selectedRunId;
 if(!id)throw new Error('실행을 먼저 선택하세요.');
 const maxSteps=800;
 let steps=0;
 state.autoRunning=!!repeat;state.stopRequested=false;syncDryActionControls();
 try{
  while(true){
   if(state.selectedRunId!==id){setRunProgress(null,steps,'선택 실행이 변경되어 자동 진행을 종료했습니다.');break;}
   const known=state.runs.find(r=>r.id===id);
   if(known)setRunProgress(known,steps,'Jira 응답 대기 중…');
   let result;
   try{result=await api(`/api/runs/${id}/advance`,'POST',{});}
   catch(e){
    await loadRuns().catch(()=>{});
    const currentRun=state.runs.find(r=>r.id===id);
    setRunProgress(currentRun||known,steps,`처리 중 오류: ${e.message}. 저장된 체크포인트에서 다시 진행할 수 있습니다.`);
    throw e;
   }
   steps++;
   state.runs=state.runs.map(r=>r.id===id?result.run:r);
   setRunProgress(result.run,steps,'변경 내용 저장됨');
   // Avoid repeated 100-row table rendering and SQLite detail reads on every 40-issue audit batch.
   if(steps%10===0||result.run.status!=='PAUSED'||!repeat||state.stopRequested||steps>=maxSteps){
    await loadRuns();
   }
   if(result.run.status!=='PAUSED'||!repeat)break;
   if(state.stopRequested){setRunProgress(result.run,steps,'사용자 요청으로 자동 진행을 중단했습니다. [이어서 실행]으로 계속 진행할 수 있습니다.');break;}
   if(steps>=maxSteps){
    setRunProgress(result.run,steps,'800단계 안전 구간을 완료하여 잠시 중단했습니다. [이어서 실행]으로 계속 진행하세요.');
    break;
   }
   if(steps%5===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
 }finally{
  state.autoRunning=false;state.stopRequested=false;syncDryActionControls();
 }
}
/* G3-C18-F: read-only overview, never treat schedule/dry-run status as Jira write approval.
   Counts are bounded by GET /api/runs (latest 40), not lifetime totals. */
function opsRunLabel(value){
 return ({SUCCESS:'완료',PAUSED:'일시 중단 · 재개 가능',RUNNING:'진행 중',CANCELLED:'취소됨',ERROR:'오류'})[value]||'확인 필요';
}
function opsScheduledLabel(value){
 return ({NOT_STARTED:'기록 없음',STARTING:'시작 중',RUNNING:'진행 중',SUCCESS:'완료',PAUSED:'중단 · 확인 필요',CANCELLED:'취소됨',BLOCKED:'시작 차단',ERROR:'오류'})[value]||'상태 확인 필요';
}
function setOpsOverviewStat(base,label,detail,tone='neutral'){
 $(base).textContent=label;$(base+'-detail').textContent=detail;
 const box=$(base+'-box');if(box)box.dataset.tone=tone;
}
/* G3-C18-G: read-only triage. Read only the already-fetched settings and bounded Run history.
   Actions ONLY navigate to an existing Run or the existing settings form. */
/* G3-C18-H: scoped, temporary user guidance; never triggers settings save, Run advance, Slack send, or Jira write. */
function showOperationActionGuide(kind){
 const guide=$('ops-action-guide');
 const messages={
  schedule:['예약 실행 설정 확인','예약 대상 프로젝트·영업일 실행 시각·앱 실행 상태를 확인하세요. 차단 원인은 위 최근 예약 결과와 실행 기록에서 확인합니다. 설정 변경·저장은 직접 선택할 때만 실행됩니다.'],
  slack:['Slack 알림 설정 확인','알림 사용 여부와 Webhook 등록 상태를 확인하세요. 비밀 URL은 표시하지 않으며, 전송 테스트는 사용자가 버튼을 직접 눌러야 합니다.']
 };
 const item=messages[kind]||messages.schedule;
 if(guide){$('ops-action-guide-title').textContent=item[0];$('ops-action-guide-text').textContent=item[1];guide.hidden=false;guide.focus({preventScroll:true});}
 $('ops-form').scrollIntoView({behavior:'smooth',block:'start'});
}
function openAttentionRun(r){
 if(r.profileId!==state.selectedId||!r.id)return;
 state.operationsRunGuide={profileId:r.profileId,runId:r.id};
 state.selectedRunId=r.id;
 selectTab('dryrun');
}
function renderOperationRunGuide(unavailable=false){
 const guide=$('dry-attention-guide'),context=state.operationsRunGuide;
 if(!guide)return;
 if(!context||context.profileId!==state.selectedId){guide.hidden=true;return;}
 const selected=state.runs.find(r=>r.id===context.runId&&r.profileId===context.profileId);
 const advice={PAUSED:'저장된 체크포인트와 현재 단계를 먼저 확인하세요. 재개가 필요한 경우에만 [이어서 실행]을 직접 선택하세요.',RUNNING:'현재 진행 단계와 처리 상태를 확인하세요. 별도의 실행을 자동으로 시작하지 않습니다.',ERROR:'Run 상태와 오류 원인을 상세에서 검토하세요. 필요할 때만 새로운 Dry Run을 직접 생성하세요.',CANCELLED:'취소된 이유와 기존 결과를 확인한 뒤 새로운 실행이 필요한지 판단하세요.'};
 const exists=!unavailable&&selected&&state.selectedRunId===context.runId;
 guide.hidden=false;guide.dataset.kind=exists?'info':'warning';
 $('dry-attention-guide-title').textContent=exists?'운영 확인 항목에서 선택한 Run':'선택했던 Run을 확인할 수 없습니다';
 $('dry-attention-guide-text').textContent=unavailable?'최근 실행 기록 조회에 실패했습니다. 새 Run을 자동 선택하거나 실행하지 않았습니다. 기록을 다시 확인하세요.':exists?`Run ${context.runId} · ${opsRunLabel(selected.status)} · ${advice[selected.status]||'Run 상세와 결과를 확인하세요.'} Jira 실제 변경은 차단되어 있습니다.`:'최근 조회 기록에서 해당 Run을 찾을 수 없습니다. 다른 Run을 자동 선택하지 않았습니다. 조회 범위(최근 최대 40건)와 프로젝트를 확인하세요.';
}
function renderOperationAttention(d,runResult){
 const root=$('ops-attention-list');if(!root)return;
 root.replaceChildren();
 const count=$('ops-attention-count'),boundary=$('ops-attention-boundary');
 const c=d.settings,s=d.status;
 const historyOk=!!runResult&&Array.isArray(runResult.runs);
 const scoped=historyOk?runResult.runs.filter(r=>r.profileId===state.selectedId):[];
 const issues=[];
 const flagged=scoped.filter(r=>['PAUSED','RUNNING','ERROR'].includes(r.status)||(r.status==='CANCELLED'&&r.lastError));
 const existingRun=flagged.some(r=>r.id&&r.id===s.lastRunId);
 const scheduledProfile=state.profiles.find(p=>p.id===c.profileId);
 const scheduledName=scheduledProfile?.name||'예약 대상 프로젝트';
 const scheduleIssue=['BLOCKED','ERROR','PAUSED'].includes(s.lastStatus)||
   (!d.running&&['STARTING','RUNNING'].includes(s.lastStatus));
 if(scheduleIssue&&!existingRun){
  const kind=['BLOCKED','ERROR'].includes(s.lastStatus)?'error':'warning';
  issues.push({kind,title:`예약 실행 · ${opsScheduledLabel(s.lastStatus)}`,
   detail:`${scheduledName} · ${s.lastSlot||'예약일 미확인'} · ${s.lastMessage||'예약 상태를 확인하세요.'}`,
   label:'예약 설정 보기',advice:'예약 프로젝트·시각·실행 결과를 확인하세요. 저장은 사용자가 직접 선택해야 합니다.',action:()=>showOperationActionGuide('schedule')});
 }
 const slackFailed=/전송 실패/.test(String(d.lastSlack||''))||/Slack 알림 전송 실패/.test(String(s.lastMessage||''));
 if(slackFailed){
  issues.push({kind:'error',title:'Slack 알림 · 최근 전송 실패',
   detail:`${c.slackEnabled?'알림 사용 중':'현재 알림 사용 안 함'} · ${d.slackConfigured?'Webhook 등록됨':'Webhook 미등록'} · 설정과 최근 전송 기록을 확인하세요.`,
   label:'Slack 설정 보기',advice:'알림 사용 상태와 등록 여부를 확인하세요. 전송 테스트는 자동 실행하지 않습니다.',action:()=>showOperationActionGuide('slack')});
 }else if(c.slackEnabled&&!d.slackConfigured){
  issues.push({kind:'warning',title:'Slack 알림 · Webhook 설정 확인',
   detail:'알림 사용으로 설정되어 있으나 저장된 Webhook을 확인할 수 없습니다.',
   label:'Slack 설정 보기',advice:'알림 사용 상태와 등록 여부를 확인하세요. 전송 테스트는 자동 실행하지 않습니다.',action:()=>showOperationActionGuide('slack')});
 }
 if(!historyOk){
  issues.push({kind:'warning',title:'Dry Run 기록 · 조회 실패',
   detail:'현재 프로젝트의 중단·오류 항목 수를 확인할 수 없습니다. 0건으로 간주하지 않습니다.',
   label:'다시 조회',advice:'현재 프로젝트의 최신 상태를 다시 조회합니다. 실행이나 저장은 진행하지 않습니다.',action:()=>loadOperationSettings()});
 }
 for(const r of flagged){
  const kind=r.status==='ERROR'||!!r.lastError?'error':'warning';
  const status=r.status==='PAUSED'?'일시 중단 · 재개 확인':r.status==='RUNNING'?'진행 중 · 상태 확인':r.status==='ERROR'?'오류 · 상세 확인':'취소됨 · 오류 확인';
  const advice=r.status==='PAUSED'?'체크포인트 확인 후 필요한 경우에만 직접 재개하세요.':r.status==='RUNNING'?'진행 상태를 조회하고 중복 실행하지 마세요.':r.status==='ERROR'?'상세 오류를 검토한 후 재실행 필요 여부를 결정하세요.':'취소 원인을 확인하고 새 실행 필요 여부를 판단하세요.';
  issues.push({kind,title:`${r.projectKey||'현재 프로젝트'} · ${status}`,
   detail:`${format(r.createdAt)} · ${r.stage||'단계 미확인'} · ${r.lastError?'오류 내용은 Dry Run 상세에서 확인하세요.':'실행 상세와 저장된 체크포인트를 확인하세요.'}`,
   advice,label:'Dry Run 상세',action:()=>openAttentionRun(r)});
 }
 // G3-C18-I: error items first, retaining original order within each severity.
 // All navigation remains local to the existing settings / Dry Run views.
 issues.sort((a,b)=>Number(b.kind==='error')-Number(a.kind==='error'));
 const maxItems=5,expanded=state.operationsAttentionExpanded===true;
 const toggle=$('ops-attention-toggle');
 if(toggle){
  toggle.hidden=issues.length<=maxItems;
  toggle.textContent=expanded?'접기':`나머지 ${issues.length-maxItems}건 더 보기`;
  toggle.setAttribute('aria-expanded',String(expanded));
  toggle.onclick=()=>{state.operationsAttentionExpanded=!state.operationsAttentionExpanded;renderOperationAttention(d,runResult);};
 }
 count.textContent=historyOk?`${issues.length}건`:'일부 조회 불가';
 boundary.hidden=issues.length<=maxItems&&historyOk;
 if(!issues.length){root.append(el('p','ops-attention-empty','현재 확인이 필요한 항목이 없습니다. (최근 조회 기록 기준)'));return;}
 for(const item of issues.slice(0,expanded?issues.length:maxItems)){
  const row=el('div','ops-attention-item');row.setAttribute('role','listitem');row.dataset.kind=item.kind;
  const info=el('div','ops-attention-info');info.append(el('strong','',item.title),el('small','',item.detail));if(item.advice)info.append(el('small','ops-attention-advice',item.advice));row.append(info);
  const button=el('button','button',item.label);button.type='button';button.addEventListener('click',item.action);row.append(button);root.append(row);
 }
 if(issues.length>maxItems)boundary.textContent=expanded?`최근 조회한 확인 필요 항목 ${issues.length}건을 모두 표시 중입니다. (전체 이력 아님)`:`${issues.length-maxItems}건은 목록에서 생략했습니다. 아래 더 보기로 확인할 수 있습니다.`;
 else boundary.textContent='Dry Run 기록 조회에 실패했습니다. 이 목록은 일부 항목만 표시합니다.';
}
/* G3-C18-K: status-derived guidance for absent/unknown records. No new reads except an
   explicitly clicked refresh, and no writes or automatic Dry Run execution. */
function renderOperationEmptyGuide(d,runResult){
 const panel=$('ops-next-check');if(!panel)return;
 const root=$('ops-next-check-list');root.replaceChildren();
 const c=d.settings,s=d.status,historyOk=!!runResult&&Array.isArray(runResult.runs);
 const selectedProfile=state.profiles.find(p=>p.id===state.selectedId);
 const profileName=selectedProfile?.name||'현재 프로젝트';
 const records=historyOk?runResult.runs.filter(r=>r.profileId===state.selectedId):[];
 const steps=[];
 if(!c.enabled){
  steps.push({title:'예약 Dry Run이 꺼져 있습니다',
   detail:'예약이 OFF이므로 앞으로 자동 실행되지 않습니다. 과거 예약 이력과는 별개입니다. 필요하면 예약 설정을 직접 확인하고 저장하세요.',
   label:'예약 설정 확인',action:()=>jumpToOpsSection('settings')});
 }else if(s.lastStatus==='NOT_STARTED'&&!s.lastRunId){
  steps.push({title:'예약이 켜져 있지만 아직 예약 실행 기록이 없습니다',
   detail:`예약 대상·시각을 확인하세요. 예약은 한국 시간 영업일에 앱이 실행 중이고 설정 시각이 도달해야 동작합니다. 설정 확인만으로 실행되지 않습니다.`,
   label:'예약 설정 확인',action:()=>jumpToOpsSection('settings')});
 }
 if(!historyOk){
  steps.push({title:'현재 프로젝트의 Dry Run 이력을 확인할 수 없습니다',
   detail:'이력 조회가 실패했습니다. 기록 0건으로 판단하지 않습니다. 새로고침은 읽기 전용으로 상태만 재조회합니다.',
   label:'상태 다시 조회',action:()=>loadOperationSettings()});
 }else if(!records.length){
  steps.push({title:`${profileName}의 최근 Dry Run 기록이 없습니다`,
   detail:'현재 조회된 최대 40개 Run 중 선택 프로젝트의 기록이 없습니다. 전체 누적 이력의 부재를 의미하지 않습니다. 필요한 경우 Dry Run 화면에서 수동으로 실행할 수 있습니다.',
   label:'Dry Run 화면',action:()=>selectTab('dryrun')});
 }
 panel.hidden=steps.length===0;
 for(const item of steps){
  const row=el('div','ops-next-check-item');row.setAttribute('role','listitem');
  const info=el('div','ops-next-check-info');info.append(el('strong','',item.title),el('small','',item.detail));
  const button=el('button','button',item.label);button.type='button';button.addEventListener('click',item.action);
  row.append(info,button);root.append(row);
 }
}
function renderOperationOverview(d,runResult){
 const c=d.settings,s=d.status,scheduledProfile=state.profiles.find(p=>p.id===c.profileId);
 $('ops-overview-refreshed').textContent=`확인 시각 ${format(new Date().toISOString())}`;
 setOpsOverviewStat('ops-overview-schedule',c.enabled?'사용 중':'사용 안 함',
   c.enabled?`${scheduledProfile?.name||'설정된 프로젝트'} · 평일 ${String(c.hour).padStart(2,'0')}:${String(c.minute).padStart(2,'0')} KST · 앱 실행 중에만`:'예약 실행 OFF · 자동 Dry Run 없음',c.enabled?'success':'neutral');
 const stateTone=['ERROR','BLOCKED','PAUSED','CANCELLED'].includes(s.lastStatus)?'warning':s.lastStatus==='SUCCESS'?'success':'neutral';
 setOpsOverviewStat('ops-overview-last',opsScheduledLabel(s.lastStatus),
   `${s.lastSlot?'예약일 '+s.lastSlot+' · ':''}${s.lastMessage||'예약 기록 없음'}`,
   stateTone);
 const slackFailure=/전송 실패/.test(String(d.lastSlack||''))||/Slack 알림 전송 실패/.test(String(s.lastMessage||''));
 $('ops-overview-slack').textContent=`Slack 알림 ${c.slackEnabled?(d.slackConfigured?'사용 중':'설정 확인 필요'):'사용 안 함'} · 최근 상태: ${d.lastSlack||'전송 기록 없음'}${slackFailure?' · 알림 설정 확인 필요':''}`;
 const feedback=$('ops-overview-feedback'),list=$('ops-overview-recent-list');list.replaceChildren();
 renderOperationEmptyGuide(d,runResult);
 renderOperationAttention(d,runResult);
 if(!runResult || !Array.isArray(runResult.runs)){
  setOpsOverviewStat('ops-overview-run','조회 불가','최근 실행 이력을 읽지 못했습니다.','warning');
  setOpsOverviewStat('ops-overview-attention','확인 불가','이력 조회 실패 · 다시 시도하세요.','warning');
  list.append(el('p','ops-overview-empty','실행 이력을 불러오지 못했습니다. 상태 새로고침을 이용하세요.'));
  feedback.hidden=false;feedback.textContent='예약 설정은 확인했습니다. Dry Run 이력 조회는 실패했습니다.';
  return;
 }
 feedback.hidden=true;
 const scoped=runResult.runs.filter(r=>r.profileId===state.selectedId);
 const latest=scoped[0];
 setOpsOverviewStat('ops-overview-run',latest?opsRunLabel(latest.status):'기록 없음',
   latest?`${latest.projectKey} · ${format(latest.createdAt)} · 조회 ${Number(latest.issueCount||0).toLocaleString('ko-KR')}건`:'현재 프로젝트에서 생성한 Dry Run이 없습니다.',
   latest?.status==='SUCCESS'?'success':latest?.status==='PAUSED'||latest?.status==='CANCELLED'?'warning':'neutral');
 const pending=scoped.filter(r=>r.status==='PAUSED'||r.status==='RUNNING');
 setOpsOverviewStat('ops-overview-attention',`${pending.length}건`,
   `현재 프로젝트 · 최근 조회 기록 ${scoped.length}건 중 재개·진행 확인 대상${runResult.runs.length>=40?' · 전체 이력 아님':''}`,
   pending.length?'warning':'neutral');
 if(!scoped.length){list.append(el('p','ops-overview-empty','현재 프로젝트의 최근 Dry Run 기록이 없습니다.'));return;}
 for(const r of scoped.slice(0,3)){
  const row=el('div','ops-overview-recent-item');row.setAttribute('role','listitem');
  const info=el('div','ops-overview-recent-info');info.append(el('strong','',`${r.projectKey} · ${opsRunLabel(r.status)}`));
  info.append(el('small','',`${format(r.createdAt)} · ${r.runKind==='BASE_RULE_EVAL'?'기본 룰':r.runKind==='RULE_EVAL'?'사용자 규칙':'조회 관찰'} · 조회 ${Number(r.issueCount||0)}건${r.lastError?' · 확인할 오류 있음':''}`));
  row.append(info);
  const actions=el('div','ops-overview-recent-actions');
  const button=el('button','button','Dry Run 보기');button.type='button';button.addEventListener('click',()=>{state.selectedRunId=r.id;selectTab('dryrun');});actions.append(button);
  if(r.status==='SUCCESS'&&r.stage==='COMPLETE'){
   const compare=el('button','button','이 Run 비교');compare.type='button';
   compare.setAttribute('aria-label',`${format(r.createdAt)} 완료 Run 비교 화면 열기`);
   compare.addEventListener('click',()=>openUxr3Comparison(r.id,r));actions.append(compare);
  }
  row.append(actions);list.append(row);
 }
}
/* G3-C19-A: pure, redacted acceptance snapshot. It deliberately omits every name, id,
   token, URL, status message, Jira issue, and any raw server response. */
function makeOperationAcceptanceSnapshot(d,runResult,profileId,stamp){
 const settings=d?.settings,status=d?.status;
 const goodSettings=!!settings&&!!status;
 const goodRuns=!!runResult&&Array.isArray(runResult.runs);
 const own=goodRuns&&profileId?runResult.runs.filter(r=>r.profileId===profileId):[];
 const statusMap={NOT_STARTED:'기록 없음',STARTING:'시작 중',RUNNING:'진행 중',SUCCESS:'완료',PAUSED:'중단',CANCELLED:'취소',BLOCKED:'차단',ERROR:'오류'};
 const safeStatus=goodSettings?(statusMap[status.lastStatus]||'확인 필요'):'확인 불가';
 const recentSlack=goodSettings?(/전송 실패|알림 전송 실패/.test(String(d.lastSlack||''))?'전송 실패':/전송 성공/.test(String(d.lastSlack||''))?'전송 성공':'기록 없음·확인 필요'):'확인 불가';
 const pending=goodRuns&&profileId?own.filter(r=>r.status==='PAUSED'||r.status==='RUNNING').length:null;
 const count=goodRuns&&profileId?own.length:null;
 return [
  '[JSA Local 운영 점검 · 읽기 전용]',
  'BUILD_MARKER: JSA_LOCAL_UXR5C_V1_5_88_20261201',
  '점검 시각(KST): '+stamp,
  '현재 프로젝트 선택: '+(profileId?'예':'아니오'),
  '예약 설정 조회: '+(goodSettings?'성공':'실패·미확인'),
  '예약 Dry Run: '+(goodSettings?(settings.enabled?'사용 중':'사용 안 함'):'확인 불가'),
  '최근 예약 결과: '+safeStatus,
  'Slack 알림: '+(goodSettings?(settings.slackEnabled?'사용 중':'사용 안 함'):'확인 불가'),
  'Slack Webhook 등록: '+(goodSettings?(d.slackConfigured?'예':'아니오'):'확인 불가'),
  '최근 Slack: '+recentSlack,
  'Run 이력 조회: '+(goodRuns?'성공':'실패·미확인'),
  '조회 범위: 최근 최대 40건 (전체 누적 아님)',
  '선택 프로젝트 조회 건수: '+(count===null?'확인 불가':count+'건'),
  '선택 프로젝트 중단·진행: '+(pending===null?'확인 불가':pending+'건'),
  'Jira 실제 변경: 애플리케이션 차단 정책 적용 (현장 검사 결과 아님)',
  '비밀정보·계정·프로젝트명·Run ID·메시지: 미포함'
 ].join('\n');
}
/* G3-C19-B: deterministic, redacted and read-only recovery ordering. All labels are
   constant strings derived from status enums/counts; never include raw API messages, IDs,
   project names, tokens, URLs or Jira content. No automatic execution or repair. */
function recommendOperationRecovery(d,runResult,profileId){
 const actions=[];
 const add=(priority,code,tone,title,detail,label,action)=>actions.push({priority,code,tone,title,detail,label,action});
 if(!d?.settings||!d?.status){
  add(0,'SETTINGS_UNKNOWN','error','예약·Slack 설정 조회 실패','운영 설정을 확인할 수 없습니다. 기존 값을 정상 또는 OFF로 판단하지 않습니다.','상태 다시 조회','refresh');
  return actions;
 }
 const c=d.settings,s=d.status,historyOk=!!runResult&&Array.isArray(runResult.runs);
 if(!historyOk)add(0,'RUNS_UNKNOWN','error','Dry Run 이력 조회 실패','최근 이력을 확인할 수 없습니다. 중단·오류 건수를 0으로 판단하지 않습니다.','상태 다시 조회','refresh');
 if(['ERROR','BLOCKED','PAUSED'].includes(s.lastStatus))
  add(1,'SCHEDULE_ISSUE','error','예약 실행 결과 확인 필요','예약 결과가 오류·차단·중단 상태입니다. 예약 대상과 설정을 확인한 뒤 원인을 점검하세요.','예약 설정 확인','schedule');
 else if(!d.running&&['STARTING','RUNNING'].includes(s.lastStatus))
  add(2,'SCHEDULE_STALE','warning','예약 진행 상태 재확인','최근 상태는 진행 중이지만 현재 실행 중으로 표시되지 않습니다. 자동 재실행 없이 기록을 조회하세요.','상태 다시 조회','refresh');
 const slackFailed=/전송 실패|알림 전송 실패/.test(String(d.lastSlack||''))||/Slack 알림 전송 실패/.test(String(s.lastMessage||''));
 if(slackFailed)add(1,'SLACK_FAILED','error','최근 Slack 알림 전송 실패','Webhook 등록 및 알림 사용 상태를 확인하세요. 이 화면에서는 전송 테스트가 실행되지 않습니다.','Slack 설정 확인','slack');
 else if(c.slackEnabled&&!d.slackConfigured)add(2,'SLACK_UNCONFIGURED','warning','Slack Webhook 등록 확인','알림 사용 상태이지만 저장된 Webhook이 없습니다. 별도 수동 확인이 필요합니다.','Slack 설정 확인','slack');
 if(!c.enabled)add(4,'SCHEDULE_OFF','info','예약 Dry Run이 꺼져 있습니다','현재 예약은 사용 안 함 상태입니다. 필요할 때만 설정에서 직접 활성화하고 저장하세요.','예약 설정 확인','schedule');
 else if(s.lastStatus==='NOT_STARTED'&&!s.lastRunId)
  add(4,'SCHEDULE_EMPTY','info','예약 실행 이력이 아직 없습니다','앱 실행 여부, 영업일 및 예약 시각을 확인하세요. 설정을 여는 것만으로 실행되지 않습니다.','예약 설정 확인','schedule');
 if(!profileId)add(3,'PROFILE_UNKNOWN','warning','선택 프로젝트를 확인하세요','프로젝트를 선택해야 해당 프로젝트의 Dry Run 기록을 확인할 수 있습니다.','Dry Run 화면','dryrun');
 else if(historyOk){
  const own=runResult.runs.filter(r=>r.profileId===profileId);
  const errors=own.filter(r=>r.status==='ERROR'||(r.status==='CANCELLED'&&r.lastError)).length;
  const paused=own.filter(r=>r.status==='PAUSED').length;
  const running=own.filter(r=>r.status==='RUNNING').length;
  if(errors)add(1,'RUN_ERRORS','error','Dry Run 오류 기록 확인',`선택 프로젝트의 최근 조회 범위에서 오류·취소 후 확인이 필요한 Run ${errors}건입니다. 실행 내역에서 직접 확인하세요.`,'Dry Run 기록','dryrun');
  if(paused||running)add(2,'RUN_PENDING','warning','중단·진행 중 Run 확인',`선택 프로젝트의 최근 기록에서 중단 ${paused}건, 진행 중 ${running}건입니다. 재개·실행은 자동으로 수행하지 않습니다.`,'Dry Run 기록','dryrun');
  if(!own.length)add(4,'RUNS_EMPTY','info','최근 Dry Run 기록이 없습니다','현재 조회된 최대 40건에 선택 프로젝트 기록이 없습니다. 전체 이력의 부재를 의미하지 않습니다.','Dry Run 화면','dryrun');
 }
 actions.sort((a,b)=>a.priority-b.priority);
 return actions.length?actions:[{priority:5,code:'CHECK_OK',tone:'success',title:'추가 확인 항목 없음',detail:'현재 조회 범위에서 우선 확인할 운영 오류가 없습니다. 실제 Jira 변경 가능 여부를 뜻하지 않습니다.',label:null,action:null}];
}
/* G3-C19-D: show the top three actions first; expanded state is temporary per project.
   All actions are read-only navigation or explicit GET refresh, never auto-execute. */
function renderOperationRecovery(d,runResult){
 const root=$('ops-recovery-list'),status=$('ops-recovery-status');if(!root||!status)return;
 const actions=d===undefined?(state.operationsRecoveryActions||[]):recommendOperationRecovery(d,runResult,state.selectedId);
 if(d!==undefined)state.operationsRecoveryActions=actions;
 const footer=$('ops-recovery-footer'),count=$('ops-recovery-count'),toggle=$('ops-recovery-toggle');
 const showAll=state.operationsRecoveryExpanded&&actions.length>3;
 root.replaceChildren();
 const problems=actions.filter(a=>a.tone==='error'||a.tone==='warning').length;
 status.textContent=problems?`우선 확인 ${problems}건`:actions[0]?.code==='CHECK_OK'?'추가 확인 없음':'안내 사항';
 for(const item of (showAll?actions:actions.slice(0,3))){
  const row=el('div','ops-recovery-item');row.setAttribute('role','listitem');row.dataset.tone=item.tone;
  const info=el('div','ops-recovery-info');info.append(el('strong','',item.title),el('small','',item.detail));row.append(info);
  if(item.action){
   const button=el('button','button',item.label);button.type='button';
   button.addEventListener('click',()=>{
    if(item.action==='refresh')loadOperationSettings();
    else if(item.action==='schedule'||item.action==='slack')showOperationActionGuide(item.action);
    else if(item.action==='dryrun')selectTab('dryrun');
   });
   row.append(button);
  }
  root.append(row);
 }
 if(footer&&count&&toggle){
  footer.hidden=actions.length<=3;
  count.textContent=actions.length>3?`전체 ${actions.length}건 중 ${showAll?actions.length:3}건 표시`:'';
  toggle.textContent=showAll?'접기':`나머지 ${Math.max(0,actions.length-3)}건 보기`;
  toggle.setAttribute('aria-expanded',showAll?'true':'false');
 }
}
function renderOperationAcceptanceSnapshot(d,runResult){
 const output=$('ops-acceptance-text');if(!output)return;
 output.value=makeOperationAcceptanceSnapshot(d,runResult,state.selectedId,
  new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false}));
 const feedback=$('ops-acceptance-feedback');feedback.hidden=true;feedback.textContent='';
}
async function loadOperationSettings(){
 const sequence=++state.operationsRequestSequence,selectedProfileId=state.selectedId;
 // Stale instructions must never describe the previously selected project.
 $('ops-next-check').hidden=true;$('ops-next-check-list').replaceChildren();
 $('ops-acceptance-text').value='운영 정보를 조회 중입니다. 조회 완료 후 점검 요약이 갱신됩니다.';
 state.operationsRecoveryActions=null;
 $('ops-recovery-footer').hidden=true;
 $('ops-recovery-status').textContent='조회 중';
 $('ops-recovery-list').replaceChildren(el('p','ops-recovery-empty','운영 정보를 조회 중입니다.'));
 try {
  const d=await api('/api/operations/settings');
  if(sequence!==state.operationsRequestSequence||selectedProfileId!==state.selectedId)return;
  const c=d.settings,s=d.status;
  $('ops-enabled').checked=c.enabled;$('ops-slack-enabled').checked=c.slackEnabled;$('ops-notify-manual').checked=c.notifyManual;
  const sel=$('ops-profile');sel.replaceChildren();addOption(sel,'','예약 프로젝트 선택');
  state.profiles.filter(p=>p.sourceMode==='JIRA').forEach(p=>addOption(sel,p.id,p.name+' ('+p.projectKey+')'));
  sel.value=c.profileId||'';
  $('ops-time').value=String(c.hour).padStart(2,'0')+':'+String(c.minute).padStart(2,'0');
  $('ops-limit').value=String(c.issueLimit);$('ops-webhook').value='';$('ops-clear-webhook').checked=false;
  $('ops-secret-status').textContent=d.slackConfigured?'Slack Webhook 등록됨 · 내용은 표시되지 않습니다.':'Slack Webhook 미등록';
  $('ops-status').textContent=`실행 상태: ${s.lastStatus} · ${s.lastMessage} · 최근 예약일: ${s.lastSlot||'없음'} · Run ID: ${s.lastRunId||'없음'} · ${d.running?'자동 처리 중':'대기'} · 최근 Slack: ${d.lastSlack} · Jira 변경 없음`;
  const recent=await api('/api/runs').catch(()=>null);
  if(sequence!==state.operationsRequestSequence||selectedProfileId!==state.selectedId)return;
  renderOperationOverview(d,recent);
  renderOperationAcceptanceSnapshot(d,recent);
  renderOperationRecovery(d,recent);
 }catch(error){
  if(sequence!==state.operationsRequestSequence||selectedProfileId!==state.selectedId)return;
  state.operationsRecoveryActions=null;
  renderOperationAcceptanceSnapshot(null,null);
  renderOperationRecovery(null,null);
  $('ops-feedback').textContent='설정 조회 실패 · '+error.message;
  const f=$('ops-overview-feedback');f.hidden=false;f.textContent='예약 운영 정보를 조회하지 못했습니다. 상태 새로고침으로 다시 시도하세요.';
  setOpsOverviewStat('ops-overview-schedule','조회 실패','설정 상태를 확인하지 못했습니다.','warning');
  setOpsOverviewStat('ops-overview-last','조회 불가','예약 기록을 확인하지 못했습니다.','warning');
  setOpsOverviewStat('ops-overview-run','조회 불가','Dry Run 기록을 확인하지 못했습니다.','warning');
  setOpsOverviewStat('ops-overview-attention','확인 불가','운영 상태 조회를 다시 시도하세요.','warning');
  $('ops-attention-count').textContent='조회 불가';
  $('ops-attention-list').replaceChildren(el('p','ops-overview-empty','예약 운영 정보 조회 실패 · 아래 상태 새로고침으로 다시 확인하세요.'));
  $('ops-attention-boundary').hidden=true;
  $('ops-attention-toggle').hidden=true;
  $('ops-overview-recent-list').replaceChildren(el('p','ops-overview-empty','실행 정보를 조회하지 못했습니다.'));
  // Settings are unknown, so do not infer schedule OFF or zero Run records.
  $('ops-next-check').hidden=false;$('ops-next-check-list').replaceChildren();
  const row=el('div','ops-next-check-item');row.setAttribute('role','listitem');
  const info=el('div','ops-next-check-info');info.append(el('strong','','운영 상태를 확인할 수 없습니다'),el('small','','설정 조회에 실패했습니다. 현재 상태를 임의로 정상 또는 0건으로 판단하지 않습니다.'));
  const retry=el('button','button','상태 다시 조회');retry.type='button';retry.addEventListener('click',()=>loadOperationSettings());
  row.append(info,retry);$('ops-next-check-list').append(row);
 }
}
document.querySelectorAll('[data-ops-section]').forEach(button=>{
 button.addEventListener('click',()=>jumpToOpsSection(button.dataset.opsSection));
});
document.querySelector('.main')?.addEventListener('scroll',updateOpsSectionJump,{passive:true});
window.addEventListener('scroll',updateOpsSectionJump,{passive:true});
$('ops-overview-open-runs').addEventListener('click',()=>selectTab('dryrun'));
$('ops-overview-settings').addEventListener('click',()=>jumpToOpsSection('settings'));
$('ops-action-guide-close').addEventListener('click',()=>{$('ops-action-guide').hidden=true;});
$('dry-attention-guide-back').addEventListener('click',()=>{state.operationsRunGuide=null;selectTab('operations');});
function operationFeedback(text,kind='idle'){$('ops-feedback').textContent=text;$('ops-feedback').dataset.kind=kind;}
$('ops-form').addEventListener('submit',event=>{event.preventDefault();
 if(state.busy)return;
 operationFeedback('예약·알림 설정 저장 중…','busy');
 busyRun($('ops-save'),async()=>{
  const hm=$('ops-time').value.split(':').map(Number);
  const payload={enabled:$('ops-enabled').checked,profileId:$('ops-profile').value,hour:hm[0],minute:hm[1],issueLimit:Number($('ops-limit').value),slackEnabled:$('ops-slack-enabled').checked,notifyManual:$('ops-notify-manual').checked,webhook:$('ops-webhook').value.trim(),clearWebhook:$('ops-clear-webhook').checked};
  try {await api('/api/operations/settings','PUT',payload);await loadOperationSettings();operationFeedback('저장 완료 · 한국 시간 영업일 일정이 반영되었습니다. 앱이 실행 중일 때만 예약됩니다.','success');}
  catch(error){operationFeedback('저장 실패 · '+error.message,'error');throw error;}
 });
});
$('ops-slack-test').addEventListener('click',()=>busyRun($('ops-slack-test'),async()=>{
 try{const result=await api('/api/operations/slack-test','POST',{});operationFeedback(result.message,'success');}
 catch(error){operationFeedback('Slack 테스트 실패 · '+error.message,'error');throw error;}
}));
$('ops-recovery-toggle').addEventListener('click',()=>{
 state.operationsRecoveryExpanded=!state.operationsRecoveryExpanded;
 // Re-render the most recent status without a network request or a side effect.
 renderOperationRecovery();
});
$('ops-acceptance-copy').addEventListener('click',async()=>{
 const field=$('ops-acceptance-text'),feedback=$('ops-acceptance-feedback');
 try{
  if(!navigator.clipboard?.writeText)throw new Error('클립보드 API를 사용할 수 없습니다.');
  await navigator.clipboard.writeText(field.value);
  feedback.textContent='점검 요약을 복사했습니다. 자격증명과 실행 내용은 포함되지 않습니다.';
 }catch{
  field.focus();field.select();
  feedback.textContent='자동 복사가 제한되어 있습니다. 선택된 내용을 Ctrl+C로 복사해 주세요.';
 }
 feedback.hidden=false;
});
$('ops-refresh').addEventListener('click',loadOperationSettings);
async function initialize(){try{const status=await api('/api/health');$('auth-status').textContent=status.jiraConfigured?'Jira 인증정보 준비됨':'Jira 인증정보 미설정';$('build-marker').textContent=status.buildMarker;state.rules=(await api('/api/rules')).rules;state.ruleSchema=await api('/api/rule-designer/schema');state.composerSchema=await api('/api/composed-rules/schema');setupRuleDesigner();resetComposer();await loadAccounts();await loadProfiles();showRules();selectTab('automation');showLauncher();}catch(e){notify('로컬 서버 확인 실패: '+e.message,true);}}
$('launcher-enter').addEventListener('click',()=>{if(current())enterWorkspace('automation');});
$('launcher-new-profile').addEventListener('click',()=>{enterWorkspace('config');$('add-profile').click();});
$('launcher-accounts').addEventListener('click',()=>{enterWorkspace('accounts');});
$('sidebar-back-to-launcher').addEventListener('click',showLauncher);
$('workspace-home').addEventListener('click',showLauncher);
$('run-choice').addEventListener('change',()=>chooseDryRun($('run-choice').value));
$('dry-history-back').addEventListener('click',()=>{state.dryViewMode='workflow';state.uxr2DryLocation='prepare';renderDryFlow();});
$('dry-history-filter').addEventListener('change',loadRuns);
$('dry-compare-action').addEventListener('click',renderDryRunComparison);
$('dry-compare-detail-action').addEventListener('click',loadDryRunCandidateDetails);
$('dry-compare-export').addEventListener('click',exportDryRunCandidateCsv);
for(const id of ['dry-compare-detail-issue','dry-compare-detail-rule'])$(id).addEventListener('input',()=>{
 dryCompareExportEvidence=null;$('dry-compare-export').disabled=true;
 const feedback=$('dry-compare-export-feedback');feedback.hidden=false;feedback.textContent='검색어가 바뀌었습니다. 검색 버튼을 눌러 적용한 뒤 CSV를 저장하세요.';
 renderDryCompareExportScope('dirty');
});
$('dry-compare-detail-kind').addEventListener('change',()=>{dryCompareDetailOffset=0;loadDryRunCandidateDetails();});
$('dry-compare-detail-search').addEventListener('submit',event=>{
 event.preventDefault();
 dryCompareDetailIssueQuery=$('dry-compare-detail-issue').value.trim();
 dryCompareDetailRuleQuery=$('dry-compare-detail-rule').value.trim();
 dryCompareDetailOffset=0;
 loadDryRunCandidateDetails();
});
$('dry-compare-detail-search-reset').addEventListener('click',()=>{
 dryCompareDetailIssueQuery='';dryCompareDetailRuleQuery='';dryCompareDetailOffset=0;
 $('dry-compare-detail-issue').value='';$('dry-compare-detail-rule').value='';
 $('dry-compare-detail-kind').value='ALL';loadDryRunCandidateDetails();
});
$('dry-compare-detail-prev').addEventListener('click',()=>{dryCompareDetailOffset=Math.max(0,dryCompareDetailOffset-40);loadDryRunCandidateDetails();});
$('dry-compare-detail-next').addEventListener('click',()=>{dryCompareDetailOffset+=40;loadDryRunCandidateDetails();});
for(const id of ['dry-compare-before','dry-compare-after'])$(id).addEventListener('change',()=>{$('dry-compare-result').replaceChildren(text('선택을 변경했습니다. 집계 비교를 다시 눌러 주세요.'));$('dry-compare-result').dataset.kind='idle';resetDryRunCandidateDetails();});
$('dry-new-run').addEventListener('click',prepareNewDryRun);
$('dry-open-check').addEventListener('click',()=>{const a=$('dry-advanced');a.open=true;a.scrollIntoView({behavior:'smooth',block:'start'});});
/* UX-R1: task-first navigation. All actions open existing views; never run/create/write automatically. */
function openUxr1Dry(view){
 if(!current()){notify('프로젝트를 먼저 선택하세요.',true);return;}
 if(state.busy||state.runCreatePending){notify('진행 중인 작업이 끝난 뒤 화면을 전환하세요.',true);return;}
 selectTab('dryrun');
 if(state.activeTab!=='dryrun')return;
 if(view==='prepare')prepareNewDryRun();
 if(view==='review'){
  const run=state.runs.find(r=>r.id===state.selectedRunId&&r.profileId===state.selectedId);
  if(!run||run.status!=='SUCCESS'||run.stage!=='COMPLETE'){
   notify('완료된 Dry Run을 선택한 뒤 결과 보기를 이용하세요.',true);return;
  }
  state.dryViewMode='workflow';state.uxr2DryLocation='review';renderDryFlow();
  requestAnimationFrame(()=>{
   if(state.activeTab!=='dryrun'||state.selectedRunId!==run.id)return;
   const heading=$('run-results-heading');heading?.scrollIntoView({behavior:'auto',block:'start'});heading?.focus({preventScroll:true});
  });
 }
 if(view==='history'||view==='compare'){
  showDryHistory();
  state.uxr2DryLocation=view;syncUxr2DryShortcuts();
  if(view==='compare')requestAnimationFrame(()=>{
   if(state.activeTab!=='dryrun'||state.dryViewMode!=='history')return;
   const target=$('dry-compare-title');target?.scrollIntoView({behavior:'auto',block:'start'});
   target?.focus({preventScroll:true});
  });
 }
}
/* UX-R3: completed Run -> comparison input only. Explicit user click is required to compare or export.
   Source is checked before changing the view, and fresh /api/runs data revalidates the target. */
function openUxr3Comparison(runId,source){
 const profileId=state.selectedId;
 const run=source||state.runs.find(r=>r.id===runId&&r.profileId===profileId);
 if(state.busy||state.runCreatePending){notify('진행 중인 작업이 끝난 뒤 비교 화면으로 이동하세요.',true);return;}
 if(!profileId||!run||run.id!==runId||run.profileId!==profileId||run.status!=='SUCCESS'||run.stage!=='COMPLETE'){
  notify('현재 프로젝트의 완료된 Run만 비교 대상으로 지정할 수 있습니다.',true);return;
 }
 uxr3PendingCompare={profileId,runId};
 selectTab('dryrun');
 if(state.activeTab!=='dryrun'){uxr3PendingCompare=null;return;}
 state.dryViewMode='history';state.uxr2DryLocation='compare';renderDryFlow();
 requestAnimationFrame(()=>{
  if(state.selectedId!==profileId||state.activeTab!=='dryrun')return;
  const title=$('dry-compare-title');title?.scrollIntoView({behavior:'auto',block:'start'});title?.focus({preventScroll:true});
 });
}
for(const button of document.querySelectorAll('[data-uxr1-action]'))button.addEventListener('click',()=>{
 const action=button.dataset.uxr1Action;
 if(action==='dry-new')openUxr1Dry('prepare');
 else if(action==='dry-compare')openUxr1Dry('compare');
 else if(action==='operations')selectTab('operations');
 else if(action==='reference')selectTab('rules');
});
for(const button of document.querySelectorAll('[data-uxr1-dry]'))button.addEventListener('click',()=>openUxr1Dry(button.dataset.uxr1Dry));
$('run-history-shortcut').addEventListener('click',showDryHistory);
$('uxr3-compare-selected').addEventListener('click',()=>openUxr3Comparison(state.selectedRunId));
$('uxr3-operations-shortcut').addEventListener('click',()=>selectTab('operations'));
document.querySelectorAll('[data-tab]').forEach(btn=>btn.addEventListener('click',()=>selectTab(btn.dataset.tab)));
document.querySelectorAll('[data-quick-tab]').forEach(btn=>btn.addEventListener('click',()=>selectTab(btn.dataset.quickTab)));
for(const button of document.querySelectorAll('[data-workspace-view]')){
 button.addEventListener('click',()=>selectTab(button.dataset.workspaceView));
 button.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const visible=[...document.querySelectorAll('[data-workspace-view]')].filter(x=>!x.hidden);
  const idx=visible.indexOf(button);if(idx<0)return;
  event.preventDefault();
  const next=event.key==='Home'?0:event.key==='End'?visible.length-1:event.key==='ArrowRight'?(idx+1)%visible.length:(idx-1+visible.length)%visible.length;
  const target=visible[next];selectTab(target.dataset.workspaceView);
  if(state.activeTab===target.dataset.workspaceView)target.focus({preventScroll:true});
 });
}

$('dry-rule-select').addEventListener('change',()=>{state.dryRulePreference=$('dry-rule-select').value;});
$('a-new').addEventListener('click',()=>fillAccountForm(null));
$('a-mode').addEventListener('change',setAccountMode);
$('p-account').addEventListener('change',()=>{updateProfileSiteMode();setProfileSaveFeedback('연결 계정이 변경되었습니다. [프로필 저장]을 눌러 적용하세요.');});
$('p-url').addEventListener('input',()=>setProfileSaveFeedback('Jira 주소가 변경되었습니다. [프로필 저장]을 눌러 적용하세요.'));
$('account-form').addEventListener('invalid',e=>{setAccountFeedback('입력 오류 · '+(e.target?.closest('label')?.textContent?.trim()||'필수값')+' 항목을 확인하세요.','error');},true);
$('account-form').addEventListener('submit',e=>{e.preventDefault();
 setAccountFeedback('Jira 계정 저장 중…','busy');
 busyRun($('a-save'),async()=>{
  const old=state.selectedAccountId;
  const input={name:$('a-name').value,siteUrl:$('a-site').value,email:$('a-email').value,authMode:$('a-mode').value,cloudId:$('a-cloud').value,token:$('a-token').value};
  let result;
  try{result=await api(old?'/api/accounts/'+old:'/api/accounts',old?'PUT':'POST',input);}
  catch(error){setAccountFeedback('계정 저장 실패 · '+error.message,'error');throw error;}
  state.selectedAccountId=result.account.id;
  try{await loadAccounts();renderAccountOptions(current()?.accountId||'');}
  catch{setAccountFeedback('계정 저장 완료 · 목록 갱신 실패. 새로고침 후 확인하세요.','warning');return;}
  setAccountFeedback('계정 저장 완료 · 토큰은 Windows 사용자 보안 저장소에 보관됩니다. [연결 다시 확인]으로 인증을 검증하세요.','success');
 });
});
$('a-test').addEventListener('click',()=>{
 setAccountFeedback('Jira 연결 확인 중… (읽기 전용)','busy');
 busyRun($('a-test'),async()=>{
  if(!state.selectedAccountId){setAccountFeedback('등록된 계정을 선택하세요.','error');return;}
  try{const r=await api('/api/accounts/'+state.selectedAccountId+'/test','POST',{});
    setAccountFeedback('연결 성공 · '+r.user.displayName+' · Jira 사용자 ID '+r.user.accountId+' · '+new Date().toLocaleString('ko-KR',{hour12:false})+' · 읽기 전용','success');
  }catch(error){setAccountFeedback('연결 실패 · '+error.message,'error');throw error;}
 });
});
$('a-delete').addEventListener('click',()=>{
 const id=state.selectedAccountId;if(!id)return;if(!confirm('이 Jira 계정을 삭제하시겠습니까? 연결 중인 프로젝트가 있으면 차단됩니다.'))return;
 busyRun($('a-delete'),async()=>{await api('/api/accounts/'+id,'DELETE',{});state.selectedAccountId=null;await loadAccounts();fillAccountForm(null);notify('Jira 계정을 삭제했습니다.');});
});
$('add-profile').addEventListener('click',()=>{state.selectedId=null;renderSidebar();fillForm(null);updateSelected();selectTab('config');});
$('profile-form').addEventListener('invalid',e=>{setProfileSaveFeedback('입력 오류 · '+(e.target?.closest('label')?.textContent?.trim()||'필수 입력값')+' 항목을 확인하세요.','error');},true);
$('profile-form').addEventListener('submit',e=>{
 e.preventDefault();if(state.busy||state.runCreatePending)return;
 setProfileSaveFeedback('프로필을 저장하고 있습니다…','busy');
 busyRun($('save-profile'),async()=>{
  const previous=current();let result;
  try{result=await api(previous?`/api/profiles/${previous.id}`:'/api/profiles',previous?'PUT':'POST',readForm());}
  catch(error){setProfileSaveFeedback('저장 실패 · '+error.message,'error');throw error;}
  state.selectedId=result.profile.id;rememberCurrentProfile();
  try{await loadProfiles();}
  catch(error){setProfileSaveFeedback('저장 완료 · 서버 저장은 성공했으나 화면 목록 갱신에 실패했습니다. 새로고침 후 확인하세요.','warning');return;}
  setProfileSaveFeedback('저장 완료 · '+result.profile.name+' ('+result.profile.projectKey+') · '+new Date().toLocaleString('ko-KR',{hour12:false})+' · 로컬 SQLite에 반영되었습니다.','success');
 });
});
$('delete-profile').addEventListener('click',()=>{const p=current();if(!p)return;if(!confirm(`${p.name} 프로필을 삭제하시겠습니까? 조회 이력은 보존됩니다.`))return;busyRun($('delete-profile'),async()=>{await api(`/api/profiles/${p.id}`,'DELETE',{});state.selectedId=null;await loadProfiles();notify('프로필이 삭제됐습니다.');});});
$('connection-test').addEventListener('click',()=>busyRun($('connection-test'),async()=>{const result=await api('/api/connection-test','POST',{profileId:state.selectedId});notify(`Jira 연결 성공 · ${result.user.projectName} (${result.user.projectKey}) · 인증 사용자 ${result.user.displayName}`);}));
$('g3c14-check').addEventListener('click',checkReleasePreflight);
$('g3c15-recheck').addEventListener('click',recheckLiveCandidates);
$('run-inspection').addEventListener('click',()=>busyRun($('run-inspection'),async()=>{const result=await api('/api/inspect','POST',{profileId:state.selectedId,limit:Number($('inspection-limit').value)});$('inspect-summary').textContent=`조회 완료: ${result.count}건 · ${result.truncated?'상한 도달(일부 조회)':'현재 조회 종료'} · 실행 ID: ${result.runId}`;showIssues(result.issues);notify(`Jira 읽기 전용 조회 완료 · ${result.count}건. 변경 요청은 수행되지 않았습니다.`);}));
$('refresh-history').addEventListener('click',loadHistory);
$('dry-refresh').addEventListener('click',loadRuns);
document.querySelectorAll('[data-dry-view-button]').forEach(b=>b.addEventListener('click',()=>showDryView(b.dataset.dryViewButton)));
$('eval-filter').addEventListener('change',()=>{state.evalFilter=$('eval-filter').value;state.evalOffset=0;loadRunDetails();});
$('eval-search').addEventListener('input',applyEvaluationFilter);
$('detail-close').addEventListener('click',closeEvaluationDetail);
$('detail-backdrop').addEventListener('click',closeEvaluationDetail);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeEvaluationDetail();if(e.key==='Tab'&&!$('detail-drawer').hidden){e.preventDefault();$('detail-close').focus();}});
$('dry-eval-prev').addEventListener('click',()=>{state.evalOffset=Math.max(0,state.evalOffset-100);loadRunDetails();});
$('dry-eval-next').addEventListener('click',()=>{state.evalOffset+=100;loadRunDetails();});
$('dry-limit').addEventListener('change',()=>{const target=$('dry-scope-estimate-feedback');target.dataset.kind='idle';target.textContent='조회 상한이 변경됐습니다. 대상 건수를 다시 확인하세요.';});
$('dry-scope-estimate').addEventListener('click',()=>busyRun($('dry-scope-estimate'),async()=>{
 const target=$('dry-scope-estimate-feedback'),p=current();
 if(!p||p.sourceMode!=='JIRA')return;
 target.hidden=false;target.dataset.kind='pending';target.textContent='Jira 읽기 전용 예상 건수를 조회 중입니다…';
 try{
  const result=await api('/api/scope/estimate','POST',{profileId:p.id,issueLimit:Number($('dry-limit').value)});
  target.dataset.kind=result.capRisk?'warning':'success';
  target.textContent=`대상 예상 ${Number(result.count).toLocaleString('ko-KR')}건 (근사치) · 조회 상한 ${result.limit}건 · ${result.milestoneScoped?'마일스톤 ON: '+result.targetMilestone:'마일스톤 OFF'} · ${result.capRisk?'상한 도달 가능성: 범위를 줄인 뒤 새 Dry Run 생성 권장':'현재 기준 상한 미만'} · JQL: ${result.jql} · 실제 완전성은 Run 완료 후 확인해야 합니다.`;
 }catch(e){target.dataset.kind='error';target.textContent='예상 건수 확인 실패 · '+e.message+' · Jira 인증·JQL을 확인하세요.';}
}));
$('dry-create').addEventListener('click',async()=>{
 if(state.busy||state.runCreatePending||!current())return;
 const profileId=state.selectedId,previousRunId=state.selectedRunId,chosen=$('dry-rule-select').value;
 state.busy=true;state.runCreatePending=true;state.selectedRunId=null;state.evalOffset=0;state.dryViewMode='workflow';
 $('dry-create').textContent='준비 중…';syncDryActionControls();clearNotify();
 setDryCreateFeedback('Run을 생성하고 자동 평가를 시작합니다.','pending');
 let created=null;
 try{
  const data=await api('/api/runs','POST',{profileId,issueLimit:Number($('dry-limit').value),...(chosen==='__BASE__'?{baseRules:true}:chosen?{ruleDraftId:chosen}:{})});
  if(!data.run?.id)throw new Error('서버에서 실행 ID가 반환되지 않았습니다.');
  created=data.run;state.selectedRunId=created.id;
  await loadRuns();
  setDryCreateFeedback(`실행 시작 · ${created.id}`,'pending');
  await advanceSelected(true);
  await loadRuns();
  const finished=state.runs.find(r=>r.id===created.id);
  if(finished?.status==='SUCCESS'&&finished.stage==='COMPLETE'){
   setDryCreateFeedback('평가가 완료되었습니다. 변경 후보와 제외 사유를 확인하세요.','success');
  }else{
   setDryCreateFeedback('실행이 저장되었습니다. 필요하면 [이어서 실행]을 눌러 계속하세요.','warning');
  }
 }catch(e){
  if(created){
   state.selectedRunId=created.id;
   setDryCreateFeedback(`평가 중단 · ${e.message}. 생성된 Run은 유지됩니다. 오류를 확인한 뒤 이어서 진행할 수 있습니다.`,'error');
   await loadRuns().catch(()=>{});
  }else{
   state.selectedRunId=previousRunId;
   setDryCreateFeedback(`실행 생성 실패 · ${e.message}. 실행 이력을 확인한 뒤 다시 시도하세요.`,'error');
  }
 }finally{
  state.runCreatePending=false;state.busy=false;$('dry-create').textContent='Dry Run 실행';
  syncDryActionControls();
 }
});
$('dry-next').addEventListener('click',()=>busyRun($('dry-next'),()=>advanceSelected(false)));
$('dry-resume-all').addEventListener('click',()=>busyRun($('dry-resume-all'),()=>advanceSelected(true)));
$('dry-stop-auto').addEventListener('click',()=>{if(!state.autoRunning)return;state.stopRequested=true;$('dry-stop-auto').disabled=true;$('dry-progress').textContent+=' · 자동 진행 중지 요청됨. 현재 Jira 조회가 끝나면 중지합니다.';});
$('dry-cancel').addEventListener('click',()=>busyRun($('dry-cancel'),async()=>{
 if(!state.selectedRunId)return;const data=await api(`/api/runs/${state.selectedRunId}/cancel`,'POST',{});
 await loadRuns();notify(`선택 실행 상태: ${data.run.status}`);
}));

function addOption(parent,value,label){const opt=document.createElement('option');opt.value=value;opt.textContent=label;parent.append(opt);}
function setupRuleDesigner(){
 const preset=$('rule-preset'),action=$('rule-action');
 preset.replaceChildren();action.replaceChildren();
 addOption(preset,'','템플릿 사용 안 함');
 for(const p of state.ruleSchema.presets)addOption(preset,p.id,p.name);
 for(const r of state.rules)addOption(action,r.id,`${r.id} · ${r.name}`);
 resetDraft();
}
function resetDraft(){
 state.basicSavedSignature=null;
 state.editingRuleId=null;state.draftConditions=[];
 $('rule-preset').value='';$('rule-name').value='';$('rule-trigger').value='MANUAL';
 $('rule-match').value='ALL';$('rule-action').value='RULE-001';$('rule-delete').hidden=true;
 renderConditionRows();renderRulePreview();renderDraftList();
}
function setDraft(d){
 state.editingRuleId=d.id||null;
 $('rule-preset').value='';$('rule-name').value=d.name;
 $('rule-trigger').value=d.trigger;$('rule-match').value=d.match;$('rule-action').value=d.actionRuleId;
 state.draftConditions=d.conditions.map(c=>({...c}));$('rule-delete').hidden=!d.id;
 state.basicSavedSignature=d.id?JSON.stringify(draftFromForm()):null;
 renderConditionRows();renderRulePreview();renderDraftList();
}
function applyPreset(id){
 const p=state.ruleSchema.presets.find(x=>x.id===id);
 if(!p){resetDraft();return;}
 state.editingRuleId=null;state.basicSavedSignature=null;state.draftConditions=p.conditions.map(c=>({...c}));
 $('rule-name').value=p.name;$('rule-trigger').value='SCHEDULED';
 $('rule-match').value=p.match;$('rule-action').value=p.actionRuleId;$('rule-delete').hidden=true;
 renderConditionRows();renderRulePreview();renderDraftList();
}
function draftFromForm(){return {profileId:state.selectedId,name:$('rule-name').value.trim(),
 trigger:$('rule-trigger').value,match:$('rule-match').value,
 conditions:state.draftConditions.map(c=>({...c})),actionRuleId:$('rule-action').value};}
function renderConditionRows(){
 const root=$('rule-condition-rows');root.replaceChildren();
 if(!state.draftConditions.length){root.append(el('p','rule-empty','추가 조건이 없습니다. 기본 규칙의 내부 판단 조건만 적용합니다.'));return;}
 state.draftConditions.forEach((c,index)=>{
  const row=el('div','rule-condition-row');
  const field=el('select');field.setAttribute('aria-label',`${index+1}번째 조건 필드`);
  Object.entries(state.ruleSchema.fields).forEach(([value,label])=>addOption(field,value,label));field.value=c.field;
  const operator=el('select');operator.setAttribute('aria-label',`${index+1}번째 비교 방식`);
  state.ruleSchema.permitted[c.field].forEach(value=>addOption(operator,value,state.ruleSchema.operators[value]));
  if(!state.ruleSchema.permitted[c.field].includes(c.operator))c.operator=state.ruleSchema.permitted[c.field][0];
  operator.value=c.operator;
  const input=el('input');input.setAttribute('aria-label',`${index+1}번째 비교 값`);
  input.placeholder=c.field==='startDate'||c.field==='dueDate'?'YYYY-MM-DD':'비교할 값';input.value=c.value;
  input.hidden=['empty','notEmpty'].includes(c.operator);input.disabled=input.hidden;
  const remove=el('button','button','삭제');remove.type='button';remove.setAttribute('aria-label',`${index+1}번째 조건 삭제`);
  field.addEventListener('change',()=>{c.field=field.value;c.operator=state.ruleSchema.permitted[c.field][0];c.value='';renderConditionRows();renderRulePreview();});
  operator.addEventListener('change',()=>{c.operator=operator.value;if(['empty','notEmpty'].includes(c.operator))c.value='';renderConditionRows();renderRulePreview();});
  input.addEventListener('input',()=>{c.value=input.value;renderRulePreview();});
  remove.addEventListener('click',()=>{state.draftConditions.splice(index,1);renderConditionRows();renderRulePreview();});
  row.append(field,operator,input,remove);root.append(row);
 });
}
function renderRulePreview(){
 const d=draftFromForm(),ops=state.ruleSchema?.operators||{},fields=state.ruleSchema?.fields||{};
 const conditions=d.conditions.map(c=>`${fields[c.field]} ${ops[c.operator]}${['empty','notEmpty'].includes(c.operator)?'':` "${c.value||'(값 입력 필요)'}"`}`);
 const textValue=conditions.length?conditions.join(d.match==='ALL'?' 그리고 ':' 또는 '):'추가 제한 조건 없음';
 const action=state.rules.find(x=>x.id===d.actionRuleId);
 $('rule-preview').textContent=`실행 작업 · ${action?.name||d.actionRuleId}\n적용 대상 · ${textValue}\n실행 시점 · ${d.trigger==='SCHEDULED'?'예약 실행 (별도 설정 필요)':'수동 실행'}\n\n기본 룰의 실제 실행 내용은 유지됩니다.\n미리보기는 참고용이며 실제 후보는 Dry Run에서 확인합니다.\n로컬 초안 · Jira 변경 없음`;
}
async function loadRuleDrafts(){
 const p=current();state.ruleDrafts=[];state.baseRuleConditionsStatus=p?'loading':'unavailable';
 renderBaseRuleOverview();
 if(p){try{const data=await api('/api/rule-drafts?profileId='+encodeURIComponent(p.id));if(current()?.id!==p.id)return;state.ruleDrafts=data.drafts;state.baseRuleConditionsStatus='ready';}
 catch(e){if(current()?.id!==p.id)return;state.baseRuleConditionsStatus='error';notify(e.message,true);}}
 renderDraftList();
}
function renderDraftList(){
 const root=$('rule-draft-list');root.replaceChildren();
 if(!state.ruleDrafts.length){root.append(el('p','rule-empty','이 프로젝트에 저장된 규칙 초안이 없습니다.'));renderUnifiedDraftList();return;}
 for(const d of state.ruleDrafts){
  const item=el('button','rule-draft-item'+(state.editingRuleId===d.id?' selected':''));item.type='button';
  const content=el('span','rule-draft-content');content.append(el('strong','',d.name),el('small','',`${d.trigger==='SCHEDULED'?'예약':'수동'} · ${d.actionRuleId} · 조건 ${d.conditions.length}개 · ${format(d.updatedAt)}`));
  item.append(content,el('span','draft-status','초안'));item.addEventListener('click',()=>setDraft(d));root.append(item);
 }
 renderUnifiedDraftList();
}
$('uxr5-open-rule-settings').addEventListener('click',()=>selectTab('config'));
/** UX-R5-B: project-scoped, explicit-save staging. No Jira requests. */
function renderBaseRulePendingControls(){
 const area=$('uxr5b-pending'),title=$('uxr5b-pending-title');if(!area)return;
 const p=current(),pending=state.baseRulePending;
 const changed=p&&pending?.profileId===p.id&&
   JSON.stringify([...pending.enabledRules].sort())!==JSON.stringify([...pending.originalRules].sort());
 area.hidden=!changed;
 if(changed)title.textContent=`저장되지 않은 활성 상태 변경 · ${state.rules.filter(r=>pending.enabledRules.includes(r.id)!==pending.originalRules.includes(r.id)).length}개 룰`;
}
function clearBaseRulePending(){state.baseRulePending=null;renderBaseRuleOverview();}
function confirmDiscardBaseRulePending(){
 const p=current(),pending=state.baseRulePending;
 if(!pending||pending.profileId!==p?.id)return true;
 if(JSON.stringify([...pending.enabledRules].sort())===JSON.stringify([...pending.originalRules].sort())){clearBaseRulePending();return true;}
 if(!confirm('기본 룰 ON/OFF 변경사항이 아직 저장되지 않았습니다. 변경을 취소하고 이동하시겠습니까?'))return false;
 clearBaseRulePending();return true;
}
function stageBaseRuleEnabled(ruleId,enabled){
 const p=current();if(!p||p.sourceMode==='DEMO'||state.busy||!Array.isArray(p.enabledRules)||!state.rules.some(r=>r.id===ruleId))return;
 if(!state.baseRulePending||state.baseRulePending.profileId!==p.id){
  state.baseRulePending={profileId:p.id,updatedAt:p.updatedAt,originalRules:[...p.enabledRules],enabledRules:[...p.enabledRules]};
 }
 const list=new Set(state.baseRulePending.enabledRules);
 if(enabled)list.add(ruleId);else list.delete(ruleId);
 state.baseRulePending.enabledRules=state.rules.filter(r=>list.has(r.id)).map(r=>r.id);
 renderBaseRuleOverview();
 const focus=$('uxr5-base-list')?.querySelector(`input[data-rule-id="${ruleId}"]`);focus?.focus({preventScroll:true});
}
function openBaseRuleCondition(ruleId){
 const p=current(),rule=state.rules.find(r=>r.id===ruleId);
 if(!p||!rule)return;
 if(state.baseRuleConditionsStatus!=='ready'){notify('현재 조건을 확인한 후 편집할 수 있습니다.',true);return;}
 if(!confirmDiscardBaseRulePending()||!confirmLeaveAutomationEditor())return;
 const draft=state.ruleDrafts.find(d=>d.profileId===p.id&&d.actionRuleId===ruleId);
 if(draft){openExistingDraft('conditions',draft);return;}
 resetDraft();state.editorOrigin='new';$('rule-action').value=rule.id;
 $('rule-name').value=rule.name+' · 적용 조건';renderRulePreview();
 openAutomationEditor('conditions');
}
function prepareBaseRuleDryRun(){
 const p=current();if(!p||state.busy||state.runCreatePending)return;
 if(!confirmDiscardBaseRulePending())return;
 state.dryRulePreference='__BASE__';selectTab('dryrun');
 if(state.activeTab!=='dryrun')return;
 prepareNewDryRun();
 setDryCreateFeedback('현재 프로젝트의 활성 기본 룰을 선택했습니다. 조회 조건을 확인한 뒤 Dry Run 실행을 직접 선택하세요.','warning');
}
$('uxr5b-cancel').addEventListener('click',()=>{clearBaseRulePending();$('uxr5b-feedback').hidden=true;});
$('uxr5b-save').addEventListener('click',()=>busyRun($('uxr5b-save'),async()=>{
 const p=current(),pending=state.baseRulePending;
 if(!p||!pending||pending.profileId!==p.id||p.sourceMode==='DEMO')throw new Error('저장 가능한 프로젝트의 변경사항이 없습니다.');
 if(!confirm(`${p.projectKey} 프로젝트의 기본 룰 활성 상태를 저장하시겠습니까?\n\n변경 규칙 ${state.rules.filter(r=>pending.enabledRules.includes(r.id)!==pending.originalRules.includes(r.id)).map(r=>r.id).join(', ')}\n\n다음 Dry Run에만 적용되며 Jira 일감은 변경되지 않습니다.`))return;
 const feedback=$('uxr5b-feedback');feedback.hidden=false;feedback.textContent='활성 상태를 저장하고 있습니다…';
 try{
  const result=await api(`/api/profiles/${p.id}/enabled-rules`,'PATCH',{enabledRules:pending.enabledRules,expectedUpdatedAt:pending.updatedAt});
  if(current()?.id!==p.id)return;
  state.baseRulePending=null;
  state.profiles=state.profiles.map(item=>item.id===p.id?result.profile:item);
  fillForm(current());renderBaseRuleOverview();
  feedback.textContent='저장 완료 · 프로젝트의 다음 Dry Run 대상에 반영됩니다. Jira 변경 없음.';
 }catch(error){feedback.textContent='저장 실패 · '+error.message;throw error;}
}));

$('rule-new').addEventListener('click',()=>{if(confirmLeaveAutomationEditor()){resetDraft();state.editorOrigin='new';updateAutomationEditorHeading();}});
$('rule-preset').addEventListener('change',()=>{if(!confirmLeaveAutomationEditor()){$('rule-preset').value='';return;}applyPreset($('rule-preset').value);});
$('rule-condition-add').addEventListener('click',()=>{
 if(state.draftConditions.length>=8){notify('조건은 최대 8개까지 추가할 수 있습니다.',true);return;}
 state.draftConditions.push({field:'status',operator:'is',value:''});renderConditionRows();renderRulePreview();
});
for(const id of ['rule-name','rule-trigger','rule-match','rule-action'])$(id).addEventListener('input',renderRulePreview);
$('rule-preview-button').addEventListener('click',()=>busyRun($('rule-preview-button'),async()=>{
 if(!current())throw new Error('프로젝트를 먼저 선택하세요.');
 const data=await api('/api/rule-drafts/preview','POST',draftFromForm());
 $('rule-preview').textContent=data.preview+(data.demoResult?`\n샘플 조건 일치: ${data.demoResult.matchCount}/${data.demoResult.sampleCount}건 · ${data.demoResult.issueKeys.join(', ')}`:'')+'\n\n초안 미리보기이며 실제 Jira 실행은 차단됩니다.';
 notify('읽기 전용 조건 미리보기 완료 · 초안을 저장하면 기본 RULE의 최신 조건에 반영될 수 있습니다. Jira 변경은 수행하지 않았습니다.');
}));
$('rule-save').addEventListener('click',()=>busyRun($('rule-save'),async()=>{
 if(!current())throw new Error('프로젝트를 먼저 선택하세요.');
 const draft=draftFromForm();
 const impact=`기본 룰 ${draft.actionRuleId}의 최신 적용 조건이 변경될 수 있습니다.\n\n대상 프로젝트: ${current().projectKey}\n조건: ${draft.conditions.length}개 / ${draft.match==='ALL'?'모두 만족':'하나 이상 만족'}\n\n로컬 초안만 저장하며 Jira 일감은 변경하지 않습니다.\n계속 저장하시겠습니까?`;
 if(!confirm(impact))return;
 const id=state.editingRuleId,data=await api(id?'/api/rule-drafts/'+id:'/api/rule-drafts',id?'PUT':'POST',draft);
 state.editingRuleId=data.draft.id;state.editorOrigin='edit';state.basicSavedSignature=JSON.stringify(draftFromForm());$('rule-delete').hidden=false;await loadRuleDrafts();updateAutomationEditorHeading();showUxr2Handoff('conditions',data.draft);
 notify('기본 RULE 조건 초안이 로컬에 저장됐습니다. 이 RULE의 최신 적용 조건에 반영될 수 있으나 Jira 일감은 변경되지 않았습니다.');
}));
$('rule-delete').addEventListener('click',()=>busyRun($('rule-delete'),async()=>{
 if(!state.editingRuleId)return;
 if(!confirm('이 규칙 초안을 삭제하시겠습니까?'))return;
 await api('/api/rule-drafts/'+state.editingRuleId,'DELETE',{});resetDraft();await loadRuleDrafts();hideUxr2Handoff();notify('규칙 초안을 삭제했습니다.');
}));

initialize();

// G2 v1.2.0 independent New Rule Composer. All draft-only; NO Jira mutation endpoint.
/* G3-C16F: read-only advisory discovery. Never persist, authorize or mutate drafts. */
function resetComposerIssueCapability(){
 state.issueCapabilityRequest++;state.composerIssueCapabilities=null;
 const status=$('composer-issue-status'),detail=$('composer-issue-details');
 if(status)status.textContent='일감을 입력하면 편집 필드와 가능한 상태 전환을 조회합니다.';
 if($('composer-issue-check'))$('composer-issue-check').disabled=false;
 if(detail){detail.replaceChildren();detail.hidden=true;}
}
function renderComposerIssueCapabilities(){
 const caps=state.composerIssueCapabilities,root=$('composer-issue-details'),status=$('composer-issue-status');
 root.replaceChildren();if(!caps){root.hidden=true;return;}
 const ok=caps.actions.filter(x=>x.state==='CANDIDATE').length;
 status.textContent=`${caps.issueKey} · 일감별 판정 완료 · 후보 ${ok}종 · 참고용`;root.hidden=false;
 const fold=el('details','composer-capability-fold'),title=el('summary','',`조회 결과 · ${caps.issueKey} · 작업별 판정과 전환 경로`),list=el('div','composer-capability-list');
 for(const a of caps.actions){
  const meta=state.composerSchema?.actions.find(x=>x.type===a.type);
  const category=state.composerSchema?.categories.find(x=>x.id===a.category)?.label||a.category;
  const item=el('div','composer-capability-item');item.append(el('span','',`${category} · ${meta?.label||a.label}`),el('strong','composer-capability-tag '+a.state.toLowerCase(),a.state==='CANDIDATE'?'지원 후보':a.state==='UNKNOWN'?'확인 필요':'미지원'));item.title=a.reason;list.append(item);
 }
 fold.append(title,list);
 const trans=el('p','composer-capability-note',caps.transitions.length?'가능한 전환: '+caps.transitions.map(t=>t.targetStatus+(t.requiredFields.length?` (필수 입력: ${t.requiredFields.join(', ')})`:'' )).join(' · '):'가능한 상태 전환 없음');
 fold.append(trans,el('p','composer-capability-note',caps.note));fold.open=true;root.append(fold);
 // H6: show exact evidence returned by the existing two-GET request; no extra call or write.
 const evidence=caps.acceptance;
 if(evidence){
  const proof=el('details','composer-capability-fold');
  proof.append(el('summary','',`READ-ONLY 편집 근거 · 필드 ${evidence.completeness.presentFields}/${evidence.completeness.requestedFields}개 표시`));
  const note=el('p','composer-capability-note',`서버에서 실제 editmeta 필드·연산·필수 여부를 확인했습니다. 미제공 값은 미확정이며, 실행 가능 확정은 아닙니다.`);
  proof.append(note);
  const fieldList=el('div','composer-capability-list');
  for(const f of evidence.fields){
   const ops=f.operationsKnown?(f.operations.length?f.operations.join(', '):'연산 없음'):'연산 미확인';
   const req=f.required===null?'필수 여부 미확인':f.required?'필수':'선택';
   const schema=f.schemaType||'스키마 미확인';
   const status=f.editmetaPresent?`${ops} · ${req} · ${schema}`:'editmeta에 없음';
   const entry=el('div','composer-capability-item');
   entry.append(el('span','',`${f.label} (${f.fieldId})`),el('small','',status));fieldList.append(entry);
  }
  proof.append(fieldList);
  const component=evidence.fields.find(x=>x.fieldId==='components');
  if(component?.allowedValuesKnown){
    const probes=component.componentProbes?.map(x=>`${x.name}: ${x.matches===1?x.componentId:x.matches===0?'허용값 없음':'중복'}`).join(' · ')||'';
    proof.append(el('p','composer-capability-note',`컴포넌트 허용값 ${component.allowedValuesCount}개 · ${probes}`));
  }
  proof.append(el('p','composer-capability-note',`전환 ${evidence.transitions.length}건 · `+evidence.transitions.map(t=>`${t.targetStatus} (${!t.fieldsComplete?'필드 미확인':t.requiredFields.length?'필수 '+t.requiredFields.join(', '):'공개된 필수 입력 없음'})`).join(' / ')));
  proof.append(el('p','composer-capability-note',evidence.note));
  root.append(proof);
 }
}
async function loadComposerIssueCapabilities(){
 const p=current();if(!p)return;
 const key=$('composer-issue-key').value.trim().toUpperCase();
 resetComposerIssueCapability();const req=++state.issueCapabilityRequest;
 const status=$('composer-issue-status');
 if(!key){status.textContent='조회할 일감 키를 입력하세요.';return;}
 if(!/^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/.test(key)||key.split('-')[0]!==p.projectKey.toUpperCase()){
  status.textContent=`${p.projectKey} 프로젝트의 일감 키를 입력하세요.`;return;
 }
 const btn=$('composer-issue-check');btn.disabled=true;status.textContent=`${key} · Jira 읽기 전용 확인 중…`;
 try{
  const result=await api('/api/composed-rules/issue-capabilities?profileId='+encodeURIComponent(p.id)+'&issueKey='+encodeURIComponent(key));
  if(req!==state.issueCapabilityRequest||state.selectedId!==p.id||$('composer-issue-key').value.trim().toUpperCase()!==key)return;
  state.composerIssueCapabilities=result;renderComposerIssueCapabilities();renderComposerActions();
 }catch(e){if(req===state.issueCapabilityRequest)status.textContent=`일감별 조회 실패: ${e.message}`;}
 finally{if(req===state.issueCapabilityRequest)btn.disabled=false;}
}
$('composer-issue-check').addEventListener('click',loadComposerIssueCapabilities);
$('composer-issue-key').addEventListener('input',()=>{resetComposerIssueCapability();renderComposerActions();});
$('composer-issue-key').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();loadComposerIssueCapabilities();}});
function resetComposerCapability(){
 resetComposerIssueCapability();if($('composer-issue-key'))$('composer-issue-key').value='';
 state.capabilityRequest+=1;state.composerCapabilities=null;
 const summary=$('composer-capability-summary'),details=$('composer-capability-details');
 if(summary)summary.textContent='프로젝트별 지원 여부 확인 전';
 if(details){details.hidden=true;details.replaceChildren();}
}
function renderComposerCapabilities(){
 const caps=state.composerCapabilities,summary=$('composer-capability-summary'),details=$('composer-capability-details');
 if(!caps){summary.textContent='프로젝트별 지원 여부 확인 전';details.hidden=true;return;}
 const available=caps.actions.filter(a=>a.state==='CANDIDATE').length;
 const unknown=caps.actions.filter(a=>a.state==='UNKNOWN').length;
 const unavailable=caps.actions.filter(a=>a.state==='UNAVAILABLE').length;
 summary.textContent=(caps.source==='DEMO_FIXTURE'?'DEMO 샘플 기준':'Jira 읽기 전용 메타데이터 기준')+` · 지원 후보 ${available}종 · 확인 필요 ${unknown}종 · 미지원 ${unavailable}종`;
 details.replaceChildren();
 const fold=el('details','composer-capability-fold'),title=el('summary','',`12개 실행 작업 상세 판정 보기 · ${caps.projectKey}`),list=el('div','composer-capability-list');
 fold.append(title);
 for(const action of caps.actions){
  const label=state.composerSchema?.actions.find(x=>x.type===action.type);
  const category=state.composerSchema?.categories.find(x=>x.id===action.category)?.label||action.category;
  const textLabel=`${category} · ${label?.label||action.label}`;
  const row=el('div','composer-capability-item');
  const name=el('span','',textLabel),result=el('strong','composer-capability-tag '+action.state.toLowerCase(),action.state==='CANDIDATE'?'지원 후보':action.state==='UNKNOWN'?'확인 필요':'미지원');
  result.title=action.reason;
  row.append(name,result);list.append(row);
 }
 fold.append(list,el('p','composer-capability-note',caps.note));details.append(fold);details.hidden=false;
}
async function loadComposerCapabilities(force=false){
 const p=current();if(!p)return;
 if(!force && state.composerCapabilities?.profileId===p.id)return;
 const req=++state.capabilityRequest;
 const summary=$('composer-capability-summary');summary.textContent=`${p.projectKey} · 지원 여부 조회 중 (Jira 읽기 전용)`;
 try{
  const result=await api('/api/composed-rules/capabilities?profileId='+encodeURIComponent(p.id));
  if(req!==state.capabilityRequest||state.selectedId!==p.id)return;
  state.composerCapabilities=result;renderComposerCapabilities();renderComposerActions();
 }catch(e){
  if(req!==state.capabilityRequest||state.selectedId!==p.id)return;
  state.composerCapabilities=null;$('composer-capability-details').hidden=true;
  summary.textContent='지원 여부 조회 불가 · '+e.message+' · 초안 작성은 계속 가능합니다.';
 }
}
$('composer-capability-refresh').addEventListener('click',()=>loadComposerCapabilities(true));
function resetComposer(){
 state.composerSavedSignature=null;
 state.editingComposerId=null;state.composerConditions=[];state.composerActions=[{type:'ADD_LABEL',value:''}];
 $('composer-name').value='';$('composer-trigger').value='MANUAL';$('composer-match').value='ALL';$('composer-delete').hidden=true;
 clearComposerResults();renderComposerConditions();renderComposerActions();renderComposerPreview();renderComposerDraftList();
}
function setComposerSaveFeedback(message,kind='idle'){
 const feedback=$('composer-save-feedback');feedback.dataset.kind=kind;feedback.hidden=kind==='idle';feedback.textContent=message;
}
function setComposerValidation(message,kind='idle'){
 const feedback=$('composer-validation-feedback');
 feedback.dataset.kind=kind;
 feedback.hidden=kind==='idle';
 feedback.textContent=message;
 state.composerValidationPending=kind==='pending';
 renderComposerFlow();
}
function clearComposerResults(){
 setComposerSaveFeedback('');
 leaveComposerReviewScreen();
 state.composerPreviewRevision+=1;
 state.lastComposerPreviewRule=null;
 state.composerPreviewSignature=null;state.composerPreviewIsJira=false;state.composerAdvisorySignature=null;state.composerAdvisoryCount=0;state.composerExportSnapshot=null;state.composerReviewRows=null;state.composerReviewSelection.clear();state.composerReviewIsJira=false;
 $('composer-export-panel').hidden=true;$('composer-export-csv').hidden=true;$('composer-export-note').hidden=true;
 $('composer-review-controls').hidden=true;$('composer-review-filter').value='ALL';$('composer-review-query').value='';$('composer-review-count').textContent='';$('composer-review-active').hidden=true;$('composer-review-reset').disabled=true;$('composer-review-selection').hidden=true;$('composer-review-selection-count').textContent='검토 대상 0건';$('composer-review-selection-export').disabled=true;$('composer-review-selection-export').textContent='선택 결과 CSV · 0건';
 $('composer-result-jump').hidden=true;$('composer-result-jump').textContent='미리보기 결과 보기';
 const advisory=$('composer-issue-advisory');if(advisory)advisory.hidden=true;
 if($('composer-advisory-results'))$('composer-advisory-results').replaceChildren();
 if($('composer-advisory-status'))$('composer-advisory-status').textContent='미확인 · 버튼을 눌러 조회하세요.';
 setComposerValidation('');
 $('composer-sample-summary').textContent='서버 검증을 실행하면 DEMO 샘플 또는 Jira 조회 일감(최대 250건)의 예상 변경값이 표시됩니다.';
 $('composer-preview-metrics').replaceChildren();$('composer-preview-metrics').hidden=true;
 $('composer-preview-coverage').hidden=true;$('composer-preview-coverage').textContent='';
 const root=$('composer-sample-rows');root.replaceChildren();const tr=el('tr');const td=el('td','empty-cell','샘플 미리보기가 없습니다.');td.colSpan=5;tr.append(td);root.append(tr);
}
function exampleComposer(){
 state.editorOrigin='new';
 const choices={
  'done-label':{name:'완료 일감 검수 표시',conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'ADD_LABEL',value:'review_done'},{type:'SET_FIELD',field:'priority',value:'High'}]},
  'label-cleanup':{name:'완료 일감 임시 라벨 제거',conditions:[{field:'status',operator:'is',value:'완료'}],actions:[{type:'REMOVE_LABEL',value:'temporary'}]},
  'due-shift':{name:'기한 7일 연장',conditions:[{field:'dueDate',operator:'notEmpty',value:''}],actions:[{type:'SHIFT_DATE',field:'dueDate',offsetDays:7}]},
  'component-add':{name:'Task 컴포넌트 보강',conditions:[{field:'issueType',operator:'is',value:'Task'}],actions:[{type:'ADD_COMPONENT',value:'UI'}]}
 };
 const chosen=choices[$('composer-template').value]||choices['done-label'];
 state.editingComposerId=null;state.composerSavedSignature=null;$('composer-delete').hidden=true;$('composer-name').value=chosen.name;
 $('composer-trigger').value='MANUAL';$('composer-match').value='ALL';
 state.composerConditions=chosen.conditions.map(x=>({...x}));state.composerActions=chosen.actions.map(x=>({...x}));
 clearComposerResults();renderComposerConditions();renderComposerActions();renderComposerPreview();renderComposerDraftList();
}
function draftComposer(){return {profileId:state.selectedId,name:$('composer-name').value.trim(),trigger:$('composer-trigger').value,
  match:$('composer-match').value,conditions:state.composerConditions.map(x=>({...x})),actions:state.composerActions.map(x=>({...x}))};}
function renderComposerConditions(){
 const root=$('composer-condition-rows');root.replaceChildren();
 if(!state.composerConditions.length){root.append(el('p','rule-empty','조건을 추가하지 않으면 모든 대상 일감에 적용합니다.'));return;}
 state.composerConditions.forEach((c,i)=>{
  const row=el('div','rule-condition-row'),field=el('select'),op=el('select'),value=el('input');
  Object.entries(state.composerSchema.fields).forEach(([k,label])=>addOption(field,k,label));field.value=c.field;
  state.composerSchema.permitted[c.field].forEach(k=>addOption(op,k,state.composerSchema.operators[k]));
  if(!state.composerSchema.permitted[c.field].includes(c.operator))c.operator=state.composerSchema.permitted[c.field][0];op.value=c.operator;
  value.value=c.value||'';value.hidden=['empty','notEmpty'].includes(c.operator);value.disabled=value.hidden;value.placeholder=['startDate','dueDate'].includes(c.field)?'YYYY-MM-DD':'비교할 값';
  const remove=el('button','button','삭제');remove.type='button';
  field.addEventListener('change',()=>{c.field=field.value;c.operator=state.composerSchema.permitted[c.field][0];c.value='';renderComposerConditions();renderComposerPreview();});
  op.addEventListener('change',()=>{c.operator=op.value;if(['empty','notEmpty'].includes(c.operator))c.value='';renderComposerConditions();renderComposerPreview();});
  value.addEventListener('input',()=>{c.value=value.value;renderComposerPreview();});
  remove.addEventListener('click',()=>{state.composerConditions.splice(i,1);renderComposerConditions();renderComposerPreview();});
  row.append(field,op,value,remove);root.append(row);
 });
}
function newAction(type){
 const defaults={SET_FIELD:{field:'priority',value:''},CLEAR_FIELD:{field:'assignee'},COPY_FIELD:{field:'dueDate',fromField:'startDate'},
  DATE_OFFSET:{field:'dueDate',offsetDays:0},SHIFT_DATE:{field:'dueDate',offsetDays:0}};
 return {type,...(defaults[type]||{value:''})};
}
function composerActionMeta(type){return state.composerSchema.actions.find(x=>x.type===type)||state.composerSchema.actions[0];}
function composerFieldLabel(field){return (state.composerSchema.actions.find(x=>x.type==='SET_FIELD')?.fields||{})[field]||state.composerSchema.fields[field]||field;}
function composerActionSummary(a){
 const target=composerFieldLabel(a.field);
 if(a.type==='SET_FIELD')return `${target} → ${a.value||'(입력 필요)'}`;
 if(a.type==='CLEAR_FIELD')return `${target} 값 비우기`;
 if(a.type==='COPY_FIELD')return `${target} ← ${composerFieldLabel(a.fromField)}`;
 if(a.type==='DATE_OFFSET')return `${target} → 오늘 ${a.offsetDays>=0?'+':''}${a.offsetDays}일`;
 if(a.type==='SHIFT_DATE')return `${target} → 기존 날짜 ${a.offsetDays>=0?'+':''}${a.offsetDays}일`;
 if(a.type==='TRANSITION_STATUS')return `상태 전환 → ${a.value||'(입력 필요)'}`;
 const meta=composerActionMeta(a.type);
 return `${state.composerSchema.categories.find(x=>x.id===meta.category)?.label||''} ${meta.label} · ${a.value||'(입력 필요)'}`;
}
function renderComposerActions(){
 const root=$('composer-action-rows');root.replaceChildren();
 state.composerActions.forEach((a,i)=>{
  const row=el('div','composer-action composer-action-catalog');
  const meta=composerActionMeta(a.type);
  // G3-C16E-H1: all 12 actions are directly selectable, grouped only for readability.
  const typePicker=el('select');typePicker.className='composer-action-type';
  typePicker.setAttribute('aria-label',`작업 ${i+1} 실행 작업 · 전체 ${state.composerSchema.actions.length}종`);
  state.composerSchema.categories.forEach(c=>{
   const matches=state.composerSchema.actions.filter(x=>x.category===c.id);
   if(!matches.length)return;
   const group=document.createElement('optgroup');group.label=`${c.label} (${matches.length}종)`;
   matches.forEach(m=>{
    const cap=state.composerCapabilities?.actions.find(x=>x.type===m.type);
    const status=cap?.state==='UNAVAILABLE'?' · 미지원':cap?.state==='UNKNOWN'?' · 확인 필요':'';
    addOption(group,m.type,`${c.label} · ${m.label}${status}`);
   });
   typePicker.append(group);
  });
  typePicker.value=a.type;
  typePicker.addEventListener('change',()=>{
   state.composerActions[i]=newAction(typePicker.value);
   renderComposerActions();renderComposerPreview();
  });row.append(typePicker);
  const target=el('select');target.setAttribute('aria-label',`작업 ${i+1} 대상 필드`);
  const fieldOptions=Object.entries(meta.fields||{});
  if(fieldOptions.length){
   fieldOptions.forEach(([k,v])=>addOption(target,k,v));
   if(!fieldOptions.some(([k])=>k===a.field))a.field=fieldOptions[0][0];
   target.value=a.field;
   target.addEventListener('change',()=>{
    a.field=target.value;
    if(a.type==='COPY_FIELD'){
     a.fromField=['startDate','dueDate'].includes(a.field)?(a.field==='startDate'?'dueDate':'startDate'):(a.field==='priority'?'assignee':'priority');
    }
    renderComposerActions();renderComposerPreview();
   });row.append(target);
  }else{row.append(el('span','rule-hint',meta.category==='LABEL'?'Jira Labels 필드':meta.category==='COMPONENT'?'Jira Components 필드':'일감 상태'));}
  let val;
  if(a.type==='COPY_FIELD'){
   val=el('select');
   const sourceOptions=Object.entries(meta.fields).filter(([k])=>k!==a.field&&(['startDate','dueDate'].includes(a.field)?['startDate','dueDate'].includes(k):!['startDate','dueDate'].includes(k)));
   sourceOptions.forEach(([k,v])=>addOption(val,k,`${v}에서 복사`));
   if(!sourceOptions.some(([k])=>k===a.fromField))a.fromField=sourceOptions[0]?.[0]||'';
   val.value=a.fromField;val.addEventListener('change',()=>{a.fromField=val.value;renderComposerPreview();});
  }else if(a.type==='CLEAR_FIELD'){
   val=el('span','rule-hint','지정한 필드를 비웁니다.');
  }else{
   val=el('input');
   if(['DATE_OFFSET','SHIFT_DATE'].includes(a.type)){
    val.type='number';val.min='-365';val.max='365';val.step='1';val.value=a.offsetDays??0;
    val.placeholder='± 일수';val.addEventListener('input',()=>{a.offsetDays=val.value===''?null:Number(val.value);renderComposerPreview();});
   }else{
    val.value=a.value||'';
    val.placeholder=meta.category==='LABEL'?'라벨 이름':meta.category==='COMPONENT'?'컴포넌트 이름':a.type==='TRANSITION_STATUS'?'목표 상태':
     ['dueDate','startDate'].includes(a.field)?'YYYY-MM-DD':'새로운 값';
    val.addEventListener('input',()=>{a.value=val.value;renderComposerPreview();});
    if(a.type==='TRANSITION_STATUS')val.addEventListener('change',renderComposerActions);
   }
  }
  val.setAttribute('aria-label',`작업 ${i+1} 값`);row.append(val);
  const remove=el('button','button','삭제');remove.type='button';remove.setAttribute('aria-label',`작업 ${i+1} 삭제`);
  remove.addEventListener('click',()=>{state.composerActions.splice(i,1);renderComposerActions();renderComposerPreview();});row.append(remove);
  const cap=state.composerCapabilities?.actions.find(x=>x.type===a.type);
  const capabilityHint=cap?` · 프로젝트 판정: ${cap.state==='CANDIDATE'?'지원 후보':cap.state==='UNKNOWN'?'확인 필요':'미지원'} (${cap.reason})`:'';
  let issueHint='';
  const specific=state.composerIssueCapabilities;
  if(specific){
   const entry=specific.actions.find(x=>x.type===a.type);
   if(entry){
    let status=entry.state;let reason=entry.reason;
    if(a.field&&entry.fieldStates&&entry.fieldStates[a.field]){
      status=entry.fieldStates[a.field];reason=`대상 필드 ${composerFieldLabel(a.field)}: ${status==='CANDIDATE'?'editmeta에서 확인됨':'편집 목록에 없음'}`;
      if(a.type==='COPY_FIELD'&&status==='CANDIDATE'){status='UNKNOWN';reason+=' · 원본 필드 검증 필요';}
    }
    if(a.type==='TRANSITION_STATUS'&&a.value?.trim()){
      const matched=specific.transitions.filter(t=>t.targetStatus.toLocaleLowerCase()===a.value.trim().toLocaleLowerCase());
      status=matched.some(t=>t.state==='CANDIDATE')?'CANDIDATE':matched.length?'UNKNOWN':'UNAVAILABLE';
      reason=!matched.length?'현재 가능한 전환에 목표 상태 없음':matched.some(t=>t.state==='CANDIDATE')?'현재 가능한 전환 경로 존재 (실행 보장 아님)':'전환 화면의 필수 입력 항목 확인 필요';
    }
    issueHint=` · ${specific.issueKey}: ${status==='CANDIDATE'?'지원 후보':status==='UNKNOWN'?'확인 필요':'미지원'} (${reason})`;
   }
  }
  row.append(el('small','',meta.hint+capabilityHint+issueHint));root.append(row);
 });
}
function composerSignature(){return JSON.stringify(draftComposer());}
function renderComposerFlow(){
 const sig=composerSignature();
 const saved=state.composerSavedSignature===sig;
 const changed=state.composerSavedSignature!==null&&!saved;
 const preview=state.composerPreviewSignature===sig;
 const draft=$('composer-flow-draft');draft.dataset.state=saved?'done':changed?'changed':'idle';
 $('composer-flow-draft-text').textContent=saved?'현재 내용 저장됨':changed?'수정 내용 미저장':'초안 미저장';
 const validation=$('composer-flow-preview');validation.dataset.state=state.composerValidationPending?'pending':preview?'done':changed?'changed':'idle';
 $('composer-flow-preview-text').textContent=state.composerValidationPending?'Jira 변경 없이 검증 중':preview?'현재 내용 검증 완료':changed?'수정 후 재검증 필요':'미검증';
 const advisory=$('composer-flow-advisory');
 const checked=preview&&state.composerAdvisorySignature===sig;
 advisory.dataset.state=checked?'done':'idle';
 $('composer-flow-advisory-text').textContent=checked?`표본 ${state.composerAdvisoryCount}건 확인 · 실행 승인 아님`:preview&&!state.composerPreviewIsJira?'DEMO · 해당 없음':preview?'변경 예상 일감 선택 확인':'Jira 미리보기 후 확인';
 $('composer-result-jump').hidden=!preview;
 const available=preview&&state.composerExportSnapshot?.profileId===state.selectedId&&state.composerExportSnapshot?.signature===sig;
 $('composer-export-panel').hidden=!available;
 $('composer-export-csv').hidden=!available;
 $('composer-export-note').hidden=!available;
}
function renderComposerPreview(){
 // Editor changes invalidate the last DEMO preview and prior validation feedback.
 clearComposerResults();clearNotify();
 const d=draftComposer();
 const checks=d.conditions.map(c=>`${state.composerSchema.fields[c.field]} ${state.composerSchema.operators[c.operator]}${['empty','notEmpty'].includes(c.operator)?'':` ${c.value||'(입력 필요)'}`}`);
 const tasks=d.actions.map((a,i)=>`${i+1}. ${composerActionSummary(a)}`);
 renderComposerFlow();
 $('composer-preview').textContent=`실행 작업\n${tasks.join('\n')||'작업 추가 필요'}\n\n적용 대상 · ${checks.join(d.match==='ALL'?' 그리고 ':' 또는 ')||'조건 없이 전체 일감'}\n실행 시점 · ${d.trigger==='MANUAL'?'수동 실행':'예약 실행 (별도 설정 필요)'}\n\n서버 검증 시 DEMO 또는 Jira 읽기 전용(최대 250건)으로 예상 변경값을 확인합니다.\n로컬 초안 · Jira 변경 없음`;
}
async function loadComposerDrafts(){
 const p=current();state.composerDrafts=[];state.composerDraftsStatus=p?'loading':'unavailable';
 if(p){try{const data=await api('/api/composed-rules?profileId='+encodeURIComponent(p.id));if(current()?.id!==p.id)return;state.composerDrafts=data.drafts;state.composerDraftsStatus='ready';}catch(e){if(current()?.id!==p.id)return;state.composerDraftsStatus='error';notify(e.message,true);}}
 renderComposerDraftList();
}
function setComposerDraft(d){
 state.editingComposerId=d.id;$('composer-name').value=d.name;$('composer-trigger').value=d.trigger;$('composer-match').value=d.match;
 state.composerConditions=d.conditions.map(x=>({...x}));state.composerActions=d.actions.map(x=>({...x}));$('composer-delete').hidden=!d.id;
 state.composerSavedSignature=composerSignature();
 clearComposerResults();renderComposerConditions();renderComposerActions();renderComposerPreview();renderComposerDraftList();
}
function renderComposerDraftList(){
 const root=$('composer-draft-list');root.replaceChildren();
 if(!state.composerDrafts.length){root.append(el('p','rule-empty','저장된 신규 룰 초안이 없습니다.'));renderUnifiedDraftList();return;}
 for(const d of state.composerDrafts){
  const item=el('button','rule-draft-item'+(state.editingComposerId===d.id?' selected':''));item.type='button';
  const c=el('span','rule-draft-content');c.append(el('strong','',d.name),el('small','',`조건 ${d.conditions.length}개 · 작업 ${d.actions.length}개 · ${format(d.updatedAt)}`));
  item.append(c,el('span','draft-status','DRAFT'));
  item.addEventListener('click',()=>setComposerDraft(d));
  root.append(item);
 }
 renderUnifiedDraftList();
}
function renderComposerSample(result){
 clearComposerResults();if(!result)return;
 const live=result.mode==='JIRA_READ_ONLY';
 const source=live?'Jira 읽기 전용':'DEMO 샘플';
 $('composer-issue-advisory').hidden=!(live&&result.changeIssueCount>0);
 $('composer-advisory-run').disabled=false;
 const exact=!live||result.scopeComplete===true;
 const totalLabel=exact?'건':'건 이상';
 const hidden=result.hiddenMatchCount??Math.max(0,result.matchCount-result.rows.length);
 $('composer-result-jump').textContent=`미리보기 결과 보기 · 변경 예상 ${result.changeIssueCount}${live&&!result.scopeComplete?'건 이상':'건'}`;
 const metrics=[
  ['조회 일감',`${result.sampleCount}건`],
  ['조건 일치',`${result.matchCount}${totalLabel}`],
  ['변경 예상',`${result.changeIssueCount}${totalLabel}`],
  ['현재값 변경 없음',`${result.unchangedIssueCount}${totalLabel}`]
 ];
 const container=$('composer-preview-metrics');container.replaceChildren();container.hidden=false;
 for(const [label,value] of metrics){
  const metric=el('div','composer-preview-metric');metric.append(el('span','',label),el('strong','',value));container.append(metric);
 }
 $('composer-sample-summary').textContent=`${source} · ${result.pageCount||1}페이지 · 상세 ${result.rows.length}건 표시${hidden?` / 조건 일치 ${hidden}건 상세 생략`:''} · 기준일 ${result.referenceDate} · 실제 Jira 변경 0건`;
 const coverage=$('composer-preview-coverage');coverage.hidden=false;
 coverage.dataset.kind=live&&result.partial?'warning':'idle';
 coverage.textContent=live&&result.partial
  ?`부분 조회: 최대 ${result.limit||250}건까지 확인했습니다. 위 일치·변경 예상·변경 없음 숫자는 조회된 범위만의 최소값이며, 전체 프로젝트의 건수가 아닙니다. 변경 예상 ${result.verificationRequiredCount}건은 모두 일감별 편집 권한·전환 가능 여부 확인이 필요합니다. 이 단계에서 검증 완료된 일감은 0건입니다.`
  :`${live?'현재 JQL 검색 범위를 마지막 페이지까지 조회했습니다.':'DEMO 샘플 범위의 결과입니다.'} 변경 예상 ${result.verificationRequiredCount}건은 일감별 편집 필드·권한·전환 가능 여부를 확인하지 않았습니다. 검증 완료 0건 · 실제 적용 0건.`;
 state.composerReviewRows=result.rows;state.composerReviewIsJira=live;
 $('composer-review-controls').hidden=!result.rows.length;$('composer-review-selection').hidden=!result.rows.length;
 renderComposerReviewTable();
}
/* G3-C16J: client-side review controls operate ONLY on the <=50 returned detail issues.
   They never alter the validated preview totals, CSV export snapshot, or Jira requests. */
function filterComposerReviewRows(rows,mode,query){
 const q=String(query||'').trim().toLocaleLowerCase('ko-KR');
 return (rows||[]).map(issue=>{
  const issueMatch=!!q&&[issue.issueKey,issue.summary].some(value=>String(value||'').toLocaleLowerCase('ko-KR').includes(q));
  const changes=(issue.changes||[]).filter(change=>{
   if(mode==='CHANGED'&&!change.changed)return false;
   if(mode==='UNCHANGED'&&change.changed)return false;
   return !q||issueMatch||[change.description,change.before,change.after].some(value=>String(value||'').toLocaleLowerCase('ko-KR').includes(q));
  });
  return {...issue,changes};
 }).filter(issue=>issue.changes.length>0);
}
/* G3-C16K: review-only selection is in-memory, scoped to the current validated
   preview's <=50 detailed issues. Not an execution candidate list or approval. */
function composerSelectedReviewRows(rows,keys){
 const chosen=new Set(keys||[]);
 return (rows||[]).slice(0,50).filter(issue=>chosen.has(issue.issueKey));
}
function renderComposerReviewSelectionUI(){
 const source=(state.composerReviewRows||[]).slice(0,50);
 const selected=composerSelectedReviewRows(source,state.composerReviewSelection);
 const visible=filterComposerReviewRows(source,$('composer-review-filter').value,$('composer-review-query').value);
 const selectedKeys=new Set(selected.map(issue=>issue.issueKey));
 const selectedVisible=visible.filter(issue=>selectedKeys.has(issue.issueKey)).length;
 const selectedOutside=selected.length-selectedVisible;
 $('composer-review-selection-count').textContent=`검토 선택 ${selected.length}/${source.length}건 · 현재 화면 ${selectedVisible}건${selectedOutside?` · 필터 밖 ${selectedOutside}건`:''} · 실행 승인 아님`;
 $('composer-review-selection').dataset.hasSelection=selected.length?'true':'false';
 $('composer-review-selection-export').disabled=!selected.length;
 $('composer-review-selection-export').textContent=selected.length?`선택 결과 CSV · ${selected.length}건`:'선택 결과 CSV · 0건';
 $('composer-review-selection-clear').disabled=!selected.length;
 const newVisible=visible.filter(issue=>!selectedKeys.has(issue.issueKey)).length;
 $('composer-review-select-visible').disabled=!newVisible;
 $('composer-review-select-visible').textContent=visible.length?newVisible?`현재 표시 ${visible.length}건 선택`:'현재 표시 모두 선택됨':'표시된 일감 없음';
}
function renderComposerReviewTable(){
 const source=state.composerReviewRows;
 const root=$('composer-sample-rows');root.replaceChildren();
 if(!source){const tr=el('tr');const td=el('td','empty-cell','샘플 미리보기가 없습니다.');td.colSpan=5;tr.append(td);root.append(tr);renderComposerReviewSelectionUI();return;}
 const mode=$('composer-review-filter').value;
 const query=$('composer-review-query').value;
 const shown=filterComposerReviewRows(source,mode,query);
 const actionCount=source.reduce((sum,issue)=>sum+(issue.changes||[]).length,0);
 const visibleCount=shown.reduce((sum,issue)=>sum+issue.changes.length,0);
 const filtered=mode!=='ALL'||query.trim().length>0;
 $('composer-review-controls').dataset.filtered=filtered?'true':'false';
 $('composer-review-active').hidden=!filtered;
 $('composer-review-reset').disabled=!filtered;
 $('composer-review-count').textContent=`${filtered?'필터 결과 · ':'상세 결과 · '}일감 ${shown.length}/${source.length}건 · 작업 ${visibleCount}/${actionCount}행`;
 if(!shown.length){
  const tr=el('tr');const td=el('td','empty-cell',source.length?'일치하는 상세 작업이 없습니다. 검색어를 변경하거나 필터 초기화를 눌러주세요.':'현재 조회된 상세 범위에 조건이 일치하는 일감이 없습니다.');td.colSpan=5;tr.append(td);root.append(tr);renderComposerReviewSelectionUI();return;
 }
 for(const issue of shown){
  for(const [i,c] of issue.changes.entries()){
   const tr=el('tr');const keyCell=el('td','');
   if(i===0){
    const pick=el('label','composer-review-pick');
    const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=state.composerReviewSelection.has(issue.issueKey);
    checkbox.setAttribute('aria-label',`${issue.issueKey} 검토 대상으로 선택`);
    checkbox.addEventListener('change',()=>{
     if(checkbox.checked)state.composerReviewSelection.add(issue.issueKey);
     else state.composerReviewSelection.delete(issue.issueKey);
     renderComposerReviewSelectionUI();
    });
    pick.append(checkbox,el('span','', '검토 선택'));
    keyCell.append(pick,el('strong','composer-preview-key',issue.issueKey),el('span','composer-preview-summary',issue.summary));
    if(state.composerReviewIsJira){
     const check=el('button','composer-preview-check','일감별 확인');check.type='button';
     check.setAttribute('aria-label',`${issue.issueKey} 편집 필드 및 상태 전환 확인`);
     check.addEventListener('click',()=>{
      leaveComposerReviewScreen();
      const input=$('composer-issue-key');input.value=issue.issueKey;
      loadComposerIssueCapabilities();
      input.closest('.composer-preflight-block')?.scrollIntoView({behavior:'smooth',block:'center'});
     });
     keyCell.append(check);
    }
   }else keyCell.append(el('span','composer-preview-repeat','↳'));
   tr.append(keyCell,el('td','',c.description),el('td','',c.before),el('td','',c.after));
   const judgement=el('td','composer-preview-judgement');
   judgement.append(el('strong',c.changed?'composer-preview-needs-check':'composer-preview-nochange',c.changed?'검증 필요':'변경 없음'));
   if(c.changed)judgement.append(el('small','',issue.verificationChecks?.join(' · ')||'일감별 편집 가능 여부 미검증'));
   tr.append(judgement);root.append(tr);
  }
 }
 renderComposerReviewSelectionUI();
}
$('composer-review-filter').addEventListener('change',renderComposerReviewTable);
$('composer-review-query').addEventListener('input',renderComposerReviewTable);
$('composer-review-reset').addEventListener('click',()=>{$('composer-review-filter').value='ALL';$('composer-review-query').value='';renderComposerReviewTable();});
$('composer-review-query').addEventListener('keydown',event=>{if(event.key==='Escape'&&event.currentTarget.value){event.preventDefault();event.currentTarget.value='';renderComposerReviewTable();}});
$('composer-review-select-visible').addEventListener('click',()=>{
 const visible=filterComposerReviewRows(state.composerReviewRows||[],$('composer-review-filter').value,$('composer-review-query').value);
 const keys=new Set((state.composerReviewRows||[]).slice(0,50).map(issue=>issue.issueKey));
 for(const issue of visible)if(keys.has(issue.issueKey))state.composerReviewSelection.add(issue.issueKey);
 renderComposerReviewTable();
});
$('composer-review-selection-clear').addEventListener('click',()=>{state.composerReviewSelection.clear();renderComposerReviewTable();});

/* G3-C16I: pure CSV formatter. Only already-displayed read-only preview data is exported.
   CSV is never sent to a server or persisted by JSA. Guard Excel formula evaluation. */
function composerCsvCell(value){
 let text=String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
 if(/^[=+\-@]/.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}
function buildComposerReviewCsv({projectKey,ruleName,result}){
 if(!result||!Array.isArray(result.rows))throw new Error('검증된 미리보기 결과가 없습니다.');
 const live=result.mode==='JIRA_READ_ONLY';
 const complete=!live||(result.scopeComplete===true&&result.partial===false);
 const details=result.rows.slice(0,50);
 const hidden=result.hiddenMatchCount??Math.max(0,result.matchCount-details.length);
 const rows=[
  ['JSA LOCAL DRY RUN','READ ONLY / NOT AN EXECUTION APPROVAL'],
  ['프로젝트',projectKey],['규칙 이름',ruleName],
  ['자료 구분',live?'Jira GET 읽기 전용':'DEMO 샘플'],
  ['기준일',result.referenceDate||''],
  ['조회 JQL',live?String(result.scopeJql||'조회 조건 확인 필요'):'DEMO 샘플 범위'],
  ['상세 출력 제한','최대 50개 일감'],
  ['조회 범위',complete?'조회 범위 완료':'부분 조회 / 전체 건수 미확정'],
  ['조회 일감',result.sampleCount],
  ['조건 일치',String(result.matchCount)+(complete?'':' 이상')],
  ['변경 예상',String(result.changeIssueCount)+(complete?'':' 이상')],
  ['현재값 변경 없음',String(result.unchangedIssueCount)+(complete?'':' 이상')],
  ['상세 일감',details.length],['상세 생략 일감',hidden],
  ['상세 작업 행',details.reduce((count,issue)=>count+(issue.changes||[]).length,0)],
  ['검증 완료 일감',0],['실제 Jira 변경',0],
  ['주의','상세는 미리보기 최대 50개 일감만 포함; 권한과 Workflow 실행 성공을 보장하지 않음'],
  [],['일감 키','일감 제목','실행 작업','기존 값','예상 값','판정']
 ];
 for(const issue of details){
  for(const change of (issue.changes||[])){
   rows.push([issue.issueKey,issue.summary,change.description,change.before,change.after,change.changed?'검증 필요':'변경 없음']);
  }
 }
 return '\uFEFF'+rows.map(row=>row.map(composerCsvCell).join(',')).join('\r\n')+'\r\n';
}
function buildComposerSelectedReviewCsv({projectKey,ruleName,result},selection){
 if(!result||!Array.isArray(result.rows))throw new Error('검증된 미리보기 결과가 없습니다.');
 const details=composerSelectedReviewRows(result.rows,selection);
 if(!details.length)throw new Error('검토할 일감을 먼저 선택하세요.');
 const live=result.mode==='JIRA_READ_ONLY';
 const complete=!live||(result.scopeComplete===true&&result.partial===false);
 const rows=[
  ['JSA LOCAL REVIEW SELECTION','READ ONLY / NOT AN EXECUTION APPROVAL'],
  ['자료 구분','선택된 상세 일감만 / 원본 전체 결과 아님'],
  ['프로젝트',projectKey],['규칙 이름',ruleName],
  ['원본 자료',live?'Jira GET 읽기 전용':'DEMO 샘플'],
  ['기준일',result.referenceDate||''],
  ['조회 JQL',live?String(result.scopeJql||'조회 조건 확인 필요'):'DEMO 샘플 범위'],
  ['조회 범위',complete?'조회 범위 완료':'부분 조회 / 전체 건수 미확정'],
  ['원본 조회 일감',result.sampleCount],
  ['원본 상세 일감',Math.min(50,result.rows.length)],
  ['선택된 검토 일감',details.length],
  ['선택된 작업 행',details.reduce((sum,issue)=>sum+(issue.changes||[]).length,0)],
  ['검증 완료 일감',0],['실제 Jira 변경',0],
  ['주의','선택은 로컬 검토용이며 실행 승인·실행 대상 지정이 아님; 선택 일감의 모든 실행 작업 출력'],
  [],['일감 키','일감 제목','실행 작업','기존 값','예상 값','판정']
 ];
 for(const issue of details)for(const change of (issue.changes||[])){
  rows.push([issue.issueKey,issue.summary,change.description,change.before,change.after,change.changed?'검증 필요':'변경 없음']);
 }
 return '\uFEFF'+rows.map(row=>row.map(composerCsvCell).join(',')).join('\r\n')+'\r\n';
}
function validatedComposerExportSnapshot(){
 const snap=state.composerExportSnapshot;
 if(!snap||snap.profileId!==state.selectedId||snap.signature!==composerSignature()||state.composerPreviewSignature!==snap.signature){
  throw new Error('현재 작성 내용과 일치하는 미리보기가 없습니다. 다시 서버 검증을 실행하세요.');
 }
 return snap;
}
function saveComposerCsv(content,fileName){
 const blob=new Blob([content],{type:'text/csv;charset=utf-8'});
 const objectUrl=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=objectUrl;a.download=fileName;
 document.body.append(a);
 try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);}
}
function composerCsvFileName(prefix,snap){
 const project=String(snap.projectKey||'DEMO').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,30);
 const stamp=new Date().toISOString().slice(0,10).replace(/-/g,'');
 return `${prefix}_${project}_${stamp}.csv`;
}
function downloadComposerSelectedCsv(){
 const snap=validatedComposerExportSnapshot();
 const selected=composerSelectedReviewRows(snap.result.rows,state.composerReviewSelection);
 if(!selected.length)throw new Error('검토할 일감을 먼저 선택하세요.');
 const content=buildComposerSelectedReviewCsv(snap,state.composerReviewSelection);
 saveComposerCsv(content,composerCsvFileName('JSA_DRYRUN_SELECTION',snap));
}
function downloadComposerReviewCsv(){
 const snap=state.composerExportSnapshot;
 if(!snap||snap.profileId!==state.selectedId||snap.signature!==composerSignature()||state.composerPreviewSignature!==snap.signature){
  throw new Error('현재 작성 내용과 일치하는 미리보기가 없습니다. 다시 서버 검증을 실행하세요.');
 }
 const content=buildComposerReviewCsv(snap);
 const blob=new Blob([content],{type:'text/csv;charset=utf-8'});
 const objectUrl=URL.createObjectURL(blob);
 const a=document.createElement('a');
 const project=String(snap.projectKey||'DEMO').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,30);
 const stamp=new Date().toISOString().slice(0,10).replace(/-/g,'');
 a.href=objectUrl;a.download=`JSA_DRYRUN_${project}_${stamp}.csv`;
 document.body.append(a);
 try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);}
}
$('composer-export-csv').addEventListener('click',()=>{
 try{downloadComposerReviewCsv();}catch(e){notify('검토용 CSV 다운로드 실패 · '+e.message,true);}
});
$('composer-review-selection-export').addEventListener('click',()=>{
 try{downloadComposerSelectedCsv();}catch(e){notify('선택 검토 CSV 다운로드 실패 · '+e.message,true);}
});
$('composer-result-jump').addEventListener('click',()=>{
 showComposerReviewScreen();
 const target=$('composer-result-section');if(state.composerReviewOpen)target.focus({preventScroll:true});
});
$('composer-new').addEventListener('click',()=>{if(confirmLeaveAutomationEditor()){resetComposer();state.editorOrigin='new';updateAutomationEditorHeading();}});
$('composer-example').addEventListener('click',()=>{if(confirmLeaveAutomationEditor())exampleComposer();});
$('composer-condition-add').addEventListener('click',()=>{if(state.composerConditions.length>=8)return notify('조건은 최대 8개입니다.',true);
 state.composerConditions.push({field:'status',operator:'is',value:''});renderComposerConditions();renderComposerPreview();});
$('composer-action-add').addEventListener('click',()=>{if(state.composerActions.length>=5)return notify('실행 작업은 최대 5개입니다.',true);
 state.composerActions.push(newAction('SET_FIELD'));renderComposerActions();renderComposerPreview();});
for(const id of ['composer-name','composer-trigger','composer-match'])$(id).addEventListener('input',renderComposerPreview);
$('composer-validate').addEventListener('click',()=>busyRun($('composer-validate'),async()=>{
 // G3-C16E-H2: feedback lives next to the action, not only in the page-level alert.
 clearComposerResults();
 const revision=state.composerPreviewRevision;
 setComposerValidation('룰 구조를 확인하고 선택한 프로젝트의 일감을 읽기 전용으로 평가하고 있습니다. Jira 변경은 수행하지 않습니다.','pending');
 try{
  if(!current())throw new Error('대상 프로젝트를 먼저 선택하세요.');
  const request=draftComposer();
  const data=await api('/api/composed-rules/preview','POST',request);
  if(revision!==state.composerPreviewRevision)return; // The editor changed while validating.
  const result=data.jiraResult||data.demoResult;
  renderComposerSample(result);
  state.lastComposerPreviewRule=data.jiraResult?request:null;
  state.lastComposerPreviewRevision=state.composerPreviewRevision;
  if(result){state.composerPreviewSignature=JSON.stringify(request);state.composerPreviewIsJira=!!data.jiraResult;state.composerExportSnapshot={profileId:state.selectedId,signature:JSON.stringify(request),ruleName:request.name,projectKey:current()?.projectKey||'DEMO',result};renderComposerFlow();}
  if(data.jiraResult){
   const r=data.jiraResult;
   setComposerValidation(`Jira 읽기 전용 미리보기 완료 · 조회 ${r.sampleCount}건 · 일치 ${r.matchCount}건 · 변경 예상 ${r.changeIssueCount}건 · 변경 없음 ${r.unchangedIssueCount}건${r.partial?' (부분 조회, 전체 수량 미확정)':' (검색 범위 조회 완료)'}. 변경 예상 일감의 권한·상태 전환은 미검증이며, 실제 Jira Write는 차단됩니다.`,'success');
  }else if(data.demoResult){
   const r=data.demoResult;
   setComposerValidation(`서버 검증 완료 · 실행 작업 ${request.actions.length}개 · 조건 ${request.conditions.length}개 · DEMO 샘플 ${r.sampleCount}건 중 ${r.matchCount}건 일치. 아래 표에서 변경 전후를 확인하세요. Jira 실제 변경 0건.`,'success');
  }else{
   $('composer-sample-summary').textContent='미리보기 결과가 반환되지 않았습니다. 다시 시도하세요.';
   setComposerValidation('서버 검증 결과에 일감 미리보기가 없습니다.','error');
  }
 }catch(e){
  if(revision===state.composerPreviewRevision){
   $('composer-sample-summary').textContent='검증에 실패했습니다. 위 오류를 수정한 후 다시 서버 검증을 실행하세요.';
   setComposerValidation('서버 검증 실패 · '+e.message,'error');
  }
  throw e; // Preserve the existing global error notification, too.
 }
}));
function renderComposerAdvisory(result){
 const root=$('composer-advisory-results');root.replaceChildren();
 const label=s=>s==='CANDIDATE'?'지원 후보':s==='UNAVAILABLE'?'미지원':'확인 필요';
 const status=$('composer-advisory-status');status.dataset.kind=result.stoppedOnRateLimit?'warning':'idle';
 status.textContent=`메타데이터 확인 ${result.reviewedCount}건 / 변경 예상 ${result.previewChangedCount}건${result.scopePartial?' 이상':''} · 지원 후보 ${result.candidateCount} · 확인 필요 ${result.unknownCount} · 미지원 ${result.unavailableCount}.${result.coverageLimited?' 미확인 일감이 남아 있습니다.':''} 실제 적용 0건.`;
 for(const issue of result.issues){
  const item=el('div','composer-advisory-item');
  const heading=el('div','composer-advisory-heading');
  heading.append(el('strong','',issue.issueKey),el('span','composer-capability-tag '+issue.state.toLowerCase(),label(issue.state)));
  item.append(heading,el('p','',issue.message));
  for(const action of issue.actions){
   const line=el('div','composer-advisory-action');
   const def=state.composerSchema?.actions.find(a=>a.type===action.type);
   const category=state.composerSchema?.categories.find(c=>c.id===def?.category)?.label||'작업';
   const fieldLabel=['labels','components','status'].includes(action.field)?'':` · ${composerFieldLabel(action.field)}`;
   line.append(el('span','',`${category} · ${def?.label||action.type}${fieldLabel}`),el('strong','',label(action.state)),el('small','',action.reason));
   item.append(line);
  }
  root.append(item);
 }
 if(!result.issues.length)root.append(el('p','composer-capability-note','확인할 변경 예상 일감이 없거나 추가 조회가 중단되었습니다.'));
 root.append(el('p','composer-capability-note',result.note));
}
$('composer-advisory-run').addEventListener('click',()=>busyRun($('composer-advisory-run'),async()=>{
 const draft=state.lastComposerPreviewRule,revision=state.lastComposerPreviewRevision,profileId=state.selectedId;
 if(!draft || revision!==state.composerPreviewRevision)throw new Error('먼저 변경 미리보기를 다시 실행하세요.');
 $('composer-advisory-status').textContent='일감별 메타데이터 조회 중 · 최대 5건 / 추가 Jira GET 최대 10회';
 try{
  const result=await api('/api/composed-rules/verify-preview','POST',draft);
  if(revision!==state.composerPreviewRevision||profileId!==state.selectedId)return;
  renderComposerAdvisory(result);
  state.composerAdvisorySignature=composerSignature();state.composerAdvisoryCount=result.reviewedCount||0;renderComposerFlow();
 }catch(e){
  if(revision===state.composerPreviewRevision)$('composer-advisory-status').textContent='일감별 확인 실패 · '+e.message;
  throw e;
 }
}));
$('composer-save').addEventListener('click',()=>busyRun($('composer-save'),async()=>{
 setComposerSaveFeedback('규칙 초안을 로컬에 저장하고 있습니다.','pending');
 try{
  if(!current())throw new Error('프로젝트를 선택하세요.');
  const d=draftComposer(),id=state.editingComposerId,sig=JSON.stringify(d);
  const data=await api(id?'/api/composed-rules/'+id:'/api/composed-rules',id?'PUT':'POST',d);
  state.editingComposerId=data.draft.id;state.editorOrigin='edit';state.composerSavedSignature=sig;$('composer-delete').hidden=false;renderComposerFlow();await loadComposerDrafts();updateAutomationEditorHeading();showUxr2Handoff('composer',data.draft);
  setComposerSaveFeedback('초안 저장 완료 · 현재 작성 내용이 로컬에 저장됐습니다. 미리보기는 별도로 실행해야 합니다.','success');
  notify('새 룰 초안을 저장했습니다. Dry Run에서 후보 평가가 가능하며, Jira 실제 변경은 차단됩니다.');
 }catch(e){
  setComposerSaveFeedback('초안 저장 실패 · '+e.message+' · 입력 내용을 수정한 뒤 다시 저장하세요.','error');
  throw e;
 }
}));
$('composer-delete').addEventListener('click',()=>busyRun($('composer-delete'),async()=>{
 if(!state.editingComposerId||!confirm('선택한 신규 룰 초안을 삭제하시겠습니까?'))return;
 await api('/api/composed-rules/'+state.editingComposerId,'DELETE',{});resetComposer();await loadComposerDrafts();hideUxr2Handoff();notify('신규 룰 초안을 삭제했습니다.');
}));

/* G3-C7: pre-compare contract checked against server's immutable Run; never infer operational values from local. */
function g3c7Payload(){
 let operatingMeta;
 try{operatingMeta=JSON.parse($('g3c7-operating-meta').value.trim().replace(/^\uFEFF/,''));}
 catch{throw new Error('운영판 실행 조건 JSON을 올바르게 입력하세요. 템플릿은 docs/G3C7_OPERATING_META_TEMPLATE.json에 있습니다.');}
 return {localRunId:state.selectedRunId,operatingMeta,exportText:$('parity-input').value.trim(),confirmedScope:$('parity-scope-confirm').checked};
}
function renderG3C7Gate(evidence){
 const root=$('g3c7-checks');root.replaceChildren();
 if(!evidence){root.textContent='비교 조건 확인 전';$('g3c7-feedback').textContent='운영판의 실행 당시 설정 JSON과 동일 Run의 Work CSV를 입력하세요.';return;}
 const blocks=evidence.checks.filter(x=>x.status==='BLOCK').length;
 const warns=evidence.checks.filter(x=>x.status==='WARN').length;
 $('g3c7-feedback').dataset.kind=blocks?'error':'warning';
 $('g3c7-feedback').textContent=`${evidence.gate} · 미충족 ${blocks}건 · 검수 ${warns}건 · 로컬 ${evidence.localScope.projectKey} / ${evidence.localScope.targetMilestone} · 운영 Run ${evidence.operatingRunId||'미입력'} · ${evidence.note}`;
 for(const x of evidence.checks){const item=el('div','parity-triage-line');item.append(el('span','triage-status '+x.status,x.status==='OK'?'확인':x.status==='BLOCK'?'차단':'주의'),el('strong','',x.code),el('span','',x.detail));root.append(item);}
}
$('g3c7-meta-file').addEventListener('change',async()=>{
 const file=$('g3c7-meta-file').files?.[0];if(!file)return;
 if(file.size>32000){$('g3c7-feedback').textContent='JSON은 32KB 이하로 제한합니다.';return;}
 try{$('g3c7-operating-meta').value=await file.text();renderG3C7Gate(null);}
 catch(e){$('g3c7-feedback').textContent='운영판 JSON 파일 읽기 실패 · '+e.message;}
});
$('g3c7-precheck').addEventListener('click',()=>busyRun($('g3c7-precheck'),async()=>{
 try{const data=await api('/api/parity/g3c7/precheck','POST',g3c7Payload());renderG3C7Gate(data.evidence);}
 catch(e){$('g3c7-feedback').dataset.kind='error';$('g3c7-feedback').textContent=e.message;throw e;}
}));
/* BUILD_MARKER: JSA_LOCAL_G3C2_V1_5_3_20261105 | local-only operational candidate comparison */
let currentParityReport=null;
const parityLabels={MATCH:'후보값 일치',OPS_ONLY:'운영판만 후보',LOCAL_ONLY:'독립형만 후보',VALUE_DIFF:'후보값 불일치',SKIP_CONFLICT:'운영판 제외 충돌',DUPLICATE_CONFLICT:'중복 후보 충돌'};
const parityGates={DIFFERENCES_FOUND:'차이 발견 · 검토 필요',SCOPE_UNVERIFIED:'비교 조건 미확인',REVIEW_REQUIRED:'후보값 일치 · 최종 동등성 미확정',INPUT_NOT_COMPARABLE:'비교 가능한 변경 후보 없음'};
function setParityFeedback(message,kind='idle'){const box=$('parity-feedback');if(!box)return;box.dataset.kind=kind;box.textContent=message;}
const readinessLabels={DEMO_ONLY:'DEMO 샘플 · 실사이트 검증 불가',DIFFERENCES_FOUND:'차이 확인 필요',EVIDENCE_INCOMPLETE:'실사이트 증거 미완성',REVIEW_REQUIRED:'후보값 일치 · 실제 동등성 검수 필요'};
function renderParityTriage(triage){
 const state=$('parity-triage-state'),checks=$('parity-triage-checks'),rules=$('parity-triage-rules'),rows=$('parity-triage-rows'),exp=$('parity-triage-export');
 if(!state||!checks||!rules||!rows)return;
 checks.replaceChildren();rules.replaceChildren();rows.replaceChildren();
 exp.disabled=!triage;
 if(!triage){state.textContent='비교를 완료하면 증거 준비 상태와 RULE별 검수 항목이 표시됩니다.';checks.textContent='비교 기록 없음';rules.textContent='비교 기록 없음';const tr=el('tr'),td=el('td','empty-cell','비교 결과가 없습니다.');td.colSpan=5;tr.append(td);rows.append(tr);return;}
 state.textContent=`${readinessLabels[triage.readiness]||triage.readiness} · 차이 ${triage.differences.length}건. ${triage.note}`;
 state.dataset.kind=triage.readiness==='DEMO_ONLY'?'warning':triage.differences.length?'warning':'info';
 for(const c of triage.checks){const item=el('div','parity-triage-line');item.append(el('span','triage-status '+c.status,c.status==='OK'?'확인':c.status==='BLOCK'?'미충족':'검수'),el('strong','',c.label),el('span','',c.detail));checks.append(item);}
 for(const r of triage.rules){const item=el('div','parity-rule-line');item.append(el('strong','',r.ruleId),el('span','',`일치 ${r.matches} · 차이 ${r.differences}`),el('small','',r.focus));rules.append(item);}
 if(!triage.differences.length){const tr=el('tr'),td=el('td','empty-cell','후보값 차이는 없습니다. 실사이트 동등성 최종 승인은 별도 검증이 필요합니다.');td.colSpan=5;tr.append(td);rows.append(tr);return;}
 for(const r of triage.differences.slice(0,100)){const tr=el('tr');[r.issueKey,r.ruleId,r.field,r.severity==='HIGH'?'우선 검수':'일반 검수',r.nextCheck].forEach(x=>tr.append(el('td','',x)));rows.append(tr);}
}
function renderParityReport(report){
 currentParityReport=report;
 renderParityTriage(report?.triage||null);
 const summary=$('parity-summary'),body=$('parity-rows');
 if(!report){summary.textContent='비교 결과가 아직 없습니다.';body.replaceChildren();$('parity-export').disabled=true;return;}
 const s=report.stats;
 summary.textContent=`${report.g3c7?'G3-C7 입력 조건 검증 완료 · 동일 스냅샷/최종 PASS는 미검증':'기존 G3-C2 비교 기록 · G3-C7 입력 검증 없음'} | ${parityGates[report.gate]||report.gate} | 운영판 Run ${report.sourceRunId} · 로컬 Run ${report.localRunId.slice(0,8)} · 비교 후보 ${report.rows.length}건 | 일치 ${s.MATCH} · 운영판만 ${s.OPS_ONLY} · 독립형만 ${s.LOCAL_ONLY} · 값 차이 ${s.VALUE_DIFF} · 제외 충돌 ${s.SKIP_CONFLICT} · 중복 ${s.DUPLICATE_CONFLICT}. ${report.warnings.join(' ')}`;
 $('parity-export').disabled=false;
 const onlyDiff=$('parity-diff-only').checked,filtered=report.rows.filter(r=>!onlyDiff||r.outcome!=='MATCH');
 $('parity-count').textContent=`${filtered.length}건${filtered.length>200?' · 화면 첫 200행': ''}`;
 body.replaceChildren();
 if(!filtered.length){const tr=el('tr');const td=el('td','empty-cell','표시할 차이가 없습니다. 결과 전체는 CSV로 저장할 수 있습니다.');td.colSpan=7;tr.append(td);body.append(tr);return;}
 for(const r of filtered.slice(0,200)){
  const tr=el('tr');
  [r.issueKey,r.ruleId,r.field,parityLabels[r.outcome]||r.outcome,r.opsValue||'—',r.localValue||'—',r.reason].forEach((v,i)=>tr.append(el('td',i===3?(r.outcome==='MATCH'?'parity-parity':'parity-difference'):'',v)));
  body.append(tr);
 }
}
async function refreshParityHistory(){
 const select=$('parity-history');select.replaceChildren();addOption(select,'','비교 기록 선택');
 if(!state.selectedRunId)return;
 const result=await api('/api/parity/reports?localRunId='+encodeURIComponent(state.selectedRunId));
 for(const item of result.reports)addOption(select,item.id,`${format(item.createdAt)} · 운영판 ${item.sourceRunId} · ${parityGates[item.gate]||item.gate}`);
}
/* BUILD_MARKER: JSA_LOCAL_G3C4_V1_5_5_20261105 | Read-only Jira parity preflight */
let lastLivePreflight=null;
function renderLivePreflight(result){
 const root=$('live-preflight-checks');root.replaceChildren();lastLivePreflight=result;
 const summary=$('live-scope-summary');
 summary.dataset.kind=result?.scope?.truncated?'error':result?.scope?.profileChangedAfterRun?'warning':'idle';
 summary.textContent=result?.scope?`고정 실행 범위 · ${result.scope.milestoneScoped?'마일스톤 ON: '+result.scope.targetMilestone:'마일스톤 OFF'} · ${result.scope.issueCount}/${result.scope.issueLimit}건 · JQL: ${result.scope.effectiveJql} · ${result.scope.nextAction}`:'검수 실행 전 · 실행 당시 조회 조건을 확인하세요.';
 $('live-preflight-export').disabled=!result;
 if(!result){root.textContent='점검 기록 없음';return;}
 for(const check of result.checks){const line=el('div','parity-triage-line');
  line.append(el('span','triage-status '+check.status,check.status==='OK'?'확인':check.status==='BLOCK'?'미충족':'검수'),
   el('strong','',check.label),el('span','',check.detail));root.append(line);}
}
$('live-preflight-run').addEventListener('click',async()=>{
 if(state.busy)return;
 const btn=$('live-preflight-run');
 const run=state.runs.find(r=>r.id===state.selectedRunId&&r.profileId===state.selectedId);
 if(current()?.sourceMode!=='JIRA'){ $('live-preflight-feedback').textContent='DEMO는 실사이트 점검을 지원하지 않습니다. Jira 프로젝트를 선택하세요.';return;}
 if(!run||run.runKind!=='BASE_RULE_EVAL'||run.status!=='SUCCESS'||run.stage!=='COMPLETE'){
  $('live-preflight-feedback').textContent='완료된 기본 RULE-001~006 Dry Run을 선택하세요.';return;}
 btn.disabled=true;btn.textContent='Jira 읽기 점검 중...';
 $('live-preflight-feedback').textContent='Jira 연결·필드·표본을 확인 중입니다. 실행 결과는 이 위치에 표시됩니다.';
 try{const data=await api('/api/parity/live-preflight','POST',{localRunId:run.id});
  renderLivePreflight(data.preflight);
  const blocks=data.preflight.checks.filter(x=>x.status==='BLOCK').length;
  const warns=data.preflight.checks.filter(x=>x.status==='WARN').length;
  $('live-preflight-feedback').textContent=`점검 완료 · 미충족 ${blocks}건 / 추가 검수 ${warns}건 · 설정 식별값 ${data.preflight.configurationFingerprint}. 운영판과의 동등성은 미확정입니다.`;
 }catch(e){renderLivePreflight(null);$('live-preflight-feedback').textContent='점검 실패 · '+e.message+' · Jira 인증·프로젝트·JQL을 확인하세요.';}
 finally{btn.disabled=false;btn.textContent='실제 Jira 읽기 점검';}
});
$('live-preflight-export').addEventListener('click',()=>{
 if(!lastLivePreflight)return;
 const scope=lastLivePreflight.scope||{};
 const evidence=[scope.effectiveJql||'',scope.milestoneScoped?'ON':'OFF',scope.milestoneField||'',scope.targetMilestone||'',scope.issueLimit??'',scope.issueCount??'',scope.truncated?'YES':'NO',scope.enabledRules?.join(' | ')||'',scope.disabledRules?.join(' | ')||'',scope.profileChangedAfterRun?'YES':'NO'];
 downloadCsvRows(`JSA_G3C6_PREFLIGHT_${lastLivePreflight.projectKey}_${lastLivePreflight.configurationFingerprint}.csv`,
  [['projectKey','localRunId','fingerprint','testedAt','check','status','label','detail','effectiveJql','milestoneScoped','milestoneField','targetMilestone','issueLimit','issueCount','truncated','enabledRules','disabledRules','profileChangedAfterRun'],
   ...lastLivePreflight.checks.map(c=>[lastLivePreflight.projectKey,lastLivePreflight.localRunId,lastLivePreflight.configurationFingerprint,lastLivePreflight.testedAt,c.code,c.status,c.label,c.detail,...evidence])]);
});
$('parity-compare').addEventListener('click',()=>busyRun($('parity-compare'),async()=>{
 setParityFeedback('후보값을 비교하고 있습니다. 완료되면 이 위치에 결과가 표시됩니다.','pending');
 try{
  const run=state.runs.find(r=>r.id===state.selectedRunId&&r.profileId===state.selectedId);
  if(!run||run.runKind!=='BASE_RULE_EVAL'||run.stage!=='COMPLETE'||run.status!=='SUCCESS')
   throw new Error('SUCCESS / COMPLETE 상태인 기본 제공 RULE-001~006 Dry Run을 선택하세요.');
  const exportText=$('parity-input').value.trim();
  if(!exportText)throw new Error('운영판 Work CSV/TSV 파일을 선택하거나 텍스트를 붙여넣으세요.');
  const data=await api('/api/parity/g3c7/compare','POST',g3c7Payload());
  renderG3C7Gate(data.evidence);
  if(data.blocked){setParityFeedback('G3-C7 비교 조건이 충족되지 않았습니다. 위 차단 항목을 확인하세요. Jira 변경은 없습니다.','warning');return;}
  renderParityReport(data.report);
  const counts=data.report.stats;
  const differenceCount=data.report.rows.length-(counts.MATCH||0);
  setParityFeedback(`비교 완료 · 일치 ${counts.MATCH||0}건 · 차이 ${differenceCount}건 · ${parityGates[data.report.gate]||data.report.gate}. 아래 비교 요약과 표를 확인하세요.${$('parity-diff-only').checked&&differenceCount===0?' 현재 [차이만 보기]가 선택되어 결과 표는 0건으로 표시됩니다.':''}`,'success');
  try{await refreshParityHistory();$('parity-history').value=data.id;}
  catch(e){setParityFeedback('비교는 완료되었으나 기록 목록을 갱신하지 못했습니다: '+e.message,'warning');}
 }catch(e){setParityFeedback('비교 실패 · '+e.message+' · 설정이나 파일을 수정한 후 다시 실행할 수 있습니다.','error');throw e;}
}));
$('parity-load').addEventListener('click',()=>busyRun($('parity-load'),async()=>{
 const id=$('parity-history').value;if(!id)throw new Error('비교 기록을 선택하세요.');
 const data=await api('/api/parity/reports/'+encodeURIComponent(id));
 if(data.report.localRunId!==state.selectedRunId)throw new Error('현재 실행과 일치하지 않는 비교 기록입니다.');
 renderParityReport(data.report);
}));
$('parity-diff-only').addEventListener('change',()=>renderParityReport(currentParityReport));
function downloadCsvRows(filename,table){
 const contents='\uFEFF'+table.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const blob=new Blob([contents],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
}
$('parity-triage-export').addEventListener('click',()=>{
 const report=currentParityReport,triage=report?.triage;if(!report||!triage)return;
 const table=[['issueKey','ruleId','field','outcome','severity','category','nextCheck'],...triage.differences.map(r=>[r.issueKey,r.ruleId,r.field,r.outcome,r.severity,r.category,r.nextCheck])];
 downloadCsvRows(`JSA_G3C3_REVIEW_${report.profileKey}_${report.localRunId.slice(0,8)}.csv`,table);
});
$('parity-export').addEventListener('click',()=>{
 const report=currentParityReport;if(!report)return;
 const table=[['issueKey','ruleId','field','outcome','opsValue','localValue','reason'],...report.rows.map(r=>[r.issueKey,r.ruleId,r.field,r.outcome,r.opsValue,r.localValue,r.reason])];
 const contents='\uFEFF'+table.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const blob=new Blob([contents],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=`JSA_PARITY_${report.profileKey}_${report.localRunId.slice(0,8)}.csv`;
 document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
});

$('parity-file').addEventListener('change',async()=>{
 const file=$('parity-file').files?.[0];if(!file)return;
 setParityFeedback('파일을 읽고 있습니다.','pending');
 try{
  if(file.size>8_000_000)throw new Error('8MB 이하의 단일 Dry Run Work 파일을 선택하세요.');
  $('parity-input').value=await file.text();
  setParityFeedback(`${file.name} 불러오기 완료 · ${file.size.toLocaleString('ko-KR')} bytes. [비교 조건 사전점검]을 누르세요.${/DEMO_CANDIDATES/i.test(file.name)?' 이 파일은 실제 운영판 출력이 아닌 DEMO 합성 데이터입니다.':''}`,'success');
 }catch(e){setParityFeedback('파일 읽기 실패 · '+e.message,'error');}
});

/* G3-C17-B: editor heading mirrors changes without altering draft schemas. */
for(const id of ['rule-name','composer-name'])$(id).addEventListener('input',()=>{if(state.automationScreen==='editor')updateAutomationEditorHeading();});

/* End G3-C17-C review surface. */
