import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import create_app
from app.models import Base
from scripts.seed_demo import seed


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    application = create_app(f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    engine = application.state.engine
    Base.metadata.create_all(engine)
    with Session(engine) as session, session.begin():
        seed(session)
    yield application
    engine.dispose()


@pytest.fixture
def client(app):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db(app):
    with Session(app.state.engine) as session:
        yield session


@pytest.fixture
def demo():
    return lambda user_id: {"X-Demo-User-Id": user_id}
