"""Install the schema and seed through the same commands used for the demo."""

import os
from contextlib import closing
from pathlib import Path
import sqlite3
import subprocess
import sys


BACKEND = Path(__file__).resolve().parents[1]


def run_module(name, *args, database):
    env = {**os.environ, "DATABASE_URL": f"sqlite:///{database.as_posix()}"}
    result = subprocess.run(
        [sys.executable, "-m", name, *args], cwd=BACKEND,
        env=env, capture_output=True, text=True, errors="replace",
    )
    assert result.returncode == 0, result.stderr + result.stdout


def test_migration_and_reseed_preserve_participant_progress(tmp_path):
    database = tmp_path / "demo.sqlite"
    run_module("alembic", "upgrade", "head", database=database)
    run_module("scripts.seed_demo", database=database)
    with closing(sqlite3.connect(database)) as db, db:
        assert db.execute("SELECT status FROM decisions WHERE id='decision-17'").fetchone() == ("draft",)
        assert db.execute("SELECT status FROM tasks WHERE id='FE-12'").fetchone() == ("blocked",)
        db.execute("UPDATE user_preferences SET hint_frequency='never' WHERE user_id='frontend'")
        db.execute("UPDATE decisions SET status='confirmed' WHERE id='decision-17'")
        db.execute("UPDATE tasks SET status='ready' WHERE id='FE-12'")
    run_module("scripts.seed_demo", database=database)
    with closing(sqlite3.connect(database)) as db:
        assert db.execute("SELECT status FROM decisions").fetchall() == [("confirmed",)]
        assert db.execute("SELECT status FROM tasks").fetchall() == [("ready",)]
        assert db.execute("SELECT hint_frequency FROM user_preferences WHERE user_id='frontend'").fetchone() == ("never",)
        assert db.execute("SELECT COUNT(*) FROM task_dependencies").fetchone() == (1,)
        assert db.execute("SELECT COUNT(*) FROM project_members").fetchone() == (2,)
        assert db.execute("SELECT owner_id, text FROM personal_messages").fetchall() == [
            ("backend", "BACKEND_PRIVATE_SENTINEL_7F3A")
        ]
    run_module("alembic", "check", database=database)


def test_failed_initial_upgrade_leaves_no_partial_schema(tmp_path):
    database = tmp_path / "conflict.sqlite"
    with closing(sqlite3.connect(database)) as db, db:
        db.execute("CREATE TABLE documents (original_column INTEGER)")
    try:
        run_module("alembic", "upgrade", "head", database=database)
    except AssertionError as failure:
        assert "already exists" in str(failure)
    else:
        raise AssertionError("Expected conflicting table to interrupt the migration")
    with closing(sqlite3.connect(database)) as db:
        assert db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall() == [
            ("documents",)
        ]
