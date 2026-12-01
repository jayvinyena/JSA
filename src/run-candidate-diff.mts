/** BUILD_MARKER: JSA_LOCAL_UXR2_V1_5_83_20261201 | Pure, read-only candidate-level Run comparison */
import type {DryRunRecord,Profile} from './domain.mjs';

export type CandidateDeltaKind='NEW'|'REMOVED'|'VALUE_CHANGED';
export interface CandidateRow {
  issueKey:string;actionIndex:number;ruleName:string;actionType:string;field:string;
  before:string;after:string;
}
export interface CandidateDelta {
  kind:CandidateDeltaKind;issueKey:string;ruleName:string;actionType:string;field:string;
  previousCandidate:string|null;currentCandidate:string|null;
}
const scopedFields=(p:Profile)=>({
  sourceMode:p.sourceMode||'JIRA',accountId:p.accountId||'',jiraBaseUrl:p.jiraBaseUrl,projectKey:p.projectKey,
  extraJql:p.extraJql,scopeToMilestone:p.scopeToMilestone===true,milestoneField:p.milestoneField,
  targetMilestone:p.targetMilestone,startDateField:p.startDateField,dueDateField:p.dueDateField,
  doneStatuses:p.doneStatuses,progressStatuses:p.progressStatuses,excludedStatuses:p.excludedStatuses,
  allowedEditorEmails:p.allowedEditorEmails,allowedEditorDisplayNames:p.allowedEditorDisplayNames,
  enabledRules:p.enabledRules
});
export function assertCandidateComparisonEligible(
 before:DryRunRecord,after:DryRunRecord,
 frozenBefore:Profile,frozenAfter:Profile,ruleBefore:string,ruleAfter:string
):void {
  const block=(reason:string):never=>{throw new Error('일감별 비교 차단: '+reason);};
  if(before.id===after.id)block('서로 다른 Run을 선택하세요.');
  if(before.profileId!==after.profileId||before.projectKey!==after.projectKey)block('서로 다른 프로젝트입니다.');
  if(before.status!=='SUCCESS'||after.status!=='SUCCESS'||before.stage!=='COMPLETE'||after.stage!=='COMPLETE')block('완료된 Run만 지원합니다.');
  if(before.truncated||after.truncated)block('조회 상한으로 잘린 Run은 지원하지 않습니다.');
  if(!['BASE_RULE_EVAL','RULE_EVAL'].includes(String(before.runKind))||before.runKind!==after.runKind)
    block('동일 유형의 평가 Dry Run 두 건이 필요합니다.');
  if(before.issueLimit!==after.issueLimit)block('조회 상한이 다릅니다.');
  if(JSON.stringify(scopedFields(frozenBefore))!==JSON.stringify(scopedFields(frozenAfter)))
    block('실행 당시 프로젝트 조회 조건 또는 필드 설정이 다릅니다.');
  if(!ruleBefore||!ruleAfter||ruleBefore!==ruleAfter)
    block('실행 당시의 규칙 스냅샷이 달라 후보를 직접 비교할 수 없습니다.');
}
export function computeCandidateDeltas(before:CandidateRow[],after:CandidateRow[]){
  // issue+actionIndex uniquely identify a ledger entry in an immutable frozen-rule run.
  const key=(r:CandidateRow)=>`${r.issueKey}\u0000${r.actionIndex}`;
  const old=new Map(before.map(r=>[key(r),r]));
  const later=new Map(after.map(r=>[key(r),r]));
  const counts={NEW:0,REMOVED:0,VALUE_CHANGED:0,UNCHANGED:0};
  const items:CandidateDelta[]=[];
  const keys=new Set([...old.keys(),...later.keys()]);
  for(const k of keys){
    const b=old.get(k),a=later.get(k),r=a||b!;
    let kind:CandidateDeltaKind|null=null;
    if(!b)kind='NEW';
    else if(!a)kind='REMOVED';
    else if(b.after!==a.after||b.ruleName!==a.ruleName||b.field!==a.field||b.actionType!==a.actionType)kind='VALUE_CHANGED';
    if(!kind){counts.UNCHANGED++;continue;}
    counts[kind]++;
    items.push({kind,issueKey:r.issueKey,ruleName:r.ruleName,actionType:r.actionType,field:r.field,
      previousCandidate:b?.after??null,currentCandidate:a?.after??null});
  }
  const order={NEW:0,REMOVED:1,VALUE_CHANGED:2};
  items.sort((a,b)=>order[a.kind]-order[b.kind]||a.issueKey.localeCompare(b.issueKey,'en')||a.ruleName.localeCompare(b.ruleName,'ko')||a.field.localeCompare(b.field,'en'));
  return {counts,items,total:items.length};
}

/** G3-C20-C: explicit review-only search across ALL candidate differences, before paging.
 * Do not search only one visible page or mutate the evidence array. */
export function filterCandidateDeltas(items:CandidateDelta[],kind:CandidateDeltaKind|'ALL',issueQuery:string,ruleQuery:string):CandidateDelta[]{
  const issue=issueQuery.trim().toLocaleLowerCase('ko');
  const rule=ruleQuery.trim().toLocaleLowerCase('ko');
  return items.filter(item=>(kind==='ALL'||item.kind===kind)
    &&(!issue||item.issueKey.toLocaleLowerCase('ko').includes(issue))
    &&(!rule||item.ruleName.toLocaleLowerCase('ko').includes(rule)));
}
