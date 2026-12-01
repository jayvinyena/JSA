/** BUILD_MARKER: JSA_LOCAL_G3C16F_H1_V1_5_32_20261110 | issue-scoped read-only metadata action eligibility; never authorizes Jira writes */
import { type Profile } from './domain.mjs';
import { COMPOSER_SCHEMA } from './composed-rules.mjs';

export type CapabilityState = 'CANDIDATE' | 'UNAVAILABLE' | 'UNKNOWN';
export interface CapabilityEntry {type:string;category:string;label:string;state:CapabilityState;reason:string;fieldStates?:Record<string,CapabilityState>}
export interface ProjectCapabilities {
  profileId:string;projectKey:string;source:'DEMO_FIXTURE'|'JIRA_READ_ONLY';checkedAt:string;
  actions:CapabilityEntry[];components:string[];statuses:string[];
  note:string;productionWritesEnabled:false;canExecute:false;
}
export interface JiraReadMetadata {fieldIds:string[];components:string[];statuses:string[]}
const requiredIds:Record<string,string>={priority:'priority',assignee:'assignee',summary:'summary',startDate:'__PROFILE_START__',dueDate:'__PROFILE_DUE__'};
const relevant=(profile:Profile,key:string)=>key==='startDate'?profile.startDateField:key==='dueDate'?profile.dueDateField:requiredIds[key]||key;
export function resolveProjectCapabilities(profile:Profile,metadata:JiraReadMetadata|null=null):ProjectCapabilities {
  const demo=profile.sourceMode==='DEMO';
  if(!demo && !metadata)throw new Error('Jira 프로젝트 판정에는 읽기 전용 메타데이터가 필요합니다.');
  const ids=new Set(metadata?.fieldIds||[]);
  const mapped=(name:string):CapabilityState=>demo?'CANDIDATE':ids.has(relevant(profile,name))?'CANDIDATE':'UNAVAILABLE';
  const statusNames=[...new Set(metadata?.statuses||[])].filter(Boolean).slice(0,250);
  const componentNames=[...new Set(metadata?.components||[])].filter(Boolean).slice(0,250);
  const actions=COMPOSER_SCHEMA.actions.map(action=>{
    const fieldStates=Object.fromEntries(Object.keys(action.fields||{}).map(k=>[k,mapped(k)]));
    let state:CapabilityState;
    let reason:string;
    if(action.category==='FIELD'||action.category==='SCHEDULE'){
      const states=Object.values(fieldStates);
      state=states.includes('CANDIDATE')?'CANDIDATE':'UNAVAILABLE';
      reason=demo?'DEMO 샘플 변경 전후 계산 가능':state==='UNAVAILABLE'?'필요한 필드가 Jira 필드 조회에서 확인되지 않았습니다.':'필드 조회에서 발견됨 · 해당 일감의 편집 가능 여부는 아직 확인 전';
    }else if(action.category==='LABEL'||action.category==='COMPONENT'){
      state=mapped(action.category==='LABEL'?'labels':'components');
      reason=demo?'DEMO 샘플 변경 전후 계산 가능':state==='UNAVAILABLE'?'해당 필드가 Jira 필드 조회에 없습니다.':
        (action.category==='COMPONENT'&&componentNames.length===0?'프로젝트에 등록된 컴포넌트 없음 · 실제 편집 가능 여부는 미확인':'필드 확인됨 · 일감별 편집 가능 여부는 미확인');
    }else{
      state=demo?'CANDIDATE':statusNames.length?'UNKNOWN':'UNKNOWN';
      reason=demo?'DEMO 샘플 상태 변경 계산 가능':statusNames.length?'프로젝트 상태 조회됨 · 전환 가능 여부는 일감별 Workflow 확인 필요':'상태 전환은 일감별 Workflow 확인 필요';
    }
    return {type:action.type,category:action.category,label:action.label,state,reason,fieldStates};
  });
  return {profileId:profile.id,projectKey:profile.projectKey,source:demo?'DEMO_FIXTURE':'JIRA_READ_ONLY',checkedAt:new Date().toISOString(),
    actions,components:componentNames,statuses:statusNames,
    note:demo?'DEMO는 정적 샘플 기준입니다.':
      'Jira 필드·컴포넌트·상태를 읽기 전용으로 확인했습니다. 지원 후보는 실제 편집 권한을 뜻하지 않습니다. 상태 전환과 필드 수정은 일감별 추가 검증이 필요합니다.',
    productionWritesEnabled:false,canExecute:false};
}


/** G3-C16F-H1: issue-specific advice; never an authorization or execution contract. */
/** Advisory-only Jira metadata. Optional additions preserve previously saved / test data shapes. */
export interface IssueReadFieldDetail {
  operations:string[]|null; // null: Jira did not provide operations, never claim support
  allowedValues:Array<{id:string;name:string}>|null; // null: not provided / unparseable
  required:boolean|null;
  schemaType?:string|null;
}
export interface IssueReadMetadata {
  editableFieldIds:string[];
  fieldDetails?:Record<string,IssueReadFieldDetail>;
  transitions:Array<{id:string;targetStatus:string;requiredFields:string[];
    defaultedRequiredFields?:string[];fieldsComplete?:boolean}>;
}
export interface IssueCapabilities {
  profileId:string;projectKey:string;issueKey:string;source:'DEMO_FIXTURE'|'JIRA_READ_ONLY';checkedAt:string;
  actions:CapabilityEntry[];
  transitions:Array<{targetStatus:string;requiredFields:string[];state:CapabilityState}>;
  note:string;productionWritesEnabled:false;canExecute:false;
}
export function validateIssueKey(profile:Profile,input:unknown):string {
  const value=typeof input==='string'?input.trim().toUpperCase():'';
  if(value.length>80 || !/^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/.test(value) || value.split('-')[0]!==profile.projectKey.toUpperCase())
    throw new Error(`선택된 프로젝트(${profile.projectKey})의 일감 키만 조회할 수 있습니다. 예: ${profile.projectKey}-123`);
  return value;
}
export function resolveIssueCapabilities(profile:Profile,key:string,metadata:IssueReadMetadata|null):IssueCapabilities {
  const issueKey=validateIssueKey(profile,key);
  const demo=profile.sourceMode==='DEMO';
  if(!demo && !metadata)throw new Error('Jira 일감별 판정에는 editmeta와 Workflow 조회 결과가 필요합니다.');
  const editable=new Set(metadata?.editableFieldIds||[]);
  const transitions=(metadata?.transitions||[]).map(t=>({
    targetStatus:t.targetStatus,requiredFields:t.requiredFields,
    state:((t.requiredFields.length||t.defaultedRequiredFields?.length||t.fieldsComplete!==true)?'UNKNOWN':'CANDIDATE') as CapabilityState
  }));
  const actions=COMPOSER_SCHEMA.actions.map(action=>{
    const fieldStates=Object.fromEntries(Object.keys(action.fields||{}).map(field=>[field,
      (demo?'CANDIDATE':editable.has(relevant(profile,field))?'CANDIDATE':'UNAVAILABLE') as CapabilityState]));
    let state:CapabilityState='UNKNOWN';let reason='';
    if(demo){state='CANDIDATE';reason='DEMO 샘플 계산 전용 · Jira 실행 권한 아님';}
    else if(action.category==='FIELD'||action.category==='SCHEDULE'){
      state=Object.values(fieldStates).includes('CANDIDATE')?'CANDIDATE':'UNAVAILABLE';
      reason=state==='CANDIDATE'?'일감 editmeta에서 일부 대상 필드의 편집 후보 확인 · 대상 필드별로 확인하세요.':'이 일감의 editmeta에 대상 편집 필드가 없습니다.';
      if(action.type==='COPY_FIELD' && state==='CANDIDATE'){
        state='UNKNOWN';reason='대상 필드 편집 가능성 확인 · 원본 필드 값 조회 및 타입 검증은 별도 필요';
      }
    }else if(action.category==='LABEL'||action.category==='COMPONENT'){
      state=editable.has(action.category==='LABEL'?'labels':'components')?'CANDIDATE':'UNAVAILABLE';
      reason=state==='CANDIDATE'?'일감 editmeta에 필드 확인 · 값·권한·컨텍스트는 실행 전 별도 검증 필요':'일감 editmeta에 편집 필드가 없음';
    }else {
      state=transitions.length?'UNKNOWN':'UNAVAILABLE';
      reason=transitions.length?'현재 가능한 전환 경로를 조회했습니다. 목표 상태와 필수 입력 항목을 확인하세요.':'현재 가능한 전환이 조회되지 않았습니다.';
    }
    return {type:action.type,category:action.category,label:action.label,state,reason,fieldStates};
  });
  return {profileId:profile.id,projectKey:profile.projectKey,issueKey,
    source:demo?'DEMO_FIXTURE':'JIRA_READ_ONLY',checkedAt:new Date().toISOString(),actions,transitions,
    note:demo?'DEMO 샘플 기준이며 실제 편집 권한을 의미하지 않습니다.':'조회 시점의 일감 editmeta 및 가능한 Workflow 전환만 확인했습니다. 실행 직전 조건·권한·필드 값이 바뀔 수 있으며 실행 승인으로 사용하지 않습니다.',
    productionWritesEnabled:false,canExecute:false};
}
