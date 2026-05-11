import { Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { User } from "./types";
import { fetchMe } from "./api";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import BugForm from "./pages/BugForm";
import BugDetail from "./pages/BugDetail";
import Settings from "./pages/Settings";
import TestCases from "./pages/TestCases";
import ProjectView from "./pages/ProjectView";

export const AuthContext = ({ user, setUser }: { user: User | null; setUser: (u: User | null) => void }) =>
  null;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = sessionStorage.getItem("token");
    if (!token) { setLoading(false); return; }
    fetchMe()
      .then(setUser)
      .catch(() => sessionStorage.removeItem("token"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="spinner" style={{ minHeight: "100vh" }}>
        <span>Loading…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login onLogin={setUser} />} />
        <Route path="/register" element={<Register onLogin={setUser} />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout user={user} onLogout={() => { sessionStorage.removeItem("token"); setUser(null); }}>
      <Routes>
        <Route path="/" element={<div className="page-scroll"><Dashboard user={user} /></div>} />
        <Route path="/projects/:projectId" element={<ProjectView user={user} />} />
        <Route path="/bugs/new" element={<div className="page-scroll"><BugForm user={user} /></div>} />
        <Route path="/bugs/:id" element={<div className="page-scroll"><BugDetail user={user} /></div>} />
        <Route path="/bugs/:id/edit" element={<div className="page-scroll"><BugForm user={user} /></div>} />
        <Route path="/settings" element={<div className="page-scroll"><Settings user={user} /></div>} />
        <Route path="/testcases" element={<TestCases />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
