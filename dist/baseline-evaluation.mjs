import { validIsoDay } from './evaluation.mjs';
import { conditionMatches } from './composed-rules.mjs';
import { RULE_CATALOG } from './rule-catalog.mjs';
const normalized = (v) => v.trim().toLocaleLowerCase();
const same = (a, b) => normalized(a) === normalized(b);
function has(list, status) { return list.some(v => same(v, status)); }
function latest(values) { return values.filter(validIsoDay).sort().at(-1) || ''; }
function earliest(values) { return values.filter(validIsoDay).sort()[0] || ''; }
function isEpic(i) { return ['epic', '에픽'].includes(normalized(i.issueType)); }
function isTaskOrEpic(i) { return ['epic', '에픽', 'task', '작업'].includes(normalized(i.issueType)); }
/** Exact version or a shorthand with a word boundary: 'M5' matches 'M5 (Pre-Production)', not 'M50'. */
function matchesMilestone(versions, target) {
    const wanted = normalized(target);
    return !wanted || versions.some(v => { const actual = normalized(v); return actual === wanted || actual.startsWith(wanted + ' '); });
}
function allowedDateEdit(profile, issue, field) {
    if (!issue.dateHistoryComplete)
        return { ok: false, code: 'DATE_CHANGELOG_NOT_LOADED', reason: '날짜 변경 이력이 완전히 수집되지 않아 수정 차단' };
    const editor = issue.latestDateEditors?.[field];
    if (!editor)
        return { ok: true, code: 'OK', reason: '날짜 수정 이력 없음' };
    const allowedById = !!editor.accountId && !!issue.allowedEditorAccountIds?.includes(editor.accountId);
    const allowedByEmail = !!editor.email && profile.allowedEditorEmails.some(x => same(x, editor.email));
    const allowedByName = !!editor.displayName && profile.allowedEditorDisplayNames.some(x => same(x, editor.displayName));
    if (allowedById || allowedByEmail || allowedByName)
        return { ok: true, code: 'OK', reason: '허용된 마지막 수정자' };
    return { ok: false, code: 'DATE_MANUAL_EDIT_PROTECTED', reason: `마지막 수정자 보호: ${editor.displayName || editor.accountId || '식별 불가'} · 허용 목록에 없음` };
}
function before(i, field) { if (field === 'components')
    return i.components.join(', '); return String(i[field] || ''); }
export function evaluateBaseline(profile, issues, snapshot, options) {
    const original = new Map(issues.map(i => [i.key, i]));
    const copy = new Map(issues.map(i => [i.key, { ...i, components: [...i.components] }]));
    const children = new Map();
    for (const i of issues)
        if (i.parentKey && copy.has(i.parentKey))
            children.set(i.parentKey, [...(children.get(i.parentKey) || []), i.key]);
    // G3-C10H2: an absent parent does not invalidate unrelated branches. A
    // truncated/unverified project scan still blocks globally (unchanged safety).
    const missingParentRefs = issues.filter(i => i.parentKey && !copy.has(i.parentKey));
    const globallyIncomplete = !options.hierarchyVerified && (options.truncated || !!profile.extraJql.trim());
    const brokenBranchRoots = new Map();
    for (const issue of missingParentRefs)
        brokenBranchRoots.set(issue.key, issue);
    const brokenBranches = new Map();
    const markBroken = (key, root) => {
        if (brokenBranches.has(key))
            return;
        brokenBranches.set(key, root);
        for (const child of children.get(key) || [])
            markBroken(child, root);
    };
    for (const root of missingParentRefs)
        markBroken(root.key, root);
    const incompleteHierarchyReason = (issue) => {
        const causes = [];
        if (!options.hierarchyVerified && options.truncated)
            causes.push(`조회 상한 도달: 수집된 ${issues.length}건만으로 전체 계층을 확인할 수 없음`);
        if (!options.hierarchyVerified && profile.extraJql.trim())
            causes.push('추가 JQL 조회 범위가 적용되었으나 전체 계층 검증이 완료되지 않음');
        const broken = brokenBranches.get(issue.key);
        if (broken) {
            const own = broken.key === issue.key;
            causes.push(own
                ? `해당 일감의 상위 ${broken.parentKey}가 전체 프로젝트 조회 및 보완 조회 후에도 확인되지 않음 (접근 권한·삭제·보관 여부 확인 필요)`
                : `관련 계층의 ${broken.key} → ${broken.parentKey} 참조가 확인되지 않음; 현재 일감은 해당 계층에 속함`);
        }
        return `${causes.join(' · ')} · ${globallyIncomplete ? '전체 범위 계층 판정 보류' : '해당 계층의 자동 변경 후보만 안전 차단'}`;
    };
    const results = new Map(issues.map(i => [i.key, []]));
    const rules = RULE_CATALOG.filter(rule => snapshot.rules.includes(rule.id)).sort((a, b) => a.order - b.order);
    const recurse = (key, visited = new Set()) => {
        if (visited.has(key))
            return [];
        visited.add(key);
        return (children.get(key) || []).flatMap(child => [child, ...recurse(child, visited)]);
    };
    const depth = (key, seen = new Set()) => {
        if (seen.has(key))
            return 0;
        seen.add(key);
        const p = copy.get(key)?.parentKey;
        return p && copy.has(p) ? 1 + depth(p, seen) : 0;
    };
    const bottomUp = [...issues].sort((a, b) => depth(b.key) - depth(a.key) || a.key.localeCompare(b.key));
    const metaIndex = new Map(rules.map((r, i) => [r.id, i]));
    let proposed = 0;
    const emit = (source, ruleId, field, after, code, reason, actionType) => {
        const rule = RULE_CATALOG.find(r => r.id === ruleId);
        let outcome = code === 'CANDIDATE' ? 'PROPOSED' : 'SKIP';
        const draft = snapshot.filters[ruleId];
        if (draft && !conditionMatches(original.get(source.key), draft.conditions, draft.match)) {
            outcome = 'SKIP';
            code = 'CONDITION_FILTERED';
            reason = '조건 변경에서 저장한 추가 조건과 일치하지 않음';
        }
        const state = copy.get(source.key);
        const row = { issueKey: source.key, ruleName: `${ruleId} · ${rule.name}`,
            actionIndex: metaIndex.get(ruleId) ?? 0, actionType, field,
            before: before(source, field), after, outcome, code, reason };
        results.get(source.key).push(row);
        if (outcome === 'PROPOSED') {
            proposed++;
            if (field === 'components')
                state.components = after.split(', ').filter(Boolean);
            else if (field === 'startDate' || field === 'dueDate' || field === 'status')
                state[field] = after;
        }
    };
    const pending = (issue, ruleId, field, after, actionType, reason) => {
        if (field === 'startDate' || field === 'dueDate') {
            const protection = allowedDateEdit(profile, issue, field);
            if (!protection.ok) {
                emit(issue, ruleId, field, after, protection.code, protection.reason, actionType);
                return;
            }
            const state = copy.get(issue.key);
            if (field === 'dueDate') {
                const startDates = [state.startDate, ...recurse(issue.key).filter(k => !has(profile.excludedStatuses, copy.get(k).status)).map(k => copy.get(k).startDate)].filter(validIsoDay);
                if (startDates.some(v => v > after)) {
                    emit(issue, ruleId, field, after, 'DATE_RANGE_INVALID', '후보 종료일보다 늦은 시작일이 있어 제외', actionType);
                    return;
                }
            }
        }
        emit(issue, ruleId, field, after, 'CANDIDATE', reason, actionType);
    };
    // Rules follow canonical order, while issues within each rule are evaluated bottom-up.
    for (const rule of rules) {
        for (const issue of bottomUp) {
            if (options.targetKeys && !options.targetKeys.has(issue.key))
                continue; // context-only children may not be mutated by the scoped run
            const state = copy.get(issue.key);
            const childKeys = children.get(issue.key) || [];
            const validChildren = childKeys.map(k => copy.get(k)).filter(i => !has(profile.excludedStatuses, i.status));
            const childStarts = validChildren.map(i => i.startDate).filter(validIsoDay);
            const childDues = validChildren.map(i => i.dueDate).filter(validIsoDay);
            const descendants = recurse(issue.key).map(k => copy.get(k));
            const groupRule = ['RULE-001', 'RULE-004', 'RULE-005'].includes(rule.id);
            // Known unrelated branches are never held by another issue's missing parent.
            // For a broken branch, non-Epic RULE-004 and leaf-only rules do not need
            // ancestry at all; retain those safe NOT_APPLICABLE/NO_CHILDREN decisions.
            const hierarchyDependent = rule.id === 'RULE-004' ? isEpic(issue) : childKeys.length > 0;
            const blockForUnknownScope = globallyIncomplete &&
                (groupRule || (['RULE-002', 'RULE-003', 'RULE-006'].includes(rule.id) && childKeys.length > 0));
            const blockForBrokenBranch = brokenBranches.has(issue.key) && hierarchyDependent;
            if (blockForUnknownScope || blockForBrokenBranch) {
                emit(issue, rule.id, '', '', 'INCOMPLETE_HIERARCHY', incompleteHierarchyReason(issue), 'NONE');
                continue;
            }
            if (rule.id === 'RULE-001') {
                if (!childKeys.length) {
                    emit(issue, rule.id, 'status', state.status, 'NO_CHILDREN', '직계 하위 일감 없음', 'NONE');
                    continue;
                }
                // Operating setting JSA_SKIP_EXCLUDED_PARENT=TRUE: never transition a Hold/Spec Out parent.
                if (has(profile.excludedStatuses, state.status)) {
                    emit(issue, rule.id, 'status', state.status, 'EXCLUDED_PARENT_STATUS', `상위 일감 상태 '${state.status}'가 제외 상태에 포함되어 자동 상태 변경하지 않음`, 'NONE');
                    continue;
                }
                if (!validChildren.length) {
                    emit(issue, rule.id, 'status', state.status, 'NO_VALID_CHILDREN', 'Hold/Spec Out 제외 후 유효 하위 없음', 'NONE');
                    continue;
                }
                const allDone = validChildren.every(i => has(profile.doneStatuses, i.status));
                const anyStarted = validChildren.some(i => has(profile.doneStatuses, i.status) || has(profile.progressStatuses, i.status));
                const target = allDone ? profile.doneStatuses[0] : has(profile.doneStatuses, state.status) || anyStarted ? profile.progressStatuses[0] : '';
                if (!target || same(target, state.status)) {
                    emit(issue, rule.id, 'status', state.status, 'NO_CHANGE', '자식 상태 집계 결과 이미 같은 상태', 'NONE');
                    continue;
                }
                emit(issue, rule.id, 'status', target, 'CANDIDATE', allDone ? '유효 하위 모두 완료' : '진행 중/미완료 하위 반영', 'TRANSITION_STATUS');
                continue;
            }
            if (rule.id === 'RULE-006') {
                if (!has(profile.doneStatuses, state.status) || state.dueDate) {
                    const why = [
                        ...(!has(profile.doneStatuses, state.status) ? [`현재 상태 '${state.status}'는 완료 상태가 아님`] : []),
                        ...(state.dueDate ? [`현재 종료일 ${state.dueDate}이 이미 설정됨`] : [])
                    ];
                    emit(issue, rule.id, 'dueDate', state.dueDate, 'NOT_APPLICABLE', why.join(' · '), 'NONE');
                    continue;
                }
                if (childStarts.length || childDues.length) {
                    emit(issue, rule.id, 'dueDate', '', 'ROLLUP_FIRST', '하위 일정이 존재해 RULE-002/003 롤업 우선', 'NONE');
                    continue;
                }
                const completed = issue.lastDoneTransitionDate || '';
                if (!validIsoDay(completed)) {
                    emit(issue, rule.id, 'dueDate', '', 'DONE_TRANSITION_NOT_LOADED', '최근 완료 전환일 이력 없음', 'NONE');
                    continue;
                }
                if (!state.startDate) {
                    const a = allowedDateEdit(profile, issue, 'startDate'), b = allowedDateEdit(profile, issue, 'dueDate');
                    if (!a.ok || !b.ok) {
                        emit(issue, rule.id, 'startDate,dueDate', completed, (!a.ok ? a : b).code, '시작일·기한 동시 보호: ' + (!a.ok ? a : b).reason, 'SET_COMPLETED_DATE_RANGE');
                        continue;
                    }
                    if (descendants.some(x => validIsoDay(x.startDate) && x.startDate > completed)) {
                        emit(issue, rule.id, 'startDate,dueDate', completed, 'DATE_RANGE_INVALID', '후손 시작일이 완료일보다 늦음', 'SET_COMPLETED_DATE_RANGE');
                        continue;
                    }
                    emit(issue, rule.id, 'startDate', completed, 'CANDIDATE', '최근 완료 전환일 기반 시작일·기한 동시 보정(미리보기 첫 필드)', 'SET_COMPLETED_DATE_RANGE');
                    // Same logical action occupies one row to avoid two separate Jira writes.
                    const row = results.get(issue.key).at(-1);
                    row.field = 'startDate,dueDate';
                    row.before = `${issue.startDate || '—'} / ${issue.dueDate || '—'}`;
                    row.after = `${completed} / ${completed}`;
                    if (row.outcome === 'PROPOSED')
                        state.dueDate = completed;
                    continue;
                }
                if (state.startDate > completed) {
                    emit(issue, rule.id, 'dueDate', completed, 'DATE_RANGE_INVALID', '시작일이 완료 전환일보다 늦음', 'SET_DUE_DATE');
                    continue;
                }
                pending(issue, rule.id, 'dueDate', completed, 'SET_DUE_DATE', '완료 전환일 기반 기한 보정');
                continue;
            }
            if (rule.id === 'RULE-002') {
                if (state.startDate) {
                    const why = issue.startDate
                        ? `기존 시작일 ${state.startDate}이 이미 설정되어 변경 불필요`
                        : `앞선 RULE-006이 시작일 ${state.startDate} 보정 후보를 생성하여 중복 제외`;
                    emit(issue, rule.id, 'startDate', state.startDate, 'NO_CHANGE', why, 'NONE');
                    continue;
                }
                const candidate = earliest(childStarts) || ((has(profile.progressStatuses, state.status) || has(profile.doneStatuses, state.status)) ? issue.firstProgressTransitionDate || '' : '');
                if (!validIsoDay(candidate)) {
                    emit(issue, rule.id, 'startDate', '', 'PROGRESS_HISTORY_NOT_LOADED', '하위 시작일·진행 전환일 없음', 'NONE');
                    continue;
                }
                pending(issue, rule.id, 'startDate', candidate, 'SET_START_DATE', '유효 하위 최소 시작일 또는 최초 진행 전환일');
                continue;
            }
            if (rule.id === 'RULE-003') {
                if (state.dueDate) {
                    const why = issue.dueDate
                        ? `기존 종료일 ${state.dueDate}이 이미 설정되어 변경 불필요`
                        : `앞선 RULE-006이 종료일 ${state.dueDate} 보정 후보를 생성하여 중복 제외`;
                    emit(issue, rule.id, 'dueDate', state.dueDate, 'NO_CHANGE', why, 'NONE');
                    continue;
                }
                const candidate = latest(childDues) || (has(profile.doneStatuses, state.status) ? issue.lastDoneTransitionDate || '' : '');
                if (!validIsoDay(candidate)) {
                    emit(issue, rule.id, 'dueDate', '', 'DONE_HISTORY_NOT_LOADED', '하위 기한과 최근 완료 전환일 없음', 'NONE');
                    continue;
                }
                pending(issue, rule.id, 'dueDate', candidate, 'SET_DUE_DATE', '유효 하위 최대 기한 또는 최근 완료일');
                continue;
            }
            if (rule.id === 'RULE-005') {
                // Existing operating rule applies only to Task/Epic parents, never subtasks/custom issue types.
                if (!isTaskOrEpic(issue)) {
                    emit(issue, rule.id, 'dueDate', state.dueDate, 'PARENT_TYPE_NOT_SUPPORTED', `상위 종료일 동기화 대상 유형(Task/Epic)이 아님: ${issue.issueType}`, 'NONE');
                    continue;
                }
                if (!childKeys.length || !childDues.length) {
                    emit(issue, rule.id, 'dueDate', state.dueDate, 'NO_CHILD_DUE', '하위 기한이 없어 기존 값 유지', 'NONE');
                    continue;
                }
                const target = latest(childDues);
                if (state.dueDate === target) {
                    emit(issue, rule.id, 'dueDate', target, 'NO_CHANGE', '하위 최대 기한과 동일', 'NONE');
                    continue;
                }
                pending(issue, rule.id, 'dueDate', target, 'SYNC_PARENT_DUE', '유효 하위 최대 기한 정확히 동기화');
                continue;
            }
            if (rule.id === 'RULE-004') {
                if (!isEpic(issue)) {
                    emit(issue, rule.id, 'components', before(issue, 'components'), 'NOT_EPIC', 'Epic 유형이 아님', 'NONE');
                    continue;
                }
                if (profile.targetMilestone && !matchesMilestone(issue.versions, profile.targetMilestone)) {
                    emit(issue, rule.id, 'components', before(issue, 'components'), 'MILESTONE_MISMATCH', '대상 마일스톤이 아님', 'NONE');
                    continue;
                }
                if (!descendants.length) {
                    emit(issue, rule.id, 'components', before(issue, 'components'), 'NO_DESCENDANTS', '하위 일감 관계가 수집되지 않음', 'NONE');
                    continue;
                }
                const union = [...new Set([...state.components, ...descendants.flatMap(i => i.components)])];
                if (union.length === state.components.length) {
                    emit(issue, rule.id, 'components', before(issue, 'components'), 'NO_CHANGE', '후손 컴포넌트가 이미 모두 포함됨', 'NONE');
                    continue;
                }
                emit(issue, rule.id, 'components', union.join(', '), 'CANDIDATE', '모든 후손 컴포넌트 합집합 · ADD_ONLY', 'ADD_COMPONENTS');
                continue;
            }
        }
    }
    return results;
}
