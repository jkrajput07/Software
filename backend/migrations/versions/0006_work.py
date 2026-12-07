"""Project task and document records with document revision history."""
from alembic import op

revision="0006_work"
down_revision="0005_assets"

def upgrade():
    op.execute("""CREATE TABLE devvault.work_item(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid REFERENCES devvault.project ON DELETE CASCADE,
        kind text NOT NULL CHECK(kind IN ('task','document')), title varchar(240) NOT NULL,
        body text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'Open', priority text NOT NULL DEFAULT 'Normal',
        due_date date, revision integer NOT NULL DEFAULT 1, modified_at timestamptz NOT NULL DEFAULT now())""")
    op.execute("CREATE INDEX ix_work_project ON devvault.work_item(project_id,kind)")
    op.execute("CREATE INDEX ix_work_due ON devvault.work_item(due_date) WHERE due_date IS NOT NULL")
    op.execute("""CREATE TABLE devvault.document_version(
        item_id uuid REFERENCES devvault.work_item ON DELETE CASCADE, revision integer NOT NULL,
        title text NOT NULL, body text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(item_id,revision))""")

def downgrade():
    op.drop_table("document_version",schema="devvault")
    op.drop_table("work_item",schema="devvault")
