"""Team analytics and learning-path helpers.

Reuses AdiVirtus' competency level bands and its 70-point gap threshold. The aggregation
(per-team distribution, heatmap, single-point-of-failure detection) is new: AdiVirtus' HR
engine works per organisation on Supabase employee tables, which a Jira project does not have.
Everything is derived from recorded evidence. A person with no evidence for a skill is shown as
unassessed, never as zero.
"""
from typing import Optional

from forge_adapter.models import LearningPath, MemberSkillAssessment, MemberSkillRating, TeamMember
from forge_adapter.services import ADIVIRTUS_GAP_THRESHOLD, CATEGORIES, LEVELS, _skill_key, competency_label, member_evidence

BAND_ORDER = [label for _, label in LEVELS]


def _taxonomy() -> dict[str, dict]:
    from skill_matrix.gap_analysis import supabase

    try:
        rows = supabase.table("skills_taxonomy").select("*").eq("status", "active").execute().data or []
    except Exception:
        return {}
    return {_skill_key({"name": r["canonical_name"]}): {"name": r["canonical_name"], "category": r["category"]} for r in rows}


def _known_names(installation_id: str, account_ids: list[str]) -> dict[str, str]:
    names: dict[str, str] = {}
    for model in (MemberSkillRating, MemberSkillAssessment):
        for row in model.objects.filter(installation_id=installation_id, account_id__in=account_ids):
            names[_skill_key({"name": row.skill_name})] = row.skill_name
    return names


def team_analytics(installation_id: str, account_ids: list[str]) -> dict:
    members = list(TeamMember.objects.filter(installation_id=installation_id, account_id__in=account_ids).order_by("display_name"))
    taxonomy = _taxonomy()
    names = _known_names(installation_id, account_ids)
    evidence = {m.account_id: member_evidence(installation_id, m) for m in members}

    keys = sorted({k for e in evidence.values() for k in e})
    rows = []
    for key in keys:
        info = taxonomy.get(key, {})
        cells = {m.account_id: (evidence[m.account_id].get(key) or {}).get("competency") for m in members}
        scores = [v for v in cells.values() if v is not None]
        best = max(scores)
        holders = [m for m in members if (cells[m.account_id] or 0) >= ADIVIRTUS_GAP_THRESHOLD]
        rows.append(
            {
                "skill_key": key,
                "name": names.get(key) or info.get("name") or key,
                "category": info.get("category") or "uncategorised",
                "cells": cells,
                "best": best,
                "average": round(sum(scores) / len(scores)),
                "assessed_by": len(scores),
                "proficient_members": [m.account_id for m in holders],
            }
        )
    rows.sort(key=lambda r: (-r["best"], r["name"]))

    distribution = {label: 0 for label in BAND_ORDER}
    member_rows = []
    for m in members:
        points = [v["competency"] for v in evidence[m.account_id].values()]
        for p in points:
            distribution[competency_label(p)] += 1
        member_rows.append(
            {
                "account_id": m.account_id,
                "display_name": m.display_name,
                "evidence_points": len(points),
                "average_competency": round(sum(points) / len(points)) if points else None,
                "strongest": max(
                    ((r["name"], r["cells"][m.account_id]) for r in rows if r["cells"][m.account_id] is not None),
                    key=lambda t: t[1],
                    default=None,
                ),
            }
        )

    critical = []
    for r in rows:
        if r["best"] < ADIVIRTUS_GAP_THRESHOLD:
            critical.append({"kind": "team_gap", "skill": r["name"], "category": r["category"], "best": r["best"], "detail": f"Nobody on the team is at {ADIVIRTUS_GAP_THRESHOLD}+ (best {r['best']})."})
        elif len(r["proficient_members"]) == 1:
            holder = next(m for m in members if m.account_id == r["proficient_members"][0])
            critical.append({"kind": "single_point_of_failure", "skill": r["name"], "category": r["category"], "best": r["best"], "detail": f"Only {holder.display_name} is at {ADIVIRTUS_GAP_THRESHOLD}+."})
    critical.sort(key=lambda c: (c["kind"] != "team_gap", c["best"]))

    categories = []
    for category in (*CATEGORIES, "uncategorised"):
        items = [r for r in rows if r["category"] == category]
        if items:
            categories.append(
                {
                    "category": category,
                    "skills": len(items),
                    "average_best": round(sum(r["best"] for r in items) / len(items)),
                    "below_threshold": sum(1 for r in items if r["best"] < ADIVIRTUS_GAP_THRESHOLD),
                }
            )
    return {
        "members": member_rows,
        "heatmap": rows,
        "distribution": [{"level": label, "count": distribution[label]} for label in BAND_ORDER],
        "critical_gaps": critical,
        "categories": categories,
        "without_evidence": [m.display_name for m in members if not evidence[m.account_id]],
        "unknown_members": sorted(set(account_ids) - {m.account_id for m in members}),
        "gap_threshold": ADIVIRTUS_GAP_THRESHOLD,
        "evidence_points": sum(len(e) for e in evidence.values()),
    }


def path_view(path: LearningPath) -> dict:
    result = path.result_json or {}
    nodes = result.get("nodes") or []
    completed = sorted(set(path.completed_nodes))
    request = path.request_json
    current, target = request["current_competency"], request["target_competency"]
    done_share: Optional[float] = None
    projected: Optional[int] = None
    if nodes:
        total_reduction = sum(float(n.get("gap_reduction_percentage") or 0) for n in nodes) or 100.0
        done = sum(float(n.get("gap_reduction_percentage") or 0) for n in nodes if n.get("node_number") in completed)
        done_share = round(min(100.0, 100.0 * done / total_reduction), 1)
        projected = round(current + (target - current) * done_share / 100.0)
    return {
        "id": str(path.id),
        "account_id": path.account_id,
        "skill_name": path.skill_name,
        "status": path.status,
        "stage": path.stage,
        "error_message": path.error_message,
        "source": request.get("source"),
        "current_competency": current,
        "target_competency": target,
        "context": request.get("context", ""),
        "path": result or None,
        "completed_nodes": completed,
        "progress_percent": done_share,
        "projected_competency": projected,
        "created_at": path.created_at.isoformat(),
        "updated_at": path.updated_at.isoformat(),
    }
