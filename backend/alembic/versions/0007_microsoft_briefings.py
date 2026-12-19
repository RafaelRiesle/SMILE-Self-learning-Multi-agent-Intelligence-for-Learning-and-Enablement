"""microsoft_connections, microsoft_oauth_states and work_briefings (AGALL-145, ADR 0006)

Adds three empty tables for briefings on new Outlook mails and appointments; nothing existing changes.
Downgrade drops the three tables and with them all Microsoft connections and briefing cards; nothing that existed
before 0007 is lost.

Revision ID: 0007
Revises: 0006
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = '0007'
down_revision: Union[str, Sequence[str], None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create the three briefing tables."""
    op.create_table(
        'microsoft_connections',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('account_email', sa.String(length=254), nullable=True),
        sa.Column('refresh_token_encrypted', sa.Text(), nullable=False),
        sa.Column('mail_delta_link', sa.Text(), nullable=True),
        sa.Column('calendar_delta_link', sa.Text(), nullable=True),
        sa.Column('state', sa.String(length=24), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('last_checked_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('user_id'),
    )
    op.create_table(
        'microsoft_oauth_states',
        sa.Column('state_hash', sa.String(length=64), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('code_verifier', sa.String(length=128), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('state_hash'),
    )
    op.create_index(op.f('ix_microsoft_oauth_states_user_id'), 'microsoft_oauth_states', ['user_id'], unique=False)
    op.create_table(
        'work_briefings',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('source', sa.String(length=16), nullable=False),
        sa.Column('graph_item_id', sa.String(length=512), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('occurred_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('summary', sa.Text(), nullable=False),
        sa.Column('recommendation', sa.Text(), nullable=False),
        sa.Column('method', sa.String(length=200), nullable=True),
        sa.Column('recommended_model', sa.String(length=200), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'source', 'graph_item_id', name='uq_work_briefings_user_source_item'),
    )
    op.create_index('ix_work_briefings_user_created', 'work_briefings', ['user_id', 'created_at'], unique=False)


def downgrade() -> None:
    """Drop the three briefing tables."""
    op.drop_index('ix_work_briefings_user_created', table_name='work_briefings')
    op.drop_table('work_briefings')
    op.drop_index(op.f('ix_microsoft_oauth_states_user_id'), table_name='microsoft_oauth_states')
    op.drop_table('microsoft_oauth_states')
    op.drop_table('microsoft_connections')
