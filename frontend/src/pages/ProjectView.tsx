import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { fetchBugs, fetchProjects, fetchTestCases, createTestCase, updateTestCase, deleteTestCase, deleteProject, searchJiraRequirements } from "../api";
import { Bug, BugFilters, Project, TestCase } from "../types";
import Badge from "../components/Badge";
import { User } from "../types";

interface Props { user: User }

// ── Test case spreadsheet constants ──────────────────────────────────────────
const STATUS_OPTS = ["draft","active","passed","failed","blocked","deprecated"];
const STATUS_LABELS: Record<string,string> = { draft:"Draft",active:"Active",passed:"Passed",failed:"Failed",blocked:"Blocked",deprecated:"Deprecated" };
const COLS = [
  { key:"scenario",        label:"Test Scenario",   width:180, multiline:true },
  { key:"title",           label:"Test Case Title", width:220, multiline:true },
  { key:"preconditions",   label:"Pre-Conditions",  width:180, multiline:true },
  { key:"steps",           label:"Test Steps",      width:240, multiline:true },
  { key:"test_data",       label:"Test Data",       width:160, multiline:true },
  { key:"expected_result", label:"Expected Result", width:200, multiline:true },
  { key:"actual_result",   label:"Actual Result",   width:200, multiline:true },
  { key:"status",          label:"Test Status",     width:130, type:"select"  },
  { key:"remarks",         label:"Remarks",         width:180, multiline:true },
  { key:"jira_ticket_key", label:"Bug Ticket Link", width:160, type:"jira"   },
];

type CellId = { id:number; col:string }|null;
interface JiraResult { key:string; summary:string; url:string; status:string }
function cellVal(tc:TestCase, col:string):string { return ((tc as unknown) as Record<string,unknown>)[col] as string ?? ""; }

export default function ProjectView({ user }: Props) {
  const { projectId } = useParams<{ projectId: string }>();
  const pid = Number(projectId);
  const navigate = useNavigate();

  const [project, setProject]   = useState<Project | null>(null);
  const [activeTab, setActiveTab] = useState<"bugs"|"testcases">("bugs");

  // ── Bugs state ──────────────────────────────────────────────────────────────
  const [allBugs, setAllBugs]     = useState<Bug[]>([]);
  const [loadingBugs, setLoadingBugs] = useState(true);
  const [bugTab, setBugTab]       = useState("");
  const [bugFilters, setBugFilters] = useState<BugFilters>({});
  const filtersRef = useRef(bugFilters);
  filtersRef.current = bugFilters;

  // ── Test cases state ────────────────────────────────────────────────────────
  const [rows, setRows]           = useState<TestCase[]>([]);
  const [loadingTC, setLoadingTC] = useState(true);
  const [editCell, setEditCell]   = useState<CellId>(null);
  const [savingId, setSavingId]   = useState<number|null>(null);
  const [savedId, setSavedId]     = useState<number|null>(null);
  const [addingRow, setAddingRow] = useState(false);
  const [tcError, setTcError]     = useState("");
  const inputRef = useRef<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement|null>(null);
  const pendingRef = useRef<Record<number, Partial<TestCase>>>({});

  // ── Jira picker ─────────────────────────────────────────────────────────────
  const [jiraPickerId, setJiraPickerId]   = useState<number|null>(null);
  const [jiraSearch, setJiraSearch]       = useState("");
  const [jiraResults, setJiraResults]     = useState<JiraResult[]>([]);
  const [jiraLoading, setJiraLoading]     = useState(false);
  const jiraInputRef = useRef<HTMLInputElement>(null);

  // Load project + bugs + test cases
  useEffect(() => {
    fetchProjects().then(list => setProject(list.find(p => p.id === pid) ?? null));
  }, [pid]);

  const loadBugs = useCallback(async () => {
    setLoadingBugs(true);
    try {
      const data = await fetchBugs({ ...filtersRef.current, project_id: pid, status: undefined });
      setAllBugs(data);
    } finally { setLoadingBugs(false); }
  }, [pid]);

  const loadTC = useCallback(async () => {
    setLoadingTC(true);
    try { setRows(await fetchTestCases({ project_id: pid })); }
    finally { setLoadingTC(false); }
  }, [pid]);

  useEffect(() => { loadBugs(); }, [loadBugs]);
  useEffect(() => { loadTC(); }, [loadTC]);

  // Focus cell
  useEffect(() => {
    if (!editCell || !inputRef.current) return;
    const el = inputRef.current;
    requestAnimationFrame(() => { el.focus(); if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select(); });
  }, [editCell]);

  useEffect(() => {
    if (jiraPickerId !== null) requestAnimationFrame(() => jiraInputRef.current?.focus());
  }, [jiraPickerId]);

  // ── Bug helpers ─────────────────────────────────────────────────────────────
  const filteredBugs = bugTab ? allBugs.filter(b => b.status === bugTab) : allBugs;
  const bugCounts: Record<string,number> = {
    "": allBugs.length,
    open: allBugs.filter(b=>b.status==="open").length,
    in_progress: allBugs.filter(b=>b.status==="in_progress").length,
    fixed: allBugs.filter(b=>b.status==="fixed").length,
    resolved: allBugs.filter(b=>b.status==="resolved").length,
    closed: allBugs.filter(b=>b.status==="closed").length,
  };
  const BUG_TABS = [
    {key:"",label:"All"},{key:"open",label:"Open"},{key:"in_progress",label:"In Progress"},
    {key:"fixed",label:"Fixed"},{key:"resolved",label:"Resolved"},{key:"closed",label:"Closed"},
  ];

  // ── TC helpers ──────────────────────────────────────────────────────────────
  const patchRow = (id:number, field:string, value:string) => {
    setRows(prev => prev.map(r => r.id===id ? {...r,[field]:value} : r));
    pendingRef.current[id] = {...pendingRef.current[id],[field]:value};
  };

  const flushSave = useCallback(async (id:number) => {
    const changes = pendingRef.current[id];
    if (!changes || Object.keys(changes).length===0) return;
    pendingRef.current[id] = {};
    setSavingId(id);
    try {
      const updated = await updateTestCase(id, changes);
      setRows(prev => prev.map(r => r.id===id ? updated : r));
      setSavedId(id);
      setTimeout(() => setSavedId(s => s===id ? null : s), 1200);
    } catch { console.error("Save failed"); }
    finally { setSavingId(null); }
  }, []);

  const handleBlur = (id:number) => { setEditCell(null); flushSave(id); };

  const handleKeyDown = (e:React.KeyboardEvent, ri:number, ci:number, tc:TestCase) => {
    const col = COLS[ci];
    if (e.key==="Escape") { setEditCell(null); flushSave(tc.id); return; }
    if (e.key==="Tab") {
      e.preventDefault(); flushSave(tc.id);
      let nc=ci+(e.shiftKey?-1:1), nr=ri;
      if (nc<0){nc=COLS.length-1;nr=Math.max(0,nr-1);}
      if (nc>=COLS.length){nc=0;nr=Math.min(rows.length-1,nr+1);}
      setEditCell({id:rows[nr].id,col:COLS[nc].key});
    } else if (e.key==="Enter"&&!col.multiline&&col.type!=="select") {
      e.preventDefault(); flushSave(tc.id);
      setEditCell({id:rows[Math.min(rows.length-1,ri+1)].id,col:col.key});
    }
  };

  const addRow = async () => {
    setAddingRow(true); setTcError("");
    try {
      const tc = await createTestCase({ project_id:pid, title:"", scenario:"", preconditions:"", steps:"", test_data:"", expected_result:"", actual_result:"", remarks:"", status:"draft", priority:"p3" });
      setRows(prev=>[...prev,tc]);
      setTimeout(()=>setEditCell({id:tc.id,col:"scenario"}),50);
    } catch(e:unknown){ setTcError(e instanceof Error?e.message:"Failed"); }
    finally { setAddingRow(false); }
  };

  const handleDeleteTC = async (id:number) => {
    if (!confirm("Delete this test case?")) return;
    await deleteTestCase(id);
    setRows(prev=>prev.filter(r=>r.id!==id));
  };

  const searchJira = async () => {
    if (!jiraSearch.trim()) return;
    setJiraLoading(true);
    try {
      const res = await searchJiraRequirements(jiraSearch);
      setJiraResults(res.map(r=>({key:r.key,summary:r.summary,url:r.url,status:r.status})));
    } catch { setJiraResults([]); }
    finally { setJiraLoading(false); }
  };

  const pickJira = async (rowId:number, item:JiraResult) => {
    pendingRef.current[rowId] = {...pendingRef.current[rowId],jira_ticket_key:item.key,jira_ticket_summary:item.summary,jira_ticket_url:item.url};
    patchRow(rowId,"jira_ticket_key",item.key);
    patchRow(rowId,"jira_ticket_summary",item.summary);
    patchRow(rowId,"jira_ticket_url",item.url);
    setJiraPickerId(null);
    await flushSave(rowId);
  };

  const clearJira = async (rowId:number) => {
    pendingRef.current[rowId] = {...pendingRef.current[rowId],jira_ticket_key:"",jira_ticket_summary:"",jira_ticket_url:""};
    patchRow(rowId,"jira_ticket_key",""); patchRow(rowId,"jira_ticket_summary",""); patchRow(rowId,"jira_ticket_url","");
    await flushSave(rowId);
  };

  // ── Cell renderer ───────────────────────────────────────────────────────────
  const renderCell = (tc:TestCase, col:typeof COLS[number], ri:number, ci:number) => {
    const isEditing = editCell?.id===tc.id && editCell?.col===col.key;
    const value = cellVal(tc,col.key);
    const cls = ["sheet-cell",isEditing?"sheet-cell-editing":""].filter(Boolean).join(" ");

    if (col.type==="jira") return (
      <td key={col.key} className="sheet-cell sheet-jira-cell" style={{width:col.width,minWidth:col.width}}>
        {value ? (
          <div className="sheet-jira-linked">
            <a href={cellVal(tc,"jira_ticket_url")||"#"} target="_blank" rel="noreferrer" className="sheet-jira-chip" onClick={e=>e.stopPropagation()}>🔗 {value}</a>
            <button className="sheet-jira-clear" onClick={e=>{e.stopPropagation();clearJira(tc.id);}}>✕</button>
          </div>
        ) : (
          <button className="sheet-jira-link-btn" onClick={e=>{e.stopPropagation();setJiraPickerId(tc.id);setJiraSearch("");setJiraResults([]);}}>+ Link Jira</button>
        )}
      </td>
    );

    if (col.type==="select") return (
      <td key={col.key} className={cls} style={{width:col.width,minWidth:col.width}}>
        <select className={`sheet-select sheet-select-${value}`} value={value}
          onChange={e=>{patchRow(tc.id,col.key,e.target.value);flushSave(tc.id);}}
          ref={el=>{if(isEditing)inputRef.current=el;}}
          onFocus={()=>setEditCell({id:tc.id,col:col.key})}
          onBlur={()=>handleBlur(tc.id)}
          onKeyDown={e=>handleKeyDown(e,ri,ci,tc)}>
          {STATUS_OPTS.map(o=><option key={o} value={o}>{STATUS_LABELS[o]}</option>)}
        </select>
      </td>
    );

    if (isEditing) return (
      <td key={col.key} className={cls} style={{width:col.width,minWidth:col.width}}>
        {col.multiline
          ? <textarea className="sheet-input sheet-textarea" value={value} rows={3}
              onChange={e=>patchRow(tc.id,col.key,e.target.value)}
              onBlur={()=>handleBlur(tc.id)} onKeyDown={e=>handleKeyDown(e,ri,ci,tc)}
              ref={el=>{inputRef.current=el;}} />
          : <input className="sheet-input" value={value}
              onChange={e=>patchRow(tc.id,col.key,e.target.value)}
              onBlur={()=>handleBlur(tc.id)} onKeyDown={e=>handleKeyDown(e,ri,ci,tc)}
              ref={el=>{inputRef.current=el;}} />
        }
      </td>
    );

    return (
      <td key={col.key} className={cls} style={{width:col.width,minWidth:col.width}} onClick={()=>setEditCell({id:tc.id,col:col.key})}>
        <span className="sheet-cell-text">{value}</span>
        {savingId===tc.id && <span className="sheet-saving">●</span>}
        {savedId===tc.id && savingId!==tc.id && <span className="sheet-saved">✓</span>}
      </td>
    );
  };

  // ── Stats ────────────────────────────────────────────────────────────────────
  const tcPassed  = rows.filter(t=>t.status==="passed").length;
  const tcFailed  = rows.filter(t=>t.status==="failed").length;
  const tcBlocked = rows.filter(t=>t.status==="blocked").length;

  return (
    <div className="pv-wrap">
      {/* ── Project header ─────────────────────────────────────────────────── */}
      <div className="pv-header" style={{ borderBottomColor: project?.color ?? "var(--border)" }}>
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          <button className="btn-link" style={{ color:"var(--text-muted)", fontSize:13 }} onClick={()=>navigate("/")}>← Projects</button>
          {project && (
            <>
              <div className="pv-icon" style={{ background: project.color }}>{project.name.charAt(0).toUpperCase()}</div>
              <div>
                <div className="pv-name">{project.name}</div>
                {project.description && <div className="pv-desc">{project.description}</div>}
              </div>
            </>
          )}
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <div className="pv-stat"><span className="pv-stat-n" style={{color:"#3182ce"}}>{allBugs.length}</span><span className="pv-stat-l">Bugs</span></div>
          <div className="pv-stat"><span className="pv-stat-n" style={{color:"#276749"}}>{rows.length}</span><span className="pv-stat-l">Test Cases</span></div>
          {tcFailed > 0 && <div className="pv-stat"><span className="pv-stat-n" style={{color:"#c53030"}}>{tcFailed}</span><span className="pv-stat-l">Failed</span></div>}
        </div>
      </div>

      {/* ── Tab switcher ───────────────────────────────────────────────────── */}
      <div className="pv-tabs">
        <button className={`pv-tab${activeTab==="bugs"?" pv-tab-active":""}`} onClick={()=>setActiveTab("bugs")}>
          🐛 Bug Reports <span className="tab-count">{allBugs.length}</span>
        </button>
        <button className={`pv-tab${activeTab==="testcases"?" pv-tab-active":""}`} onClick={()=>setActiveTab("testcases")}>
          🧪 Test Cases <span className="tab-count">{rows.length}</span>
        </button>
      </div>

      {/* ── Bugs tab ───────────────────────────────────────────────────────── */}
      {activeTab==="bugs" && (
        <div className="page-scroll" style={{flex:1}}>
          <div className="page-body">
            {/* mini stats */}
            <div className="stats-grid" style={{marginBottom:20}}>
              {[
                {label:"Total",   n:allBugs.length,           color:"var(--primary)"},
                {label:"Open",    n:bugCounts.open,           color:"#3182ce"},
                {label:"In Progress",n:bugCounts.in_progress,  color:"#6b46c1"},
                {label:"Critical",n:allBugs.filter(b=>b.severity==="critical").length,color:"#c53030"},
              ].map(s=>(
                <div key={s.label} className="stat-card">
                  <div className="stat-number" style={{color:s.color}}>{s.n}</div>
                  <div className="stat-label">{s.label}</div>
                </div>
              ))}
            </div>

            {/* Bug status tabs */}
            <div className="tab-bar">
              {BUG_TABS.map(t=>(
                <button key={t.key} className={`tab-btn${bugTab===t.key?" tab-btn-active":""}`} onClick={()=>setBugTab(t.key)}>
                  {t.label}<span className="tab-count">{bugCounts[t.key]??0}</span>
                </button>
              ))}
            </div>

            {/* Filters + New Bug inline */}
            <div className="filter-bar">
              <input placeholder="🔍 Search title…" onChange={e=>setBugFilters(f=>({...f,search:e.target.value||undefined}))} />
              <input placeholder="👤 Reporter…" onChange={e=>setBugFilters(f=>({...f,reporter:e.target.value||undefined}))} style={{flex:"1",minWidth:"120px"}} />
              <select defaultValue="" onChange={e=>setBugFilters(f=>({...f,severity:e.target.value||undefined}))}>
                <option value="">All Severities</option>
                <option value="critical">Critical</option><option value="high">High</option>
                <option value="medium">Medium</option><option value="low">Low</option>
              </select>
              <select defaultValue="" onChange={e=>setBugFilters(f=>({...f,priority:e.target.value||undefined}))}>
                <option value="">All Priorities</option>
                <option value="p1">P1</option><option value="p2">P2</option>
                <option value="p3">P3</option><option value="p4">P4</option>
              </select>
              <Link to={`/bugs/new?project=${pid}`} className="btn-primary" style={{whiteSpace:"nowrap",flexShrink:0}}>+ New Bug</Link>
            </div>

            {loadingBugs ? (
              <div className="spinner"><span>Loading…</span></div>
            ) : filteredBugs.length===0 ? (
              <div className="empty-state">
                <div className="empty-icon">🐛</div>
                <h3>No bugs yet</h3>
                <Link to={`/bugs/new?project=${pid}`} className="btn-primary" style={{marginTop:12}}>Report first bug</Link>
              </div>
            ) : (
              <div className="bug-list">
                {filteredBugs.map(bug=>(
                  <Link to={`/bugs/${bug.id}`} className="bug-card" key={bug.id}>
                    <div className="bug-card-left">
                      <div className="bug-card-title">{bug.title}</div>
                      <div className="bug-card-meta">
                        {!bugTab && <Badge value={bug.status} type="status"/>}
                        <Badge value={bug.severity} type="severity"/>
                        <Badge value={bug.priority} type="priority"/>
                        <span className="bug-env">{bug.environment}</span>
                        {bug.jira_issue_key && <span className="badge badge-jira">⬡ {bug.jira_issue_key}</span>}
                      </div>
                    </div>
                    <div className="bug-card-right">
                      <span className="bug-id">#{bug.id}</span>
                      <span style={{fontSize:11,color:"var(--text-muted)"}}>
                        {bug.reporter.name} · {new Date(bug.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Test Cases tab (spreadsheet) ───────────────────────────────────── */}
      {activeTab==="testcases" && (
        <div className="sheet-page" style={{flex:1,minWidth:0}}>
          <div className="sheet-toolbar">
            <div style={{display:"flex",alignItems:"center",gap:10}}>
              <h1 className="sheet-title">Test Cases</h1>
              <span className="sheet-count">{rows.length} row{rows.length!==1?"s":""}</span>
              {tcPassed>0 && <span style={{fontSize:12,color:"#276749",fontWeight:600}}>✓ {tcPassed} passed</span>}
              {tcFailed>0 && <span style={{fontSize:12,color:"#c53030",fontWeight:600}}>✗ {tcFailed} failed</span>}
              {tcBlocked>0 && <span style={{fontSize:12,color:"#b7791f",fontWeight:600}}>⊘ {tcBlocked} blocked</span>}
            </div>
            <button className="btn-primary" onClick={addRow} disabled={addingRow} style={{minWidth:110}}>
              {addingRow?"Adding…":"+ Add Row"}
            </button>
          </div>

          {tcError && <div className="alert-error" style={{margin:"8px 20px",padding:"8px 14px",borderRadius:6}}>{tcError}</div>}

          <div className="sheet-scroll">
            {loadingTC ? <div className="spinner"><span>Loading…</span></div> : (
              <table className="sheet-table" cellSpacing={0}>
                <thead>
                  <tr>
                    <th className="sheet-th sheet-th-id">#</th>
                    {COLS.map(c=><th key={c.key} className="sheet-th" style={{width:c.width,minWidth:c.width}}>{c.label}</th>)}
                    <th className="sheet-th sheet-th-del"/>
                  </tr>
                </thead>
                <tbody>
                  {rows.length===0 && (
                    <tr><td colSpan={COLS.length+2} className="sheet-empty">No test cases — click <strong>+ Add Row</strong></td></tr>
                  )}
                  {rows.map((tc,ri)=>(
                    <tr key={tc.id} className={["sheet-row",savingId===tc.id?"sheet-row-saving":"",savedId===tc.id&&savingId!==tc.id?"sheet-row-saved":""].filter(Boolean).join(" ")}>
                      <td className="sheet-cell sheet-id-cell">TC-{tc.id}</td>
                      {COLS.map((col,ci)=>renderCell(tc,col,ri,ci))}
                      <td className="sheet-cell sheet-del-cell">
                        <button className="sheet-del-btn" onClick={()=>handleDeleteTC(tc.id)}>✕</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <button className="sheet-add-row-btn" onClick={addRow} disabled={addingRow}>{addingRow?"Adding…":"+ Add row"}</button>
          </div>
          <p className="sheet-hint">Click any cell to edit · Tab to move · Esc to cancel · auto-saves on blur</p>
        </div>
      )}

      {/* ── Jira modal ─────────────────────────────────────────────────────── */}
      {jiraPickerId!==null && (
        <div className="modal-backdrop" onClick={()=>setJiraPickerId(null)}>
          <div className="modal" style={{maxWidth:520}} onClick={e=>e.stopPropagation()}>
            <div className="modal-header">
              <h2>🔗 Link Jira Ticket</h2>
              <button className="modal-close" onClick={()=>setJiraPickerId(null)}>✕</button>
            </div>
            <div style={{display:"flex",gap:8,marginBottom:12}}>
              <input ref={jiraInputRef} className="input" placeholder="Search by key or summary…"
                value={jiraSearch} onChange={e=>setJiraSearch(e.target.value)}
                onKeyDown={e=>e.key==="Enter"&&searchJira()} style={{flex:1}} />
              <button className="btn-primary" onClick={searchJira} disabled={jiraLoading}>{jiraLoading?"…":"Search"}</button>
            </div>
            {jiraResults.length>0 ? (
              <div className="jira-dropdown">
                {jiraResults.map(r=>(
                  <button key={r.key} className="jira-dropdown-item" onClick={()=>pickJira(jiraPickerId,r)}>
                    <span className="jira-chip">{r.key}</span>
                    <span style={{flex:1,textAlign:"left"}}>{r.summary}</span>
                    <span style={{fontSize:11,color:"var(--text-muted)"}}>{r.status}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p style={{color:"var(--text-muted)",fontSize:13}}>{jiraSearch&&!jiraLoading?"No results found.":"Search Jira to link a ticket."}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
