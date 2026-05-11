from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from typing import Optional

from database import get_db
from auth import get_current_user, require_admin
import models
import schemas
import jira_client

router = APIRouter(prefix="/jira", tags=["jira"])


def _get_config(db: Session) -> models.JiraConfig:
    config = db.query(models.JiraConfig).filter(models.JiraConfig.is_active == True).first()
    if not config:
        raise HTTPException(status_code=404, detail="Jira not configured yet")
    return config


@router.get("/config", response_model=Optional[schemas.JiraConfigOut])
def get_jira_config(db: Session = Depends(get_db), _: models.User = Depends(get_current_user)):
    return db.query(models.JiraConfig).filter(models.JiraConfig.is_active == True).first()


@router.post("/config", response_model=schemas.JiraConfigOut)
async def save_jira_config(
    payload: schemas.JiraConfigCreate,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    # Test connection before saving
    temp = models.JiraConfig(**payload.model_dump())
    ok = await jira_client.test_jira_connection(temp)
    if not ok:
        raise HTTPException(
            status_code=400,
            detail="Could not connect to Jira. Check your domain, email, and API token.",
        )

    # Deactivate any existing config
    db.query(models.JiraConfig).update({"is_active": False})

    config = models.JiraConfig(**payload.model_dump(), is_active=True)
    db.add(config)
    db.commit()
    db.refresh(config)
    return config


@router.post("/test")
async def test_jira_connection(
    payload: schemas.JiraConfigCreate,
    _: models.User = Depends(require_admin),
):
    temp = models.JiraConfig(**payload.model_dump())
    ok = await jira_client.test_jira_connection(temp)
    return {"success": ok, "message": "Connection successful" if ok else "Connection failed"}


@router.get("/requirements/search")
async def search_requirements(
    q: str = Query("", description="Search term"),
    project_key: str = Query("", description="Limit to a project key"),
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    """Search Jira for Stories/Epics/Tasks to link as a requirement."""
    config = _get_config(db)
    try:
        results = await jira_client.search_requirements(config, q, project_key)
        return results
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Jira search error: {e}")


@router.get("/projects")
async def list_projects(db: Session = Depends(get_db), _: models.User = Depends(get_current_user)):
    config = _get_config(db)
    try:
        projects = await jira_client.list_jira_projects(config)
        return [{"key": p["key"], "name": p["name"]} for p in projects]
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Jira error: {e}")


@router.post("/sync-all")
async def sync_all_bugs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Pull latest status for all bugs that have a linked Jira issue."""
    config = _get_config(db)
    bugs = db.query(models.Bug).filter(models.Bug.jira_issue_key.isnot(None)).all()

    results = []
    for bug in bugs:
        try:
            issue_data = await jira_client.get_jira_issue(config, bug.jira_issue_key)
            jira_status = issue_data.get("fields", {}).get("status", {}).get("name", "Unknown")
            bug.jira_status = jira_status
            bug.jira_synced_at = datetime.now(timezone.utc)
            results.append({"bug_id": bug.id, "jira_issue_key": bug.jira_issue_key, "jira_status": jira_status, "success": True})
        except Exception as e:
            results.append({"bug_id": bug.id, "jira_issue_key": bug.jira_issue_key, "success": False, "error": str(e)})

    db.commit()
    return {"synced": len(results), "results": results}
