/** BUILD_MARKER: JSA_LOCAL_G3C_V1_5_0_20261105 | deterministic, read-only rule candidate evaluator */
import { type IssuePreview } from './domain.mjs';
import { type ComposedInput, type ComposedAction, conditionMatches, describeAction } from './composed-rules.mjs';

export type EvaluationOutcome = 'PROPOSED'|'SKIP';
export interface EvaluationRow {
  issueKey:string; ruleName:string; actionIndex:number; actionType:string;
  field:string; before:string; after:string; outcome:EvaluationOutcome;
  code:string; reason:string;
}
export interface IssueEvaluation {matched:boolean; rows:EvaluationRow[]; proposedCount:number; skippedCount:number}
export function validIsoDay(s:string):boolean {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const d=new Date(s+'T00:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;
}
export function todayInSeoul(now=new Date()):string {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
function value(issue:IssuePreview,field:string):string {
  if(field==='labels')return (issue.labels||[]).join(', ');
  if(field==='milestone')return issue.versions.join(', ');
  if(field==='component')return issue.components.join(', ');
  return String((issue as any)[field]??'');
}
function changed(issue:IssuePreview, action:ComposedAction, referenceDate:string): {field:string;before:string;after:string;code:string;reason:string} {
  const field=action.type==='ADD_LABEL'?'labels':action.type==='TRANSITION_STATUS'?'status':String(action.field||'');
  const before=value(issue,field);
  let after='';
  if(action.type==='SET_FIELD'||action.type==='TRANSITION_STATUS')after=String(action.value||'');
  if(action.type==='COPY_FIELD')after=value(issue,String(action.fromField||''));
  if(action.type==='ADD_LABEL')after=[...new Set([...(issue.labels||[]),String(action.value||'')])].join(', ');
  if(action.type==='DATE_OFFSET'){
    const d=new Date(referenceDate+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+Number(action.offsetDays||0));after=d.toISOString().slice(0,10);
  }
  if(action.type==='COPY_FIELD'&&!after) return {field,before,after,code:'SOURCE_EMPTY',reason:'복사할 원본 필드가 비어 있어 제외'};
  if((field==='startDate'||field==='dueDate') && after && !validIsoDay(after))return {field,before,after,code:'INVALID_DATE',reason:'날짜 형식 또는 값이 올바르지 않아 제외'};
  if(before===after || (action.type==='ADD_LABEL'&&(issue.labels||[]).includes(String(action.value||''))))return {field,before,after,code:'NO_CHANGE',reason:'현재 값과 동일하여 변경 불필요'};
  const verify=(action.type==='TRANSITION_STATUS'||field==='assignee'||field==='priority')
    ?' · Jira 필드/전환/권한 검증은 별도 필요':'';
  return {field,before,after,code:'CANDIDATE',reason:describeAction(action)+' · Dry Run 예상값'+verify};
}
export function evaluateIssue(rule:ComposedInput, issue:IssuePreview, referenceDate:string):IssueEvaluation {
  if(!validIsoDay(referenceDate))throw new Error('Dry Run 기준일은 YYYY-MM-DD 형식이어야 합니다.');
  if(!conditionMatches(issue,rule.conditions,rule.match)){
    return {matched:false,proposedCount:0,skippedCount:1,rows:[{issueKey:issue.key,ruleName:rule.name,actionIndex:-1,
      actionType:'NONE',field:'',before:'',after:'',outcome:'SKIP',code:'CONDITION_NOT_MATCHED',reason:'IF 조건에 일치하지 않음'}]};
  }
  const rows=rule.actions.map((action,index):EvaluationRow=>{
    const result=changed(issue,action,referenceDate);
    return {issueKey:issue.key,ruleName:rule.name,actionIndex:index,actionType:action.type,
      field:result.field,before:result.before,after:result.after,outcome:result.code==='CANDIDATE'?'PROPOSED':'SKIP',
      code:result.code,reason:result.reason};
  });
  return {matched:true,rows,proposedCount:rows.filter(r=>r.outcome==='PROPOSED').length,
    skippedCount:rows.filter(r=>r.outcome==='SKIP').length};
}
