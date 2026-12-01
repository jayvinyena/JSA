import { validateIssueKey } from './action-capabilities.mjs';
const checkedFields = (p) => [
    { id: 'summary', label: '요약' }, { id: 'assignee', label: '담당자' },
    { id: 'priority', label: '우선순위' }, { id: 'labels', label: 'Jira Labels' },
    { id: 'components', label: '컴포넌트' },
    { id: p.startDateField, label: '시작 날짜' }, { id: p.dueDateField, label: '기한' }
];
/** Report deliberately excludes account names, tokens, raw issue data and raw Jira responses.
 * An editmeta field being listed is NOT proof that an update will succeed.
 */
export function buildIssueAcceptanceEvidence(profile, issueKey, meta) {
    const key = validateIssueKey(profile, issueKey);
    if (profile.sourceMode !== 'JIRA')
        throw new Error('실제 Jira 연결 프로필에서만 READ-ONLY Acceptance를 생성할 수 있습니다.');
    const edited = new Set(meta.editableFieldIds);
    const fields = checkedFields(profile).map(f => {
        const present = edited.has(f.id);
        const detail = meta.fieldDetails?.[f.id];
        const operations = present && Array.isArray(detail?.operations) ? detail.operations : [];
        const operationsKnown = present && Array.isArray(detail?.operations);
        const allowed = present && Array.isArray(detail?.allowedValues) ? detail.allowedValues : null;
        return { fieldId: f.id, label: f.label, editmetaPresent: present,
            operationsKnown, operations, required: present && typeof detail?.required === 'boolean' ? detail.required : null,
            schemaType: present && typeof detail?.schemaType === 'string' ? detail.schemaType : null,
            allowedValuesKnown: allowed !== null, allowedValuesCount: allowed?.length ?? null,
            // Named component probes only. No full Jira field payload or personal info.
            componentProbes: f.id === 'components' && allowed ? ['Managing', '레벨'].map(name => {
                const match = allowed.filter(x => x.name === name && x.id);
                return { name, matches: match.length, componentId: match.length === 1 ? match[0].id : null };
            }) : [] };
    });
    const transitions = meta.transitions.map(t => ({ targetStatus: t.targetStatus,
        fieldsComplete: t.fieldsComplete === true,
        requiredFields: [...t.requiredFields], defaultedRequiredFields: [...(t.defaultedRequiredFields || [])] }));
    const incompleteCount = fields.filter(f => f.editmetaPresent && !f.operationsKnown).length +
        transitions.filter(t => !t.fieldsComplete).length;
    return { contract: 'G3C16G_H6_EDITMETA_READONLY_V1', source: 'JIRA_READ_ONLY', projectKey: profile.projectKey,
        issueKey: key, checkedAt: new Date().toISOString(), fields, transitions,
        completeness: { requestedFields: fields.length, presentFields: fields.filter(f => f.editmetaPresent).length,
            incompleteMetadataItems: incompleteCount },
        advisoryOnly: true, canExecute: false, approvalGranted: false, productionWritesEnabled: false, appliedCount: 0,
        note: 'GET editmeta와 현재 가능한 GET transitions의 제한된 요약입니다. 숨겨진 validator·실제 수정 권한·동시성·실행 성공은 확인되지 않습니다.' };
}
