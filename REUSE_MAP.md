# Reuse map

| Capability | Reused from | How |
|---|---|---|
| Requirement extraction, evidence verification, ledger, snapshots | ArchLens `services/` | `/forge/v1` routes call the existing route functions and services |
| Change detection (comparison against a baseline) | ArchLens `change_detection.py` | One additive line: results also store `incoming_units` |
| Prompts and evaluation | ArchLens `prompts/*.txt` | Unchanged |
| Job tracking | ArchLens `Job` model | Reused for ingestion and comparison |
| Ideal skill matrix per requirement | Skills service `generate_ideal_skill_matrix` | Called once per changed requirement |
| Skill gap per member | Skills service `generate_skill_gap_dashboard` | New optional `ideal_skill_matrix` parameter, default behaviour unchanged (tested) |
| Score combination, taxonomy, level bands, gap threshold 70 | Skills service `calculate_updated_score`, `INITIAL_SKILLS_TAXONOMY`, `COMPETENCY_RANGES` | Called |
| shadcn components, badges, evidence quote pattern | ArchLens frontend | Copied into `forge-app/static/ui` (GSAP, Vanta, Lenis, three.js not copied) |
| Learning path design (ADDIE) | Skills service `ADDIEAgent` prompt builders and `_validate_and_clean_result` | Reused unchanged; the prompt goes straight to the model (no CrewAI run); fixture locally |
| Assessment question generation | The configured chat model (Gemini or OpenAI) | New, smaller prompt and strict validation. Skills service' CrewAI question pipeline is bound to Supabase tables and was not reused |
| Gap dashboard fields (root problem, business impact) | `generate_skill_gap_dashboard` output | Passed through |
| Team analytics | Skills service level bands and 70-point threshold | Aggregation is new (Skills service' HR engine is organisation and Supabase based) |
| Chat/RAG assistant (`ai-main`) | - | Intentionally not integrated |

New code: FIT auth and tenant tables (both backends), OpenAI provider, fixture model, team aggregation and the `unassessed` status, all of `forge-app/`.
