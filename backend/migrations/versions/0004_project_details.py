"""Project classification, archive state, history and linked vault records."""
from alembic import op

revision = "0004_project_details"
down_revision = "0003_vault"


def upgrade():
    op.execute("""ALTER TABLE devvault.project
        ADD COLUMN category varchar(100) NOT NULL DEFAULT 'Other',
        ADD COLUMN status varchar(80) NOT NULL DEFAULT 'Planned',
        ADD COLUMN favorite boolean NOT NULL DEFAULT false,
        ADD COLUMN archived boolean NOT NULL DEFAULT false,
        ADD COLUMN details jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(details)='object'),
        ADD COLUMN revision integer NOT NULL DEFAULT 1,
        ADD COLUMN modified_at timestamptz NOT NULL DEFAULT now()""")
    op.execute("CREATE INDEX ix_project_browse ON devvault.project(archived,category,status,name,id)")
    op.execute("""CREATE TABLE devvault.project_version (
        project_id uuid NOT NULL REFERENCES devvault.project ON DELETE CASCADE,
        revision integer NOT NULL, snapshot jsonb NOT NULL,
        recorded_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(project_id,revision))""")
    op.execute("""INSERT INTO devvault.project_version(project_id,revision,snapshot)
                 SELECT id,revision,to_jsonb(p) FROM devvault.project p""")
    op.execute("""CREATE TABLE devvault.project_credential (
        project_id uuid REFERENCES devvault.project ON DELETE CASCADE,
        entry_id uuid REFERENCES devvault.vault_entry ON DELETE CASCADE, PRIMARY KEY(project_id,entry_id))""")
    op.execute("CREATE INDEX ix_credential_project ON devvault.project_credential(entry_id)")


def downgrade():
    for name in ("project_credential","project_version"):
        op.drop_table(name,schema="devvault")
    for name in ("modified_at","revision","details","archived","favorite","status","category"):
        op.drop_column("project",name,schema="devvault")
