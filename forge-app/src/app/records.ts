/** Persistent records kept in Forge storage, and their key layout. */
import type { Assumptions, ImpactAssessment } from '../domain/impact';
import type { Recommendation, Scenario, ScenarioId } from '../domain/scenarios';
import type { JiraIssue } from '../domain/types';

export interface ProjectRecord {
  projectKey: string;
  jiraProjectId: string;
  name: string;
  archlensProjectId: string;
  connectedAt: string;
  connectedBy: string;
  teamAccountIds: string[];
  defaultIssueTypeId: string | null;
  requirementLinks: Record<string, string[]>;
  sources: Array<{ sourceId: string; label: string; jobId: string; addedAt: string; addedBy: string }>;
  baselines: Array<{ snapshotId: string; version: number; label: string; createdAt: string; createdBy: string }>;
}

export type StageStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

export interface StageState {
  status: StageStatus;
  attempt: number;
  jobId: string | null;
  error: { code: string; message: string; retryable: boolean } | null;
  updatedAt: string;
}

export type AnalysisStatus = 'running' | 'ready' | 'partial' | 'failed';

export interface AnalysisRecord {
  id: string;
  projectKey: string;
  createdAt: string;
  createdBy: string;
  incomingText: string;
  incomingLabel: string | null;
  snapshotId: string;
  snapshotVersion: number;
  status: AnalysisStatus;
  stages: { scope: StageState; capability: StageState; jira: StageState };
  reportId: string | null;
  assumptions: Assumptions;
  decisionIds: string[];
}

export interface AnalysisOutputs {
  impact: ImpactAssessment;
  scenarios: Scenario[];
  recommendation: Recommendation;
  computedAt: string;
}

export interface JiraSnapshot {
  fetchedAt: string;
  issues: JiraIssue[];
}

export type DecisionOutcome = 'approved' | 'rejected' | 'needs_changes';

export interface ClientConfirmation {
  agreedBy: string;
  agreedOn: string;
  words: string;
  recordedBy: string;
  recordedAt: string;
}

export interface DecisionRecord {
  id: string;
  projectKey: string;
  analysisId: string;
  reportId: string | null;
  scenarioId: ScenarioId;
  outcome: DecisionOutcome;
  notes: string;
  decidedBy: string;
  decidedAt: string;
  assumptions: Assumptions;
  recommendedScenarioId: ScenarioId | null;
  jira: {
    requested: boolean;
    status: 'not_requested' | 'pending' | 'created' | 'failed';
    issueTypeId: string | null;
    summary: string | null;
    linkIssueKeys: string[];
    issueKey: string | null;
    linked: string[];
    error: string | null;
  };
  /** Append-only: the last entry is current, earlier ones are kept as corrections. */
  confirmations?: ClientConfirmation[];
}

export interface ActivityRecord {
  at: string;
  actor: string;
  type: string;
  message: string;
  refs: Record<string, string>;
}

export const keys = {
  project: (k: string) => `p:${k}`,
  analysis: (k: string, id: string) => `an:${k}:${id}`,
  analysisPrefix: (k: string) => `an:${k}:`,
  report: (k: string, id: string) => `anr:${k}:${id}`,
  capability: (k: string, id: string) => `anc:${k}:${id}`,
  jira: (k: string, id: string) => `anj:${k}:${id}`,
  outputs: (k: string, id: string) => `ano:${k}:${id}`,
  decision: (k: string, id: string) => `d:${k}:${id}`,
  decisionPrefix: (k: string) => `d:${k}:`,
  activity: (k: string, at: string, rand: string) => `log:${k}:${at.replace(/[^0-9]/g, '')}:${rand}`,
  activityPrefix: (k: string) => `log:${k}:`,
  check: (k: string, issueKey: string) => `chk:${k}:${issueKey}`,
  alert: (k: string, issueKey: string) => `alr:${k}:${issueKey}`,
  alertPrefix: (k: string) => `alr:${k}:`,
  checkPrefix: (k: string) => `chk:${k}:`,
};

/** A read-only scope check of one Jira issue (Rovo or the drift detector). Resumes across calls. */
export interface ScopeCheckRecord {
  issueKey: string;
  textDigest: string;
  snapshotId: string;
  snapshotVersion: number;
  jobId: string | null;
  reportId: string | null;
  status: 'running' | 'completed' | 'failed';
  error: string | null;
  startedAt: string;
}

export interface ScopeAlertFinding {
  claim: string;
  type: 'addition' | 'modification' | 'ambiguous';
  relatedRequirements: string[];
  clientQuote: string | null;
}

/** An issue the drift detector thinks changes the approved scope. Shown in ArchLens; nothing is written to Jira. */
export interface ScopeAlertRecord {
  issueKey: string;
  summary: string;
  createdAt: string;
  baselineVersion: number;
  verdict: 'new_scope' | 'contradicts_scope' | 'unclear';
  findings: ScopeAlertFinding[];
  dismissed: boolean;
}
