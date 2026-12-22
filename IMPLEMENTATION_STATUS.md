# Implementation status

Last verified: 2026-12-21. Everything below was run, not assumed. Nothing is deployed and no credentials are in the repo.

## Done and verified locally

| Area | State | Evidence |
|---|---|---|
| ArchLens backend `/forge/v1` API (FIT auth, tenant links, idempotency, jobs) | Done | 117 pytest tests pass in Docker |
| Skills service `forge_adapter` (capability jobs, team ratings, local fakes) | Done | 18 Django tests pass in Docker |
| Forge app backend: domain engines, workflow, resolvers, Rovo actions, adapters | Done | `tsc` clean, 29 vitest tests pass |
| Manifest (`jira:projectPage`, `rovo:agent`, 6 `action`s, remotes, scopes) | Written | Not linted: `forge lint` needs `forge login` |
| Custom UI (React, Vite, Tailwind v4, shadcn, Recharts), 12 tabs | Done | `npm run build:ui` succeeds; driven in Chrome against the local stack (connect, baseline, change analysis, simulator, gap dashboard, analytics, assessment, learning path) |
| Local E2E (20 steps, real Docker backends, mock Jira) | Done | `npm run e2e` -> "All 20 steps passed" |
| `scripts/dev.ps1`, `.env.example` files | Done | |

## Skills service features added (2026-12-21, later)

| Feature | Backend (`forge_adapter`) | Forge app | UI |
|---|---|---|---|
| Skill gap dashboard (categories, required vs actual, priority, root problem, business impact, member matrix, radar) | `services.team_coverage` extended, `priority_for` rule | `CoverageSkill` fields, Rovo `get-team-capability` enriched | Team Capabilities tab |
| Team analytics (distribution, heatmap, critical gaps, single points of failure) | `insights.team_analytics`, `GET /team-analytics` | `teamAnalytics`, Rovo `get-team-analytics` | Team Analytics tab |
| Skill assessments (AI-written quiz, server-side scoring, answer key never sent) | `assessments.py`, `generation.generate_questions`, `/assessments` | `requestAssessment`, `assessments`, `getAssessment`, `submitAssessment` | Assessments tab with player and results |
| Learning paths (ADDIE) with progress | `generation.generate_learning_path` (production uses Skills service' `ADDIEAgent`), `/learning-paths` | `startLearningPath`, `learningPaths`, `getLearningPath`, `setLearningProgress`, Rovo `get-learning-plans` | Close the Gap tab, "use in What-If" |
| Rovo coverage | | 6 read-only actions in total | |

Left out on purpose: the Judge0 code runner and editor, voice and file-upload chat, audio and video content generation, onboarding and login screens, HR organisation tables.

Caveats specific to these features:
- Production question generation (OpenAI) and learning paths (`ADDIEAgent`, CrewAI) have never run against real services. Locally both use fixtures whose text is prefixed `[fixture]`. The question-validation code is unit-tested; the prompts are not.
- Assessment competency is the difficulty-weighted share of correct answers from 5 questions per skill. It is a rough signal, flagged low-confidence below 5 questions, and is combined with manager ratings by Skills service' own `calculate_updated_score`.
- The learning path's projected competency is calculated from completed steps and the model's per-step estimates. It is labelled a projection; only a new assessment measures progress.
- Only the assessed person can open the questions, submit, or tick learning steps. This is enforced from the verified Forge token principal. It was verified locally with simulated principals, not inside Jira.
- Assessments and paths are stored per Forge installation, shared across Jira projects on the same site. The app filters them to the current project's team.

## Language model: Gemini (free tier) instead of OpenAI

- **ArchLens:** `LLM_PROVIDER=gemini` with `GEMINI_API_KEY` (new first-class provider; defaults `gemini-3.5-flash-lite` and `gemini-embedding-001`). Gemini is called through its OpenAI-compatible endpoint. Structured output uses JSON mode with the schema in the prompt plus ArchLens' existing validate-and-retry, because Gemini's strict JSON-schema mode can reject schemas Pydantic produces.
- **Skills service:** `LLM_PROVIDER=gemini` in settings points the existing OpenAI client at the Gemini endpoint (via `OPENAI_BASE_URL`), so the original skill-matrix code runs unchanged apart from two hard-coded model names that now read `SKILLS_CHAT_MODEL` / `SKILLS_EMBED_MODEL` (defaults unchanged: gpt-4o, ada-002). Embeddings request 1536 dimensions to fit the existing `vector(1536)` columns.
- **Thinking models:** `reasoning_effort=none` is sent for Gemini so hidden reasoning tokens cannot eat `max_tokens` and truncate the JSON.
- **ADDIE learning paths:** Skills service' own prompt builders and result validator are reused, but the prompt is sent straight to the model instead of through CrewAI (one JSON completion, same on both providers). The source is reported as `addie_prompt`.
- **Found while doing this:** Skills service' `requirements.txt` never listed `langchain-openai`, so its ADDIE module could not even be imported in a clean install. It is now pinned in `requirements-forge.txt`.
- **Free-tier limits:** Gemini's free tier is rate limited (requests per minute and per day, which change over time; check AI Studio). A capability analysis makes one call per changed requirement and each assessment one call per skill, so a demo is fine but heavy use can hit 429s. ArchLens reports these as "rate limiting"; Skills service assessments and paths surface a failed state you can retry. Also, free-tier prompts may be used by Google to improve its products, so do not send confidential client documents to the free tier in real use.
- **Not tested against the real Gemini API** (no key yet). Tested: request shape, URL, auth header, JSON mode, model names, error mapping and the production generation code with stubbed clients (5 new ArchLens tests, 4 new Skills service tests). The model names come from my knowledge and a docs lookup; confirm the current free model names in AI Studio.
- **Switching an existing database:** embeddings from `text-embedding-ada-002` and Gemini embeddings are not comparable. A Supabase taxonomy already embedded with OpenAI must be re-embedded; a fresh one is fine.

## Not done (needs the owner)

1. `forge login`, `forge register` (real app id), `forge lint`, `forge deploy`, `forge install --demo-site`.
2. Real services: a free Gemini API key (https://aistudio.google.com/apikey), Supabase URL and service key. The real-service tests have not been run.
3. Hosting both backends over HTTPS, then replacing the `*.invalid` remote base URLs in `forge-app/manifest.yml`.
4. The UI has only been run in local mode (mock Jira). It has not been loaded inside Jira, so the Custom UI CSP, the `@forge/bridge` invoke path and the Rovo agent are untested.
5. `rovo:mcp` (optional) is not implemented.
6. Submission items: video, Devpost text, installation link.
7. Open decisions in PLAN.md: GSAP/Vanta/Lenis (not added).

## Known limitations

- The local ArchLens model is a keyword fixture, so classifications depend on word overlap. The e2e input includes a line with no overlap to produce an "addition".
- ArchLens has no "removal" class. Removals appear as contradictions ("Needs clarification").
- The Jira snapshot is capped at 100 issues.
- The `frontend-design`/`impeccable` skills and shadcn MCP named in the owner rules were not available in this session. The UI uses the shadcn components copied from the ArchLens frontend.
