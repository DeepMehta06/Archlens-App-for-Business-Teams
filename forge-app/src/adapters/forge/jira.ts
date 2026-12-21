/** JiraPort on the Forge platform. Every call runs as the current user, so Jira permissions apply. */
import api, { route } from '@forge/api';
import type { JiraIssue, JiraIssueType, JiraProject, JiraUser, StatusCategory } from '../../domain/types';
import type { JiraPort } from '../../ports';

const FIELDS = 'summary,description,status,issuetype,assignee,labels,issuelinks,duedate,updated';

export class JiraRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function json<T>(response: { ok: boolean; status: number; json(): Promise<any>; text(): Promise<string> }, what: string): Promise<T> {
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new JiraRequestError(response.status, `You do not have permission to ${what}.`);
    if (response.status === 404) throw new JiraRequestError(404, `Not found while trying to ${what}.`);
    throw new JiraRequestError(response.status, `Jira returned HTTP ${response.status} while trying to ${what}.`);
  }
  if (response.status === 204) return undefined as T;
  // PUT/POST calls such as issue properties answer 200/201 with an empty body
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

function category(key: string | undefined): StatusCategory {
  if (key === 'new' || key === 'indeterminate' || key === 'done') return key;
  return 'unknown';
}

/** Jira descriptions are Atlassian Document Format; keep only the readable text. */
export function adfToText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  const block = node.type === 'doc' || node.type === 'bulletList' || node.type === 'orderedList';
  return (node.content ?? []).map(adfToText).join(block ? '\n' : '');
}

export function mapIssue(raw: any): JiraIssue {
  const f = raw.fields ?? {};
  return {
    key: raw.key,
    id: raw.id,
    summary: f.summary ?? '',
    description: adfToText(f.description).trim(),
    status: f.status?.name ?? 'Unknown',
    statusCategory: category(f.status?.statusCategory?.key),
    issueType: f.issuetype?.name ?? 'Issue',
    assignee: f.assignee ? { accountId: f.assignee.accountId, displayName: f.assignee.displayName } : null,
    labels: f.labels ?? [],
    links: (f.issuelinks ?? []).flatMap((l: any) => {
      if (l.outwardIssue) return [{ type: l.type?.name ?? '', direction: 'outward' as const, description: l.type?.outward ?? '', key: l.outwardIssue.key }];
      if (l.inwardIssue) return [{ type: l.type?.name ?? '', direction: 'inward' as const, description: l.type?.inward ?? '', key: l.inwardIssue.key }];
      return [];
    }),
    dueDate: f.duedate ?? null,
    updated: f.updated ?? null,
  };
}

export function toAdf(text: string) {
  return {
    type: 'doc',
    version: 1,
    content: text.split('\n').map((line) => (line.trim() ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph', content: [] })),
  };
}

export class ForgeJira implements JiraPort {
  /** 'user' for the UI and Rovo (Jira permissions of the person apply); 'app' for events, which have no user. */
  constructor(private readonly as: 'user' | 'app' = 'user') {}

  private get jira() {
    return this.as === 'app' ? api.asApp() : api.asUser();
  }

  async getProject(projectKey: string): Promise<JiraProject> {
    const raw = await json<any>(await this.jira.requestJira(route`/rest/api/3/project/${projectKey}`), `read project ${projectKey}`);
    return { id: raw.id, key: raw.key, name: raw.name, description: raw.description || null, lead: raw.lead?.displayName ?? null };
  }

  private async search(jql: string, maxResults: number): Promise<JiraIssue[]> {
    const response = await this.jira.requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=${FIELDS}&maxResults=${String(maxResults)}`);
    const raw = await json<any>(response, 'search issues');
    return (raw.issues ?? []).map(mapIssue);
  }

  searchIssues(projectKey: string, maxResults = 100): Promise<JiraIssue[]> {
    return this.search(`project = "${projectKey}" ORDER BY updated DESC`, Math.min(maxResults, 100));
  }

  findIssuesByLabel(projectKey: string, label: string): Promise<JiraIssue[]> {
    return this.search(`project = "${projectKey}" AND labels = "${label}"`, 5);
  }

  async getIssue(issueKey: string): Promise<JiraIssue | null> {
    const response = await this.jira.requestJira(route`/rest/api/3/issue/${issueKey}?fields=${FIELDS}`);
    if (response.status === 404) return null;
    return mapIssue(await json<any>(response, `read ${issueKey}`));
  }

  async listAssignableUsers(projectKey: string): Promise<JiraUser[]> {
    const raw = await json<any[]>(await this.jira.requestJira(route`/rest/api/3/user/assignable/search?project=${projectKey}&maxResults=100`), 'list assignable users');
    return raw.filter((u) => u.accountType !== 'app').map((u) => ({ accountId: u.accountId, displayName: u.displayName, active: !!u.active }));
  }

  async listIssueTypes(projectKey: string): Promise<JiraIssueType[]> {
    const raw = await json<any>(await this.jira.requestJira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`), 'list issue types');
    return (raw.issueTypes ?? raw.values ?? []).map((t: any) => ({ id: String(t.id), name: t.name, subtask: !!t.subtask }));
  }

  async createIssue(input: { projectKey: string; issueTypeId: string; summary: string; description: string; labels: string[] }) {
    const response = await this.jira.requestJira(route`/rest/api/3/issue`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          project: { key: input.projectKey },
          issuetype: { id: input.issueTypeId },
          summary: input.summary,
          description: toAdf(input.description),
          labels: input.labels,
        },
      }),
    });
    const raw = await json<any>(response, 'create the change request');
    return { key: raw.key as string, id: String(raw.id) };
  }

  async linkIssues(input: { type: string; inwardKey: string; outwardKey: string }): Promise<void> {
    await json<void>(
      await this.jira.requestJira(route`/rest/api/3/issueLink`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: { name: input.type }, inwardIssue: { key: input.inwardKey }, outwardIssue: { key: input.outwardKey } }),
      }),
      `link ${input.inwardKey} to ${input.outwardKey}`,
    );
  }

  async setIssueProperty(issueKey: string, propertyKey: string, value: unknown): Promise<void> {
    await json<void>(
      await this.jira.requestJira(route`/rest/api/3/issue/${issueKey}/properties/${propertyKey}`, {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
      }),
      `store ArchLens references on ${issueKey}`,
    );
  }
}
