import { DEMO_ISSUES } from './demo.mjs';
// Exactly one durable step per request. A crash loses at most the uncommitted page,
// never an already committed checkpoint. No PUT/PATCH/DELETE Jira request exists.
export async function advanceDryRun(db, jira, id) {
    const run = db.claimRun(id);
    try {
        if (run.cancelRequested)
            return db.finishStep(id);
        if (run.stage === 'SNAPSHOT') {
            const profile = db.getRunProfile(id); // frozen at run creation, unaffected by profile edits
            const page = profile.sourceMode === 'DEMO' && ['RULE_EVAL', 'BASE_RULE_EVAL'].includes(run.runKind || '')
                ? { issues: DEMO_ISSUES.slice(0, run.issueLimit), nextPageToken: null, isLast: true }
                : await jira.fetchIssuePage(profile, run.nextPageToken, Math.min(100, run.issueLimit - run.issueCount));
            db.commitSnapshotPage(id, page.issues, page.nextPageToken, page.isLast);
        }
        else if (run.stage === 'CONTEXT') {
            const profile = db.getRunProfile(id);
            const page = await jira.fetchIssuePage(profile, run.contextNextPageToken || null, 100, true);
            db.commitContextPage(id, page.issues, page.nextPageToken, page.isLast);
        }
        else if (run.stage === 'PARENTS') {
            const profile = db.getRunProfile(id);
            const missing = db.getParentResolutionBatch(id, 50);
            const found = missing.length ? await jira.fetchMissingParents(profile, missing) : [];
            db.commitParentResolutionBatch(id, missing, found);
        }
        else if (run.stage === 'HISTORY') {
            const profile = db.getRunProfile(id);
            const rows = db.getContextAuditBatch(id, 50);
            const audited = await jira.fetchAuditedIssues(profile, rows);
            db.commitHistoryBatch(id, audited);
        }
        else if (run.stage === 'VERIFY') {
            const profile = db.getRunProfile(id);
            const targets = db.getTransitionVerificationBatch(id, 20);
            // Bounded batches preserve target order and atomic checkpoint: no SQLite commit
            // occurs unless every read-only transition query has succeeded.
            const checks = [];
            for (let start = 0; start < targets.length; start += 3) {
                const slice = targets.slice(start, start + 3);
                const group = await Promise.all(slice.map(async (target) => ({
                    issueKey: target.issueKey, transitions: await jira.getAvailableTransitions(profile, target.issueKey)
                })));
                checks.push(...group);
            }
            db.commitTransitionVerificationBatch(id, checks);
        }
        else if (run.stage === 'LEDGER') {
            db.commitLedgerBatch(id, 100);
        }
        else if (run.stage === 'EVALUATE') {
            db.commitEvaluationBatch(id, 100);
        }
        else {
            throw new Error('이미 완료된 단계입니다.');
        }
        return db.finishStep(id);
    }
    catch (error) {
        db.pauseRun(id, error instanceof Error ? error.message : '실행 중 오류');
        throw error;
    }
}
