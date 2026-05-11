import { Bug, BugFilters, JiraConfig, JiraRequirement, Project, TestCase, TestCaseFilters, User } from "./types";

const BASE = "";

function token() {
  return sessionStorage.getItem("token");
}

function authHeaders() {
  return { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" };
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ── Auth ─────────────────────────────────────────────────────────────────────

export async function register(email: string, name: string, password: string, role = "qa") {
  const res = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, name, password, role }),
  });
  return handle<{ access_token: string; user: User }>(res);
}

export async function login(email: string, password: string) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return handle<{ access_token: string; user: User }>(res);
}

export async function fetchMe() {
  const res = await fetch(`${BASE}/auth/me`, { headers: authHeaders() });
  return handle<User>(res);
}

export async function fetchUsers() {
  const res = await fetch(`${BASE}/auth/users`, { headers: authHeaders() });
  return handle<User[]>(res);
}

// ── Bugs ─────────────────────────────────────────────────────────────────────

export async function fetchBugs(filters: BugFilters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => v !== undefined && v !== "" && params.set(k, String(v)));
  const res = await fetch(`${BASE}/bugs?${params}`, { headers: authHeaders() });
  return handle<Bug[]>(res);
}

export async function fetchBug(id: number) {
  const res = await fetch(`${BASE}/bugs/${id}`, { headers: authHeaders() });
  return handle<Bug>(res);
}

export async function createBug(data: Partial<Bug>) {
  const res = await fetch(`${BASE}/bugs`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<Bug>(res);
}

export async function updateBug(id: number, data: Partial<Bug>) {
  const res = await fetch(`${BASE}/bugs/${id}`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<Bug>(res);
}

export async function deleteBug(id: number) {
  const res = await fetch(`${BASE}/bugs/${id}`, { method: "DELETE", headers: authHeaders() });
  return handle<void>(res);
}

export async function syncBugWithJira(id: number) {
  const res = await fetch(`${BASE}/bugs/${id}/sync`, { method: "POST", headers: authHeaders() });
  return handle<{ success: boolean; jira_issue_key: string; jira_status: string; jira_url: string; error?: string }>(res);
}

// ── Jira ─────────────────────────────────────────────────────────────────────

export async function fetchJiraConfig() {
  const res = await fetch(`${BASE}/jira/config`, { headers: authHeaders() });
  return handle<JiraConfig | null>(res);
}

export async function saveJiraConfig(data: Omit<JiraConfig, "id" | "is_active">) {
  const res = await fetch(`${BASE}/jira/config`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<JiraConfig>(res);
}

export async function testJiraConnection(data: Omit<JiraConfig, "id" | "is_active">) {
  const res = await fetch(`${BASE}/jira/test`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<{ success: boolean; message: string }>(res);
}

export async function syncAllBugs() {
  const res = await fetch(`${BASE}/jira/sync-all`, { method: "POST", headers: authHeaders() });
  return handle<{ synced: number; results: unknown[] }>(res);
}

export async function searchJiraRequirements(q: string, projectKey = "") {
  const params = new URLSearchParams({ q, project_key: projectKey });
  const res = await fetch(`${BASE}/jira/requirements/search?${params}`, { headers: authHeaders() });
  return handle<JiraRequirement[]>(res);
}

// ── Projects ──────────────────────────────────────────────────────────────────

export async function fetchProjects() {
  const res = await fetch(`${BASE}/projects`, { headers: authHeaders() });
  return handle<Project[]>(res);
}

export async function createProject(data: Partial<Project>) {
  const res = await fetch(`${BASE}/projects`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<Project>(res);
}

export async function updateProject(id: number, data: Partial<Project>) {
  const res = await fetch(`${BASE}/projects/${id}`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<Project>(res);
}

export async function deleteProject(id: number) {
  const res = await fetch(`${BASE}/projects/${id}`, { method: "DELETE", headers: authHeaders() });
  return handle<void>(res);
}

// ── Test Cases ────────────────────────────────────────────────────────────────

export async function fetchTestCases(filters: TestCaseFilters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => v !== undefined && v !== "" && params.set(k, String(v)));
  const res = await fetch(`${BASE}/testcases?${params}`, { headers: authHeaders() });
  return handle<TestCase[]>(res);
}

export async function fetchTestCase(id: number) {
  const res = await fetch(`${BASE}/testcases/${id}`, { headers: authHeaders() });
  return handle<TestCase>(res);
}

export async function createTestCase(data: Partial<TestCase>) {
  const res = await fetch(`${BASE}/testcases`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<TestCase>(res);
}

export async function updateTestCase(id: number, data: Partial<TestCase>) {
  const res = await fetch(`${BASE}/testcases/${id}`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(data),
  });
  return handle<TestCase>(res);
}

export async function deleteTestCase(id: number) {
  const res = await fetch(`${BASE}/testcases/${id}`, { method: "DELETE", headers: authHeaders() });
  return handle<void>(res);
}
