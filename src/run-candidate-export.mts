/** BUILD_MARKER: JSA_LOCAL_UXR2_V1_5_83_20261201 | Strict read-only CSV of validated candidate differences. */
import type {DryRunRecord} from './domain.mjs';
import type {CandidateDelta,CandidateDeltaKind} from './run-candidate-diff.mjs';

export const CANDIDATE_CSV_MAX_ROWS=30000;
export const CANDIDATE_CSV_MAX_BYTES=12_000_000;

/** Escape spreadsheet formulas even if a value is preceded by whitespace or Unicode whitespace.
 * Candidate values and rule names may originate from Jira issue content. */
export function safeCsvCell(input:unknown):string {
  const raw=String(input??'');
  const escaped=/^[\s\uFEFF]*[=+\-@]/u.test(raw)||/^[\t\r\n]/.test(raw) ? "'"+raw : raw;
  return '"'+escaped.replace(/"/g,'""')+'"';
}
const kindLabel:Record<CandidateDeltaKind,string>={NEW:'새 후보',REMOVED:'소멸 후보',VALUE_CHANGED:'후보값 변경'};
export interface CandidateCsvInput {
  before:DryRunRecord;after:DryRunRecord;
  rows:CandidateDelta[];kind:CandidateDeltaKind|'ALL';
  issueQuery:string;ruleQuery:string;unfilteredTotal:number;kindTotal:number;
  generatedAt?:string;
}
export function buildCandidateDiffCsv(input:CandidateCsvInput):string {
  if(input.rows.length>CANDIDATE_CSV_MAX_ROWS)
    throw new Error(`CSV 내보내기 제한: 최대 ${CANDIDATE_CSV_MAX_ROWS.toLocaleString('en-US')}건입니다. 검색·필터로 범위를 줄여 주세요.`);
  const table:(string|number|null)[][]=[
    ['구분','항목','값','','','',''],
    ['보고서','설명','JSA Local Dry Run 변경 후보 비교 (읽기 전용)','','','',''],
    ['보고서','생성 시각',input.generatedAt??new Date().toISOString(),'','','',''],
    ['비교','기준 Run ID',input.before.id,'','','',''],
    ['비교','기준 실행 시각',input.before.createdAt,'','','',''],
    ['비교','비교 Run ID',input.after.id,'','','',''],
    ['비교','비교 실행 시각',input.after.createdAt,'','','',''],
    ['비교','프로젝트 키',input.before.projectKey,'','','',''],
    ['비교','실행 유형',String(input.before.runKind??''),'','','',''],
    ['비교','조회 상한',input.before.issueLimit,'','','',''],
    ['비교','조회 범위·룰 스냅샷','동일함 (검증 통과)','','','',''],
    ['검색','변화 유형',input.kind,'','','',''],
    ['검색','일감 키',input.issueQuery||'(전체)','','','',''],
    ['검색','규칙명',input.ruleQuery||'(전체)','','','',''],
    ['집계','전체 변화',input.unfilteredTotal,'','','',''],
    ['집계','유형별 변화',input.kindTotal,'','','',''],
    ['집계','내보낸 행',input.rows.length,'','','',''],
    ['안내','데이터 범위','현재 페이지가 아닌 적용된 필터의 전체 결과','','','',''],
    ['안내','보안','일감 키·규칙명·후보값 등 업무 정보 포함, 파일 보관 주의','','','',''],
    ['안내','의미','변경 후보의 차이이며 Jira 실제 변경·생성·삭제가 아님','','','',''],
    ['','','','','','',''],
    ['변화 유형','일감 키','규칙명','작업 유형','필드','기준 실행 후보값','비교 실행 후보값'],
    ...input.rows.map(row=>[kindLabel[row.kind],row.issueKey,row.ruleName,row.actionType,row.field,row.previousCandidate,row.currentCandidate])
  ];
  const output='\uFEFF'+table.map(row=>row.map(safeCsvCell).join(',')).join('\r\n')+'\r\n';
  if(Buffer.byteLength(output)>CANDIDATE_CSV_MAX_BYTES)
    throw new Error('CSV 내보내기 제한: 파일 크기 12MB를 초과합니다. 검색·필터로 범위를 줄여 주세요.');
  return output;
}
