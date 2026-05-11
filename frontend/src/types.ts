export interface User {
  id: number;
  email: string;
  name: string;
  role: "qa" | "admin" | "developer";
  created_at: string;
}

export interface Bug {
  id: number;
  project_id: number | null;
  title: string;
  description: string;
  steps_to_reproduce: string;
  expected_behavior: string;
  actual_behavior: string;
  environment: "dev" | "staging" | "production";
  severity: "critical" | "high" | "medium" | "low";
  priority: "p1" | "p2" | "p3" | "p4";
  status: "open" | "in_progress" | "fixed" | "resolved" | "closed";
  reporter: User;
  assignee: User | null;
  jira_requirement_key: string | null;
  jira_requirement_summary: string | null;
  jira_issue_key: string | null;
  jira_status: string | null;
  jira_url: string | null;
  jira_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JiraRequirement {
  key: string;
  summary: string;
  status: string;
  type: string;
  url: string;
}

export interface JiraConfig {
  id: number;
  domain: string;
  email: string;
  project_key: string;
  issue_type: string;
  is_active: boolean;
}

export interface Project {
  id: number;
  name: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface TestCase {
  project_id: number | null;
  id: number;
  title: string;
  description: string;
  scenario: string;
  preconditions: string;
  steps: string;
  test_data: string;
  expected_result: string;
  actual_result: string;
  status: "draft" | "active" | "passed" | "failed" | "blocked" | "deprecated";
  priority: "p1" | "p2" | "p3" | "p4";
  remarks: string;
  jira_ticket_key: string | null;
  jira_ticket_summary: string | null;
  jira_ticket_url: string | null;
  reporter: User;
  created_at: string;
  updated_at: string;
}

export interface TestCaseFilters {
  project_id?: number;
  status?: string;
  priority?: string;
  search?: string;
}

export interface BugFilters {
  project_id?: number;
  status?: string;
  severity?: string;
  priority?: string;
  environment?: string;
  search?: string;
  reporter?: string;
}
