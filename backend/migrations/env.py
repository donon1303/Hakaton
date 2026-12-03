from alembic import context

from app.config import database_url
from app.database import make_engine
from app.models import Base, Timestamp


def render_type(kind, value, autogen_context):
    if kind == "type" and isinstance(value, Timestamp):
        return "sa.DateTime(timezone=True)"
    return False


options = {"target_metadata": Base.metadata, "render_item": render_type}
url = database_url()

if context.is_offline_mode():
    context.configure(url=url, literal_binds=True, **options)
    with context.begin_transaction():
        context.run_migrations()
else:
    engine = make_engine(url)
    try:
        with engine.begin() as connection:
            if connection.dialect.name == "sqlite":
                # sqlite3's legacy mode only starts transactions for DML.
                # Begin before the first CREATE TABLE so a failure rolls back DDL too.
                connection.exec_driver_sql("BEGIN IMMEDIATE")
            context.configure(connection=connection, **options)
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()
