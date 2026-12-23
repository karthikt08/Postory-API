# Independent publishing API

An independent integration project based on the open-source [Postory](https://github.com/postory-io/postory) engine. Not affiliated with or endorsed by Postory. Intended for privately operated self-hosting first; no changes to Cerium Core.

## Architecture

`Cerium or another backend → HTTPS REST API → privately hosted open-edition Postory → social networks`.

The upstream engine already supplies bearer API keys, scoped grants, posting, scheduling, idempotency and delivery workers. The root Node.js client is dependency-free and uses that API directly. No proxy, duplicate credentials store, or hosted Postory Cloud key is required.

## Setup (local or separate server)

After the pinned import completes, install Docker Compose and OpenSSL on a host with at least the upstream recommended 4 GB RAM, 2 CPUs and 10 GB disk. Do not deploy the stack on Cerium's existing 1 GB host. Review [upstream/SELF_HOSTING.md](upstream/SELF_HOSTING.md).

```sh
cd upstream
./setup.sh http://localhost:3300
# Skip the optional cloud key. Keep registration closed.
docker compose up -d
```

Register the owner with the one-time setup code. Configure your social developer apps following `upstream/docs/networks/`. Under Settings → API keys, create a normal scoped API key (not a cloud-copy key); add publish permissions only when needed. Store it in a server-side secret manager, not Git. Do not share one user's API key across unrelated organizations. For remote access use a dedicated HTTPS hostname and the upstream proxy instructions.

From the repository root, use Node.js 22+:

```sh
npm test
# Set PUBLISHING_BASE_URL and PUBLISHING_API_KEY in your private environment first.
npm run smoke
```

The smoke command lists accounts without making changes. The client in `src/provider.mjs` supports accounts, draft creation and retrieval, preflight, scheduling and immediate publishing after approval. Pass a stable idempotency key for each mutation; after an ambiguous failure reconcile delivery state before retrying, especially beyond upstream's replay window. Never accept arbitrary target origins from clients. For other capabilities use the imported OpenAPI specification at `upstream/back/openapi.v1.json` and the running instance's `/docs/api`.

## Cost and scope

The self-hosted open edition has no paid subscription-plan quotas. Operational restrictions still apply: API key limits, network rate limits, social-app approvals, media rules, scheduling windows, hosting and optional AI costs. No external posting or multi-tenant production acceptance has been verified. Customer-facing deployment also needs branding, license compliance, independent tenant provisioning and isolation tests, backups, monitoring and developer-app approvals.

See [UPSTREAM.md](UPSTREAM.md) for pinned source and [LICENSE](LICENSE) for the AGPL terms.
