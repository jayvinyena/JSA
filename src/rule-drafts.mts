/** BUILD_MARKER: JSA_LOCAL_G3C_V1_5_0_20261105 | Declarative rule draft contract; NOT executable */
import { ALL_RULE_IDS } from './domain.mjs';

export type RuleTrigger = 'SCHEDULED'|'MANUAL';
export type RuleMatch = 'ALL'|'ANY';
export type ConditionField = 'status'|'issueType'|'milestone'|'component'|'startDate'|'dueDate'|'parentKey';
export type ConditionOperator = 'is'|'not'|'contains'|'empty'|'notEmpty';
export interface RuleCondition { field:ConditionField; operator:ConditionOperator; value:string }
export interface RuleDraftInput {
  profileId:string; name:string; trigger:RuleTrigger; match:RuleMatch;
  conditions:RuleCondition[]; actionRuleId:string;
}
export interface RuleDraft extends RuleDraftInput { id:string; createdAt:string; updatedAt:string; status:'DRAFT' }
export const CONDITION_FIELDS: Record<ConditionField,string> = {
  status:'상태',issueType:'일감 유형',milestone:'마일스톤',component:'컴포넌트',
  startDate:'시작일',dueDate:'기한',parentKey:'상위 일감'
};
export const CONDITION_OPERATORS:Record<ConditionOperator,string> = {
  is:'같음',not:'같지 않음',contains:'포함',empty:'비어 있음',notEmpty:'비어 있지 않음'
};
const valueOperators=['is','not','contains'];
const permitted:Record<ConditionField,ConditionOperator[]>={
  status:['is','not','contains'],issueType:['is','not','contains'],
  milestone:['is','not','contains','empty','notEmpty'],component:['is','not','contains','empty','notEmpty'],
  startDate:['is','not','empty','notEmpty'],dueDate:['is','not','empty','notEmpty'],
  parentKey:['is','not','empty','notEmpty']
};
export function validateRuleDraft(raw:unknown):RuleDraftInput {
  if(!raw || typeof raw!=='object' || Array.isArray(raw))throw new Error('규칙 설정 형식을 확인하세요.');
  const p=raw as Record<string,unknown>;
  const name=String(p.name??'').trim();
  if(!name||name.length>100)throw new Error('규칙 이름은 1~100자로 입력하세요.');
  const profileId=String(p.profileId??'').trim();
  if(!/^[0-9a-f-]{36}$/i.test(profileId))throw new Error('프로젝트를 먼저 선택하세요.');
  const trigger=p.trigger;
  if(trigger!=='MANUAL'&&trigger!=='SCHEDULED')throw new Error('실행 방식이 올바르지 않습니다.');
  const match=p.match;
  if(match!=='ALL'&&match!=='ANY')throw new Error('조건 결합 방식이 올바르지 않습니다.');
  const actionRuleId=String(p.actionRuleId??'').trim();
  if(!(ALL_RULE_IDS as readonly string[]).includes(actionRuleId))throw new Error('지원되지 않는 실행 작업입니다.');
  if(!Array.isArray(p.conditions)||p.conditions.length>8)throw new Error('조건은 최대 8개까지 설정할 수 있습니다.');
  const conditions:RuleCondition[]=p.conditions.map((c,i)=>{
    if(!c||typeof c!=='object'||Array.isArray(c))throw new Error(`${i+1}번째 조건 형식이 올바르지 않습니다.`);
    const obj=c as Record<string,unknown>;
    const field=String(obj.field??'') as ConditionField;
    const operator=String(obj.operator??'') as ConditionOperator;
    if(!Object.hasOwn(CONDITION_FIELDS,field)||!permitted[field].includes(operator))throw new Error(`${i+1}번째 조건의 필드 또는 비교 방식이 올바르지 않습니다.`);
    const value=String(obj.value??'').trim();
    if(value.length>120)throw new Error(`${i+1}번째 조건의 값은 최대 120자입니다.`);
    if(valueOperators.includes(operator) && !value)throw new Error(`${i+1}번째 조건의 비교 값을 입력하세요.`);
    if((field==='startDate'||field==='dueDate') && (operator==='is'||operator==='not') && !/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('날짜 비교 값은 YYYY-MM-DD 형식으로 입력하세요.');
    return {field,operator,value:valueOperators.includes(operator)?value:''};
  });
  const unique=new Set(conditions.map(c=>`${c.field}|${c.operator}|${c.value}`));
  if(unique.size!==conditions.length)throw new Error('동일한 조건을 중복 입력했습니다.');
  return {profileId,name,trigger,match,conditions,actionRuleId};
}
export const DRAFT_PRESETS = [
  {id:'completed-dates',name:'완료 일감의 빈 날짜 보정',actionRuleId:'RULE-006',
   match:'ALL',conditions:[{field:'status',operator:'is',value:'완료'},{field:'startDate',operator:'empty',value:''},{field:'dueDate',operator:'empty',value:''}]},
  {id:'missing-start',name:'시작일 누락 보정',actionRuleId:'RULE-002',match:'ALL',conditions:[{field:'startDate',operator:'empty',value:''}]},
  {id:'missing-due',name:'기한 누락 보정',actionRuleId:'RULE-003',match:'ALL',conditions:[{field:'dueDate',operator:'empty',value:''}]},
  {id:'parent-status',name:'상위 상태 동기화',actionRuleId:'RULE-001',match:'ALL',conditions:[]},
  {id:'parent-due',name:'상위 기한 일치',actionRuleId:'RULE-005',match:'ALL',conditions:[]},
  {id:'epic-components',name:'Epic 컴포넌트 보강',actionRuleId:'RULE-004',match:'ALL',conditions:[{field:'issueType',operator:'is',value:'Epic'}]}
] as const;
export function describeRuleDraft(input:RuleDraftInput):string {
  const prefix=input.trigger==='SCHEDULED'?'예약 실행 시':'수동 실행 시';
  const parts=input.conditions.map(c=>{
    const field=CONDITION_FIELDS[c.field],op=CONDITION_OPERATORS[c.operator];
    return c.operator==='empty'||c.operator==='notEmpty'?`${field} ${op}`:`${field} ${op} "${c.value}"`;
  });
  const joiner=input.match==='ALL'?' 그리고 ':' 또는 ';
  const conditionText=parts.length?parts.join(joiner):'추가 제한 조건 없음';
  return `${prefix} · ${conditionText} → ${input.actionRuleId} 적용 후보 (초안, 실행 불가)`;
}
export const RULE_DESIGNER_SCHEMA = {fields:CONDITION_FIELDS,operators:CONDITION_OPERATORS,permitted,presets:DRAFT_PRESETS,maxConditions:8,executable:false};
