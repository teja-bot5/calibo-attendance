import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.db import SessionLocal
from app.routers import (
    attendance, auth, batches, cron, dashboard, holidays, learners, leaves, misc, reports, requests, sessions, trainers,
    users,
)
from app.services.bootstrap import check_config, ensure_first_admin
from app.services.errors import ServiceError

settings = get_settings()
check_config(settings)
log = logging.getLogger("calibo")


@asynccontextmanager
async def lifespan(_: FastAPI):
    db = SessionLocal()
    try:
        log.warning("First admin: %s", ensure_first_admin(db, settings))
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Attendance and leave tracking for Calibo AI Academy. Log in via /api/auth/login, "
    "then click Authorize and paste the access_token.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ServiceError)
async def service_error_handler(_: Request, exc: ServiceError):
    body = {"detail": exc.message}
    if exc.details is not None:
        body["details"] = exc.details
    return JSONResponse(status_code=exc.status_code, content=body)


app.include_router(auth.router)
app.include_router(attendance.router)
app.include_router(leaves.router)
app.include_router(batches.router)
app.include_router(holidays.router)
app.include_router(sessions.router)
app.include_router(trainers.router)
app.include_router(learners.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(requests.router)
app.include_router(users.router)
app.include_router(misc.router)
app.include_router(cron.router)


@app.get("/api/health", tags=["meta"])
def health():
    return {"ok": True}
