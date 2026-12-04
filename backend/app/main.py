from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.routers import attendance, auth, leaves, misc
from app.services.errors import ServiceError

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Attendance and leave tracking for Calibo AI Academy. Log in via /api/auth/login, "
    "then click Authorize and paste the access_token.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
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
app.include_router(misc.router)


@app.get("/api/health", tags=["meta"])
def health():
    return {"ok": True}
