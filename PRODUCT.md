# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Primary: delivery and account managers on services teams and agencies (confirmed). Their situation: a client or stakeholder asks for something new or changes what was agreed, usually in a chat, email or WhatsApp message (English or Hinglish), and the team has no proof of what was signed off. Their job: decide what to do about the change (accept, add resources, move work, defer) and defend that decision with evidence.

Other people who appear, not designed for first: engineers and team leads who are rated or assessed on skills; legal and support teams working in Jira Service Management (the demo site is a Commercial Legal Service Desk). Not confirmed as audiences: clients themselves, executives.

## Product Purpose
ArchLens for Jira keeps an evidence-backed record of what the client approved, compares every new request against it, checks whether the team can deliver the change, and ends in a decision that becomes a Jira change request. Built for the Atlassian Codegeist 2026 hackathon (category: Apps for Business Teams; bonus: Rovo agents). Success is a delivery manager who can show the client the exact words that were agreed, the exact words that changed, and what the change costs the team, without guessing.

## Positioning
Every claim carries a verified verbatim quote from the source, and every number says where it came from (Measured, Calculated, Assumption, Unknown). A neighbouring AI-for-Jira tool that summarises or estimates could not truthfully claim either: ArchLens rebuilds quotes from the source text in code, validates cited requirement ids, and never estimates effort, cost or capacity itself.

## Operating Context
Runs as a Forge app inside Jira: a project page (Custom UI, 12 tabs from Overview to Settings) plus a Rovo agent, "ArchLens Scope Analyst", with ten actions. The Custom UI is shown inside a Jira iframe at project-page width, next to Jira's own navigation. Two Python backends do the AI work: ArchLens (FastAPI: scope ledger, change detection) and Skills service (Django: skill matrix, assessments, learning paths, Supabase). Language model: Google Gemini free tier. Source material is pasted scope documents and client messages, English or Hinglish. Typical flow: paste SOW, approve requirements, freeze a baseline, paste a client request, read findings with quotes, compare plans A to D, record a decision, review the Jira change request.

## Capabilities and Constraints
- Scope baseline with approval per requirement; findings classified as addition, modification, ambiguous or unchanged.
- Skill-gap dashboard, team analytics, quiz assessments (answer key stays on the server), learning paths from Skills service' ADDIE method.
- What-if simulator: all effort and capacity figures are entered by a person and labelled Assumption.
- Rovo actions: baseline, analyze change, change analysis, team capability, team analytics, learning plans, check issue scope, draft client reply, suggest assignee, scope alerts. Rovo and the AI never approve scope, record decisions or write to Jira.
- A Jira "issue created" trigger flags possible scope drift inside ArchLens only.
- Constraints: Forge function limit of 25 seconds (long work is asynchronous and polled); the UI must work inside Jira's iframe; free-tier model rate limits (503 and 429 are common); development environment only, backends currently run on one laptop behind tunnels for the demo video.
- Terminology: baseline, ledger, finding, plan A to D, "needs review", provenance labels Measured / Calculated / Assumption / Unknown. "Unknown" and "not assessed" mean no evidence, never zero.
- Undecided: always-on hosting; Marketplace listing; whether the UI redesign now in the working tree (a "Decisions in focus. Delivery in motion." hero on Overview) is the confirmed direction.

## Brand Commitments
Product name: ArchLens. Skills features carry the Skills service name and method (ADDIE) as a credited engine. The four provenance labels and their meanings are product vocabulary and must stay consistent everywhere. No logo or brand guide exists in the repo.

## Evidence on Hand
A working demo project on a real Jira site with a frozen baseline, analyses, a recorded decision and a created Jira Task; test results documented in `TESTING_REPORT.md`; architecture and runbooks in `ARCHITECTURE.md`, `DEPLOYMENT_RUNBOOK.md`, `UI_CHANGE_GUIDE.md`. No customer testimonials, usage numbers, benchmarks or pricing exist; none may be invented.

## Product Principles
1. Evidence first: no finding without a verified quote; an unverified quote is shown as unverified.
2. Never guess numbers: every figure carries its provenance label, and missing data is shown as Unknown, never as zero or an estimate.
3. A human decides: nothing is written to Jira until a person confirms; AI classifies and drafts, people approve.
4. Say what you know and what you do not: gaps, single points of failure and unassessed skills are shown plainly, not smoothed over.
5. Built for the moment of pressure: a manager with a client waiting should reach the evidence and the decision in few steps.

## Accessibility & Inclusion
No required standard established. Content must work in English and Hinglish (Roman script); do not assume Devanagari.
