from fastapi import FastAPI

from backend.routes.alerts import router as alerts_router
from backend.database import Base, SessionLocal, engine
from backend import models
from backend.services.approval_setup import seed_approval_levels
from backend.services.emergency_recovery import seed_recovery_knowledge_base
from backend.services.lab_scenarios import seed_lab_incident_rules
from backend.routes.incidents import router as incidents_router
from backend.routes.approvals import router as approvals_router
import asyncio
from contextlib import asynccontextmanager

from backend.services.escalation_worker import escalation_worker
from backend.routes.auth import router as auth_router
from backend.routes.approval_views import router as approval_views_router
from backend.routes.approval_config import router as approval_config_router
from backend.routes.incident_rules import router as incident_rules_router
from backend.routes.automation import router as automation_router
from backend.routes.runbooks import router as runbooks_router
from backend.routes.history import router as history_router
from backend.routes.network import router as network_router
from backend.routes.emergency_recovery import router as emergency_recovery_router
from fastapi.middleware.cors import CORSMiddleware


# Create database tables
Base.metadata.create_all(bind=engine)

@asynccontextmanager
async def lifespan(app: FastAPI):
    db = SessionLocal()
    try:
        seed_approval_levels(db)
        seed_lab_incident_rules(db)
        seed_recovery_knowledge_base(db)
    finally:
        db.close()

    worker_task = asyncio.create_task(
        escalation_worker(poll_interval_seconds=5)
    )

    try:
        yield
    finally:
        worker_task.cancel()

        try:
            await worker_task
        except asyncio.CancelledError:
            pass
app = FastAPI(
    title="NerveNet",
    description="Network Incident and Alert Management System",
    version="1.0.0",
    lifespan=lifespan
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(alerts_router)
app.include_router(incidents_router)
app.include_router(approvals_router)
app.include_router(auth_router)
app.include_router(approval_views_router)
app.include_router(approval_config_router)  
app.include_router(incident_rules_router)
app.include_router(automation_router)
app.include_router(runbooks_router)
app.include_router(history_router)
app.include_router(network_router)
app.include_router(emergency_recovery_router)


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "NerveNet Alerts and Incident Workflow"
    }