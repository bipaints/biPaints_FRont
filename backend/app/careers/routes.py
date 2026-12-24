"""
Careers API routes.

PUBLIC (the website):
    GET   /api/careers/jobs                          open jobs only
    POST  /api/careers/applications                  apply (form + resume file)

HR ONLY (need "Authorization: Bearer <token>"):
    POST  /api/careers/admin/login                   get a token
    GET   /api/careers/admin/jobs                    all jobs (open + closed)
    POST  /api/careers/admin/jobs                    create a job
    PATCH /api/careers/admin/jobs/{id}               edit / close / reopen a job
    GET   /api/careers/admin/applications?job_id=    list applications
    GET   /api/careers/admin/applications/{id}/resume   download resume
    PATCH /api/careers/admin/applications/{id}       change status
    DELETE /api/careers/admin/applications/{id}      delete an application + its resume
    GET   /api/careers/admin/storage                 storage meter numbers

MAIN ADMIN ONLY (the HR_USERNAME from .env):
    GET   /api/careers/admin/team                    list team members
    POST  /api/careers/admin/team                    add a team member
    PATCH /api/careers/admin/team/{id}               deactivate / new password / main admin
    POST  /api/careers/admin/storage/cleanup         preview / remove old rejected resumes
"""

import logging
import os
import re
from datetime import timedelta
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session, joinedload

from app.careers.auth import CurrentAdmin, authenticate, create_access_token, hash_password, require_hr, require_owner
from app.careers.config import get_careers_settings
from app.careers.database import IS_SQLITE, get_db
from app.careers.models import Admin, Application, Job, utc_now
from app.careers.schemas import (
    AdminCreate,
    AdminJobOut,
    AdminOut,
    AdminUpdate,
    CleanupRequest,
    CleanupResult,
    ApplicationForm,
    ApplicationOut,
    ApplicationStatusUpdate,
    ApplicationSubmitted,
    JobCreate,
    JobUpdate,
    JobOut,
    LoginRequest,
    StorageInfo,
    TokenResponse,
)
from app.rate_limit import limiter  # the same limiter the Subscribe form uses

logger = logging.getLogger("app.careers")

router = APIRouter(prefix="/api/careers", tags=["careers"])

# Short names so the route signatures stay readable.
DB = Annotated[Session, Depends(get_db)]  # "give me a database session"
HR = Annotated[CurrentAdmin, Depends(require_hr)]  # "only logged-in HR may call this"
OWNER = Annotated[CurrentAdmin, Depends(require_owner)]  # "only the MAIN admin"

# ---- Resume rules -------------------------------------------------------------
# For each allowed extension: the content type we store, and the first bytes
# ("magic bytes") every real file of that type starts with. Checking the
# bytes stops someone from renaming virus.exe to resume.pdf.
RESUME_TYPES = {
    ".pdf": ("application/pdf", b"%PDF"),
    ".doc": ("application/msword", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"),  # old Word
    ".docx": (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        b"PK\x03\x04",  # .docx is a zip file inside
    ),
}


def _bad_request(message: str, field: str | None = None) -> HTTPException:
    """A 400 error in the same style as the rest of the API."""
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail={"field": field, "message": message})


async def _read_and_check_resume(resume: UploadFile) -> tuple[str, str, bytes]:
    """Check the uploaded resume. Returns (safe_filename, content_type, bytes)."""
    max_bytes = get_careers_settings().MAX_RESUME_MB * 1024 * 1024

    # 1. Extension must be .pdf, .doc or .docx
    # os.path.basename removes any folder part, e.g. "../../evil.pdf" -> "evil.pdf"
    original_name = os.path.basename(resume.filename or "")
    extension = os.path.splitext(original_name)[1].lower()
    if extension not in RESUME_TYPES:
        raise _bad_request("Resume must be a PDF, DOC or DOCX file.", "resume")

    # 2. Size: read at most max+1 bytes. If we got more than max, it is too big.
    #    (We never read a huge file fully into memory.)
    data = await resume.read(max_bytes + 1)
    if len(data) == 0:
        raise _bad_request("The resume file is empty.", "resume")
    if len(data) > max_bytes:
        raise _bad_request(f"Resume must be {get_careers_settings().MAX_RESUME_MB} MB or smaller.", "resume")

    # 3. Content: the file must really start like a PDF / Word file.
    content_type, magic = RESUME_TYPES[extension]
    if not data.startswith(magic):
        raise _bad_request("This file does not look like a real PDF/Word document.", "resume")

    # 4. Safe filename: keep only letters, numbers, dot, dash, underscore, space.
    safe_name = re.sub(r"[^A-Za-z0-9._\- ]", "_", original_name)[-150:] or f"resume{extension}"
    return safe_name, content_type, data


def _to_application_out(app_row: Application) -> ApplicationOut:
    """Turn an Application row into the API shape (adds job title/business)."""
    return ApplicationOut(
        id=app_row.id,
        job_id=app_row.job_id,
        job_title=app_row.job.title,
        business=app_row.job.business,
        full_name=app_row.full_name,
        mobile=app_row.mobile,
        email=app_row.email,
        remarks=app_row.remarks,
        resume_filename=app_row.resume_filename,
        resume_size=app_row.resume_size,
        status=app_row.status,
        status_updated_by=app_row.status_updated_by,
        status_updated_at=app_row.status_updated_at,
        resume_removed_at=app_row.resume_removed_at,
        created_at=app_row.created_at,
    )


def _get_job_or_404(db: Session, job_id: int) -> Job:
    job = db.get(Job, job_id)  # find by primary key
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")
    return job


# =============================================================================
# PUBLIC
# =============================================================================
@router.get("/jobs", response_model=list[JobOut])
def list_open_jobs(db: DB):
    """Open jobs for the public Careers page, newest first."""
    query = select(Job).where(Job.is_open.is_(True)).order_by(Job.created_at.desc())
    return db.scalars(query).all()


@router.post("/applications", response_model=ApplicationSubmitted, status_code=201)
@limiter.limit("10/hour")  # max 10 applications per visitor IP per hour (anti-spam)
async def apply_for_job(
    request: Request,  # needed by the rate limiter
    db: DB,
    # Form() = the text fields come from a multipart form (not JSON), because
    # a file is uploaded at the same time. They are checked by ApplicationForm.
    form: Annotated[ApplicationForm, Form()],
    resume: Annotated[UploadFile, File()],
):
    """Save one application with its resume."""
    # The job must exist AND still be open.
    job = db.get(Job, form.job_id)
    if job is None or not job.is_open:
        raise _bad_request("This position is no longer open. Please choose another one.", "job_id")

    # One application per email per job (stops double clicks and repeats).
    already = db.scalar(
        select(Application.id).where(
            Application.job_id == job.id, Application.email == form.email.lower()
        )
    )
    if already:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"field": "email", "message": "You have already applied for this position with this email."},
        )

    filename, content_type, data = await _read_and_check_resume(resume)

    application = Application(
        job_id=job.id,
        full_name=form.full_name,
        mobile=form.mobile,
        email=form.email.lower(),  # store lowercase so the duplicate check works
        remarks=form.remarks,
        resume_filename=filename,
        resume_content_type=content_type,
        resume_size=len(data),
        resume_data=data,
    )
    db.add(application)
    db.commit()  # really save it in the database
    logger.info("New application #%s for job #%s", application.id, job.id)  # no personal data in logs

    return ApplicationSubmitted(
        message="Thank you! Your application has been received. Our HR team will contact you if your profile matches.",
        application_id=application.id,
    )


# =============================================================================
# HR ONLY
# =============================================================================
@router.post("/admin/login", response_model=TokenResponse)
@limiter.limit("10/15minutes")  # slows down password guessing
def hr_login(request: Request, payload: LoginRequest, db: DB):
    """Main admin (from .env) or an active team member."""
    admin = authenticate(db, payload.username, payload.password)
    if admin is None:
        logger.warning("Failed HR login attempt")
        raise HTTPException(status_code=401, detail="Wrong username or password.")
    token, seconds = create_access_token(admin)
    return TokenResponse(access_token=token, expires_in=seconds, email=admin.email, name=admin.name, role=admin.role)


@router.get("/admin/jobs", response_model=list[AdminJobOut])
def admin_list_jobs(db: DB, hr: HR):
    """All jobs, open AND closed, newest first."""
    return db.scalars(select(Job).order_by(Job.created_at.desc())).all()


@router.post("/admin/jobs", response_model=AdminJobOut, status_code=201)
def admin_create_job(payload: JobCreate, db: DB, hr: HR):
    # **payload.model_dump() = pass every field (title=..., business=...) to Job.
    job = Job(**payload.model_dump(), created_by=hr.email)  # remember who created it
    db.add(job)
    db.commit()
    logger.info("HR created job #%s", job.id)
    return job


@router.patch("/admin/jobs/{job_id}", response_model=AdminJobOut)
def admin_update_job(job_id: int, payload: JobUpdate, db: DB, hr: HR):
    """Edit a job and/or close (is_open=false) / reopen (is_open=true) it.

    Only the fields that were sent are changed. Jobs are never deleted.
    """
    job = _get_job_or_404(db, job_id)
    # exclude_unset = only the fields HR actually sent (not the defaults).
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is None and field in ("is_open", "title", "business", "location", "job_type", "experience", "description"):
            continue  # required fields can never be emptied
        setattr(job, field, value)
    db.commit()
    return job


@router.get("/admin/applications", response_model=list[ApplicationOut])
def admin_list_applications(db: DB, hr: HR, job_id: int | None = None):
    """All applications, newest first. ?job_id=3 shows only one job's."""
    # joinedload = fetch the job in the SAME query (for job_title).
    # resume_data is deferred, so the file bytes are NOT loaded here.
    query = select(Application).options(joinedload(Application.job)).order_by(Application.created_at.desc())
    if job_id is not None:
        query = query.where(Application.job_id == job_id)
    return [_to_application_out(row) for row in db.scalars(query).all()]


@router.get("/admin/applications/{application_id}/resume")
def admin_download_resume(application_id: int, db: DB, hr: HR):
    application = db.get(Application, application_id)
    if application is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    if application.resume_removed_at is not None:
        # 410 Gone = it existed, but was removed on purpose (storage cleanup).
        raise HTTPException(status_code=410, detail="This resume was removed during storage cleanup.")

    # Accessing .resume_data loads the deferred file bytes NOW (only here).
    return Response(
        content=application.resume_data,
        media_type=application.resume_content_type,
        headers={
            # attachment = download, never open/run it inside the browser.
            # filename* supports any characters safely.
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(application.resume_filename)}",
            # Tell the browser not to guess a different file type.
            "X-Content-Type-Options": "nosniff",
            # Resumes are private: never store them in a shared cache.
            "Cache-Control": "no-store",
        },
    )


@router.patch("/admin/applications/{application_id}", response_model=ApplicationOut)
def admin_change_status(application_id: int, payload: ApplicationStatusUpdate, db: DB, hr: HR):
    application = db.get(Application, application_id, options=[joinedload(Application.job)])
    if application is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    application.status = payload.status
    application.status_updated_by = hr.email  # remember who changed it
    application.status_updated_at = utc_now()
    db.commit()
    return _to_application_out(application)


@router.delete("/admin/applications/{application_id}", status_code=204)
def admin_delete_application(application_id: int, db: DB, hr: HR):
    """Permanently delete one application.

    The resume file is stored INSIDE the application row (resume_data), so
    deleting the row removes the file too: nothing is left behind.
    Not logged in / expired token -> 401 (from require_hr). Unknown id -> 404.
    """
    application = db.get(Application, application_id)
    if application is None:
        raise HTTPException(status_code=404, detail="Application not found.")
    db.delete(application)
    db.commit()
    logger.info("Application %s deleted by %s", application_id, hr.email)
    return Response(status_code=204)


# =============================================================================
# TEAM (MAIN admin only): add / list / deactivate extra HR admins
# =============================================================================
@router.get("/admin/team", response_model=list[AdminOut])
def team_list(db: DB, owner: OWNER):
    return db.scalars(select(Admin).order_by(Admin.created_at.desc())).all()


@router.post("/admin/team", response_model=AdminOut, status_code=201)
def team_add(payload: AdminCreate, db: DB, owner: OWNER):
    email = payload.email.lower()
    # The main admin's own email cannot be added again as a team member.
    if email == owner.email.strip().lower():
        raise _bad_request("This is the main admin's login. Use a different email.", "email")
    if db.scalar(select(Admin.id).where(Admin.email == email)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"field": "email", "message": "An admin with this email already exists."},
        )
    admin = Admin(
        full_name=payload.full_name,
        email=email,
        password_hash=hash_password(payload.password),  # never store the real password
        is_owner=payload.is_owner,
        created_by=owner.email,
    )
    db.add(admin)
    db.commit()
    logger.info("Main admin added team member #%s", admin.id)
    return admin


@router.patch("/admin/team/{admin_id}", response_model=AdminOut)
def team_update(admin_id: int, payload: AdminUpdate, db: DB, owner: OWNER):
    """Deactivate / reactivate a member, give them a new password, or
    give / remove main-admin rights."""
    admin = db.get(Admin, admin_id)
    if admin is None:
        raise HTTPException(status_code=404, detail="Admin not found.")
    # Safety: nobody can lock THEMSELVES out by mistake.
    if admin.email == owner.email.strip().lower():
        if payload.is_active is False:
            raise _bad_request("You cannot deactivate your own account. Ask another main admin.")
        if payload.is_owner is False:
            raise _bad_request("You cannot remove your own main-admin rights. Ask another main admin.")
    if payload.is_owner is not None:
        admin.is_owner = payload.is_owner
    if payload.is_active is not None:
        admin.is_active = payload.is_active
    if payload.password:
        admin.password_hash = hash_password(payload.password)
    db.commit()
    return admin


# =============================================================================
# STORAGE: meter (all HR) + cleanup (MAIN admin only)
# =============================================================================
def _database_size_bytes(db: Session) -> int:
    """How big the whole database is right now."""
    if IS_SQLITE:
        # SQLite: number of pages x page size = file size.
        pages = db.execute(text("PRAGMA page_count")).scalar() or 0
        page_size = db.execute(text("PRAGMA page_size")).scalar() or 0
        return int(pages * page_size)
    # PostgreSQL (Neon): built-in function.
    return int(db.execute(text("SELECT pg_database_size(current_database())")).scalar() or 0)


@router.get("/admin/storage", response_model=StorageInfo)
def admin_storage(db: DB, hr: HR):
    """Numbers for the storage meter on the dashboard."""
    stored = Application.resume_removed_at.is_(None)  # resume file still there
    resumes_stored, resumes_bytes = db.execute(
        select(func.count(Application.id), func.coalesce(func.sum(Application.resume_size), 0)).where(stored)
    ).one()
    return StorageInfo(
        used_bytes=_database_size_bytes(db),
        limit_bytes=get_careers_settings().CAREERS_STORAGE_LIMIT_MB * 1024 * 1024,
        resumes_bytes=int(resumes_bytes),
        resumes_stored=int(resumes_stored),
        applications=db.scalar(select(func.count(Application.id))) or 0,
    )


@router.post("/admin/storage/cleanup", response_model=CleanupResult)
def admin_storage_cleanup(payload: CleanupRequest, db: DB, owner: OWNER):
    """Remove the resume FILES of Rejected applications older than N days.

    Only the file is removed; name, contact details and status stay, so HR
    keeps a record. dry_run=true (the default) only COUNTS, changing nothing;
    the admin page always shows this preview before the real cleanup.
    """
    cutoff = utc_now() - timedelta(days=payload.older_than_days)
    # Which applications: Rejected, received before the cutoff, file still there.
    which = (
        (Application.status == "Rejected")
        & (Application.created_at < cutoff)
        & Application.resume_removed_at.is_(None)
    )
    count, size = db.execute(
        select(func.count(Application.id), func.coalesce(func.sum(Application.resume_size), 0)).where(which)
    ).one()

    if not payload.dry_run and count:
        # One UPDATE for all of them: empty the file, remember when.
        db.execute(
            update(Application)
            .where(which)
            .values(resume_data=b"", resume_size=0, resume_removed_at=utc_now())
            .execution_options(synchronize_session=False)
        )
        db.commit()
        logger.info("Storage cleanup by main admin: %s resumes removed (%s bytes)", count, size)

    return CleanupResult(dry_run=payload.dry_run, resumes=int(count), bytes_freed=int(size))

