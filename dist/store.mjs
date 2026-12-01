/** BUILD_MARKER: JSA_LOCAL_G3C11_V1_5_15_20261109 | branch-scoped read-only parent resolution */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { validateRuleDraft } from './rule-drafts.mjs';
import { validateComposedRule } from './composed-rules.mjs';
import { evaluateIssue, validIsoDay } from './evaluation.mjs';
import { evaluateBaseline } from './baseline-evaluation.mjs';
import { DEMO_ID, DEMO_JIRA_URL } from './demo.mjs';
import { defaultProfileInput } from './domain.mjs';
export class Store {
    /** G3-C10: immutable run-wide baseline results are built once per process; SQLite remains authoritative. */
    baselineEvaluationCache = null;
    db;
    dbFile;
    constructor(dataDir) {
        mkdirSync(dataDir, { recursive: true, mode: 0o700 });
        this.dbFile = join(dataDir, 'automation.sqlite');
        this.db = new DatabaseSync(this.dbFile);
        this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, jira_base_url TEXT NOT NULL,
        project_key TEXT NOT NULL, data_json TEXT NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        UNIQUE(jira_base_url, project_key)
      );
      CREATE TABLE IF NOT EXISTS inspections (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL,
        profile_name TEXT NOT NULL, project_key TEXT NOT NULL,
        kind TEXT NOT NULL, status TEXT NOT NULL,
        created_at TEXT NOT NULL, finished_at TEXT,
        issue_count INTEGER NOT NULL DEFAULT 0, is_truncated INTEGER NOT NULL DEFAULT 0,
        error TEXT NOT NULL DEFAULT '', issue_samples_json TEXT NOT NULL DEFAULT '[]'
      );
      CREATE INDEX IF NOT EXISTS idx_inspections_created ON inspections(created_at DESC);
    `);
        // G3-C8 additive account metadata. API tokens are held ONLY in Windows CurrentUser DPAPI files.
        this.db.exec(`CREATE TABLE IF NOT EXISTS jira_accounts (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, site_url TEXT NOT NULL,
      email TEXT NOT NULL, auth_mode TEXT NOT NULL, cloud_id TEXT NOT NULL DEFAULT '',
      credential_ref TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );`);
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS automation_runs (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, profile_name TEXT NOT NULL,
        project_key TEXT NOT NULL, profile_json TEXT NOT NULL,
        status TEXT NOT NULL, stage TEXT NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, finished_at TEXT,
        issue_limit INTEGER NOT NULL, page_count INTEGER NOT NULL DEFAULT 0,
        issue_count INTEGER NOT NULL DEFAULT 0, work_count INTEGER NOT NULL DEFAULT 0,
        truncated INTEGER NOT NULL DEFAULT 0, last_error TEXT NOT NULL DEFAULT '',
        next_page_token TEXT, ledger_cursor TEXT NOT NULL DEFAULT '', cancel_requested INTEGER NOT NULL DEFAULT 0
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_runs_single_active ON automation_runs((1)) WHERE status IN ('PAUSED','RUNNING');
      CREATE INDEX IF NOT EXISTS idx_runs_created ON automation_runs(created_at DESC);
      CREATE TABLE IF NOT EXISTS run_snapshots (
        run_id TEXT NOT NULL REFERENCES automation_runs(id), issue_key TEXT NOT NULL,
        issue_json TEXT NOT NULL, created_at TEXT NOT NULL,
        PRIMARY KEY(run_id, issue_key)
      );
      CREATE TABLE IF NOT EXISTS work_ledger (
        id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES automation_runs(id),
        issue_key TEXT NOT NULL, rule_id TEXT NOT NULL,
        action_type TEXT NOT NULL, status TEXT NOT NULL,
        reason TEXT NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL,
        UNIQUE(run_id,issue_key,rule_id,action_type)
      );
      CREATE INDEX IF NOT EXISTS idx_work_by_run ON work_ledger(run_id,issue_key);
    `);
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS rule_drafts (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        definition_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_rule_drafts_profile ON rule_drafts(profile_id, updated_at DESC);
    `);
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS composed_rule_drafts (
        id TEXT PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        definition_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_composed_rule_drafts_profile ON composed_rule_drafts(profile_id, updated_at DESC);
    `);
        // G3-C18-B: new independent local template snapshots. Never join the live
        // 'latest basic condition draft' lookup and never write to Jira.
        this.db.exec(`CREATE TABLE IF NOT EXISTS rule_templates (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK(source_type IN ('conditions','composer')),
      source_draft_id TEXT NOT NULL,
      definition_json TEXT NOT NULL,
      created_at TEXT NOT NULL,updated_at TEXT NOT NULL
    ); CREATE INDEX IF NOT EXISTS idx_rule_templates_profile ON rule_templates(profile_id,created_at DESC);`);
        // Additive migration; never replace existing G1/G2 profiles, drafts or execution history.
        const names = new Set(this.db.prepare('PRAGMA table_info(automation_runs)').all().map(x => x.name));
        for (const [field, decl] of [
            ['run_kind', "TEXT NOT NULL DEFAULT 'SCOPE_ONLY'"], ['rule_snapshot_json', "TEXT NOT NULL DEFAULT ''"],
            ['reference_date', "TEXT NOT NULL DEFAULT ''"], ['evaluation_cursor', "TEXT NOT NULL DEFAULT ''"],
            ['evaluated_count', 'INTEGER NOT NULL DEFAULT 0'], ['matched_count', 'INTEGER NOT NULL DEFAULT 0'],
            ['proposed_count', 'INTEGER NOT NULL DEFAULT 0'], ['skipped_count', 'INTEGER NOT NULL DEFAULT 0']
        ])
            if (!names.has(field))
                this.db.exec(`ALTER TABLE automation_runs ADD COLUMN ${field} ${decl}`);
        this.db.exec(`CREATE TABLE IF NOT EXISTS rule_eval_ledger (
      run_id TEXT NOT NULL REFERENCES automation_runs(id), issue_key TEXT NOT NULL,
      action_index INTEGER NOT NULL, rule_name TEXT NOT NULL, action_type TEXT NOT NULL,
      field TEXT NOT NULL, before_value TEXT NOT NULL, after_value TEXT NOT NULL,
      outcome TEXT NOT NULL, code TEXT NOT NULL, reason TEXT NOT NULL,
      PRIMARY KEY(run_id,issue_key,action_index));
      CREATE INDEX IF NOT EXISTS idx_rule_eval_run ON rule_eval_ledger(run_id,issue_key,action_index);`);
        // G3-B2 stores complete-project hierarchy separately from user-targeted snapshots.
        this.db.exec(`CREATE TABLE IF NOT EXISTS run_context_issues (
      run_id TEXT NOT NULL REFERENCES automation_runs(id), issue_key TEXT NOT NULL,
      issue_json TEXT NOT NULL, PRIMARY KEY(run_id,issue_key));
      CREATE INDEX IF NOT EXISTS idx_run_context ON run_context_issues(run_id,issue_key);`);
        // G3-C10H2: bounded per-run parent lookup ledger. No Jira mutations, no user-data migration.
        this.db.exec(`CREATE TABLE IF NOT EXISTS run_parent_probes (
      run_id TEXT NOT NULL REFERENCES automation_runs(id), parent_key TEXT NOT NULL,
      outcome TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(run_id,parent_key));
      CREATE INDEX IF NOT EXISTS idx_parent_probes ON run_parent_probes(run_id,parent_key);`);
        const g3b2 = new Set(this.db.prepare('PRAGMA table_info(automation_runs)').all().map(x => x.name));
        for (const [key, decl] of [
            ['context_next_token', 'TEXT'], ['context_count', 'INTEGER NOT NULL DEFAULT 0'],
            ['history_cursor', "TEXT NOT NULL DEFAULT ''"], ['audit_count', 'INTEGER NOT NULL DEFAULT 0'],
            ['hierarchy_verified', 'INTEGER NOT NULL DEFAULT 0']
        ])
            if (!g3b2.has(key))
                this.db.exec(`ALTER TABLE automation_runs ADD COLUMN ${key} ${decl}`);
        const g3c = new Set(this.db.prepare('PRAGMA table_info(automation_runs)').all().map(x => x.name));
        for (const [key, decl] of [
            ['transition_verify_cursor', "TEXT NOT NULL DEFAULT ''"],
            ['transition_checked_count', 'INTEGER NOT NULL DEFAULT 0'],
            ['transition_blocked_count', 'INTEGER NOT NULL DEFAULT 0']
        ])
            if (!g3c.has(key))
                this.db.exec(`ALTER TABLE automation_runs ADD COLUMN ${key} ${decl}`);
        this.db.prepare(`INSERT OR REPLACE INTO app_meta (key,value) VALUES ('schema_version','8')`).run();
        // G3-C2 additive parity evidence storage; no original exported rows or credentials stored.
        this.db.exec(`CREATE TABLE IF NOT EXISTS parity_reports (
      id TEXT PRIMARY KEY, local_run_id TEXT NOT NULL REFERENCES automation_runs(id),
      profile_key TEXT NOT NULL, source_run_id TEXT NOT NULL, created_at TEXT NOT NULL,
      gate TEXT NOT NULL, report_json TEXT NOT NULL
    ); CREATE INDEX IF NOT EXISTS idx_parity_reports_run ON parity_reports(local_run_id,created_at DESC);`);
        this.db.prepare(`INSERT OR REPLACE INTO app_meta (key,value) VALUES ('schema_version','9')`).run();
        // G3-C16B: durable, review-only mutation ledger. No approval tokens or Jira credentials.
        // A new recheck supersedes the prior review for that Run; actual writes remain impossible.
        this.db.exec(`CREATE TABLE IF NOT EXISTS execution_reviews (
      id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES automation_runs(id),
      profile_id TEXT NOT NULL, project_key TEXT NOT NULL, jira_site TEXT NOT NULL,
      candidate_fingerprint TEXT NOT NULL, plan_hash TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PREPARED_REVIEW_ONLY','SUPERSEDED','CANCELLED')),
      created_at TEXT NOT NULL, expires_at TEXT NOT NULL, command_count INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_execution_reviews_run ON execution_reviews(run_id,created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_execution_reviews_one_current ON execution_reviews(run_id)
      WHERE status='PREPARED_REVIEW_ONLY';
    CREATE TABLE IF NOT EXISTS execution_review_commands (
      review_id TEXT NOT NULL REFERENCES execution_reviews(id), ordinal INTEGER NOT NULL,
      issue_key TEXT NOT NULL, action_type TEXT NOT NULL, field TEXT NOT NULL,
      before_value TEXT NOT NULL, after_value TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW', PRIMARY KEY(review_id,ordinal)
    );`);
        // G3-C16C: additive sandbox-only execution journal. One local simulation per review.
        // No network/write ports are referenced, and no production approval is persisted.
        this.db.exec(`CREATE TABLE IF NOT EXISTS execution_mock_sessions (
      id TEXT PRIMARY KEY, review_id TEXT NOT NULL UNIQUE REFERENCES execution_reviews(id),
      run_id TEXT NOT NULL REFERENCES automation_runs(id),
      status TEXT NOT NULL CHECK(status IN ('APPROVED','RUNNING','PAUSED','COMPLETE','CANCELLED','INVALIDATED','BLOCKED')),
      approved_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT ''
    ); CREATE INDEX IF NOT EXISTS idx_execution_mock_run ON execution_mock_sessions(run_id,approved_at DESC);`);
        const mockCols = new Set(this.db.prepare('PRAGMA table_info(execution_review_commands)').all().map(x => x.name));
        if (!mockCols.has('mock_value'))
            this.db.exec('ALTER TABLE execution_review_commands ADD COLUMN mock_value TEXT');
        if (!mockCols.has('mock_finished_at'))
            this.db.exec('ALTER TABLE execution_review_commands ADD COLUMN mock_finished_at TEXT');
        if (!mockCols.has('mock_error'))
            this.db.exec("ALTER TABLE execution_review_commands ADD COLUMN mock_error TEXT NOT NULL DEFAULT ''");
        this.db.prepare(`INSERT OR REPLACE INTO app_meta (key,value) VALUES ('schema_version','11')`).run();
        this.ensureDemoProject();
        // If Windows is restarted mid-request, no Jira writes occurred; resume from committed checkpoint.
        // Interrupted mock step is never replayed automatically; resume requires fresh read-only verification.
        this.db.prepare(`UPDATE execution_mock_sessions SET status='PAUSED',updated_at=?,
      last_error='앱 재시작으로 중단되었습니다. 재개 전 Jira 현재값을 다시 확인하세요.'
      WHERE status='RUNNING'`).run(new Date().toISOString());
        this.db.prepare(`UPDATE automation_runs SET status='PAUSED',updated_at=?,
      last_error='이전 서버 종료 중 실행이 중단됐습니다. 저장된 체크포인트에서 완료까지 진행을 다시 누를 수 있습니다.'
      WHERE status='RUNNING'`).run(new Date().toISOString());
    }
    /** G3-C16B: atomic local plan evidence; no Jira mutation, no production approval. */
    prepareExecutionReview(input) {
        if (input.commands.length < 1 || input.commands.length > 300)
            throw new Error('검토 원장 후보는 1~300건만 허용합니다.');
        if (!/^[a-f0-9]{64}$/i.test(input.planHash) || !/^[a-f0-9]{64}$/i.test(input.candidateFingerprint))
            throw new Error('실행 계획 또는 후보 지문이 올바르지 않습니다.');
        const run = this.getRun(input.runId);
        if (!run || run.status !== 'SUCCESS' || run.stage !== 'COMPLETE' || run.runKind !== 'BASE_RULE_EVAL' ||
            run.profileId !== input.profileId || run.projectKey !== input.projectKey)
            throw new Error('완료된 동일 프로젝트의 기본 룰 Run만 준비할 수 있습니다.');
        const ordinals = new Set();
        for (const c of input.commands) {
            if (!Number.isSafeInteger(c.ordinal) || c.ordinal < 1 || ordinals.has(c.ordinal))
                throw new Error('중복되거나 잘못된 실행 순서입니다.');
            if (!c.issueKey.startsWith(input.projectKey + '-') || !/^[A-Z][A-Z0-9_]*-[1-9]\d*$/.test(c.issueKey))
                throw new Error('프로젝트 외부 일감은 기록할 수 없습니다.');
            ordinals.add(c.ordinal);
        }
        const createdAt = new Date().toISOString(), expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(), id = randomUUID();
        this.db.exec('BEGIN IMMEDIATE');
        try {
            // Existing unfinished sandbox sessions become unusable when the review is replaced.
            this.db.prepare(`UPDATE execution_mock_sessions SET status='INVALIDATED',updated_at=?,
        last_error='새 Jira 현재값 재검증으로 기존 검토 원장이 교체되었습니다.'
        WHERE run_id=? AND status IN ('APPROVED','RUNNING','PAUSED')`).run(createdAt, input.runId);
            this.db.prepare("UPDATE execution_reviews SET status='SUPERSEDED' WHERE run_id=? AND status='PREPARED_REVIEW_ONLY'").run(input.runId);
            this.db.prepare(`INSERT INTO execution_reviews
        (id,run_id,profile_id,project_key,jira_site,candidate_fingerprint,plan_hash,status,created_at,expires_at,command_count)
        VALUES (?,?,?,?,?,?,?,'PREPARED_REVIEW_ONLY',?,?,?)`).run(id, input.runId, input.profileId, input.projectKey, input.jiraSite, input.candidateFingerprint, input.planHash, createdAt, expiresAt, input.commands.length);
            const insert = this.db.prepare(`INSERT INTO execution_review_commands
        (review_id,ordinal,issue_key,action_type,field,before_value,after_value) VALUES (?,?,?,?,?,?,?)`);
            for (const c of input.commands)
                insert.run(id, c.ordinal, c.issueKey, c.actionType, c.field, c.before, c.after);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
        return { id, runId: input.runId, status: 'PREPARED_REVIEW_ONLY', commandCount: input.commands.length,
            createdAt, expiresAt, planHash: input.planHash, productionWritesEnabled: false, approvalGranted: false };
    }
    /** Returns only review metadata, never credentials. Expiration is computed at read time. */
    getLatestExecutionReview(runId) {
        const row = this.db.prepare(`SELECT * FROM execution_reviews WHERE run_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(runId);
        if (!row)
            return null;
        const expired = row.status === 'PREPARED_REVIEW_ONLY' && Date.parse(row.expires_at) < Date.now();
        return { id: String(row.id), runId: String(row.run_id), profileId: String(row.profile_id),
            projectKey: String(row.project_key), jiraSite: String(row.jira_site),
            candidateFingerprint: String(row.candidate_fingerprint), planHash: String(row.plan_hash),
            status: expired ? 'EXPIRED' : String(row.status), commandCount: Number(row.command_count),
            createdAt: String(row.created_at), expiresAt: String(row.expires_at),
            productionWritesEnabled: false, approvalGranted: false };
    }
    cancelExecutionReview(runId, reviewId) {
        const changed = this.db.prepare(`UPDATE execution_reviews SET status='CANCELLED'
      WHERE id=? AND run_id=? AND status='PREPARED_REVIEW_ONLY'`).run(reviewId, runId).changes;
        return changed === 1;
    }
    /** G3-C16C: sandbox lifecycle. Approval here is NEVER production approval. */
    getMockExecution(runId) {
        const row = this.db.prepare(`SELECT s.*,r.plan_hash,r.candidate_fingerprint,r.command_count,r.expires_at,r.status AS review_status
      FROM execution_mock_sessions s JOIN execution_reviews r ON r.id=s.review_id
      WHERE s.run_id=? ORDER BY s.approved_at DESC,s.rowid DESC LIMIT 1`).get(runId);
        if (!row)
            return null;
        const expired = Date.parse(String(row.expires_at)) <= Date.now();
        const preview = this.db.prepare(`SELECT ordinal,issue_key,field,status,mock_error FROM execution_review_commands
      WHERE review_id=? ORDER BY ordinal LIMIT 10`).all(row.review_id);
        return { id: String(row.id), reviewId: String(row.review_id), runId: String(row.run_id),
            status: expired && !['COMPLETE', 'CANCELLED', 'INVALIDATED', 'BLOCKED'].includes(row.status) ? 'EXPIRED' : String(row.status),
            completedCount: Number(row.completed_count), commandCount: Number(row.command_count),
            approvedAt: String(row.approved_at), updatedAt: String(row.updated_at), expiresAt: String(row.expires_at),
            lastError: String(row.last_error), commands: preview.map(c => ({ ordinal: Number(c.ordinal), issueKey: String(c.issue_key),
                field: String(c.field), status: String(c.status), error: String(c.mock_error) })),
            mockApprovalGranted: true, approvalGranted: false, productionWritesEnabled: false };
    }
    approveMockExecution(runId, reviewId) {
        const now = new Date().toISOString();
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const review = this.db.prepare(`SELECT * FROM execution_reviews WHERE id=? AND run_id=?`).get(reviewId, runId);
            if (!review || review.status !== 'PREPARED_REVIEW_ONLY' || Date.parse(review.expires_at) <= Date.now())
                throw new Error('검토 원장이 무효이거나 만료되었습니다. Jira 현재값 재확인부터 다시 진행하세요.');
            const existing = this.db.prepare(`SELECT id FROM execution_mock_sessions WHERE review_id=?`).get(reviewId);
            if (existing)
                throw new Error('같은 검토 원장은 다시 승인할 수 없습니다. 중단된 모의 실행을 재개하세요.');
            const commands = this.db.prepare(`SELECT * FROM execution_review_commands WHERE review_id=? ORDER BY ordinal`).all(reviewId);
            if (commands.length !== review.command_count || !commands.length || commands.length > 300)
                throw new Error('검토 원장의 후보 건수가 변경되었습니다.');
            const keys = new Set();
            for (const c of commands) {
                for (const f of String(c.field).split(',')) {
                    const key = String(c.issue_key) + '|' + f;
                    if (keys.has(key))
                        throw new Error('동일 일감의 동일 필드가 중복되어 모의 실행할 수 없습니다.');
                    keys.add(key);
                }
                if (c.status !== 'PENDING_REVIEW')
                    throw new Error('이미 처리된 후보가 포함되어 있습니다. 중복 모의 실행을 차단합니다.');
            }
            // A superseded review must not replay a field already verified for this immutable Run.
            const prior = this.db.prepare(`SELECT c.issue_key,c.field FROM execution_review_commands c
        JOIN execution_reviews r ON r.id=c.review_id
        WHERE r.run_id=? AND r.id<>? AND c.status='MOCK_VERIFIED'`).all(runId, reviewId);
            for (const c of prior)
                for (const f of String(c.field).split(',')) {
                    if (keys.has(String(c.issue_key) + '|' + f))
                        throw new Error('같은 Run에서 모의 검증 완료한 일감·필드는 중복 실행할 수 없습니다. 새로운 Dry Run이 필요합니다.');
                }
            const id = randomUUID();
            this.db.prepare(`INSERT INTO execution_mock_sessions (id,review_id,run_id,status,approved_at,updated_at)
        VALUES (?, ?, ?, 'APPROVED', ?, ?)`).run(id, reviewId, runId, now, now);
            const update = this.db.prepare(`UPDATE execution_review_commands SET status='MOCK_PENDING',mock_value=before_value,
        mock_finished_at=NULL,mock_error='' WHERE review_id=? AND ordinal=? AND status='PENDING_REVIEW'`);
            for (const c of commands)
                if (update.run(reviewId, c.ordinal).changes !== 1)
                    throw new Error('원장 후보를 잠글 수 없습니다.');
            this.db.exec('COMMIT');
            return this.getMockExecution(runId);
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    /** One atomic local step per call. There are NO Jira HTTP calls in this method. */
    advanceMockExecution(runId) {
        const now = new Date().toISOString();
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const s = this.db.prepare(`SELECT s.*,r.status AS review_status,r.expires_at,r.command_count
        FROM execution_mock_sessions s JOIN execution_reviews r ON r.id=s.review_id
        WHERE s.run_id=? ORDER BY s.approved_at DESC,s.rowid DESC LIMIT 1`).get(runId);
            if (!s || !['APPROVED', 'RUNNING'].includes(s.status))
                throw new Error('모의 실행 승인이 없거나 일시중지 상태입니다.');
            if (s.review_status !== 'PREPARED_REVIEW_ONLY' || Date.parse(s.expires_at) <= Date.now())
                throw new Error('검토 원장이 만료되었거나 교체되었습니다. 실행을 중지하세요.');
            const c = this.db.prepare(`SELECT * FROM execution_review_commands WHERE review_id=? AND status='MOCK_PENDING'
        ORDER BY ordinal LIMIT 1`).get(s.review_id);
            if (!c) {
                if (Number(s.completed_count) !== Number(s.command_count))
                    throw new Error('모의 원장의 완료 건수가 일치하지 않습니다.');
                this.db.prepare("UPDATE execution_mock_sessions SET status='COMPLETE',updated_at=? WHERE id=?").run(now, s.id);
                this.db.exec('COMMIT');
                return this.getMockExecution(runId);
            }
            // Fail closed when the sandbox's own current value is not the frozen precondition.
            if (c.mock_value !== c.before_value) {
                this.db.prepare(`UPDATE execution_review_commands SET status='MOCK_BLOCKED',mock_error=?,mock_finished_at=? WHERE review_id=? AND ordinal=?`)
                    .run('모의 현재값이 동결된 기준값과 일치하지 않습니다.', now, s.review_id, c.ordinal);
                this.db.prepare("UPDATE execution_mock_sessions SET status='BLOCKED',last_error=?,updated_at=? WHERE id=?")
                    .run('모의 현재값 변동: 신규 검토 원장이 필요합니다.', now, s.id);
                this.db.exec('COMMIT');
                return this.getMockExecution(runId);
            }
            // Assign target in SQLite, then verify the persisted value before recording completion.
            if (this.db.prepare(`UPDATE execution_review_commands SET mock_value=after_value, status='MOCK_VERIFIED',
        mock_finished_at=?,mock_error='' WHERE review_id=? AND ordinal=? AND status='MOCK_PENDING' AND mock_value=before_value`)
                .run(now, s.review_id, c.ordinal).changes !== 1)
                throw new Error('동시 실행 또는 모의 현재값 불일치로 처리하지 않았습니다.');
            const check = this.db.prepare(`SELECT mock_value,after_value,status FROM execution_review_commands WHERE review_id=? AND ordinal=?`)
                .get(s.review_id, c.ordinal);
            if (check.mock_value !== check.after_value || check.status !== 'MOCK_VERIFIED')
                throw new Error('모의 적용 직후 검증 실패');
            const completed = Number(s.completed_count) + 1;
            this.db.prepare(`UPDATE execution_mock_sessions SET status=?,completed_count=?,updated_at=?,last_error='' WHERE id=?`)
                .run(completed === Number(s.command_count) ? 'COMPLETE' : 'RUNNING', completed, now, s.id);
            this.db.exec('COMMIT');
            return this.getMockExecution(runId);
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    changeMockExecution(runId, action) {
        const current = this.getMockExecution(runId);
        if (!current)
            throw new Error('모의 실행 원장을 찾을 수 없습니다.');
        const allowed = action === 'PAUSE' ? ['APPROVED', 'RUNNING'] : action === 'RESUME' ? ['PAUSED'] : ['APPROVED', 'RUNNING', 'PAUSED'];
        if (!allowed.includes(current.status))
            throw new Error('현재 상태에서 요청한 모의 실행 작업을 할 수 없습니다.');
        const next = action === 'PAUSE' ? 'PAUSED' : action === 'RESUME' ? 'APPROVED' : 'CANCELLED';
        const updated = this.db.prepare(`UPDATE execution_mock_sessions SET status=?,updated_at=?
      WHERE id=? AND status=?`).run(next, new Date().toISOString(), current.id, current.status);
        if (updated.changes !== 1)
            throw new Error('모의 실행 상태가 다른 작업으로 변경되었습니다.');
        return this.getMockExecution(runId);
    }
    invalidateMockExecution(runId, reason) {
        const now = new Date().toISOString();
        this.db.exec('BEGIN IMMEDIATE');
        try {
            this.db.prepare(`UPDATE execution_mock_sessions SET status='INVALIDATED',last_error=?,updated_at=?
        WHERE run_id=? AND status IN ('APPROVED','RUNNING','PAUSED')`).run(reason.slice(0, 300), now, runId);
            this.db.prepare(`UPDATE execution_reviews SET status='CANCELLED'
        WHERE run_id=? AND status='PREPARED_REVIEW_ONLY'`).run(runId);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    getAppMeta(key) { const row = this.db.prepare('SELECT value FROM app_meta WHERE key=?').get(key); return row?.value || ''; }
    setAppMeta(key, value) { this.db.prepare('INSERT INTO app_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value); }
    close() { this.baselineEvaluationCache = null; this.db.close(); }
    ensureDemoProject() {
        const exists = this.db.prepare('SELECT id FROM profiles WHERE id=?').get(DEMO_ID);
        if (exists)
            return;
        const now = new Date().toISOString();
        const input = { ...defaultProfileInput(), sourceMode: 'DEMO', name: '임시 프로젝트 · 로컬 샘플', jiraBaseUrl: DEMO_JIRA_URL, projectKey: 'DEMO',
            targetMilestone: 'M4', allowedEditorDisplayNames: ['Automation for Jira'] };
        this.db.prepare('INSERT OR IGNORE INTO profiles (id,name,jira_base_url,project_key,data_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
            .run(DEMO_ID, input.name, input.jiraBaseUrl, input.projectKey, JSON.stringify(input), now, now);
    }
    listAccounts() {
        return this.db.prepare('SELECT * FROM jira_accounts ORDER BY updated_at DESC').all().map(r => this.toAccount(r));
    }
    toAccount(r) { return { id: r.id, name: r.name, siteUrl: r.site_url, email: r.email, authMode: r.auth_mode, cloudId: r.cloud_id, credentialRef: r.credential_ref, createdAt: r.created_at, updatedAt: r.updated_at }; }
    getAccount(id) { const r = this.db.prepare('SELECT * FROM jira_accounts WHERE id=?').get(id); return r ? this.toAccount(r) : null; }
    createAccount(input, ref) {
        const id = randomUUID(), now = new Date().toISOString();
        this.db.prepare('INSERT INTO jira_accounts (id,name,site_url,email,auth_mode,cloud_id,credential_ref,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').run(id, input.name, input.siteUrl, input.email, input.authMode, input.cloudId, ref, now, now);
        return this.getAccount(id);
    }
    updateAccount(id, input, ref) {
        const result = this.db.prepare('UPDATE jira_accounts SET name=?,site_url=?,email=?,auth_mode=?,cloud_id=?,credential_ref=?,updated_at=? WHERE id=?').run(input.name, input.siteUrl, input.email, input.authMode, input.cloudId, ref, new Date().toISOString(), id);
        return Number(result.changes) > 0 ? this.getAccount(id) : null;
    }
    countAccountReferences(id) {
        return this.db.prepare("SELECT (SELECT COUNT(*) FROM profiles WHERE json_extract(data_json, '$.accountId')=?) + (SELECT COUNT(*) FROM automation_runs WHERE status IN ('PAUSED','RUNNING') AND json_extract(profile_json, '$.accountId')=?) AS n").get(id, id).n;
    }
    countActiveAccountRuns(id) {
        return this.db.prepare("SELECT COUNT(*) AS n FROM automation_runs WHERE status IN ('PAUSED','RUNNING') AND json_extract(profile_json, '$.accountId')=?").get(id).n;
    }
    deleteAccount(id) { return Number(this.db.prepare('DELETE FROM jira_accounts WHERE id=?').run(id).changes) > 0; }
    listProfiles() {
        const rows = this.db.prepare('SELECT * FROM profiles ORDER BY name COLLATE NOCASE').all();
        return rows.map(r => this.toProfile(r));
    }
    getProfile(id) {
        const row = this.db.prepare('SELECT * FROM profiles WHERE id=?').get(id);
        return row ? this.toProfile(row) : null;
    }
    toProfile(row) {
        return { ...JSON.parse(row.data_json), id: row.id, createdAt: row.created_at, updatedAt: row.updated_at };
    }
    createProfile(input) {
        const now = new Date().toISOString(), id = randomUUID();
        this.db.prepare('INSERT INTO profiles (id,name,jira_base_url,project_key,data_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
            .run(id, input.name, input.jiraBaseUrl, input.projectKey, JSON.stringify(input), now, now);
        return this.getProfile(id);
    }
    updateProfile(id, input) {
        if (!this.getProfile(id))
            return null;
        if (id === DEMO_ID)
            throw new Error('임시 프로젝트는 읽기 전용 기본 프로필입니다.');
        this.db.prepare('UPDATE profiles SET name=?, jira_base_url=?, project_key=?, data_json=?, updated_at=? WHERE id=?')
            .run(input.name, input.jiraBaseUrl, input.projectKey, JSON.stringify(input), new Date().toISOString(), id);
        return this.getProfile(id);
    }
    /** UX-R5-B: atomic project-owned rule toggles only. Never rewrite unrelated profile fields. */
    updateEnabledRules(id, enabledRules, expectedUpdatedAt) {
        if (id === DEMO_ID)
            return { status: 'readonly' };
        const row = this.db.prepare('SELECT data_json,updated_at FROM profiles WHERE id=?').get(id);
        if (!row)
            return { status: 'missing' };
        if (row.updated_at !== expectedUpdatedAt)
            return { status: 'conflict' };
        const data = JSON.parse(row.data_json);
        const nextTimestamp = new Date(Math.max(Date.now(), Date.parse(row.updated_at) + 1 || 0)).toISOString();
        const result = this.db.prepare('UPDATE profiles SET data_json=?,updated_at=? WHERE id=? AND updated_at=?')
            .run(JSON.stringify({ ...data, enabledRules }), nextTimestamp, id, expectedUpdatedAt);
        if (Number(result.changes) !== 1)
            return { status: 'conflict' };
        return { status: 'updated', profile: this.getProfile(id) };
    }
    deleteProfile(id) {
        if (id === DEMO_ID)
            throw new Error('임시 프로젝트는 삭제할 수 없습니다.');
        const result = this.db.prepare('DELETE FROM profiles WHERE id=?').run(id);
        return Number(result.changes) > 0;
    }
    toRuleDraft(row) {
        return { ...JSON.parse(row.definition_json), id: row.id, createdAt: row.created_at, updatedAt: row.updated_at, status: 'DRAFT' };
    }
    listRuleDrafts(profileId) {
        return this.db.prepare('SELECT * FROM rule_drafts WHERE profile_id=? ORDER BY updated_at DESC, rowid DESC').all(profileId).map(r => this.toRuleDraft(r));
    }
    getBaseRuleFilterSnapshot(profileId) {
        const drafts = this.listRuleDrafts(profileId);
        const filters = {};
        // Most recently saved condition change per base rule; frozen when the run is created.
        for (const draft of drafts)
            if (!filters[draft.actionRuleId]) {
                const { profileId, name, trigger, match, conditions, actionRuleId } = draft;
                filters[actionRuleId] = { profileId, name, trigger, match, conditions, actionRuleId };
            }
        return filters;
    }
    getRuleDraft(id) {
        const row = this.db.prepare('SELECT * FROM rule_drafts WHERE id=?').get(id);
        return row ? this.toRuleDraft(row) : null;
    }
    createRuleDraft(input) {
        if (!this.getProfile(input.profileId))
            throw new Error('규칙에 연결할 프로젝트를 찾을 수 없습니다.');
        const now = new Date().toISOString(), id = randomUUID();
        this.db.prepare('INSERT INTO rule_drafts (id,profile_id,definition_json,created_at,updated_at) VALUES (?,?,?,?,?)')
            .run(id, input.profileId, JSON.stringify(input), now, now);
        return this.getRuleDraft(id);
    }
    updateRuleDraft(id, input) {
        const prev = this.getRuleDraft(id);
        if (!prev)
            return null;
        if (prev.profileId !== input.profileId)
            throw new Error('규칙의 프로젝트를 변경할 수 없습니다. 복제하여 새로 등록하세요.');
        this.db.prepare('UPDATE rule_drafts SET definition_json=?,updated_at=? WHERE id=?')
            .run(JSON.stringify(input), new Date().toISOString(), id);
        return this.getRuleDraft(id);
    }
    deleteRuleDraft(id) {
        return Number(this.db.prepare('DELETE FROM rule_drafts WHERE id=?').run(id).changes) > 0;
    }
    toComposedDraft(row) {
        return { ...JSON.parse(row.definition_json), id: row.id, createdAt: row.created_at, updatedAt: row.updated_at, status: 'DRAFT' };
    }
    listComposedDrafts(profileId) {
        return this.db.prepare('SELECT * FROM composed_rule_drafts WHERE profile_id=? ORDER BY updated_at DESC').all(profileId).map(r => this.toComposedDraft(r));
    }
    getComposedDraft(id) {
        const row = this.db.prepare('SELECT * FROM composed_rule_drafts WHERE id=?').get(id);
        return row ? this.toComposedDraft(row) : null;
    }
    createComposedDraft(input) {
        if (!this.getProfile(input.profileId))
            throw new Error('프로젝트를 찾을 수 없습니다.');
        const now = new Date().toISOString(), id = randomUUID();
        this.db.prepare('INSERT INTO composed_rule_drafts (id,profile_id,definition_json,created_at,updated_at) VALUES (?,?,?,?,?)')
            .run(id, input.profileId, JSON.stringify(input), now, now);
        return this.getComposedDraft(id);
    }
    updateComposedDraft(id, input) {
        const prev = this.getComposedDraft(id);
        if (!prev)
            return null;
        if (prev.profileId !== input.profileId)
            throw new Error('다른 프로젝트로 규칙을 이동할 수 없습니다.');
        this.db.prepare('UPDATE composed_rule_drafts SET definition_json=?,updated_at=? WHERE id=?')
            .run(JSON.stringify(input), new Date().toISOString(), id);
        return this.getComposedDraft(id);
    }
    deleteComposedDraft(id) {
        return Number(this.db.prepare('DELETE FROM composed_rule_drafts WHERE id=?').run(id).changes) > 0;
    }
    /** Template CRUD stores only frozen definitions; no operation touches rule drafts. */
    toRuleTemplate(row) {
        return { id: row.id, profileId: row.profile_id, name: row.name,
            sourceType: row.source_type, sourceDraftId: row.source_draft_id,
            definition: JSON.parse(row.definition_json), createdAt: row.created_at, updatedAt: row.updated_at };
    }
    listRuleTemplates(profileId) {
        return this.db.prepare('SELECT * FROM rule_templates WHERE profile_id=? ORDER BY created_at DESC, rowid DESC')
            .all(profileId).map(x => this.toRuleTemplate(x));
    }
    getRuleTemplate(id) {
        const row = this.db.prepare('SELECT * FROM rule_templates WHERE id=?').get(id);
        return row ? this.toRuleTemplate(row) : null;
    }
    createRuleTemplate(input) {
        if (!this.getProfile(input.profileId))
            throw new Error('프로젝트를 먼저 선택하세요.');
        const name = String(input.name || '').trim();
        if (!name || Array.from(name).length > 100)
            throw new Error('템플릿 이름은 1~100자로 입력하세요.');
        if (this.listRuleTemplates(input.profileId).length >= 50)
            throw new Error('프로젝트별 사용자 템플릿은 최대 50개입니다.');
        if (this.db.prepare('SELECT 1 FROM rule_templates WHERE profile_id=? AND lower(name)=lower(?)')
            .get(input.profileId, name))
            throw new Error('같은 이름의 템플릿이 이미 있습니다. 이름을 변경하세요.');
        if (input.sourceType !== 'conditions' && input.sourceType !== 'composer')
            throw new Error('템플릿 종류가 올바르지 않습니다.');
        const source = input.sourceType === 'conditions' ? this.getRuleDraft(input.sourceDraftId) : this.getComposedDraft(input.sourceDraftId);
        if (!source || source.profileId !== input.profileId)
            throw new Error('현재 프로젝트의 저장된 초안만 템플릿으로 등록할 수 있습니다.');
        const definition = { profileId: source.profileId, name: source.name, trigger: source.trigger, match: source.match,
            conditions: source.conditions.map(c => ({ ...c })),
            ...(input.sourceType === 'conditions' ? { actionRuleId: source.actionRuleId } :
                { actions: source.actions.map(a => ({ ...a })) }) };
        const validated = input.sourceType === 'conditions' ? validateRuleDraft(definition) : validateComposedRule(definition);
        const id = randomUUID(), at = new Date().toISOString();
        this.db.prepare(`INSERT INTO rule_templates
      (id,profile_id,name,source_type,source_draft_id,definition_json,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?)`)
            .run(id, input.profileId, name, input.sourceType, input.sourceDraftId, JSON.stringify(validated), at, at);
        return this.getRuleTemplate(id);
    }
    deleteRuleTemplate(id, profileId) {
        return Number(this.db.prepare('DELETE FROM rule_templates WHERE id=? AND profile_id=?').run(id, profileId).changes) > 0;
    }
    startInspection(profile) {
        const result = {
            id: randomUUID(), profileId: profile.id, profileName: profile.name, projectKey: profile.projectKey,
            kind: 'SEARCH_PREVIEW', status: 'RUNNING', createdAt: new Date().toISOString(), finishedAt: null,
            issueCount: 0, isTruncated: false, error: '', issues: []
        };
        this.db.prepare(`INSERT INTO inspections (id,profile_id,profile_name,project_key,kind,status,created_at,issue_count,is_truncated,error,issue_samples_json)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(result.id, result.profileId, result.profileName, result.projectKey, result.kind, result.status, result.createdAt, 0, 0, '', '[]');
        return result;
    }
    finishInspection(id, issueCount, isTruncated, issues) {
        this.db.prepare(`UPDATE inspections SET status='SUCCESS',finished_at=?,issue_count=?,is_truncated=?,error='',issue_samples_json=? WHERE id=?`)
            .run(new Date().toISOString(), issueCount, isTruncated ? 1 : 0, JSON.stringify(issues.slice(0, 100)), id);
    }
    failInspection(id, reason) {
        this.db.prepare(`UPDATE inspections SET status='FAIL',finished_at=?,error=? WHERE id=?`)
            .run(new Date().toISOString(), reason.slice(0, 600), id);
    }
    getInspections(limit = 30) {
        const rows = this.db.prepare('SELECT * FROM inspections ORDER BY created_at DESC LIMIT ?').all(Math.max(1, Math.min(100, limit)));
        return rows.map(r => ({ id: r.id, profileId: r.profile_id, profileName: r.profile_name, projectKey: r.project_key,
            kind: r.kind, status: r.status, createdAt: r.created_at, finishedAt: r.finished_at,
            issueCount: r.issue_count, isTruncated: !!r.is_truncated, error: r.error,
            issues: JSON.parse(r.issue_samples_json) }));
    }
    toRun(r) {
        const p = JSON.parse(r.profile_json);
        return { id: r.id, profileId: r.profile_id, profileName: r.profile_name, projectKey: r.project_key,
            status: r.status, stage: r.stage, createdAt: r.created_at, updatedAt: r.updated_at,
            finishedAt: r.finished_at, issueLimit: r.issue_limit, pageCount: r.page_count,
            issueCount: r.issue_count, workCount: r.work_count, truncated: !!r.truncated,
            lastError: r.last_error, nextPageToken: r.next_page_token, ledgerCursor: r.ledger_cursor,
            enabledRules: p.enabledRules, cancelRequested: !!r.cancel_requested,
            runKind: r.run_kind || 'SCOPE_ONLY', referenceDate: r.reference_date || '',
            contextNextPageToken: r.context_next_token || null, contextCount: r.context_count || 0, auditCount: r.audit_count || 0, hierarchyVerified: !!r.hierarchy_verified,
            ruleName: r.run_kind === 'BASE_RULE_EVAL' ? '기본 제공 룰 평가' : r.rule_snapshot_json ? String(JSON.parse(r.rule_snapshot_json).name || '') : '',
            evaluationCursor: r.evaluation_cursor || '', evaluatedCount: r.evaluated_count || 0,
            matchedCount: r.matched_count || 0, proposedCount: r.proposed_count || 0, skippedCount: r.skipped_count || 0,
            transitionVerifyCursor: r.transition_verify_cursor || '', transitionCheckedCount: r.transition_checked_count || 0,
            transitionBlockedCount: r.transition_blocked_count || 0 };
    }
    listRuns(limit = 40) {
        const rows = this.db.prepare('SELECT * FROM automation_runs ORDER BY created_at DESC LIMIT ?').all(Math.max(1, Math.min(100, limit)));
        return rows.map(r => this.toRun(r));
    }
    getRun(id) {
        const row = this.db.prepare('SELECT * FROM automation_runs WHERE id=?').get(id);
        return row ? this.toRun(row) : null;
    }
    getRunProfile(id) {
        const row = this.db.prepare('SELECT profile_json FROM automation_runs WHERE id=?').get(id);
        if (!row)
            throw new Error('실행 기록이 없습니다.');
        return JSON.parse(row.profile_json);
    }
    /** G3-C20-B: bounded SQLite ledger read. No new table, no network call, no writes. */
    getCandidateComparisonEvidence(id) {
        const row = this.db.prepare('SELECT profile_json,rule_snapshot_json FROM automation_runs WHERE id=?').get(id);
        if (!row)
            throw new Error('일감별 비교 차단: Run 기록이 없습니다.');
        return { profile: JSON.parse(row.profile_json), ruleSnapshot: String(row.rule_snapshot_json || '') };
    }
    getProposedCandidateRows(runId) {
        const run = this.getRun(runId);
        if (!run)
            throw new Error('일감별 비교 차단: Run 기록이 없습니다.');
        const rows = this.db.prepare(`SELECT issue_key,action_index,rule_name,action_type,field,before_value,after_value
      FROM rule_eval_ledger WHERE run_id=? AND outcome='PROPOSED'
      ORDER BY issue_key,action_index LIMIT 18001`).all(runId);
        if (rows.length > 18000)
            throw new Error('일감별 비교 차단: 후보가 18,000행을 초과합니다.');
        if (rows.length !== Number(run.proposedCount || 0))
            throw new Error('일감별 비교 차단: 저장된 후보 수와 실행 집계가 일치하지 않습니다.');
        return rows.map(r => ({ issueKey: String(r.issue_key), actionIndex: Number(r.action_index),
            ruleName: String(r.rule_name), actionType: String(r.action_type), field: String(r.field),
            before: String(r.before_value), after: String(r.after_value) }));
    }
    createDryRun(profile, limit, evaluation, baseline, referenceDate) {
        if (!Number.isInteger(limit) || limit < 1 || limit > 10000)
            throw new Error('Dry Run 조회 상한은 1~10000입니다.');
        if (evaluation && baseline)
            throw new Error('기본 규칙과 신규 룰을 동시에 선택할 수 없습니다.');
        if (referenceDate && !validIsoDay(referenceDate))
            throw new Error('예약 실행 기준일이 올바르지 않습니다.');
        if (evaluation) {
            if (evaluation.rule.profileId !== profile.id)
                throw new Error('선택한 규칙이 다른 프로젝트에 속합니다.');
            if (!validIsoDay(evaluation.referenceDate))
                throw new Error('Dry Run 기준일이 잘못되었습니다.');
        }
        const now = new Date().toISOString(), id = randomUUID();
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const active = this.db.prepare("SELECT id FROM automation_runs WHERE status IN ('PAUSED','RUNNING') LIMIT 1").get();
            if (active)
                throw new Error(`진행 중인 실행 ${active.id}이 있습니다. 완료 또는 취소 후 새 실행을 시작하세요.`);
            this.db.prepare(`INSERT INTO automation_runs
        (id,profile_id,profile_name,project_key,profile_json,status,stage,created_at,updated_at,issue_limit)
        VALUES (?,?,?,?,?,'PAUSED','SNAPSHOT',?,?,?)`)
                .run(id, profile.id, profile.name, profile.projectKey, JSON.stringify(profile), now, now, limit);
            if (evaluation)
                this.db.prepare(`UPDATE automation_runs SET run_kind='RULE_EVAL',
        rule_snapshot_json=?, reference_date=? WHERE id=?`).run(JSON.stringify({ id: evaluation.id, ...evaluation.rule }), evaluation.referenceDate, id);
            if (baseline)
                this.db.prepare(`UPDATE automation_runs SET run_kind='BASE_RULE_EVAL',
        rule_snapshot_json=?, reference_date=? WHERE id=?`).run(JSON.stringify(baseline), referenceDate || new Date().toISOString().slice(0, 10), id);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
        return this.getRun(id);
    }
    claimRun(id) {
        const r = this.getRun(id);
        if (!r)
            throw new Error('실행 기록이 없습니다.');
        if (r.status !== 'PAUSED')
            throw new Error(`실행을 재개할 수 없는 상태입니다: ${r.status}`);
        const updated = this.db.prepare("UPDATE automation_runs SET status='RUNNING',updated_at=?,last_error='' WHERE id=? AND status='PAUSED'")
            .run(new Date().toISOString(), id);
        if (!updated.changes)
            throw new Error('다른 요청이 이미 해당 실행을 처리하고 있습니다.');
        return this.getRun(id);
    }
    pauseRun(id, error = '') {
        this.db.prepare("UPDATE automation_runs SET status='PAUSED',updated_at=?,last_error=? WHERE id=? AND status='RUNNING'")
            .run(new Date().toISOString(), error.slice(0, 700), id);
    }
    cancelRun(id) {
        if (this.baselineEvaluationCache?.runId === id)
            this.baselineEvaluationCache = null;
        const r = this.getRun(id);
        if (!r)
            throw new Error('실행 기록이 없습니다.');
        if (r.status === 'SUCCESS' || r.status === 'CANCELLED')
            return r;
        const now = new Date().toISOString();
        if (r.status === 'RUNNING') {
            this.db.prepare('UPDATE automation_runs SET cancel_requested=1,updated_at=? WHERE id=?').run(now, id);
        }
        else {
            this.db.prepare("UPDATE automation_runs SET status='CANCELLED',stage='COMPLETE',finished_at=?,updated_at=? WHERE id=?")
                .run(now, now, id);
        }
        return this.getRun(id);
    }
    checkClaimed(id, stage) {
        const row = this.db.prepare('SELECT * FROM automation_runs WHERE id=?').get(id);
        if (!row || row.status !== 'RUNNING' || row.stage !== stage)
            throw new Error('실행 단계가 일치하지 않습니다.');
        return row;
    }
    commitSnapshotPage(id, issues, nextToken, isLast) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.checkClaimed(id, 'SNAPSHOT');
            const remaining = r.issue_limit - r.issue_count;
            if (remaining < 1)
                throw new Error('조회 상한을 이미 초과했습니다.');
            if (r.page_count >= 200)
                throw new Error('조회 페이지 제한 200회를 초과했습니다.');
            const items = issues.slice(0, remaining);
            const now = new Date().toISOString();
            const insert = this.db.prepare('INSERT OR IGNORE INTO run_snapshots(run_id,issue_key,issue_json,created_at) VALUES (?,?,?,?)');
            for (const item of items)
                insert.run(id, item.key, JSON.stringify(item), now);
            const count = this.db.prepare('SELECT COUNT(*) AS c FROM run_snapshots WHERE run_id=?').get(id).c;
            if (count !== r.issue_count + items.length)
                throw new Error('Jira 페이지에 중복 일감 키가 있습니다. 체크포인트를 유지합니다.');
            const capped = count >= r.issue_limit;
            const complete = isLast || capped;
            this.db.prepare(`UPDATE automation_runs SET page_count=page_count+1,issue_count=?,next_page_token=?,
        stage=?,truncated=?,updated_at=? WHERE id=?`)
                .run(count, nextToken, complete ? (r.run_kind === 'BASE_RULE_EVAL' && JSON.parse(r.profile_json).sourceMode !== 'DEMO' ? 'CONTEXT' : 'LEDGER') : 'SNAPSHOT', capped && (!isLast || issues.length > items.length) ? 1 : 0, now, id);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    /** Only ancestors of scoped target issues can trigger a supplementary parent read.
     * Unrelated missing references are NOT fetched or allowed to block other branches.
     * A key is probed at most once; recursive ancestors are discovered after each batch.
     */
    pendingTargetParents(id, projectKey) {
        const context = this.db.prepare('SELECT issue_json FROM run_context_issues WHERE run_id=?').all(id)
            .map(r => JSON.parse(r.issue_json));
        const byKey = new Map(context.map(issue => [issue.key, issue]));
        const targets = this.db.prepare('SELECT issue_key FROM run_snapshots WHERE run_id=?').all(id)
            .map(row => String(row.issue_key));
        const probed = new Set(this.db.prepare('SELECT parent_key FROM run_parent_probes WHERE run_id=?').all(id)
            .map(row => String(row.parent_key)));
        const missing = new Set();
        for (const target of targets) {
            let key = target;
            const visited = new Set();
            while (byKey.has(key) && !visited.has(key)) {
                visited.add(key);
                const parent = byKey.get(key).parentKey;
                if (!parent)
                    break;
                if (!byKey.has(parent)) {
                    if (parent.startsWith(projectKey + '-') && /^[A-Z][A-Z0-9_]{1,20}-[1-9][0-9]*$/.test(parent) && !probed.has(parent))
                        missing.add(parent);
                    break;
                }
                key = parent;
            }
        }
        return [...missing].sort();
    }
    getParentResolutionBatch(id, batchSize = 50) {
        const r = this.db.prepare('SELECT status,stage,project_key FROM automation_runs WHERE id=?').get(id);
        if (!r || r.stage !== 'PARENTS' || r.status !== 'RUNNING')
            throw new Error('부모 보완 조회 단계가 일치하지 않습니다.');
        return this.pendingTargetParents(id, String(r.project_key)).slice(0, Math.max(1, Math.min(50, batchSize)));
    }
    /** Atomic parent resolution checkpoint. Not-found includes inaccessible/archived issues. */
    commitParentResolutionBatch(id, requested, found) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.checkClaimed(id, 'PARENTS');
            if (requested.length > 50)
                throw new Error('부모 보완 조회 배치가 50건을 넘었습니다.');
            const pending = new Set(this.pendingTargetParents(id, String(r.project_key)));
            if (requested.some(k => !pending.has(k)) || new Set(requested).size !== requested.length)
                throw new Error('부모 조회 키가 현재 실행의 미해결 참조 목록과 다릅니다.');
            const requestedSet = new Set(requested);
            if (found.some(i => !requestedSet.has(i.key) || !i.jiraId) || new Set(found.map(i => i.key)).size !== found.length)
                throw new Error('부모 보완 조회 응답에 요청하지 않은 일감 또는 ID 누락이 있습니다.');
            const existing = this.db.prepare('SELECT COUNT(*) AS c FROM run_context_issues WHERE run_id=?').get(id).c;
            if (existing + found.length > 10000)
                throw new Error('부모 보완 조회 후 컨텍스트 상한 10,000건 초과');
            const insert = this.db.prepare('INSERT INTO run_context_issues(run_id,issue_key,issue_json) VALUES (?,?,?)');
            for (const item of found)
                insert.run(id, item.key, JSON.stringify(item));
            const status = this.db.prepare('INSERT INTO run_parent_probes(run_id,parent_key,outcome,created_at) VALUES (?,?,?,?)');
            const foundSet = new Set(found.map(x => x.key)), now = new Date().toISOString();
            for (const key of requested)
                status.run(id, key, foundSet.has(key) ? 'RESOLVED' : 'NOT_VISIBLE_OR_MISSING', now);
            const more = this.pendingTargetParents(id, String(r.project_key)).length > 0;
            this.db.prepare('UPDATE automation_runs SET context_count=context_count+?,stage=?,updated_at=? WHERE id=?')
                .run(found.length, more ? 'PARENTS' : 'HISTORY', now, id);
            this.db.exec('COMMIT');
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    /** Full project context (not an expanded set of action targets). One page = one checkpoint. */
    commitContextPage(id, issues, nextToken, isLast) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.checkClaimed(id, 'CONTEXT');
            if (r.context_count >= 10000)
                throw new Error('전체 프로젝트 계층 조회가 10,000건을 초과했습니다. 안전하게 중단합니다.');
            const insert = this.db.prepare('INSERT OR IGNORE INTO run_context_issues(run_id,issue_key,issue_json) VALUES (?,?,?)');
            for (const item of issues)
                insert.run(id, item.key, JSON.stringify(item));
            const count = this.db.prepare('SELECT COUNT(*) AS c FROM run_context_issues WHERE run_id=?').get(id).c;
            if (count !== r.context_count + issues.length)
                throw new Error('프로젝트 계층 조회에 중복 일감이 있습니다.');
            if (count >= 10000 && !isLast)
                throw new Error('전체 프로젝트가 10,000건을 초과하여 계층이 완전하지 않습니다.');
            const nextStage = isLast
                ? (this.pendingTargetParents(id, String(r.project_key)).length ? 'PARENTS' : 'HISTORY')
                : 'CONTEXT';
            this.db.prepare(`UPDATE automation_runs SET context_count=?,context_next_token=?,
        stage=?,hierarchy_verified=?,updated_at=? WHERE id=?`).run(count, nextToken, nextStage, isLast ? 1 : 0, new Date().toISOString(), id);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    getContextAuditBatch(id, batchSize = 40) {
        const r = this.db.prepare('SELECT history_cursor,stage,status FROM automation_runs WHERE id=?').get(id);
        if (!r || r.stage !== 'HISTORY' || r.status !== 'RUNNING')
            throw new Error('변경 이력 수집 단계가 일치하지 않습니다.');
        return this.db.prepare(`SELECT issue_json FROM run_context_issues WHERE run_id=? AND issue_key>?
      ORDER BY issue_key LIMIT ?`).all(id, r.history_cursor, Math.max(1, Math.min(50, batchSize)))
            .map(x => JSON.parse(x.issue_json));
    }
    commitHistoryBatch(id, items) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.checkClaimed(id, 'HISTORY');
            const update = this.db.prepare('UPDATE run_context_issues SET issue_json=? WHERE run_id=? AND issue_key=?');
            for (const issue of items) {
                if (!issue.dateHistoryComplete)
                    throw new Error('불완전한 변경 이력은 확정하지 않습니다.');
                if (update.run(JSON.stringify(issue), id, issue.key).changes !== 1)
                    throw new Error('변경 이력 대상 일감이 누락됐습니다.');
            }
            const cursor = items.length ? items.at(-1).key : r.history_cursor;
            const more = this.db.prepare('SELECT 1 FROM run_context_issues WHERE run_id=? AND issue_key>? LIMIT 1').get(id, cursor);
            this.db.prepare(`UPDATE automation_runs SET history_cursor=?,audit_count=audit_count+?,stage=?,updated_at=? WHERE id=?`)
                .run(cursor, items.length, more ? 'HISTORY' : 'LEDGER', new Date().toISOString(), id);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    commitLedgerBatch(id, batchSize = 100) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.checkClaimed(id, 'LEDGER');
            const rows = this.db.prepare(`SELECT issue_key,issue_json FROM run_snapshots
        WHERE run_id=? AND issue_key>? ORDER BY issue_key ASC LIMIT ?`).all(id, r.ledger_cursor, batchSize);
            const now = new Date().toISOString();
            const insert = this.db.prepare(`INSERT OR IGNORE INTO work_ledger
        (id,run_id,issue_key,rule_id,action_type,status,reason,payload_json,created_at)
        VALUES (?,?,?,'G2-SCOPE','READ_ONLY_SCOPE_OBSERVATION','OBSERVED',?,?,?)`);
            for (const row of rows) {
                const i = JSON.parse(row.issue_json);
                const payload = { status: i.status, issueType: i.issueType, parentKey: i.parentKey, startDate: i.startDate, dueDate: i.dueDate };
                insert.run(randomUUID(), id, i.key, 'Jira 조회 범위에 포함됨 · G3 신규 룰 평가는 별도 평가 기록에 저장 · 기본 RULE-001~006 판정 미이식', JSON.stringify(payload), now);
            }
            const cursor = rows.length ? rows[rows.length - 1].issue_key : r.ledger_cursor;
            const count = this.db.prepare('SELECT COUNT(*) AS c FROM work_ledger WHERE run_id=?').get(id).c;
            const more = this.db.prepare('SELECT 1 AS x FROM run_snapshots WHERE run_id=? AND issue_key>? LIMIT 1').get(id, cursor);
            const complete = !more;
            this.db.prepare(`UPDATE automation_runs SET work_count=?,ledger_cursor=?,stage=?,
        updated_at=?,finished_at=? WHERE id=?`)
                .run(count, cursor, complete ? (['RULE_EVAL', 'BASE_RULE_EVAL'].includes(r.run_kind) ? 'EVALUATE' : 'COMPLETE') : 'LEDGER', now, complete && !['RULE_EVAL', 'BASE_RULE_EVAL'].includes(r.run_kind) ? now : null, id);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    commitEvaluationBatch(id, batchSize = 100) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.checkClaimed(id, 'EVALUATE');
            if (!['RULE_EVAL', 'BASE_RULE_EVAL'].includes(r.run_kind) || !r.rule_snapshot_json)
                throw new Error('G3 평가 규칙이 고정되지 않았습니다.');
            const frozen = JSON.parse(r.rule_snapshot_json);
            let baseResults = null;
            if (r.run_kind === 'BASE_RULE_EVAL') {
                if (this.baselineEvaluationCache?.runId === id) {
                    baseResults = this.baselineEvaluationCache.results;
                }
                else {
                    // The full context and frozen rules cannot change after the HISTORY stage.
                    // Restart simply rebuilds from SQLite; no cache entry is persisted.
                    const contextReady = !!r.hierarchy_verified && Number(r.audit_count) === Number(r.context_count);
                    const all = this.db.prepare(`SELECT issue_json FROM ${contextReady ? 'run_context_issues' : 'run_snapshots'}
            WHERE run_id=? ORDER BY issue_key`).all(id);
                    baseResults = evaluateBaseline(JSON.parse(r.profile_json), all.map(x => JSON.parse(x.issue_json)), JSON.parse(r.rule_snapshot_json), { truncated: !!r.truncated, hierarchyVerified: contextReady,
                        targetKeys: contextReady ? new Set(this.db.prepare('SELECT issue_key FROM run_snapshots WHERE run_id=?').all(id).map(x => String(x.issue_key))) : undefined });
                    this.baselineEvaluationCache = { runId: id, results: baseResults };
                }
            }
            const rows = this.db.prepare(`SELECT issue_key,issue_json FROM run_snapshots
        WHERE run_id=? AND issue_key>? ORDER BY issue_key ASC LIMIT ?`).all(id, r.evaluation_cursor, Math.max(1, Math.min(100, batchSize)));
            const insert = this.db.prepare(`INSERT INTO rule_eval_ledger
        (run_id,issue_key,action_index,rule_name,action_type,field,before_value,after_value,outcome,code,reason)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
            let matched = 0, proposed = 0, skipped = 0;
            for (const row of rows) {
                const evalResult = r.run_kind === 'BASE_RULE_EVAL'
                    ? { matched: true, rows: baseResults.get(row.issue_key) || [], proposedCount: (baseResults.get(row.issue_key) || []).filter(v => v.outcome === 'PROPOSED').length, skippedCount: (baseResults.get(row.issue_key) || []).filter(v => v.outcome === 'SKIP').length }
                    : evaluateIssue(frozen, JSON.parse(row.issue_json), r.reference_date);
                if ((r.run_kind === 'BASE_RULE_EVAL' ? evalResult.proposedCount > 0 : evalResult.matched))
                    matched++;
                proposed += evalResult.proposedCount;
                skipped += evalResult.skippedCount;
                for (const item of evalResult.rows)
                    insert.run(id, item.issueKey, item.actionIndex, item.ruleName, item.actionType, item.field, item.before, item.after, item.outcome, item.code, item.reason);
            }
            const cursor = rows.length ? rows[rows.length - 1].issue_key : r.evaluation_cursor;
            const more = this.db.prepare('SELECT 1 FROM run_snapshots WHERE run_id=? AND issue_key>? LIMIT 1').get(id, cursor);
            const done = !more, now = new Date().toISOString();
            this.db.prepare(`UPDATE automation_runs SET evaluation_cursor=?,evaluated_count=evaluated_count+?,
        matched_count=matched_count+?,proposed_count=proposed_count+?,skipped_count=skipped_count+?,
        stage=?,updated_at=?,finished_at=? WHERE id=?`).run(cursor, rows.length, matched, proposed, skipped, done ? (r.run_kind === 'BASE_RULE_EVAL' && JSON.parse(r.profile_json).sourceMode === 'JIRA' ? 'VERIFY' : 'COMPLETE') : 'EVALUATE', now, done && !(r.run_kind === 'BASE_RULE_EVAL' && JSON.parse(r.profile_json).sourceMode === 'JIRA') ? now : null, id);
            this.db.exec('COMMIT');
            if (done && this.baselineEvaluationCache?.runId === id)
                this.baselineEvaluationCache = null;
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
    }
    /** In G3-C, Jira write candidates remain read-only. Status transitions must be available at the present issue state. */
    getTransitionVerificationBatch(id, batchSize = 20) {
        const r = this.db.prepare('SELECT status,stage,transition_verify_cursor FROM automation_runs WHERE id=?').get(id);
        if (!r || r.status !== 'RUNNING' || r.stage !== 'VERIFY')
            throw new Error('상태 전환 검증 단계가 일치하지 않습니다.');
        return this.db.prepare(`SELECT DISTINCT issue_key FROM rule_eval_ledger
       WHERE run_id=? AND action_type='TRANSITION_STATUS' AND outcome='PROPOSED' AND issue_key>?
       ORDER BY issue_key ASC LIMIT ?`).all(id, r.transition_verify_cursor, Math.max(1, Math.min(20, batchSize)))
            .map(x => ({ issueKey: String(x.issue_key) }));
    }
    commitTransitionVerificationBatch(id, checks) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.checkClaimed(id, 'VERIFY');
            const expected = this.db.prepare(`SELECT DISTINCT issue_key FROM rule_eval_ledger WHERE run_id=?
        AND action_type='TRANSITION_STATUS' AND outcome='PROPOSED' AND issue_key>?
        ORDER BY issue_key ASC LIMIT 20`).all(id, r.transition_verify_cursor).map(x => String(x.issue_key));
            if (checks.length !== expected.length || checks.some((x, i) => x.issueKey !== expected[i]))
                throw new Error('Jira 상태 전환 검증 배치가 체크포인트와 다릅니다.');
            const getCandidates = this.db.prepare(`SELECT action_index,after_value FROM rule_eval_ledger WHERE run_id=? AND issue_key=?
        AND action_type='TRANSITION_STATUS' AND outcome='PROPOSED' ORDER BY action_index`);
            const update = this.db.prepare(`UPDATE rule_eval_ledger SET outcome=?,code=?,reason=?
        WHERE run_id=? AND issue_key=? AND action_index=? AND outcome='PROPOSED'`);
            const active = this.db.prepare(`SELECT COUNT(*) AS c FROM rule_eval_ledger WHERE run_id=? AND issue_key=? AND outcome='PROPOSED'`);
            let blocked = 0, matchDelta = 0;
            for (const { issueKey, transitions } of checks) {
                const beforeCount = active.get(id, issueKey).c;
                const candidates = getCandidates.all(id, issueKey);
                for (const candidate of candidates) {
                    const dest = String(candidate.after_value || '').trim().toLocaleLowerCase();
                    const matches = transitions.filter(t => t.targetStatus.trim().toLocaleLowerCase() === dest);
                    let code, reason, outcome;
                    if (candidates.length !== 1) {
                        outcome = 'SKIP';
                        code = 'TRANSITION_CHAIN_UNVERIFIED';
                        reason = '동일 일감에 다중 상태 전환 후보가 있어 현재 상태만으로 검증할 수 없음';
                    }
                    else if (!matches.length) {
                        outcome = 'SKIP';
                        code = 'TRANSITION_NOT_AVAILABLE';
                        reason = '현재 Jira 워크플로 또는 실행 계정 권한에서 대상 상태 전환을 사용할 수 없음';
                    }
                    else if (!matches.some(t => t.requiredFields.length === 0)) {
                        outcome = 'SKIP';
                        code = 'TRANSITION_REQUIRES_FIELDS';
                        reason = '워크플로 전환에 필수 입력 필드가 있어 자동 적용 불가: ' + matches.flatMap(t => t.requiredFields).join(', ').slice(0, 180);
                    }
                    else {
                        outcome = 'PROPOSED';
                        code = 'TRANSITION_AVAILABLE';
                        reason = '현재 Jira 워크플로에서 전환 가능 확인 · 실제 실행 시 재검증 필요';
                    }
                    if (update.run(outcome, code, reason, id, issueKey, candidate.action_index).changes !== 1)
                        throw new Error('상태 전환 검증 결과 저장에 실패했습니다.');
                    if (outcome === 'SKIP')
                        blocked++;
                }
                if (beforeCount > 0 && active.get(id, issueKey).c === 0)
                    matchDelta++;
            }
            // G3-C dependency reconciliation: a blocked child transition must NOT leave
            // a parent Done candidate whose precondition depended on that child becoming Done.
            // This runs once, after all workflow GET checks, within the same SQLite transaction.
            const cursor = checks.length ? checks.at(-1).issueKey : r.transition_verify_cursor;
            const more = this.db.prepare(`SELECT 1 FROM rule_eval_ledger WHERE run_id=? AND action_type='TRANSITION_STATUS'
        AND outcome='PROPOSED' AND issue_key>? LIMIT 1`).get(id, cursor);
            const done = !more, now = new Date().toISOString();
            if (done) {
                const profile = JSON.parse(r.profile_json);
                const normalized = (v) => String(v || '').trim().toLocaleLowerCase();
                const doneStatuses = new Set(profile.doneStatuses.map(normalized));
                const excluded = new Set(profile.excludedStatuses.map(normalized));
                const context = this.db.prepare('SELECT issue_json FROM run_context_issues WHERE run_id=?').all(id)
                    .map(x => JSON.parse(x.issue_json));
                const byKey = new Map(context.map(x => [x.key, x]));
                const childMap = new Map();
                for (const item of context)
                    if (item.parentKey && byKey.has(item.parentKey))
                        childMap.set(item.parentKey, [...(childMap.get(item.parentKey) || []), item.key]);
                const heights = new Map();
                const height = (key, seen = new Set()) => {
                    if (seen.has(key))
                        return 0;
                    if (heights.has(key))
                        return heights.get(key);
                    seen.add(key);
                    const n = Math.max(0, ...(childMap.get(key) || []).map(k => 1 + height(k, new Set(seen))));
                    heights.set(key, n);
                    return n;
                };
                const statusRows = this.db.prepare(`SELECT issue_key,action_index,after_value FROM rule_eval_ledger
          WHERE run_id=? AND action_type='TRANSITION_STATUS' AND outcome='PROPOSED' AND rule_name LIKE 'RULE-001%'`).all(id);
                const sorted = statusRows.sort((a, b) => height(a.issue_key) - height(b.issue_key));
                const effective = new Map(context.map(x => [x.key, x.status]));
                // Descendant transitions are evaluated first. Only verified PROPOSED statuses count.
                for (const row of sorted) {
                    const kids = (childMap.get(String(row.issue_key)) || []).map(k => byKey.get(k)).filter(x => !excluded.has(normalized(effective.get(x.key) || x.status)));
                    if (doneStatuses.has(normalized(row.after_value)) && (!kids.length || !kids.every(k => doneStatuses.has(normalized(effective.get(k.key) || k.status))))) {
                        const oldCount = active.get(id, row.issue_key).c;
                        if (update.run('SKIP', 'DEPENDENT_TRANSITION_BLOCKED', '하위 일감의 검증된 최종 상태가 모두 완료가 아니므로 상위 완료 전환 후보 취소', id, row.issue_key, row.action_index).changes !== 1)
                            throw new Error('상위 전환 의존성 검증 저장 실패');
                        blocked++;
                        if (oldCount > 0 && active.get(id, row.issue_key).c === 0)
                            matchDelta++;
                    }
                    else
                        effective.set(row.issue_key, String(row.after_value));
                }
            }
            this.db.prepare(`UPDATE automation_runs SET transition_verify_cursor=?,transition_checked_count=transition_checked_count+?,
        transition_blocked_count=transition_blocked_count+?,proposed_count=proposed_count-?,skipped_count=skipped_count+?,
        matched_count=matched_count-?,stage=?,updated_at=?,finished_at=? WHERE id=?`)
                .run(cursor, checks.length, blocked, blocked, blocked, matchDelta, done ? 'COMPLETE' : 'VERIFY', now, done ? now : null, id);
            this.db.exec('COMMIT');
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    finishStep(id) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const r = this.db.prepare('SELECT * FROM automation_runs WHERE id=?').get(id);
            if (!r || r.status !== 'RUNNING')
                throw new Error('실행이 진행 중이지 않습니다.');
            const next = r.cancel_requested ? 'CANCELLED' : r.stage === 'COMPLETE' ? 'SUCCESS' : 'PAUSED';
            const now = new Date().toISOString();
            this.db.prepare('UPDATE automation_runs SET status=?,stage=?,updated_at=?,finished_at=? WHERE id=?')
                .run(next, next === 'CANCELLED' ? 'COMPLETE' : r.stage, now, next === 'CANCELLED' ? now : r.finished_at, id);
            this.db.exec('COMMIT');
        }
        catch (e) {
            this.db.exec('ROLLBACK');
            throw e;
        }
        return this.getRun(id);
    }
    /** G3-C14: Read-only final candidate source; never creates a Jira mutation. */
    getFinalReleaseCandidates(runId) {
        const rows = this.db.prepare(`SELECT issue_key,action_index,rule_name,action_type,field,
      before_value,after_value,outcome,code FROM rule_eval_ledger
      WHERE run_id=? AND outcome='PROPOSED' ORDER BY issue_key,action_index`).all(runId);
        if (rows.length > 18000)
            throw new Error('운영 전환 검토 후보 상한을 초과했습니다.');
        return rows.map(r => ({ issueKey: r.issue_key, actionIndex: Number(r.action_index), ruleName: r.rule_name,
            actionType: r.action_type, field: r.field, before: r.before_value, after: r.after_value, outcome: r.outcome, code: r.code }));
    }
    getParityEvaluationRows(runId) {
        const run = this.getRun(runId);
        if (!run || run.runKind !== 'BASE_RULE_EVAL' || run.status !== 'SUCCESS' || run.stage !== 'COMPLETE')
            throw new Error('완료된 기본 제공 RULE-001~006 Dry Run만 동등성 비교에 사용할 수 있습니다.');
        const rows = this.db.prepare(`SELECT issue_key,rule_name,field,after_value,outcome,code,reason
      FROM rule_eval_ledger WHERE run_id=? ORDER BY issue_key,action_index`).all(runId);
        if (rows.length > 30_000)
            throw new Error('동등성 비교 평가 행이 30000건을 초과합니다.');
        return rows.map(r => ({ issueKey: r.issue_key, ruleName: r.rule_name, field: r.field, after: r.after_value,
            outcome: r.outcome, code: r.code, reason: r.reason }));
    }
    createParityReport(report) {
        const id = randomUUID();
        this.db.prepare('INSERT INTO parity_reports (id,local_run_id,profile_key,source_run_id,created_at,gate,report_json) VALUES (?,?,?,?,?,?,?)')
            .run(id, report.localRunId, report.profileKey, report.sourceRunId, report.comparedAt, report.gate, JSON.stringify(report));
        return id;
    }
    listParityReports(runId) {
        return this.db.prepare('SELECT id,local_run_id,source_run_id,created_at,gate,report_json FROM parity_reports WHERE local_run_id=? ORDER BY created_at DESC LIMIT 20').all(runId)
            .map(r => ({ id: r.id, localRunId: r.local_run_id, sourceRunId: r.source_run_id, createdAt: r.created_at, gate: r.gate, stats: JSON.parse(r.report_json).stats }));
    }
    getParityReport(id) {
        const row = this.db.prepare('SELECT report_json FROM parity_reports WHERE id=?').get(id);
        return row ? { id, ...JSON.parse(row.report_json) } : null;
    }
    getRunDetails(id, limit = 100, offset = 0, outcomeFilter = 'ALL') {
        const run = this.getRun(id);
        if (!run)
            return null;
        const safeLimit = Math.max(1, Math.min(200, limit)), safeOffset = Math.max(0, Math.floor(offset));
        const snaps = this.db.prepare('SELECT issue_json FROM run_snapshots WHERE run_id=? ORDER BY issue_key LIMIT ? OFFSET ?').all(id, safeLimit, safeOffset);
        const works = this.db.prepare('SELECT * FROM work_ledger WHERE run_id=? ORDER BY issue_key LIMIT ? OFFSET ?').all(id, safeLimit, safeOffset);
        const observations = works.map((w) => ({ id: w.id, runId: w.run_id, issueKey: w.issue_key, ruleId: w.rule_id,
            actionType: w.action_type, status: w.status, reason: w.reason, payload: JSON.parse(w.payload_json), createdAt: w.created_at }));
        // Presentation-only pagination: filter the full Run before LIMIT/OFFSET so that
        // a candidate hidden after 100 SKIPs is still visible in the default result view.
        const filtered = outcomeFilter === 'PROPOSED' || outcomeFilter === 'SKIP';
        const evals = filtered
            ? this.db.prepare(`SELECT * FROM rule_eval_ledger WHERE run_id=? AND outcome=?
        ORDER BY issue_key,action_index LIMIT ? OFFSET ?`).all(id, outcomeFilter, safeLimit, safeOffset)
            : this.db.prepare(`SELECT * FROM rule_eval_ledger WHERE run_id=?
        ORDER BY issue_key,action_index LIMIT ? OFFSET ?`).all(id, safeLimit, safeOffset);
        const evaluationTotal = filtered
            ? Number(this.db.prepare('SELECT COUNT(*) AS c FROM rule_eval_ledger WHERE run_id=? AND outcome=?').get(id, outcomeFilter).c)
            : Number(this.db.prepare('SELECT COUNT(*) AS c FROM rule_eval_ledger WHERE run_id=?').get(id).c);
        const reasonCounts = this.db.prepare(`SELECT code,COUNT(*) AS count FROM rule_eval_ledger WHERE run_id=? AND outcome='SKIP' GROUP BY code ORDER BY count DESC`).all(id).map(x => ({ code: x.code, count: Number(x.count) }));
        const evaluations = evals.map(w => ({ issueKey: w.issue_key, ruleName: w.rule_name, actionIndex: w.action_index,
            actionType: w.action_type, field: w.field, before: w.before_value, after: w.after_value,
            outcome: w.outcome, code: w.code, reason: w.reason }));
        return { run, issues: snaps.map((r) => JSON.parse(r.issue_json)), works: observations,
            evaluations, evaluationTotal, reasonCounts, offset: safeOffset, limit: safeLimit, predictedActionCount: run.proposedCount || 0,
            evidence: run.runKind === 'BASE_RULE_EVAL' ? { contextCount: run.contextCount || 0, auditCount: run.auditCount || 0, hierarchyVerified: !!run.hierarchyVerified,
                transitionCheckedCount: run.transitionCheckedCount || 0, transitionBlockedCount: run.transitionBlockedCount || 0,
                workflowVerification: run.stage === 'COMPLETE' && run.status === 'SUCCESS' ? 'COMPLETE' : run.stage === 'VERIFY' ? 'IN_PROGRESS' : 'PENDING' } : null,
            ruleEvaluation: run.runKind === 'RULE_EVAL' ? 'COMPOSED_RULE_PREVIEW' : run.runKind === 'BASE_RULE_EVAL' ? 'BASELINE_RULE_READ_ONLY' : 'NOT_PORTED_G3', readOnly: true };
    }
}
