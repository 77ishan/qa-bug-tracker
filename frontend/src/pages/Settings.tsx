import { useEffect, useState, FormEvent } from "react";
import { fetchJiraConfig, saveJiraConfig, syncAllBugs, testJiraConnection } from "../api";
import { JiraConfig, User } from "../types";

interface Props { user: User; }

export default function Settings({ user }: Props) {
  const [config, setConfig] = useState<JiraConfig | null>(null);
  const [form, setForm] = useState({
    domain: "",
    email: "",
    api_token: "",
    project_key: "",
    issue_type: "Bug",
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    fetchJiraConfig().then(cfg => {
      if (cfg) {
        setConfig(cfg);
        setForm(f => ({
          ...f,
          domain: cfg.domain,
          email: cfg.email,
          project_key: cfg.project_key,
          issue_type: cfg.issue_type,
        }));
      }
    });
  }, []);

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function testConnection() {
    setMsg(null);
    setTesting(true);
    try {
      const result = await testJiraConnection(form);
      setMsg({ ok: result.success, text: result.message });
    } catch (e: unknown) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Connection failed" });
    } finally {
      setTesting(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const saved = await saveJiraConfig(form);
      setConfig(saved);
      setMsg({ ok: true, text: "Jira configuration saved successfully!" });
    } catch (e: unknown) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Save failed" });
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncAll() {
    setMsg(null);
    setSyncing(true);
    try {
      const result = await syncAllBugs();
      setMsg({ ok: true, text: `Synced ${result.synced} bugs with Jira.` });
    } catch (e: unknown) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Sync failed" });
    } finally {
      setSyncing(false);
    }
  }

  if (user.role !== "admin") {
    return (
      <div className="page-body">
        <div className="alert alert-error">Admin access required to view settings.</div>
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <h1>Settings</h1>
      </div>
      <div className="page-body">
        <div className="settings-section">
          <h2>Jira Integration</h2>
          <p className="desc">
            Connect your Jira Cloud workspace to push bugs as Jira issues and sync their status back automatically.
          </p>

          <div className="alert alert-info" style={{ marginBottom: 24 }}>
            <strong>How to get your Jira API token:</strong>
            <ol style={{ marginTop: 8, paddingLeft: 18, lineHeight: 2 }}>
              <li>Go to <strong>id.atlassian.com → Security → API tokens</strong></li>
              <li>Click <strong>"Create API token"</strong>, give it a label (e.g. "QA Tracker")</li>
              <li>Copy the token and paste it below</li>
              <li>Your domain is <code>yourcompany.atlassian.net</code></li>
              <li>Find your project key in Jira (e.g. <code>BUG</code>, <code>QA</code>, <code>TEST</code>)</li>
            </ol>
          </div>

          {msg && (
            <div className={`alert ${msg.ok ? "alert-success" : "alert-error"}`}>
              {msg.text}
            </div>
          )}

          {config && (
            <div className="alert alert-success" style={{ marginBottom: 16 }}>
              ✓ Jira connected to <strong>{config.domain}</strong> — project <strong>{config.project_key}</strong>
            </div>
          )}

          <form onSubmit={save}>
            <div className="form-group">
              <label>Jira Domain</label>
              <input
                value={form.domain}
                onChange={e => set("domain", e.target.value)}
                placeholder="yourcompany.atlassian.net"
                required
              />
            </div>
            <div className="form-group">
              <label>Jira Email</label>
              <input
                type="email"
                value={form.email}
                onChange={e => set("email", e.target.value)}
                placeholder="you@yourcompany.com"
                required
              />
            </div>
            <div className="form-group">
              <label>API Token</label>
              <input
                type="password"
                value={form.api_token}
                onChange={e => set("api_token", e.target.value)}
                placeholder="Paste your Jira API token"
                required
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Project Key</label>
                <input
                  value={form.project_key}
                  onChange={e => set("project_key", e.target.value.toUpperCase())}
                  placeholder="BUG"
                  required
                />
              </div>
              <div className="form-group">
                <label>Issue Type</label>
                <select value={form.issue_type} onChange={e => set("issue_type", e.target.value)}>
                  <option value="Bug">Bug</option>
                  <option value="Task">Task</option>
                  <option value="Story">Story</option>
                </select>
              </div>
            </div>

            <div className="actions-row">
              <button type="button" className="btn btn-ghost" onClick={testConnection} disabled={testing}>
                {testing ? "Testing…" : "Test Connection"}
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : "Save Configuration"}
              </button>
            </div>
          </form>

          {config && (
            <div style={{ marginTop: 32, paddingTop: 24, borderTop: "1px solid var(--border)" }}>
              <h2>Bulk Sync</h2>
              <p className="desc">Pull the latest status for all bugs linked to Jira issues.</p>
              <button className="btn btn-success" onClick={handleSyncAll} disabled={syncing}>
                {syncing ? "Syncing…" : "↻ Sync All Bugs with Jira"}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
