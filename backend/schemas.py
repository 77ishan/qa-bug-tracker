from pydantic import BaseModel, EmailStr
from typing import Optional
from datetime import datetime


# ── Auth ─────────────────────────────────────────────────────────────────────

class UserRegister(BaseModel):
    email: EmailStr
    name: str
    password: str
    role: str = "qa"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserOut


# ── Bug ──────────────────────────────────────────────────────────────────────

class BugCreate(BaseModel):
    project_id: Optional[int] = None
    title: str
    description: str = ""
    steps_to_reproduce: str = ""
    expected_behavior: str = ""
    actual_behavior: str = ""
    environment: str = "staging"
    severity: str = "medium"
    priority: str = "p3"
    assignee_id: Optional[int] = None
    jira_requirement_key: Optional[str] = None
    jira_requirement_summary: Optional[str] = None


class BugUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    steps_to_reproduce: Optional[str] = None
    expected_behavior: Optional[str] = None
    actual_behavior: Optional[str] = None
    environment: Optional[str] = None
    severity: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    assignee_id: Optional[int] = None
    jira_requirement_key: Optional[str] = None
    jira_requirement_summary: Optional[str] = None


class BugOut(BaseModel):
    id: int
    project_id: Optional[int] = None
    title: str
    description: str
    steps_to_reproduce: str
    expected_behavior: str
    actual_behavior: str
    environment: str
    severity: str
    priority: str
    status: str
    reporter: UserOut
    assignee: Optional[UserOut] = None
    jira_requirement_key: Optional[str] = None
    jira_requirement_summary: Optional[str] = None
    jira_issue_key: Optional[str] = None
    jira_status: Optional[str] = None
    jira_url: Optional[str] = None
    jira_synced_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Projects ─────────────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str
    description: str = ""
    color: str = "#4361ee"


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    color: Optional[str] = None


class ProjectOut(BaseModel):
    id: int
    name: str
    description: str
    color: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Test Cases ───────────────────────────────────────────────────────────────

class TestCaseCreate(BaseModel):
    project_id: Optional[int] = None
    title: str = ""
    description: str = ""
    scenario: str = ""
    preconditions: str = ""
    steps: str = ""
    test_data: str = ""
    expected_result: str = ""
    actual_result: str = ""
    status: str = "draft"
    priority: str = "p3"
    remarks: str = ""
    jira_ticket_key: Optional[str] = None
    jira_ticket_summary: Optional[str] = None
    jira_ticket_url: Optional[str] = None


class TestCaseUpdate(BaseModel):
    project_id: Optional[int] = None
    title: Optional[str] = None
    description: Optional[str] = None
    scenario: Optional[str] = None
    preconditions: Optional[str] = None
    steps: Optional[str] = None
    test_data: Optional[str] = None
    expected_result: Optional[str] = None
    actual_result: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    remarks: Optional[str] = None
    jira_ticket_key: Optional[str] = None
    jira_ticket_summary: Optional[str] = None
    jira_ticket_url: Optional[str] = None


class TestCaseOut(BaseModel):
    id: int
    project_id: Optional[int] = None
    title: str
    description: str
    scenario: str
    preconditions: str
    steps: str
    test_data: str
    expected_result: str
    actual_result: str
    status: str
    priority: str
    remarks: str
    jira_ticket_key: Optional[str] = None
    jira_ticket_summary: Optional[str] = None
    jira_ticket_url: Optional[str] = None
    reporter: UserOut
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Password Reset ────────────────────────────────────────────────────────────

class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


# ── Jira Config ───────────────────────────────────────────────────────────────

class JiraConfigCreate(BaseModel):
    domain: str
    email: str
    api_token: str
    project_key: str
    issue_type: str = "Bug"


class JiraConfigOut(BaseModel):
    id: int
    domain: str
    email: str
    project_key: str
    issue_type: str
    is_active: bool

    model_config = {"from_attributes": True}


class JiraSyncResult(BaseModel):
    bug_id: int
    jira_issue_key: Optional[str]
    jira_status: Optional[str]
    jira_url: Optional[str]
    success: bool
    error: Optional[str] = None
