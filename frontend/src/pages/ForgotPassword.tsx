import { useState, FormEvent } from "react";
import { Link } from "react-router-dom";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Request failed");
      setResetToken(data.reset_token ?? "");
      setDone(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo">🔑</div>
        <h2>Forgot Password</h2>
        <p className="subtitle">Enter your email to get a reset token</p>

        {error && <div className="alert alert-error">{error}</div>}

        {done ? (
          <div>
            <div className="alert alert-success">
              Reset token generated — valid for <strong>1 hour</strong>.
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 13, fontWeight: 500, display: "block", marginBottom: 6 }}>
                Your reset token
              </label>
              <div style={{
                background: "#f7fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                padding: "10px 14px",
                fontFamily: "monospace",
                fontSize: 13,
                wordBreak: "break-all",
                color: "#2d3748",
              }}>
                {resetToken}
              </div>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
                Copy this token and use it on the reset password page.
              </p>
            </div>
            <Link to="/reset-password" className="btn btn-primary btn-full" style={{ display: "flex" }}>
              Go to Reset Password →
            </Link>
          </div>
        ) : (
          <form onSubmit={submit}>
            <div className="form-group">
              <label>Email address</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
              />
            </div>
            <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
              {loading ? "Sending…" : "Get Reset Token"}
            </button>
          </form>
        )}

        <p style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "var(--text-muted)" }}>
          Remembered it? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
