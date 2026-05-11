import { useEffect, useState, useRef, useCallback } from "react";
import { TestCase, Project } from "../types";
import {
  fetchTestCases, createTestCase, updateTestCase, deleteTestCase,
  fetchProjects, createProject, updateProject, deleteProject,
  searchJiraRequirements,
} from "../api";

// ── Column definitions ────────────────────────────────────────────────────────
const STATUS_OPTS = ["draft", "active", "passed", "failed", "blocked", "deprecated"];
const STATUS_LABELS: Record<string, string> = {
  draft: "Draft", active: "Active", passed: "Passed",
  failed: "Failed", blocked: "Blocked", deprecated: "Deprecated",
};
const COLS: { key: string; label: string; width: number; type?: string; multiline?: boolean }[] = [
  { key: "scenario",        label: "Test Scenario",   width: 180, multiline: true },
  { key: "title",           label: "Test Case Title", width: 220, multiline: true },
  { key: "preconditions",   label: "Pre-Conditions",  width: 180, multiline: true },
  { key: "steps",           label: "Test Steps",      width: 240, multiline: true },
  { key: "test_data",       label: "Test Data",       width: 160, multiline: true },
  { key: "expected_result", label: "Expected Result", width: 200, multiline: true },
  { key: "actual_result",   label: "Actual Result",   width: 200, multiline: true },
  { key: "status",          label: "Test Status",     width: 130, type: "select" },
  { key: "remarks",         label: "Remarks",         width: 180, multiline: true },
  { key: "jira_ticket_key", label: "Bug Ticket Link", width: 160, type: "jira" },
];

const FOLDER_COLORS = [
  "#4361ee","#7209b7","#f72585","#3a86ff",
  "#06d6a0","#fb8500","#e63946","#2ec4b6",
];

type CellId = { id: number; col: string } | null;
interface JiraResult { key: string; summary: string; url: string; status: string }

function cellVal(tc: TestCase, col: string): string {
  return ((tc as unknown) as Record<string, unknown>)[col] as string ?? "";
}

export default function TestCases() {
  // Folders (=projects in DB)
  const [folders, setFolders] = useState<Project[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<number | null>(null); // null = All
  const [folderForm, setFolderForm] = useState<{ open: boolean; editing: Project | null; name: string; color: string }>({
    open: false, editing: null, name: "", color: FOLDER_COLORS[0],
  });
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // Test case rows
  const [rows, setRows] = useState<TestCase[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [addingRow, setAddingRow] = useState(false);
  const [error, setError] = useState("");

  // Cell editing
  const [editCell, setEditCell] = useState<CellId>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>(null);
  const pendingRef = useRef<Record<number, Partial<TestCase>>>({});
  const renameRef = useRef<HTMLInputElement>(null);

  // Jira picker
  const [jiraPickerId, setJiraPickerId] = useState<number | null>(null);
  const [jiraSearch, setJiraSearch] = useState("");
  const [jiraResults, setJiraResults] = useState<JiraResult[]>([]);
  const [jiraLoading, setJiraLoading] = useState(false);
  const jiraInputRef = useRef<HTMLInputElement>(null);

  // Load folders on mount
  useEffect(() => {
    fetchProjects().then(setFolders).catch(() => {});
  }, []);

  // Load rows whenever selected folder changes
  useEffect(() => {
    setLoadingRows(true);
    setError("");
    const filters = selectedFolder !== null ? { project_id: selectedFolder } : {};
    fetchTestCases(filters)
      .then(setRows)
      .catch(e => setError(e.message))
      .finally(() => setLoadingRows(false));
  }, [selectedFolder]);

  // Focus editable cell
  useEffect(() => {
    if (!editCell || !inputRef.current) return;
    const el = inputRef.current;
    requestAnimationFrame(() => {
      el.focus();
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select();
    });
  }, [editCell]);

  // Focus jira search
  useEffect(() => {
    if (jiraPickerId !== null) requestAnimationFrame(() => jiraInputRef.current?.focus());
  }, [jiraPickerId]);

  // Focus rename input
  useEffect(() => {
    if (renamingId !== null) requestAnimationFrame(() => renameRef.current?.focus());
  }, [renamingId]);

  // ── Folder actions ──────────────────────────────────────────────────────────
  const createFolder = async () => {
    if (!folderForm.name.trim()) return;
    const f = await createProject({ name: folderForm.name.trim(), color: folderForm.color, description: "" });
    setFolders(prev => [...prev, f]);
    setFolderForm({ open: false, editing: null, name: "", color: FOLDER_COLORS[0] });
    setSelectedFolder(f.id);
  };

  const renameFolder = async (id: number) => {
    if (!renameValue.trim()) { setRenamingId(null); return; }
    const updated = await updateProject(id, { name: renameValue.trim() });
    setFolders(prev => prev.map(f => f.id === id ? updated : f));
    setRenamingId(null);
  };

  const removeFolder = async (id: number) => {
    if (!confirm("Delete this folder? Test cases inside will become unfoldered.")) return;
    await deleteProject(id);
    setFolders(prev => prev.filter(f => f.id !== id));
    if (selectedFolder === id) setSelectedFolder(null);
  };

  const startRename = (e: React.MouseEvent, folder: Project) => {
    e.stopPropagation();
    setRenamingId(folder.id);
    setRenameValue(folder.name);
  };

  // ── Test case cell editing ──────────────────────────────────────────────────
  const patchRow = (id: number, field: string, value: string) => {
    setRows(prev => prev.map(r => r.id === id ? { ...r, [field]: value } : r));
    pendingRef.current[id] = { ...pendingRef.current[id], [field]: value };
  };

  const flushSave = useCallback(async (id: number) => {
    const changes = pendingRef.current[id];
    if (!changes || Object.keys(changes).length === 0) return;
    pendingRef.current[id] = {};
    setSavingId(id);
    try {
      const updated = await updateTestCase(id, changes);
      setRows(prev => prev.map(r => r.id === id ? updated : r));
      setSavedId(id);
      setTimeout(() => setSavedId(s => s === id ? null : s), 1200);
    } catch {
      console.error("Save failed");
    } finally {
      setSavingId(null);
    }
  }, []);

  const handleBlur = (id: number) => { setEditCell(null); flushSave(id); };

  const handleKeyDown = (e: React.KeyboardEvent, rowIdx: number, colIdx: number, tc: TestCase) => {
    const col = COLS[colIdx];
    if (e.key === "Escape") { setEditCell(null); flushSave(tc.id); return; }
    if (e.key === "Tab") {
      e.preventDefault();
      flushSave(tc.id);
      let nc = colIdx + (e.shiftKey ? -1 : 1), nr = rowIdx;
      if (nc < 0) { nc = COLS.length - 1; nr = Math.max(0, nr - 1); }
      if (nc >= COLS.length) { nc = 0; nr = Math.min(rows.length - 1, nr + 1); }
      setEditCell({ id: rows[nr].id, col: COLS[nc].key });
    } else if (e.key === "Enter" && !col.multiline && col.type !== "select") {
      e.preventDefault();
      flushSave(tc.id);
      setEditCell({ id: rows[Math.min(rows.length - 1, rowIdx + 1)].id, col: col.key });
    }
  };

  const addRow = async () => {
    setAddingRow(true);
    setError("");
    try {
      const tc = await createTestCase({
        project_id: selectedFolder ?? null,
        title: "", scenario: "", preconditions: "", steps: "",
        test_data: "", expected_result: "", actual_result: "",
        remarks: "", status: "draft", priority: "p3",
      });
      setRows(prev => [...prev, tc]);
      setTimeout(() => setEditCell({ id: tc.id, col: "scenario" }), 50);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to add row");
    } finally {
      setAddingRow(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this test case?")) return;
    await deleteTestCase(id);
    setRows(prev => prev.filter(r => r.id !== id));
  };

  // ── Jira linking ────────────────────────────────────────────────────────────
  const searchJira = async () => {
    if (!jiraSearch.trim()) return;
    setJiraLoading(true);
    try {
      const res = await searchJiraRequirements(jiraSearch);
      setJiraResults(res.map(r => ({ key: r.key, summary: r.summary, url: r.url, status: r.status })));
    } catch { setJiraResults([]); }
    finally { setJiraLoading(false); }
  };

  const pickJira = async (rowId: number, item: JiraResult) => {
    pendingRef.current[rowId] = {
      ...pendingRef.current[rowId],
      jira_ticket_key: item.key, jira_ticket_summary: item.summary, jira_ticket_url: item.url,
    };
    patchRow(rowId, "jira_ticket_key", item.key);
    patchRow(rowId, "jira_ticket_summary", item.summary);
    patchRow(rowId, "jira_ticket_url", item.url);
    setJiraPickerId(null);
    await flushSave(rowId);
  };

  const clearJira = async (rowId: number) => {
    pendingRef.current[rowId] = {
      ...pendingRef.current[rowId],
      jira_ticket_key: "", jira_ticket_summary: "", jira_ticket_url: "",
    };
    patchRow(rowId, "jira_ticket_key", "");
    patchRow(rowId, "jira_ticket_summary", "");
    patchRow(rowId, "jira_ticket_url", "");
    await flushSave(rowId);
  };

  // ── Cell renderer ───────────────────────────────────────────────────────────
  const renderCell = (tc: TestCase, col: typeof COLS[number], rowIdx: number, colIdx: number) => {
    const isEditing = editCell?.id === tc.id && editCell?.col === col.key;
    const value = cellVal(tc, col.key);
    const cls = ["sheet-cell", isEditing ? "sheet-cell-editing" : ""].filter(Boolean).join(" ");

    if (col.type === "jira") {
      return (
        <td key={col.key} className="sheet-cell sheet-jira-cell" style={{ width: col.width, minWidth: col.width }}>
          {value ? (
            <div className="sheet-jira-linked">
              <a href={cellVal(tc, "jira_ticket_url") || "#"} target="_blank" rel="noreferrer"
                className="sheet-jira-chip" onClick={e => e.stopPropagation()}>
                🔗 {value}
              </a>
              <button className="sheet-jira-clear" title="Unlink"
                onClick={e => { e.stopPropagation(); clearJira(tc.id); }}>✕</button>
            </div>
          ) : (
            <button className="sheet-jira-link-btn"
              onClick={e => { e.stopPropagation(); setJiraPickerId(tc.id); setJiraSearch(""); setJiraResults([]); }}>
              + Link Jira
            </button>
          )}
        </td>
      );
    }

    if (col.type === "select") {
      return (
        <td key={col.key} className={cls} style={{ width: col.width, minWidth: col.width }}>
          <select className={`sheet-select sheet-select-${value}`} value={value}
            onChange={e => { patchRow(tc.id, col.key, e.target.value); flushSave(tc.id); }}
            ref={el => { if (isEditing) inputRef.current = el; }}
            onFocus={() => setEditCell({ id: tc.id, col: col.key })}
            onBlur={() => handleBlur(tc.id)}
            onKeyDown={e => handleKeyDown(e, rowIdx, colIdx, tc)}>
            {STATUS_OPTS.map(o => <option key={o} value={o}>{STATUS_LABELS[o]}</option>)}
          </select>
        </td>
      );
    }

    if (isEditing) {
      return (
        <td key={col.key} className={cls} style={{ width: col.width, minWidth: col.width }}>
          {col.multiline ? (
            <textarea className="sheet-input sheet-textarea" value={value} rows={3}
              onChange={e => patchRow(tc.id, col.key, e.target.value)}
              onBlur={() => handleBlur(tc.id)}
              onKeyDown={e => handleKeyDown(e, rowIdx, colIdx, tc)}
              ref={el => { inputRef.current = el; }} />
          ) : (
            <input className="sheet-input" value={value}
              onChange={e => patchRow(tc.id, col.key, e.target.value)}
              onBlur={() => handleBlur(tc.id)}
              onKeyDown={e => handleKeyDown(e, rowIdx, colIdx, tc)}
              ref={el => { inputRef.current = el; }} />
          )}
        </td>
      );
    }

    return (
      <td key={col.key} className={cls} style={{ width: col.width, minWidth: col.width }}
        onClick={() => setEditCell({ id: tc.id, col: col.key })}>
        <span className="sheet-cell-text">{value}</span>
        {savingId === tc.id && <span className="sheet-saving">●</span>}
        {savedId  === tc.id && savingId !== tc.id && <span className="sheet-saved">✓</span>}
      </td>
    );
  };

  const activeFolderName = selectedFolder === null
    ? "All Test Cases"
    : (folders.find(f => f.id === selectedFolder)?.name ?? "");

  return (
    <div className="tc-workspace">

      {/* ── Folder panel ───────────────────────────────────────────────────── */}
      <aside className="folder-panel">
        <div className="folder-panel-header">
          <span className="folder-panel-title">📁 Folders</span>
          <button
            className="folder-new-btn"
            title="New folder"
            onClick={() => setFolderForm({ open: true, editing: null, name: "", color: FOLDER_COLORS[0] })}
          >+</button>
        </div>

        {/* All */}
        <button
          className={`folder-item${selectedFolder === null ? " folder-item-active" : ""}`}
          onClick={() => setSelectedFolder(null)}
        >
          <span className="folder-icon" style={{ background: "#718096" }}>A</span>
          <span className="folder-name">All Test Cases</span>
          <span className="folder-count">{folders.reduce((a,_) => a, rows.length > 0 ? rows.length : 0)}</span>
        </button>

        {/* Folder list */}
        {folders.map(folder => (
          <div key={folder.id}
            className={`folder-item${selectedFolder === folder.id ? " folder-item-active" : ""}`}
            onClick={() => setSelectedFolder(folder.id)}
          >
            <span className="folder-icon" style={{ background: folder.color }}>
              {folder.name.charAt(0).toUpperCase()}
            </span>
            {renamingId === folder.id ? (
              <input
                ref={renameRef}
                className="folder-rename-input"
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                onBlur={() => renameFolder(folder.id)}
                onKeyDown={e => {
                  if (e.key === "Enter") renameFolder(folder.id);
                  if (e.key === "Escape") setRenamingId(null);
                }}
                onClick={e => e.stopPropagation()}
              />
            ) : (
              <span className="folder-name">{folder.name}</span>
            )}
            <div className="folder-actions">
              <button className="folder-action-btn" title="Rename" onClick={e => startRename(e, folder)}>✏</button>
              <button className="folder-action-btn folder-action-del" title="Delete"
                onClick={e => { e.stopPropagation(); removeFolder(folder.id); }}>✕</button>
            </div>
          </div>
        ))}

        {/* Inline new folder form */}
        {folderForm.open && (
          <div className="folder-new-form" onClick={e => e.stopPropagation()}>
            <input
              className="folder-rename-input"
              autoFocus
              placeholder="Folder name…"
              value={folderForm.name}
              onChange={e => setFolderForm(f => ({ ...f, name: e.target.value }))}
              onKeyDown={e => {
                if (e.key === "Enter") createFolder();
                if (e.key === "Escape") setFolderForm(f => ({ ...f, open: false }));
              }}
            />
            <div className="folder-color-row">
              {FOLDER_COLORS.map(c => (
                <button
                  key={c}
                  className={`color-swatch${folderForm.color === c ? " color-swatch-active" : ""}`}
                  style={{ background: c, width: 18, height: 18 }}
                  onClick={() => setFolderForm(f => ({ ...f, color: c }))}
                />
              ))}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="btn-primary" style={{ flex: 1, padding: "5px 0", fontSize: 12 }} onClick={createFolder}>Create</button>
              <button className="btn-secondary" style={{ padding: "5px 10px", fontSize: 12 }}
                onClick={() => setFolderForm(f => ({ ...f, open: false }))}>✕</button>
            </div>
          </div>
        )}
      </aside>

      {/* ── Spreadsheet area ───────────────────────────────────────────────── */}
      <div className="sheet-page" style={{ flex: 1, minWidth: 0 }}>
        <div className="sheet-toolbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h1 className="sheet-title">{activeFolderName}</h1>
            <span className="sheet-count">{rows.length} row{rows.length !== 1 ? "s" : ""}</span>
          </div>
          <button className="btn-primary" onClick={addRow} disabled={addingRow} style={{ minWidth: 110 }}>
            {addingRow ? "Adding…" : "+ Add Row"}
          </button>
        </div>

        {error && (
          <div className="alert-error" style={{ margin: "8px 20px", padding: "8px 14px", borderRadius: 6 }}>
            {error}
          </div>
        )}

        <div className="sheet-scroll">
          {loadingRows ? (
            <div className="spinner"><span>Loading…</span></div>
          ) : (
            <table className="sheet-table" cellSpacing={0}>
              <thead>
                <tr>
                  <th className="sheet-th sheet-th-id">#</th>
                  {COLS.map(c => (
                    <th key={c.key} className="sheet-th" style={{ width: c.width, minWidth: c.width }}>{c.label}</th>
                  ))}
                  <th className="sheet-th sheet-th-del" />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr><td colSpan={COLS.length + 2} className="sheet-empty">
                    No test cases yet — click <strong>+ Add Row</strong> to start
                  </td></tr>
                )}
                {rows.map((tc, rowIdx) => (
                  <tr key={tc.id} className={[
                    "sheet-row",
                    savingId === tc.id ? "sheet-row-saving" : "",
                    savedId === tc.id && savingId !== tc.id ? "sheet-row-saved" : "",
                  ].filter(Boolean).join(" ")}>
                    <td className="sheet-cell sheet-id-cell">TC-{tc.id}</td>
                    {COLS.map((col, colIdx) => renderCell(tc, col, rowIdx, colIdx))}
                    <td className="sheet-cell sheet-del-cell">
                      <button className="sheet-del-btn" onClick={() => handleDelete(tc.id)} title="Delete">✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <button className="sheet-add-row-btn" onClick={addRow} disabled={addingRow}>
            {addingRow ? "Adding…" : "+ Add row"}
          </button>
        </div>

        <p className="sheet-hint">
          Click any cell to edit · Tab / Shift+Tab to move · Esc to cancel · changes auto-save on blur
        </p>
      </div>

      {/* ── Jira search modal ──────────────────────────────────────────────── */}
      {jiraPickerId !== null && (
        <div className="modal-backdrop" onClick={() => setJiraPickerId(null)}>
          <div className="modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>🔗 Link Jira Ticket</h2>
              <button className="modal-close" onClick={() => setJiraPickerId(null)}>✕</button>
            </div>
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                ref={jiraInputRef}
                className="input"
                placeholder="Search by key or summary…"
                value={jiraSearch}
                onChange={e => setJiraSearch(e.target.value)}
                onKeyDown={e => e.key === "Enter" && searchJira()}
                style={{ flex: 1 }}
              />
              <button className="btn-primary" onClick={searchJira} disabled={jiraLoading}>
                {jiraLoading ? "…" : "Search"}
              </button>
            </div>
            {jiraResults.length > 0 ? (
              <div className="jira-dropdown">
                {jiraResults.map(r => (
                  <button key={r.key} className="jira-dropdown-item"
                    onClick={() => pickJira(jiraPickerId, r)}>
                    <span className="jira-chip">{r.key}</span>
                    <span style={{ flex: 1, textAlign: "left" }}>{r.summary}</span>
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{r.status}</span>
                  </button>
                ))}
              </div>
            ) : jiraSearch && !jiraLoading ? (
              <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No results found.</p>
            ) : (
              <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Search Jira to find and link a ticket.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
