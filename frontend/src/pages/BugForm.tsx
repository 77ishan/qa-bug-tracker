import { useEffect, useState, FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { createBug, fetchBug, fetchJiraConfig, fetchUsers, updateBug } from "../api";
import { JiraRequirement, User } from "../types";
import JiraRequirementPicker from "../components/JiraRequirementPicker";

interface Props { user: User; }

const EMPTY = {
  title: "",
  description: "",
  steps_to_reproduce: "",
  expected_behavior: "",
  actual_behavior: "",
  environment: "staging",
  severity: "medium",
  priority: "p3",
  assignee_id: undefined as number | undefined,
  jira_requirement_key: undefined as string | undefined,
  jira_requirement_summary: undefined as string | undefined,
};

export default function BugForm({ user: _user }: Props) {
  const nav = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const projectId = searchParams.get("project") ? Number(searchParams.get("project")) : null;
  const isEdit = Boolean(id);

  const [form, setForm] = useState<typeof EMPTY>({ ...EMPTY });
  const [requirement, setRequirement] = useState<JiraRequirement | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [jiraConnected, setJiraConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      fetchUsers(),
      fetchJiraConfig(),
      isEdit && id ? fetchBug(Number(id)) : Promise.resolve(null),
    ]).then(([users, config, bug]) => {
      setUsers(users);
      setJiraConnected(!!config);
      if (bug) {
        setForm({
          title: bug.title,
          description: bug.description,
          steps_to_reproduce: bug.steps_to_reproduce,
          expected_behavior: bug.expected_behavior,
          actual_behavior: bug.actual_behavior,
          environment: bug.environment,
          severity: bug.severity,
          priority: bug.priority,
          assignee_id: bug.assignee?.id,
          jira_requirement_key: bug.jira_requirement_key ?? undefined,
          jira_requirement_summary: bug.jira_requirement_summary ?? undefined,
        });
        if (bug.jira_requirement_key && bug.jira_requirement_summary) {
          setRequirement({
            key: bug.jira_requirement_key,
            summary: bug.jira_requirement_summary,
            status: "",
            type: "Story",
            url: "",
          });
        }
      }
    }).finally(() => setLoading(false));
  }, [id, isEdit]);

  function set(field: string, value: string | number | undefined) {
    setForm(f => ({ ...f, [field]: value }));
  }

  function handleRequirementChange(req: JiraRequirement | null) {
    setRequirement(req);
    setForm(f => ({
      ...f,
      jira_requirement_key: req?.key ?? undefined,
      jira_requirement_summary: req?.summary ?? undefined,
    }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      if (isEdit && id) {
        await updateBug(Number(id), form);
        nav(`/bugs/${id}`);
      } else {
        const bug = await createBug({ ...form, project_id: projectId ?? undefined });
        if (projectId) nav(`/projects/${projectId}`);
        else nav(`/bugs/${bug.id}`);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="spinner">Loading…</div>;

  return (
    <>
      <div className="page-header">
        <h1>{isEdit ? "Edit Bug" : "Report New Bug"}</h1>
      </div>
      <div className="page-body">
        <div style={{ maxWidth: 740 }}>
          {error && <div className="alert alert-error">{error}</div>}
          <form onSubmit={submit}>

            {/* ── Linked Requirement ────────────────────────────────── */}
            <div className="form-group">
              <label>
                Linked Jira Requirement
                <span style={{ fontWeight: 400, color: "var(--text-muted)", marginLeft: 6 }}>
                  — Story / Epic / Task this bug belongs to
                </span>
              </label>
              <JiraRequirementPicker
                value={requirement}
                onChange={handleRequirementChange}
                jiraConnected={jiraConnected}
              />
            </div>

            <div className="form-group">
              <label>Title *</label>
              <input
                value={form.title}
                onChange={e => set("title", e.target.value)}
                placeholder="Short, descriptive summary of the bug"
                required
              />
            </div>

            <div className="form-group">
              <label>Description</label>
              <textarea
                value={form.description}
                onChange={e => set("description", e.target.value)}
                placeholder="What is the bug? Any additional context…"
                rows={3}
              />
            </div>

            <div className="form-group">
              <label>Steps to Reproduce</label>
              <textarea
                value={form.steps_to_reproduce}
                onChange={e => set("steps_to_reproduce", e.target.value)}
                placeholder={"1. Go to…\n2. Click on…\n3. Observe…"}
                rows={4}
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Expected Behavior</label>
                <textarea
                  value={form.expected_behavior}
                  onChange={e => set("expected_behavior", e.target.value)}
                  placeholder="What should have happened?"
                  rows={3}
                />
              </div>
              <div className="form-group">
                <label>Actual Behavior</label>
                <textarea
                  value={form.actual_behavior}
                  onChange={e => set("actual_behavior", e.target.value)}
                  placeholder="What actually happened?"
                  rows={3}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Environment</label>
                <select value={form.environment} onChange={e => set("environment", e.target.value)}>
                  <option value="dev">Dev</option>
                  <option value="staging">Staging</option>
                  <option value="production">Production</option>
                </select>
              </div>
              <div className="form-group">
                <label>Severity</label>
                <select value={form.severity} onChange={e => set("severity", e.target.value)}>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Priority</label>
                <select value={form.priority} onChange={e => set("priority", e.target.value)}>
                  <option value="p1">P1 – Urgent</option>
                  <option value="p2">P2 – High</option>
                  <option value="p3">P3 – Medium</option>
                  <option value="p4">P4 – Low</option>
                </select>
              </div>
              <div className="form-group">
                <label>Assign To</label>
                <select
                  value={form.assignee_id ?? ""}
                  onChange={e => set("assignee_id", e.target.value ? Number(e.target.value) : undefined)}
                >
                  <option value="">Unassigned</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="actions-row" style={{ marginTop: 8 }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : isEdit ? "Save Changes" : "Report Bug"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => nav(-1)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
