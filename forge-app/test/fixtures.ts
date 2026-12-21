/** Deterministic test data shaped exactly like the two backends' /forge/v1 responses. */
import type { CapabilityResult, ChangeReport } from '../src/domain/types';

export const report: ChangeReport = {
  id: 'rpt_test1',
  project_id: 'prj_test',
  snapshot_id: 'snp_1',
  snapshot_version: 1,
  source_id: 'src_incoming',
  created_at: '2026-12-21T10:00:00Z',
  model: 'fixture-deterministic',
  invalid_ids_removed: 0,
  retrieval_mode: 'bm25_only',
  findings: [
    {
      index: 0,
      incoming_claim: 'Add a payment gateway with credit cards and refunds',
      classification: 'new_requirement',
      scope_change_type: 'addition',
      explanation: '[fixture] no baseline item shares its key terms.',
      confidence: 'high',
      original_requirements: [],
      incoming_evidence: { quote: 'Add a payment gateway with credit cards and refunds.', unit_numbers: [1], verified: true, source_id: 'src_incoming', source_label: 'Incoming request' },
      candidate_item_id: 'itm_new1',
      provenance: { classified_by: 'fixture-deterministic' },
    },
    {
      index: 1,
      incoming_claim: 'Timeline ab 12 weeks kar do',
      classification: 'contradiction',
      scope_change_type: 'modification',
      explanation: '[fixture] numbers differ from CON-001 (8 vs 12).',
      confidence: 'high',
      original_requirements: [
        {
          id: 'itm_timeline',
          display_id: 'CON-001',
          item_type: 'constraint',
          title: 'Timeline 8 weeks',
          description: 'Delivery release plan within 8 weeks.',
          evidence_status: 'explicit',
          evidence: [{ quote: 'Dr. Mehra: Timeline 8 weeks hai, budget 1.5 lakh se zyada nahi', speaker: 'Dr. Mehra', speaker_role: 'client', verification_status: 'verified' }],
        },
      ],
      incoming_evidence: { quote: 'Timeline ab 12 weeks kar do.', unit_numbers: [2], verified: true, source_id: 'src_incoming', source_label: 'Incoming request' },
      candidate_item_id: null,
      provenance: { classified_by: 'fixture-deterministic' },
    },
    {
      index: 2,
      incoming_claim: 'Reminders on WhatsApp',
      classification: 'already_covered',
      scope_change_type: 'unchanged',
      explanation: '[fixture] term overlap 0.67 with REQ-004.',
      confidence: 'high',
      original_requirements: [],
      incoming_evidence: { quote: 'Reminders WhatsApp pe hi.', unit_numbers: [3], verified: true, source_id: 'src_incoming', source_label: 'Incoming request' },
      candidate_item_id: null,
      provenance: {},
    },
  ],
};

export const capability: CapabilityResult = {
  required: {
    skills: [],
    per_requirement: [
      { requirement_id: 'F1', skills: ['Payment Systems', 'API Development', 'Financial Regulations'] },
      { requirement_id: 'F2', skills: [] },
    ],
  },
  coverage: {
    skills: [
      { skill_key: 'payment systems', skill_id: 'payment_systems', name: 'Payment Systems', category: 'domain_knowledge', required_level: 80, required_by: ['F1'], taxonomy_matched: true, status: 'covered', best_competency: 85, best_level: 'Expert', best_member: { account_id: 'mock-asha', display_name: 'Asha' }, evidence_sources: ['manager_rating'], gap: 0, specialist_recommended: false },
      { skill_key: 'api development', skill_id: 'api_development', name: 'API Development', category: 'technical_skills', required_level: 70, required_by: ['F1'], taxonomy_matched: true, status: 'gap', best_competency: 50, best_level: 'Intermediate', best_member: { account_id: 'mock-ben', display_name: 'Ben' }, evidence_sources: ['manager_rating'], gap: 20, specialist_recommended: false },
      { skill_key: 'financial regulations', skill_id: 'financial_regulations', name: 'Financial Regulations', category: 'domain_knowledge', required_level: 75, required_by: ['F1'], taxonomy_matched: true, status: 'unassessed', best_competency: null, best_level: null, best_member: null, evidence_sources: [], gap: null, specialist_recommended: false },
    ],
    members: [],
    unknown_members: [],
    summary: { covered: 1, below_target: 0, gap: 1, missing: 0, unassessed: 1, required_skills: 3, coverage_ratio: 0.5, assessed_ratio: 0.667, gap_threshold: 70 },
  },
};
