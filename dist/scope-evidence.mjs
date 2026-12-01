import { buildScopedJql } from './domain.mjs';
export const BASE_RULE_IDS = ['RULE-001', 'RULE-002', 'RULE-003', 'RULE-004', 'RULE-005', 'RULE-006'];
const compareKeys = ['accountId', 'jiraBaseUrl', 'projectKey', 'extraJql', 'startDateField', 'dueDateField', 'milestoneField', 'targetMilestone',
    'scopeToMilestone', 'doneStatuses', 'progressStatuses', 'excludedStatuses', 'allowedEditorEmails', 'allowedEditorDisplayNames', 'enabledRules'];
const freezeValue = (value) => JSON.stringify(value ?? null);
export function buildRunScopeEvidence(profile, run, activeProfile) {
    const changedFields = activeProfile ? compareKeys.filter(key => freezeValue(profile[key]) !== freezeValue(activeProfile[key])) : [];
    const enabledRules = [...run.enabledRules];
    const disabledRules = BASE_RULE_IDS.filter(id => !enabledRules.includes(id));
    const scoped = profile.scopeToMilestone === true;
    const target = String(profile.targetMilestone || '').trim();
    const effectiveJql = buildScopedJql(profile); // Generated from the frozen per-run profile, never the mutable profile UI.
    let nextAction = '운영판 CSV 및 동일 시점·동일 조건 확인 후 후보값 비교를 진행하세요.';
    if (run.truncated)
        nextAction = `조회 ${run.issueCount}/${run.issueLimit}건에서 상한에 도달했습니다. 프로젝트 설정에서 마일스톤 범위를 좁히고 저장한 뒤 반드시 새 Dry Run을 생성하세요.`;
    else if (changedFields.length)
        nextAction = '실행 이후 프로필 설정이 변경됐습니다. 변경된 조건을 적용하려면 반드시 새 Dry Run을 생성하세요.';
    else if (!scoped)
        nextAction = '마일스톤 범위가 OFF입니다. 특정 마일스톤만 검증하려면 프로젝트 설정에서 필터를 켜고 새 Dry Run을 생성하세요.';
    return { runId: run.id, projectKey: run.projectKey, runCreatedAt: run.createdAt, sourceMode: String(profile.sourceMode || ''),
        effectiveJql, milestoneScoped: scoped, milestoneField: profile.milestoneField, targetMilestone: target,
        issueLimit: run.issueLimit, issueCount: run.issueCount, truncated: run.truncated, hasMoreAtLimit: run.truncated,
        enabledRules, disabledRules, profileChangedAfterRun: changedFields.length > 0, changedFields, nextAction };
}
