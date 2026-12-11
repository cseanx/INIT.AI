from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import MitigationProject, User
from app.schemas.mitigation import (
    MitigationProjectCreate,
    MitigationProjectOut,
    MitigationProjectUpdate,
)

router = APIRouter(prefix="/mitigation", tags=["mitigation"])


def _get_project(db: Session, project_id: int) -> MitigationProject:
    project = db.scalar(
        select(MitigationProject)
        .options(joinedload(MitigationProject.barangay))
        .where(MitigationProject.id == project_id)
    )
    if project is None:
        raise HTTPException(status_code=404, detail="Mitigation project not found")
    return project


def _can_edit(project: MitigationProject, user: User) -> bool:
    if project.created_by_id is None:
        return True
    return project.created_by_id == user.id or user.role == "LGU Administrator"


def _apply_body(project: MitigationProject, data: dict) -> None:
    barangay_name = data.pop("barangay_name", None)
    if barangay_name is not None:
        project.barangay_label = barangay_name
    for field, value in data.items():
        setattr(project, field, value)


@router.get("", response_model=list[MitigationProjectOut])
def list_mitigation_projects(
    city: str = Query("Quezon City", min_length=1, max_length=120),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[MitigationProject]:
    # Only user-created projects are served. Legacy seeded rows have no
    # creator; they are not presented as real LGU projects.
    statement = (
        select(MitigationProject)
        .options(joinedload(MitigationProject.barangay))
        .where(
            MitigationProject.city == city,
            MitigationProject.created_by_id.is_not(None),
        )
        .order_by(MitigationProject.updated_at.desc())
        .limit(limit)
    )
    return list(db.scalars(statement).all())


@router.post(
    "",
    response_model=MitigationProjectOut,
    status_code=status.HTTP_201_CREATED,
)
def create_mitigation_project(
    body: MitigationProjectCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MitigationProject:
    data = body.model_dump()
    project = MitigationProject(created_by_id=user.id)
    _apply_body(project, data)
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.put("/{project_id}", response_model=MitigationProjectOut)
def update_mitigation_project(
    project_id: int,
    body: MitigationProjectUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MitigationProject:
    project = _get_project(db, project_id)
    if not _can_edit(project, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the project creator or an LGU Administrator can edit this project.",
        )
    _apply_body(project, body.model_dump(exclude_unset=True))
    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_mitigation_project(
    project_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    project = _get_project(db, project_id)
    if not _can_edit(project, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the project creator or an LGU Administrator can delete this project.",
        )
    db.delete(project)
    db.commit()
