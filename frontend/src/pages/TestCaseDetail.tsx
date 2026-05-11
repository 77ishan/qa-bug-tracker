import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { TestCase } from "../types";
import { fetchTestCase, deleteTestCase, updateTestCase } from "../api";
import Badge from "../components/Badge";
import { User } from "../types";

interface Props {
  user: User;
}

const STATUS_ORDER = ["draft", "active", "passed", "failed", "blocked", "deprecated"] as const;

export default function TestCaseDetail({ user }: Props) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tc, setTc] = useState<TestCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchTestCase(Number(id))
      .then(setTc)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleDelete = async () => {
    if (!confirm("Delete this test case?")) return;
    await deleteTestCase(Number(id));
    navigate("/testcases");
  };

  const setStatus = async (status: string) => {
    const updated = await updateTestCase(Number(id), { status: status as TestCase["status"] });
    setTc(updated);
  };

  if (loading) return <div className="spinner"><span>Loading…</span></div>;
  if (error) return <div className="alert-error">{error}</div>;
  if (!tc) return null;

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }}>
      <div className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button className="btn-link" onClick={() => navigate("/testcases")}>← Test Cases</button>
          <span style={{ color: "var(--text-muted)" }}>TC-{tc.id}</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn-secondary" onClick={() => navigate(`/testcases/${id}/edit`)}>Edit</button>
          <button className="btn-danger" onClick={handleDelete}>Delete</button>
        </div>
      </div>

      <div className="card" style={{ padding: 24 }}>
        {/* Title & badges */}
        <div style={{ marginBottom: 16 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>{tc.title}</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <Badge value={tc.status} type="status" />
            <Badge value={tc.priority} type="priority" />
            {tc.jira_ticket_key && (
              <a
                href={tc.jira_ticket_url ?? "#"}
                target="_blank"
                rel="noreferrer"
                className="jira-chip"
              >
                🔗 {tc.jira_ticket_key}
                {tc.jira_ticket_summary && ` – ${tc.jira_ticket_summary}`}
              </a>
            )}
          </div>
        </div>

        {/* Quick status change */}
        <div className="tc-status-bar">
          <span style={{ fontSize: 12, color: "var(--text-muted)", marginRight: 8 }}>Set status:</span>
          {STATUS_ORDER.map(s => (
            <button
              key={s}
              className={`tc-status-btn${tc.status === s ? " tc-status-btn-active" : ""}`}
              onClick={() => setStatus(s)}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>

        <hr className="divider" />

        {/* Fields */}
        <div className="tc-detail-grid">
          {tc.description && (
            <div className="tc-field">
              <div className="tc-field-label">Description</div>
              <div className="tc-field-value">{tc.description}</div>
            </div>
          )}
          {tc.preconditions && (
            <div className="tc-field">
              <div className="tc-field-label">Preconditions</div>
              <div className="tc-field-value">{tc.preconditions}</div>
            </div>
          )}
          {tc.steps && (
            <div className="tc-field">
              <div className="tc-field-label">Steps to Execute</div>
              <pre className="tc-steps">{tc.steps}</pre>
            </div>
          )}
          {tc.expected_result && (
            <div className="tc-field">
              <div className="tc-field-label">Expected Result</div>
              <div className="tc-field-value">{tc.expected_result}</div>
            </div>
          )}
        </div>

        <hr className="divider" />

        {/* Meta */}
        <div className="tc-meta">
          <span>Reporter: <strong>{tc.reporter.name}</strong></span>
          <span>Created: {new Date(tc.created_at).toLocaleString()}</span>
          <span>Updated: {new Date(tc.updated_at).toLocaleString()}</span>
        </div>
      </div>
    </div>
  );
}
