/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | Dry Run aggregate comparison, no production Jira writes */
export const VERSION = '1.5.87-uxr5b-rules-direct-management';
export const BUILD_MARKER = 'JSA_LOCAL_UXR5B_V1_5_87_20261201';
export const ALL_RULE_IDS = ['RULE-001', 'RULE-006', 'RULE-002', 'RULE-003', 'RULE-005', 'RULE-004'];
export function validateProfile(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        throw new Error('프로젝트 설정 형식이 올바르지 않습니다.');
    const p = input;
    const s = (name, max = 200) => {
        const value = String(p[name] ?? '').trim();
        if (value.length > max)
            throw new Error(`${name} 입력 길이가 너무 깁니다.`);
        return value;
    };
    const list = (name) => {
        if (!Array.isArray(p[name]))
            throw new Error(`${name}에는 목록을 입력해야 합니다.`);
        const entries = p[name].map(x => String(x).trim()).filter(Boolean);
        if (entries.length > 30 || entries.some(x => x.length > 120))
            throw new Error(`${name}의 항목이 허용 범위를 벗어났습니다.`);
        return [...new Set(entries)];
    };
    const sourceMode = p.sourceMode === 'DEMO' ? 'DEMO' : 'JIRA';
    const name = s('name', 100);
    const projectKey = s('projectKey', 30).toUpperCase();
    const jiraBaseUrl = s('jiraBaseUrl', 250).replace(/\/+$/, '');
    const extraJql = s('extraJql', 600);
    if (!name)
        throw new Error('프로젝트 프로필 이름을 입력하세요.');
    if (!/^[A-Z][A-Z0-9_]{1,20}$/.test(projectKey))
        throw new Error('Jira 프로젝트 키가 올바르지 않습니다.');
    let url;
    try {
        url = new URL(jiraBaseUrl);
    }
    catch {
        throw new Error('Jira 주소를 확인하세요.');
    }
    if (sourceMode === 'DEMO' ? jiraBaseUrl !== 'local://demo' : (url.protocol !== 'https:' || !/^[a-z\d-]+\.atlassian\.net$/i.test(url.hostname) || url.username || url.password || url.port || url.search || url.hash || url.pathname !== '/')) {
        throw new Error('Jira 주소는 https://{사이트}.atlassian.net 형식만 허용됩니다.');
    }
    // The project predicate is ALWAYS outside the optional user filter; prevents cross-project reads.
    if (/\bORDER\s+BY\b/i.test(extraJql) || /[\r\n]/.test(extraJql) || /;/.test(extraJql)) {
        throw new Error('추가 JQL에는 ORDER BY, 줄바꿈, 세미콜론을 사용할 수 없습니다.');
    }
    if (extraJql && (extraJql.includes('{') || extraJql.includes('}') || extraJql.includes('/*') || extraJql.includes('--')))
        throw new Error('추가 JQL에 허용되지 않는 문자가 있습니다.');
    // Reject unbalanced grouping/quotes so the mandatory project scope cannot be escaped.
    let depth = 0, quote = '';
    for (let i = 0; i < extraJql.length; i++) {
        const ch = extraJql[i];
        if (quote) {
            if (ch === quote && extraJql[i - 1] !== '\\')
                quote = '';
            continue;
        }
        if (ch === '\"' || ch === "'") {
            quote = ch;
            continue;
        }
        if (ch === '(')
            depth++;
        if (ch === ')' && --depth < 0)
            throw new Error('추가 JQL 괄호가 올바르지 않습니다.');
    }
    if (depth !== 0 || quote)
        throw new Error('추가 JQL 괄호 또는 따옴표가 올바르지 않습니다.');
    const startDateField = s('startDateField', 80) || 'customfield_10015';
    const dueDateField = s('dueDateField', 80) || 'duedate';
    const milestoneField = s('milestoneField', 80) || 'fixVersions';
    for (const [k, v] of Object.entries({ startDateField, dueDateField, milestoneField })) {
        if (!/^(?:customfield_\d+|[a-z][A-Za-z]*)$/.test(v))
            throw new Error(`${k} 필드 ID가 올바르지 않습니다.`);
    }
    const scopeToMilestone = p.scopeToMilestone === true;
    if (scopeToMilestone && !s('targetMilestone', 80))
        throw new Error('마일스톤 범위 제한을 사용하려면 정확한 수정 버전 이름을 입력하세요.');
    if (scopeToMilestone && !(['fixVersions', 'fixVersion'].includes(milestoneField) || /^customfield_\d+$/.test(milestoneField))) {
        throw new Error('마일스톤 범위 제한은 fixVersions 또는 customfield_NNN 필드를 지원합니다.');
    }
    const accountId = s('accountId', 36);
    if (accountId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId))
        throw new Error('Jira 계정 참조 ID가 올바르지 않습니다.');
    const enabledRules = list('enabledRules');
    if (enabledRules.some(id => !ALL_RULE_IDS.includes(id)))
        throw new Error('알 수 없는 규칙 ID가 있습니다.');
    const emailList = list('allowedEditorEmails').map(x => x.toLowerCase());
    if (emailList.some(x => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))
        throw new Error('허용 사용자 이메일 형식이 올바르지 않습니다.');
    return {
        sourceMode, accountId, name, jiraBaseUrl, projectKey, extraJql, startDateField, dueDateField, milestoneField,
        targetMilestone: s('targetMilestone', 80), scopeToMilestone,
        doneStatuses: list('doneStatuses'), progressStatuses: list('progressStatuses'),
        excludedStatuses: list('excludedStatuses'),
        allowedEditorEmails: emailList,
        allowedEditorDisplayNames: list('allowedEditorDisplayNames'), enabledRules
    };
}
export function buildScopedJql(profile) {
    const base = `project = "${profile.projectKey}"`;
    const filters = [];
    if (profile.extraJql)
        filters.push(`(${profile.extraJql})`);
    if (profile.scopeToMilestone) {
        const target = String(profile.targetMilestone || '').trim();
        if (!target)
            throw new Error('마일스톤 범위 제한에 사용할 값을 입력하세요.');
        const field = profile.milestoneField === 'fixVersions' || profile.milestoneField === 'fixVersion'
            ? 'fixVersion' : /^customfield_(\d+)$/.test(profile.milestoneField)
            ? `cf[${profile.milestoneField.slice('customfield_'.length)}]` : null;
        if (!field)
            throw new Error('마일스톤 필드가 JQL 범위 제한을 지원하지 않습니다.');
        // Exact Jira version name is required, e.g. M4 (Pre-Production), not shorthand M4.
        filters.push(`${field} = "${target.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
    }
    return `${base}${filters.map(f => ` AND ${f.startsWith('(') ? f : `(${f})`}`).join('')} ORDER BY key ASC`;
}
export function defaultProfileInput() {
    return {
        sourceMode: 'JIRA', accountId: '', name: '', jiraBaseUrl: '', projectKey: '', extraJql: '',
        startDateField: 'customfield_10015', dueDateField: 'duedate', milestoneField: 'fixVersions', targetMilestone: '', scopeToMilestone: false,
        doneStatuses: ['Done', '완료', 'Closed'], progressStatuses: ['In Progress', '진행 중'], excludedStatuses: ['Hold', 'Spec Out'],
        allowedEditorEmails: [], allowedEditorDisplayNames: [],
        enabledRules: ['RULE-001', 'RULE-006', 'RULE-002', 'RULE-003', 'RULE-004']
    };
}
