"""Store an authenticated envelope and encrypted records."""
from alembic import op

revision = "0003_vault"
down_revision = "0002_auth"

def upgrade():
    op.execute("""CREATE TABLE devvault.vault_envelope (
        singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
        salt bytea NOT NULL, wrapped bytea NOT NULL, version integer NOT NULL CHECK(version=1))""")
    op.execute("""CREATE TABLE devvault.vault_entry (
        id uuid PRIMARY KEY, title varchar(200) NOT NULL, category varchar(80) NOT NULL,
        payload bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
        modified_at timestamptz NOT NULL DEFAULT now(), accessed_at timestamptz)""")

def downgrade():
    op.drop_table("vault_entry",schema="devvault")
    op.drop_table("vault_envelope",schema="devvault")
