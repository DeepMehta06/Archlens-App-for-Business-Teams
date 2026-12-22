/** Validation for every payload that reaches the workflow from the UI or Rovo. */
import { z } from 'zod';

const requestId = z.string().regex(/^[A-Za-z0-9._:-]{8,100}$/, 'requestId must be 8-100 safe characters');
const id = z.string().min(1).max(120);
const issueKey = z.string().regex(/^[A-Z][A-Z0-9_]{1,49}-\d{1,9}$/, 'Invalid Jira issue key');
const uuid = z.string().uuid();
const findingKey = z.string().regex(/^F\d{1,4}$/);

export const assumptionsSchema = z
  .object({
    includedFindingIds: z.array(findingKey).max(200).optional(),
    effortDays: z.record(findingKey, z.number().min(0).max(10_000)).optional(),
    capacityDaysPerWeek: z.number().min(0).max(10_000).optional(),
    addedCapacityDaysPerWeek: z.number().min(0).max(10_000).optional(),
    specialistSkills: z.array(z.string().min(1).max(200)).max(100).optional(),
    deferredRequirementIds: z.array(id).max(200).optional(),
    deferredEffortDays: z.number().min(0).max(10_000).optional(),
    skillOverrides: z.record(z.string().min(1).max(200), z.number().int().min(0).max(100)).optional(),
    targetWeeks: z.number().min(0).max(520).optional(),
  })
  .strict();

export const schemas = {
  overview: z.object({}).strict(),
  connectProject: z.object({ myName: z.string().max(120).optional() }).strict(),
  addScopeDocument: z.object({ text: z.string().min(1).max(200_000), label: z.string().min(1).max(200), me: z.string().max(120).optional(), requestId }).strict(),
  transcribeFile: z.object({ dataBase64: z.string().min(1).max(466_672).regex(/^[A-Za-z0-9+/]+={0,2}$/), format: z.enum(['wav', 'mp3', 'ogg', 'm4a', 'aac', 'flac', 'pdf', 'png', 'jpg', 'webp']) }).strict(),
  scopeJob: z.object({ jobId: id }).strict(),
  ledger: z.object({}).strict(),
  ledgerItem: z.object({ itemId: id }).strict(),
  setApproval: z.object({ itemId: id, approval: z.enum(['approved', 'rejected', 'needs_review']) }).strict(),
  freezeBaseline: z.object({ label: z.string().max(200).optional(), requestId }).strict(),
  baselines: z.object({}).strict(),
  linkRequirement: z.object({ requirementId: id, issueKey, unlink: z.boolean().optional() }).strict(),
  team: z.object({}).strict(),
  setTeam: z.object({ accountIds: z.array(z.string().min(1).max(128)).max(100) }).strict(),
  rateSkills: z.object({ accountId: z.string().min(1).max(128), skills: z.array(z.object({ skillName: z.string().min(1).max(200), competency: z.number().int().min(0).max(100) }).strict()).max(200) }).strict(),
  taxonomy: z.object({}).strict(),
  startAnalysis: z.object({ incomingText: z.string().min(1).max(50_000), label: z.string().max(200).optional(), snapshotId: id.optional(), requestId }).strict(),
  advanceAnalysis: z.object({ analysisId: id }).strict(),
  getAnalysis: z.object({ analysisId: id }).strict(),
  listAnalyses: z.object({}).strict(),
  retryStage: z.object({ analysisId: id, stage: z.enum(['scope', 'capability', 'jira']) }).strict(),
  updateAssumptions: z.object({ analysisId: id, assumptions: assumptionsSchema }).strict(),
  recordDecision: z
    .object({
      analysisId: id,
      scenarioId: z.enum(['A', 'B', 'C', 'D']),
      outcome: z.enum(['approved', 'rejected', 'needs_changes']),
      notes: z.string().max(4000),
      requestId,
      changeRequest: z.object({ issueTypeId: z.string().regex(/^\d{1,20}$/), summary: z.string().min(3).max(250), linkIssueKeys: z.array(issueKey).max(50) }).strict().optional(),
    })
    .strict(),
  retryDecisionJira: z.object({ decisionId: id }).strict(),
  recordClientConfirmation: z
    .object({
      decisionId: id,
      agreedBy: z.string().trim().min(2).max(120),
      agreedOn: z.string().date(),
      words: z.string().trim().min(2).max(2000),
    })
    .strict(),
  scopeReceipt: z.object({ decisionId: id }).strict(),
  decisions: z.object({}).strict(),
  workItems: z.object({}).strict(),
  teamAnalytics: z.object({}).strict(),
  scopeAlerts: z.object({}).strict(),
  dismissScopeAlert: z.object({ issueKey: z.string().regex(/^[A-Z][A-Z0-9_]{1,49}-[0-9]{1,9}$/) }).strict(),
  requestAssessment: z
    .object({
      accountId: z.string().min(1).max(128),
      skills: z.array(z.object({ skillName: z.string().min(1).max(200), category: z.string().max(60).optional(), requiredLevel: z.number().int().min(0).max(100).optional() }).strict()).min(1).max(5),
      title: z.string().max(300).optional(),
      context: z.string().max(2000).optional(),
      requestId,
    })
    .strict(),
  assessments: z.object({}).strict(),
  getAssessment: z.object({ assessmentId: uuid }).strict(),
  submitAssessment: z
    .object({ assessmentId: uuid, answers: z.record(z.string().min(1).max(200), z.number().int().min(0).max(3)).refine((a) => Object.keys(a).length <= 60, 'Too many answers') })
    .strict(),
  startLearningPath: z
    .object({
      accountId: z.string().min(1).max(128),
      skillName: z.string().min(1).max(200),
      category: z.string().max(60).optional(),
      currentCompetency: z.number().int().min(0).max(100),
      targetCompetency: z.number().int().min(1).max(100),
      priority: z.enum(['critical', 'high', 'medium', 'low']).optional(),
      context: z.string().max(2000).optional(),
      rootProblem: z.string().max(1000).optional(),
      requestId,
    })
    .strict()
    .refine((v) => v.targetCompetency > v.currentCompetency, { message: 'The target must be above the current level', path: ['targetCompetency'] }),
  learningPaths: z.object({}).strict(),
  getLearningPath: z.object({ pathId: uuid }).strict(),
  setLearningProgress: z.object({ pathId: uuid, completedNodes: z.array(z.number().int().min(1).max(50)).max(50) }).strict(),
  activity: z.object({ limit: z.number().int().min(1).max(200).optional() }).strict(),
} as const;

export type HandlerName = keyof typeof schemas;
