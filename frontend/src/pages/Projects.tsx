import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Project } from "../types";
import { fetchProjects, createProject, updateProject, deleteProject } from "../api";

const PALETTE = [
  "#4361ee", "#7209b7", "#f72585", "#3a86ff",
  "#06d6a0", "#fb8500", "#e63946", "#2ec4b6",
];

export default function Projects() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [form, setForm] = useState({ name: "", description: "", color: PALETTE[0] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchProjects().then(setProjects).finally(() => setLoading(false));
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
    setSaving(true);
    setError("");
    try {
      if (editingProject) {
        const updated = await updateProject(editingProject.id, form);
        setProjects(prev => prev.map(p => p.id === editingProject.id ? updated : p));
      } else {
        const created = await createProject(form);
        setProjects(prev => [created, ...prev]);
      }
      setShowForm(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!confirm("Delete this project and all its test cases?")) return;
    await deleteProject(id);
    setProjects(prev => prev.filter(p => p.id !== id));
  };

  if (loading) return <div className="spinner"><span>Loading…</span></div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>📁 Projects</h1>
          <p className="page-subtitle">Organise test cases by project</p>
        </div>
        <button className="btn-primary" onClick={openNew}>+ New Project</button>
      </div>

      <div className="page-body">
        {projects.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📁</div>
            <h3>No projects yet</h3>
            <p>Create your first project to start writing test cases.</p>
            <button className="btn-primary" style={{ marginTop: 16 }} onClick={openNew}>
              Create project
            </button>
          </div>
        ) : (
          <div className="project-grid">
            {projects.map(p => (
              <div
                key={p.id}
                className="project-card"
                style={{ borderTopColor: p.color }}
                onClick={() => navigate(`/projects/${p.id}/testcases`)}
              >
                <div className="project-card-icon" style={{ background: p.color }}>
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="project-card-body">
                  <div className="project-card-name">{p.name}</div>
                  {p.description && (
                    <div className="project-card-desc">{p.description}</div>
                  )}
                  <div className="project-card-date">
                    Created {new Date(p.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="project-card-actions">
                  <button className="btn-link" onClick={e => openEdit(e, p)}>Edit</button>
                  <button className="btn-link btn-link-danger" onClick={e => handleDelete(e, p.id)}>Delete</button>
                </div>
                <div className="project-card-arrow">→</div>
              </div>
            ))}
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

            {error && <div className="alert-error" style={{ margin: "0 0 12px" }}>{error}</div>}

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="form-group">
                <label>Project Name *</label>
                <input
                  className="input"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Mobile App v2.0"
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  className="input"
                  rows={2}
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="What is this project testing?"
                />
              </div>
              <div className="form-group">
                <label>Colour</label>
                <div className="color-palette">
                  {PALETTE.map(c => (
                    <button
                      key={c}
                      type="button"
                      className={`color-swatch${form.color === c ? " color-swatch-active" : ""}`}
                      style={{ background: c }}
                      onClick={() => setForm(f => ({ ...f, color: c }))}
                    />
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "Saving…" : editingProject ? "Save Changes" : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
