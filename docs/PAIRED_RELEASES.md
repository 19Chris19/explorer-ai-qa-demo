# Paired release and production gate

The current stable pair is website **v0.6.3** and Provider **v0.8.2**, as pinned in [`deploy/bundle.env`](../deploy/bundle.env). Verify both stable releases and image manifests before deployment. On 2026-12-25, the Provider v0.8.2 image was available for anonymous pulls. The website image still required authorization (anonymous token requests returned HTTP 401).

The homepage and send-motion changes are recorded in the historical [v0.5.1 release notes](releases/v0.5.1.md), which pair that release with Provider v0.7.0. The [v0.6.1 release notes](https://github.com/19Chris19/explorer-ai-qa-demo/releases/tag/v0.6.1) record two successful public Q&A turns in quick and deep modes. Separate real Q&A verification for v0.6.3 and physical iOS/Android acceptance remain unrecorded.

Release order: Provider candidate, website candidate pinned to that Provider, then the stable pair. A merged PR is not a production deployment. GitHub main remains the integration branch; the website Vercel project tracks `codex/production-stable` for Production. Main and PR deployments remain previews. Move the production branch only to an accepted, immutable stable Release commit after the Provider and BFF have been deployed and verified.

Record both package versions, full source revisions, release image digests and runtime asset hashes in one private deployment manifest. Health reports packaged versions and validated source revisions; an arbitrary environment label is not a version. Image manifests are attached only after native amd64/arm64 startup checks. Container checks are synthetic and do not certify IMA account eligibility.

For an existing installation: close admission, drain to zero, stop the single writer, encrypt and verify a consistent private backup, apply reviewed files, restart Provider first, verify account count, original encryption and Cookie keys and conversation ownership, then update the website and public entry. Preserve installation-specific credentials and migration overlays; list their paths and digests privately instead of copying them into Git. Never replace migration code by checking out floating main.

Task records now use bounded version 2 JSONL with compact checkpoints. Existing legacy records are read without re-asking. After accepting new tasks, rollback must retain the JSONL reader/writer; do not restore an older data snapshot over new history. Cover previews are independent, anonymous and optional: 2 seconds on the client, 3 seconds on the worker, no automatic retry, no browser screenshots. A failed cover leaves the accurate text source available.

A deployment is complete only when the running Provider, BFF, Vercel commit and served asset hashes agree with the accepted manifest. Air robot configuration and login renewal are separate maintenance operations.

Read-only production verification after cutover:

```sh
node scripts/check-paired-release.mjs --url https://your-website.example/ --manifest /private/path/release-manifest.json
```

Download the website manifest from the accepted stable GitHub Release. The check compares both running source revisions and the ten served QA asset hashes listed in the v0.6.3 manifest; it never submits a question or reads history. Separately verify the Vercel production deployment source commit matches the same website revision. A check failure blocks announcing the production release.
