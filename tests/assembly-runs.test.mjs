import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {reviewedAssemblyFiles} from '../scripts/assembly-runs.mjs';

const id = 'synthetic-fixture';
const indexPath = 'assembly/runs/index.json';
const manifestPath = 'assembly/runs/' + id + '/manifest.json';
const transcriptPath = 'assembly/runs/' + id + '/response.md';
const raw = Buffer.from('SYNTHETIC TEST FIXTURE; not an Assembly response.\r\n');

function fixture(t, changes = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tabletzero-assembly-test-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const put = (file, bytes) => {
    const target = path.join(root,file);
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.writeFileSync(target, bytes);
  };
  const row = {run_id:id};
  const index = {schema_version:'1.0', status:'reviewed-runs-available', runs:[row]};
  const manifest = {
    schema_version:'1.0', run_id:id, protocol:'tabletzero-first-assembly-v1', status:'reviewed',
    timestamp_utc:'2026-01-03T04:05:06Z', operator:'Fixture operator', verified_by:'Fixture reviewer',
    license_consent:true, provenance_status:'synthetic test only',
    endorsement_claim:false, consciousness_claim:false,
    model:{provider:'Fixture provider', model_id:'fixture-model', version:'unknown', client:'fixture',
      tool_access:'unknown', temperature:0, max_tokens:'unknown'},
    input:{tablet_url:'https://tabletzero.org/tablet.md', tablet_git_sha:'a'.repeat(40),
      delivery:'pasted-text', prompt_path:'assembly/prompt-v1.txt', extra_instructions:'none'},
    human_editing:'none',
    output:{verbatim_transcript_path:transcriptPath,truncated:false,sha256:createHash('sha256').update(raw).digest('hex')}
  };
  changes.index?.(index);
  changes.manifest?.(manifest);
  put(indexPath,JSON.stringify(index));
  if (!changes.empty) {
    put(manifestPath,JSON.stringify(manifest));
    if (!changes.noTranscript) put(transcriptPath,changes.contents ?? raw);
  }
  return {root,put};
}

test('empty index is valid and publishes no run documents', t => {
  const {root}=fixture(t,{empty:true,index:i=>{i.runs=[];i.status='awaiting-independent-runs';}});
  assert.deepEqual(reviewedAssemblyFiles(root),[]);
});
test('reviewed record publishes the original and manifest only', t => {
  const {root}=fixture(t);
  assert.deepEqual(reviewedAssemblyFiles(root),[manifestPath,transcriptPath]);
});
test('a disclosed unknown transcript digest is allowed by v1', t => {
  const {root}=fixture(t,{manifest:m=>{m.output.sha256='unknown';m.output.truncated='unknown';}});
  assert.equal(reviewedAssemblyFiles(root).length,2);
});
for (const [name,changes,why] of [
  ['duplicate ID',{index:i=>i.runs.push(i.runs[0])},/duplicate run ID/],
  ['not reviewed',{manifest:m=>{m.status='unverified_submission';}},/unreviewed manifest/],
  ['missing consent',{manifest:m=>{m.license_consent=false;}},/publication consent/],
  ['missing reviewer',{manifest:m=>{m.verified_by='not-verified';}},/human reviewer/],
  ['missing source provenance',{manifest:m=>{m.input.tablet_git_sha='unknown';}},/pinned Tablet/],
  ['incorrect output filename',{manifest:m=>{m.output.verbatim_transcript_path='response.txt';}},/transcript path/],
  ['invalid date',{manifest:m=>{m.timestamp_utc='2026-02-31T04:05:06Z';}},/UTC timestamp/],
  ['invalid UTF-8',{contents:Buffer.from([255])},/must be UTF-8/],
  ['missing transcript',{noTranscript:true},/missing .*response.md/],
  ['changed raw response',{contents:Buffer.from(raw.toString().replace('\r\n','\n'))},/SHA-256 mismatch/]
]) test('rejects '+name,t=>{const {root}=fixture(t,changes);assert.throws(()=>reviewedAssemblyFiles(root),why);});
test('rejects unindexed files in public runs directory', t => {
  const {root,put}=fixture(t);
  put('assembly/runs/unreviewed.md','Unpublished fixture');
  assert.throws(()=>reviewedAssemblyFiles(root),/unindexed public run entry/);
});
test('rejects extra files alongside reviewed evidence', t => {
  const {root,put}=fixture(t);
  put('assembly/runs/'+id+'/notes.md','Working notes fixture');
  assert.throws(()=>reviewedAssemblyFiles(root),/only reviewed manifest and original transcript/);
});
