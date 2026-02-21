# MailserverSync

Multi-tenant email synchronization platform that bridges Microsoft Exchange / Google Workspace with any CRM via a pluggable, 4-layer architecture.

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  Layer 1: PROVIDERS                                          │
│  ┌─────────────────────┐  ┌─────────────────────┐           │
│  │ Microsoft Adapter    │  │ Google Adapter       │           │
│  │ Graph API Delta      │  │ Gmail History API    │           │
│  │ EWS Impersonation    │  │ Calendar SyncToken   │           │
│  │ 3 Auth Modes         │  │ People API SyncToken │           │
│  └─────────────────────┘  └─────────────────────┘           │
├──────────────────────────────────────────────────────────────┤
│  Layer 2: CORE SYNC ENGINE (Microsoft Sync Framework-style)  │
│  ┌──────────┐ ┌──────────────┐ ┌──────────┐ ┌────────────┐ │
│  │Orchestrat│ │ChangeTracker │ │ Session  │ │ Conflict   │ │
│  │   or     │ │ (Watermarks) │ │ Manager  │ │ Resolver   │ │
│  └──────────┘ └──────────────┘ └──────────┘ └────────────┘ │
├──────────────────────────────────────────────────────────────┤
│  Layer 3: CLASSIFICATION PIPELINE                            │
│  ┌──────────┐ ┌──────────────┐ ┌────────────────────┐      │
│  │ Pipeline │ │  API Client  │ │ Workflow Executor   │      │
│  │ Exclusion│ │  (Circuit    │ │ CRM / Modify / Hook │      │
│  │ →Routing │ │   Breaker)   │ │                     │      │
│  └──────────┘ └──────────────┘ └────────────────────┘      │
├──────────────────────────────────────────────────────────────┤
│  Layer 4: CRM CONNECTORS                                     │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│  │ CRM Registry │ │ Generic REST │ │  Mock CRM    │        │
│  └──────────────┘ └──────────────┘ └──────────────┘        │
└──────────────────────────────────────────────────────────────┘
```

## Key Features

- **Multi-tenant** — each tenant has isolated data, credentials, rules, and sync schedules
- **Dual platform** — Microsoft Exchange (Graph API + EWS) and Google Workspace (Gmail, Calendar, People)
- **3 Auth modes per tenant:**
  - **Individual OAuth** — each user connects their own email
  - **Secretary User** — one privileged user impersonates others
  - **Domain-Wide Delegation** — admin grants org-wide access
- **Knowledge-based sync** — inspired by Microsoft Sync Framework; watermark/token per (tenant, user, objectType, folder)
- **Classification pipeline** — external API classification → exclusion rules → routing rules → workflow execution
- **5 workflow types** — sync to CRM, modify source, trigger webhook, add label, move to folder
- **Conflict resolution** — version-based detection with 4 policies (source wins, destination wins, latest wins, manual)
- **Circuit breaker + retry** — resilient external API calls with exponential backoff
- **Dead letter queue** — failed items persisted for retry
- **Admin panel** — ShadCN UI dashboard with 9 pages

## Tech Stack

| Component | Technology |
|-----------|-----------|
| **Backend API** | Node.js, Express, TypeScript |
| **Database** | PostgreSQL with Knex.js migrations |
| **Job Queue** | BullMQ + Redis |
| **Frontend** | Next.js 15, React 19, ShadCN UI, Tailwind CSS |
| **Microsoft APIs** | Microsoft Graph API, EWS |
| **Google APIs** | Gmail API, Calendar API, People API |
| **Auth** | OAuth 2.0 (Azure AD + Google), JWT |
| **Testing** | Custom ts-node test runner (95 tests) |

## Project Structure

```
ExchangeSync/
├── server/                          # Backend API
│   └── src/
│       ├── core/                    # V2 Architecture Core
│       │   ├── types.ts             # Shared types (SyncItem, ChangeSet, etc.)
│       │   ├── bootstrap.ts         # Wires all 4 layers together
│       │   ├── interfaces/          # Interface contracts
│       │   │   ├── provider.interface.ts
│       │   │   ├── auth.interface.ts
│       │   │   ├── sync.interface.ts
│       │   │   ├── classification.interface.ts
│       │   │   └── crm.interface.ts
│       │   └── sync-engine/         # Layer 2: Sync Engine
│       │       ├── sync.orchestrator.ts
│       │       ├── change.tracker.ts
│       │       ├── sync.session.ts
│       │       └── conflict.resolver.ts
│       ├── providers/               # Layer 1: Mail Providers
│       │   ├── microsoft/
│       │   │   ├── microsoft.adapter.ts
│       │   │   └── microsoft.auth.ts   # 3 strategies
│       │   └── google/
│       │       ├── google.adapter.ts
│       │       └── google.auth.ts      # 3 strategies
│       ├── classification/          # Layer 3: Classification
│       │   ├── classification.pipeline.ts
│       │   ├── classification.client.ts
│       │   └── workflow.executor.ts
│       ├── crm/                     # Layer 4: CRM Connectors
│       │   └── crm.registry.ts      # Registry + Generic REST + Mock
│       ├── modules/                 # Express API modules
│       │   ├── auth/                # OAuth callback routes
│       │   ├── tenants/             # Tenant CRUD
│       │   ├── users/               # User CRUD
│       │   ├── sync/                # Sync triggers + status
│       │   ├── routing/             # Routing rules CRUD
│       │   ├── exclusions/          # Exclusion rules CRUD
│       │   └── logs/                # Sync logs + DLQ
│       ├── connectors/              # V1 connectors (Exchange, Google)
│       ├── config/                  # env, database
│       ├── middleware/              # auth, tenant resolver, rate limiter
│       ├── utils/                   # crypto, retry, circuit breaker, logger
│       └── db/migrations/           # 12 Knex migrations
├── mock-crm/                       # Mock CRM server (port 4100)
├── app/                            # Next.js frontend (Admin Panel)
│   └── [locale]/dashboard/
│       └── mail-sync/
│           ├── overview/            # Dashboard overview
│           ├── tenants/             # Tenant management
│           ├── users/               # User management
│           ├── sync-status/         # Live sync status
│           ├── routing-rules/       # Routing rule editor
│           ├── exclusion-rules/     # Exclusion rule editor
│           ├── sync-logs/           # Log viewer
│           ├── dead-letter/         # Failed items queue
│           └── credentials/         # Auth credential management
└── components/                     # Shared React components
```

## Prerequisites

- **Node.js** ≥ 20
- **PostgreSQL** ≥ 14
- **Redis** ≥ 7 (for BullMQ job queue)

## Setup

### 1. Clone and install

```bash
git clone https://github.com/amitguptamds/MailserverSync.git
cd MailserverSync

# Backend
cd server && npm install

# Frontend
cd .. && pnpm install
```

### 2. Configure environment

```bash
cp server/.env.example server/.env
```

Required environment variables:

```env
# Server
PORT=4000
NODE_ENV=development

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=mailserversync
DB_USER=postgres
DB_PASSWORD=your_password

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Security
ENCRYPTION_KEY=<64-hex-char-key>  # openssl rand -hex 32
JWT_SECRET=your-jwt-secret

# OAuth (optional — for Individual OAuth mode)
MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# URLs
API_BASE_URL=http://localhost:4000
FRONTEND_URL=http://localhost:3000
```

### 3. Database setup

```bash
cd server
createdb mailserversync
npx knex migrate:latest
```

### 4. Start services

```bash
# Terminal 1: Redis
redis-server

# Terminal 2: Backend API (port 4000)
cd server && npm run dev

# Terminal 3: Mock CRM (port 4100)
cd mock-crm && npm run dev

# Terminal 4: Frontend (port 3000)
pnpm dev
```

## API Endpoints

### Auth (unprotected — OAuth callbacks)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/auth/microsoft/authorize` | Start Microsoft OAuth flow |
| GET | `/auth/microsoft/callback` | Microsoft OAuth callback |
| GET | `/auth/google/authorize` | Start Google OAuth flow |
| GET | `/auth/google/callback` | Google OAuth callback |
| GET | `/auth/credentials/:tenant_id` | List tenant credentials |
| DELETE | `/auth/credentials/:id` | Revoke credential |
| POST | `/auth/credentials/secretary` | Configure secretary user |
| POST | `/auth/credentials/domain-delegation` | Configure domain delegation |

### Protected API (`/api/v1/*` — requires JWT + tenant)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/tenants` | List tenants |
| POST | `/api/v1/tenants` | Create tenant |
| GET | `/api/v1/users` | List users |
| POST | `/api/v1/users` | Create user |
| POST | `/api/v1/sync/trigger` | Trigger manual sync |
| GET | `/api/v1/sync/overview` | Sync dashboard stats |
| GET | `/api/v1/sync/states` | Current sync states |
| GET | `/api/v1/sync/dead-letter` | Dead letter queue |
| GET | `/api/v1/routing-rules` | List routing rules |
| POST | `/api/v1/routing-rules` | Create routing rule |
| GET | `/api/v1/exclusion-rules` | List exclusion rules |
| POST | `/api/v1/exclusion-rules` | Create exclusion rule |
| GET | `/api/v1/logs` | Sync logs |

## Database Schema

12 migrations creating these tables:

| Table | Purpose |
|-------|---------|
| `tenants` | Multi-tenant config (platform, auth mode, sync settings) |
| `users` | Per-tenant user records with sync enable flag |
| `routing_rules` | 4 rule types: alias, contact, domain, regex match |
| `exclusion_rules` | 5 rule types: address, domain, subject, category, label |
| `sync_state` | V1 sync checkpoints per user/folder |
| `sync_logs` | Per-item sync audit trail |
| `credentials` | V1 encrypted credential storage |
| `dead_letter_queue` | Failed items for retry |
| `sync_knowledge` | V2 watermark store (per tenant/user/objectType/folder) |
| `sync_sessions` | V2 sync session audit trail |
| `user_auth_credentials` | V2 auth credentials (3 modes, encrypted tokens) |
| `conflict_log` | V2 conflict detection and resolution log |

## Testing

```bash
# V1 tests (44 tests — routing, exclusion, crypto, idempotency, circuit breaker, retry, multi-tenant)
cd server && npx ts-node src/__tests__/run-tests.ts

# V2 integration tests (51 tests — all 4 layers + file structure + TS compilation)
cd server && npx ts-node src/__tests__/v2-integration.ts
```

## Auth Modes

### Mode A: Individual OAuth
Each user connects their own email via OAuth consent. Tokens are stored encrypted per-user.

```
User → /auth/microsoft/authorize → Azure AD Consent → /auth/microsoft/callback → Tokens stored
```

### Mode B: Secretary User
A single power user (secretary) has delegated access to other users' mailboxes.
- **Microsoft**: EWS with `X-AnchorMailbox` impersonation header
- **Google**: Service account with `subject` claim delegation

### Mode C: Domain-Wide Admin Delegation
Admin grants org-wide access — no per-user consent needed.
- **Microsoft**: Azure AD app registration with admin consent → client credentials flow
- **Google**: Service account with domain-wide delegation enabled in Admin Console

## License

Private — Metadesign Solutions