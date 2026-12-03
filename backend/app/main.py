from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import sessionmaker
from starlette.exceptions import HTTPException

from app import chat, config, recap, review, tasks, workspace
from app.database import make_engine


class ErrorDetails(BaseModel):
    code: str
    message: str
    responsible: str | None = None
    details: dict


class APIError(BaseModel):
    error: ErrorDetails


def error_response(status: int, code: str, message: str, headers=None):
    return JSONResponse(status_code=status, headers=headers, content={
        "error": {"code": code, "message": message, "responsible": None, "details": {}}
    })


def create_app(url: str | None = None) -> FastAPI:
    app = FastAPI(title="AI TeamLead", version="0.1.0", responses={
        status: {"model": APIError} for status in (401, 403, 404, 409, 422, 503)
    }, description=(
        "Деморежим. Заголовок X-Demo-User-Id выбирает тестового участника. "
        "Сервер предназначен для доверенной демонстрационной сети."
    ))
    app.state.engine = make_engine(url or config.database_url())
    app.state.session_factory = sessionmaker(app.state.engine, expire_on_commit=False)
    app.add_middleware(CORSMiddleware, allow_origins=config.allowed_origins(), allow_credentials=False,
                       allow_methods=["GET", "POST", "PATCH"], allow_headers=["Content-Type", "X-Demo-User-Id",
                       "Idempotency-Key"], expose_headers=["X-Identity-Mode"])

    @app.middleware("http")
    async def identify_demo(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Identity-Mode"] = "demo"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(HTTPException)
    async def handle_http_error(request: Request, exc: HTTPException):
        if isinstance(exc.detail, dict):
            return error_response(exc.status_code, exc.detail["code"], exc.detail["message"], exc.headers)
        return error_response(exc.status_code, "HTTP_ERROR", str(exc.detail), exc.headers)

    @app.exception_handler(SQLAlchemyError)
    async def handle_database_error(request: Request, exc: SQLAlchemyError):
        return error_response(503, "STORAGE_UNAVAILABLE", "Не удалось выполнить операцию с базой данных")

    @app.exception_handler(RequestValidationError)
    async def handle_validation(request: Request, exc: RequestValidationError):
        return error_response(422, "INVALID_REQUEST", "Проверьте поля и заголовки запроса")

    app.include_router(workspace.router, prefix="/api")
    app.include_router(tasks.router, prefix="/api")
    app.include_router(recap.router, prefix="/api")
    app.include_router(chat.router, prefix="/api")
    app.include_router(review.router, prefix="/api")
    return app


app = create_app()
