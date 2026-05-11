"""Jira Cloud REST API v3 client."""
import httpx
from base64 import b64encode
from typing import Optional
from models import JiraConfig


def _auth_header(config: JiraConfig) -> str:
    token = b64encode(f"{config.email}:{config.api_token}".encode()).decode()
    return f"Basic {token}"


def _base_url(config: JiraConfig) -> str:
    domain = config.domain.rstrip("/")
    if not domain.startswith("http"):
        domain = f"https://{domain}"
    return f"{domain}/rest/api/3"


def _text_to_adf(text: str) -> dict:
    """Convert plain text to Atlassian Document Format."""
    paragraphs = [p.strip() for p in text.strip().split("\n") if p.strip()]
    if not paragraphs:
        paragraphs = [" "]
    return {
        "type": "doc",
        "version": 1,
        "content": [
            {
                "type": "paragraph",
                "content": [{"type": "text", "text": p}],
            }
            for p in paragraphs
        ],
    }


def _build_description(bug) -> dict:
    sections = []

    def add_section(heading: str, content: str):
        if content and content.strip():
            sections.append({"type": "heading", "attrs": {"level": 3}, "content": [{"type": "text", "text": heading}]})
            for line in content.strip().split("\n"):
                if line.strip():
                    sections.append({"type": "paragraph", "content": [{"type": "text", "text": line}]})

    add_section("Description", bug.description)
    add_section("Steps to Reproduce", bug.steps_to_reproduce)
    add_section("Expected Behavior", bug.expected_behavior)
    add_section("Actual Behavior", bug.actual_behavior)

    if not sections:
        sections.append({"type": "paragraph", "content": [{"type": "text", "text": "No description provided."}]})

    return {"type": "doc", "version": 1, "content": sections}


def _priority_map(priority: str) -> str:
    return {"p1": "Highest", "p2": "High", "p3": "Medium", "p4": "Low"}.get(priority, "Medium")


async def create_jira_issue(config: JiraConfig, bug) -> dict:
    """Create a Jira issue for a bug. Returns the created issue data."""
    payload = {
        "fields": {
            "project": {"key": config.project_key},
            "summary": f"[{bug.severity.upper()}] {bug.title}",
            "description": _build_description(bug),
            "issuetype": {"name": config.issue_type},
            "priority": {"name": _priority_map(bug.priority)},
            "labels": [f"env-{bug.environment}", f"severity-{bug.severity}"],
        }
    }

    async with httpx.AsyncClient() as client:
        resp = await client.post(
            f"{_base_url(config)}/issue",
            json=payload,
            headers={
                "Authorization": _auth_header(config),
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            timeout=15,
        )
        resp.raise_for_status()
        return resp.json()


async def get_jira_issue(config: JiraConfig, issue_key: str) -> dict:
    """Fetch a Jira issue by key."""
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"{_base_url(config)}/issue/{issue_key}",
            headers={
                "Authorization": _auth_header(config),
                "Accept": "application/json",
            },
            timeout=15,
        )
        resp.raise_for_status()
        return resp.json()


async def update_jira_issue(config: JiraConfig, issue_key: str, bug) -> None:
    """Push local bug changes back to Jira."""
    payload = {
        "fields": {
            "summary": f"[{bug.severity.upper()}] {bug.title}",
            "description": _build_description(bug),
            "priority": {"name": _priority_map(bug.priority)},
        }
    }
    async with httpx.AsyncClient() as client:
        resp = await client.put(
            f"{_base_url(config)}/issue/{issue_key}",
            json=payload,
            headers={
                "Authorization": _auth_header(config),
                "Content-Type": "application/json",
            },
            timeout=15,
        )
        resp.raise_for_status()


async def list_jira_projects(config: JiraConfig) -> list:
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"{_base_url(config)}/project",
            headers={
                "Authorization": _auth_header(config),
                "Accept": "application/json",
            },
            timeout=15,
        )
        resp.raise_for_status()
        return resp.json()


async def search_requirements(config: JiraConfig, query: str, project_key: str = "") -> list:
    """Search Jira for Stories, Epics, and Tasks to link as requirements."""
    jql_parts = ['issuetype in (Story, Epic, Task, "User Story", Requirement)']
    if project_key:
        jql_parts.append(f"project = {project_key}")
    if query.strip():
        escaped = query.replace('"', '\\"')
        jql_parts.append(f'(summary ~ "{escaped}*" OR key = "{escaped}")')
    jql = " AND ".join(jql_parts) + " ORDER BY updated DESC"

    params = {
        "jql": jql,
        "fields": "summary,status,issuetype,priority",
        "maxResults": 15,
    }
    async with httpx.AsyncClient() as client:
        resp = await client.get(
            f"{_base_url(config)}/search",
            params=params,
            headers={
                "Authorization": _auth_header(config),
                "Accept": "application/json",
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        return [
            {
                "key": issue["key"],
                "summary": issue["fields"]["summary"],
                "status": issue["fields"].get("status", {}).get("name", ""),
                "type": issue["fields"].get("issuetype", {}).get("name", ""),
                "url": f"https://{config.domain}/browse/{issue['key']}",
            }
            for issue in data.get("issues", [])
        ]


async def test_jira_connection(config: JiraConfig) -> bool:
    """Return True if credentials are valid."""
    try:
        await list_jira_projects(config)
        return True
    except Exception:
        return False
