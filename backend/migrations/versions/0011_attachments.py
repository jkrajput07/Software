from alembic import op

revision="0011_attachments"
down_revision="0010_snapshots"


def upgrade():
    op.execute("""CREATE TABLE devvault.attachment(
        id uuid PRIMARY KEY,project_id uuid REFERENCES devvault.project ON DELETE CASCADE,
        filename varchar(200) NOT NULL,content bytea NOT NULL,sha256 bytea NOT NULL,
        encrypted boolean NOT NULL,byte_count integer NOT NULL CHECK(byte_count BETWEEN 0 AND 16777216),
        created_at timestamptz NOT NULL DEFAULT now())""")
    op.execute("CREATE INDEX ix_attachment_project ON devvault.attachment(project_id)")


def downgrade():
    op.drop_table("attachment",schema="devvault")
