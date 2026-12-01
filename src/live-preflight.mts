/** BUILD_MARKER: JSA_LOCAL_G3C6_V1_5_7_20261106 | Frozen Jira scope evidence; never certifies parity. */
import {createHash} from 'node:crypto';
import type {DryRunRecord,Profile} from './domain.mjs';
import {buildRunScopeEvidence, type RunScopeEvidence} from './scope-evidence.mjs';
export interface LiveProbe {site:string;projectKey:string;displayName:string;sampleKeys:string[];sampleStatuses:string[];hasMore:boolean;fieldIds:string[]}
export interface LiveCheck {code:string;status:'OK'|'WARN'|'BLOCK';label:string;detail:string}
export interface LivePreflight {readiness:'BLOCKED'|'REVIEW_REQUIRED';projectKey:string;localRunId:string;
  testedAt:string;configurationFingerprint:string;checks:LiveCheck[];scope:RunScopeEvidence;note:string}
/** A successful preflight means only that read-only data collection can proceed. */
export function buildLivePreflight(profile:Profile,run:DryRunRecord,probe:LiveProbe,activeProfile?:Profile|null):LivePreflight {
 const scope=buildRunScopeEvidence(profile,run,activeProfile);
 const checks:LiveCheck[]=[];
 const add=(code:string,status:LiveCheck['status'],label:string,detail:string)=>checks.push({code,status,label,detail});
 add('PROJECT',probe.projectKey.toUpperCase()===profile.projectKey.toUpperCase()?'OK':'BLOCK','Jira 프로젝트 일치',
  `프로필 ${profile.projectKey} / 실제 Jira ${probe.projectKey}`);
 add('SOURCE',profile.sourceMode==='JIRA'?'OK':'BLOCK','실제 Jira 데이터',profile.sourceMode==='JIRA'?profile.jiraBaseUrl:'DEMO 소스는 실사이트 근거로 사용할 수 없음');
 add('RUN',run.runKind==='BASE_RULE_EVAL'&&run.status==='SUCCESS'&&run.stage==='COMPLETE'&&run.projectKey===profile.projectKey?'OK':'BLOCK',
  '동등성 비교용 실행','기본 룰 · '+run.status+' / '+run.stage+' · '+run.id);
 add('SCOPE',run.truncated?'BLOCK':'OK','조회 대상 상한',run.truncated?
  `조회 ${run.issueCount}/${run.issueLimit}건 · 다음 페이지 미수집 · 전체 후보 비교 금지 · 마일스톤 설정 후 새 Run 생성 필요`:`조회 ${run.issueCount}/${run.issueLimit}건 · 조회 완료(미절단)`);
 add('SCOPE_JQL','OK','실행 당시 실제 대상 JQL (고정)',scope.effectiveJql);
 add('MILESTONE_SCOPE',scope.milestoneScoped?'OK':'WARN','마일스톤 조회 범위',scope.milestoneScoped
  ?`ON · ${scope.milestoneField} = ${scope.targetMilestone} · 이 Run의 대상 조회에 적용됨`
  :'OFF · 대상 마일스톤 값을 입력해도 이 Run의 조회 범위는 제한되지 않음');
 add('RUN_PROFILE_CHANGE',scope.profileChangedAfterRun?'WARN':'OK','실행 이후 프로필 변경',scope.profileChangedAfterRun
  ?`변경 필드: ${scope.changedFields.join(', ')} · 실행 당시 고정 설정으로만 조회됨 · 새 Dry Run 필요`
  :'현재 프로필과 실행 시 고정된 주요 조회·룰 설정 일치');
 add('RULE_COVERAGE',scope.disabledRules.length?'WARN':'OK','기본 RULE-001~006 적용 범위',
  `활성 ${scope.enabledRules.join(', ')||'(없음)'} / 비활성 ${scope.disabledRules.join(', ')||'(없음)'}`);
 add('NEXT_ACTION',run.truncated?'BLOCK':'WARN','검증 후속 조치',scope.nextAction);
 add('HIERARCHY',run.hierarchyVerified?'OK':'WARN','상위·하위 계층 참조',
  run.hierarchyVerified?`참조 계층 ${run.contextCount||0}건 수집 기록`:'계층 수집 완료 여부 추가 확인 필요');
 add('AUDIT',Number(run.auditCount||0)>0?'OK':'WARN','상태·날짜 이력',
  `이력 ${run.auditCount||0}건 · 이 수치는 완전성을 보증하지 않음`);
 const missing=[profile.startDateField,profile.dueDateField,profile.milestoneField].filter(f=>!probe.fieldIds.includes(f));
 add('FIELDS',missing.length?'BLOCK':'OK','Jira 필드 ID 존재 여부',missing.length?`확인되지 않은 필드 ID: ${missing.join(', ')}`:
  `${profile.startDateField} / ${profile.dueDateField} / ${profile.milestoneField} · 전역 필드 존재 확인(편집 권한 별도)`);
 const fieldsDistinct=new Set([profile.startDateField,profile.dueDateField]);
 add('DATE_MAPPING',fieldsDistinct.size===2?'OK':'BLOCK','날짜 필드 매핑',fieldsDistinct.size===2?'시작일과 기한이 서로 다른 필드':'시작일과 기한에 동일 필드가 지정됨');
 add('RULES',run.enabledRules.length>0?'OK':'BLOCK','실행에 고정된 기본 룰',run.enabledRules.length?run.enabledRules.join(', '):'활성 기본 룰이 없음');
 add('STATUS_MAP',profile.doneStatuses.length>0&&profile.progressStatuses.length>0?'OK':'BLOCK','상태 매핑',
  `완료: ${profile.doneStatuses.join(', ')||'(없음)'} / 진행: ${profile.progressStatuses.join(', ')||'(없음)'}`);
 const dateRules=run.enabledRules.some(x=>['RULE-002','RULE-003','RULE-005','RULE-006'].includes(x));
 const protectedEditors=profile.allowedEditorEmails.length+profile.allowedEditorDisplayNames.length;
 add('DATE_EDITORS',dateRules&&protectedEditors===0?'WARN':'OK','날짜 수정자 보호 설정',
  protectedEditors?`허용 이메일 ${profile.allowedEditorEmails.length}건 / 표시 이름 ${profile.allowedEditorDisplayNames.length}건 (실제 accountId 검증은 별도)`:'날짜 변경 규칙 활성 상태에서 허용 계정이 비어 있음');
 add('JIRA_SAMPLE',probe.sampleKeys.length?'OK':'WARN','JQL 조회 표본',
  probe.sampleKeys.length?`최대 5건 읽기 성공 · 예: ${probe.sampleKeys.join(', ')} · 다음 페이지 ${probe.hasMore?'있음':'없음'}`:'현재 JQL에 일치하는 일감이 없음');
 add('SOURCE_SNAPSHOT','WARN','운영판과 동일 시점 검증','운영판 한 Run의 CSV/TSV 및 동일 데이터 시점에 대한 확인이 아직 필요함');
 const fingerprint=createHash('sha256').update(JSON.stringify({jira:profile.jiraBaseUrl,key:profile.projectKey,jql:profile.extraJql,
  start:profile.startDateField,due:profile.dueDateField,milestone:profile.milestoneField,target:profile.targetMilestone,scopeToMilestone:!!profile.scopeToMilestone,
  done:profile.doneStatuses,progress:profile.progressStatuses,excluded:profile.excludedStatuses,
  allowed:profile.allowedEditorEmails,names:profile.allowedEditorDisplayNames,rules:run.enabledRules,runId:run.id,runCreated:run.createdAt}))
  .digest('hex').slice(0,20);
 return {readiness:checks.some(x=>x.status==='BLOCK')?'BLOCKED':'REVIEW_REQUIRED',projectKey:profile.projectKey,
  localRunId:run.id,testedAt:new Date().toISOString(),configurationFingerprint:fingerprint,checks,scope,
  note:'Jira 읽기 전용 연결과 설정 사전 점검입니다. 운영판 CSV와 동일 시점 데이터 증거 없이 RULE-001~006 동등성 PASS를 선언할 수 없습니다. Jira 실제 변경은 차단되어 있습니다.'};
}
