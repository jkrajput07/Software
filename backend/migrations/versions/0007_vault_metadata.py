"""Index non-secret reminder dates and retain project memberships separately."""
from alembic import op

revision = "0007_vault_metadata"
down_revision = "0006_work"


def upgrade():
    op.execute("""ALTER TABLE devvault.vault_entry
        ADD COLUMN favorite boolean NOT NULL DEFAULT false,
        ADD COLUMN archived boolean NOT NULL DEFAULT false,
        ADD COLUMN tags text[] NOT NULL DEFAULT '{}',
        ADD COLUMN expires_on date,
        ADD COLUMN rotated_on date NOT NULL DEFAULT CURRENT_DATE,
        ADD COLUMN rotation_days integer CHECK(rotation_days BETWEEN 1 AND 36500)""")
    op.execute("CREATE INDEX ix_vault_expiry ON devvault.vault_entry(expires_on) WHERE NOT archived")
    op.execute("CREATE INDEX ix_vault_rotation ON devvault.vault_entry((rotated_on+rotation_days)) WHERE NOT archived")


def downgrade():
    for column in ("rotation_days","rotated_on","expires_on","tags","archived","favorite"):
        op.drop_column("vault_entry",column,schema="devvault")
