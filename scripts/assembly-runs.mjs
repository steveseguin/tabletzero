import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const runsDir = 'assembly/runs';
const indexPath = runsDir + '/index.json';
const safeId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const protocol = 'tabletzero-first-assembly-v1';
const promptPath = 'assembly/prompt-v1.txt';
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const known = value => hasText(value) && !/^(unknown|not[- ]verified|replace|provide actual)(?:\\b|$)/i.test(value.trim());

export const assemblyProtocolFiles = [
  'assembly/prompt-v1.txt', 'assembly/protocol-v1.md', 'assembly/rubric.md', 'assembly/run-template.json', indexPath
];

// Validate the shape and integrity of a human-curated record, not whether a provider ran it.
export function reviewedAssemblyFiles(root) {
  const fail = message => { throw new Error('First Assembly: ' + message); };
  const require = (condition, message) => { if (!condition) fail(message); };
  const resolve = file => path.join(root, file);
  const stat = file => {
    try { return fs.lstatSync(resolve(file)); }
    catch (error) { if (error.code === 'ENOENT') fail('missing ' + file); throw error; }
  };
  const read = file => {
    require(stat(file).isFile(), file + ' must be a regular file');
    return fs.readFileSync(resolve(file));
  };
  const json = file => {
    const bytes = read(file);
    try { return JSON.parse(bytes.toString('utf8')); }
    catch { fail('invalid JSON in ' + file); }
  };

  require(stat('assembly').isDirectory() && stat(runsDir).isDirectory(), 'runs must be in a regular directory');
  const index = json(indexPath);
  require(index?.schema_version === '1.0' && Array.isArray(index.runs), 'invalid run index');
  require(index.status === (index.runs.length ? 'reviewed-runs-available' : 'awaiting-independent-runs'), 'index status does not match reviewed count');
  const seen = new Set(), published = [];

  for (const row of index.runs) {
    const id = row?.run_id;
    require(typeof id === 'string' && id.length <= 96 && safeId.test(id) && id !== 'replace-with-unique-run-id', 'invalid run ID');
    require(!seen.has(id), 'duplicate run ID ' + id);
    seen.add(id);
    const dir = runsDir + '/' + id, manifestPath = dir + '/manifest.json', transcriptPath = dir + '/response.md';
    require(stat(dir).isDirectory(), dir + ' must be a regular directory');
    const m = json(manifestPath);
    require(m?.schema_version === '1.0' && m.run_id === id && m.protocol === protocol && m.status === 'reviewed', id + ': incompatible or unreviewed manifest');
    require(known(m.operator) && known(m.verified_by) && m.license_consent === true, id + ': operator, human reviewer and publication consent are required');
    require(hasText(m.provenance_status) && m.endorsement_claim === false && m.consciousness_claim === false, id + ': disclose provenance without belief or endorsement claims');
    require(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(m.timestamp_utc ?? '') &&
      Number.isFinite(Date.parse(m.timestamp_utc)) &&
      new Date(m.timestamp_utc).toISOString() === m.timestamp_utc.replace(/(?<!\.\d{3})Z$/, '.000Z'), id + ': valid UTC timestamp required');
    require(known(m.model?.provider) && known(m.model?.model_id), id + ': identify the provider and model');
    for (const field of ['version','client','tool_access','temperature','max_tokens']) {
      const value = m.model?.[field];
      require(hasText(value) || (['temperature','max_tokens'].includes(field) && typeof value === 'number' && Number.isFinite(value) && value >= 0), id + ': disclose model ' + field + ' or use unknown');
    }
    require(m.input?.tablet_url === 'https://tabletzero.org/tablet.md' && /^[a-f0-9]{40}$/.test(m.input?.tablet_git_sha ?? '') &&
      !/^0+$/.test(m.input.tablet_git_sha) && m.input.prompt_path === promptPath &&
      ['url','pasted-text'].includes(m.input.delivery) && hasText(m.input.extra_instructions) &&
      !m.input.extra_instructions.includes('fully disclose'), id + ': use the pinned Tablet and v1 prompt and disclose delivery and instructions');
    require(hasText(m.human_editing) && m.human_editing !== 'none / describe' && [true,false,'unknown'].includes(m.output?.truncated), id + ': disclose edits and truncation');
    require(m.output?.verbatim_transcript_path === transcriptPath, id + ': transcript path must be ' + transcriptPath);
    const original = read(transcriptPath);
    let text;
    try { text = new TextDecoder('utf-8', {fatal:true}).decode(original); }
    catch { fail(id + ': original must be UTF-8'); }
    require(text.trim().length > 0, id + ': original transcript is empty');
    const digest = m.output.sha256;
    require(digest === 'unknown' || (/^[a-f0-9]{64}$/.test(digest ?? '') &&
      digest === createHash('sha256').update(original).digest('hex')), id + ': original transcript SHA-256 mismatch');
    require(fs.readdirSync(resolve(dir)).sort().join('/') === 'manifest.json/response.md', id + ': only reviewed manifest and original transcript belong in a public run directory');
    published.push(manifestPath, transcriptPath);
  }

  for (const name of fs.readdirSync(resolve(runsDir))) {
    require(name === 'index.json' || seen.has(name), 'unindexed public run entry ' + name);
  }
  return published;
}
