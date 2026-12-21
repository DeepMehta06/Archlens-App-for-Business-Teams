"""Draft a reply to a client's change request from the findings of a scope check.

The output is an editable draft. The model is told never to promise prices, dates or effort,
because ArchLens does not know them; the human decides and sends.
"""
from typing import Any

from app.services.prompts import load_prompt

MAX_QUOTE = 240


def _finding_lines(findings: list[dict[str, Any]]) -> str:
    lines = []
    for i, f in enumerate(findings, start=1):
        line = f'{i}. Client said: "{f["incoming_claim"]}" -> {f["classification"]}'
        quotes = [q for r in f.get("original_requirements", []) for q in (r.get("quotes") or [])[:1]]
        if quotes:
            line += f'. Agreed wording: "{quotes[0][:MAX_QUOTE]}"'
        elif f.get("original_text"):
            line += f'. Agreed requirement: "{f["original_text"][:MAX_QUOTE]}"'
        lines.append(line)
    return "\n".join(lines)


async def draft_client_reply(llm: Any, findings: list[dict[str, Any]], language: str, stance: str | None) -> str:
    if not findings:
        raise ValueError("The scope check found nothing to reply to.")
    user = f"Language: {language}\nFindings:\n{_finding_lines(findings)}"
    if stance:
        user += f"\nTeam stance (internal, do not quote): {stance[:500]}"
    result = await llm.chat(
        [{"role": "system", "content": load_prompt("client_reply")}, {"role": "user", "content": user}],
        temperature=0.4,
        think=False,
        stage="client_reply",
    )
    text = result.content.strip()
    if not text:
        raise ValueError("The model returned an empty draft; try again.")
    return text
