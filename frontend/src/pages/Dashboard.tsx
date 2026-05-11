import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchProjects, createProject, updateProject, deleteProject, fetchTestCases, fetchBugs } from "../api";
import { Project, TestCase, Bug, User } from "../types";

const PALETTE = [
  "#4361ee","#7209b7","#f72585","#3a86ff",
  "#06d6a0","#fb8500","#e63946","#2ec4b6",
];

interface ProjectStats {
  tcTotal: number;
  tcPassed: number;
  tcFailed: number;
  tcBlocked: number;
  tcActive: number;
  tcDraft: number;
  bugTotal: number;
  bugOpen: number;
}

function calcStats(testCases: TestCase[], bugs: Bug[], projectId: number): ProjectStats {
  const tc = testCases.filter(t => t.project_id === projectId);
  const b  = bugs.filter(b => b.project_id === projectId);
  return {
    tcTotal:   tc.length,
    tcPassed:  tc.filter(t => t.status === "passed").length,
    tcFailed:  tc.filter(t => t.status === "failed").length,
    tcBlocked: tc.filter(t => t.status === "blocked").length,
    tcActive:  tc.filter(t => t.status === "active").length,
    tcDraft:   tc.filter(t => t.status === "draft").length,
    bugTotal:  b.length,
    bugOpen:   b.filter(x => x.status === "open" || x.status === "in_progress").length,
  };
}

interface Props { user: User }

export default function Dashboard({ user }: Props) {
  const isAdmin = user.role === "admin";
  const navigate = useNavigate();
  const [projects, setProjects]   = useState<Project[]>([]);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [bugs, setBugs]           = useState<Bug[]>([]);
  const [loading, setLoading]     = useState(true);
  const [showForm, setShowForm]   = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [form, setForm] = useState({ name: "", description: "", color: PALETTE[0] });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState("");

  useEffect(() => {
    Promise.all([fetchProjects(), fetchTestCases(), fetchBugs()])
      .then(([p, tc, b]) => { setProjects(p); setTestCases(tc); setBugs(b); })
      .finally(() => setLoading(false));
  }, []);

  const openNew = () => {
    setEditingProject(null);
    setForm({ name: "", description: "", color: PALETTE[0] });
    setError("");
    setShowForm(true);
  };

  const openEdit = (e: React.MouseEvent, p: Project) => {
    e.stopPropagation();
    setEditingProject(p);
    setForm({ name: p.name, description: p.description, color: p.color });
    setError("");
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError("Project name is required"); return; }
    setSaving(true); setError("");
    try {
      if (editingProject) {
        const updated = await updateProject(editingProject.id, form);
        setProjects(prev => prev.map(p => p.id === editingProject.id ? updated : p));
        setShowForm(false);
      } else {
        const created = await createProject(form);
        setProjects(prev => [created, ...prev]);
        setShowForm(false);
        navigate(`/projects/${created.id}`);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally { setSaving(false); }
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!confirm("Delete this project?")) return;
    await deleteProject(id);
    setProjects(prev => prev.filter(p => p.id !== id));
  };

  if (loading) return <div className="spinner"><span>Loading…</span></div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>📁 Projects</h1>
          <p className="page-subtitle">Select a project to view its bugs and test cases</p>
        </div>
        {isAdmin && <button className="btn-new-project" onClick={openNew}><span className="btn-new-project-icon">＋</span> New Project</button>}
      </div>

      <div className="page-body">
        {projects.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📁</div>
            <h3>No projects yet</h3>
            <p>Create your first project to start tracking bugs and test cases.</p>
            <button className="btn-primary" style={{ marginTop: 16 }} onClick={openNew}>Create project</button>
          </div>
        ) : (
          <div className="project-grid">
            {projects.map(p => {
              const s = calcStats(testCases, bugs, p.id);
              const passRate = s.tcTotal > 0 ? Math.round((s.tcPassed / s.tcTotal) * 100) : null;
              return (
                <div
                  key={p.id}
                  className="project-card"
                  style={{ borderTopColor: p.color }}
                  onClick={() => navigate(`/projects/${p.id}`)}
                >
                  {/* Card top */}
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
                    <div className="project-card-icon" style={{ background: p.color }}>
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="project-card-name">{p.name}</div>
                      {p.description && <div className="project-card-desc">{p.description}</div>}
                    </div>
                  </div>

                  {/* Bug + TC overview row */}
                  <div className="pcard-overview">
                    <div className="pcard-metric">
                      <span className="pcard-metric-n" style={{ color: "#3182ce" }}>{s.bugTotal}</span>
                      <span className="pcard-metric-l">Bugs</span>
                    </div>
                    {s.bugOpen > 0 && (
                      <div className="pcard-metric">
                        <span className="pcard-metric-n" style={{ color: "#c53030" }}>{s.bugOpen}</span>
                        <span className="pcard-metric-l">Open</span>
                      </div>
                    )}
                    <div className="pcard-divider" />
                    <div className="pcard-metric">
                      <span className="pcard-metric-n">{s.tcTotal}</span>
                      <span className="pcard-metric-l">Test Cases</span>
                    </div>
                    {passRate !== null && (
                      <div className="pcard-metric">
                        <span className="pcard-metric-n" style={{ color: passRate >= 80 ? "#276749" : passRate >= 50 ? "#b7791f" : "#c53030" }}>
                          {passRate}%
                        </span>
                        <span className="pcard-metric-l">Pass Rate</span>
                      </div>
                    )}
                  </div>

                  {/* Test case status bar */}
                  {s.tcTotal > 0 && (
                    <div className="pcard-tc-section">
                      <div className="pcard-bar">
                        <div className="pcard-bar-seg" style={{ width: `${(s.tcPassed  / s.tcTotal)*100}%`, background: "#38a169" }} title={`Passed: ${s.tcPassed}`} />
                        <div className="pcard-bar-seg" style={{ width: `${(s.tcFailed  / s.tcTotal)*100}%`, background: "#e53e3e" }} title={`Failed: ${s.tcFailed}`} />
                        <div className="pcard-bar-seg" style={{ width: `${(s.tcBlocked / s.tcTotal)*100}%`, background: "#d69e2e" }} title={`Blocked: ${s.tcBlocked}`} />
                        <div className="pcard-bar-seg" style={{ width: `${(s.tcActive  / s.tcTotal)*100}%`, background: "#3182ce" }} title={`Active: ${s.tcActive}`} />
                        <div className="pcard-bar-seg" style={{ width: `${(s.tcDraft   / s.tcTotal)*100}%`, background: "#cbd5e0" }} title={`Draft: ${s.tcDraft}`} />
                      </div>
                      <div className="pcard-tc-badges">
                        {s.tcPassed  > 0 && <span className="pcard-tc-badge pcard-tc-passed">✓ {s.tcPassed} passed</span>}
                        {s.tcFailed  > 0 && <span className="pcard-tc-badge pcard-tc-failed">✗ {s.tcFailed} failed</span>}
                        {s.tcBlocked > 0 && <span className="pcard-tc-badge pcard-tc-blocked">⊘ {s.tcBlocked} blocked</span>}
                        {s.tcActive  > 0 && <span className="pcard-tc-badge pcard-tc-active">● {s.tcActive} active</span>}
                        {s.tcDraft   > 0 && <span className="pcard-tc-badge pcard-tc-draft">○ {s.tcDraft} draft</span>}
                      </div>
                    </div>
                  )}

                  {s.tcTotal === 0 && (
                    <p className="pcard-empty-tc">No test cases yet</p>
                  )}

                  {/* Actions */}
                  {isAdmin && (
                    <div className="project-card-actions" style={{ marginTop: 8 }}>
                      <button className="btn-link" onClick={e => openEdit(e, p)}>Edit</button>
                      <button className="btn-link btn-link-danger" onClick={e => handleDelete(e, p.id)}>Delete</button>
                    </div>
                  )}
                  <div className="project-card-arrow">→</div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit modal */}
      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingProject ? "Edit Project" : "New Project"}</h2>
              <button className="modal-close" onClick={() => setShowForm(false)}>✕</button>
            </div>
            {error && <div className="alert-error" style={{ marginBottom: 12 }}>{error}</div>}
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="form-group">
                <label>Project Name *</label>
                <input className="input" value={form.name} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Mobile App v2.0" />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea className="input" rows={2} value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="What is this project?" />
              </div>
              <div className="form-group">
                <label>Colour</label>
                <div className="color-palette">
                  {PALETTE.map(c => (
                    <button key={c} type="button"
                      className={`color-swatch${form.color === c ? " color-swatch-active" : ""}`}
                      style={{ background: c }}
                      onClick={() => setForm(f => ({ ...f, color: c }))} />
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "Saving…" : editingProject ? "Save Changes" : "Create & Open"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
