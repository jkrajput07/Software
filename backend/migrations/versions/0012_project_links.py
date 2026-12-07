from alembic import op

revision="0012_project_links"
down_revision="0011_attachments"


def upgrade():
    op.execute("""CREATE TABLE devvault.project_relation (
        project_id uuid REFERENCES devvault.project ON DELETE CASCADE,
        related_id uuid REFERENCES devvault.project ON DELETE CASCADE,
        PRIMARY KEY(project_id,related_id),CHECK(project_id<>related_id))""")
    op.execute("CREATE INDEX ix_related_project ON devvault.project_relation(related_id)")
    for table,column in (("project","name"),("asset","name"),("work_item","title")):
        op.execute(f"CREATE INDEX ix_{table}_search ON devvault.{table} USING gin(to_tsvector('simple',{column}))")


def downgrade():
    for table in ("project","asset","work_item"):
        op.drop_index(f"ix_{table}_search",schema="devvault")
    op.drop_table("project_relation",schema="devvault")
