from fastapi import FastAPI

from backend.routes.alerts import router as alerts_router
from backend.database import Base, engine
from backend import models 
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


# Create database tables
Base.metadata.create_all(bind=engine)

@asynccontextmanager
async def lifespan(app: FastAPI):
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

app.include_router(alerts_router)
app.include_router(incidents_router)
app.include_router(approvals_router)
app.include_router(auth_router)
app.include_router(approval_views_router)
app.include_router(approval_config_router)  
app.include_router(incident_rules_router)
app.include_router(automation_router)


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "NerveNet Alerts and Incident Workflow"
    }