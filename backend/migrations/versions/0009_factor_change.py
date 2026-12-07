from alembic import op

revision="0009_factor_change"
down_revision="0008_security"


def upgrade():
    op.execute("""CREATE TABLE devvault.factor_change (
        session_id uuid PRIMARY KEY REFERENCES devvault.auth_session(public_id) ON DELETE CASCADE,
        factor bytea NOT NULL, expires_at timestamptz NOT NULL)""")


def downgrade():
    op.drop_table("factor_change",schema="devvault")
