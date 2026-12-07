from alembic import op

revision="0013_preferences"
down_revision="0012_project_links"


def upgrade():
    op.execute("""CREATE TABLE devvault.preferences(
        singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
        idle_minutes integer NOT NULL DEFAULT 15 CHECK(idle_minutes BETWEEN 1 AND 60),
        timezone text NOT NULL DEFAULT 'UTC',currency varchar(3) NOT NULL DEFAULT 'USD',
        date_format text NOT NULL DEFAULT 'YYYY-MM-DD',notifications boolean NOT NULL DEFAULT false)""")
    op.execute("INSERT INTO devvault.preferences DEFAULT VALUES")


def downgrade():
    op.drop_table("preferences",schema="devvault")
