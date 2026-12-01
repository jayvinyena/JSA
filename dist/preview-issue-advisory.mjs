import { simulateReadOnlyJiraRule, describeAction } from './composed-rules.mjs';
import { validateIssueKey } from './action-capabilities.mjs';
export const MAX_ISSUE_ADVISORY = 5;
const normalize = (s) => s.trim().toLocaleLowerCase('ko-KR');
const mapField = (p, key) => key === 'startDate' ? p.startDateField : key === 'dueDate' ? p.dueDateField : key;
/** G3-C16G-H4: field operations, component allowed values and transition completeness
 * are advisory evidence ONLY; do not turn them into Jira write authority. */
function actionAdvice(p, action, field, after, meta) {
    let state = 'UNKNOWN';
    let reason = '현재 조회 정보만으로 실제 변경 가능 여부를 확정할 수 없습니다.';
    if (action.type === 'TRANSITION_STATUS') {
        const matching = meta.transitions.filter(t => normalize(t.targetStatus) === normalize(action.value || ''));
        if (matching.length === 0) {
            state = 'UNAVAILABLE';
            reason = '현재 가능한 Workflow 전환 목록에 지정한 목표 상태가 없습니다.';
        }
        else if (matching.some(t => t.fieldsComplete === true && t.requiredFields.length === 0 && !t.defaultedRequiredFields?.length)) {
            state = 'CANDIDATE';
            reason = '목표 상태 전환 후보가 조회됐고 공개된 필수 입력은 없습니다. 숨겨진 Workflow validator 및 실행 성공 여부는 알 수 없습니다.';
        }
        else {
            state = 'UNKNOWN';
            const missing = [...new Set(matching.flatMap(t => [...t.requiredFields, ...(t.defaultedRequiredFields || [])]))];
            reason = missing.length ? '전환 필수 입력 또는 기본값 확인 필요: ' + missing.join(', ') :
                'Workflow 전환 필드 메타데이터가 누락되어 필수 입력 유무를 판단할 수 없습니다.';
        }
    }
    else {
        const jiraField = mapField(p, field);
        if (!meta.editableFieldIds.includes(jiraField)) {
            state = 'UNAVAILABLE';
            reason = `일감 editmeta에 ${jiraField} 편집 필드가 없습니다.`;
        }
        else {
            const details = meta.fieldDetails?.[jiraField];
            // An explicit operation list with no usable operation is evidence of unavailability.
            // An omitted list is not: it must remain UNKNOWN.
            const isAdd = ['ADD_LABEL', 'ADD_COMPONENT'].includes(action.type);
            const isRemove = ['REMOVE_LABEL', 'REMOVE_COMPONENT'].includes(action.type);
            const expected = isAdd ? ['add', 'set'] : isRemove ? ['remove', 'set'] : ['set'];
            const operations = details?.operations;
            const supportedOperation = operations?.some(op => expected.includes(op));
            if (details && operations === null) {
                state = 'UNKNOWN';
                reason = 'editmeta에 필드가 있지만 지원 편집 연산(operations) 정보가 없어 확인이 필요합니다.';
            }
            else if (details && operations && !supportedOperation) {
                state = 'UNAVAILABLE';
                reason = `editmeta의 ${jiraField} 편집 연산에 ${expected.join('/')}이(가) 없습니다.`;
            }
            else if (action.type === 'CLEAR_FIELD' && details?.required === true) {
                state = 'UNAVAILABLE';
                reason = `${jiraField}는 필수 필드로 표시되어 값을 비울 수 없습니다.`;
            }
            else if (action.type === 'REMOVE_COMPONENT' && after === '—' && details?.required !== false) {
                // H5: the simulator proves this action empties the entire component array.
                // A required field cannot be emptied. Missing required metadata is uncertain,
                // never a positive candidate. These results never authorize writes.
                state = details?.required === true ? 'UNAVAILABLE' : 'UNKNOWN';
                reason = details?.required === true ?
                    '컴포넌트는 일감 editmeta의 필수 필드이며, 이 제거 작업 후 남는 컴포넌트가 없습니다.' :
                    '컴포넌트 제거 후 필드가 비게 되지만 editmeta에서 필수 여부가 확인되지 않았습니다.';
            }
            else if (['startDate', 'dueDate'].includes(field) && details && details.schemaType !== 'date') {
                state = details.schemaType ? 'UNAVAILABLE' : 'UNKNOWN';
                reason = details.schemaType ? `설정된 날짜 필드 ${jiraField}의 Jira schema.type이 ${details.schemaType}입니다. 날짜 필드가 아닙니다.` :
                    `설정된 날짜 필드 ${jiraField}의 Jira 날짜형 스키마를 확인할 수 없습니다.`;
            }
            else if (action.type === 'SET_FIELD' && ['assignee', 'priority'].includes(field)) {
                state = 'UNKNOWN';
                reason = '편집 연산 후보는 확인됐지만 계정/우선순위의 Jira 값 식별자를 검증하지 않았습니다.';
            }
            else if (action.type === 'COPY_FIELD') {
                state = 'UNKNOWN';
                reason = '대상 필드는 편집 후보이나 원본 값·필드 타입·실제 반영 가능성은 미확정입니다.';
            }
            else if (['ADD_COMPONENT', 'REMOVE_COMPONENT', 'REPLACE_COMPONENTS'].includes(action.type)) {
                const allowed = details?.allowedValues;
                if (!allowed) {
                    state = 'UNKNOWN';
                    reason = '컴포넌트 허용값(allowedValues)이 없어 프로젝트 ID 매핑을 확인할 수 없습니다.';
                }
                else {
                    const matched = allowed.filter(v => v.name === (action.value || '').trim());
                    if (matched.length === 0 && action.type !== 'REMOVE_COMPONENT') {
                        state = 'UNAVAILABLE';
                        reason = '현재 일감의 컴포넌트 선택 허용값에 지정한 이름이 없습니다.';
                    }
                    else if (matched.length !== 1 || !matched[0].id) {
                        state = 'UNKNOWN';
                        reason = '컴포넌트 이름과 ID가 유일하게 확인되지 않았습니다. 기존 컴포넌트 제거는 별도 확인이 필요할 수 있습니다.';
                    }
                    else if (action.type === 'REMOVE_COMPONENT' && operations && !operations.includes('remove')) {
                        state = 'UNKNOWN';
                        reason = '컴포넌트 ID는 확인됐지만 제거 전용 연산이 없어 기존 목록 보존 방식을 확인해야 합니다.';
                    }
                    else {
                        state = 'CANDIDATE';
                        reason = '일감 허용값에서 컴포넌트 이름과 ID를 유일하게 확인했습니다. 실제 편집 성공은 보장하지 않습니다.';
                    }
                }
            }
            else {
                state = 'CANDIDATE';
                reason = '일감 editmeta에서 대상 필드와 편집 연산 후보를 확인했습니다. 실제 권한·현재값·반영 결과는 보장하지 않습니다.';
            }
        }
    }
    return { type: action.type, field, state, reason };
}
/** Called only by the explicit local UI action. First 5 CHANGED issues in the displayed 50-row preview.
 * Metadata calls: 2 GET per issue, 10 total at most (no automatic retry). Search snapshot is re-read.
 * Errors are UNKNOWN, never permission. 429 stops subsequent metadata calls.
 */
export async function inspectReadOnlyJiraPreview(profile, rule, snapshot, reader) {
    if (profile.sourceMode !== 'JIRA')
        throw new Error('실제 Jira 일감별 확인은 Jira 프로젝트에서만 사용할 수 있습니다.');
    const preview = simulateReadOnlyJiraRule(rule, snapshot.issues, snapshot);
    const selected = preview.rows.filter(row => row.hasChanges).slice(0, MAX_ISSUE_ADVISORY);
    const issues = [];
    let stoppedOnRateLimit = false;
    for (const row of selected) {
        const issueKey = validateIssueKey(profile, row.issueKey);
        try {
            const meta = await reader(issueKey);
            const changes = row.changes.filter(c => c.changed);
            const actions = changes.map(c => {
                const original = rule.actions.find(a => a.type === c.type && describeAction(a) === c.description);
                if (!original)
                    return { type: c.type, field: c.field, state: 'UNKNOWN', reason: '예상 작업을 원본 규칙에 매핑하지 못했습니다.' };
                return actionAdvice(profile, original, c.field, c.after, meta);
            });
            const state = actions.some(a => a.state === 'UNAVAILABLE') ? 'UNAVAILABLE' :
                actions.some(a => a.state === 'UNKNOWN') ? 'UNKNOWN' : 'CANDIDATE';
            issues.push({ issueKey, state, actions, message: state === 'CANDIDATE' ? '메타데이터상 지원 후보 · 실제 변경 가능 확정 아님' : state === 'UNAVAILABLE' ? '적어도 하나의 변경 작업이 현재 메타데이터에서 미지원' : '추가 확인이 필요합니다.' });
        }
        catch (error) {
            const e = error;
            const rateLimit = e.status === 429;
            issues.push({ issueKey, state: 'UNKNOWN', actions: [], message: rateLimit ?
                    'Jira 요청 제한(429)으로 추가 조회 중단 · 나중에 다시 확인' :
                    '읽기 전용 조회 실패 · 편집 가능성 미확정: ' + String(e.message || '조회 오류').slice(0, 140) });
            if (rateLimit) {
                stoppedOnRateLimit = true;
                break;
            }
        }
    }
    const candidateCount = issues.filter(i => i.state === 'CANDIDATE').length;
    const unknownCount = issues.filter(i => i.state === 'UNKNOWN').length;
    const unavailableCount = issues.filter(i => i.state === 'UNAVAILABLE').length;
    return { source: 'JIRA_READ_ONLY', checkedAt: new Date().toISOString(), scopeComplete: !snapshot.partial,
        scopePartial: snapshot.partial, previewChangedCount: preview.changeIssueCount, maxIssues: MAX_ISSUE_ADVISORY,
        reviewedCount: issues.length, candidateCount, unknownCount, unavailableCount,
        coverageLimited: preview.changeIssueCount > issues.length || snapshot.partial || stoppedOnRateLimit,
        stoppedOnRateLimit, issues, canExecute: false, approvalGranted: false, productionWritesEnabled: false, appliedCount: 0,
        note: '조회 시점의 편집 메타데이터·전환 경로만 확인했습니다. 지원 후보는 실행 가능 보증이나 운영 승인 아님. 조회된 상세 50건 중 변경 예상 최대 5건을 확인했으며, 나머지는 미확인입니다.' };
}
