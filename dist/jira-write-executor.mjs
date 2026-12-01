import { checkCurrentFields } from './live-candidate-recheck.mjs';
/** The server does not import/call this function. Activation and approvals remain out of scope.
 * A caller that eventually invokes it must persist an approval/ledger before doing so.
 * This module only establishes the deterministic single-command safety behavior.
 */
export async function executeOneVerifiedMutation(port, profile, mutation) {
    const asCandidate = { issueKey: mutation.issueKey, actionIndex: mutation.ordinal, ruleName: mutation.ruleName,
        actionType: mutation.actionType, field: mutation.field, before: mutation.before, after: mutation.after, outcome: 'PROPOSED', code: 'CANDIDATE' };
    const initial = await port.fetchMissingParents(profile, [mutation.issueKey]);
    const before = checkCurrentFields(profile, [asCandidate], initial);
    if (before.matched !== 1)
        throw new Error('Jira 적용 직전 현재값 불일치 또는 일감 누락. 새로운 Dry Run이 필요합니다.');
    if (mutation.resolve === 'TRANSITION_ID') {
        const transitions = await port.listAvailableTransitions(profile, mutation.issueKey);
        const matches = transitions.filter(x => x.to.toLowerCase() === mutation.after.toLowerCase());
        if (matches.length !== 1)
            throw new Error('현재 상태에서 목표 상태로 연결된 Jira 전환이 없거나 여러 개입니다. 자동 변경을 차단했습니다.');
        await port.transitionIssueOnce(profile, mutation.issueKey, matches[0].id);
    }
    else if (mutation.resolve === 'COMPONENT_IDS') {
        const names = [...new Set(mutation.after.split(',').map(x => x.trim()).filter(Boolean))];
        const beforeNames = [...new Set(mutation.before.split(',').map(x => x.trim()).filter(Boolean))];
        if (beforeNames.some(n => !names.includes(n)))
            throw new Error('ADD_ONLY 정책: 기존 컴포넌트가 누락되어 변경을 차단했습니다.');
        const ids = await port.resolveProjectComponentIds(profile, names);
        await port.editIssueOnce(profile, mutation.issueKey, { components: ids.map(id => ({ id })) });
    }
    else if (mutation.resolve === 'NONE' && mutation.method === 'PUT' && mutation.body && 'fields' in mutation.body) {
        await port.editIssueOnce(profile, mutation.issueKey, mutation.body.fields);
    }
    else
        throw new Error('실행 계획에 지원되지 않는 요청 형식이 있습니다.');
    // Fail closed. A successful HTTP response alone never establishes applied state.
    const latest = await port.fetchMissingParents(profile, [mutation.issueKey]);
    const after = checkCurrentFields(profile, [asCandidate], latest);
    if (after.alreadyTarget !== 1)
        throw new Error('Jira 요청 이후 목표값을 확인하지 못했습니다. 중복 재시도하지 말고 현재값을 점검하세요.');
    return { outcome: 'APPLIED_VERIFIED', issueKey: mutation.issueKey, field: mutation.field };
}
