import { useState, FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

export default function ResetPassword() {
  const nav = useNavigate();
  const [form, setForm] = useState({ token: "", new_password: "", confirm: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (form.new_password !== form.confirm) {
      setError("Passwords do not match");
      return;
    }
    if (form.new_password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: form.token, new_password: form.new_password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Reset failed");
      setSuccess(true);
      setTimeout(() => nav("/login"), 2500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo">🔒</div>
        <h2>Reset Password</h2>
        <p className="subtitle">Enter your reset token and new password</p>

        {error && <div className="alert alert-error">{error}</div>}

        {success ? (
          <div className="alert alert-success">
            ✓ Password reset! Redirecting to login…
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="form-group">
              <label>Reset Token</label>
              <input
                value={form.token}
                onChange={e => set("token", e.target.value)}
                placeholder="Paste your reset token here"
                required
                style={{ fontFamily: "monospace", fontSize: 12 }}
              />
              <span style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4, display: "block" }}>
                Don't have one? <Link to="/forgot-password">Request a token</Link>
              </span>
            </div>
            <div className="form-group">
              <label>New Password</label>
              <input
                type="password"
                value={form.new_password}
                onChange={e => set("new_password", e.target.value)}
                placeholder="Min 8 characters"
                required
                minLength={8}
              />
            </div>
            <div className="form-group">
              <label>Confirm New Password</label>
              <input
                type="password"
                value={form.confirm}
                onChange={e => set("confirm", e.target.value)}
                placeholder="Re-enter new password"
                required
              />
            </div>
            <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
              {loading ? "Resetting…" : "Reset Password"}
            </button>
          </form>
        )}

        <p style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "var(--text-muted)" }}>
          <Link to="/login">← Back to login</Link>
        </p>
      </div>
    </div>
  );
}
