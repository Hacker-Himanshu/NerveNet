
import asyncio
import logging

from backend.database import SessionLocal
from backend.services.escalation_manager import (
    process_expired_approvals
)


logger = logging.getLogger("nervenet.escalation")


def run_escalation_check():
    """Run one database check for expired approval requests."""

    db = SessionLocal()

    try:
        results = process_expired_approvals(db)

        if results:
            logger.info("Approval escalation results: %s", results)

        return results

    finally:
        db.close()


async def escalation_worker(poll_interval_seconds: int = 5):
    """
    Continuously monitor approval deadlines.

    This worker runs inside the FastAPI backend,
    independently of the frontend dashboard.
    """

    logger.info("NerveNet escalation worker started.")

    while True:
        try:
            await asyncio.to_thread(run_escalation_check)

        except asyncio.CancelledError:
            logger.info("NerveNet escalation worker stopped.")
            raise

        except Exception:
            logger.exception("Escalation worker encountered an error.")

        await asyncio.sleep(poll_interval_seconds)
