from alembic import op

revision="0010_snapshots"
down_revision="0009_factor_change"


def upgrade():
    op.execute("""CREATE TABLE devvault.repository_snapshot(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),repo_id uuid NOT NULL REFERENCES devvault.asset ON DELETE CASCADE,
        base_revision integer NOT NULL, metadata jsonb NOT NULL, captured_at timestamptz NOT NULL DEFAULT now(),
        applied_at timestamptz)""")
    op.execute("CREATE INDEX ix_snapshot_repo_time ON devvault.repository_snapshot(repo_id,captured_at)")


def downgrade():
    op.drop_table("repository_snapshot",schema="devvault")
