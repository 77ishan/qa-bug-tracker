from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timezone

from database import get_db
from auth import get_current_user
import models
import schemas
import jira_client

router = APIRouter(prefix="/bugs", tags=["bugs"])


def _get_active_jira_config(db: Session) -> Optional[models.JiraConfig]:
    return db.query(models.JiraConfig).filter(models.JiraConfig.is_active == True).first()


@router.get("", response_model=List[schemas.BugOut])
def list_bugs(
    project_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    environment: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    reporter: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    q = db.query(models.Bug).join(models.User, models.Bug.reporter_id == models.User.id)
    if project_id is not None:
        q = q.filter(models.Bug.project_id == project_id)
    if status:
        q = q.filter(models.Bug.status == status)
    if severity:
        q = q.filter(models.Bug.severity == severity)
    if priority:
        q = q.filter(models.Bug.priority == priority)
    if environment:
        q = q.filter(models.Bug.environment == environment)
    if search:
        q = q.filter(models.Bug.title.ilike(f"%{search}%"))
    if reporter:
        q = q.filter(models.User.name.ilike(f"%{reporter}%"))
    return q.order_by(models.Bug.created_at.desc()).all()


@router.post("", response_model=schemas.BugOut, status_code=status.HTTP_201_CREATED)
def create_bug(
    payload: schemas.BugCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    bug = models.Bug(**payload.model_dump(), reporter_id=current_user.id)
    db.add(bug)
    db.commit()
    db.refresh(bug)
    return bug


@router.get("/{bug_id}", response_model=schemas.BugOut)
def get_bug(bug_id: int, db: Session = Depends(get_db), _: models.User = Depends(get_current_user)):
    bug = db.query(models.Bug).filter(models.Bug.id == bug_id).first()
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")
    return bug


@router.put("/{bug_id}", response_model=schemas.BugOut)
def update_bug(
    bug_id: int,
    payload: schemas.BugUpdate,
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    bug = db.query(models.Bug).filter(models.Bug.id == bug_id).first()
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")

    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(bug, field, value)
    bug.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(bug)
    return bug


@router.delete("/{bug_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_bug(bug_id: int, db: Session = Depends(get_db), _: models.User = Depends(get_current_user)):
    bug = db.query(models.Bug).filter(models.Bug.id == bug_id).first()
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")
    db.delete(bug)
    db.commit()


@router.post("/{bug_id}/sync", response_model=schemas.JiraSyncResult)
async def sync_bug_with_jira(
    bug_id: int,
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    bug = db.query(models.Bug).filter(models.Bug.id == bug_id).first()
    if not bug:
        raise HTTPException(status_code=404, detail="Bug not found")

    config = _get_active_jira_config(db)
    if not config:
        raise HTTPException(status_code=400, detail="Jira is not configured. Go to Settings to connect Jira.")

    try:
        if bug.jira_issue_key:
            # Push local updates to Jira, then pull latest status
            await jira_client.update_jira_issue(config, bug.jira_issue_key, bug)
            issue_data = await jira_client.get_jira_issue(config, bug.jira_issue_key)
        else:
            # Create new Jira issue
            issue_data = await jira_client.create_jira_issue(config, bug)
            bug.jira_issue_key = issue_data["key"]
            bug.jira_issue_id = issue_data["id"]
            bug.jira_url = f"https://{config.domain}/browse/{issue_data['key']}"

        jira_status = issue_data.get("fields", {}).get("status", {}).get("name", "Unknown")
        bug.jira_status = jira_status
        bug.jira_synced_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(bug)

        return schemas.JiraSyncResult(
            bug_id=bug.id,
            jira_issue_key=bug.jira_issue_key,
            jira_status=bug.jira_status,
            jira_url=bug.jira_url,
            success=True,
        )
    except Exception as e:
        return schemas.JiraSyncResult(
            bug_id=bug.id,
            jira_issue_key=bug.jira_issue_key,
            jira_status=bug.jira_status,
            jira_url=bug.jira_url,
            success=False,
            error=str(e),
        )
