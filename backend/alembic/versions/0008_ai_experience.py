"""users.ai_experience (AGALL-168)

Adds one nullable column for the person's AI experience level; existing accounts get NULL ("no answer").
Downgrade drops the column and with it only the answers given since 0008.

Revision ID: 0008
Revises: 0007
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = '0008'
down_revision: Union[str, Sequence[str], None] = '0007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add the nullable column users.ai_experience."""
    op.add_column('users', sa.Column('ai_experience', sa.String(length=32), nullable=True))


def downgrade() -> None:
    """Drop the column users.ai_experience."""
    op.drop_column('users', 'ai_experience')
