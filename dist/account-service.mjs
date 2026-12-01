/** BUILD_MARKER: JSA_LOCAL_G3C9_V1_5_11_20261106 | Restart-safe credential routing, active-run token rotation guard, actionable auth diagnostics */
import { randomUUID } from 'node:crypto';
import { validateAccountInput, jiraApiRoot, normalizeJiraSite } from './account.mjs';
import { JiraClient, JiraRequestError } from './jira.mjs';
export class AccountService {
    store;
    vault;
    legacy;
    cache = new Map();
    constructor(store, vault, legacy = null) {
        this.store = store;
        this.vault = vault;
        this.legacy = legacy;
    }
    list() { return this.store.listAccounts().map(({ credentialRef, ...account }) => ({ ...account, hasToken: this.vault.has(credentialRef) })); }
    publicAccount(id) { const row = this.store.getAccount(id); if (!row)
        throw new Error('계정을 찾을 수 없습니다.'); const { credentialRef, ...data } = row; return { ...data, hasToken: this.vault.has(credentialRef) }; }
    async create(raw) {
        const input = validateAccountInput(raw);
        const ref = randomUUID();
        await this.vault.save(ref, input.token);
        try {
            const { token, ...metadata } = input;
            const acc = this.store.createAccount(metadata, ref);
            return this.publicAccount(acc.id);
        }
        catch (e) {
            await this.vault.remove(ref).catch(() => { });
            throw e;
        }
    }
    async update(id, raw) {
        const existing = this.store.getAccount(id);
        if (!existing)
            throw new Error('계정을 찾을 수 없습니다.');
        const input = validateAccountInput(raw, true);
        const changed = existing.siteUrl !== input.siteUrl || existing.email !== input.email || existing.authMode !== input.authMode || existing.cloudId !== input.cloudId;
        if (changed && !input.token)
            throw new Error('사이트·이메일·토큰 종류를 변경할 때는 API 토큰을 다시 입력하세요.');
        // Both PAUSED and RUNNING runs retain their account ID in the frozen profile.
        // Rotating a token during either state would mix credentials within one durable Run.
        if ((changed || !!input.token) && this.store.countActiveAccountRuns(id) > 0)
            throw new Error('진행 중이거나 일시정지된 Dry Run이 이 계정을 사용 중입니다. 실행 완료 또는 취소 후 인증정보를 변경하세요. 계정 이름만 변경할 수 있습니다.');
        if (changed && this.store.countAccountReferences(id) > 0 && existing.siteUrl !== input.siteUrl)
            throw new Error('프로젝트에 연결된 계정의 사이트 주소는 변경할 수 없습니다. 별도 계정을 등록하세요.');
        const ref = input.token ? randomUUID() : existing.credentialRef;
        if (input.token)
            await this.vault.save(ref, input.token);
        try {
            const { token, ...metadata } = input;
            this.store.updateAccount(id, metadata, ref);
            this.cache.delete(id);
        }
        catch (e) {
            if (input.token)
                await this.vault.remove(ref).catch(() => { });
            throw e;
        }
        if (input.token)
            await this.vault.remove(existing.credentialRef).catch(() => { });
        return this.publicAccount(id);
    }
    async delete(id) {
        const account = this.store.getAccount(id);
        if (!account)
            throw new Error('계정을 찾을 수 없습니다.');
        if (this.store.countAccountReferences(id) > 0)
            throw new Error('프로젝트에서 사용 중인 계정입니다. 프로젝트 계정 연결을 해제한 뒤 삭제하세요.');
        this.store.deleteAccount(id);
        this.cache.delete(id);
        try {
            await this.vault.remove(account.credentialRef);
        }
        catch {
            throw new Error('계정 메타데이터를 삭제했으나 보안 저장소 파일 삭제에 실패했습니다. 저장소 정리가 필요합니다.');
        }
        return { deleted: true };
    }
    assertProfileBinding(profile) {
        if (!profile.accountId)
            return;
        const acc = this.store.getAccount(profile.accountId);
        if (!acc)
            throw new Error('프로젝트에 연결된 Jira 계정이 없습니다. 계정을 다시 선택하세요.');
        if (normalizeJiraSite(profile.jiraBaseUrl) !== acc.siteUrl)
            throw new Error('Jira 계정 사이트와 프로젝트 주소가 다릅니다. 인증정보 전송을 차단했습니다.');
        if (!this.vault.has(acc.credentialRef))
            throw new Error('Jira 토큰 파일이 없습니다. 계정에서 토큰을 다시 저장하세요.');
    }
    hasCredential(profile) {
        try {
            if (profile.accountId) {
                this.assertProfileBinding(profile);
                return true;
            }
            return !!this.legacy?.hasCredentials;
        }
        catch {
            return false;
        }
    }
    async clientFor(profile) {
        if (!profile.accountId) {
            if (this.legacy?.hasCredentials)
                return this.legacy;
            throw new Error('Jira 계정이 설정되지 않았습니다. 계정 관리에서 등록한 뒤 프로젝트에 연결하세요.');
        }
        this.assertProfileBinding(profile);
        const acc = this.store.getAccount(profile.accountId);
        const cached = this.cache.get(acc.id);
        if (cached && cached.credentialRef === acc.credentialRef)
            return cached.client;
        const token = await this.vault.load(acc.credentialRef);
        const client = new JiraClient(acc.email, token, fetch, jiraApiRoot(acc));
        this.cache.set(acc.id, { credentialRef: acc.credentialRef, client });
        return client;
    }
    async test(id) {
        const account = this.store.getAccount(id);
        if (!account)
            throw new Error('계정을 찾을 수 없습니다.');
        // Only account identity is read; no Jira issues or mutation calls.
        const profile = { accountId: account.id, jiraBaseUrl: account.siteUrl };
        try {
            const client = await this.clientFor(profile);
            const identity = await client.testAccountIdentity(profile);
            if (!identity.accountId)
                throw new Error('Jira 사용자 ID를 확인하지 못했습니다. 인증 응답을 다시 확인하세요.');
            return identity;
        }
        catch (error) {
            if (error instanceof JiraRequestError && error.status === 401)
                throw new Error('Jira 인증 실패(401) · 계정 이메일과 API 토큰을 확인하고 [계정 편집]에서 토큰을 다시 등록하세요.');
            if (error instanceof JiraRequestError && error.status === 403)
                throw new Error('Jira 접근 권한 없음(403) · API 토큰의 권한 범위와 사이트 접근 허용 여부를 확인하세요.');
            throw error;
        }
    }
}
