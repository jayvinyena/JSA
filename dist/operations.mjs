/** BUILD_MARKER: JSA_LOCAL_G3C12_V1_5_16_20261109 | Local workday read-only schedule, DPAPI Slack webhook, no Jira writes */
import { randomUUID } from 'node:crypto';
import { advanceDryRun } from './dry-run.mjs';
export const DEFAULT_OPERATIONS = { enabled: false, profileId: '', hour: 8, minute: 30, issueLimit: 3000, slackEnabled: false, notifyManual: false };
export const EMPTY_OPERATION_STATUS = { lastSlot: '', lastRunId: '', lastStatus: 'NOT_STARTED', lastMessage: '예약 실행 기록 없음', updatedAt: '' };
function cleanStr(v) { return String(v ?? '').trim(); }
export function validateOperationSettings(raw, profiles) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new Error('예약 실행 설정 형식이 올바르지 않습니다.');
    const x = raw;
    const enabled = x.enabled === true, slackEnabled = x.slackEnabled === true, notifyManual = x.notifyManual === true;
    const profileId = cleanStr(x.profileId);
    const hour = Number(x.hour), minute = Number(x.minute), issueLimit = Number(x.issueLimit);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59)
        throw new Error('예약 시간은 00:00~23:59로 설정하세요.');
    if (!Number.isInteger(issueLimit) || issueLimit < 1 || issueLimit > 3000)
        throw new Error('기본 룰 조회 상한은 1~3,000건입니다.');
    if ((enabled || profileId) && !profiles.some(p => p.id === profileId && p.sourceMode === 'JIRA'))
        throw new Error('예약 대상은 등록된 실제 Jira 프로젝트여야 합니다.');
    if (enabled) {
        const selected = profiles.find(p => p.id === profileId);
        if (!selected.enabledRules.length)
            throw new Error('선택한 프로젝트에 활성화된 기본 룰이 없습니다.');
    }
    return { enabled, profileId, hour, minute, issueLimit, slackEnabled, notifyManual };
}
export function seoulClock(now) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false, hourCycle: 'h23' }).formatToParts(now);
    const d = Object.fromEntries(parts.map(x => [x.type, x.value]));
    return { date: `${d.year}-${d.month}-${d.day}`, weekday: d.weekday, hour: Number(d.hour) % 24, minute: Number(d.minute) };
}
export function dueWorkdaySchedule(config, lastSlot, now) {
    const d = seoulClock(now);
    return config.enabled && config.profileId !== '' && d.weekday !== 'Sat' && d.weekday !== 'Sun' && d.date !== lastSlot && d.hour === config.hour && d.minute === config.minute;
}
export function validateSlackWebhook(raw) {
    let url;
    try {
        url = new URL(raw);
    }
    catch {
        throw new Error('Slack Webhook URL 형식을 확인하세요.');
    }
    if (url.protocol !== 'https:' || !['hooks.slack.com', 'hooks.slack-gov.com'].includes(url.hostname) || url.port || url.username || url.password || url.search || url.hash || !/^\/services\/[A-Za-z0-9_\/-]{15,}$/.test(url.pathname))
        throw new Error('Slack Incoming Webhook URL만 지원합니다. hooks.slack.com/services/... 형식을 사용하세요.');
    return url.toString();
}
export function slackRunText(run, kind) {
    const success = run.status === 'SUCCESS';
    return `[JSA Local] ${kind === 'SCHEDULED' ? '예약' : '수동'} Dry Run ${success ? '완료' : '오류'}\n프로젝트: ${run.projectKey}\n결과: ${run.status} / ${run.stage}\n대상: ${run.issueCount}건 · 후보: ${run.proposedCount || 0}건 · 제외: ${run.skippedCount || 0}건\nJira 변경: 없음 (READ_ONLY)`;
}
export class OperationsService {
    db;
    vault;
    accounts;
    legacy;
    processingId = '';
    stopping = false;
    timer = null;
    f;
    constructor(db, vault, accounts, legacy, fetchImpl = fetch) {
        this.db = db;
        this.vault = vault;
        this.accounts = accounts;
        this.legacy = legacy;
        this.f = fetchImpl;
    }
    getSettings() {
        const value = this.db.getAppMeta('g3c12.settings');
        if (!value)
            return { ...DEFAULT_OPERATIONS };
        try {
            return { ...DEFAULT_OPERATIONS, ...JSON.parse(value) };
        }
        catch {
            return { ...DEFAULT_OPERATIONS };
        }
    }
    getStatus() {
        const value = this.db.getAppMeta('g3c12.status');
        if (!value)
            return { ...EMPTY_OPERATION_STATUS };
        try {
            return { ...EMPTY_OPERATION_STATUS, ...JSON.parse(value) };
        }
        catch {
            return { ...EMPTY_OPERATION_STATUS };
        }
    }
    status(update) { const s = { ...this.getStatus(), ...update, updatedAt: new Date().toISOString() }; this.db.setAppMeta('g3c12.status', JSON.stringify(s)); return s; }
    get webhookRef() { return this.db.getAppMeta('g3c12.webhook_ref'); }
    getPublic() { return { settings: this.getSettings(), status: this.getStatus(), lastSlack: this.db.getAppMeta('g3c12.last_slack') || '전송 기록 없음', slackConfigured: !!this.webhookRef && this.vault.has(this.webhookRef), running: !!this.processingId, mode: 'READ_ONLY', requiresAppRunning: true }; }
    recordSlack(ok, source) { this.db.setAppMeta('g3c12.last_slack', `${new Date().toISOString()} · ${source} · ${ok ? '전송 성공' : '전송 실패'}`); }
    isProcessingRun(id) { return this.processingId === id; }
    async save(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            throw new Error('예약 설정이 올바르지 않습니다.');
        const x = raw;
        const settings = validateOperationSettings(x, this.db.listProfiles());
        const currentRef = this.webhookRef;
        const webhook = cleanStr(x.webhook);
        const clearWebhook = x.clearWebhook === true;
        if (webhook && clearWebhook)
            throw new Error('Webhook 등록과 삭제를 동시에 지정할 수 없습니다.');
        if (this.processingId && settings.profileId !== this.getSettings().profileId)
            throw new Error('예약 실행이 진행 중입니다. 종료 후 프로필을 변경하세요.');
        if (clearWebhook && settings.slackEnabled)
            throw new Error('Slack 알림을 끄고 저장한 뒤 Webhook을 삭제하세요.');
        if (settings.slackEnabled && !webhook && (!currentRef || !this.vault.has(currentRef)))
            throw new Error('Slack 알림을 사용하려면 Webhook URL을 먼저 등록하세요.');
        if (webhook) {
            const checked = validateSlackWebhook(webhook);
            const ref = randomUUID();
            await this.vault.save(ref, checked);
            try {
                this.db.setAppMeta('g3c12.webhook_ref', ref);
            }
            catch (e) {
                await this.vault.remove(ref).catch(() => { });
                throw e;
            }
            if (currentRef)
                await this.vault.remove(currentRef).catch(() => { });
        }
        else if (clearWebhook) {
            this.db.setAppMeta('g3c12.webhook_ref', '');
            if (currentRef)
                await this.vault.remove(currentRef).catch(() => { });
        }
        if (settings.slackEnabled && (!this.webhookRef || !this.vault.has(this.webhookRef)))
            throw new Error('Slack 알림을 사용하려면 Webhook URL을 먼저 등록하세요.');
        this.db.setAppMeta('g3c12.settings', JSON.stringify(settings));
        return this.getPublic();
    }
    async postSlack(message) {
        const ref = this.webhookRef;
        if (!ref || !this.vault.has(ref))
            throw new Error('Slack Webhook이 등록되어 있지 않습니다.');
        const url = validateSlackWebhook(await this.vault.load(ref));
        let response;
        try {
            response = await this.f(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: message }), signal: AbortSignal.timeout(8000), redirect: 'error' });
        }
        catch {
            throw new Error('Slack 알림 전송 실패 · 인터넷 연결 또는 Webhook 설정을 확인하세요.');
        }
        if (!response.ok)
            throw new Error(`Slack 알림 전송 실패 · HTTP ${response.status}. Webhook 권한을 확인하세요.`);
    }
    async testSlack() { try {
        await this.postSlack('[JSA Local] Slack 알림 연결 테스트 · Jira 데이터 변경 없음');
        this.recordSlack(true, '테스트');
        return { ok: true, message: 'Slack 연결 테스트 메시지를 전송했습니다.' };
    }
    catch (e) {
        this.recordSlack(false, '테스트');
        throw e;
    } }
    async notifyManual(run) {
        const settings = this.getSettings();
        if (!settings.slackEnabled || !settings.notifyManual || !(run.status === 'SUCCESS' || (run.status === 'PAUSED' && run.lastError)) || run.id === this.getStatus().lastRunId)
            return;
        const key = 'g3c12.manual_notify.' + run.id + '.' + (run.status === 'SUCCESS' ? 'SUCCESS' : 'ERROR');
        if (this.db.getAppMeta(key))
            return;
        this.db.setAppMeta(key, 'attempted');
        try {
            await this.postSlack(slackRunText(run, 'MANUAL'));
            this.recordSlack(true, '수동');
        }
        catch {
            this.recordSlack(false, '수동'); /* Never alter a completed Jira Run for a notification failure. */
        }
    }
    start() { this.stopping = false; if (this.timer)
        return; this.timer = setInterval(() => { void this.tick().catch(() => { }); }, 30000); void this.tick().catch(() => { }); }
    stop() { this.stopping = true; if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
    } }
    async tick(now = new Date()) {
        if (this.processingId || this.stopping)
            return;
        const config = this.getSettings(), previous = this.getStatus();
        if (!dueWorkdaySchedule(config, previous.lastSlot, now))
            return;
        const slot = seoulClock(now).date;
        // The slot is consumed BEFORE any Jira API call; failures never start a second Run that day.
        this.status({ lastSlot: slot, lastRunId: '', lastStatus: 'STARTING', lastMessage: '예약 실행 시작 중' });
        const profile = this.db.getProfile(config.profileId);
        if (!profile || profile.sourceMode !== 'JIRA') {
            this.status({ lastStatus: 'BLOCKED', lastMessage: '연결된 Jira 프로젝트가 없습니다. 예약 설정을 확인하세요.' });
            return;
        }
        let run;
        try {
            const client = await this.accounts.clientFor(profile);
            const baseline = { rules: [...profile.enabledRules], filters: this.db.getBaseRuleFilterSnapshot(profile.id), scopeNote: 'G3-C12 scheduled read-only baseline evaluation' };
            run = this.db.createDryRun(profile, config.issueLimit, undefined, baseline, slot);
            this.processingId = run.id;
            this.status({ lastRunId: run.id, lastStatus: 'RUNNING', lastMessage: '기본 룰 Dry Run 자동 진행 중' });
            await this.runSteps(run.id, client);
        }
        catch {
            this.status({ lastStatus: 'BLOCKED', lastMessage: '예약 시작 실패 · 인증정보 또는 진행 중인 다른 Run을 확인하세요.' });
        }
        finally {
            this.processingId = '';
        }
    }
    async runSteps(runId, client) {
        let finished = null;
        try {
            for (let i = 0; i < 2500; i++) {
                const before = this.db.getRun(runId);
                if (this.stopping || !before || before.status !== 'PAUSED' || before.cancelRequested) {
                    finished = before;
                    break;
                }
                const next = await advanceDryRun(this.db, client, runId);
                finished = next;
                if (next.status !== 'PAUSED')
                    break;
                if (next.lastError)
                    break;
                if (i % 50 === 49)
                    await new Promise(resolve => setTimeout(resolve, 0));
            }
            const done = finished?.status === 'SUCCESS';
            this.status({ lastStatus: done ? 'SUCCESS' : finished?.status === 'CANCELLED' ? 'CANCELLED' : 'PAUSED', lastMessage: done ? '예약 Dry Run 완료 · Jira 변경 없음' : `예약 Dry Run 중단 · ${finished?.stage || 'UNKNOWN'} 단계에서 수동 확인 필요` });
            const settings = this.getSettings();
            if (settings.slackEnabled && (done || finished?.status === 'CANCELLED')) {
                await this.postSlack(slackRunText(finished, 'SCHEDULED')).then(() => this.recordSlack(true, '예약')).catch(() => { this.recordSlack(false, '예약'); this.status({ lastMessage: '예약 결과는 저장됐으나 Slack 알림 전송 실패. Webhook을 확인하세요.' }); });
            }
        }
        catch {
            const run = this.db.getRun(runId);
            this.status({ lastStatus: 'ERROR', lastMessage: `예약 Dry Run 중단 · ${run?.stage || 'UNKNOWN'} 단계 · 해당 Run을 수동으로 재개할 수 있습니다.` });
            if (this.getSettings().slackEnabled && run)
                await this.postSlack(slackRunText(run, 'SCHEDULED')).then(() => this.recordSlack(true, '예약 오류')).catch(() => this.recordSlack(false, '예약 오류'));
        }
    }
}
