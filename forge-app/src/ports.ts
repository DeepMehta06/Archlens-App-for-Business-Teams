/**
 * Boundaries between the workflow and the outside world. Forge adapters implement these on
 * the Atlassian platform; local adapters implement the same interfaces for development and
 * tests. The workflow code never knows which one it is talking to.
 */
import type { JiraIssue, JiraIssueType, JiraProject, JiraUser } from './domain/types';

export interface JiraPort {
  getProject(projectKey: string): Promise<JiraProject>;
  searchIssues(projectKey: string, maxResults?: number): Promise<JiraIssue[]>;
  getIssue(issueKey: string): Promise<JiraIssue | null>;
  findIssuesByLabel(projectKey: string, label: string): Promise<JiraIssue[]>;
  listAssignableUsers(projectKey: string): Promise<JiraUser[]>;
  listIssueTypes(projectKey: string): Promise<JiraIssueType[]>;
  createIssue(input: {
    projectKey: string;
    issueTypeId: string;
    summary: string;
    description: string;
    labels: string[];
  }): Promise<{ key: string; id: string }>;
  linkIssues(input: { type: string; inwardKey: string; outwardKey: string }): Promise<void>;
  setIssueProperty(issueKey: string, propertyKey: string, value: unknown): Promise<void>;
}

export interface StoragePort {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  listByPrefix<T>(prefix: string, limit?: number): Promise<Array<{ key: string; value: T }>>;
}

export interface RemoteRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH';
  path: string;
  body?: unknown;
  idempotencyKey?: string;
}

export interface RemoteResponse {
  status: number;
  body: unknown;
}

export interface RemoteTransport {
  request(remote: 'archlens' | 'adivirtus', request: RemoteRequest): Promise<RemoteResponse>;
}

export interface Clock {
  now(): Date;
}
