from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String, default="qa")  # qa | admin
    created_at = Column(DateTime, default=utcnow)

    reported_bugs = relationship("Bug", back_populates="reporter", foreign_keys="Bug.reporter_id")
    assigned_bugs = relationship("Bug", back_populates="assignee", foreign_keys="Bug.assignee_id")


class Bug(Base):
    __tablename__ = "bugs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, default="")
    steps_to_reproduce = Column(Text, default="")
    expected_behavior = Column(Text, default="")
    actual_behavior = Column(Text, default="")
    environment = Column(String, default="staging")   # dev | staging | production
    severity = Column(String, default="medium")        # critical | high | medium | low
    priority = Column(String, default="p3")            # p1 | p2 | p3 | p4
    status = Column(String, default="open")            # open | in_progress | resolved | closed

    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)
    reporter_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    assignee_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    # Linked Jira requirement (story / epic / task)
    jira_requirement_key = Column(String, nullable=True)
    jira_requirement_summary = Column(String, nullable=True)

    # Jira sync fields (for the bug issue itself)
    jira_issue_key = Column(String, nullable=True)
    jira_issue_id = Column(String, nullable=True)
    jira_status = Column(String, nullable=True)
    jira_url = Column(String, nullable=True)
    jira_synced_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    reporter = relationship("User", foreign_keys=[reporter_id], back_populates="reported_bugs")
    assignee = relationship("User", foreign_keys=[assignee_id], back_populates="assigned_bugs")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    token = Column(String, unique=True, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utcnow)

    user = relationship("User")


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    description = Column(Text, default="")
    color = Column(String, default="#4361ee")
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    test_cases = relationship("TestCase", back_populates="project")


class TestCase(Base):
    __tablename__ = "test_cases"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, default="")
    preconditions = Column(Text, default="")
    steps = Column(Text, default="")
    expected_result = Column(Text, default="")
    status = Column(String, default="draft")      # draft | active | passed | failed | blocked | deprecated
    priority = Column(String, default="p3")

    scenario = Column(Text, default="")
    test_data = Column(Text, default="")
    actual_result = Column(Text, default="")
    remarks = Column(Text, default="")

    # Linked Jira ticket
    jira_ticket_key = Column(String, nullable=True)
    jira_ticket_summary = Column(String, nullable=True)
    jira_ticket_url = Column(String, nullable=True)

    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)
    reporter_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    project = relationship("Project", back_populates="test_cases")
    reporter = relationship("User", foreign_keys=[reporter_id])


class JiraConfig(Base):
    __tablename__ = "jira_config"

    id = Column(Integer, primary_key=True, index=True)
    domain = Column(String, nullable=False)       # yourcompany.atlassian.net
    email = Column(String, nullable=False)
    api_token = Column(String, nullable=False)
    project_key = Column(String, nullable=False)  # e.g. BUG
    issue_type = Column(String, default="Bug")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)
