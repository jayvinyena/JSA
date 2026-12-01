/** BUILD_MARKER: JSA_LOCAL_G3C15_V1_5_20_20261109 | read-only current-field recheck; NO Jira writes */
import type {IssuePreview,Profile} from './domain.mjs';
import type {ChangeCandidate} from './release-preflight.mjs';

export type CurrentFieldVerdict='MATCH'|'CHANGED'|'ALREADY_TARGET'|'NOT_FOUND';
export interface CurrentFieldRow {
  issueKey:string; ruleName:string; field:string; before:string; current:string; after:string;
  verdict:CurrentFieldVerdict; note:string;
}
export interface CurrentFieldRecheck {
  gate:'G3C15_FIELD_MATCH_REVIEW_ONLY'|'G3C15_CURRENT_VALUE_BLOCKED';
  checkedAt:string; comparedCount:number; matched:number; changed:number; alreadyTarget:number; notFound:number;
  sample:CurrentFieldRow[]; readOnly:true; productionWritesEnabled:false; approvalGranted:false;
  note:string;
}
const normalize=(x:unknown)=>String(x??'').trim();
const empty=(x:string)=>x==='—'||x==='-'||x==='null'||x==='undefined'?'':x;
const splitComponents=(s:string)=>[...new Set(s.split(',').map(x=>normalize(x)).filter(Boolean))].sort().join(', ');
function currentValue(issue:IssuePreview,field:string):string {
  switch(field){
    case 'status':return normalize(issue.status);
    case 'startDate':return normalize(issue.startDate);
    case 'dueDate':return normalize(issue.dueDate);
    case 'components':return (issue.components||[]).join(', ');
    case 'startDate,dueDate':return `${normalize(issue.startDate)||'—'} / ${normalize(issue.dueDate)||'—'}`;
    default:throw new Error(`실행 후보에 지원되지 않는 필드가 있습니다: ${field}`);
  }
}
function equivalent(field:string,a:string,b:string):boolean {
  if(field==='components')return splitComponents(a)===splitComponents(b);
  if(field==='startDate,dueDate')return a.split(' / ').map(x=>empty(normalize(x))).join(' / ')===b.split(' / ').map(x=>empty(normalize(x))).join(' / ');
  return empty(normalize(a))===empty(normalize(b));
}
export function checkCurrentFields(profile:Profile,candidates:ChangeCandidate[],liveIssues:IssuePreview[]):CurrentFieldRecheck {
  const found=new Map<string,IssuePreview>();
  for(const item of liveIssues){
    if(!item.key.startsWith(profile.projectKey+'-')||found.has(item.key))throw new Error('Jira 조회 결과에 프로젝트 범위 밖 또는 중복 일감이 있습니다.');
    found.set(item.key,item);
  }
  const rows:CurrentFieldRow[]=candidates.map(c=>{
    const issue=found.get(c.issueKey);
    if(!issue)return {issueKey:c.issueKey,ruleName:c.ruleName,field:c.field,before:c.before,current:'',after:c.after,verdict:'NOT_FOUND' as const,note:'현재 Jira 검색에서 일감을 찾지 못했습니다. 삭제·권한·범위를 확인하세요.'};
    const current=currentValue(issue,c.field);
    const verdict:CurrentFieldVerdict=equivalent(c.field,current,c.after)?'ALREADY_TARGET':
      equivalent(c.field,current,c.before)?'MATCH':'CHANGED';
    return {issueKey:c.issueKey,ruleName:c.ruleName,field:c.field,before:c.before,current,after:c.after,verdict,
      note:verdict==='MATCH'?'대상 필드의 현재값이 Dry Run 당시와 같습니다. 다른 의존성·권한·전환 가능 여부 및 적용 시점의 경합은 별도 검증해야 합니다.':
        verdict==='ALREADY_TARGET'?'이미 후보 목표값입니다. 중복 적용하지 마세요.':'Dry Run 이후 현재 필드값이 다릅니다. 새 Dry Run이 필요합니다.'};
  });
  const count=(v:CurrentFieldVerdict)=>rows.filter(r=>r.verdict===v).length;
  const matched=count('MATCH'),changed=count('CHANGED'),alreadyTarget=count('ALREADY_TARGET'),notFound=count('NOT_FOUND');
  const clean=candidates.length>0&&matched===candidates.length;
  return {gate:clean?'G3C15_FIELD_MATCH_REVIEW_ONLY':'G3C15_CURRENT_VALUE_BLOCKED',checkedAt:new Date().toISOString(),
    comparedCount:rows.length,matched,changed,alreadyTarget,notFound,
    sample:[...rows.filter(x=>x.verdict!=='MATCH'),...rows.filter(x=>x.verdict==='MATCH')].slice(0,15),
    readOnly:true,productionWritesEnabled:false,approvalGranted:false,
    note:clean?'대상 필드의 현재값만 일치합니다. 계층·이력 변동, 상태 전환 권한과 실제 쓰기 직전 경합은 확인하지 않았으므로 운영 승인이나 쓰기 허용을 의미하지 않습니다.':
      '일부 일감이 변경되었거나 조회되지 않습니다. 기존 후보를 사용하지 말고 새 Dry Run을 생성하세요.'};
}
