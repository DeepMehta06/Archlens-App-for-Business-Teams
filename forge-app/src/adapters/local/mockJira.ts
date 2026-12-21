/**
 * LOCAL MOCK of Jira for development and tests only. Implements JiraPort over an in-memory or
 * JSON-file store seeded with a clearly fictional sample project. Never imported by src/index.ts.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { JiraIssue, JiraIssueType, JiraProject, JiraUser } from '../../domain/types';
import type { JiraPort } from '../../ports';

interface MockState {
  projects: JiraProject[];
  users: JiraUser[];
  issueTypes: JiraIssueType[];
  issues: JiraIssue[];
  properties: Record<string, Record<string, unknown>>;
  nextId: number;
}

export function sampleJiraState(): MockState {
  const user = (accountId: string, displayName: string): JiraUser => ({ accountId, displayName, active: true });
  const users = [user('mock-asha', 'Asha Rao (sample)'), user('mock-ben', 'Ben Okafor (sample)'), user('mock-chen', 'Chen Li (sample)'), user('mock-dana', 'Dana Kapoor (sample)')];
  const issue = (n: number, summary: string, status: string, cat: JiraIssue['statusCategory'], assignee: JiraUser | null, links: JiraIssue['links'] = []): JiraIssue => ({
    key: `PAY-${n}`,
    id: String(10000 + n),
    summary,
    description: '',
    status,
    statusCategory: cat,
    issueType: 'Task',
    assignee: assignee ? { accountId: assignee.accountId, displayName: assignee.displayName } : null,
    labels: [],
    links,
    dueDate: null,
    updated: '2026-12-18T10:00:00.000Z',
  });
  return {
    projects: [{ id: '10100', key: 'PAY', name: 'Clinic Booking App (sample)', description: 'Sample project for local development.', lead: 'Asha Rao (sample)' }],
    users,
    issueTypes: [
      { id: '10001', name: 'Task', subtask: false },
      { id: '10002', name: 'Story', subtask: false },
      { id: '10003', name: 'Sub-task', subtask: true },
    ],
    issues: [
      issue(1, 'Online appointment booking flow', 'Done', 'done', users[0]),
      issue(2, 'Doctor approval before booking confirmation', 'In Progress', 'indeterminate', users[1], [{ type: 'Blocks', direction: 'outward', description: 'blocks', key: 'PAY-3' }]),
      issue(3, 'UPI advance payment at booking', 'To Do', 'new', users[0], [{ type: 'Blocks', direction: 'inward', description: 'is blocked by', key: 'PAY-2' }]),
      issue(4, 'WhatsApp appointment reminders', 'In Progress', 'indeterminate', users[2]),
      issue(5, 'Cancellation and refund rules', 'To Do', 'new', null),
      issue(6, 'Release plan for 8 week delivery', 'To Do', 'new', users[3]),
      issue(7, 'Clinic admin dashboard', 'To Do', 'new', users[2]),
      issue(8, 'QA test plan for booking and payments', 'To Do', 'new', users[1]),
    ],
    properties: {},
    nextId: 20000,
  };
}

export class MockJira implements JiraPort {
  private state: MockState;

  constructor(private readonly path?: string, seed: MockState = sampleJiraState()) {
    this.state = path && existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : seed;
    this.save();
  }

  private save() {
    if (!this.path) return;
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.state, null, 1));
  }

  private project(key: string): JiraProject {
    const project = this.state.projects.find((p) => p.key === key);
    if (!project) throw Object.assign(new Error(`Not found while trying to read project ${key}.`), { status: 404 });
    return project;
  }

  async getProject(projectKey: string) {
    return { ...this.project(projectKey) };
  }

  async searchIssues(projectKey: string, maxResults = 100) {
    this.project(projectKey);
    return this.state.issues.filter((i) => i.key.startsWith(`${projectKey}-`)).slice(0, maxResults).map((i) => structuredClone(i));
  }

  async getIssue(issueKey: string) {
    const issue = this.state.issues.find((i) => i.key === issueKey);
    return issue ? structuredClone(issue) : null;
  }

  async findIssuesByLabel(projectKey: string, label: string) {
    return (await this.searchIssues(projectKey)).filter((i) => i.labels.includes(label));
  }

  async listAssignableUsers(projectKey: string) {
    this.project(projectKey);
    return this.state.users.map((u) => ({ ...u }));
  }

  async listIssueTypes(projectKey: string) {
    this.project(projectKey);
    return this.state.issueTypes.map((t) => ({ ...t }));
  }

  async createIssue(input: { projectKey: string; issueTypeId: string; summary: string; description: string; labels: string[] }) {
    this.project(input.projectKey);
    const type = this.state.issueTypes.find((t) => t.id === input.issueTypeId);
    if (!type) throw Object.assign(new Error('Jira returned HTTP 400 while trying to create the change request.'), { status: 400 });
    const n = this.state.issues.filter((i) => i.key.startsWith(`${input.projectKey}-`)).length + 1;
    const issue: JiraIssue = {
      key: `${input.projectKey}-${n}`,
      id: String(this.state.nextId++),
      summary: input.summary,
      description: input.description,
      status: 'To Do',
      statusCategory: 'new',
      issueType: type.name,
      assignee: null,
      labels: input.labels,
      links: [],
      dueDate: null,
      updated: new Date().toISOString(),
    };
    this.state.issues.push(issue);
    this.state.properties[issue.key] = { description: input.description };
    this.save();
    return { key: issue.key, id: issue.id };
  }

  async linkIssues(input: { type: string; inwardKey: string; outwardKey: string }) {
    const inward = this.state.issues.find((i) => i.key === input.inwardKey);
    const outward = this.state.issues.find((i) => i.key === input.outwardKey);
    if (!inward || !outward) throw Object.assign(new Error('Not found while trying to link issues.'), { status: 404 });
    inward.links.push({ type: input.type, direction: 'outward', description: 'relates to', key: outward.key });
    outward.links.push({ type: input.type, direction: 'inward', description: 'relates to', key: inward.key });
    this.save();
  }

  async setIssueProperty(issueKey: string, propertyKey: string, value: unknown) {
    this.state.properties[issueKey] = { ...(this.state.properties[issueKey] ?? {}), [propertyKey]: value };
    this.save();
  }

  property(issueKey: string, propertyKey: string) {
    return this.state.properties[issueKey]?.[propertyKey];
  }
}
