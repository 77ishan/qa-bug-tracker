from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timezone

from database import get_db
from auth import get_current_user
import models
import schemas

router = APIRouter(prefix="/testcases", tags=["testcases"])


@router.get("", response_model=List[schemas.TestCaseOut])
def list_test_cases(
    project_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    q = db.query(models.TestCase)
    if project_id is not None:
        q = q.filter(models.TestCase.project_id == project_id)
    if status:
        q = q.filter(models.TestCase.status == status)
    if priority:
        q = q.filter(models.TestCase.priority == priority)
    if search:
        q = q.filter(models.TestCase.title.ilike(f"%{search}%"))
    return q.order_by(models.TestCase.created_at.desc()).all()


@router.post("", response_model=schemas.TestCaseOut, status_code=status.HTTP_201_CREATED)
def create_test_case(
    payload: schemas.TestCaseCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    tc = models.TestCase(**payload.model_dump(), reporter_id=current_user.id)
    db.add(tc)
    db.commit()
    db.refresh(tc)
    return tc


@router.get("/{tc_id}", response_model=schemas.TestCaseOut)
def get_test_case(tc_id: int, db: Session = Depends(get_db), _: models.User = Depends(get_current_user)):
    tc = db.query(models.TestCase).filter(models.TestCase.id == tc_id).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")
    return tc


@router.put("/{tc_id}", response_model=schemas.TestCaseOut)
def update_test_case(
    tc_id: int,
    payload: schemas.TestCaseUpdate,
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    tc = db.query(models.TestCase).filter(models.TestCase.id == tc_id).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(tc, field, value)
    tc.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(tc)
    return tc


@router.delete("/{tc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test_case(tc_id: int, db: Session = Depends(get_db), _: models.User = Depends(get_current_user)):
    tc = db.query(models.TestCase).filter(models.TestCase.id == tc_id).first()
    if not tc:
        raise HTTPException(status_code=404, detail="Test case not found")
    db.delete(tc)
    db.commit()
