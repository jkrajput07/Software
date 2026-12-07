# Using DevVault

## Projects and accounts

Create a project with a unique code. Choose a category to see its technical fields. Custom fields accept text, numbers, dates, choices and references. Tags and related projects are saved with the project revision. Open **View project history** to inspect an earlier snapshot. When a save reports a revision conflict, reopen the record and review the latest changes.

Use **Technical assets** to maintain technologies, platforms, databases, email accounts, domains and repositories. Select the projects that use the asset. Unlock the vault before choosing a linked credential. Project sections display those relationships. Keep passwords, private keys and tokens in the vault. Ordinary project and asset fields are stored as PostgreSQL metadata.

## Vault and authentication

After signing in and completing MFA, create the vault with a separate master passphrase. The vault holds its key in the server process for a short session-bound lease. Unlock again when the lease expires. Use **Credential settings** to edit individual encrypted fields, link projects, set rotation intervals, archive or delete. **Reveal** hides the displayed value after ten seconds. Clipboard history and other programs can retain a copied value.

**Vault keys** supports changing the master passphrase, replacing the encryption key, and issuing an offline recovery key. Keep that key offline. Using it consumes the key. After encryption-key rotation, issue another recovery key if needed. Vault recovery and MFA recovery are separate operations.

**Security** lists active sessions, recent events and remaining MFA recovery codes. Recent sign-in is required for sensitive changes. To replace a lost authenticator, sign in with an unused recovery code and confirm the new authenticator before storing the replacement recovery codes. A password or authenticator change revokes existing sessions.

## Repositories and work

In the repository catalog, use **Import from GitHub** to list repositories and choose individual imports. For private access, link a fine-grained read-only token to a GitHub platform account, then select that account and credential. Review a snapshot before applying remote metadata. Dependency preview parses a selected manifest locally. Saving a reviewed inventory replaces the inventory for that relative path.

**Tasks and documents** includes calendar and Kanban views. A recurring task or maintenance record requires a due date. Completing it creates one successor and resets the checklist. A deployment records its version, environment, repository, commit, platform and rollback notes. Document edits retain revision history.

**Files** accepts attachments up to 16 MiB. To protect a file with the vault key, unlock the vault first and select encryption at upload. Downloaded attachments are served as files. The operating system controls what happens when you subsequently open one.

## Dashboard and troubleshooting

Use **Ctrl+K** for page navigation. Search matches authorized record titles. Export project, dependency, repository, asset, maintenance, rotation, security and backup reports from the dashboard. Expense totals are grouped by currency. Reports exclude vault payloads.

If startup fails after an update, check the migration revision and run setup with the local migration login. A 401 means the private session requires authentication. A 423 means the vault requires its master passphrase. A 409 on save means the record changed or a relationship is invalid. GitHub may limit requests or reject a token without the required read permissions. Consult the backup and restore section in README.md before recovering a database.
