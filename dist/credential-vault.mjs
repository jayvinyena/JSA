/** BUILD_MARKER: JSA_LOCAL_G3C9_V1_5_11_20261106 | Windows DPAPI with bounded PowerShell execution; token over pipes only */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class WindowsDpapiVault {
    scriptPath;
    credentialDir;
    constructor(dataDir, scriptPath) {
        this.scriptPath = scriptPath;
        this.credentialDir = join(dataDir, 'credentials');
    }
    has(ref) { return guid.test(ref) && existsSync(join(this.credentialDir, ref + '.dpapi')); }
    run(action, ref, value = '') {
        if (!guid.test(ref))
            throw new Error('Credential 참조 ID가 올바르지 않습니다.');
        if (process.platform !== 'win32')
            throw new Error('보안 저장소는 Windows 사용자 DPAPI를 사용합니다. Windows에서 실행하세요.');
        if (!existsSync(this.scriptPath))
            throw new Error('Windows 보안 저장소 실행 파일이 없습니다.');
        return new Promise((resolve, reject) => {
            const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.scriptPath, '-Action', action, '-CredentialId', ref, '-VaultDir', this.credentialDir], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
            let out = '';
            const cap = 8192;
            const timeout = setTimeout(() => ps.kill(), 20000);
            ps.once('close', () => clearTimeout(timeout));
            ps.once('error', () => clearTimeout(timeout));
            ps.stdout.setEncoding('utf8');
            ps.stderr.setEncoding('utf8');
            ps.stdout.on('data', s => { out = (out + s).slice(0, cap); });
            // PowerShell error output is intentionally discarded: never pass secret data to logs.
            ps.stderr.resume();
            ps.on('error', () => reject(new Error('Windows PowerShell 보안 저장소 실행에 실패했습니다.')));
            ps.on('close', code => {
                if (code !== 0) {
                    reject(new Error('Windows DPAPI 보안 저장소 처리에 실패했습니다. Windows 로그인 계정이 변경됐거나 보안 파일을 읽을 수 없는 경우, 해당 계정의 API 토큰을 다시 등록하세요.'));
                    return;
                }
                resolve(out.trim());
            });
            ps.stdin.on('error', () => { });
            ps.stdin.end(action === 'save' ? Buffer.from(value, 'utf8').toString('base64') : '');
        });
    }
    async save(ref, token) { if (!token)
        throw new Error('저장할 토큰이 없습니다.'); await this.run('save', ref, token); }
    async load(ref) { if (!this.has(ref))
        throw new Error('API 토큰 보안 저장 파일이 없습니다. 계정에서 토큰을 다시 등록하세요.'); const value = await this.run('load', ref); const token = Buffer.from(value, 'base64').toString('utf8'); if (!token)
        throw new Error('저장된 API 토큰이 비어 있습니다.'); return token; }
    async remove(ref) { await this.run('remove', ref); }
}
