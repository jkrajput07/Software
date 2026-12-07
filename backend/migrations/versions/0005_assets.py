"""Technical assets and their relationships."""
from alembic import op

revision = "0005_assets"
down_revision = "0004_project_details"


def upgrade():
    op.execute("""CREATE TABLE devvault.asset (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        kind text NOT NULL CHECK(kind IN ('technology','platform','email','database','domain','repository')),
        name varchar(240) NOT NULL CHECK(length(trim(name))>0), details jsonb NOT NULL DEFAULT '{}',
        revision integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
        modified_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,name))""")
    op.execute("""CREATE TABLE devvault.project_asset (
        project_id uuid REFERENCES devvault.project ON DELETE CASCADE,
        asset_id uuid REFERENCES devvault.asset ON DELETE CASCADE, PRIMARY KEY(project_id,asset_id))""")
    op.execute("CREATE INDEX ix_asset_project ON devvault.project_asset(asset_id)")
    op.execute("""CREATE TABLE devvault.asset_credential (
        asset_id uuid REFERENCES devvault.asset ON DELETE CASCADE,
        entry_id uuid REFERENCES devvault.vault_entry ON DELETE CASCADE, PRIMARY KEY(asset_id,entry_id))""")
    op.execute("""CREATE TABLE devvault.asset_relation (
        source_id uuid REFERENCES devvault.asset ON DELETE CASCADE,
        target_id uuid REFERENCES devvault.asset ON DELETE CASCADE,
        CHECK(source_id<>target_id), PRIMARY KEY(source_id,target_id))""")


def downgrade():
    for name in ("asset_relation","asset_credential","project_asset","asset"):
        op.drop_table(name,schema="devvault")
