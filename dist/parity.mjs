const required = ['run_id', 'issue_key', 'rule_id', 'action_type', 'target_value', 'status'];
const ruleExp = /^RULE-00[1-6]$/;
function cell(v) { return v == null ? '' : String(v).trim(); }
function keyField(k, r, f) { return `${k}|${r}|${f}`; }
function parseGrid(raw, delim) {
    const result = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (ch === '"') {
            if (quoted && raw[i + 1] === '"') {
                field += '"';
                i++;
            }
            else if (!field || quoted)
                quoted = !quoted;
            else
                field += '"';
        }
        else if (ch === delim && !quoted) {
            row.push(field);
            field = '';
        }
        else if ((ch === '\n' || ch === '\r') && !quoted) {
            if (ch === '\r' && raw[i + 1] === '\n')
                i++;
            row.push(field);
            field = '';
            if (row.some(x => x.trim()))
                result.push(row);
            row = [];
        }
        else
            field += ch;
    }
    if (quoted)
        throw new Error('CSV 따옴표가 닫히지 않았습니다.');
    row.push(field);
    if (row.some(x => x.trim()))
        result.push(row);
    return result;
}
export function parseOperationalExport(raw) {
    if (typeof raw !== 'string' || !raw.trim())
        throw new Error('운영판 Jira_Automation_Work CSV/TSV 데이터를 입력하세요.');
    if (Buffer.byteLength(raw) > 8_000_000)
        throw new Error('운영판 비교 자료는 8MB 이하로 분할해 주세요.');
    const trimmed = raw.trim().replace(/^\uFEFF/, '');
    let all;
    if (trimmed.startsWith('[')) {
        let parsed;
        try {
            parsed = JSON.parse(trimmed);
        }
        catch {
            throw new Error('운영판 JSON 데이터를 읽지 못했습니다.');
        }
        if (!Array.isArray(parsed))
            throw new Error('JSON은 Jira_Automation_Work 행 배열이어야 합니다.');
        all = parsed;
    }
    else {
        const headerLine = trimmed.split(/\r?\n/, 1)[0];
        const delim = headerLine.includes('\t') ? '\t' : ',';
        const grid = parseGrid(trimmed, delim);
        if (grid.length < 2)
            throw new Error('헤더와 한 개 이상의 Work 행이 필요합니다.');
        const headers = grid.shift().map(x => x.trim().replace(/^\uFEFF/, ''));
        const missing = required.filter(k => !headers.includes(k));
        if (missing.length)
            throw new Error(`운영판 Work 내보내기 필수 열이 없습니다: ${missing.join(', ')}`);
        all = grid.map(row => Object.fromEntries(headers.map((h, i) => [h, row[i] || ''])));
    }
    if (!all.length || all.length > 10_000)
        throw new Error('비교 입력 행은 1~10000건이어야 합니다.');
    if (all.some(row => !row || typeof row !== 'object' || Array.isArray(row)))
        throw new Error('운영판 Work 데이터 행 형식이 올바르지 않습니다.');
    const keys = new Set(Object.keys(all[0]));
    for (const k of required)
        if (!keys.has(k))
            throw new Error(`필수 열이 없습니다: ${k}`);
    const runs = new Set(all.map(row => cell(row.run_id)).filter(Boolean));
    if (runs.size !== 1 || all.some(row => !cell(row.run_id)))
        throw new Error('운영판 Work 자료는 하나의 run_id만 포함해야 합니다.');
    const runId = [...runs][0];
    const statuses = new Set(all.map(r => cell(r.status).toUpperCase()));
    if ([...statuses].some(s => !['DRY_RUN', 'SKIP'].includes(s)))
        throw new Error('운영판 Dry Run의 DRY_RUN/SKIP 행만 비교할 수 있습니다. 실제 변경 결과나 미완료 Run은 제외하세요.');
    const rows = all.filter(row => ruleExp.test(cell(row.rule_id)) && /^[A-Z][A-Z0-9_]*-\d+$/i.test(cell(row.issue_key)));
    return { runId, rows, inputCount: all.length, excludedRows: all.length - rows.length };
}
function splitDateRange(value) {
    const matches = value.match(/\d{4}-\d{2}-\d{2}/g) || [];
    return [matches[0] || value, matches[1] || matches[0] || value];
}
function semanticField(ruleId, action) {
    if (action === 'STATUS_TRANSITION' || action === 'TRANSITION_STATUS')
        return 'status';
    if (action === 'SYNC_EPIC_COMPONENTS' || action === 'ADD_COMPONENTS')
        return 'components';
    if (action === 'SET_START_DATE')
        return 'startDate';
    if (['SET_END_DATE', 'SET_DUE_DATE', 'SYNC_PARENT_DUE'].includes(action))
        return 'dueDate';
    if (ruleId === 'RULE-002')
        return 'startDate';
    if (['RULE-003', 'RULE-005'].includes(ruleId))
        return 'dueDate';
    return '';
}
function opsRows(exported) {
    const candidate = [], explicitSkip = [];
    for (const r of exported) {
        const key = cell(r.issue_key).toUpperCase(), rule = cell(r.rule_id), action = cell(r.action_type), status = cell(r.status).toUpperCase();
        let raw = cell(r.target_value);
        let payload = {};
        try {
            payload = JSON.parse(cell(r.payload_json) || '{}');
        }
        catch { /* column may be arbitrary text, value retained */ }
        if (action === 'SET_COMPLETED_DATE_RANGE') {
            const dates = splitDateRange(raw || cell(payload.dateValue));
            for (const [i, field] of ['startDate', 'dueDate'].entries()) {
                const entry = { issueKey: key, ruleId: rule, field, value: dates[i], status, code: action };
                (status === 'DRY_RUN' ? candidate : explicitSkip).push(entry);
            }
        }
        else {
            const field = semanticField(rule, action);
            if (!field) {
                if (status === 'SKIP' && action === 'DATE_MANUAL_EDIT_PROTECTED') {
                    const fields = rule === 'RULE-002' ? ['startDate'] : ['dueDate'];
                    fields.forEach(f => explicitSkip.push({ issueKey: key, ruleId: rule, field: f, value: raw, status, code: action }));
                }
                continue;
            }
            if (field === 'status')
                raw = cell(payload.targetStatus) || raw;
            const entry = { issueKey: key, ruleId: rule, field, value: raw, status, code: action };
            (status === 'DRY_RUN' ? candidate : explicitSkip).push(entry);
        }
    }
    return { candidate, explicitSkip };
}
function localRows(rows) {
    const candidate = [], skips = [];
    for (const e of rows) {
        const rule = (e.ruleName.match(/RULE-00[1-6]/) || [])[0];
        if (!rule)
            continue;
        const status = e.outcome, fields = e.field.includes(',') ? e.field.split(',').map(x => x.trim()) : [e.field];
        for (let i = 0; i < fields.length; i++) {
            const field = fields[i];
            if (!['startDate', 'dueDate', 'status', 'components'].includes(field))
                continue;
            let value = cell(e.after);
            if (fields.length === 2)
                value = splitDateRange(value)[i];
            (status === 'PROPOSED' ? candidate : skips).push({ issueKey: e.issueKey.toUpperCase(), ruleId: rule, field, value, status, code: e.code });
        }
    }
    return { candidate, skips };
}
function equivalent(field, a, b, statusGroups) {
    const x = a.trim().toLowerCase(), y = b.trim().toLowerCase();
    if (x === y)
        return true;
    if (field === 'components')
        return a.split(',').map(v => v.trim().toLowerCase()).filter(Boolean).sort().join('|') === b.split(',').map(v => v.trim().toLowerCase()).filter(Boolean).sort().join('|');
    // Do not equate different statuses by category. A workflow state name may be meaningful.
    // Status translations/mappings must be verified by a human before a parity gate is cleared.
    return false;
}
function indexRows(rows) {
    const m = new Map();
    for (const row of rows) {
        const key = keyField(row.issueKey, row.ruleId, row.field);
        m.set(key, [...(m.get(key) || []), row]);
    }
    return m;
}
export function compareOperationalParity(args) {
    const source = parseOperationalExport(args.exportText);
    const ops = opsRows(source.rows), local = localRows(args.localRows);
    const om = indexRows(ops.candidate), lm = indexRows(local.candidate), os = indexRows(ops.explicitSkip), ls = indexRows(local.skips);
    const keys = new Set([...om.keys(), ...lm.keys()]);
    const rows = [];
    for (const k of [...keys].sort()) {
        const [issueKey, ruleId, field] = k.split('|'), o = om.get(k) || [], l = lm.get(k) || [];
        const opsValue = o[0]?.value || '', localValue = l[0]?.value || '', skipO = os.get(k) || [], skipL = ls.get(k) || [];
        let outcome, reason = '';
        if (o.length > 1 || l.length > 1) {
            outcome = 'DUPLICATE_CONFLICT';
            reason = '동일 일감·규칙·필드에 중복 변경 후보가 존재';
        }
        else if (o.length && l.length) {
            outcome = equivalent(field, opsValue, localValue, args.statusGroups) ? 'MATCH' : 'VALUE_DIFF';
            reason = outcome === 'MATCH' ? '변경 후보값 일치' : '후보값 불일치 · 필드/상태 매핑과 원본 이력 확인 필요';
        }
        else if (o.length) {
            outcome = 'OPS_ONLY';
            reason = skipL.length ? `독립형은 제외: ${skipL[0].code}` : '독립형 변경 후보 없음';
        }
        else if (skipO.length) {
            outcome = 'SKIP_CONFLICT';
            reason = `운영판은 명시적 제외 (${skipO[0].code})인데 독립형은 변경 제안`;
        }
        else {
            outcome = 'LOCAL_ONLY';
            reason = '운영판 변경 후보 없음 · 대상 범위/기록 누락/규칙 결과 확인 필요';
        }
        rows.push({ issueKey, ruleId, field, outcome, opsValue, localValue, opsStatus: o[0]?.status || skipO[0]?.status || 'NONE',
            localStatus: l[0]?.status || skipL[0]?.code || 'NONE', reason });
    }
    const stats = { MATCH: 0, OPS_ONLY: 0, LOCAL_ONLY: 0, VALUE_DIFF: 0, SKIP_CONFLICT: 0, DUPLICATE_CONFLICT: 0 };
    rows.forEach(r => stats[r.outcome]++);
    const differences = rows.filter(r => r.outcome !== 'MATCH').length;
    const sourceDays = [...new Set(source.rows.map(r => cell(r.created_at).match(/\d{4}-\d{2}-\d{2}/)?.[0]).filter(Boolean))];
    const localDay = cell(args.localCreatedAt).slice(0, 10);
    const dayMismatch = !!localDay && sourceDays.length > 0 && sourceDays.some(d => d !== localDay);
    const gate = !rows.length ? 'INPUT_NOT_COMPARABLE' : differences ? 'DIFFERENCES_FOUND' : args.confirmedScope && !dayMismatch ? 'REVIEW_REQUIRED' : 'SCOPE_UNVERIFIED';
    const warnings = [
        dayMismatch ? `실행일 불일치: 운영판 ${sourceDays.join(', ')} / 로컬 ${localDay}. 동일 시점이라고 판단할 수 없습니다.` : '',
        '이 비교는 변경 후보의 일감·규칙·필드·후보값만 비교합니다. 운영판에서 기록하지 않은 일반 SKIP은 동등성 증거가 아닙니다.',
        '동일 Jira 데이터 스냅샷을 기술적으로 입증할 수 없으므로 MATCH가 모두 일치해도 최종 PASS로 확정하지 않습니다.',
        !args.confirmedScope ? '비교 대상의 프로젝트·JQL·룰·시점 일치 확인이 체크되지 않았습니다.' : '사용자가 비교 조건 일치를 확인했지만 실제 데이터 시점 일치는 별도 검증이 필요합니다.',
        source.excludedRows ? `운영판 SYSTEM 또는 식별 불가능한 ${source.excludedRows}행은 비교에서 제외되었습니다.` : ''
    ].filter(Boolean);
    return { sourceRunId: source.runId, comparedAt: new Date().toISOString(), profileKey: args.profileKey, localRunId: args.localRunId,
        confirmedScope: args.confirmedScope, gate, stats, rows, opsInputCount: source.inputCount, localInputCount: args.localRows.length,
        excludedOpsRows: source.excludedRows, warnings };
}
