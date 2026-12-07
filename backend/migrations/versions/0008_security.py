"""Public session identifiers and optional offline vault recovery."""
from alembic import op

revision="0008_security"
down_revision="0007_vault_metadata"


def upgrade():
    op.execute("ALTER TABLE devvault.auth_session ADD COLUMN public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()")
    op.execute("ALTER TABLE devvault.vault_envelope ADD COLUMN recovery_wrap bytea")


def downgrade():
    op.drop_column("vault_envelope","recovery_wrap",schema="devvault")
    op.drop_column("auth_session","public_id",schema="devvault")
