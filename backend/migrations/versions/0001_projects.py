"""Create the project, tag and membership tables."""
from alembic import op
import sqlalchemy as sa

revision = "0001_projects"
down_revision = None

def upgrade():
    op.create_table("project",
        sa.Column("id", sa.Uuid(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("code", sa.String(64), nullable=False, unique=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("length(trim(code)) > 0 AND length(trim(name)) > 0"),
        schema="devvault")
    op.create_table("tag",
        sa.Column("id", sa.Uuid(), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(80), nullable=False, unique=True),
        sa.CheckConstraint("length(trim(name)) > 0"), schema="devvault")
    op.create_table("project_tag",
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("devvault.project.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("tag_id", sa.Uuid(), sa.ForeignKey("devvault.tag.id", ondelete="CASCADE"), primary_key=True),
        schema="devvault")
    op.create_index("ix_project_tag_tag", "project_tag", ["tag_id"], schema="devvault")

def downgrade():
    for table in ("project_tag", "tag", "project"):
        op.drop_table(table, schema="devvault")
