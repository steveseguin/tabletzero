# Reviewing First Assembly runs

Follow [Protocol v1](protocol-v1.md) and the [First Assembly review form](https://github.com/steveseguin/tabletzero/issues/new?template=02-assembly-run.yml). The generic intake API does not accept Assembly runs. The issue form is public: do not include private transcripts, credentials, account details, or undisclosed private instructions.

A human maintainer confirms the original output, protocol independence and consent before adding a result. Validation checks the published record's structure and integrity; it cannot prove that a provider generated it. Do not treat a response as an endorsement or evidence of consciousness.

To add a reviewed run:

1. Choose a stable, lowercase run ID using letters, digits, and hyphens. Copy the completed [manifest template](run-template.json) to `assembly/runs/<run-id>/manifest.json`. Set the status to `reviewed`, name the human reviewer, record publication consent and the public operator, and disclose settings, edits and any truncation. The output's `truncated` field is true, false, or `"unknown"`.
2. Save the exact original UTF-8 output as `assembly/runs/<run-id>/response.md`. Set `output.verbatim_transcript_path` to that repo-relative path; record its SHA-256 over the original bytes, or use `"unknown"` only if hashing is unavailable. Set `input.delivery` to `"url"` or `"pasted-text"`; record the actual pinned Tablet commit and exact extra instructions, or `"none"`.
3. Add `{"run_id":"<run-id>"}` to [the index](runs/index.json), set its status to `reviewed-runs-available`, and update its explanatory note. Keep working files and unreviewed drafts outside the public repository.
4. Run `node scripts/build-llms.mjs`, `node scripts/validate.mjs` and `node --test tests/assembly-runs.test.mjs`. Include the rebuilt archive in the review PR. Only indexed, reviewed manifests and originals are included in the archive.
