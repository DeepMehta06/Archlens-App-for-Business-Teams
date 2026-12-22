# ArchLens design system: Graphite + Eucalyptus

Source of truth for values is `forge-app/static/ui/src/index.css`. This file records the intent.

## Colour

| Role | Value |
|---|---|
| App background | `#F5F6F4` |
| Surface / subtle surface | `#FFFFFF` / `#F0F2EF` |
| Graphite (text) | `#252C29` |
| Secondary text | `#5C665F` |
| Border | `#DFE3DF` |
| Eucalyptus (primary, selected, "covered") | `#47796B` |
| Deep teal | `#286B68` |
| Copper (ArchLens insight panels and new scope only) | `#C17A54` |
| Amber (below target, needs review) | `#D39B46` |
| Sage (neutral comparison series) | `#A5B397` |

No gradients, glass or glow. Colour is never the only carrier of a status: each has a text label.

The logo keeps its supplied lavender and purple. It is the one place those colours appear.

## Type and shape

Inter Variable (bundled, since Forge blocks remote fonts). Body 13-14px, section titles 16px, KPI values with tabular figures. Panel radius 10px, controls 6-8px.

## Layout

Sidebar (236px, collapses to 64px, becomes a scrolling tab strip under 900px) with four groups: Project, People and capabilities, Jira workspace, System. Page header carries project, connection state, last update and refresh.

## Components

- `components/common.tsx`: `Stats`/`Stat`, `Section`, `Empty`, `ErrorBox`, `ProvChip`
- `components/charts.tsx`: `Panel`, `HBars`, `SplitBar`, `Columns`, `Waterfall`, `TraceGraph`
- `components/data-table.tsx`: search, sort, pagination over `components/ui/table.tsx`
- `components/feed.tsx`: activity timeline
- `components/brand.tsx`: logo and mark

## Data honesty

Charts show only recorded data. Unknown is written as Unknown, never drawn as zero. Every derived figure keeps its Measured, Calculated, Assumption or Unknown label. People are not ranked.

## Motion

Short fade and 6px rise on page change, Lenis smooth scroll. Both off under `prefers-reduced-motion`.
