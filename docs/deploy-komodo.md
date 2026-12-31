# Komodo deployment — ScaleSynthAI fork

This branch integrates seven upstream PRs: [#154](https://github.com/diwennee/openreply/pull/154), [#144](https://github.com/diwennee/openreply/pull/144), [#153](https://github.com/diwennee/openreply/pull/153), [#149](https://github.com/diwennee/openreply/pull/149), [#150](https://github.com/diwennee/openreply/pull/150), [#143](https://github.com/diwennee/openreply/pull/143), [#139](https://github.com/diwennee/openreply/pull/139). They are imported patches rather than merges of upstream PR branches.

## GHCR and Komodo

1. GitHub Actions has been enabled on this fork. The CI workflow runs on pushes to `komodo-hardening`; its GHCR job publishes only after the checks succeed. Check the [Actions runs](https://github.com/scalesynthai/openreply/actions/workflows/ci.yml) before deploying. A successful build creates `ghcr.io/scalesynthai/openreply:komodo-hardening` and a matching `sha-<full-commit-sha>` tag. The Docker Hub workflow is separate and remains opt-in.
2. In Komodo create a Stack pointing to this repository, branch `komodo-hardening`, compose file `docker-compose.komodo.yml`. Use the stack environment from `deploy/komodo.env.example`. The compose file uses a prebuilt image (no build).
3. Fill every required secret using independent random values, and set your admin email, HTTPS URL, email provider and Meta app settings. Keep the same encryption key on upgrades. Passwords must be URL-safe (hex is suitable). Do not commit the filled environment file.
4. If the GHCR package is private, configure a read-only GHCR registry credential in Komodo. Prefer a tested immutable `sha-...` image tag after first deployment.
5. Keep DB and Redis private. Default web binding is loopback; configure your reverse proxy to reach it (if the proxy is on a separate Docker network, attach it securely or configure a reachable private binding). Terminate TLS at your proxy.
6. Deploy and inspect web, worker and cron logs. Migrations run before web startup. Back up PostgreSQL before updates.
7. Register the HTTPS `/api/webhook` callback and subscribe to comments, messages, messaging_postbacks and messaging_seen. Follow upstream setup docs for OAuth. Start with a controlled test account and one reel.

## Follower gating

Gated campaigns require a literal positive follower status on every final reveal path; unknowns and API errors stay locked. Gated public/opening/prompt messages strip tracked placeholders and HTTP/WWW URLs. Keep actual resources in the final reveal/tracked link fields, not in button labels or arbitrary prose. The gate verifies eligibility at delivery; it cannot prevent link sharing or later unfollowing.

Any-post campaigns match incoming events across posts and reels; specific matching campaigns take precedence. This does not automatically backfill all historical comments or filter exclusively to reels. Meta messaging eligibility and live-account testing remain required.

## Deferred upstream work

#155 and #156 change schema or delivery semantics and require migration/integration validation; #158 adds short in-worker retries; #145 and #146 change authentication; #140 assumes externally managed databases and a standalone Caddy proxy. The Komodo-specific stack avoids those assumptions. Larger API, UI, draft and Zernio changes are not necessary for the direct Meta MVP.

No Instagram account was connected during this code integration. Run the CI suite, then verify with real consenting test accounts before enabling campaigns.
