import { useEffect, useRef, useState } from "react";
import { searchJiraRequirements } from "../api";
import { JiraRequirement } from "../types";

interface Props {
  value: JiraRequirement | null;
  onChange: (req: JiraRequirement | null) => void;
  jiraConnected: boolean;
}

const TYPE_ICON: Record<string, string> = {
  Epic: "⚡",
  Story: "📖",
  Task: "✅",
  "User Story": "📖",
  Requirement: "📋",
};

export default function JiraRequirementPicker({ value, onChange, jiraConnected }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<JiraRequirement[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function handleInput(q: string) {
    setQuery(q);
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await searchJiraRequirements(q);
        setResults(data);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 350);
  }

  function select(req: JiraRequirement) {
    onChange(req);
    setQuery("");
    setOpen(false);
    setResults([]);
  }

  function clear() {
    onChange(null);
  }

  if (!jiraConnected) {
    return (
      <div style={{ padding: "8px 12px", background: "#f7fafc", border: "1px solid #e2e8f0", borderRadius: 8, fontSize: 13, color: "#718096" }}>
        ⚠️ Jira not connected — configure it in <strong>Settings</strong> to link requirements
      </div>
    );
  }

  return (
    <div ref={wrapperRef} style={{ position: "relative" }}>
      {value ? (
        <div className="requirement-selected">
          <span className="req-type-icon">{TYPE_ICON[value.type] ?? "📌"}</span>
          <div className="req-info">
            <span className="req-key">{value.key}</span>
            <span className="req-summary">{value.summary}</span>
            <span className="req-status">{value.status}</span>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <a href={value.url} target="_blank" rel="noreferrer" className="req-open-link" title="Open in Jira">↗</a>
            <button type="button" className="req-clear-btn" onClick={clear} title="Remove">✕</button>
          </div>
        </div>
      ) : (
        <>
          <input
            value={query}
            onChange={e => handleInput(e.target.value)}
            onFocus={() => { if (results.length > 0) setOpen(true); }}
            placeholder="Search stories, epics, tasks in Jira…"
            style={{ width: "100%" }}
          />
          {open && (
            <div className="req-dropdown">
              {loading && <div className="req-dropdown-item req-dropdown-info">Searching…</div>}
              {!loading && results.length === 0 && query.length > 0 && (
                <div className="req-dropdown-item req-dropdown-info">No results for "{query}"</div>
              )}
              {!loading && results.length === 0 && query.length === 0 && (
                <div className="req-dropdown-item req-dropdown-info">Type to search Jira requirements</div>
              )}
              {results.map(req => (
                <button
                  key={req.key}
                  type="button"
                  className="req-dropdown-item req-dropdown-btn"
                  onClick={() => select(req)}
                >
                  <span className="req-type-icon">{TYPE_ICON[req.type] ?? "📌"}</span>
                  <div className="req-info">
                    <span className="req-key">{req.key}</span>
                    <span className="req-summary">{req.summary}</span>
                  </div>
                  <span className="req-status">{req.status}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
