from alembic import op

revision="0014_work_schedule"
down_revision="0013_preferences"


def upgrade():
    op.execute("ALTER TABLE devvault.work_item DROP CONSTRAINT work_item_kind_check")
    op.execute("""ALTER TABLE devvault.work_item
        ADD CONSTRAINT work_item_kind_check CHECK(kind IN ('task','document','maintenance','deployment')),
        ADD COLUMN checklist jsonb NOT NULL DEFAULT '[]',
        ADD COLUMN effort_minutes integer CHECK(effort_minutes>=0),
        ADD COLUMN recurrence_days integer CHECK(recurrence_days BETWEEN 1 AND 36500),
        ADD COLUMN previous_item uuid UNIQUE REFERENCES devvault.work_item ON DELETE SET NULL,
        ADD COLUMN deployment jsonb NOT NULL DEFAULT '{}'""")


def downgrade():
    op.execute("ALTER TABLE devvault.work_item DROP CONSTRAINT work_item_kind_check")
    op.execute("ALTER TABLE devvault.work_item ADD CONSTRAINT work_item_kind_check CHECK(kind IN ('task','document'))")
    for name in ("checklist","effort_minutes","recurrence_days","previous_item","deployment"):
        op.drop_column("work_item",name,schema="devvault")
