/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | Dry Run aggregate comparison, no production Jira writes */
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, appendFileSync, mkdirSync, existsSync, statSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.mjs';
import { assertCandidateComparisonEligible, computeCandidateDeltas, filterCandidateDeltas } from './run-candidate-diff.mjs';
import { buildCandidateDiffCsv } from './run-candidate-export.mjs';
import { JiraClient } from './jira.mjs';
import { WindowsDpapiVault } from './credential-vault.mjs';
import { AccountService } from './account-service.mjs';
import { normalizeJiraSite } from './account.mjs';
import { BUILD_MARKER, VERSION, validateProfile, buildScopedJql, defaultProfileInput, ALL_RULE_IDS } from './domain.mjs';
import { RULE_CATALOG } from './rule-catalog.mjs';
import { advanceDryRun } from './dry-run.mjs';
import { RULE_DESIGNER_SCHEMA, validateRuleDraft, describeRuleDraft } from './rule-drafts.mjs';
import { COMPOSER_SCHEMA, validateComposedRule, simulateComposedRule, simulateReadOnlyJiraRule, conditionMatches } from './composed-rules.mjs';
import { resolveProjectCapabilities, resolveIssueCapabilities, validateIssueKey } from './action-capabilities.mjs';
import { inspectReadOnlyJiraPreview } from './preview-issue-advisory.mjs';
import { buildIssueAcceptanceEvidence } from './issue-acceptance.mjs';
import { DEMO_ISSUES } from './demo.mjs';
import { todayInSeoul } from './evaluation.mjs';
import { compareOperationalParity, parseOperationalExport } from './parity.mjs';
import { buildParityTriage } from './parity-triage.mjs';
import { buildLivePreflight } from './live-preflight.mjs';
import { buildRunScopeEvidence } from './scope-evidence.mjs';
import { compareG3C7Evidence } from './g3c7-contract.mjs';
import { OperationsService } from './operations.mjs';
import { buildReleasePrecheck } from './release-preflight.mjs';
import { checkCurrentFields } from './live-candidate-recheck.mjs';
import { buildExecutionPlan, simulateExecutionPlan } from './execution-plan.mjs';
import { prepareReviewInput } from './execution-review.mjs';
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const portNum = Number(process.env.JSA_PORT || 8765);
if (!Number.isInteger(portNum) || portNum < 1024 || portNum > 65535)
    throw new Error('JSA_PORT는 1024~65535 사이여야 합니다.');
const dataDir = process.env.JSA_DATA_DIR || (process.platform === 'win32' && process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, 'TinyDec', 'JiraSequentialAutomation')
    : join(root, '.local-data'));
const db = new Store(dataDir);
const legacyJira = new JiraClient(process.env.JSA_JIRA_EMAIL || '', process.env.JSA_JIRA_API_TOKEN || '');
const vault = new WindowsDpapiVault(dataDir, join(root, 'windows', 'JSA_CREDENTIAL.ps1'));
const accountService = new AccountService(db, vault, legacyJira);
const operations = new OperationsService(db, vault, accountService, legacyJira);
function validateLinkedProfile(raw) {
    // Account.siteUrl is canonical. Preserve the profile URL snapshot for existing runs and legacy CMD auth.
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return validateProfile(raw);
    const input = { ...raw };
    const accountId = String(input.accountId ?? '').trim();
    if (accountId) {
        const account = db.getAccount(accountId);
        if (!account)
            throw new Error('연결할 Jira 계정이 없습니다. [Jira 계정 관리]에서 다시 선택하세요.');
        const provided = String(input.jiraBaseUrl ?? '').trim();
        if (provided && normalizeJiraSite(provided) !== account.siteUrl)
            throw new Error('Jira 주소는 선택한 계정의 사이트와 달라서는 안 됩니다. 계정을 다시 선택하세요.');
        input.jiraBaseUrl = account.siteUrl;
    }
    const profile = validateProfile(input);
    if (profile.accountId)
        accountService.assertProfileBinding(profile);
    return profile;
}
const jiraConfigured = () => legacyJira.hasCredentials || accountService.list().some(x => x.hasToken);
const runLogPath = join(dataDir, 'logs', 'dryrun_events.jsonl');
function recordRunEvent(evt) {
    try {
        mkdirSync(dirname(runLogPath), { recursive: true, mode: 0o700 });
        if (existsSync(runLogPath) && statSync(runLogPath).size > 5_000_000) {
            try {
                renameSync(runLogPath, runLogPath + '.previous');
            }
            catch { }
        }
        appendFileSync(runLogPath, JSON.stringify({ at: new Date().toISOString(), ...evt }) + '\n', { encoding: 'utf8', mode: 0o600 });
    }
    catch (e) {
        console.warn('[JSA] 실행 진단 로그 기록 실패:', e instanceof Error ? e.message : String(e));
    }
}
const assets = {
    '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
    '/app.css': { file: 'app.css', type: 'text/css; charset=utf-8' },
    '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
};
const plainMessage = (e) => e instanceof Error ? e.message : '처리 중 오류가 발생했습니다.';
function writeJson(res, status, obj) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function getBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', (chunk) => { body += chunk.toString('utf8'); if (Buffer.byteLength(body) > (((req.url || '').startsWith('/api/parity/compare') || (req.url || '').startsWith('/api/parity/g3c7/')) ? 8_400_000 : 32000)) {
            reject(new Error('요청 크기 제한을 초과했습니다.'));
            req.destroy();
        } });
        req.on('end', () => { try {
            resolve(JSON.parse(body || '{}'));
        }
        catch {
            reject(new Error('JSON 형식이 올바르지 않습니다.'));
        } });
        req.on('error', reject);
    });
}
function getProfileOrThrow(id) {
    const profile = db.getProfile(String(id || ''));
    if (!profile)
        throw new Error('등록된 프로젝트 프로필을 찾을 수 없습니다.');
    return profile;
}
/** G3-C16G: require exactly the fields used for matching or before/after values.
 * Search never grants execution permission; an omitted Jira field is not treated as empty.
 */
function composedPreviewRequiredFields(profile, input) {
    const mapping = { status: 'status', issueType: 'issuetype', milestone: profile.milestoneField === 'fixVersion' ? 'fixVersions' : profile.milestoneField,
        component: 'components', startDate: profile.startDateField, dueDate: profile.dueDateField, parentKey: 'parent',
        priority: 'priority', assignee: 'assignee', summary: 'summary' };
    const required = new Set(['summary']);
    for (const c of input.conditions)
        required.add(mapping[c.field] || c.field);
    for (const a of input.actions) {
        if (a.type === 'TRANSITION_STATUS')
            required.add('status');
        else if (['ADD_LABEL', 'REMOVE_LABEL', 'REPLACE_LABELS'].includes(a.type))
            required.add('labels');
        else if (['ADD_COMPONENT', 'REMOVE_COMPONENT', 'REPLACE_COMPONENTS'].includes(a.type))
            required.add('components');
        else {
            if (a.field)
                required.add(mapping[a.field] || a.field);
            if (a.fromField)
                required.add(mapping[a.fromField] || a.fromField);
        }
    }
    return [...required];
}
let issueAdvisoryBusy = false; // One active local advisory at a time; no write authority.
const server = createServer(async (req, res) => {
    const pathname = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).pathname;
    const host = req.headers.host || '';
    // No LAN interface binding. Only the literal localhost authority is accepted.
    if (host !== `127.0.0.1:${portNum}`) {
        writeJson(res, 403, { error: 'localhost 요청만 허용됩니다.' });
        return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'");
    try {
        if (pathname in assets && req.method === 'GET') {
            const asset = assets[pathname];
            res.writeHead(200, { 'Content-Type': asset.type, 'Cache-Control': 'no-store' });
            res.end(readFileSync(join(root, 'public', asset.file)));
            return;
        }
        if (!pathname.startsWith('/api/')) {
            writeJson(res, 404, { error: '요청한 경로가 없습니다.' });
            return;
        }
        if (req.method !== 'GET') {
            if (req.headers['x-jsa-client'] !== 'local-ui') {
                writeJson(res, 403, { error: '승인되지 않은 요청입니다.' });
                return;
            }
            if (req.headers.origin && req.headers.origin !== `http://127.0.0.1:${portNum}`) {
                writeJson(res, 403, { error: '다른 출처의 요청은 허용되지 않습니다.' });
                return;
            }
            if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') {
                writeJson(res, 415, { error: 'Content-Type: application/json만 허용됩니다.' });
                return;
            }
        }
        if (pathname === '/api/production/status' && req.method === 'GET') {
            writeJson(res, 200, { phase: 'G3-C16C', productionWritesEnabled: false, approvalGranted: false, readyForProduction: false, reason: 'G3-C16C는 로컬 모의 승인/실행 원장만 지원합니다. 실제 Jira 변경과 운영 승인은 비활성입니다.' });
            return;
        }
        if (pathname === '/api/production/execute' && req.method === 'POST') {
            writeJson(res, 403, { error: 'G3-C16C 모의 승인과 무관하게 Jira Production Write는 차단됩니다. 실제 승인이나 반영 기능은 없습니다.', productionWritesEnabled: false });
            return;
        }
        if (pathname === '/api/health' && req.method === 'GET') {
            writeJson(res, 200, { version: VERSION, buildMarker: BUILD_MARKER, mode: 'G3_READ_ONLY', jiraConfigured: jiraConfigured(), accountCount: accountService.list().length, credentialVault: 'WINDOWS_DPAPI_CURRENT_USER', profileCount: db.listProfiles().length, rulesPorted: 0, ruleCatalogCount: 6, ruleEvaluation: true, checkpointSupported: true, ruleDraftDesigner: true, conditionEditor: true, composedRuleDesigner: true, demoProject: true, parityComparison: true, parityTriage: true, livePreflight: true, g3c7EvidenceGate: true, scheduledReadOnly: true, slackNotification: true, productionWritesEnabled: false });
            return;
        }
        if (pathname === '/api/operations/settings' && req.method === 'GET') {
            writeJson(res, 200, operations.getPublic());
            return;
        }
        if (pathname === '/api/operations/settings' && req.method === 'PUT') {
            const updated = await operations.save(await getBody(req));
            writeJson(res, 200, updated);
            return;
        }
        if (pathname === '/api/operations/slack-test' && req.method === 'POST') {
            await getBody(req);
            writeJson(res, 200, await operations.testSlack());
            return;
        }
        if (pathname === '/api/demo/issues' && req.method === 'GET') {
            writeJson(res, 200, { issues: DEMO_ISSUES, source: 'LOCAL_FIXTURE', jiraWrites: 0 });
            return;
        }
        // G3-C16F: explicit read-only discovery, never permission to write or execute.
        if (pathname === '/api/composed-rules/capabilities' && req.method === 'GET') {
            const query = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).searchParams;
            const profile = getProfileOrThrow(query.get('profileId'));
            const metadata = profile.sourceMode === 'DEMO' ? null :
                await (await accountService.clientFor(profile)).readComposerProjectMetadata(profile);
            writeJson(res, 200, resolveProjectCapabilities(profile, metadata));
            return;
        }
        // G3-C16F-H1: one explicitly selected issue; two Jira GETs only. Never persists results.
        if (pathname === '/api/composed-rules/issue-capabilities' && req.method === 'GET') {
            const query = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).searchParams;
            const profile = getProfileOrThrow(query.get('profileId'));
            let issueKey;
            try {
                issueKey = validateIssueKey(profile, query.get('issueKey'));
            }
            catch (error) {
                writeJson(res, 422, { error: plainMessage(error) });
                return;
            }
            if (profile.sourceMode === 'DEMO' && !DEMO_ISSUES.some(i => i.key === issueKey)) {
                writeJson(res, 404, { error: 'DEMO 샘플에 없는 일감입니다.' });
                return;
            }
            const metadata = profile.sourceMode === 'DEMO' ? null :
                await (await accountService.clientFor(profile)).readComposerIssueMetadata(profile, issueKey);
            writeJson(res, 200, { ...resolveIssueCapabilities(profile, issueKey, metadata),
                acceptance: metadata ? buildIssueAcceptanceEvidence(profile, issueKey, metadata) : null });
            return;
        }
        // G3-C18-B: local per-project reusable template snapshots only. No Jira client
        // is created here. Creating or deleting a template never changes a saved rule.
        if (pathname === '/api/rule-templates' && req.method === 'GET') {
            const query = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).searchParams;
            const profile = getProfileOrThrow(query.get('profileId'));
            writeJson(res, 200, { templates: db.listRuleTemplates(profile.id), executable: false, productionWritesEnabled: false });
            return;
        }
        if (pathname === '/api/rule-templates' && req.method === 'POST') {
            const raw = await getBody(req);
            const profile = getProfileOrThrow(raw.profileId);
            const template = db.createRuleTemplate({ profileId: profile.id, sourceType: raw.sourceType,
                sourceDraftId: String(raw.sourceDraftId || ''), name: String(raw.name || '') });
            writeJson(res, 201, { template, executable: false, productionWritesEnabled: false });
            return;
        }
        const templateMatch = pathname.match(/^\/api\/rule-templates\/([0-9a-f-]{36})$/i);
        if (templateMatch && req.method === 'DELETE') {
            const raw = await getBody(req);
            const profile = getProfileOrThrow(raw.profileId);
            const deleted = db.deleteRuleTemplate(templateMatch[1], profile.id);
            if (!deleted) {
                writeJson(res, 404, { error: '현재 프로젝트의 템플릿을 찾을 수 없습니다.' });
                return;
            }
            writeJson(res, 200, { deleted: true, productionWritesEnabled: false });
            return;
        }
        if (pathname === '/api/composed-rules/schema' && req.method === 'GET') {
            writeJson(res, 200, COMPOSER_SCHEMA);
            return;
        }
        if (pathname === '/api/composed-rules' && req.method === 'GET') {
            const query = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).searchParams;
            const profile = getProfileOrThrow(query.get('profileId'));
            writeJson(res, 200, { drafts: db.listComposedDrafts(profile.id), executable: false });
            return;
        }
        if (pathname === '/api/composed-rules/preview' && req.method === 'POST') {
            const input = validateComposedRule(await getBody(req));
            const profile = getProfileOrThrow(input.profileId);
            const demoResult = profile.sourceMode === 'DEMO' ? simulateComposedRule(input, DEMO_ISSUES) : null;
            let jiraResult = null;
            if (profile.sourceMode === 'JIRA') {
                const snapshot = await (await accountService.clientFor(profile)).readComposerPreviewIssues(profile, composedPreviewRequiredFields(profile, input), 250);
                jiraResult = simulateReadOnlyJiraRule(input, snapshot.issues, snapshot);
            }
            writeJson(res, 200, { valid: true, definition: input, demoResult, jiraResult,
                note: demoResult ? '로컬 DEMO 샘플만 계산했습니다. Jira 변경 없음.' :
                    '선택한 Jira 프로젝트 범위에서 페이지당 50건, 최대 250건을 읽어 예상값을 계산했습니다. 조회 완료 여부와 실행 전 검증 필요 안내를 확인하세요.',
                executable: false, productionWritesEnabled: false });
            return;
        }
        // G3-C16G-H3: explicitly requested, bounded read-only issue metadata advice.
        // This re-reads the JQL snapshot; response is not persisted or executable.
        if (pathname === '/api/composed-rules/verify-preview' && req.method === 'POST') {
            if (issueAdvisoryBusy) {
                writeJson(res, 429, { error: '다른 일감별 확인이 진행 중입니다. 완료 후 다시 시도하세요.' });
                return;
            }
            const input = validateComposedRule(await getBody(req));
            const profile = getProfileOrThrow(input.profileId);
            if (profile.sourceMode !== 'JIRA') {
                writeJson(res, 422, { error: '실제 Jira 프로젝트에서만 일감별 확인을 사용할 수 있습니다.' });
                return;
            }
            issueAdvisoryBusy = true;
            try {
                const client = await accountService.clientFor(profile);
                const snapshot = await client.readComposerPreviewIssues(profile, composedPreviewRequiredFields(profile, input), 250, true);
                const advisory = await inspectReadOnlyJiraPreview(profile, input, snapshot, key => client.readComposerIssueMetadata(profile, key, true));
                writeJson(res, 200, advisory);
            }
            finally {
                issueAdvisoryBusy = false;
            }
            return;
        }
        if (pathname === '/api/composed-rules' && req.method === 'POST') {
            const input = validateComposedRule(await getBody(req));
            const draft = db.createComposedDraft(input);
            writeJson(res, 201, { draft, executable: false });
            return;
        }
        const composedMatch = pathname.match(/^\/api\/composed-rules\/([0-9a-f-]{36})$/i);
        if (composedMatch && req.method === 'PUT') {
            const input = validateComposedRule(await getBody(req));
            const draft = db.updateComposedDraft(composedMatch[1], input);
            if (!draft) {
                writeJson(res, 404, { error: '규칙 초안을 찾을 수 없습니다.' });
                return;
            }
            writeJson(res, 200, { draft, executable: false });
            return;
        }
        if (composedMatch && req.method === 'DELETE') {
            await getBody(req);
            writeJson(res, 200, { deleted: db.deleteComposedDraft(composedMatch[1]) });
            return;
        }
        if (pathname === '/api/rules' && req.method === 'GET') {
            writeJson(res, 200, { rules: RULE_CATALOG, executable: false });
            return;
        }
        // G2 rule designer: local DRAFT only. No rule is executable or fed into the Jira write path.
        if (pathname === '/api/rule-designer/schema' && req.method === 'GET') {
            writeJson(res, 200, RULE_DESIGNER_SCHEMA);
            return;
        }
        if (pathname === '/api/rule-drafts' && req.method === 'GET') {
            const query = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).searchParams;
            const profileId = query.get('profileId') || '';
            if (!getProfileOrThrow(profileId)) {
                writeJson(res, 404, { error: '프로필 없음' });
                return;
            }
            writeJson(res, 200, { drafts: db.listRuleDrafts(profileId), executable: false });
            return;
        }
        if (pathname === '/api/rule-drafts/preview' && req.method === 'POST') {
            const input = validateRuleDraft(await getBody(req));
            const profile = getProfileOrThrow(input.profileId);
            const demoResult = profile.sourceMode === 'DEMO' ? { sampleCount: DEMO_ISSUES.length, matchCount: DEMO_ISSUES.filter(i => conditionMatches(i, input.conditions, input.match)).length, issueKeys: DEMO_ISSUES.filter(i => conditionMatches(i, input.conditions, input.match)).map(i => i.key) } : null;
            writeJson(res, 200, { input, preview: describeRuleDraft(input), demoResult, executable: false });
            return;
        }
        if (pathname === '/api/rule-drafts' && req.method === 'POST') {
            const input = validateRuleDraft(await getBody(req));
            const draft = db.createRuleDraft(input);
            writeJson(res, 201, { draft, preview: describeRuleDraft(draft), executable: false });
            return;
        }
        const draftMatch = pathname.match(/^\/api\/rule-drafts\/([0-9a-f-]{36})$/i);
        if (draftMatch && req.method === 'PUT') {
            const input = validateRuleDraft(await getBody(req));
            const draft = db.updateRuleDraft(draftMatch[1], input);
            if (!draft) {
                writeJson(res, 404, { error: '규칙 초안을 찾을 수 없습니다.' });
                return;
            }
            writeJson(res, 200, { draft, preview: describeRuleDraft(draft), executable: false });
            return;
        }
        if (draftMatch && req.method === 'DELETE') {
            await getBody(req);
            if (!db.deleteRuleDraft(draftMatch[1])) {
                writeJson(res, 404, { error: '규칙 초안을 찾을 수 없습니다.' });
                return;
            }
            writeJson(res, 200, { deleted: true });
            return;
        }
        // Token endpoints require an explicit same-origin browser origin (stricter than legacy profile endpoints).
        if (pathname === '/api/accounts' || /^\/api\/accounts\/[0-9a-f-]{36}/i.test(pathname)) {
            if (req.method !== 'GET' && req.headers.origin !== `http://127.0.0.1:${portNum}`) {
                writeJson(res, 403, { error: '계정 변경은 이 앱의 브라우저에서만 허용됩니다.' });
                return;
            }
        }
        // G3-C8: Account management - metadata in SQLite, token only in Windows CurrentUser DPAPI.
        if (pathname === '/api/accounts' && req.method === 'GET') {
            writeJson(res, 200, { accounts: accountService.list(), vault: 'WINDOWS_DPAPI_CURRENT_USER' });
            return;
        }
        if (pathname === '/api/accounts' && req.method === 'POST') {
            const account = await accountService.create(await getBody(req));
            writeJson(res, 201, { account });
            return;
        }
        const accountMatch = pathname.match(/^\/api\/accounts\/([0-9a-f-]{36})(?:\/(test))?$/i);
        if (accountMatch && accountMatch[2] === 'test' && req.method === 'POST') {
            await getBody(req);
            const user = await accountService.test(accountMatch[1]);
            writeJson(res, 200, { ok: true, user, readOnly: true });
            return;
        }
        if (accountMatch && !accountMatch[2] && req.method === 'PUT') {
            const account = await accountService.update(accountMatch[1], await getBody(req));
            writeJson(res, 200, { account });
            return;
        }
        if (accountMatch && !accountMatch[2] && req.method === 'DELETE') {
            await getBody(req);
            writeJson(res, 200, await accountService.delete(accountMatch[1]));
            return;
        }
        if (pathname === '/api/profiles' && req.method === 'GET') {
            writeJson(res, 200, { profiles: db.listProfiles(), defaults: defaultProfileInput() });
            return;
        }
        if (pathname === '/api/profiles' && req.method === 'POST') {
            const input = validateLinkedProfile(await getBody(req));
            if (input.sourceMode === 'DEMO')
                throw new Error('로컬 임시 프로젝트는 자동 제공됩니다.');
            const profile = db.createProfile(input);
            writeJson(res, 201, { profile });
            return;
        }
        /** UX-R5-B: local-only, compare-and-swap update of enabledRules; no Jira network calls. */
        const ruleToggleMatch = pathname.match(/^\/api\/profiles\/([0-9a-f-]{36})\/enabled-rules$/i);
        if (ruleToggleMatch && req.method === 'PATCH') {
            const raw = await getBody(req);
            if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
                typeof raw.expectedUpdatedAt !== 'string' || !raw.expectedUpdatedAt ||
                !Array.isArray(raw.enabledRules) || raw.enabledRules.length > ALL_RULE_IDS.length ||
                raw.enabledRules.some((v) => typeof v !== 'string' || !ALL_RULE_IDS.includes(v)) ||
                new Set(raw.enabledRules).size !== raw.enabledRules.length) {
                writeJson(res, 422, { error: '활성화 대상 또는 저장 버전이 올바르지 않습니다.' });
                return;
            }
            const saved = db.updateEnabledRules(ruleToggleMatch[1], raw.enabledRules, raw.expectedUpdatedAt);
            if (saved.status === 'missing') {
                writeJson(res, 404, { error: '프로젝트를 찾을 수 없습니다.' });
                return;
            }
            if (saved.status === 'readonly') {
                writeJson(res, 403, { error: 'DEMO 프로젝트의 활성화 설정은 변경할 수 없습니다.' });
                return;
            }
            if (saved.status === 'conflict') {
                writeJson(res, 409, { error: '프로젝트 설정이 다른 화면에서 변경되었습니다. 다시 조회한 후 저장하세요.' });
                return;
            }
            writeJson(res, 200, { profile: saved.profile, productionWritesEnabled: false });
            return;
        }
        const match = pathname.match(/^\/api\/profiles\/([0-9a-f-]{36})$/i);
        if (match && req.method === 'PUT') {
            const input = validateLinkedProfile(await getBody(req));
            if (input.sourceMode === 'DEMO')
                throw new Error('로컬 임시 프로젝트는 수정할 수 없습니다.');
            const profile = db.updateProfile(match[1], input);
            if (!profile) {
                writeJson(res, 404, { error: '프로필이 없습니다.' });
                return;
            }
            writeJson(res, 200, { profile });
            return;
        }
        if (match && req.method === 'DELETE') {
            await getBody(req);
            if (!db.deleteProfile(match[1])) {
                writeJson(res, 404, { error: '프로필이 없습니다.' });
                return;
            }
            writeJson(res, 200, { deleted: true });
            return;
        }
        if (pathname === '/api/connection-test' && req.method === 'POST') {
            const payload = await getBody(req), profile = getProfileOrThrow(payload.profileId);
            if (profile.sourceMode === 'DEMO')
                throw new Error('임시 프로젝트는 실제 Jira 연결을 사용하지 않습니다.');
            const user = await (await accountService.clientFor(profile)).testConnection(profile);
            writeJson(res, 200, { ok: true, user, scopedJql: buildScopedJql(profile) });
            return;
        }
        if (pathname === '/api/inspect' && req.method === 'POST') {
            const payload = await getBody(req), profile = getProfileOrThrow(payload.profileId);
            if (profile.sourceMode === 'DEMO')
                throw new Error('임시 프로젝트는 Jira 조회 대신 룰 설계의 샘플 미리보기를 사용하세요.');
            const jira = await accountService.clientFor(profile);
            const limit = Number(payload.limit || 100);
            if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
                writeJson(res, 422, { error: '조회 상한은 1~1000건으로 설정하세요.' });
                return;
            }
            const run = db.startInspection(profile);
            try {
                const result = await jira.inspect(profile, limit);
                db.finishInspection(run.id, result.count, result.truncated, result.issues);
                writeJson(res, 200, { ok: true, runId: run.id, ...result, mode: 'READ_ONLY' });
            }
            catch (e) {
                db.failInspection(run.id, plainMessage(e));
                throw e;
            }
            return;
        }
        // G3-C6: Pre-run estimate avoids long, knowingly cap-limited Dry Runs.
        // This is read-only even though Jira's count endpoint uses HTTP POST.
        if (pathname === '/api/scope/estimate' && req.method === 'POST') {
            const payload = await getBody(req), profile = getProfileOrThrow(payload.profileId);
            if (profile.sourceMode !== 'JIRA') {
                writeJson(res, 422, { error: '실제 Jira 프로젝트에서만 사전 예상 건수를 조회할 수 있습니다.' });
                return;
            }
            const jira = await accountService.clientFor(profile);
            const limit = Number(payload.issueLimit);
            if (!Number.isInteger(limit) || limit < 1 || limit > 10000) {
                writeJson(res, 422, { error: '조회 상한은 1~10000건입니다.' });
                return;
            }
            const result = await jira.estimateIssueCount(profile);
            writeJson(res, 200, { ...result, limit, milestoneScoped: profile.scopeToMilestone === true,
                targetMilestone: profile.scopeToMilestone ? profile.targetMilestone : '',
                capRisk: result.count >= limit,
                note: 'Jira 예상 건수는 근사치이며 조회 시점에 따라 달라질 수 있습니다. 정확한 완전성은 완료된 Run의 truncated 값으로 판단합니다.',
                readOnly: true, productionWritesEnabled: false });
            return;
        }
        if (pathname === '/api/inspections' && req.method === 'GET') {
            writeJson(res, 200, { inspections: db.getInspections(30) });
            return;
        }
        // G3-C4: Read-only live Jira preflight for the selected completed base-rule Dry Run.
        // Never persists Jira credentials, issue rows, or any production mutations.
        if (pathname === '/api/parity/live-preflight' && req.method === 'POST') {
            const payload = await getBody(req);
            const run = db.getRun(String(payload.localRunId || ''));
            if (!run || run.runKind !== 'BASE_RULE_EVAL' || run.stage !== 'COMPLETE' || run.status !== 'SUCCESS') {
                writeJson(res, 422, { error: '완료된 기본 RULE-001~006 Dry Run을 선택하세요.' });
                return;
            }
            const profile = db.getRunProfile(run.id);
            if (profile.sourceMode === 'DEMO') {
                writeJson(res, 422, { error: 'DEMO 프로젝트에는 실사이트 사전 점검을 실행할 수 없습니다.' });
                return;
            }
            const jira = await accountService.clientFor(profile);
            const probe = await jira.probeLiveProject(profile);
            const activeProfile = db.getProfile(run.profileId);
            const result = buildLivePreflight(profile, run, probe, activeProfile);
            writeJson(res, 200, { preflight: result, readOnly: true, productionWritesEnabled: false });
            return;
        }
        // G3-C7: operating metadata must match the immutable Local Run contract BEFORE candidate comparison.
        // The request never contacts Jira/Sheets, mutates Jira, or overwrites existing SQLite Runs/profiles.
        if ((pathname === '/api/parity/g3c7/precheck' || pathname === '/api/parity/g3c7/compare') && req.method === 'POST') {
            const body = await getBody(req);
            const run = db.getRun(String(body.localRunId || ''));
            if (!run) {
                writeJson(res, 422, { error: '로컬 Dry Run을 선택하세요.' });
                return;
            }
            const profile = db.getRunProfile(run.id);
            const activeProfile = db.getProfile(run.profileId);
            const exportText = String(body.exportText || '');
            let opsMeta = body.operatingMeta;
            if (typeof opsMeta === 'string') {
                try {
                    opsMeta = JSON.parse(opsMeta.replace(/^\uFEFF/, ''));
                }
                catch {
                    opsMeta = {};
                }
            }
            const evidence = compareG3C7Evidence(opsMeta, profile, run, activeProfile, exportText);
            if (pathname.endsWith('/precheck')) {
                writeJson(res, 200, { evidence, readOnly: true, productionWritesEnabled: false });
                return;
            }
            if (!evidence.ready) {
                writeJson(res, 200, { blocked: true, evidence, readOnly: true, productionWritesEnabled: false });
                return;
            }
            const result = compareOperationalParity({ exportText, localRows: db.getParityEvaluationRows(run.id),
                localRunId: run.id, profileKey: profile.projectKey, confirmedScope: body.confirmedScope === true,
                localCreatedAt: run.createdAt, statusGroups: { done: profile.doneStatuses, progress: profile.progressStatuses } });
            const enriched = { ...result, triage: buildParityTriage(result, run, profile),
                g3c7: { gate: 'G3C7_CANDIDATE_REVIEW_REQUIRED', checks: evidence.checks, operatingRunId: evidence.operatingRunId,
                    note: '입력 메타 비교 통과. 동일 스냅샷/원본 이력 검증 전에는 최종 동등성 PASS 불가.' } };
            const id = db.createParityReport(enriched);
            writeJson(res, 201, { blocked: false, id, report: enriched, evidence, readOnly: true, productionWritesEnabled: false });
            return;
        }
        // G3-C2 local-only parity report; no Jira requests or operating production writes.
        if (pathname === '/api/parity/compare' && req.method === 'POST') {
            const body = await getBody(req);
            const run = db.getRun(String(body.localRunId || ''));
            if (!run || run.runKind !== 'BASE_RULE_EVAL' || run.stage !== 'COMPLETE' || run.status !== 'SUCCESS')
                throw new Error('완료된 기본 룰 Dry Run 실행을 선택하세요.');
            const profile = db.getRunProfile(run.id);
            const text = String(body.exportText || '');
            const parsed = parseOperationalExport(text);
            const distinctProjects = new Set(parsed.rows.map(r => String(r.issue_key || '').split('-')[0].toUpperCase()));
            if (distinctProjects.size !== 1 || !distinctProjects.has(profile.projectKey.toUpperCase())) {
                writeJson(res, 422, { error: '운영판 Work 파일의 일감 프로젝트와 로컬 Run의 프로젝트가 일치하지 않습니다.' });
                return;
            }
            if (!parsed.rows.length)
                throw new Error('해당 프로젝트의 기본 RULE-001~006 Work 결과가 없습니다.');
            const result = compareOperationalParity({ exportText: text, localRows: db.getParityEvaluationRows(run.id),
                localRunId: run.id, profileKey: profile.projectKey, confirmedScope: body.confirmedScope === true, localCreatedAt: run.createdAt,
                statusGroups: { done: profile.doneStatuses, progress: profile.progressStatuses } });
            // G3-C3: attach a read-only evidence-quality checklist and actionable rule diagnostics.
            const enriched = { ...result, triage: buildParityTriage(result, run, profile) };
            const id = db.createParityReport(enriched);
            writeJson(res, 201, { id, report: enriched, readOnly: true });
            return;
        }
        if (pathname === '/api/parity/reports' && req.method === 'GET') {
            const q = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).searchParams;
            const runId = q.get('localRunId') || '';
            if (!db.getRun(runId))
                throw new Error('비교 대상 Dry Run이 없습니다.');
            writeJson(res, 200, { reports: db.listParityReports(runId), readOnly: true });
            return;
        }
        const parityMatch = pathname.match(/^\/api\/parity\/reports\/([0-9a-f-]{36})$/i);
        if (parityMatch && req.method === 'GET') {
            const report = db.getParityReport(parityMatch[1]);
            if (!report) {
                writeJson(res, 404, { error: '비교 기록을 찾을 수 없습니다.' });
                return;
            }
            // Legacy v1.5.3 records did not store triage; derive safely from persisted candidate rows.
            if (!report.triage) {
                const sourceRun = db.getRun(report.localRunId);
                if (sourceRun) {
                    const sourceProfile = db.getRunProfile(sourceRun.id);
                    report.triage = buildParityTriage(report, sourceRun, sourceProfile);
                }
            }
            writeJson(res, 200, { report, readOnly: true });
            return;
        }
        // G3-C20-B: local persisted candidate ledger diff. Strict read-only GET; no Jira fetch or DB mutation.
        if (pathname === '/api/runs/candidate-diff' && req.method === 'GET') {
            const q = new URL(req.url || '/', `http://127.0.0.1:${portNum}`).searchParams;
            const beforeId = q.get('before') || '', afterId = q.get('after') || '';
            const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (!uuid.test(beforeId) || !uuid.test(afterId)) {
                writeJson(res, 422, { error: '일감별 비교 차단: 유효한 두 Run ID가 필요합니다.' });
                return;
            }
            const offset = Number(q.get('offset') || 0), limit = Number(q.get('limit') || 40);
            const csvExport = q.get('format') === 'csv';
            if (q.has('format') && !['csv', 'json'].includes(q.get('format') || '')) {
                writeJson(res, 422, { error: '지원하지 않는 출력 형식입니다.' });
                return;
            }
            const filter = q.get('kind') || 'ALL';
            const rawIssue = q.get('issue') || '', rawRule = q.get('rule') || '';
            const issueQuery = rawIssue.trim(), ruleQuery = rawRule.trim();
            if (!Number.isInteger(offset) || offset < 0 || offset > 36000 || !Number.isInteger(limit) || limit < 1 || limit > 50 || !['ALL', 'NEW', 'REMOVED', 'VALUE_CHANGED'].includes(filter)) {
                writeJson(res, 422, { error: '일감별 비교 차단: 페이지 또는 종류 조건이 잘못되었습니다.' });
                return;
            }
            // In-memory read-only search. Bound inputs and reject controls before loading any persisted evidence.
            if (rawIssue.length > 80 || rawRule.length > 120 || /[\u0000-\u001f\u007f]/.test(rawIssue + rawRule)) {
                writeJson(res, 422, { error: '검색 조건이 올바르지 않습니다. 일감 키 80자, 규칙명 120자 이내로 입력하세요.' });
                return;
            }
            const before = db.getRun(beforeId), after = db.getRun(afterId);
            if (!before || !after) {
                writeJson(res, 404, { error: '일감별 비교 차단: 선택한 Run이 존재하지 않습니다.' });
                return;
            }
            try {
                const oldEvidence = db.getCandidateComparisonEvidence(beforeId), newEvidence = db.getCandidateComparisonEvidence(afterId);
                assertCandidateComparisonEligible(before, after, oldEvidence.profile, newEvidence.profile, oldEvidence.ruleSnapshot, newEvidence.ruleSnapshot);
                const result = computeCandidateDeltas(db.getProposedCandidateRows(beforeId), db.getProposedCandidateRows(afterId));
                const rows = filterCandidateDeltas(result.items, filter, issueQuery, ruleQuery);
                const kindTotal = filter === 'ALL' ? result.total : result.items.filter(r => r.kind === filter).length;
                // G3-C20-E: an EXPLICIT CSV request exports the FULL filtered result, never one 40-row page.
                // Eligibility and search validation above are exactly the same as for JSON preview.
                if (csvExport) {
                    if (offset !== 0) {
                        writeJson(res, 422, { error: 'CSV 내보내기는 전체 필터 결과만 지원합니다. offset=0을 사용하세요.' });
                        return;
                    }
                    const csv = buildCandidateDiffCsv({ before, after, rows, kind: filter,
                        issueQuery, ruleQuery, unfilteredTotal: result.total, kindTotal });
                    const filename = `JSA_DRYRUN_DIFF_${before.id.slice(0, 8)}_${after.id.slice(0, 8)}.csv`;
                    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"`,
                        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-JSA-Read-Only': 'true',
                        'X-JSA-Export-Count': String(rows.length) });
                    res.end(csv);
                    return;
                }
                writeJson(res, 200, { counts: result.counts, total: rows.length, kindTotal, unfilteredTotal: result.total,
                    rows: rows.slice(offset, offset + limit), offset, limit, kind: filter,
                    search: { issue: issueQuery, rule: ruleQuery }, readOnly: true, productionWritesEnabled: false,
                    note: '두 Run의 저장된 변경 후보를 비교한 결과입니다. 새 후보·소멸 후보는 Jira 일감의 생성·삭제나 실제 반영을 뜻하지 않습니다.' });
                return;
            }
            catch (error) {
                writeJson(res, 422, { error: plainMessage(error) });
                return;
            }
        }
        if (pathname === '/api/runs' && req.method === 'GET') {
            writeJson(res, 200, { runs: db.listRuns() });
            return;
        }
        if (pathname === '/api/runs' && req.method === 'POST') {
            const payload = await getBody(req), profile = getProfileOrThrow(payload.profileId);
            const ruleId = typeof payload.ruleDraftId === 'string' ? payload.ruleDraftId.trim() : '';
            const draft = ruleId ? db.getComposedDraft(ruleId) : null;
            const baseRules = payload.baseRules === true;
            if (ruleId && (!draft || draft.profileId !== profile.id))
                throw new Error('선택한 룰 설계 초안을 해당 프로젝트에서 찾을 수 없습니다.');
            if (baseRules && ruleId)
                throw new Error('신규 룰과 기본 룰 평가는 별도 실행해야 합니다.');
            if (profile.sourceMode === 'DEMO' && !draft && !baseRules)
                throw new Error('임시 프로젝트는 G3 규칙 평가를 선택해야 합니다.');
            if (profile.sourceMode !== 'DEMO')
                await accountService.clientFor(profile);
            const limit = payload.issueLimit === undefined ? 1000 : Number(payload.issueLimit);
            if (!Number.isInteger(limit) || limit < 1 || limit > (baseRules ? 3000 : 10000)) {
                writeJson(res, 422, { error: baseRules ? '기본 룰 평가는 1~3000건으로 제한합니다.' : '조회 상한은 1~10000건이어야 합니다.' });
                return;
            }
            const baseline = baseRules ? { rules: [...profile.enabledRules], filters: db.getBaseRuleFilterSnapshot(profile.id), scopeNote: 'G3-B2: full project context + paged Jira bulk changelog; fail-closed audit' } : undefined;
            const run = db.createDryRun(profile, limit, draft ? { rule: draft, id: draft.id, referenceDate: todayInSeoul() } : undefined, baseline);
            recordRunEvent({ event: 'CREATED', runId: run.id, project: run.projectKey, kind: run.runKind, issueLimit: run.issueLimit, milestoneScoped: !!profile.scopeToMilestone });
            writeJson(res, 201, { run, note: draft ? '저장된 신규 룰을 고정해 변경 후보를 평가합니다. Jira 실제 변경은 차단되어 있습니다.' : baseRules ? '기본 RULE-001~006의 읽기 전용 평가입니다. 실제 Jira는 전체 계층·이력을 먼저 수집하며 Jira 변경은 없습니다.' : '기존 G2 조회 관찰 전용 실행입니다.' });
            return;
        }
        const releaseMatch = pathname.match(/^\/api\/runs\/([0-9a-f-]{36})\/release-precheck$/i);
        if (releaseMatch && req.method === 'GET') {
            const run = db.getRun(releaseMatch[1]);
            if (!run) {
                writeJson(res, 404, { error: '선택한 Dry Run이 없습니다.' });
                return;
            }
            const frozen = db.getRunProfile(run.id), active = db.getProfile(run.profileId);
            const available = !!(frozen.accountId ? db.getAccount(frozen.accountId) && accountService.list().find(x => x.id === frozen.accountId)?.hasToken : legacyJira.hasCredentials);
            const result = buildReleasePrecheck(run, frozen, active, db.getFinalReleaseCandidates(run.id), available);
            writeJson(res, 200, result);
            return;
        }
        // G3-C15: re-read candidate target fields by Jira issue key in <=50-key batches.
        // This never writes Jira and deliberately does NOT constitute final production approval.
        const reviewReadMatch = pathname.match(/^\/api\/runs\/([0-9a-f-]{36})\/execution-review$/i);
        if (reviewReadMatch && req.method === 'GET') {
            const run = db.getRun(reviewReadMatch[1]);
            if (!run) {
                writeJson(res, 404, { error: '실행 기록이 없습니다.' });
                return;
            }
            writeJson(res, 200, { review: db.getLatestExecutionReview(run.id), readOnly: true, productionWritesEnabled: false });
            return;
        }
        // G3-C16C: sandbox-only mock execution. No Jira mutation port can be reached from these endpoints.
        const mockMatch = pathname.match(/^\/api\/runs\/([0-9a-f-]{36})\/mock-execution$/i);
        if (mockMatch && req.method === 'GET') {
            if (!db.getRun(mockMatch[1])) {
                writeJson(res, 404, { error: '실행 기록이 없습니다.' });
                return;
            }
            writeJson(res, 200, { review: db.getLatestExecutionReview(mockMatch[1]), mock: db.getMockExecution(mockMatch[1]),
                sandboxOnly: true, approvalGranted: false, productionWritesEnabled: false });
            return;
        }
        if (mockMatch && req.method === 'POST') {
            const runId = mockMatch[1], body = await getBody(req);
            const action = String(body.action || '');
            if (!['APPROVE_MOCK', 'STEP_MOCK', 'PAUSE_MOCK', 'RESUME_MOCK', 'CANCEL_MOCK'].includes(action)) {
                writeJson(res, 422, { error: '지원되지 않는 모의 실행 명령입니다.' });
                return;
            }
            const run = db.getRun(runId);
            if (!run || run.status !== 'SUCCESS' || run.stage !== 'COMPLETE' || run.runKind !== 'BASE_RULE_EVAL') {
                writeJson(res, 422, { error: '완료된 기본 규칙 Dry Run만 모의 실행할 수 있습니다.' });
                return;
            }
            const review = db.getLatestExecutionReview(runId);
            if (action === 'CANCEL_MOCK') {
                const mock = db.changeMockExecution(runId, 'CANCEL');
                writeJson(res, 200, { mock, sandboxOnly: true, productionWritesEnabled: false });
                return;
            }
            if (!review || review.status !== 'PREPARED_REVIEW_ONLY') {
                writeJson(res, 409, { error: '검토 원장이 없거나 만료/교체되었습니다. Jira 현재값을 재확인하세요.', productionWritesEnabled: false });
                return;
            }
            // Rebuild the immutable candidate fingerprint and plan without making a Jira request.
            const frozen = db.getRunProfile(runId), active = db.getProfile(run.profileId);
            const candidates = db.getFinalReleaseCandidates(runId);
            const precheck = buildReleasePrecheck(run, frozen, active, candidates, accountService.hasCredential(frozen));
            const synthetic = { gate: 'G3C15_FIELD_MATCH_REVIEW_ONLY', matched: candidates.length, comparedCount: candidates.length };
            const plan = buildExecutionPlan(frozen, precheck, synthetic, candidates);
            const expected = prepareReviewInput(frozen, plan, { gate: 'G3C16_SIMULATION_PASS', applied: plan.commands.length, blocked: 0 });
            if (frozen.sourceMode !== 'JIRA' || !expected || expected.planHash !== review.planHash ||
                expected.candidateFingerprint !== review.candidateFingerprint || expected.profileId !== review.profileId ||
                expected.jiraSite !== review.jiraSite || expected.projectKey !== review.projectKey) {
                db.invalidateMockExecution(runId, '프로필/계정/후보/실행 계획 변경 또는 사전점검 실패');
                writeJson(res, 409, { error: '프로필 또는 후보 기준선이 변경되었습니다. 원장을 무효화했습니다. 새 Dry Run/재확인이 필요합니다.', productionWritesEnabled: false });
                return;
            }
            if (action === 'APPROVE_MOCK' || action === 'RESUME_MOCK') {
                // Approval/resume re-read CURRENT Jira field values, but NEVER perform Jira writes.
                const keys = [...new Set(candidates.map(c => c.issueKey))].sort();
                if (keys.length > 300) {
                    writeJson(res, 422, { error: '검증 대상 일감이 제한을 초과했습니다.' });
                    return;
                }
                const jira = await accountService.clientFor(frozen), current = [];
                for (let i = 0; i < keys.length; i += 50)
                    current.push(...await jira.fetchMissingParents(frozen, keys.slice(i, i + 50)));
                const result = checkCurrentFields(frozen, candidates, current);
                if (result.gate !== 'G3C15_FIELD_MATCH_REVIEW_ONLY' || result.matched !== candidates.length) {
                    db.invalidateMockExecution(runId, 'Jira 현재 필드값 변동 또는 조회 실패');
                    writeJson(res, 409, { error: '읽기 전용 Jira 재검증에서 현재값 변동을 발견해 모의 원장을 무효화했습니다.', productionWritesEnabled: false });
                    return;
                }
            }
            const mock = action === 'APPROVE_MOCK'
                ? db.approveMockExecution(runId, review.id)
                : action === 'STEP_MOCK' ? db.advanceMockExecution(runId)
                    : db.changeMockExecution(runId, action === 'RESUME_MOCK' ? 'RESUME' : 'PAUSE');
            writeJson(res, 200, { mock, sandboxOnly: true, approvalGranted: false, productionWritesEnabled: false,
                note: '모의 승인은 로컬 SQLite 실행 검증만 허용합니다. Jira에 변경 요청을 전송하지 않습니다.' });
            return;
        }
        const liveRecheckMatch = pathname.match(/^\/api\/runs\/([0-9a-f-]{36})\/live-recheck$/i);
        if (liveRecheckMatch && req.method === 'POST') {
            await getBody(req);
            const run = db.getRun(liveRecheckMatch[1]);
            if (!run) {
                writeJson(res, 404, { error: '선택한 Dry Run이 없습니다.' });
                return;
            }
            const frozen = db.getRunProfile(run.id), active = db.getProfile(run.profileId);
            const available = accountService.hasCredential(frozen);
            const candidates = db.getFinalReleaseCandidates(run.id);
            const precheck = buildReleasePrecheck(run, frozen, active, candidates, available);
            if (precheck.gate !== 'G3C14_REVIEW_CANDIDATE') {
                writeJson(res, 422, { error: 'G3-C14 사전점검 통과 후 현재값을 확인할 수 있습니다.', precheck, productionWritesEnabled: false });
                return;
            }
            const keys = [...new Set(candidates.map(c => c.issueKey))].sort();
            if (keys.length > 300) {
                writeJson(res, 422, { error: '현재값 확인 대상이 300개를 초과합니다. 범위를 줄여 새 Dry Run을 생성하세요.', productionWritesEnabled: false });
                return;
            }
            const jira = await accountService.clientFor(frozen);
            const current = [];
            // A single Jira request reads up to 50 distinct issue keys; no per-candidate query loop.
            for (let i = 0; i < keys.length; i += 50)
                current.push(...await jira.fetchMissingParents(frozen, keys.slice(i, i + 50)));
            const result = checkCurrentFields(frozen, candidates, current);
            // G3-C16: compose and run the deterministic mutation plan against in-memory copies only.
            // The production endpoint stays 403; no Jira write route is attached.
            const executionPlan = buildExecutionPlan(frozen, precheck, result, candidates);
            const simulation = simulateExecutionPlan(executionPlan, current);
            const reviewInput = prepareReviewInput(frozen, executionPlan, simulation);
            // The review ledger is local-only and does not authorize any Jira write.
            // A failed recheck must revoke any still-prepared prior sandbox review for this Run.
            if (!reviewInput && db.getLatestExecutionReview(run.id)?.status === 'PREPARED_REVIEW_ONLY')
                db.invalidateMockExecution(run.id, 'Jira 현재 필드값 불일치 또는 모의 계획 차단');
            const executionReview = reviewInput ? db.prepareExecutionReview(reviewInput) : null;
            writeJson(res, 200, { executionReview, ...result, runId: run.id, candidateFingerprint: precheck.candidateFingerprint,
                executionPlan: { ...executionPlan, commands: executionPlan.commands.slice(0, 10) }, simulation: { ...simulation, results: simulation.results.slice(0, 10) },
                note: result.note + ' G3-C16 실행 계획은 메모리 모의 검증이며 Jira 변경 API는 비활성 상태입니다.' });
            return;
        }
        const runMatch = pathname.match(/^\/api\/runs\/([0-9a-f-]{36})(?:\/(advance|cancel))?$/i);
        if (runMatch && req.method === 'GET' && !runMatch[2]) {
            const url = new URL(req.url || '/', `http://127.0.0.1:${portNum}`);
            const offset = Number(url.searchParams.get('offset') || 0);
            if (!Number.isInteger(offset) || offset < 0) {
                writeJson(res, 422, { error: 'offset은 음수가 아닌 정수여야 합니다.' });
                return;
            }
            const outcomeParam = url.searchParams.get('outcome') || 'ALL';
            if (!['ALL', 'PROPOSED', 'SKIP'].includes(outcomeParam)) {
                writeJson(res, 422, { error: '지원하지 않는 판정 필터입니다.' });
                return;
            }
            const detail = db.getRunDetails(runMatch[1], 100, offset, outcomeParam);
            if (!detail) {
                writeJson(res, 404, { error: '실행 이력이 없습니다.' });
                return;
            }
            const frozenProfile = db.getRunProfile(runMatch[1]);
            const activeProfile = db.getProfile(detail.run.profileId);
            writeJson(res, 200, { ...detail, scope: buildRunScopeEvidence(frozenProfile, detail.run, activeProfile) });
            return;
        }
        if (runMatch && runMatch[2] === 'advance' && req.method === 'POST') {
            await getBody(req);
            if (operations.isProcessingRun(runMatch[1])) {
                writeJson(res, 409, { error: '예약 실행이 자동 진행 중입니다. 결과를 확인한 후 재시도하세요.' });
                return;
            }
            if (!db.getRun(runMatch[1])) {
                writeJson(res, 404, { error: '실행 이력이 없습니다.' });
                return;
            }
            const profile = db.getRunProfile(runMatch[1]);
            const jira = profile.sourceMode === 'DEMO' ? legacyJira : await accountService.clientFor(profile);
            const before = db.getRun(runMatch[1]);
            const start = Date.now();
            try {
                const run = await advanceDryRun(db, jira, runMatch[1]);
                recordRunEvent({ event: 'STEP_OK', runId: run.id, project: run.projectKey, fromStage: before.stage, toStage: run.stage,
                    status: run.status, durationMs: Date.now() - start, issues: run.issueCount, context: run.contextCount || 0,
                    history: run.auditCount || 0, evaluated: run.evaluatedCount || 0, proposed: run.proposedCount || 0 });
                if (run.status === 'SUCCESS')
                    void operations.notifyManual(run);
                writeJson(res, 200, { run, readOnly: true, predictedActionCount: run.proposedCount || 0 });
                return;
            }
            catch (error) {
                const after = db.getRun(runMatch[1]);
                if (after)
                    void operations.notifyManual(after);
                recordRunEvent({ event: 'STEP_ERROR', runId: runMatch[1], project: before.projectKey, stage: before.stage,
                    durationMs: Date.now() - start, afterStatus: after?.status || 'UNKNOWN', error: plainMessage(error).slice(0, 500) });
                throw error;
            }
        }
        if (runMatch && runMatch[2] === 'cancel' && req.method === 'POST') {
            await getBody(req);
            writeJson(res, 200, { run: db.cancelRun(runMatch[1]) });
            return;
        }
        // G2 safety gate: no production Jira mutations. Run ledger is local-only.
        if (req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE' || req.method === 'PATCH') {
            writeJson(res, 403, { error: 'G3는 READ_ONLY 단계입니다. Jira 실제 변경 및 기본 RULE-001~006 실행은 아직 차단합니다.' });
            return;
        }
        writeJson(res, 404, { error: '요청한 API가 없습니다.' });
    }
    catch (e) {
        const message = plainMessage(e);
        const status = /UNIQUE constraint failed|진행 중인 실행|재개할 수 없는|이미 해당 실행|일치하지 않습니다|모의 실행|모의 원장|검토 원장|중복 실행|동시 실행|만료되었거나|무효이거나|현재 상태에서/.test(message) ? 409 : /임시 프로젝트|로컬 임시|입력|허용|프로필 이름|형식|Jira 주소|Jira 사이트|Jira 프로젝트|알 수 없는|길이|최대|허용 범위|크기|문자|찾을 수|규칙|조건|실행 방식|비교|지원되지 않는|계정|토큰|Cloud ID|보안 저장소|Credential|이메일|템플릿|초안/.test(message) ? 422 : (e?.status === 401 ? 401 : e?.status === 403 ? 403 : e?.status === 404 ? 404 : 500);
        writeJson(res, status, { error: message });
    }
});
server.listen(portNum, '127.0.0.1', () => {
    console.log(`[${BUILD_MARKER}] G3_C14_READ_ONLY localhost app`);
    console.log(`URL: http://127.0.0.1:${portNum}`);
    operations.start();
    console.log('Jira credentials: ' + (jiraConfigured() ? 'stored account or launcher credentials available' : 'NOT configured (offline profile mode)'));
    console.log('Data: ' + dataDir);
    console.log('Dry Run diagnostics: ' + runLogPath);
    console.log('Press Ctrl+C to stop.');
    // Launcher-only convenience: open default browser once the server is listening.
    // Never execute .mjs through a Windows file association.
    if (process.platform === 'win32' && process.env.JSA_AUTO_OPEN_BROWSER === '1') {
        try {
            const browser = spawn('explorer.exe', [`http://127.0.0.1:${portNum}`], {
                detached: true, stdio: 'ignore', windowsHide: true,
            });
            browser.on('error', (err) => console.warn('[JSA] Browser auto-open failed:', err.message));
            browser.unref();
        }
        catch (err) {
            console.warn('[JSA] Browser auto-open failed:', err instanceof Error ? err.message : String(err));
        }
    }
});
server.on('error', (e) => { console.error('서버 실행 실패:', e?.code === 'EADDRINUSE' ? '해당 포트를 이미 사용 중입니다.' : plainMessage(e)); process.exitCode = 1; operations.stop(); db.close(); });
function shutdown() { operations.stop(); server.close(() => { if (!operations.getPublic().running)
    db.close(); process.exit(0); }); }
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
