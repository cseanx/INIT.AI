from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import MitigationProject, Report, User
from app.schemas.mitigation import (
    MitigationProjectCreate,
    MitigationProjectOut,
    MitigationProjectUpdate,
)
from app.services.hotspot_data import load_latest_snapshot
from app.services.pilot_areas import is_pilot_city, place_filter
from app.services.permissions import can_manage_mitigation_project

router = APIRouter(prefix="/mitigation", tags=["mitigation"])


def _get_project(db: Session, project_id: int) -> MitigationProject:
    project = db.scalar(
        select(MitigationProject)
        .options(
            joinedload(MitigationProject.owner),
            joinedload(MitigationProject.report),
        )
        .where(MitigationProject.id == project_id)
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Mitigation project not found.")
    return project


def _require_project_manager(project: MitigationProject, user: User) -> None:
    if can_manage_mitigation_project(user, project):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=(
            "Only the project owner or an LGU Administrator can edit or delete "
            "this tracked intervention."
        ),
    )


def _validate_location(
    db: Session,
    city: str,
    barangay: str,
    psgc: str | None,
) -> tuple[str, str]:
    """Resolve a barangay against the city's real snapshot."""
    if not is_pilot_city(city):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tracked interventions are limited to supported pilot LGUs with a real snapshot.",
        )
    payload = load_latest_snapshot(db, city)
    rows = (payload or {}).get("barangays") or []
    row = None
    if psgc:
        row = next((item for item in rows if str(item.get("psgc")) == str(psgc)), None)
    if row is None:
        target = barangay.strip().casefold()
        row = next(
            (
                item
                for item in rows
                if str(item.get("name") or "").strip().casefold() == target
            ),
            None,
        )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Barangay {barangay!r} is not part of the {city} snapshot.",
        )
    resolved_psgc = str(row.get("psgc") or "")
    if psgc and resolved_psgc != str(psgc):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Barangay name and PSGC do not match this city snapshot.",
        )
    return str(row.get("name") or barangay), resolved_psgc


def _validate_report(
    db: Session, report_id: int | None, city: str
) -> Report | None:
    if report_id is None:
        return None
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Linked report not found.",
        )
    if (report.city or "").strip().casefold() != city.strip().casefold():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Linked report must cover the same city as the intervention.",
        )
    return report


def _serialize(project: MitigationProject) -> MitigationProjectOut:
    report = project.report
    return MitigationProjectOut(
        id=project.id,
        title=project.title,
        city=project.city,
        barangay=project.barangay,
        psgc=project.psgc,
        category=project.category,  # type: ignore[arg-type]
        status=project.status,  # type: ignore[arg-type]
        budget_php=float(project.budget_php or 0),
        notes=project.notes or "",
        report_id=report.id if report else None,
        report_title=report.title if report else None,
        report_status=report.status if report else None,
        report_period_start=report.period_start if report else None,
        report_period_end=report.period_end if report else None,
        owner_id=project.created_by_id,
        owner_name=project.owner.name if project.owner else None,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


@router.get("/projects", response_model=list[MitigationProjectOut])
def list_projects(
    city: str | None = Query(None, max_length=120),
    report_id: int | None = Query(None, ge=1),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> list[MitigationProjectOut]:
    statement = (
        select(MitigationProject)
        .options(
            joinedload(MitigationProject.owner),
            joinedload(MitigationProject.report),
        )
        .order_by(MitigationProject.created_at.desc(), MitigationProject.id.desc())
    )
    if city:
        statement = statement.where(place_filter(MitigationProject, city))
    if report_id is not None:
        statement = statement.where(MitigationProject.report_id == report_id)
    rows = db.scalars(statement).unique().all()
    return [_serialize(project) for project in rows]


@router.post(
    "/projects",
    response_model=MitigationProjectOut,
    status_code=status.HTTP_201_CREATED,
)
def create_project(
    body: MitigationProjectCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MitigationProjectOut:
    barangay, psgc = _validate_location(db, body.city, body.barangay, body.psgc)
    _validate_report(db, body.report_id, body.city)
    now = datetime.now(timezone.utc)
    project = MitigationProject(
        title=body.title,
        city=body.city,
        barangay=barangay,
        psgc=psgc,
        category=body.category,
        status=body.status,
        budget_php=body.budget_php,
        notes=body.notes,
        report_id=body.report_id,
        created_by_id=user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return _serialize(_get_project(db, project.id))


@router.patch("/projects/{project_id}", response_model=MitigationProjectOut)
def update_project(
    project_id: int,
    body: MitigationProjectUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MitigationProjectOut:
    project = _get_project(db, project_id)
    _require_project_manager(project, user)
    data = body.model_dump(exclude_unset=True)
    if "city" in data and data["city"] is not None and data["city"] != project.city:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="City cannot be changed on a tracked intervention; create a new project instead.",
        )
    data.pop("city", None)

    if any(key in data for key in ("barangay", "psgc")):
        next_barangay = data.get("barangay", project.barangay)
        next_psgc = data.get("psgc", project.psgc)
        if next_barangay is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Barangay is required.",
            )
        resolved_name, resolved_psgc = _validate_location(
            db, project.city, next_barangay, next_psgc
        )
        data["barangay"] = resolved_name
        data["psgc"] = resolved_psgc
    if "report_id" in data:
        _validate_report(db, data["report_id"], project.city)

    for field, value in data.items():
        if value is None and field in {"title", "barangay", "category", "status", "budget_php", "notes"}:
            continue
        setattr(project, field, value)
    project.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(project)
    return _serialize(_get_project(db, project.id))


@router.delete(
    "/projects/{project_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    project = _get_project(db, project_id)
    _require_project_manager(project, user)
    db.delete(project)
    db.commit()
