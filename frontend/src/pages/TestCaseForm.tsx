import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { User } from "../types";
import { createTestCase, fetchTestCase, updateTestCase, searchJiraRequirements } from "../api";

interface Props {
  user: User;
}

export default function TestCaseForm({ user }: Props) {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: "",
    description: "",
    preconditions: "",
    steps: "",
    expected_result: "",
    status: "draft",
    priority: "p3",
    jira_ticket_key: "",
    jira_ticket_summary: "",
    jira_ticket_url: "",
  });

  const [jiraSearch, setJiraSearch] = useState("");
  const [jiraResults, setJiraResults] = useState<{ key: string; summary: string; url: string }[]>([]);
  const [jiraLoading, setJiraLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isEdit) return;
    fetchTestCase(Number(id)).then(tc => {
      setForm({
        title: tc.title,
        description: tc.description,
        preconditions: tc.preconditions,
        steps: tc.steps,
        expected_result: tc.expected_result,
        status: tc.status,
        priority: tc.priority,
        jira_ticket_key: tc.jira_ticket_key ?? "",
        jira_ticket_summary: tc.jira_ticket_summary ?? "",
        jira_ticket_url: tc.jira_ticket_url ?? "",
      });
    });
  }, [id, isEdit]);

  const set = (field: string, value: string) =>
    setForm(f => ({ ...f, [field]: value }));

  const searchJira = async () => {
    if (!jiraSearch.trim()) return;
    setJiraLoading(true);
    try {
      const results = await searchJiraRequirements(jiraSearch);
      setJiraResults(results.map(r => ({ key: r.key, summary: r.summary, url: r.url })));
    } catch {
      setJiraResults([]);
    } finally {
      setJiraLoading(false);
    }
  };

  const pickJira = (item: { key: string; summary: string; url: string }) => {
    set("jira_ticket_key", item.key);
    set("jira_ticket_summary", item.summary);
    set("jira_ticket_url", item.url);
    setJiraResults([]);
    setJiraSearch("");
  };

  const clearJira = () => {
    set("jira_ticket_key", "");
    set("jira_ticket_summary", "");
    set("jira_ticket_url", "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError("Title is required"); return; }
    setSaving(true);
    setError("");
    try {
      const payload: Partial<import("../types").TestCase> = {
        ...form,
        status: form.status as import("../types").TestCase["status"],
        priority: form.priority as import("../types").TestCase["priority"],
        jira_ticket_key: form.jira_ticket_key || null,
        jira_ticket_summary: form.jira_ticket_summary || null,
        jira_ticket_url: form.jira_ticket_url || null,
      };
      if (isEdit) {
        await updateTestCase(Number(id), payload);
        navigate(`/testcases/${id}`);
      } else {
        const tc = await createTestCase(payload);
        navigate(`/testcases/${tc.id}`);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 720, margin: "0 auto" }}>
      <div className="page-header">
        <h1>{isEdit ? "Edit Test Case" : "New Test Case"}</h1>
        <button className="btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
      </div>

      {error && <div className="alert-error" style={{ marginBottom: 16 }}>{error}</div>}

      <form onSubmit={handleSubmit} className="card" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>

        <div className="form-group">
          <label>Title *</label>
          <input className="input" value={form.title} onChange={e => set("title", e.target.value)} placeholder="e.g. Verify login with valid credentials" required />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div className="form-group">
            <label>Status</label>
            <select className="input" value={form.status} onChange={e => set("status", e.target.value)}>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
              <option value="blocked">Blocked</option>
              <option value="deprecated">Deprecated</option>
            </select>
          </div>
          <div className="form-group">
            <label>Priority</label>
            <select className="input" value={form.priority} onChange={e => set("priority", e.target.value)}>
              <option value="p1">P1 – Critical</option>
              <option value="p2">P2 – High</option>
              <option value="p3">P3 – Medium</option>
              <option value="p4">P4 – Low</option>
            </select>
          </div>
        </div>

        <div className="form-group">
          <label>Description</label>
          <textarea className="input" rows={3} value={form.description} onChange={e => set("description", e.target.value)} placeholder="What does this test case verify?" />
        </div>

        <div className="form-group">
          <label>Preconditions</label>
          <textarea className="input" rows={2} value={form.preconditions} onChange={e => set("preconditions", e.target.value)} placeholder="e.g. User must be logged in, feature flag enabled…" />
        </div>

        <div className="form-group">
          <label>Steps to Execute</label>
          <textarea className="input" rows={5} value={form.steps} onChange={e => set("steps", e.target.value)} placeholder={"1. Open login page\n2. Enter valid email and password\n3. Click Sign In"} />
        </div>

        <div className="form-group">
          <label>Expected Result</label>
          <textarea className="input" rows={3} value={form.expected_result} onChange={e => set("expected_result", e.target.value)} placeholder="e.g. User is redirected to dashboard and sees their name in the header." />
        </div>

        {/* Jira ticket linking */}
        <div className="form-group">
          <label>Linked Jira Ticket</label>
          {form.jira_ticket_key ? (
            <div className="jira-linked-box">
              <div>
                <strong>{form.jira_ticket_key}</strong>
                {form.jira_ticket_summary && <span style={{ marginLeft: 8, color: "var(--text-muted)" }}>{form.jira_ticket_summary}</span>}
              </div>
              <button type="button" className="btn-link btn-link-danger" onClick={clearJira}>Remove</button>
            </div>
          ) : (
            <div>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                  className="input"
                  placeholder="Search Jira tickets…"
                  value={jiraSearch}
                  onChange={e => setJiraSearch(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && (e.preventDefault(), searchJira())}
                  style={{ flex: 1 }}
                />
                <button type="button" className="btn-secondary" onClick={searchJira} disabled={jiraLoading}>
                  {jiraLoading ? "…" : "Search"}
                </button>
              </div>
              {jiraResults.length > 0 && (
                <div className="jira-dropdown">
                  {jiraResults.map(r => (
                    <button type="button" key={r.key} className="jira-dropdown-item" onClick={() => pickJira(r)}>
                      <span className="jira-chip">{r.key}</span>
                      <span>{r.summary}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Update Test Case" : "Create Test Case"}
          </button>
        </div>
      </form>
    </div>
  );
}
