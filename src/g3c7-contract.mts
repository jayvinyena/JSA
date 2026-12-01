/** BUILD_MARKER: JSA_LOCAL_G3C7_V1_5_8_20261106 | Operating evidence vs immutable local Run; fail closed, read-only. */
import type {DryRunRecord,Profile} from './domain.mjs';
import {buildRunScopeEvidence,BASE_RULE_IDS} from './scope-evidence.mjs';
import type {RunScopeEvidence} from './scope-evidence.mjs';
import {parseOperationalExport} from './parity.mjs';

export type G3C7Check={code:string;status:'OK'|'WARN'|'BLOCK';detail:string};
export type G3C7Gate={gate:'G3C7_INPUT_BLOCKED'|'G3C7_COMPARE_READY';ready:boolean;checks:G3C7Check[];
  localRunId:string;operatingRunId:string;localScope:RunScopeEvidence;note:string};
const ruleList=[...BASE_RULE_IDS];
const cell=(v:unknown)=>v==null?'':String(v).trim();
const norm=(v:unknown)=>cell(v).replace(/\s+/g,' ').toLocaleLowerCase();
const normUrl=(v:unknown)=>norm(v).replace(/\/+$/,'');
const normalizedList=(v:unknown):string[]=>Array.isArray(v)?v.map(norm).filter(Boolean).sort():[];
const sameList=(a:unknown,b:unknown)=>JSON.stringify(normalizedList(a))===JSON.stringify(normalizedList(b));
const normalizedRuleList=(v:unknown):string[]=>Array.isArray(v)?v.map(cell).filter(Boolean).sort():[];
const sameRules=(a:unknown,b:unknown)=>JSON.stringify(normalizedRuleList(a))===JSON.stringify(normalizedRuleList(b));
const requiredText=['runId','site','project','jql','targetMilestone','milestoneField','mode','startDateField','dueDateField'] as const;
const requiredBoolean=['milestoneScoped','runComplete','truncated','profileChangedAfterRun','scopeOk','milestoneScopeOk','artPreworkIncluded'] as const;
const requiredArrays=['enabledRules','disabledRules','doneStatuses','progressStatuses','excludedStatuses','allowedEditorEmails','allowedEditorDisplayNames'] as const;

/** A user-supplied operating run contract. Values MUST be verified from the original operating Run.
 *  There is intentionally no code path that copies the Local Run metadata into the operating contract. */
export function compareG3C7Evidence(operating:unknown,profile:Profile,run:DryRunRecord,activeProfile?:Profile|null,exportText=''):G3C7Gate{
 const scope=buildRunScopeEvidence(profile,run,activeProfile);
 const checks:G3C7Check[]=[];
 const check=(code:string,ok:boolean,detail:string)=>checks.push({code,status:ok?'OK':'BLOCK',detail});
 const warn=(code:string,detail:string)=>checks.push({code,status:'WARN',detail});
 const op=operating && typeof operating==='object' && !Array.isArray(operating)?operating as Record<string,unknown>:{};
 check('OPS_EVIDENCE',Object.keys(op).length>0,'운영 Apps Script 실행 당시 설정 증거 JSON이 필요합니다.');
 for(const key of requiredText)if(!cell(op[key]))check('REQUIRED_'+key.toUpperCase(),false,`운영판 필수 항목 ${key}가 비어 있습니다.`);
 for(const key of requiredBoolean)if(typeof op[key]!=='boolean')check('REQUIRED_'+key.toUpperCase(),false,`운영판 ${key}는 true 또는 false여야 합니다.`);
 for(const key of requiredArrays)if(!Array.isArray(op[key])||(op[key] as unknown[]).some(x=>typeof x!=='string'))check('REQUIRED_'+key.toUpperCase(),false,`운영판 ${key}는 문자열 배열이어야 합니다.`);
 const count=op.issueCount,limit=op.issueLimit;
 if(!Number.isSafeInteger(count)||!Number.isSafeInteger(limit)||Number(count)<0||Number(limit)<1||Number(count)>Number(limit))check('OPS_COUNTS',false,'운영판 issueCount / issueLimit 값이 유효하지 않습니다.');
 check('LOCAL_SUCCESS',run.runKind==='BASE_RULE_EVAL'&&run.status==='SUCCESS'&&run.stage==='COMPLETE','로컬 기본 룰 Run은 SUCCESS / COMPLETE여야 합니다.');
 check('LOCAL_SOURCE',profile.sourceMode==='JIRA','DEMO 실행은 실사이트 동등성 검증 대상으로 사용할 수 없습니다.');
 check('LOCAL_COMPLETE',run.truncated===false,'로컬 실행의 truncated=false가 필수입니다.');
 check('LOCAL_PROFILE_FROZEN',!scope.profileChangedAfterRun,scope.profileChangedAfterRun?'로컬 실행 이후 설정이 변경되었습니다. 새 Dry Run을 생성하세요.':'로컬 Run 생성 당시 주요 설정과 현재 프로필이 일치합니다.');
 check('OPS_MODE',cell(op.mode).toUpperCase()==='DRY_RUN'&&op.runComplete===true,'운영판은 완료된 DRY_RUN이어야 합니다. 실제 Jira 변경 Run은 사용할 수 없습니다.');
 check('OPS_COMPLETE',op.truncated===false&&op.profileChangedAfterRun===false&&op.scopeOk===true&&op.milestoneScopeOk===true,
  '운영판 실행은 truncated=false, 프로필 미변경, 범위 및 마일스톤 검증 완료여야 합니다.');
 check('SITE',normUrl(op.site)===normUrl(profile.jiraBaseUrl),'운영판/로컬 Jira 사이트 주소 일치');
 check('PROJECT',norm(op.project)===norm(profile.projectKey),'운영판/로컬 프로젝트 키 일치');
 check('JQL',norm(op.jql)===norm(scope.effectiveJql),'운영판과 로컬 Run의 고정 JQL이 동일해야 합니다. 다르면 조회 대상이 다릅니다.');
 check('MILESTONE',norm(op.targetMilestone)===norm(scope.targetMilestone),'운영판/로컬 대상 마일스톤 이름 일치');
 check('MILESTONE_FIELD',norm(op.milestoneField)===norm(scope.milestoneField),'운영판/로컬 대상 마일스톤 필드 일치');
 check('MILESTONE_SCOPE',op.milestoneScoped===true&&scope.milestoneScoped===true,'두 Run 모두 마일스톤 범위 제한이 ON이어야 합니다.');
 check('RULES_ENABLED',sameRules(op.enabledRules,scope.enabledRules),'활성화된 RULE-001~006 조합이 일치해야 합니다.');
 check('RULES_DISABLED',sameRules(op.disabledRules,scope.disabledRules),'비활성화된 RULE-001~006 조합이 일치해야 합니다.');
 const allOps=[...normalizedRuleList(op.enabledRules),...normalizedRuleList(op.disabledRules)];
 check('RULES_PARTITION',allOps.length===6&&new Set(allOps).size===6&&allOps.every(x=>ruleList.includes(x as typeof ruleList[number])),
  '운영판 RULE-001~006 전체를 활성/비활성으로 정확히 분류해야 합니다.');
 for(const [key,local] of [
   ['startDateField',profile.startDateField],['dueDateField',profile.dueDateField]
 ] as const)check('FIELD_'+key.toUpperCase(),norm(op[key])===norm(local),`운영판과 로컬 ${key} 매핑이 일치해야 합니다.`);
 for(const [key,local] of [
  ['doneStatuses',profile.doneStatuses],['progressStatuses',profile.progressStatuses],['excludedStatuses',profile.excludedStatuses],
  ['allowedEditorEmails',profile.allowedEditorEmails],['allowedEditorDisplayNames',profile.allowedEditorDisplayNames]
 ] as const)check('POLICY_'+key.toUpperCase(),sameList(op[key],local),`운영판/로컬 ${key} 설정이 일치해야 합니다.`);
 check('ART_PREWORK',op.artPreworkIncluded===false,'로컬 마일스톤 한정 조회는 운영판의 추가 아트 선행 일감 포함과 동등하지 않습니다.');
 check('ISSUE_COUNT',count===run.issueCount,`대상 일감 건수(운영 ${cell(count)||'없음'}, 로컬 ${run.issueCount})가 같아야 합니다.`);
 if(scope.disabledRules.length)warn('PARTIAL_RULE_COVERAGE',`비활성 규칙 ${scope.disabledRules.join(', ')}: 전체 RULE-001~006의 동등성은 검증되지 않습니다.`);
 // Work CSV is mandatory when the user requests the candidate comparison; metadata-only preflight remains useful.
 if(exportText.trim()){
  try{
   const source=parseOperationalExport(exportText);
   check('WORK_RUN_ID',source.runId===cell(op.runId),'운영판 Work CSV의 run_id와 설정 증거 JSON의 runId가 일치해야 합니다.');
   check('WORK_PROJECT',source.rows.length>0&&source.rows.every(r=>cell(r.issue_key).toUpperCase().startsWith(profile.projectKey.toUpperCase()+'-')),
    '운영판 Work CSV는 대상 Jira 프로젝트의 RULE-001~006 행만 포함해야 합니다.');
   check('WORK_RULE',source.rows.every(r=>(Array.isArray(op.enabledRules)?op.enabledRules:[]).includes(cell(r.rule_id))),
    '운영판 Work CSV에 비활성 규칙이 포함되었거나 기본 룰 후보가 없습니다.');
   if(source.excludedRows)warn('WORK_IGNORED',`기본 룰 식별 대상이 아닌 ${source.excludedRows}개 행을 비교에서 제외합니다.`);
  }catch(e){check('WORK_FORMAT',false,`운영판 CSV/TSV 검증 실패: ${e instanceof Error?e.message:String(e)}`);}
 }else warn('WORK_NOT_LOADED','운영판 단일 Run의 DRY_RUN/SKIP Work CSV를 입력해야 후보값 비교를 실행할 수 있습니다.');
 warn('SNAPSHOT_UNPROVEN', '양쪽 Run의 실제 동일 데이터 스냅샷은 증명되지 않았습니다. 값이 일치해도 최종 동등성 PASS 불가.');
 const ready=!checks.some(c=>c.status==='BLOCK')&&!!exportText.trim();
 return {gate:ready?'G3C7_COMPARE_READY':'G3C7_INPUT_BLOCKED',ready,checks,
  localRunId:run.id,operatingRunId:cell(op.runId),localScope:scope,
  note:'G3-C7은 입력 조건 및 후보값 차이 분석만 수행하며 Jira Production Write와 자동 PASS가 없습니다. 운영판 설정은 운영 Run 생성 당시의 실제 기록으로 검증해야 합니다.'};
}
