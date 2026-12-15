"""batches.college + class_sessions (posted class / revision / masterclass / office day)

Revision ID: b7e2d4c8a915
Revises: a1c4e9f2b7d3
Create Date: 2026-12-15 15:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b7e2d4c8a915'
down_revision: Union[str, Sequence[str], None] = 'a1c4e9f2b7d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

DEFAULT_COLLEGE = "Dhanekula Institute of Engineering and Technology"


def upgrade() -> None:
    with op.batch_alter_table('batches') as batch_op:
        batch_op.add_column(sa.Column('college', sa.String(length=160), nullable=False,
                                      server_default=DEFAULT_COLLEGE))
        batch_op.create_index('ix_batches_college', ['college'], unique=False)

    op.create_table(
        'class_sessions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('college', sa.String(length=160), nullable=False),
        sa.Column('batch_id', sa.Integer(), nullable=True),
        sa.Column('type', sa.Enum('CLASS', 'REVISION', 'MASTERCLASS', 'OFFICE_DAY', name='sessiontype',
                                  native_enum=False, length=20), nullable=False),
        sa.Column('date', sa.Date(), nullable=False),
        sa.Column('start_time', sa.String(length=5), nullable=False),
        sa.Column('end_time', sa.String(length=5), nullable=False),
        sa.Column('title', sa.String(length=160), nullable=False),
        sa.Column('topics', sa.Text(), nullable=True),
        sa.Column('details', sa.Text(), nullable=True),
        sa.Column('created_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['batch_id'], ['batches.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['created_by'], ['users.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_class_sessions_batch_id', 'class_sessions', ['batch_id'], unique=False)
    op.create_index('ix_class_sessions_date', 'class_sessions', ['date'], unique=False)
    op.create_index('ix_class_sessions_college_date', 'class_sessions', ['college', 'date'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_class_sessions_college_date', table_name='class_sessions')
    op.drop_index('ix_class_sessions_date', table_name='class_sessions')
    op.drop_index('ix_class_sessions_batch_id', table_name='class_sessions')
    op.drop_table('class_sessions')
    with op.batch_alter_table('batches') as batch_op:
        batch_op.drop_index('ix_batches_college')
        batch_op.drop_column('college')
