/** BUILD_MARKER: JSA_LOCAL_G3C14_V1_5_18_20261109 | read-only production readiness gate, no Jira mutations */
import {createHash} from 'node:crypto';
import type {Profile,DryRunRecord} from './domain.mjs';
import {buildRunScopeEvidence} from './scope-evidence.mjs';

export interface ChangeCandidate {
 issueKey:string; actionIndex:number; ruleName:string;actionType:string;field:string;
 before:string;after:string;outcome:string;code:string;
}
export interface ReleaseCheck {code:string;status:'PASS'|'BLOCK'|'WARN';message:string;}
export interface ReleasePrecheck {
 gate:'G3C14_INPUT_BLOCKED'|'G3C14_NO_CHANGES'|'G3C14_REVIEW_CANDIDATE';
 runId:string;projectKey:string;checks:ReleaseCheck[];blockers:number;warnings:number;
 proposedCount:number;uniqueIssueCount:number;fieldConflictCount:number;candidateFingerprint:string;
 sample:Array<{issueKey:string;ruleName:string;actionType:string;field:string;before:string;after:string}>;
 readOnly:true;productionWritesEnabled:false;approvalGranted:false;
 note:string;
}
const known:Record<string,string>={TRANSITION_STATUS:'status',SET_START_DATE:'startDate',SET_DUE_DATE:'dueDate',SYNC_PARENT_DUE:'dueDate',SET_COMPLETED_DATE_RANGE:'startDate,dueDate',ADD_COMPONENTS:'components'};
const isDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
export function buildReleasePrecheck(run:DryRunRecord,profile:Profile,activeProfile:Profile|null,candidates:ChangeCandidate[],credentialAvailable:boolean):ReleasePrecheck {
 const checks:ReleaseCheck[]=[];
 const add=(code:string,status:ReleaseCheck['status'],message:string)=>checks.push({code,status,message});
 const isReady=run.runKind==='BASE_RULE_EVAL'&&run.status==='SUCCESS'&&run.stage==='COMPLETE';
 add('RUN_COMPLETE',isReady?'PASS':'BLOCK',isReady?'기본 규칙 Dry Run이 완료됐습니다.':'완료된 기본 RULE-001~006 Dry Run이 필요합니다.');
 const isJira=profile.sourceMode==='JIRA';
 add('LIVE_SOURCE',isJira?'PASS':'BLOCK',isJira?'실제 Jira 프로젝트의 읽기 전용 스냅샷입니다.':'DEMO/샘플 실행은 운영 전환 자료로 사용할 수 없습니다.');
 add('JIRA_CREDENTIAL',credentialAvailable?'PASS':'BLOCK',credentialAvailable?'Jira 계정 또는 CMD 인증정보가 등록되어 있습니다(현재 유효성은 별도 확인).':'연결된 Jira 계정의 토큰을 다시 확인하세요.');
 add('RUN_NOT_TRUNCATED',!run.truncated&&run.issueCount>0?'PASS':'BLOCK',run.truncated?'조회 상한에 도달해 대상이 일부 누락됐습니다.':run.issueCount>0?'조회 결과가 완전합니다.':'조회 일감이 없습니다.');
 const completeHierarchy=run.hierarchyVerified===true&&Number(run.contextCount||0)===Number(run.auditCount||0)&&Number(run.contextCount||0)>0;
 add('REFERENCE_HISTORY',completeHierarchy?'PASS':'BLOCK',completeHierarchy?'전체 참조 계층 및 상태·날짜 이력 수집이 완료됐습니다.':'참조 계층 및 변경 이력 수집의 완전성을 확인할 수 없습니다.');
 const same=!!activeProfile&&activeProfile.id===profile.id&&activeProfile.projectKey===profile.projectKey;
 const scope=buildRunScopeEvidence(profile,run,activeProfile);
 const frozenAccount=String(profile.accountId||''),activeAccount=String(activeProfile?.accountId||'');
 const drift=scope.profileChangedAfterRun||!same||frozenAccount!==activeAccount;
 add('PROFILE_FROZEN',!drift?'PASS':'BLOCK',drift?'실행 당시 계정 또는 프로필과 현재 설정이 다릅니다. 새 Dry Run이 필요합니다.':'프로필·계정 설정이 실행 당시와 일치합니다.');
 const scoped=profile.scopeToMilestone===true&&!!String(profile.targetMilestone||'').trim();
 add('LIMITED_SCOPE',scoped?'PASS':'BLOCK',scoped?'정확한 대상 마일스톤으로 범위를 제한했습니다.':'첫 운영 전환에는 마일스톤 한정 범위가 필요합니다.');
 add('RULES_ENABLED',run.enabledRules.length>0?'PASS':'BLOCK',run.enabledRules.length>0?`기본 룰 ${run.enabledRules.join(', ')} 평가입니다.`:'활성 기본 룰이 없습니다.');
 const proposed=candidates.filter(x=>x.outcome==='PROPOSED');
 const eligible=proposed.length===Number(run.proposedCount||0);
 add('CANDIDATE_LEDGER',eligible?'PASS':'BLOCK',eligible?'최종 평가 원장과 Run 후보 건수가 일치합니다.':'후보 건수와 원장이 일치하지 않습니다.');
 const malformed=proposed.filter(x=>{
  if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(x.issueKey)||!x.issueKey.startsWith(run.projectKey+'-'))return true;
  if(!Number.isSafeInteger(x.actionIndex)||x.actionIndex<0||known[x.actionType]!==x.field||!x.after.trim())return true;
  if(x.field==='startDate'||x.field==='dueDate')return !isDate(x.after);
  if(x.field==='startDate,dueDate')return !/^\d{4}-\d{2}-\d{2} \/ \d{4}-\d{2}-\d{2}$/.test(x.after)||!x.after.split(' / ').every(isDate);
  return false;
 });
 add('ACTION_CONTRACT',malformed.length?'BLOCK':'PASS',malformed.length?`지원하지 않거나 값이 잘못된 후보 ${malformed.length}건이 있습니다.`:'후보 작업 유형 및 입력값 형태가 허용된 범위입니다.');
 const seen=new Set<string>(),conflicts=new Set<string>();
 for(const row of proposed){for(const field of row.field.split(',')){
  const key=row.issueKey+'|'+field;
  if(seen.has(key))conflicts.add(key);else seen.add(key);
 }}
 add('FIELD_COLLISION',conflicts.size?'BLOCK':'PASS',conflicts.size?`동일 일감·필드에 둘 이상의 변경 후보가 ${conflicts.size}곳 있습니다. 적용 순서와 현재값 재검증이 필요합니다.`:'동일 필드 중복 후보가 없습니다.');
 if(Number(run.transitionBlockedCount||0)>0)add('TRANSITION_SKIPPED','WARN',`전환 검증 결과 ${run.transitionBlockedCount}건 제외되었습니다. 후보 결과를 확인하세요.`);
 const fingerprint=createHash('sha256').update(JSON.stringify({runId:run.id,profileId:profile.id,scope:scope.effectiveJql,rows:proposed.map(r=>[r.issueKey,r.actionIndex,r.ruleName,r.actionType,r.field,r.before,r.after]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))})).digest('hex');
 const blockers=checks.filter(x=>x.status==='BLOCK').length;
 if(!proposed.length)add('NO_CHANGES','WARN','실행할 변경 후보가 없습니다.');
 const gate=blockers?'G3C14_INPUT_BLOCKED':proposed.length?'G3C14_REVIEW_CANDIDATE':'G3C14_NO_CHANGES';
 return {gate,runId:run.id,projectKey:run.projectKey,checks,blockers,warnings:checks.filter(x=>x.status==='WARN').length,
  proposedCount:proposed.length,uniqueIssueCount:new Set(proposed.map(x=>x.issueKey)).size,fieldConflictCount:conflicts.size,
  candidateFingerprint:fingerprint,sample:proposed.slice(0,5).map(({issueKey,ruleName,actionType,field,before,after})=>({issueKey,ruleName,actionType,field,before,after})),
  readOnly:true,productionWritesEnabled:false,approvalGranted:false,
  note:gate==='G3C14_REVIEW_CANDIDATE'?'입력 조건 검사를 통과했습니다. 실제 Jira 현재값 재조회·권한 확인·명시적 사용자 승인·쓰기 후 검증이 미구현 상태이므로 반영은 불가합니다.':
   gate==='G3C14_NO_CHANGES'?'적용할 후보가 없습니다. Jira 데이터는 변경하지 않았습니다.':'사전점검 차단 사유를 수정하고 새 Dry Run을 실행하세요. Jira 데이터는 변경하지 않았습니다.'};
}
