/** BUILD_MARKER: JSA_LOCAL_G3C3_V1_5_4_20261105 | Candidate parity triage; no data writes to Jira. */
import type {DryRunRecord, Profile} from './domain.mjs';
import type {ParityItem, ParityReport} from './parity.mjs';

export type ReadinessLevel = 'DEMO_ONLY'|'DIFFERENCES_FOUND'|'EVIDENCE_INCOMPLETE'|'REVIEW_REQUIRED';
export type EvidenceCheck = {code:string; status:'OK'|'WARN'|'BLOCK'; label:string; detail:string};
export type RuleTriageSummary = {ruleId:string;total:number;matches:number;differences:number;priority:'HIGH'|'NORMAL'|'NONE';focus:string};
export type DifferenceTriage = {issueKey:string;ruleId:string;field:string;outcome:ParityItem['outcome'];
  severity:'HIGH'|'NORMAL';category:string;nextCheck:string};
export type ParityTriage = {readiness:ReadinessLevel;checks:EvidenceCheck[];rules:RuleTriageSummary[];
  differences:DifferenceTriage[];note:string};
const ruleOrder=['RULE-001','RULE-002','RULE-003','RULE-004','RULE-005','RULE-006'];
const focus:Record<string,string>={
  'RULE-001':'하위의 실제 최종 상태·전환 가능 여부·상위 재개 정책 확인',
  'RULE-002':'최초 진행 전환일·하위 최소 시작일·시작일 마지막 수정자 확인',
  'RULE-003':'최근 완료 전환일·하위 최대 기한·종료일 수정자 확인',
  'RULE-004':'Epic 연결 관계·모든 후손 컴포넌트·대상 마일스톤 확인',
  'RULE-005':'하위 최대 종료일·기존 상위 기한·날짜 역전 검증',
  'RULE-006':'완료일 이력·빈 날짜 조건·수정자 보호·날짜 동시 변경'
};
function nextCheck(row:ParityItem):{category:string;description:string}{
  if(row.outcome==='DUPLICATE_CONFLICT')return {category:'DUPLICATE',description:'같은 Run에서 중복 생성된 일감·룰·필드 후보 행과 Action Order 확인'};
  if(row.outcome==='SKIP_CONFLICT')return {category:'SAFETY',description:'운영판 SKIP 코드와 독립형 날짜 수정자 보호·일정 역전·계층 검증을 우선 비교'};
  if(row.outcome==='OPS_ONLY'||row.outcome==='LOCAL_ONLY')return {category:'SCOPE',description:`프로젝트 JQL·룰 활성화·대상 마일스톤·일감 권한을 확인한 후 ${focus[row.ruleId]||'업무 입력 데이터 확인'}`};
  if(row.ruleId==='RULE-001')return {category:'WORKFLOW',description:focus['RULE-001']};
  if(row.ruleId==='RULE-004')return {category:'HIERARCHY',description:focus['RULE-004']};
  return {category:'DATE',description:focus[row.ruleId]||'원본 데이터와 필드 매핑 확인'};
}
/** Evidence quality and rule-by-rule next steps. Deliberately NEVER returns PASS. */
export function buildParityTriage(report:ParityReport,run:DryRunRecord,profile:Profile):ParityTriage{
  const demo=profile.sourceMode==='DEMO';
  const checks:EvidenceCheck[]=[
    {code:'SOURCE_TYPE',status:demo?'BLOCK':'OK',label:'프로젝트 데이터 출처',detail:demo?'DEMO 합성 프로젝트입니다. 운영 Jira의 동등성 증거로 사용할 수 없습니다.':`실제 Jira 프로젝트 ${profile.projectKey} 프로필`},
    {code:'RUN_COMPLETE',status:run.status==='SUCCESS'&&run.stage==='COMPLETE'?'OK':'BLOCK',label:'독립형 실행 확정',detail:`${run.status} / ${run.stage}`},
    {code:'READ_SCOPE',status:run.truncated?'BLOCK':'OK',label:'JQL 조회 상한',detail:run.truncated?`조회 상한 ${run.issueLimit}건에 도달하여 대상 누락 가능성`: `로컬 대상 ${run.issueCount}건 · 조회 상한 미도달`},
    {code:'HIERARCHY',status:demo||run.hierarchyVerified?'OK':'WARN',label:'상위·하위 참조 계층',detail:demo?'DEMO 계층 데이터':run.hierarchyVerified?`참조 계층 수집 ${run.contextCount||0}건`:'상위·하위 참조 계층의 완전성 확인 필요'},
    {code:'CHANGELOG',status:demo||Number(run.auditCount||0)>0?'OK':'WARN',label:'상태·날짜 변경 이력',detail:demo?'DEMO 제공 이력':`조회된 감사 이력 ${run.auditCount||0}건 · 수집량만으로 완전성 입증 불가`},
    {code:'MANUAL_SCOPE',status:report.confirmedScope?'WARN':'BLOCK',label:'운영판과 독립형 실행 조건',detail:report.confirmedScope?'운영자가 프로젝트·JQL·설정·시점 확인에 체크함. 동일 스냅샷 증거는 별도 필요':'비교 조건 일치가 확인되지 않음'},
    {code:'SOURCE_TIME',status:report.warnings.some(w=>w.startsWith('실행일 불일치'))?'BLOCK':'WARN',label:'운영판 실행 시점',detail:report.warnings.find(w=>w.startsWith('실행일 불일치'))||'같은 날짜여도 동일 시점/스냅샷은 기술적으로 입증되지 않음'}
  ];
  if(/(^|[^a-z])DEMO_GS_DRYRUN/i.test(report.sourceRunId)&&!demo)checks.push({code:'SYNTHETIC_SOURCE',status:'BLOCK',label:'운영판 원본 출처',detail:'운영판 Run ID가 DEMO 합성 예제 형태입니다. 실사이트 검수 자료로 인정할 수 없습니다.'});
  const differences=report.rows.filter(r=>r.outcome!=='MATCH').map(r=>{
    const guide=nextCheck(r);
    return {issueKey:r.issueKey,ruleId:r.ruleId,field:r.field,outcome:r.outcome,
      severity:(['SKIP_CONFLICT','DUPLICATE_CONFLICT','OPS_ONLY','LOCAL_ONLY'].includes(r.outcome)?'HIGH':'NORMAL') as 'HIGH'|'NORMAL',
      category:guide.category,nextCheck:guide.description};
  }).sort((a,b)=>(a.severity==='HIGH'?0:1)-(b.severity==='HIGH'?0:1)||ruleOrder.indexOf(a.ruleId)-ruleOrder.indexOf(b.ruleId)||a.issueKey.localeCompare(b.issueKey));
  const rules=ruleOrder.map(ruleId=>{
    const entries=report.rows.filter(r=>r.ruleId===ruleId);
    return {ruleId,total:entries.length,matches:entries.filter(r=>r.outcome==='MATCH').length,
      differences:entries.filter(r=>r.outcome!=='MATCH').length,
      priority:entries.some(r=>r.outcome!=='MATCH')?'HIGH' as const:entries.length?'NONE' as const:'NORMAL' as const,
      focus:focus[ruleId]};
  });
  const blocked=checks.some(c=>c.status==='BLOCK');
  const readiness:ReadinessLevel=demo?'DEMO_ONLY':differences.length?'DIFFERENCES_FOUND':blocked?'EVIDENCE_INCOMPLETE':'REVIEW_REQUIRED';
  return {readiness,checks,rules,differences,
    note:'후보값 비교와 원인 분류를 지원합니다. 비교 일치만으로 RULE-001~006 실사이트 동등성 PASS가 되지 않으며, 실제 Jira 데이터/운영판 증거 확인 전 Production Write는 금지됩니다.'};
}
