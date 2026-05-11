"""
QA Bug Report Dashboard - Flask backend.

Proxies Jira Cloud REST API v3 calls so the browser frontend doesn't have
to deal with CORS or expose the API token. Also stores local drafts on
disk so QA can save in-progress reports before pushing to Jira.

Run:
    pip install -r requirements.txt
    cp config.example.json config.json   # then fill in your Jira creds
    python server.py
    # open http://127.0.0.1:5050

Auth: Jira Cloud uses Basic Auth with email + API token.
Get a token at: https://id.atlassian.com/manage-profile/security/api-tokens
"""

from __future__ import annotations

import base64
import json
import os
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Any

import requests
from flask import Flask, jsonify, request, send_from_directory

ROOT = Path(__file__).resolve().parent
CONFIG_PATH = ROOT / "config.json"
DB_PATH = ROOT / "drafts.db"

app = Flask(__name__, static_folder=str(ROOT), static_url_path="")


# ---------- Config ----------------------------------------------------------

def load_config() -> dict[str, Any]:
    """Load Jira credentials from config.json (or env vars as fallback)."""
    if CONFIG_PATH.exists():
        with CONFIG_PATH.open() as f:
            return json.load(f)
    return {
        "jira_base_url": os.environ.get("JIRA_BASE_URL", ""),
        "jira_email": os.environ.get("JIRA_EMAIL", ""),
        "jira_api_token": os.environ.get("JIRA_API_TOKEN", ""),
        "jira_project_key": os.environ.get("JIRA_PROJECT_KEY", ""),
    }


def save_config(cfg: dict[str, Any]) -> None:
    with CONFIG_PATH.open("w") as f:
        json.dump(cfg, f, indent=2)


def jira_auth_header(cfg: dict[str, Any]) -> dict[str, str]:
    raw = f"{cfg['jira_email']}:{cfg['jira_api_token']}"
    token = base64.b64encode(raw.encode()).decode()
    return {
        "Authorization": f"Basic {token}",
        "Accept": "application/json",
        "Content-Type": "application/json",
    }


def jira_request(method: str, path: str, **kwargs) -> requests.Response:
    cfg = load_config()
    if not (cfg.get("jira_base_url") and cfg.get("jira_email") and cfg.get("jira_api_token")):
        raise RuntimeError("Jira not configured. POST credentials to /api/config first.")
    url = cfg["jira_base_url"].rstrip("/") + path
    headers = jira_auth_header(cfg)
    headers.update(kwargs.pop("headers", {}))
    return requests.request(method, url, headers=headers, timeout=30, **kwargs)


# ---------- Drafts DB -------------------------------------------------------

def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS drafts (
                id TEXT PRIMARY KEY,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                payload TEXT NOT NULL,
                jira_key TEXT,
                jira_url TEXT,
                status TEXT NOT NULL DEFAULT 'draft'
            )
            """
        )
        conn.commit()


# ---------- Static frontend -------------------------------------------------

@app.route("/")
def root():
    return send_from_directory(str(ROOT), "index.html")


# ---------- Config endpoints ------------------------------------------------

@app.get("/api/config")
def get_config():
    cfg = load_config()
    return jsonify(
        {
            "jira_base_url": cfg.get("jira_base_url", ""),
            "jira_email": cfg.get("jira_email", ""),
            "jira_project_key": cfg.get("jira_project_key", ""),
            "configured": bool(
                cfg.get("jira_base_url")
                and cfg.get("jira_email")
                and cfg.get("jira_api_token")
            ),
        }
    )


@app.post("/api/config")
def set_config():
    data = request.get_json(force=True)
    cfg = load_config()
    for key in ("jira_base_url", "jira_email", "jira_api_token", "jira_project_key"):
        if data.get(key) is not None and data.get(key) != "":
            cfg[key] = data[key]
    save_config(cfg)
    return jsonify({"ok": True})


@app.get("/api/jira/ping")
def jira_ping():
    try:
        r = jira_request("GET", "/rest/api/3/myself")
        if r.ok:
            data = r.json()
            return jsonify(
                {
                    "ok": True,
                    "displayName": data.get("displayName"),
                    "accountId": data.get("accountId"),
                }
            )
        return jsonify({"ok": False, "status": r.status_code, "error": r.text[:500]}), 400
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 400


# ---------- Drafts ----------------------------------------------------------

@app.get("/api/drafts")
def list_drafts():
    with db() as conn:
        rows = conn.execute(
            "SELECT id, created_at, updated_at, payload, jira_key, jira_url, status "
            "FROM drafts ORDER BY updated_at DESC"
        ).fetchall()
    out = []
    for r in rows:
        item = dict(r)
        item["payload"] = json.loads(item["payload"])
        out.append(item)
    return jsonify(out)


@app.post("/api/drafts")
def save_draft():
    data = request.get_json(force=True)
    draft_id = data.get("id") or uuid.uuid4().hex
    now = int(time.time())
    payload = json.dumps(data.get("payload") or {})
    with db() as conn:
        existing = conn.execute("SELECT id FROM drafts WHERE id = ?", (draft_id,)).fetchone()
        if existing:
            conn.execute(
                "UPDATE drafts SET updated_at = ?, payload = ? WHERE id = ?",
                (now, payload, draft_id),
            )
        else:
            conn.execute(
                "INSERT INTO drafts (id, created_at, updated_at, payload, status) "
                "VALUES (?, ?, ?, ?, 'draft')",
                (draft_id, now, now, payload),
            )
        conn.commit()
    return jsonify({"id": draft_id, "ok": True})


@app.delete("/api/drafts/<draft_id>")
def delete_draft(draft_id: str):
    with db() as conn:
        conn.execute("DELETE FROM drafts WHERE id = ?", (draft_id,))
        conn.commit()
    return jsonify({"ok": True})


# ---------- Jira: project metadata -----------------------------------------

@app.get("/api/jira/projects")
def jira_projects():
    r = jira_request("GET", "/rest/api/3/project/search?maxResults=50")
    return (jsonify(r.json()), r.status_code)


@app.get("/api/jira/issuetypes")
def jira_issue_types():
    cfg = load_config()
    project_key = request.args.get("projectKey") or cfg.get("jira_project_key")
    if not project_key:
        return jsonify({"error": "projectKey required"}), 400
    r = jira_request(
        "GET",
        f"/rest/api/3/issue/createmeta?projectKeys={project_key}&expand=projects.issuetypes.fields",
    )
    return (jsonify(r.json()), r.status_code)


@app.get("/api/jira/users")
def jira_users():
    """Search assignable users on a project."""
    cfg = load_config()
    project_key = request.args.get("projectKey") or cfg.get("jira_project_key")
    query = request.args.get("query", "")
    r = jira_request(
        "GET",
        f"/rest/api/3/user/assignable/search?project={project_key}&query={query}&maxResults=20",
    )
    return (jsonify(r.json()), r.status_code)


@app.get("/api/jira/sprints")
def jira_sprints():
    """List active+future sprints for the configured board.

    Pass ?boardId=N to scope to a specific board. Otherwise we'll list boards
    for the project and return sprints on the first scrum board.
    """
    cfg = load_config()
    project_key = request.args.get("projectKey") or cfg.get("jira_project_key")
    board_id = request.args.get("boardId")
    if not board_id:
        boards = jira_request("GET", f"/rest/agile/1.0/board?projectKeyOrId={project_key}").json()
        scrum = next(
            (b for b in boards.get("values", []) if b.get("type") == "scrum"),
            None,
        )
        if not scrum:
            return jsonify({"values": []})
        board_id = scrum["id"]
    r = jira_request(
        "GET",
        f"/rest/agile/1.0/board/{board_id}/sprint?state=active,future",
    )
    return (jsonify(r.json()), r.status_code)


@app.get("/api/jira/epics")
def jira_epics():
    cfg = load_config()
    project_key = request.args.get("projectKey") or cfg.get("jira_project_key")
    jql = f'project = "{project_key}" AND issuetype = Epic ORDER BY created DESC'
    r = jira_request(
        "POST",
        "/rest/api/3/search",
        json={"jql": jql, "fields": ["summary", "status"], "maxResults": 50},
    )
    return (jsonify(r.json()), r.status_code)


# ---------- Jira: bugs ------------------------------------------------------

def _adf_doc(text: str) -> dict[str, Any]:
    """Wrap plain text in Atlassian Document Format (ADF) used by API v3."""
    paragraphs = []
    for line in (text or "").split("\n"):
        if line.strip() == "":
            paragraphs.append({"type": "paragraph", "content": []})
        else:
            paragraphs.append(
                {"type": "paragraph", "content": [{"type": "text", "text": line}]}
            )
    return {"type": "doc", "version": 1, "content": paragraphs or [{"type": "paragraph", "content": []}]}


def _build_description(p: dict[str, Any]) -> dict[str, Any]:
    """Compose a structured bug-report body from form fields."""
    parts = []
    if p.get("description"):
        parts.append(f"## Description\n{p['description']}\n")
    if p.get("steps"):
        parts.append(f"## Steps to Reproduce\n{p['steps']}\n")
    if p.get("expected"):
        parts.append(f"## Expected Result\n{p['expected']}\n")
    if p.get("actual"):
        parts.append(f"## Actual Result\n{p['actual']}\n")
    if p.get("environment"):
        parts.append(f"## Environment\n{p['environment']}\n")
    if p.get("browser") or p.get("os"):
        parts.append(f"## Browser / OS\n{p.get('browser','')} / {p.get('os','')}\n")
    if p.get("reproducibility"):
        rate = f" (rate: {p.get('repro_rate')}%)" if p.get("repro_rate") else ""
        parts.append(f"## Reproducibility\n{p['reproducibility']}{rate}\n")
    if p.get("test_case_id"):
        parts.append(f"## Test Case\n{p['test_case_id']}\n")
    if p.get("notes"):
        parts.append(f"## Notes\n{p['notes']}\n")
    return _adf_doc("\n".join(parts).strip())


@app.post("/api/jira/bugs")
def create_bug():
    """Create a Jira issue (issue type: Bug) from a draft payload."""
    cfg = load_config()
    payload = request.get_json(force=True)
    project_key = payload.get("project_key") or cfg.get("jira_project_key")
    if not project_key:
        return jsonify({"error": "project_key required"}), 400

    fields: dict[str, Any] = {
        "project": {"key": project_key},
        "summary": payload.get("title") or "Untitled bug",
        "description": _build_description(payload),
        "issuetype": {"name": "Bug"},
    }

    # Priority maps to Jira's priority names
    if payload.get("priority"):
        fields["priority"] = {"name": payload["priority"]}

    # Labels: severity + reproducibility + test case + free-form labels
    labels: list[str] = []
    if payload.get("severity"):
        labels.append(f"sev-{payload['severity'].lower()}")
    if payload.get("reproducibility"):
        labels.append(f"repro-{payload['reproducibility'].lower().replace(' ', '-')}")
    if payload.get("test_case_id"):
        labels.append(f"tc-{payload['test_case_id']}")
    for lbl in (payload.get("labels") or []):
        if lbl:
            labels.append(str(lbl).strip().replace(" ", "-"))
    if labels:
        fields["labels"] = labels

    if payload.get("assignee_account_id"):
        fields["assignee"] = {"accountId": payload["assignee_account_id"]}
    if payload.get("components"):
        fields["components"] = [{"name": c} for c in payload["components"] if c]

    r = jira_request("POST", "/rest/api/3/issue", json={"fields": fields})
    if not r.ok:
        return jsonify({"error": "Jira rejected the issue", "status": r.status_code, "detail": r.text}), 400
    issue = r.json()
    issue_key = issue.get("key")
    issue_url = f"{cfg['jira_base_url'].rstrip('/')}/browse/{issue_key}"

    # Mark draft as submitted (if a draft id was passed)
    draft_id = payload.get("draft_id")
    if draft_id:
        now = int(time.time())
        with db() as conn:
            conn.execute(
                "UPDATE drafts SET status = 'submitted', jira_key = ?, jira_url = ?, updated_at = ? "
                "WHERE id = ?",
                (issue_key, issue_url, now, draft_id),
            )
            conn.commit()

    return jsonify({"key": issue_key, "url": issue_url})


@app.get("/api/jira/bugs")
def list_bugs():
    """Search recent bugs in the configured project."""
    cfg = load_config()
    project_key = request.args.get("projectKey") or cfg.get("jira_project_key")
    status_filter = request.args.get("status")
    jql = f'project = "{project_key}" AND issuetype = Bug'
    if status_filter:
        jql += f' AND status = "{status_filter}"'
    jql += " ORDER BY updated DESC"
    body = {
        "jql": jql,
        "fields": [
            "summary", "status", "priority", "assignee", "reporter",
            "created", "updated", "labels", "components",
        ],
        "maxResults": 100,
    }
    r = jira_request("POST", "/rest/api/3/search", json=body)
    return (jsonify(r.json()), r.status_code)


@app.post("/api/jira/bugs/<issue_key>/transition")
def transition_bug(issue_key: str):
    transitions = jira_request("GET", f"/rest/api/3/issue/{issue_key}/transitions").json()
    target = (request.get_json(force=True) or {}).get("name", "").lower()
    match = next(
        (t for t in transitions.get("transitions", []) if t["name"].lower() == target),
        None,
    )
    if not match:
        return jsonify({"error": "no matching transition", "available": [t["name"] for t in transitions.get("transitions", [])]}), 400
    r = jira_request(
        "POST",
        f"/rest/api/3/issue/{issue_key}/transitions",
        json={"transition": {"id": match["id"]}},
    )
    return (jsonify({"ok": r.ok, "status": r.status_code}), 200 if r.ok else 400)


# ---------- Main ------------------------------------------------------------

if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", "5050"))
    print(f"\n  QA Bug Dashboard running at http://127.0.0.1:{port}\n")
    app.run(host="127.0.0.1", port=port, debug=True)
