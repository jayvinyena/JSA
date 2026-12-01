/** BUILD_MARKER: JSA_LOCAL_G3C10_V1_5_12_20261106 | Reused changelog date formatter, production writes disabled */
import { buildScopedJql } from './domain.mjs';
export class JiraRequestError extends Error {
    status;
    constructor(message, status = 0) {
        super(message);
        this.status = status;
        this.name = 'JiraRequestError';
    }
}
export class JiraClient {
    email;
    token;
    fetcher;
    apiRoot;
    editorIdCache = new Map();
    constructor(email, token, fetcher = fetch, apiRoot) {
        this.email = email;
        this.token = token;
        this.fetcher = fetcher;
        this.apiRoot = apiRoot;
    }
    get hasCredentials() { return !!this.email && !!this.token; }
    async request(profile, path, body, method = 'GET', maxAttempts = 3) {
        if (!this.hasCredentials)
            throw new JiraRequestError('Jira 인증정보가 설정되지 않았습니다. RUN_LOCAL.cmd 실행 시 이메일과 API 토큰을 입력하세요.');
        const url = `${this.apiRoot || profile.jiraBaseUrl}${path}`;
        const headers = {
            'Authorization': `Basic ${Buffer.from(`${this.email}:${this.token}`, 'utf8').toString('base64')}`,
            'Accept': 'application/json', 'Content-Type': 'application/json'
        };
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 25000);
            try {
                const response = await this.fetcher(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal, redirect: 'error' });
                if ((response.status === 429 || response.status === 502 || response.status === 503) && attempt < maxAttempts - 1) {
                    const retryAfter = Number(response.headers.get('retry-after'));
                    const pause = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(10000, retryAfter * 1000) : 500 * (attempt + 1);
                    await new Promise(resolve => setTimeout(resolve, pause));
                    continue;
                }
                if (!response.ok) {
                    let errorLabel = '';
                    try {
                        const json = await response.json();
                        errorLabel = [...(json.errorMessages || []), ...Object.values(json.errors || {})].map(String).join(' / ');
                    }
                    catch { }
                    throw new JiraRequestError(`Jira HTTP ${response.status}${errorLabel ? `: ${errorLabel.slice(0, 250)}` : ''}`, response.status);
                }
                return await response.json();
            }
            catch (error) {
                if (error instanceof JiraRequestError)
                    throw error;
                if (attempt === maxAttempts - 1) {
                    throw new JiraRequestError(error instanceof Error && error.name === 'AbortError' ? 'Jira 요청 시간 초과(25초)' : 'Jira 네트워크 연결에 실패했습니다. 주소·VPN·프록시를 확인하세요.');
                }
                await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
            }
            finally {
                clearTimeout(timeout);
            }
        }
        throw new JiraRequestError('Jira 재시도 횟수를 초과했습니다.');
    }
    /** G3-C16: Restricted write adapter, intentionally NOT wired to any production API route.
     * Never retry an uncertain write: a transport timeout may mean Jira already applied it.
     */
    async sendMutationOnce(profile, key, method, suffix, body) {
        if (!this.hasCredentials)
            throw new JiraRequestError('Jira 인증정보가 없습니다.');
        if (!new RegExp('^' + profile.projectKey + '-[1-9][0-9]*$').test(key))
            throw new JiraRequestError('프로젝트 범위 밖 일감의 변경을 차단합니다.');
        const path = `/rest/api/3/issue/${encodeURIComponent(key)}${suffix}`;
        const url = `${this.apiRoot || profile.jiraBaseUrl}${path}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);
        try {
            const response = await this.fetcher(url, {
                method, headers: { 'Authorization': `Basic ${Buffer.from(`${this.email}:${this.token}`, 'utf8').toString('base64')}`,
                    'Accept': 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify(body), signal: controller.signal, redirect: 'error'
            });
            if (!response.ok) {
                let hint = '';
                try {
                    const j = await response.json();
                    hint = [...(j.errorMessages || []), ...Object.values(j.errors || {})].map(String).join(' / ').slice(0, 250);
                }
                catch { }
                throw new JiraRequestError(`Jira 변경 요청 실패 HTTP ${response.status}${hint ? ': ' + hint : ''}. 자동 재시도하지 않습니다. Jira 현재값을 다시 확인하세요.`, response.status);
            }
            // A Jira successful edit or transition may return HTTP 204 with an empty body.
        }
        catch (error) {
            if (error instanceof JiraRequestError)
                throw error;
            throw new JiraRequestError('Jira 쓰기 요청의 응답을 확인하지 못했습니다. 중복 변경을 피하기 위해 재시도하지 않습니다. Jira 현재값을 확인하세요.');
        }
        finally {
            clearTimeout(timeout);
        }
    }
    async listAvailableTransitions(profile, key) {
        if (!new RegExp('^' + profile.projectKey + '-[1-9][0-9]*$').test(key))
            throw new JiraRequestError('프로젝트 범위 밖 상태 전환은 허용하지 않습니다.');
        const result = await this.request(profile, `/rest/api/3/issue/${encodeURIComponent(key)}/transitions`);
        if (!Array.isArray(result.transitions))
            throw new JiraRequestError('Jira 상태 전환 목록이 올바르지 않습니다.');
        return result.transitions.map((v) => ({ id: String(v.id || ''), to: String(v.to?.name || '') })).filter((v) => v.id && v.to);
    }
    /** G3-C16G-H1: bounded, GET-only, token-paginated preview snapshot.
     * At most 5 pages / 250 issues, never persisted and never an execution plan.
     * Missing completion metadata MUST NOT be interpreted as full coverage.
     */
    async readComposerPreviewIssues(profile, requiredFields, limit = 250, singleAttempt = false) {
        if (profile.sourceMode !== 'JIRA')
            throw new JiraRequestError('실제 Jira 미리보기는 Jira 프로젝트에서만 사용할 수 있습니다.');
        if (!Number.isInteger(limit) || limit < 1 || limit > 250)
            throw new JiraRequestError('Jira 미리보기는 최대 250건까지 조회합니다.');
        const scopeJql = buildScopedJql(profile);
        // The JQL field name "fixVersion" is exposed as "fixVersions" in REST issue fields.
        const restField = (name) => name === 'fixVersion' ? 'fixVersions' : name;
        const requested = [...new Set(requiredFields.map(restField))];
        const required = new Set(requested);
        // Select only fields actually used by this rule. Unrelated custom fields may have
        // incompatible shapes; they must not break a valid label-only or status-only preview.
        const fields = [...new Set(['summary', ...requested])];
        const keyPattern = new RegExp(`^${profile.projectKey}-[1-9][0-9]*$`);
        const seenKeys = new Set();
        const seenTokens = new Set();
        const issues = [];
        let token = null;
        let partial = true;
        let pageCount = 0;
        const names = (value, field) => {
            if (value == null)
                return [];
            if (!Array.isArray(value))
                throw new JiraRequestError(`Jira ${field} 필드 형식이 올바르지 않습니다.`);
            return value.map((entry) => {
                if (!entry || typeof entry !== 'object' || Array.isArray(entry))
                    throw new JiraRequestError(`Jira ${field} 배열의 값 형식이 올바르지 않습니다.`);
                const v = entry;
                const label = v.name ?? v.value;
                if (typeof label !== 'string' || !label.trim())
                    throw new JiraRequestError(`Jira ${field} 배열 값의 이름을 확인할 수 없습니다.`);
                return label.trim();
            });
        };
        const milestoneValues = (f) => {
            const value = f[restField(profile.milestoneField)];
            if (value == null)
                return [];
            if (Array.isArray(value))
                return value.map((entry) => {
                    if (typeof entry === 'string' && entry.trim())
                        return entry.trim();
                    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
                        throw new JiraRequestError('마일스톤 배열의 값 형식이 올바르지 않습니다.');
                    const v = entry, label = v.name ?? v.value;
                    if (typeof label !== 'string' || !label.trim())
                        throw new JiraRequestError('마일스톤 선택값 이름을 확인할 수 없습니다.');
                    return label.trim();
                });
            if (typeof value === 'string')
                return value.trim() ? [value.trim()] : [];
            if (typeof value === 'object') {
                const v = value, label = v.name ?? v.value;
                if (typeof label === 'string' && label.trim())
                    return [label.trim()];
            }
            throw new JiraRequestError('선택한 마일스톤 필드를 미리보기에서 해석할 수 없습니다.');
        };
        const objectName = (value, field) => {
            if (value == null)
                return '';
            if (typeof value !== 'object' || Array.isArray(value))
                throw new JiraRequestError(`Jira ${field} 응답 형식이 올바르지 않습니다.`);
            const name = value.name;
            if (typeof name !== 'string' || !name.trim())
                throw new JiraRequestError(`Jira ${field} 이름을 확인할 수 없습니다.`);
            return name.trim();
        };
        const dateValue = (value, field) => {
            if (value == null)
                return '';
            if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
                Number.isNaN(Date.parse(value + 'T00:00:00Z')) || new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value)
                throw new JiraRequestError(`Jira ${field} 날짜 형식이 YYYY-MM-DD가 아닙니다. 해당 프로젝트 날짜 필드 설정을 확인하세요.`);
            return value;
        };
        while (issues.length < limit && pageCount < 5) {
            const pageSize = Math.min(50, limit - issues.length);
            const params = new URLSearchParams({ jql: scopeJql, fields: fields.join(','), maxResults: String(pageSize) });
            if (token)
                params.set('nextPageToken', token);
            const result = await this.request(profile, `/rest/api/3/search/jql?${params.toString()}`, undefined, 'GET', singleAttempt ? 1 : 3);
            pageCount++;
            if (!Array.isArray(result?.issues) || result.issues.length > pageSize)
                throw new JiraRequestError('Jira 미리보기 페이지의 일감 응답이 올바르지 않습니다.');
            for (const item of result.issues) {
                const key = String(item?.key || '').toUpperCase();
                if (!keyPattern.test(key) || seenKeys.has(key))
                    throw new JiraRequestError('Jira 미리보기 일감이 프로젝트 범위를 벗어나거나 페이지 간 중복되었습니다.');
                seenKeys.add(key);
                const f = item?.fields;
                if (!f || typeof f !== 'object' || Array.isArray(f))
                    throw new JiraRequestError(`Jira 일감 ${key}의 필드 응답이 없습니다.`);
                for (const field of required) {
                    if (!Object.prototype.hasOwnProperty.call(f, field))
                        throw new JiraRequestError(`Jira 일감 ${key}의 필요한 필드(${field})가 조회되지 않았습니다. 프로젝트 필드 설정을 확인하세요.`);
                }
                if (typeof f.summary !== 'string')
                    throw new JiraRequestError(`Jira 일감 ${key}의 요약 필드 형식이 올바르지 않습니다.`);
                const labels = !required.has('labels') ? [] : f.labels == null ? [] : (() => {
                    if (!Array.isArray(f.labels) || f.labels.some(v => typeof v !== 'string'))
                        throw new JiraRequestError(`Jira 일감 ${key}의 라벨 형식이 올바르지 않습니다.`);
                    return f.labels;
                })();
                const assignee = !required.has('assignee') ? '' : f.assignee == null ? '' : (() => {
                    if (typeof f.assignee !== 'object' || Array.isArray(f.assignee))
                        throw new JiraRequestError(`Jira 일감 ${key}의 담당자 형식이 올바르지 않습니다.`);
                    const v = f.assignee, label = v.displayName ?? v.accountId;
                    if (typeof label !== 'string' || !label.trim())
                        throw new JiraRequestError(`Jira 일감 ${key}의 담당자를 확인할 수 없습니다.`);
                    return label;
                })();
                const parent = !required.has('parent') ? '' : f.parent == null ? '' : (() => {
                    if (typeof f.parent !== 'object' || Array.isArray(f.parent) || typeof f.parent.key !== 'string')
                        throw new JiraRequestError(`Jira 일감 ${key}의 상위 일감 형식이 올바르지 않습니다.`);
                    return f.parent.key;
                })();
                const text = (value, field) => {
                    if (value == null)
                        return '';
                    if (typeof value !== 'string')
                        throw new JiraRequestError(`Jira 일감 ${key}의 ${field} 필드가 문자열이 아닙니다.`);
                    return value;
                };
                issues.push({ key, jiraId: String(item?.id ?? ''), summary: f.summary, issueType: required.has('issuetype') ? objectName(f.issuetype, '유형') : '',
                    status: required.has('status') ? objectName(f.status, '상태') : '', parentKey: parent,
                    components: required.has('components') ? names(f.components, '컴포넌트') : [],
                    versions: required.has(restField(profile.milestoneField)) ? milestoneValues(f) : [],
                    startDate: required.has(profile.startDateField) ? dateValue(f[profile.startDateField], profile.startDateField) : '',
                    dueDate: required.has(profile.dueDateField) ? dateValue(f[profile.dueDateField], profile.dueDateField) : '',
                    updated: required.has('updated') ? text(f.updated, 'updated') : '',
                    priority: required.has('priority') ? objectName(f.priority, '우선순위') : '', labels, assignee });
            }
            const next = result.nextPageToken;
            if (next != null && (typeof next !== 'string' || !next.trim() || next.length > 2048))
                throw new JiraRequestError('Jira 다음 페이지 토큰이 올바르지 않습니다.');
            if (result.isLast != null && typeof result.isLast !== 'boolean')
                throw new JiraRequestError('Jira 마지막 페이지 표시가 올바르지 않습니다.');
            if (result.isLast === true) {
                if (next)
                    throw new JiraRequestError('Jira 응답에서 마지막 페이지와 다음 페이지 토큰이 충돌합니다.');
                partial = false;
                break;
            }
            if (next) {
                if (seenTokens.has(next))
                    throw new JiraRequestError('Jira 검색 페이지 토큰이 반복되어 중단했습니다.');
                if (result.issues.length === 0)
                    throw new JiraRequestError('Jira 검색 중간 페이지가 비어 있어 중단했습니다.');
                seenTokens.add(next);
                token = next;
                continue;
            }
            if (result.isLast === false)
                throw new JiraRequestError('Jira 검색 다음 페이지 토큰이 누락되어 불완전한 조회를 중단했습니다.');
            // No isLast / nextPageToken: even a short page cannot prove completeness.
            partial = true;
            break;
        }
        return { issues, scopeJql, partial, limit, received: issues.length, pageCount };
    }
    /** G3-C16F: project-level metadata is advisory ONLY, not issue edit permissions.
     * GET-only, no Jira issues or mutation routes touched.
     */
    async readComposerProjectMetadata(profile) {
        const key = encodeURIComponent(profile.projectKey);
        const [fields, components, statuses] = await Promise.all([
            this.request(profile, '/rest/api/3/field'),
            this.request(profile, `/rest/api/3/project/${key}/components`),
            this.request(profile, `/rest/api/3/project/${key}/statuses`)
        ]);
        if (!Array.isArray(fields) || !Array.isArray(components) || !Array.isArray(statuses))
            throw new JiraRequestError('Jira 프로젝트 필드·컴포넌트·상태 메타데이터 응답을 확인할 수 없습니다.');
        return {
            fieldIds: [...new Set(fields.map((x) => String(x?.id || '')).filter(Boolean))],
            components: [...new Set(components.map((x) => String(x?.name || '')).filter(Boolean))],
            statuses: [...new Set(statuses.flatMap((t) => Array.isArray(t?.statuses) ? t.statuses.map((s) => String(s?.name || '')) : []).filter(Boolean))]
        };
    }
    /** G3-C16F-H1: exact issue GET-only edit metadata and current workflow transitions.
     * This must never be interpreted as permission to mutate; do not use override flags.
     */
    async readComposerIssueMetadata(profile, issueKey, singleAttempt = false) {
        if (!/^[A-Z][A-Z0-9_]*-[1-9][0-9]*$/.test(issueKey) || issueKey.split('-')[0] !== profile.projectKey.toUpperCase())
            throw new JiraRequestError('선택된 프로젝트 범위 밖의 일감은 조회할 수 없습니다.');
        const path = `/rest/api/3/issue/${encodeURIComponent(issueKey)}`;
        const [edit, trans] = await Promise.all([
            this.request(profile, path + '/editmeta', undefined, 'GET', singleAttempt ? 1 : 3),
            this.request(profile, path + '/transitions?expand=transitions.fields', undefined, 'GET', singleAttempt ? 1 : 3)
        ]);
        if (!edit || typeof edit.fields !== 'object' || !edit.fields || Array.isArray(edit.fields) || !Array.isArray(trans?.transitions))
            throw new JiraRequestError('Jira 일감 편집·전환 메타데이터 응답이 올바르지 않습니다.');
        // Preserve field operation/allowed-value evidence for selected composer fields only.
        // Missing metadata remains null/unknown: it must not become a positive permission signal.
        const relevant = new Set(['summary', 'assignee', 'priority', 'labels', 'components', profile.startDateField, profile.dueDateField]);
        const fieldDetails = {};
        for (const [id, raw] of Object.entries(edit.fields)) {
            if (!relevant.has(id))
                continue;
            const f = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
            const operations = Array.isArray(f.operations) && f.operations.every((v) => typeof v === 'string') ?
                f.operations.map((v) => v.toLowerCase()) : null;
            const allowedValues = id === 'components' && Array.isArray(f.allowedValues) &&
                f.allowedValues.every((v) => v !== null && typeof v === 'object' && !Array.isArray(v)) ?
                f.allowedValues.map((v) => ({ id: typeof v.id === 'string' ? v.id : typeof v.id === 'number' ? String(v.id) : '',
                    name: typeof v.name === 'string' ? v.name.trim() : '' })) : null;
            fieldDetails[id] = { operations, allowedValues, required: typeof f.required === 'boolean' ? f.required : null,
                schemaType: typeof f.schema?.type === 'string' ? f.schema.type : null };
        }
        return {
            editableFieldIds: Object.keys(edit.fields), fieldDetails,
            transitions: trans.transitions.filter((t) => t && t.isAvailable !== false && t.id && t.to?.name).map((t) => {
                const fieldsComplete = !!t.fields && typeof t.fields === 'object' && !Array.isArray(t.fields);
                const fieldRows = fieldsComplete ? Object.entries(t.fields) : [];
                return { id: String(t.id), targetStatus: String(t.to.name), fieldsComplete,
                    requiredFields: fieldRows.filter(([, v]) => v?.required === true && v?.hasDefaultValue !== true).map(([k]) => k),
                    defaultedRequiredFields: fieldRows.filter(([, v]) => v?.required === true && v?.hasDefaultValue === true).map(([k]) => k) };
            })
        };
    }
    async resolveProjectComponentIds(profile, names) {
        if (new Set(names).size !== names.length || !names.length || names.length > 60)
            throw new JiraRequestError('컴포넌트 이름 목록이 유효하지 않습니다.');
        const result = await this.request(profile, `/rest/api/3/project/${encodeURIComponent(profile.projectKey)}/components`);
        if (!Array.isArray(result))
            throw new JiraRequestError('프로젝트 컴포넌트 목록이 올바르지 않습니다.');
        return names.map(name => {
            const matches = result.filter((v) => String(v.name || '') === name && String(v.id || ''));
            if (matches.length !== 1)
                throw new JiraRequestError(`컴포넌트 이름과 Jira ID를 유일하게 연결하지 못했습니다: ${name}`);
            return String(matches[0].id);
        });
    }
    async editIssueOnce(profile, key, fields) {
        const allowed = new Set([profile.startDateField, profile.dueDateField, 'components']);
        if (!Object.keys(fields).length || Object.keys(fields).some(x => !allowed.has(x) || x === 'status'))
            throw new JiraRequestError('허용되지 않은 Jira 필드 변경 요청입니다.');
        await this.sendMutationOnce(profile, key, 'PUT', '', { fields });
    }
    async transitionIssueOnce(profile, key, id) {
        if (!/^[0-9]+$/.test(id))
            throw new JiraRequestError('상태 전환 ID 형식이 올바르지 않습니다.');
        await this.sendMutationOnce(profile, key, 'POST', '/transitions', { transition: { id } });
    }
    async testAccountIdentity(profile) {
        const me = await this.request(profile, '/rest/api/3/myself');
        return { displayName: String(me.displayName || ''), accountId: String(me.accountId || ''), emailAddress: String(me.emailAddress || '') };
    }
    async testConnection(profile) {
        const me = await this.request(profile, '/rest/api/3/myself');
        const project = await this.request(profile, `/rest/api/3/project/${encodeURIComponent(profile.projectKey)}`);
        return { displayName: String(me.displayName || ''), accountId: String(me.accountId || ''), projectName: String(project.name || ''), projectKey: String(project.key || profile.projectKey) };
    }
    /** G3-C6: Fast pre-run estimate; this is NOT an exact count and cannot certify scope completion. */
    async estimateIssueCount(profile) {
        const jql = buildScopedJql(profile);
        const result = await this.request(profile, '/rest/api/3/search/approximate-count', { jql }, 'POST');
        if (!Number.isSafeInteger(result?.count) || result.count < 0)
            throw new JiraRequestError('Jira 예상 건수 응답이 올바르지 않습니다.');
        return { count: result.count, jql, approximate: true };
    }
    /** G3-C4: Small read-only probe. This does not certify snapshot equivalence or edit permissions. */
    async probeLiveProject(profile) {
        const connected = await this.testConnection(profile);
        const fieldData = await this.request(profile, '/rest/api/3/field');
        if (!Array.isArray(fieldData))
            throw new JiraRequestError('Jira 필드 목록을 조회할 수 없습니다.');
        const page = await this.fetchIssuePage(profile, null, 5);
        return { site: profile.jiraBaseUrl, projectKey: connected.projectKey, displayName: connected.displayName,
            sampleKeys: page.issues.map(x => x.key), sampleStatuses: [...new Set(page.issues.map(x => x.status))],
            hasMore: !page.isLast, fieldIds: fieldData.map(x => String(x.id || '')).filter(Boolean) };
    }
    async fetchIssuePage(profile, nextPageToken, pageSize = 100, wholeProject = false) {
        if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
            throw new JiraRequestError('페이지 크기는 1~100이어야 합니다.');
        const jql = wholeProject ? `project = "${profile.projectKey}" ORDER BY key ASC` : buildScopedJql(profile);
        const fields = [...new Set(['summary', 'status', 'issuetype', 'parent', 'components', 'fixVersions', 'updated', 'priority', 'labels', 'assignee', profile.startDateField, profile.dueDateField, profile.milestoneField])];
        const data = await this.request(profile, '/rest/api/3/search/jql', {
            jql, fields, maxResults: pageSize, ...(nextPageToken ? { nextPageToken } : {})
        }, 'POST');
        const issues = (Array.isArray(data.issues) ? data.issues : []).map((item) => {
            const f = item.fields || {};
            return { key: String(item.key || ''), jiraId: String(item.id || ''), summary: String(f.summary || ''),
                issueType: String(f.issuetype?.name || ''), status: String(f.status?.name || ''),
                parentKey: String(f.parent?.key || ''),
                components: Array.isArray(f.components) ? f.components.map((x) => String(x.name || '')).filter(Boolean) : [],
                versions: Array.isArray(f.fixVersions) ? f.fixVersions.map((x) => String(x.name || '')).filter(Boolean) : [],
                startDate: String(f[profile.startDateField] || ''), dueDate: String(f[profile.dueDateField] || ''),
                updated: String(f.updated || ''), priority: String(f.priority?.name || ''), labels: Array.isArray(f.labels) ? f.labels.map(String) : [], assignee: String(f.assignee?.displayName || '') };
        });
        const next = typeof data.nextPageToken === 'string' && data.nextPageToken ? data.nextPageToken : null;
        if (next && next === nextPageToken)
            throw new JiraRequestError('Jira 검색 페이지 토큰이 반복됐습니다.');
        const isLast = data.isLast === true || (!next && data.isLast !== false);
        if (!isLast && !next)
            throw new JiraRequestError('Jira가 다음 페이지 토큰을 반환하지 않았습니다. 체크포인트를 보존했습니다.');
        if (issues.length === 0 && !isLast)
            throw new JiraRequestError('비어 있는 Jira 중간 페이지가 반환됐습니다. 체크포인트를 보존했습니다.');
        if (issues.some(i => !i.key))
            throw new JiraRequestError('Jira 일감 키가 누락됐습니다.');
        return { issues, nextPageToken: next, isLast };
    }
    /** G3-C10H2: read-only, bounded same-project lookup for missing scoped ancestors.
     * Unavailable keys remain unresolved. A 403/404 batch error is never interpreted
     * as a successful lookup; checkpoints remain paused for operator review.
     */
    async fetchMissingParents(profile, keys) {
        if (keys.length > 50)
            throw new JiraRequestError('부모 보완 조회는 최대 50개씩만 가능합니다.');
        if (new Set(keys).size !== keys.length || keys.some(k => !new RegExp(`^${profile.projectKey}-[1-9][0-9]*$`).test(k)))
            throw new JiraRequestError('프로젝트 범위 밖의 부모 조회 요청은 허용하지 않습니다.');
        if (!keys.length)
            return [];
        const fields = [...new Set(['summary', 'status', 'issuetype', 'parent', 'components', 'fixVersions', 'updated', 'priority', 'labels', 'assignee',
                profile.startDateField, profile.dueDateField, profile.milestoneField])];
        const data = await this.request(profile, '/rest/api/3/search/jql', {
            jql: `project = "${profile.projectKey}" AND key in (${keys.map(k => `"${k}"`).join(', ')}) ORDER BY key ASC`,
            fields, maxResults: 100
        }, 'POST');
        if (data.nextPageToken || data.isLast === false)
            throw new JiraRequestError('부모 키 조회가 페이지 분할되었습니다. 불완전한 조회를 사용하지 않습니다.');
        const requested = new Set(keys);
        const result = (Array.isArray(data.issues) ? data.issues : []).map((item) => {
            const f = item.fields || {};
            return { key: String(item.key || ''), jiraId: String(item.id || ''), summary: String(f.summary || ''),
                issueType: String(f.issuetype?.name || ''), status: String(f.status?.name || ''), parentKey: String(f.parent?.key || ''),
                components: Array.isArray(f.components) ? f.components.map((x) => String(x.name || '')).filter(Boolean) : [],
                versions: Array.isArray(f.fixVersions) ? f.fixVersions.map((x) => String(x.name || '')).filter(Boolean) : [],
                startDate: String(f[profile.startDateField] || ''), dueDate: String(f[profile.dueDateField] || ''),
                updated: String(f.updated || ''), priority: String(f.priority?.name || ''),
                labels: Array.isArray(f.labels) ? f.labels.map(String) : [], assignee: String(f.assignee?.displayName || '') };
        });
        if (result.some(i => !requested.has(i.key) || !i.jiraId) || new Set(result.map(i => i.key)).size !== result.length)
            throw new JiraRequestError('부모 조회 응답이 요청 키·ID와 일치하지 않습니다.');
        return result;
    }
    async getAllowedEditorAccountIds(profile) {
        const emails = [...new Set(profile.allowedEditorEmails.map(x => x.trim().toLowerCase()).filter(Boolean))];
        if (!emails.length)
            return [];
        const cacheKey = `${profile.jiraBaseUrl}|${emails.sort().join(',')}`;
        const cached = this.editorIdCache.get(cacheKey);
        if (cached)
            return cached;
        const ids = [];
        const me = await this.request(profile, '/rest/api/3/myself');
        for (const email of emails) {
            if (this.email.trim().toLowerCase() === email && me.accountId) {
                ids.push(String(me.accountId));
                continue;
            }
            // Exact email comparison required: do not treat a partial user-search result as trusted.
            const results = await this.request(profile, `/rest/api/3/user/search?query=${encodeURIComponent(email)}&maxResults=100`);
            for (const item of Array.isArray(results) ? results : []) {
                if (String(item.emailAddress || '').trim().toLowerCase() === email && item.accountId)
                    ids.push(String(item.accountId));
            }
        }
        const resolved = [...new Set(ids)];
        this.editorIdCache.set(cacheKey, resolved);
        return resolved;
    }
    /** A complete bulk changelog page-set is required before any date field is considered editable. */
    async fetchAuditedIssues(profile, issues) {
        if (issues.length > 50)
            throw new JiraRequestError('변경 이력 배치는 최대 50개입니다.');
        if (!issues.length)
            return [];
        const allowedAccountIds = await this.getAllowedEditorAccountIds(profile);
        const byId = new Map(issues.filter(x => x.jiraId).map(x => [x.jiraId, x]));
        if (byId.size !== issues.length)
            throw new JiraRequestError('Jira 일감 ID가 누락되어 변경 이력 연결을 중단했습니다.');
        const histories = new Map(issues.map(x => [x.jiraId, []]));
        const tokens = new Set();
        let token;
        for (let page = 0; page < 200; page++) {
            const data = await this.request(profile, '/rest/api/3/changelog/bulkfetch', {
                issueIdsOrKeys: issues.map(x => x.jiraId), fieldIds: [...new Set(['status', profile.startDateField, profile.dueDateField])],
                maxResults: 100, ...(token ? { nextPageToken: token } : {})
            }, 'POST');
            if (!Array.isArray(data.issueChangeLogs))
                throw new JiraRequestError('Jira Bulk Changelog 응답 형식이 올바르지 않습니다.');
            for (const group of data.issueChangeLogs) {
                const id = String(group.issueId || '');
                if (!histories.has(id))
                    throw new JiraRequestError('Jira 변경 이력의 일감 ID가 요청 범위와 다릅니다.');
                if (!Array.isArray(group.changeHistories))
                    throw new JiraRequestError('Jira 변경 이력의 changeHistories가 누락되었습니다.');
                histories.get(id).push(...group.changeHistories);
            }
            const next = typeof data.nextPageToken === 'string' && data.nextPageToken ? data.nextPageToken : undefined;
            if (!next)
                break;
            if (tokens.has(next))
                throw new JiraRequestError('변경 이력 페이지 토큰이 반복됐습니다.');
            if (page === 199)
                throw new JiraRequestError('변경 이력 페이지 제한을 초과했습니다. 불완전한 이력은 저장하지 않습니다.');
            tokens.add(next);
            token = next;
        }
        const seoulDayFormatter = new Intl.DateTimeFormat('en-CA', {
            year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul'
        });
        const day = (v) => {
            const input = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(String(v || ''));
            return Number.isNaN(input.getTime()) ? '' : seoulDayFormatter.format(input);
        };
        const normalize = (s) => String(s || '').trim().toLowerCase();
        return issues.map(issue => {
            const stamp = (v) => typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(String(v || ''));
            const entries = histories.get(issue.jiraId).sort((a, b) => stamp(a.created) - stamp(b.created));
            const editors = {};
            let firstProgress = '', lastDone = '';
            for (const h of entries) {
                const d = day(h.created), author = h.author || {};
                for (const item of h.items || []) {
                    const field = normalize(item.fieldId || item.field);
                    if (field === 'status') {
                        const to = normalize(item.toString);
                        if (d && profile.progressStatuses.some(v => normalize(v) === to) && !firstProgress)
                            firstProgress = d;
                        if (d && profile.doneStatuses.some(v => normalize(v) === to))
                            lastDone = d;
                    }
                    const target = field === normalize(profile.startDateField) ? 'startDate' : field === normalize(profile.dueDateField) ? 'dueDate' : null;
                    if (target)
                        editors[target] = { accountId: String(author.accountId || ''), email: String(author.emailAddress || ''), displayName: String(author.displayName || ''), at: String(h.created || '') };
                }
            }
            return { ...issue, dateHistoryComplete: true, latestDateEditors: editors,
                lastDoneTransitionDate: lastDone, firstProgressTransitionDate: firstProgress,
                allowedEditorAccountIds: allowedAccountIds };
        });
    }
    /** G3-C: read the transitions available RIGHT NOW. This does not execute them. */
    async getAvailableTransitions(profile, issueKey) {
        if (!/^[A-Z][A-Z0-9_]{1,20}-[1-9][0-9]*$/.test(issueKey) || !issueKey.startsWith(profile.projectKey + '-')) {
            throw new JiraRequestError('프로젝트 범위 밖의 상태 전환 조회는 허용하지 않습니다.');
        }
        const data = await this.request(profile, `/rest/api/3/issue/${encodeURIComponent(issueKey)}/transitions?expand=transitions.fields`);
        if (!Array.isArray(data.transitions))
            throw new JiraRequestError('Jira 상태 전환 조회 응답 형식이 올바르지 않습니다.');
        return data.transitions.filter((t) => t && t.isAvailable !== false && t.id && t.to?.name).map((t) => ({
            id: String(t.id), targetStatus: String(t.to.name),
            requiredFields: Object.entries(t.fields || {}).filter(([_, v]) => v?.required === true && v?.hasDefaultValue !== true).map(([k]) => k)
        }));
    }
    async inspect(profile, limit) {
        const safeLimit = Math.max(1, Math.min(1000, Math.floor(limit)));
        const jql = buildScopedJql(profile);
        const fields = [...new Set(['summary', 'status', 'issuetype', 'parent', 'components', 'fixVersions', 'updated', 'priority', 'labels', 'assignee', profile.startDateField, profile.dueDateField, profile.milestoneField])];
        const issues = [];
        let nextPageToken;
        let hasMore = false;
        const tokensSeen = new Set();
        while (issues.length < safeLimit) {
            const maxResults = Math.min(100, safeLimit - issues.length);
            const data = await this.request(profile, '/rest/api/3/search/jql', {
                jql, fields, maxResults, ...(nextPageToken ? { nextPageToken } : {})
            }, 'POST');
            const raw = Array.isArray(data.issues) ? data.issues : [];
            for (const item of raw) {
                const f = item.fields || {};
                issues.push({
                    key: String(item.key || ''), summary: String(f.summary || ''),
                    issueType: String(f.issuetype?.name || ''), status: String(f.status?.name || ''),
                    parentKey: String(f.parent?.key || ''),
                    components: Array.isArray(f.components) ? f.components.map((x) => String(x.name || '')).filter(Boolean) : [],
                    versions: Array.isArray(f.fixVersions) ? f.fixVersions.map((x) => String(x.name || '')).filter(Boolean) : [],
                    startDate: String(f[profile.startDateField] || ''), dueDate: String(f[profile.dueDateField] || ''), updated: String(f.updated || ''), priority: String(f.priority?.name || ''), labels: Array.isArray(f.labels) ? f.labels.map(String) : [], assignee: String(f.assignee?.displayName || '')
                });
                if (issues.length >= safeLimit)
                    break;
            }
            const next = typeof data.nextPageToken === 'string' && data.nextPageToken ? data.nextPageToken : undefined;
            hasMore = !!next || data.isLast === false;
            if (issues.length >= safeLimit || !next || raw.length === 0)
                break;
            if (tokensSeen.has(next))
                throw new JiraRequestError('Jira 검색 페이지 토큰이 반복되었습니다. 조회를 중단합니다.');
            tokensSeen.add(next);
            nextPageToken = next;
        }
        return { issues, count: issues.length, truncated: hasMore, jql };
    }
}
