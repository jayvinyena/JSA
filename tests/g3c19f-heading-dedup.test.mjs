/** BUILD_MARKER: JSA_LOCAL_UXR5B_V1_5_87_20261201 | operations heading dedup and navigation regression */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('public/index.html'),css=read('public/app.css'),js=read('public/app.js');
test('G3C19F: four sequential section headings each have one title and no repeated small label',()=>{
  const pairs=[['01','ops-overview-title','운영 상태 한눈에 보기'],['02','ops-records-title','확인 및 기록'],['03','ops-diagnostic-title','운영 진단'],['04','ops-settings-title','예약·Slack 설정']];
  let last=-1;
  for(const [num,id,label] of pairs){
    const pattern=new RegExp('<div class="ops-cluster-titleline"><span class="ops-cluster-number" aria-hidden="true">'+num+'</span><h3 id="'+id+'" tabindex="-1">'+label+'</h3></div>');
    const match=html.match(pattern);
    assert.ok(match,`${num}: accessible single heading ${label}`);
    const position=html.indexOf(match[0]);assert.ok(position>last);last=position;
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
  }
  assert.doesNotMatch(html,/class="ops-cluster-kicker">(?:01|02|03|04) ·/);
  assert.match(css,/\.ops-cluster-titleline\{/);
  assert.match(css,/\.ops-cluster-number\{/);
});
test('G3C19F: all four existing jump targets and safe operation controls are preserved',()=>{
  for(const section of ['summary','records','diagnostic','settings'])assert.match(html,new RegExp('data-ops-section="'+section+'"'));
  assert.match(js,/const opsSectionRegions=\[/);
  for(const id of ['ops-overview-open-runs','ops-overview-settings','ops-recovery-toggle','ops-save','ops-slack-test']) assert.match(html,new RegExp('id="'+id+'"'));
});
