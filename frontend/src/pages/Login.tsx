import { useState, FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login } from "../api";
import { User } from "../types";

interface Props { onLogin: (u: User) => void; }

export default function Login({ onLogin }: Props) {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      sessionStorage.setItem("token", data.access_token);
      onLogin(data.user);
      nav("/");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo">🐛</div>
        <h2>QA Bug Tracker</h2>
        <p className="subtitle">Sign in to your account</p>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="form-group">
            <label>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" required />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required />
          </div>
          <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p style={{ textAlign: "center", marginTop: 16, fontSize: 13 }}>
          <Link to="/forgot-password" style={{ color: "var(--text-muted)" }}>Forgot password?</Link>
        </p>
        <p style={{ textAlign: "center", marginTop: 8, color: "var(--text-muted)", fontSize: 13 }}>
          No account? <Link to="/register">Register</Link>
        </p>
      </div>
    </div>
  );
}
