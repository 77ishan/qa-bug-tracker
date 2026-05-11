import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { deleteBug, fetchBug, syncBugWithJira, updateBug } from "../api";
import { Bug, User } from "../types";
import Badge from "../components/Badge";

interface Props { user: User; }

const STATUS_OPTIONS = ["open", "in_progress", "fixed", "resolved", "closed"] as const;

export default function BugDetail({ user }: Props) {
  const { id } = useParams();
  const nav = useNavigate();
  const [bug, setBug] = useState<Bug | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetchBug(Number(id))
      .then(setBug)
      .finally(() => setLoading(false));
  }, [id]);

  async function changeStatus(status: string) {
    if (!bug) return;
    const updated = await updateBug(bug.id, { status });
    setBug(updated);
  }

  async function handleSync() {
    if (!bug) return;
    setSyncing(true);
    setSyncMsg(null);
    try {
      const result = await syncBugWithJira(bug.id);
      if (result.success) {
        setSyncMsg({ ok: true, text: `Synced! Jira status: ${result.jira_status}` });
        const updated = await fetchBug(bug.id);
        setBug(updated);
      } else {
        setSyncMsg({ ok: false, text: result.error ?? "Sync failed" });
      }
    } catch (e: unknown) {
      setSyncMsg({ ok: false, text: e instanceof Error ? e.message : "Sync failed" });
    } finally {
      setSyncing(false);
    }
  }

  async function handleDelete() {
    if (!bug) return;
    if (!confirm(`Delete bug #${bug.id}? This cannot be undone.`)) return;
    await deleteBug(bug.id);
    nav("/");
  }

  if (loading) return <div className="spinner">Loading…</div>;
  if (!bug) return <div className="spinner">Bug not found.</div>;

  const isReporter = user.id === bug.reporter.id;
  const canEdit = isReporter || user.role === "admin";

  return (
    <>
      <div className="page-header">
        <div>
          <button className="back-link" onClick={() => bug.project_id ? nav(`/projects/${bug.project_id}`) : nav("/")}>← Back</button>
          <h1 style={{ fontSize: 17 }}>{bug.title}</h1>
        </div>
        <div className="actions-row">
          {canEdit && (
            <Link to={`/bugs/${bug.id}/edit`} className="btn btn-ghost">Edit</Link>
          )}
          {user.role === "admin" && (
            <button className="btn btn-danger" onClick={handleDelete}>Delete</button>
          )}
        </div>
      </div>
      <div className="page-body">
        {syncMsg && (
          <div className={`alert ${syncMsg.ok ? "alert-success" : "alert-error"}`} style={{ marginBottom: 20 }}>
            {syncMsg.text}
          </div>
        )}

        <div className="detail-grid">
          <div className="detail-main">
            {bug.description && (
              <div className="section card" style={{ padding: 20, marginBottom: 16 }}>
                <h3>Description</h3>
                <p>{bug.description}</p>
              </div>
            )}
            {bug.steps_to_reproduce && (
              <div className="section card" style={{ padding: 20, marginBottom: 16 }}>
                <h3>Steps to Reproduce</h3>
                <p>{bug.steps_to_reproduce}</p>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
              {bug.expected_behavior && (
                <div className="section card" style={{ padding: 20 }}>
                  <h3>Expected</h3>
                  <p>{bug.expected_behavior}</p>
                </div>
              )}
              {bug.actual_behavior && (
                <div className="section card" style={{ padding: 20 }}>
                  <h3>Actual</h3>
                  <p>{bug.actual_behavior}</p>
                </div>
              )}
            </div>
          </div>

          <div className="detail-sidebar">
            {/* Linked Requirement */}
            {bug.jira_requirement_key && (
              <div className="requirement-card">
                <div className="req-label">📋 Linked Requirement</div>
                <div className="req-title">{bug.jira_requirement_key}</div>
                <div style={{ fontSize: 13, color: "var(--text)", marginBottom: 6 }}>
                  {bug.jira_requirement_summary}
                </div>
                <a
                  href={`https://atlassian.net/browse/${bug.jira_requirement_key}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: 12, color: "#0052cc" }}
                >
                  View in Jira ↗
                </a>
              </div>
            )}

            {/* Status control */}
            <div className="sidebar-card">
              <h4>Status</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {STATUS_OPTIONS.map(s => (
                  <button
                    key={s}
                    className={`btn ${bug.status === s ? "btn-primary" : "btn-ghost"}`}
                    style={{ justifyContent: "flex-start", fontSize: 13 }}
                    onClick={() => changeStatus(s)}
                    disabled={bug.status === s}
                  >
                    <Badge value={s} type="status" />
                  </button>
                ))}
              </div>
            </div>

            {/* Meta */}
            <div className="sidebar-card">
              <h4>Details</h4>
              <div className="meta-row">
                <span className="meta-label">Severity</span>
                <Badge value={bug.severity} type="severity" />
              </div>
              <div className="meta-row">
                <span className="meta-label">Priority</span>
                <Badge value={bug.priority} type="priority" />
              </div>
              <div className="meta-row">
                <span className="meta-label">Environment</span>
                <span>{bug.environment}</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Reporter</span>
                <span>{bug.reporter.name}</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Assignee</span>
                <span>{bug.assignee?.name ?? "—"}</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Created</span>
                <span>{new Date(bug.created_at).toLocaleDateString()}</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Updated</span>
                <span>{new Date(bug.updated_at).toLocaleDateString()}</span>
              </div>
            </div>

            {/* Jira */}
            <div className="sidebar-card jira-panel">
              <h4>Jira</h4>
              {bug.jira_issue_key ? (
                <>
                  <div className="jira-key">{bug.jira_issue_key}</div>
                  {bug.jira_url && (
                    <a href={bug.jira_url} target="_blank" rel="noreferrer" className="jira-link">
                      View in Jira ↗
                    </a>
                  )}
                  <div className="meta-row" style={{ marginTop: 8 }}>
                    <span className="meta-label">Jira Status</span>
                    <span>{bug.jira_status ?? "—"}</span>
                  </div>
                  {bug.jira_synced_at && (
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                      Last synced {new Date(bug.jira_synced_at).toLocaleString()}
                    </div>
                  )}
                </>
              ) : (
                <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 10 }}>
                  Not linked to Jira yet
                </p>
              )}
              <button
                className="btn btn-success"
                style={{ width: "100%", marginTop: 12 }}
                onClick={handleSync}
                disabled={syncing}
              >
                {syncing ? "Syncing…" : bug.jira_issue_key ? "↻ Re-sync with Jira" : "Push to Jira"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
