from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import os

load_dotenv()

from database import engine, Base
import models  # noqa: F401
from routers import auth_router, bugs_router, jira_router, testcases_router, projects_router

Base.metadata.create_all(bind=engine)

app = FastAPI(title="QA Bug Tracker", version="1.0.0")

# Allow requests from localhost, the LAN IP, and any device on the same network
_extra_origins = [o.strip() for o in os.getenv("EXTRA_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://192.168.12.124:5173",
        "http://192.168.1.92:5173",    # LAN — phones on same WiFi
        *_extra_origins,
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(bugs_router.router)
app.include_router(jira_router.router)
app.include_router(testcases_router.router)
app.include_router(projects_router.router)


@app.get("/health")
def health():
    return {"status": "ok"}
