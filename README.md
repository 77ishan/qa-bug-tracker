# QA Bug Report Dashboard

A self-hosted web dashboard that lets QA engineers compose, save, and submit
bug reports directly into a team's Jira Cloud project. Drafts live locally
(SQLite) until they're ready; on submit, the dashboard creates a Jira issue
of type *Bug* via the Jira REST API v3.

## What's in here

| File | Purpose |
| --- | --- |
| `server.py` | Flask backend. Proxies Jira API calls (avoids CORS), stores drafts. |
| `index.html` | Single-page dashboard UI: Compose, Drafts, Tracker, Settings. |
| `requirements.txt` | Python dependencies. |
| `config.example.json` | Template for your Jira credentials. |
| `drafts.db` | Auto-created SQLite file with your saved drafts. |

## Setup

1. **Get a Jira API token.** Sign in to <https://id.atlassian.com/manage-profile/security/api-tokens>
   and create one. Copy it; you won't be able to view it again.

2. **Install dependencies.**

   ```bash
   cd qa-bug-dashboard
   pip install -r requirements.txt
   ```

3. **Configure credentials.** Copy the example and fill in real values:

   ```bash
   cp config.example.json config.json
   ```

   Edit `config.json`:

   ```json
   {
     "jira_base_url": "https://your-team.atlassian.net",
     "jira_email": "qa@your-team.com",
     "jira_api_token": "ATATT3xFfGF0...",
     "jira_project_key": "QA"
   }
   ```

   You can also leave `config.json` empty and configure from the UI's
   *Settings* tab. The token is sent over localhost only and stored on disk
   in `config.json` — keep that file out of version control.

4. **Run.**

   ```bash
   python server.py
   ```

   Open <http://127.0.0.1:5050>. The header dot turns green when Jira auth
   succeeds.

## Workflow

**Compose tab.** Fill in the bug report. The form covers:

- Title, description, steps to reproduce, expected/actual
- Severity, priority, reproducibility (Always / Sometimes / Rare / Once),
  reproduction rate
- Test case ID linkage
- Environment, browser, OS
- Project key, assignee (loaded live from Jira), epic
- Components and labels

Click **Save draft** to keep working on it later, or **Submit to Jira** to
create the issue immediately.

**Drafts tab.** Lists every draft. Click to load it back into the form.
Once submitted, drafts show their Jira key as a link.

**Jira Tracker tab.** Live view of bugs in the configured project. Filter
by status. Hits `POST /rest/api/3/search` under the hood.

**Settings tab.** Update your Jira connection without touching `config.json`.

## How the Jira mapping works

The dashboard composes a structured Markdown-style description from the form
fields and submits it via `POST /rest/api/3/issue`:

| Form field | Jira mapping |
| --- | --- |
| Title | `summary` |
| Description, steps, expected, actual, environment, etc. | `description` (ADF document, sectioned) |
| Priority | `priority.name` |
| Severity | `labels: ["sev-<level>"]` |
| Reproducibility | `labels: ["repro-<rate>"]` |
| Test case ID | `labels: ["tc-<id>"]` |
| Components | `components: [{name}]` |
| Assignee | `assignee.accountId` |

If your project uses Jira's *Severity* custom field instead of labels, edit
`_build_description` and `create_bug` in `server.py` accordingly — the
custom field id will look like `customfield_10010`. Run
`GET /rest/api/3/field` against your instance to find it.

## API reference

The backend exposes these endpoints (all JSON):

- `GET /api/config` – read current config (token redacted)
- `POST /api/config` – update config
- `GET /api/jira/ping` – verify auth works
- `GET /api/jira/projects` – list projects
- `GET /api/jira/users?projectKey=KEY` – assignable users
- `GET /api/jira/sprints?projectKey=KEY` – active+future sprints
- `GET /api/jira/epics?projectKey=KEY` – epics in project
- `POST /api/jira/bugs` – create a bug from a form payload
- `GET /api/jira/bugs?projectKey=KEY&status=...` – list bugs
- `POST /api/jira/bugs/<key>/transition` – transition an issue (e.g. "Done")
- `GET /api/drafts` – list local drafts
- `POST /api/drafts` – upsert a draft
- `DELETE /api/drafts/<id>` – remove a draft

## Troubleshooting

**"Jira auth failed"** – double-check that `jira_email` matches the
account that generated the token, and that the base URL has no trailing
path (just `https://your-team.atlassian.net`).

**"Jira rejected the issue"** – the response body is included in the error.
Most common cause: the project requires fields the form doesn't send (e.g.
*Severity* is required as a select, not a label). Add the field to
`_build_description` / `create_bug`.

**Sprints are empty** – sprints live behind the Agile API
(`/rest/agile/1.0/board/.../sprint`). Your project must have a Scrum board
for that endpoint to return values. Kanban boards have no sprints.

**Hot-reload while developing** – Flask's debug mode is on by default in
`server.py`; edits to `index.html` reload on browser refresh. Restart the
process after editing `server.py`.

## Security notes

- `config.json` contains a Jira API token. Don't commit it. A `.gitignore`
  entry for `config.json` and `drafts.db` is recommended.
- The backend binds to `127.0.0.1` only. Don't expose it to the network
  without adding auth.
- The token has the same permissions as your Jira account — issues created
  by the dashboard show *you* as the reporter.
