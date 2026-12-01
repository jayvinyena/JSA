/** BUILD_MARKER: JSA_LOCAL_G3C15H1_LAUNCHFIX_V1_5_22_20261109 | Windows PS5.1 scalar ChildPath guard */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const launcher=readFileSync(new URL('../windows/RUN_JSA_LOCAL.ps1',import.meta.url),'utf8');
const domain=readFileSync(new URL('../dist/domain.mjs',import.meta.url),'utf8');
test('PowerShell 5.1 Join-Path ChildPath gets one scalar server path, not array',()=>{
  assert.match(launcher,/\$serverScript\s*=\s*Join-Path\s+-Path\s+\$root\s+-ChildPath\s+'dist\\server\.mjs'/);
  assert.doesNotMatch(launcher,/Join-Path\s+\$root\s+'dist\\server\.mjs'\s*,/);
  assert.doesNotMatch(launcher,/Join-Path[^\r\n]+server\.mjs'\s*,/);
});
test('ProcessStartInfo and log both use same scalar path',()=>{
  assert.match(launcher,/\$psi\.Arguments\s*=\s*'"'\s*\+\s*\$serverScript\s*\+\s*'"'/);
  assert.match(launcher,/Log-Jsa\s*\('Launching server:[^\r\n]+\$serverScript/);
  assert.match(launcher,/Test-Path -LiteralPath \$serverScript -PathType Leaf/);
});
test('health marker updated and production write still disabled',()=>{
  assert.match(domain,/JSA_LOCAL_UXR5B_V1_5_87_20261201/);
  const server=readFileSync(new URL('../dist/server.mjs',import.meta.url),'utf8');
  assert.match(server,/productionWritesEnabled:\s*false/);
});
