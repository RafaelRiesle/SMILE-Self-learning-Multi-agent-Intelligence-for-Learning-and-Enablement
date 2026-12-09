"""admin_audit_log.invitation_id for invitation actions (AGALL-117)

Adds one nullable column with a foreign key to invitations (ON DELETE SET NULL): existing audit rows keep all values
and get NULL. Downgrade drops the column; rows with an 'invitation_*' action stay but lose their link to the
invitation. action is a plain String(32), so older code can still read them.

Revision ID: 0005
Revises: 0004
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = '0005'
down_revision: Union[str, Sequence[str], None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Named explicitly (PostgreSQL's default name), so downgrade can drop it by name.
FK_NAME = 'admin_audit_log_invitation_id_fkey'


def upgrade() -> None:
    """Add admin_audit_log.invitation_id; existing rows get NULL."""
    op.add_column('admin_audit_log', sa.Column('invitation_id', sa.Uuid(), nullable=True))
    op.create_foreign_key(FK_NAME, 'admin_audit_log', 'invitations', ['invitation_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    """Drop admin_audit_log.invitation_id and its foreign key."""
    op.drop_constraint(FK_NAME, 'admin_audit_log', type_='foreignkey')
    op.drop_column('admin_audit_log', 'invitation_id')