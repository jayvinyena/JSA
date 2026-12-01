import { validateRuleDraft, CONDITION_FIELDS, CONDITION_OPERATORS } from './rule-drafts.mjs';
const setFields = ['priority', 'assignee', 'startDate', 'dueDate', 'summary'];
const copyFields = ['startDate', 'dueDate', 'priority', 'assignee'];
const clearFields = ['assignee', 'startDate', 'dueDate'];
const dateFields = ['startDate', 'dueDate'];
const labels = { priority: '우선순위', assignee: '담당자', startDate: '시작일', dueDate: '기한', summary: '일감 요약' };
const fields = Object.fromEntries(setFields.map(k => [k, labels[k]]));
const copyOptions = Object.fromEntries(copyFields.map(k => [k, labels[k]]));
const clearOptions = Object.fromEntries(clearFields.map(k => [k, labels[k]]));
const dateOptions = Object.fromEntries(dateFields.map(k => [k, labels[k]]));
export const COMPOSER_SCHEMA = { fields: CONDITION_FIELDS, operators: CONDITION_OPERATORS,
    permitted: { status: ['is', 'not', 'contains'], issueType: ['is', 'not', 'contains'], milestone: ['is', 'not', 'contains', 'empty', 'notEmpty'], component: ['is', 'not', 'contains', 'empty', 'notEmpty'], startDate: ['is', 'not', 'empty', 'notEmpty'], dueDate: ['is', 'not', 'empty', 'notEmpty'], parentKey: ['is', 'not', 'empty', 'notEmpty'] },
    categories: [{ id: 'FIELD', label: '필드' }, { id: 'SCHEDULE', label: '일정' }, { id: 'LABEL', label: '라벨' }, { id: 'COMPONENT', label: '컴포넌트' }, { id: 'STATUS', label: '상태' }],
    actions: [
        { type: 'SET_FIELD', category: 'FIELD', label: '값 설정', fields, hint: '선택한 필드에 값을 입력합니다.' },
        { type: 'CLEAR_FIELD', category: 'FIELD', label: '값 비우기', fields: clearOptions, hint: '담당자·시작일·기한의 값을 비웁니다.' },
        { type: 'COPY_FIELD', category: 'FIELD', label: '다른 필드에서 복사', fields: copyOptions, hint: '같은 종류(날짜 또는 텍스트)의 값만 복사합니다.' },
        { type: 'DATE_OFFSET', category: 'SCHEDULE', label: '오늘 기준 날짜 설정', fields: dateOptions, hint: '서울 기준 오늘에 지정한 일수를 더합니다.' },
        { type: 'SHIFT_DATE', category: 'SCHEDULE', label: '기존 날짜 이동', fields: dateOptions, hint: '일감에 저장된 날짜를 기준으로 ±365일 이동합니다. 빈 날짜는 그대로 둡니다.' },
        { type: 'ADD_LABEL', category: 'LABEL', label: '추가', fields: {}, hint: '기존 라벨을 유지하면서 추가합니다.' },
        { type: 'REMOVE_LABEL', category: 'LABEL', label: '제거', fields: {}, hint: '일치하는 라벨 하나만 제거합니다.' },
        { type: 'REPLACE_LABELS', category: 'LABEL', label: '전체 교체', fields: {}, hint: '기존 라벨을 지우고 지정한 라벨 하나로 교체합니다.' },
        { type: 'ADD_COMPONENT', category: 'COMPONENT', label: '추가', fields: {}, hint: '기존 컴포넌트는 유지합니다.' },
        { type: 'REMOVE_COMPONENT', category: 'COMPONENT', label: '제거', fields: {}, hint: '이름이 일치하는 컴포넌트만 제거합니다.' },
        { type: 'REPLACE_COMPONENTS', category: 'COMPONENT', label: '전체 교체', fields: {}, hint: '기존 컴포넌트를 지우고 지정한 컴포넌트 하나로 교체합니다.' },
        { type: 'TRANSITION_STATUS', category: 'STATUS', label: '목표 상태로 전환', fields: {}, hint: 'DEMO에서는 상태 변경을 계산하고 실제 Jira Workflow는 건드리지 않습니다.' },
    ],
    maxConditions: 8, maxActions: 5, executable: false, simulationMode: 'DEMO_ONLY' };
function dateOk(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s))
    return false; const d = new Date(s + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; }
const dateSet = new Set(dateFields);
function boundedDays(raw) {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < -365 || raw > 365)
        throw new Error('날짜 계산은 ±365일 범위의 정수로 입력하세요.');
    return raw;
}
function validateLabel(value) {
    if (!/^[a-zA-Z0-9가-힣_\-]{1,50}$/.test(value))
        throw new Error('라벨은 1~50자의 문자·숫자·밑줄·하이픈만 허용됩니다.');
}
function validateComponent(value) {
    if (!value || value.length > 80 || /[\x00-\x1f<>]/.test(value))
        throw new Error('컴포넌트 이름은 1~80자이며 줄바꿈과 특수 제어 문자는 허용되지 않습니다.');
}
export function validateComposedRule(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new Error('새 규칙 형식이 올바르지 않습니다.');
    const p = raw;
    const base = validateRuleDraft({ profileId: p.profileId, name: p.name, trigger: p.trigger, match: p.match, conditions: p.conditions, actionRuleId: 'RULE-001' });
    if (!Array.isArray(p.actions) || p.actions.length < 1 || p.actions.length > 5)
        throw new Error('실행 작업은 1~5개를 설정하세요.');
    const actions = p.actions.map((rawAction, i) => {
        if (!rawAction || typeof rawAction !== 'object' || Array.isArray(rawAction))
            throw new Error(`${i + 1}번째 작업 형식이 올바르지 않습니다.`);
        const a = rawAction, type = String(a.type || '');
        const field = String(a.field || ''), value = String(a.value ?? '').trim(), fromField = String(a.fromField || '');
        if (value.length > 120)
            throw new Error('작업 값은 최대 120자입니다.');
        if (type === 'SET_FIELD') {
            if (!setFields.includes(field) || !value)
                throw new Error('필드 입력 작업의 대상과 값을 확인하세요.');
            if (dateSet.has(field) && !dateOk(value))
                throw new Error('날짜 값은 실제 YYYY-MM-DD 날짜여야 합니다.');
            return { type, field, value };
        }
        if (type === 'CLEAR_FIELD') {
            if (!clearFields.includes(field))
                throw new Error('값을 비울 수 있는 필드를 확인하세요.');
            return { type, field };
        }
        if (type === 'COPY_FIELD') {
            if (!copyFields.includes(field) || !copyFields.includes(fromField) || field === fromField)
                throw new Error('복사할 원본과 대상 필드를 확인하세요.');
            if (dateSet.has(field) !== dateSet.has(fromField))
                throw new Error('복사는 날짜→날짜 또는 텍스트→텍스트만 허용됩니다.');
            return { type, field, fromField };
        }
        if (type === 'DATE_OFFSET' || type === 'SHIFT_DATE') {
            if (!dateSet.has(field))
                throw new Error('날짜 변경 대상은 시작일 또는 기한입니다.');
            return { type, field, offsetDays: boundedDays(a.offsetDays) };
        }
        if (type === 'ADD_LABEL' || type === 'REMOVE_LABEL' || type === 'REPLACE_LABELS') {
            validateLabel(value);
            return { type, value };
        }
        if (type === 'ADD_COMPONENT' || type === 'REMOVE_COMPONENT' || type === 'REPLACE_COMPONENTS') {
            validateComponent(value);
            return { type, value };
        }
        if (type === 'TRANSITION_STATUS') {
            if (!value || value.length > 80)
                throw new Error('전환할 목표 상태를 입력하세요.');
            return { type, value };
        }
        throw new Error('지원되지 않는 실행 작업입니다.');
    });
    const writes = new Set();
    for (const a of actions) {
        const labelOp = ['ADD_LABEL', 'REMOVE_LABEL', 'REPLACE_LABELS'].includes(a.type);
        const componentOp = ['ADD_COMPONENT', 'REMOVE_COMPONENT', 'REPLACE_COMPONENTS'].includes(a.type);
        const group = labelOp ? 'labels' : componentOp ? 'components' : a.type === 'TRANSITION_STATUS' ? 'status' : a.field;
        const replace = a.type === 'REPLACE_LABELS' || a.type === 'REPLACE_COMPONENTS';
        const wildcard = `${group}:*`;
        const key = labelOp || componentOp ? (replace ? wildcard : `${group}:${a.value.toLowerCase()}`) : group;
        if (writes.has(key) || ((labelOp || componentOp) && writes.has(wildcard)) || (replace && [...writes].some(w => w.startsWith(`${group}:`))))
            throw new Error('동일한 필드에 충돌하는 실행 작업이 설정되어 있습니다.');
        writes.add(key);
    }
    return { profileId: base.profileId, name: base.name, trigger: base.trigger, match: base.match, conditions: base.conditions, actions };
}
function fieldValue(issue, field) {
    switch (field) {
        case 'milestone': return issue.versions.join(',');
        case 'component': return issue.components.join(',');
        default: return String(issue[field] ?? '');
    }
}
export function conditionMatches(issue, conditions, match) {
    if (!conditions.length)
        return true;
    const checks = conditions.map(c => {
        const v = fieldValue(issue, c.field), desired = c.value.toLowerCase();
        const collection = c.field === 'component' ? issue.components : c.field === 'milestone' ? issue.versions : null;
        const is = collection ? collection.some(x => x.toLowerCase() === desired) : v.toLowerCase() === desired;
        switch (c.operator) {
            case 'empty': return !v;
            case 'notEmpty': return !!v;
            case 'is': return is;
            case 'not': return !is;
            case 'contains': return v.toLowerCase().includes(desired);
        }
    });
    return match === 'ALL' ? checks.every(Boolean) : checks.some(Boolean);
}
export function describeAction(a) {
    const field = (f) => labels[f] || f;
    switch (a.type) {
        case 'SET_FIELD': return `${field(a.field)} = ${a.value}`;
        case 'CLEAR_FIELD': return `${field(a.field)} 값 비우기`;
        case 'COPY_FIELD': return `${field(a.field)} ← ${field(a.fromField)}`;
        case 'DATE_OFFSET': return `${field(a.field)} = 오늘 ${a.offsetDays >= 0 ? '+' : ''}${a.offsetDays}일`;
        case 'SHIFT_DATE': return `${field(a.field)} = 기존 날짜 ${a.offsetDays >= 0 ? '+' : ''}${a.offsetDays}일`;
        case 'ADD_LABEL': return `라벨 +${a.value}`;
        case 'REMOVE_LABEL': return `라벨 -${a.value}`;
        case 'REPLACE_LABELS': return `라벨 전체 교체 → ${a.value}`;
        case 'ADD_COMPONENT': return `컴포넌트 +${a.value}`;
        case 'REMOVE_COMPONENT': return `컴포넌트 -${a.value}`;
        case 'REPLACE_COMPONENTS': return `컴포넌트 전체 교체 → ${a.value}`;
        case 'TRANSITION_STATUS': return `상태 → ${a.value}`;
    }
}
function seoulToday() {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const value = (part) => parts.find(x => x.type === part)?.value || '';
    return `${value('year')}-${value('month')}-${value('day')}`;
}
function addDays(source, days) {
    const d = new Date(source + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
function changeValue(a, issue, referenceDate) {
    const before = fieldValue(issue, a.field || '');
    switch (a.type) {
        case 'SET_FIELD':
        case 'TRANSITION_STATUS': return a.value;
        case 'CLEAR_FIELD': return '';
        case 'COPY_FIELD': return fieldValue(issue, a.fromField);
        case 'DATE_OFFSET': return addDays(referenceDate, a.offsetDays);
        case 'SHIFT_DATE': return dateOk(before) ? addDays(before, a.offsetDays) : before;
        default: return '';
    }
}
export function simulateComposedRule(rule, issues, referenceDate = seoulToday()) {
    if (!dateOk(referenceDate))
        throw new Error('테스트 기준 날짜가 올바르지 않습니다.');
    const matched = issues.filter(i => conditionMatches(i, rule.conditions, rule.match));
    // Evaluate all matched issues (up to Jira snapshot bound), not only the first
    // 50 displayed. A preview changing no fields must not be counted as a mutation.
    let changeIssueCount = 0, unchangedIssueCount = 0, changedActionCount = 0;
    const rows = [];
    for (const issue of matched) {
        const working = { ...issue, labels: [...(issue.labels || [])], components: [...issue.components] };
        const checks = new Set();
        const changes = rule.actions.map(a => {
            const key = ['ADD_LABEL', 'REMOVE_LABEL', 'REPLACE_LABELS'].includes(a.type) ? 'labels' :
                ['ADD_COMPONENT', 'REMOVE_COMPONENT', 'REPLACE_COMPONENTS'].includes(a.type) ? 'components' :
                    a.type === 'TRANSITION_STATUS' ? 'status' : a.field;
            const before = key === 'labels' ? (working.labels || []).join(', ') : key === 'components' ? working.components.join(', ') : fieldValue(working, key);
            let after;
            if (key === 'labels' || key === 'components') {
                const list = key === 'labels' ? [...(working.labels || [])] : [...working.components];
                const match = (item) => item.toLowerCase() === a.value.toLowerCase();
                const next = a.type.startsWith('REPLACE_') ? [a.value] : a.type.startsWith('ADD_') ?
                    (list.some(match) ? list : [...list, a.value]) : list.filter(item => !match(item));
                if (key === 'labels')
                    working.labels = next;
                else
                    working.components = next;
                after = next.join(', ');
            }
            else {
                after = changeValue(a, working, referenceDate);
                working[key] = after;
            }
            // A Jira transition may be meaningful even when the target status has the same name.
            // Never call it a no-op without checking the workflow transition itself.
            const changed = (before || '—') !== (after || '—') || a.type === 'TRANSITION_STATUS';
            if (changed) {
                changedActionCount++;
                if (a.type === 'TRANSITION_STATUS')
                    checks.add('Workflow 전환·필수 입력');
                else if (['ADD_COMPONENT', 'REMOVE_COMPONENT', 'REPLACE_COMPONENTS'].includes(a.type))
                    checks.add('컴포넌트 유효성·편집 권한');
                else
                    checks.add('편집 필드·권한·현재값');
            }
            return { type: a.type, field: key, before: before || '—', after: after || '—', changed, description: describeAction(a) };
        });
        const changeCount = changes.filter(c => c.changed).length;
        if (changeCount > 0)
            changeIssueCount++;
        else
            unchangedIssueCount++;
        if (rows.length < 50)
            rows.push({ issueKey: issue.key, summary: issue.summary, changes,
                hasChanges: changeCount > 0, changeCount, verificationChecks: [...checks] });
    }
    return { mode: 'DEMO_ONLY', sampleCount: issues.length, matchCount: matched.length, referenceDate, rows,
        changeIssueCount, unchangedIssueCount, changedActionCount,
        verificationRequiredCount: changeIssueCount, verificationPerformedCount: 0, appliedCount: 0 };
}
/** G3-C16G read-only preview of a bounded Jira snapshot. Not an executable plan. */
export function simulateReadOnlyJiraRule(rule, issues, snapshot, referenceDate) {
    const simulation = simulateComposedRule(rule, issues, referenceDate);
    return { ...simulation, mode: 'JIRA_READ_ONLY', scopeJql: snapshot.scopeJql,
        partial: snapshot.partial, limit: snapshot.limit, received: snapshot.received, pageCount: snapshot.pageCount || 1,
        scopeComplete: !snapshot.partial, matchCountExact: !snapshot.partial, displayLimit: 50,
        shownCount: simulation.rows.length, hiddenMatchCount: Math.max(0, simulation.matchCount - simulation.rows.length),
        note: '조회 일감의 예상 변경 여부만 분류했습니다. 변경 예상 일감 전부 편집 권한·Workflow·필수값 검증이 필요하며 이 미리보기는 검증을 수행하지 않습니다.',
        executable: false, productionWritesEnabled: false };
}
