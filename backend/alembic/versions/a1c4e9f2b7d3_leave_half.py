"""half-day leave: which half (FIRST_HALF / SECOND_HALF, NULL for full day)

Revision ID: a1c4e9f2b7d3
Revises: 7c5342eea5d3
Create Date: 2026-12-15 09:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1c4e9f2b7d3'
down_revision: Union[str, Sequence[str], None] = '7c5342eea5d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('leave_applications') as batch_op:
        batch_op.add_column(sa.Column(
            'half', sa.Enum('FIRST_HALF', 'SECOND_HALF', name='leavehalf', native_enum=False, length=20),
            nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('leave_applications') as batch_op:
        batch_op.drop_column('half')
