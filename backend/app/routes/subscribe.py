"""
POST /api/subscribe  - receives the website form and emails it to the team.
"""

import logging

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.rate_limit import limiter
from app.schemas import ErrorResponse, SubscribeRequest, SubscribeResponse
from app.services.email_service import EmailSendError, send_subscription_emails

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["subscribe"])

SUCCESS_MESSAGE = "Thank you! We have received your query and will get back to you soon."
FAILURE_MESSAGE = (
    "Sorry, we could not send your message right now. "
    "Please try again in a few minutes or email us at info@bipaints.com."
)


# NOTE: this is a normal `def`, not `async def`. Sending email over SMTP is
# "blocking" work; FastAPI automatically runs plain `def` routes in a thread
# pool, so one slow mail server does not freeze the whole app.
@router.post(
    "/subscribe",
    response_model=SubscribeResponse,
    responses={
        422: {"model": ErrorResponse, "description": "Invalid form data"},
        429: {"model": ErrorResponse, "description": "Too many requests"},
        500: {"model": ErrorResponse, "description": "Email could not be sent"},
    },
)
@limiter.limit(lambda: get_settings().RATE_LIMIT)
def subscribe(request: Request, payload: SubscribeRequest):
    # `request` is not used directly, but slowapi needs it to read the client IP.

    # 1) Honeypot: a bot filled the hidden "website" field.
    #    Pretend everything worked (so the bot learns nothing) but send nothing.
    if payload.is_spam:
        logger.info("Honeypot triggered from IP %s - email not sent", request.client.host if request.client else "?")
        return SubscribeResponse(success=True, message=SUCCESS_MESSAGE)

    # 2) Real submission: send the email(s).
    try:
        send_subscription_emails(payload)
    except EmailSendError:
        # Full details go to the server logs only. The customer gets a
        # friendly message: no stack trace, no server names, no secrets.
        logger.exception("Could not send subscription email")
        return JSONResponse(
            status_code=500,
            content={"success": False, "message": FAILURE_MESSAGE},
        )

    return SubscribeResponse(success=True, message=SUCCESS_MESSAGE)
