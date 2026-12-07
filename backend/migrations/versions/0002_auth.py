"""Single owner, recovery factors, authentication attempts and opaque sessions."""
from alembic import op

revision = "0002_auth"
down_revision = "0001_projects"

def upgrade():
    op.execute("""CREATE TABLE devvault.owner_account (
      singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
      username text NOT NULL, email text NOT NULL, password_hash text NOT NULL,
      factor bytea NOT NULL, last_step bigint NOT NULL)""")
    op.execute("CREATE TABLE devvault.recovery_code (digest bytea PRIMARY KEY)")
    op.execute("""CREATE TABLE devvault.auth_session (
      digest bytea PRIMARY KEY, verified boolean NOT NULL, csrf bytea NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), touched timestamptz NOT NULL DEFAULT now())""")
    op.execute("""CREATE TABLE devvault.auth_event (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), action text NOT NULL,
      happened_at timestamptz NOT NULL DEFAULT now())""")
    op.execute("CREATE INDEX ix_auth_event_action_time ON devvault.auth_event(action,happened_at)")

def downgrade():
    for table in ("auth_event","auth_session","recovery_code","owner_account"):
        op.drop_table(table, schema="devvault")
