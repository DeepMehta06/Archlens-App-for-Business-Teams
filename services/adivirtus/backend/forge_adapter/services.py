"""Capability analysis for a set of changed requirements, built on existing AdiVirtus code.

Reused unchanged: ``generate_ideal_skill_matrix`` (one call per requirement, with the
requirement as the role description, so every required skill stays traceable to the
requirement that produced it), taxonomy standardisation inside it,
``normalize_skill_name_for_matching``, ``calculate_updated_score`` and
``generate_skill_gap_dashboard`` (per member, against the requirement-derived ideal matrix).

New here: aggregation across requirements and across team members, and an explicit
``unassessed`` state. A skill nobody has evidence for is reported as unknown, never as zero.
"""
from typing import Any, Optional

from forge_adapter.models import MemberSkillRating, TeamMember

CATEGORIES = ("technical_skills", "soft_skills", "domain_knowledge", "standard_operating_procedures")
ADIVIRTUS_GAP_THRESHOLD = 70
LEVELS = ((80, "Expert"), (60, "Advanced"), (40, "Intermediate"), (20, "Basic"), (0, "Novice"))


def competency_label(score: int) -> str:
    return next(label for floor, label in LEVELS if score >= floor)


def _skills(matrix: dict, category: str) -> list[dict]:
    data = matrix.get(category)
    if isinstance(data, dict):
        data = data.get("skills", [])
    return [s for s in (data or []) if isinstance(s, dict)]


def _skill_key(skill: dict) -> str:
    from skill_matrix.generate_skill_matrix import normalize_skill_name_for_matching

    return normalize_skill_name_for_matching(skill.get("name", ""))


def required_skills_for(requirements: list[dict], project: dict, job_id: str, service_user_id: str) -> dict:
    from skill_matrix.generate_skill_matrix import generate_ideal_skill_matrix

    merged: dict[str, dict] = {}
    per_requirement = []
    for requirement in requirements:
        description = {
            "role_context": f"Delivery team for project {project.get('name') or project.get('key')}",
            "requirement_id": requirement["id"],
            "requirement_title": requirement.get("title") or "",
            "requirement": requirement["text"],
        }
        matrix = generate_ideal_skill_matrix(description, service_user_id, job_id)
        names = []
        for category in CATEGORIES:
            for skill in _skills(matrix, category):
                key = _skill_key(skill)
                level = int(skill.get("competency_level", skill.get("competency", 0)) or 0)
                entry = merged.setdefault(
                    key,
                    {
                        "skill_key": key,
                        "skill_id": skill.get("skill_id") or skill.get("id"),
                        "name": skill.get("name"),
                        "category": category,
                        "required_level": level,
                        "taxonomy_matched": bool(skill.get("taxonomy_matched")),
                        "required_by": [],
                        "descriptions": [],
                    },
                )
                entry["required_level"] = max(entry["required_level"], level)
                if requirement["id"] not in entry["required_by"]:
                    entry["required_by"].append(requirement["id"])
                if skill.get("description"):
                    entry["descriptions"].append(skill["description"])
                names.append(skill.get("name"))
        per_requirement.append({"requirement_id": requirement["id"], "skills": names})
    return {"skills": sorted(merged.values(), key=lambda s: (-s["required_level"], s["name"] or "")), "per_requirement": per_requirement}


def ideal_matrix_from(required: list[dict]) -> dict:
    matrix: dict[str, list] = {c: [] for c in CATEGORIES}
    for skill in required:
        matrix[skill["category"]].append(
            {"id": skill["skill_id"], "name": skill["name"], "competency_level": skill["required_level"]}
        )
    return matrix


def _assessed_scores(installation_id: str, member: TeamMember) -> dict[str, int]:
    """Latest AdiVirtus baseline matrix for the mapped user. Only skills that were actually
    assessed count: baselines start at 0 for every skill until an assessment updates them."""
    if not member.adivirtus_user_id:
        return {}
    from skill_matrix.gap_analysis import supabase

    try:
        rows = (
            supabase.table("baseline_skill_matrix")
            .select("*")
            .eq("user_id", member.adivirtus_user_id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
            .data
        )
    except Exception:
        return {}
    if not rows:
        return {}
    scores = {}
    for category in CATEGORIES:
        for skill in _skills(rows[0].get("skill_matrix") or {}, category):
            score = int(skill.get("competency", skill.get("competency_level", 0)) or 0)
            if skill.get("assessment_details") or score > 0:
                scores[_skill_key(skill)] = score
    return scores


def member_evidence(installation_id: str, member: TeamMember) -> dict[str, dict]:
    from skill_matrix.gap_analysis import calculate_updated_score

    assessed = _assessed_scores(installation_id, member)
    ratings = {
        _skill_key({"name": r.skill_name}): r.competency
        for r in MemberSkillRating.objects.filter(installation_id=installation_id, account_id=member.account_id)
    }
    evidence = {}
    for key in set(assessed) | set(ratings):
        if key in assessed and key in ratings:
            evidence[key] = {
                "competency": calculate_updated_score(assessed[key], ratings[key]),
                "sources": ["adivirtus_assessment", "manager_rating"],
            }
        elif key in assessed:
            evidence[key] = {"competency": assessed[key], "sources": ["adivirtus_assessment"]}
        else:
            evidence[key] = {"competency": ratings[key], "sources": ["manager_rating"]}
    return evidence


def team_coverage(installation_id: str, required: list[dict], account_ids: list[str]) -> dict:
    from skill_matrix.gap_analysis import generate_skill_gap_dashboard

    ideal = ideal_matrix_from(required)
    members = list(TeamMember.objects.filter(installation_id=installation_id, account_id__in=account_ids))
    member_reports = []
    best: dict[str, dict] = {}
    for member in members:
        evidence = member_evidence(installation_id, member)
        matrix: dict[str, list] = {c: [] for c in CATEGORIES}
        for skill in required:
            if skill["skill_key"] in evidence:
                matrix[skill["category"]].append(
                    {
                        "id": skill["skill_id"],
                        "name": skill["name"],
                        "competency": evidence[skill["skill_key"]]["competency"],
                    }
                )
        dashboard = generate_skill_gap_dashboard(matrix, ideal_skill_matrix=ideal) if any(matrix.values()) else None
        gaps = []
        if dashboard:
            for bucket in ("technical_skill_gaps", "soft_skill_gaps", "domain_knowledge_gaps", "sop_skill_gaps"):
                gaps.extend(
                    {
                        "skill": g["name"],
                        "competency": g["competency"],
                        "required_level": g["competency_level"],
                        "gap": g["gap_percentage"],
                    }
                    for g in dashboard[bucket]
                )
        for skill in required:
            if skill["skill_key"] not in evidence:
                continue
            score = evidence[skill["skill_key"]]["competency"]
            current = best.get(skill["skill_key"])
            if current is None or score > current["competency"]:
                best[skill["skill_key"]] = {
                    "competency": score,
                    "account_id": member.account_id,
                    "display_name": member.display_name,
                    "sources": evidence[skill["skill_key"]]["sources"],
                }
        member_reports.append(
            {
                "account_id": member.account_id,
                "display_name": member.display_name,
                "assessed_skills": len([s for s in required if s["skill_key"] in evidence]),
                "adivirtus_gaps": gaps,
                "average_competency": dashboard["summary"]["average_competency"] if dashboard else None,
            }
        )
    unknown_members = sorted(set(account_ids) - {m.account_id for m in members})
    skills = []
    for skill in required:
        top: Optional[dict] = best.get(skill["skill_key"])
        if top is None:
            status = "unassessed"
        elif top["competency"] >= skill["required_level"]:
            status = "covered"
        elif top["competency"] >= ADIVIRTUS_GAP_THRESHOLD:
            status = "below_target"
        elif top["competency"] >= 20:
            status = "gap"
        else:
            status = "missing"
        skills.append(
            {
                **{k: skill[k] for k in ("skill_key", "skill_id", "name", "category", "required_level", "required_by", "taxonomy_matched")},
                "status": status,
                "best_competency": top["competency"] if top else None,
                "best_level": competency_label(top["competency"]) if top else None,
                "best_member": {"account_id": top["account_id"], "display_name": top["display_name"]} if top else None,
                "evidence_sources": top["sources"] if top else [],
                "gap": max(0, skill["required_level"] - top["competency"]) if top else None,
                "specialist_recommended": status in ("gap", "missing") and skill["category"] == "domain_knowledge",
            }
        )
    counts = {s: sum(1 for k in skills if k["status"] == s) for s in ("covered", "below_target", "gap", "missing", "unassessed")}
    assessed = len(skills) - counts["unassessed"]
    return {
        "skills": skills,
        "members": member_reports,
        "unknown_members": unknown_members,
        "summary": {
            **counts,
            "required_skills": len(skills),
            "coverage_ratio": round(counts["covered"] / assessed, 3) if assessed else None,
            "assessed_ratio": round(assessed / len(skills), 3) if skills else None,
            "gap_threshold": ADIVIRTUS_GAP_THRESHOLD,
        },
    }
