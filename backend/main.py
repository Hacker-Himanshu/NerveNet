from fastapi import FastAPI

from backend.routes.alerts import router as alerts_router
from backend.database import Base, engine
from backend import models 
from backend.routes.incidents import router as incidents_router
from backend.routes.approvals import router as approvals_router


# Create database tables
Base.metadata.create_all(bind=engine)


app = FastAPI(
    title="NerveNet",
    description="Network Incident and Alert Management System",
    version="1.0.0"
)

app.include_router(alerts_router)
app.include_router(incidents_router)
app.include_router(approvals_router)


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "NerveNet Alerts and Incident Workflow"
    }