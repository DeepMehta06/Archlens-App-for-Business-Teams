/** Shapes exchanged with the ArchLens and AdiVirtus Forge adapters and with Jira. */

export type Classification = 'already_covered' | 'new_requirement' | 'contradiction' | 'unclear';
export type ScopeChangeType = 'unchanged' | 'addition' | 'modification' | 'ambiguous';

export interface EvidenceQuote {
  quote: string | null;
  speaker?: string | null;
  speaker_role?: string | null;
  verification_status?: string | null;
  source_id?: string | null;
  chunk_id?: string | null;
}

export interface BaselineRequirement {
  id: string;
  display_id: string;
  item_type: string;
  title: string;
  description: string;
  evidence_status: string;
  evidence: EvidenceQuote[];
}

export interface ScopeFinding {
  index: number;
  incoming_claim: string;
  classification: Classification;
  scope_change_type: ScopeChangeType;
  explanation: string;
  confidence: 'low' | 'medium' | 'high';
  original_requirements: BaselineRequirement[];
  incoming_evidence: {
    quote: string | null;
    unit_numbers: number[];
    verified: boolean;
    source_id: string | null;
    source_label: string | null;
  };
  candidate_item_id: string | null;
  provenance: Record<string, unknown>;
}

export interface ChangeReport {
  id: string;
  project_id: string;
  snapshot_id: string;
  snapshot_version: number | null;
  source_id: string | null;
  created_at: string;
  model: string;
  findings: ScopeFinding[];
  invalid_ids_removed: number;
  retrieval_mode: string | null;
}

export type SkillStatus = 'covered' | 'below_target' | 'gap' | 'missing' | 'unassessed';

export interface CoverageSkill {
  skill_key: string;
  skill_id: string | null;
  name: string;
  category: string;
  required_level: number;
  required_by: string[];
  taxonomy_matched: boolean;
  status: SkillStatus;
  best_competency: number | null;
  best_level: string | null;
  best_member: { account_id: string; display_name: string } | null;
  evidence_sources: string[];
  gap: number | null;
  specialist_recommended: boolean;
  priority?: SkillPriority;
  root_problems?: Array<{ member: string; text: string; evidence: string | null }>;
  business_impact?: string | null;
  descriptions?: string[];
}

export type SkillPriority = 'critical' | 'high' | 'medium' | 'none' | 'unknown';

export interface CategorySummary {
  category: string;
  skills: number;
  covered: number;
  gaps: number;
  unassessed: number;
  average_required: number;
  average_best: number | null;
}

export interface CapabilityResult {
  required: {
    skills: Array<{ skill_key: string; name: string; category: string; required_level: number; required_by: string[] }>;
    per_requirement: Array<{ requirement_id: string; skills: string[] }>;
  };
  coverage: {
    skills: CoverageSkill[];
    members: Array<{
      account_id: string;
      display_name: string;
      assessed_skills: number;
      adivirtus_gaps: Array<{ skill: string; competency: number; required_level: number; gap: number }>;
      average_competency: number | null;
      skills?: Record<string, { competency: number; sources: string[] }>;
    }>;
    categories?: CategorySummary[];
    unknown_members: string[];
    summary: {
      covered: number;
      below_target: number;
      gap: number;
      missing: number;
      unassessed: number;
      required_skills: number;
      coverage_ratio: number | null;
      assessed_ratio: number | null;
      gap_threshold: number;
    };
  };
}

export type StatusCategory = 'new' | 'indeterminate' | 'done' | 'unknown';

export interface JiraIssueLink {
  type: string;
  direction: 'inward' | 'outward';
  description: string;
  key: string;
}

export interface JiraIssue {
  key: string;
  id: string;
  summary: string;
  /** plain text of the Jira description; empty when there is none */
  description: string;
  status: string;
  statusCategory: StatusCategory;
  issueType: string;
  assignee: { accountId: string; displayName: string } | null;
  labels: string[];
  links: JiraIssueLink[];
  dueDate: string | null;
  updated: string | null;
}

export interface JiraProject {
  id: string;
  key: string;
  name: string;
  description: string | null;
  lead: string | null;
}

export interface JiraUser {
  accountId: string;
  displayName: string;
  active: boolean;
}

export interface JiraIssueType {
  id: string;
  name: string;
  subtask: boolean;
}
