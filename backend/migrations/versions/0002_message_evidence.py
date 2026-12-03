"""Keep server-verified decision citations alongside each personal reply."""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("personal_messages", sa.Column("evidence", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("personal_messages", "evidence")
