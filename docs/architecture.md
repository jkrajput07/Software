# Local architecture

The Windows launcher runs one Uvicorn process on 127.0.0.1:8765. FastAPI serves the built React application, static assets and the versioned API from the same origin. The browser has no PostgreSQL credentials. Startup checks that the configured runtime role can read the migrated project table. GET /api/v1/health probes database connectivity.

## Foundation schema

```mermaid
erDiagram
    PROJECT ||--o{ PROJECT_TAG : carries
    TAG ||--o{ PROJECT_TAG : classifies
    PROJECT ||--o{ PROJECT_VERSION : records
    PROJECT ||--o{ PROJECT_ASSET : uses
    ASSET ||--o{ PROJECT_ASSET : links
    ASSET ||--o{ ASSET_CREDENTIAL : references
    VAULT_ENTRY ||--o{ ASSET_CREDENTIAL : protects
    PROJECT ||--o{ PROJECT_CREDENTIAL : references
    VAULT_ENTRY ||--o{ PROJECT_CREDENTIAL : protects
    PROJECT ||--o{ WORK_ITEM : contains
    WORK_ITEM ||--o{ DOCUMENT_VERSION : records
    PROJECT ||--o{ ATTACHMENT : contains
    ASSET ||--o{ REPOSITORY_SNAPSHOT : tracks
    ASSET ||--o{ DEPENDENCY_INVENTORY : declares
    AUTH_SESSION ||--o| FACTOR_CHANGE : authorizes
```

Project and tag have generated UUID primary keys. Project code and tag name are unique. Project creation time uses a timezone-aware timestamp. The composite membership key prevents duplicate links. Cascading foreign keys remove memberships with deleted records. The secondary tag index supports reverse lookup. Alembic tracks revisions inside the application schema.

## Trust boundaries

Each database has a separate login for the application and a separate non-login owner. The migration login assumes an owner role inside a transaction. The application role has data privileges and cannot modify revision tracking. Development and test use separate databases. Operations should use the dedicated runtime role, never a cluster administrator.

The browser is an untrusted client. The API restricts host names and request origins, sets a same-origin content policy and disables response caching. Only readiness and frontend assets are currently public. Before private features ship, all access to owner data must enforce MFA on the server.

PostgreSQL administrators and processes running as the Windows user are privileged. OS disk encryption protects powered-off storage. Running malware, clipboard history, crash dumps and memory copies are separate exposure paths. Use synthetic secrets during development.

## Storage and authorization

The single owner row stores an Argon2id password hash and Windows DPAPI-protected MFA seed. A consumed time step prevents TOTP replay. Recovery codes and opaque session tokens are represented in PostgreSQL by digests. The browser holds the session cookie and a memory-only CSRF token. Runtime endpoints enforce MFA before returning private records. Unlocking the vault also requires the separate master passphrase.

The envelope table stores the salt and wrapped data key. Each credential or encrypted attachment has its own AES-GCM nonce and associated data binding it to its UUID and purpose. Optional offline vault recovery wraps the data key under a separate random recovery key. Encrypted payloads stay out of search indexes, row history and aggregate reports. Record titles, dates, tags and relationship IDs are metadata.

Assets use a catalog kind and validated metadata fields. Join tables hold project, account and credential references. Project and document revisions are recorded in the same transactions as their edits. Version checks reject stale saves. Dependency inventories are scoped by repository and relative manifest path. A snapshot can update a repository only after review and while its base revision still matches.

## Local API

| API under /api/v1 | Purpose |
|---|---|
| auth/login, auth/verify, auth/logout | Password check, second-factor confirmation and session revocation |
| auth/security, auth/preferences, auth/factor-change | Session review, owner preferences and authenticator replacement |
| vault | Unlock, credential management, controlled reveal, recovery and rotation |
| projects, assets | Project records, versioned edits and typed relationships |
| repositories | Manifest review, account discovery, read-only GitHub import and snapshots |
| work, attachments | Work records, document history, protected uploads and downloads |
| dashboard, reminders, search, exports | Authorized aggregates, reminders, non-secret search and report downloads |

Private write requests use the X-CSRF-Token header. The password sign-in request uses X-DevVault-Request. The frontend does not persist these tokens. Request validation errors omit submitted values. OS backup commands use the local migration role with a role switch limited to the selected DevVault database.
