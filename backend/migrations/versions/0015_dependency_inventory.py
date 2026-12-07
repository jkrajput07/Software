from alembic import op

revision="0015_dependency_inventory"
down_revision="0014_work_schedule"


def upgrade():
    op.execute("""CREATE TABLE devvault.dependency_inventory(
        repo_id uuid REFERENCES devvault.asset ON DELETE CASCADE, source varchar(512) NOT NULL,
        inventory jsonb NOT NULL, captured_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(repo_id,source))""")


def downgrade():
    op.drop_table("dependency_inventory",schema="devvault")
