/** BUILD_MARKER: JSA_LOCAL_G3C16_V1_5_23_20261109 | deterministic Jira mutation plan, simulation only; production write DISABLED */
import type {Profile,IssuePreview} from './domain.mjs';
import type {ChangeCandidate,ReleasePrecheck} from './release-preflight.mjs';
import type {CurrentFieldRecheck} from './live-candidate-recheck.mjs';

export interface PlannedMutation {
  ordinal:number;issueKey:string;ruleName:string;actionType:string;field:string;
  before:string;after:string;method:'PUT'|'POST';endpoint:string;
  body:Record<string,unknown>|null;resolve:'NONE'|'TRANSITION_ID'|'COMPONENT_IDS';
}
export interface ExecutionPlan {
  gate:'G3C16_SIMULATION_READY'|'G3C16_PLAN_BLOCKED';runId:string;candidateFingerprint:string;
  candidateCount:number;uniqueIssues:number;commands:PlannedMutation[];blockers:string[];
  readOnly:true;simulated:true;productionWritesEnabled:false;approvalGranted:false;
  note:string;
}
const norm=(s:unknown)=>String(s??'').trim();
const components=(s:string)=>[...new Set(s.split(',').map(v=>v.trim()).filter(Boolean))];
const validKey=(s:string,projectKey:string)=>new RegExp('^'+projectKey+'-[1-9][0-9]*$').test(s);
function command(profile:Profile,c:ChangeCandidate,ordinal:number):PlannedMutation {
  const key=c.issueKey;
  if(!validKey(key,profile.projectKey))throw new Error(`프로젝트 범위를 벗어난 후보: ${key}`);
  const base=`/rest/api/3/issue/${encodeURIComponent(key)}`;
  const row={ordinal,issueKey:key,ruleName:c.ruleName,actionType:c.actionType,field:c.field,before:norm(c.before),after:norm(c.after)};
  if(c.actionType==='TRANSITION_STATUS'&&c.field==='status')
    return {...row,method:'POST',endpoint:base+'/transitions',body:null,resolve:'TRANSITION_ID'};
  if(c.actionType==='SET_START_DATE'&&c.field==='startDate')
    return {...row,method:'PUT',endpoint:base,body:{fields:{[profile.startDateField]:row.after}},resolve:'NONE'};
  if(['SET_DUE_DATE','SYNC_PARENT_DUE'].includes(c.actionType)&&c.field==='dueDate')
    return {...row,method:'PUT',endpoint:base,body:{fields:{[profile.dueDateField]:row.after}},resolve:'NONE'};
  if(c.actionType==='SET_COMPLETED_DATE_RANGE'&&c.field==='startDate,dueDate'){
    const parts=row.after.split(' / ');
    if(parts.length!==2)throw new Error(`날짜 범위 형식 오류: ${key}`);
    return {...row,method:'PUT',endpoint:base,body:{fields:{[profile.startDateField]:parts[0],[profile.dueDateField]:parts[1]}},resolve:'NONE'};
  }
  if(c.actionType==='ADD_COMPONENTS'&&c.field==='components'){
    const before=components(row.before),after=components(row.after);
    // ADD_ONLY: a changed set must never silently delete an existing component.
    if(before.some(x=>!after.includes(x)))throw new Error(`기존 Epic 컴포넌트 삭제 위험: ${key}`);
    return {...row,method:'PUT',endpoint:base,body:null,resolve:'COMPONENT_IDS'};
  }
  throw new Error(`지원되지 않는 작업 계약: ${key} / ${c.actionType} / ${c.field}`);
}
export function buildExecutionPlan(profile:Profile,precheck:ReleasePrecheck,recheck:CurrentFieldRecheck,candidates:ChangeCandidate[]):ExecutionPlan {
  const blockers:string[]=[];
  if(precheck.gate!=='G3C14_REVIEW_CANDIDATE'||precheck.blockers>0)blockers.push('G3-C14 사전점검 미통과');
  if(recheck.gate!=='G3C15_FIELD_MATCH_REVIEW_ONLY'||recheck.matched!==candidates.length||recheck.comparedCount!==candidates.length)
    blockers.push('Jira 현재값 불일치 또는 미조회: 새 Dry Run 필요');
  if(!candidates.length)blockers.push('변경 후보 없음');
  if(new Set(candidates.map(c=>`${c.issueKey}|${c.actionIndex}`)).size!==candidates.length)blockers.push('작업 순서 중복');
  const commands:PlannedMutation[]=[];
  if(!blockers.length){
    const sorted=[...candidates].sort((a,b)=>a.actionIndex-b.actionIndex||a.issueKey.localeCompare(b.issueKey));
    for(const [i,c] of sorted.entries())try{commands.push(command(profile,c,i+1));}catch(e){blockers.push(e instanceof Error?e.message:String(e));}
  }
  if(commands.length!==candidates.length && !blockers.length)blockers.push('변경 계획 건수 불일치');
  const ready=blockers.length===0;
  return {gate:ready?'G3C16_SIMULATION_READY':'G3C16_PLAN_BLOCKED',runId:precheck.runId,candidateFingerprint:precheck.candidateFingerprint,
    candidateCount:candidates.length,uniqueIssues:new Set(candidates.map(c=>c.issueKey)).size,
    commands:ready?commands:[],blockers,readOnly:true,simulated:true,productionWritesEnabled:false,approvalGranted:false,
    note:ready?'지원 작업 유형 및 Jira 요청 형태를 모의 계획으로 구성했습니다. 상태 전환 ID와 컴포넌트 ID는 실제 적용 직전에 별도 확인해야 하며 운영 Jira 변경은 차단됩니다.':
      '입력 조건이 불충분해 실행 계획을 생성하지 않았습니다. 운영 Jira 변경은 차단됩니다.'};
}
/** Pure local simulation. No network, no Jira write methods, no credential access. */
export function simulateExecutionPlan(plan:ExecutionPlan,live:IssuePreview[]):{
  gate:'G3C16_SIMULATION_PASS'|'G3C16_SIMULATION_BLOCKED';applied:number;blocked:number;
  results:Array<{issueKey:string;field:string;outcome:'SIMULATED'|'BLOCKED';reason:string}>;
  readOnly:true;productionWritesEnabled:false;
} {
  const results:Array<{issueKey:string;field:string;outcome:'SIMULATED'|'BLOCKED';reason:string}>=[];
  if(plan.gate!=='G3C16_SIMULATION_READY')return {gate:'G3C16_SIMULATION_BLOCKED',applied:0,blocked:plan.candidateCount,results:[],readOnly:true,productionWritesEnabled:false};
  const map=new Map(live.map(i=>[i.key,{...i,components:[...i.components]}]));
  const same=(field:string,a:string,b:string)=> field==='components'?components(a).sort().join(',')===components(b).sort().join(','):
    norm(a).replace(/^—$/,'')===norm(b).replace(/^—$/,'');
  for(const cmd of plan.commands){
    const issue=map.get(cmd.issueKey);
    if(!issue){results.push({issueKey:cmd.issueKey,field:cmd.field,outcome:'BLOCKED',reason:'일감 누락'});break;}
    const cur=cmd.field==='status'?issue.status:cmd.field==='startDate'?issue.startDate:cmd.field==='dueDate'?issue.dueDate:
      cmd.field==='components'?issue.components.join(', '):`${issue.startDate||'—'} / ${issue.dueDate||'—'}`;
    const equivalent=cmd.field==='startDate,dueDate'?cur.split(' / ').map(x=>norm(x).replace(/^—$/,'')).join(' / ')===cmd.before.split(' / ').map(x=>norm(x).replace(/^—$/,'')).join(' / '):same(cmd.field,cur,cmd.before);
    if(!equivalent){results.push({issueKey:cmd.issueKey,field:cmd.field,outcome:'BLOCKED',reason:'적용 직전 현재값이 Dry Run 기준값과 다릅니다.'});break;}
    if(cmd.field==='status')issue.status=cmd.after;
    else if(cmd.field==='startDate')issue.startDate=cmd.after;
    else if(cmd.field==='dueDate')issue.dueDate=cmd.after;
    else if(cmd.field==='components')issue.components=components(cmd.after);
    else if(cmd.field==='startDate,dueDate') [issue.startDate,issue.dueDate]=cmd.after.split(' / ');
    const next=cmd.field==='status'?issue.status:cmd.field==='startDate'?issue.startDate:cmd.field==='dueDate'?issue.dueDate:
      cmd.field==='components'?issue.components.join(', '):`${issue.startDate||'—'} / ${issue.dueDate||'—'}`;
    if(!(cmd.field==='startDate,dueDate'?next===cmd.after:same(cmd.field,next,cmd.after))) {
      results.push({issueKey:cmd.issueKey,field:cmd.field,outcome:'BLOCKED',reason:'모의 적용 후 결과 검증 실패'});break;
    }
    results.push({issueKey:cmd.issueKey,field:cmd.field,outcome:'SIMULATED',reason:'메모리에서만 변경 및 검증 완료'});
  }
  const blocked=results.filter(x=>x.outcome==='BLOCKED').length;
  return {gate:blocked||results.length!==plan.commands.length?'G3C16_SIMULATION_BLOCKED':'G3C16_SIMULATION_PASS',applied:results.filter(x=>x.outcome==='SIMULATED').length,blocked,results,readOnly:true,productionWritesEnabled:false};
}
