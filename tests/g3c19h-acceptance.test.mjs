import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root = new URL('../',import.meta.url);
const read = f=>readFileSync(new URL(f,root),'utf8');
const html = read('public/index.html');
const css = read('public/app.css');
const ps = read('windows/UXR4_ACCEPT.ps1');
const cmd = read('WINDOWS_ACCEPT_UXR4.cmd');
const server = read('src/server.mts');
const domain = read('src/domain.mts');
test('H1 Windows precheck entrypoint is explicit, offline, keeps window open',()=>{
 assert.match(cmd,/UXR4_ACCEPT\.ps1/);
 assert.match(cmd,/-NoProfile -ExecutionPolicy Bypass/);
 assert.match(cmd,/pause >nul/);
 for(const s of ['Get-FileHash','VERIFY_PACKAGE.ps1','OFFLINE_PRECHECK','WINDOWS_UI_ACCEPTANCE_PENDING']){
   assert.ok((ps+read('VERIFY_PACKAGE.ps1')).includes(s),s);
 }
 assert.doesNotMatch(ps,/Invoke-WebRequest|Invoke-RestMethod|Start-Process|POST \/api|DELETE \/api|JSA_JIRA_API_TOKEN/);
});
test('H2 four section headings have unique ids and full navigation',()=>{
 for(const t of ['summary','records','diagnostic','settings'])assert.ok(html.includes('data-ops-section="'+t+'"'),t);
 for(const t of ['ops-overview-title','ops-records-title','ops-diagnostic-title','ops-settings-title'])assert.equal((html.match(new RegExp('id="'+t+'"','g'))||[]).length,1,t);
 assert.match(css,/--ops-attention-action-width:166px/);
});
test('H3 runtime marker and read-only production guard retained',()=>{
 assert.match(domain,/JSA_LOCAL_UXR5C_V1_5_88_20261201/);
 assert.match(server,/productionWritesEnabled:false/);
 assert.match(server,/writeJson\(res,403/);
});
