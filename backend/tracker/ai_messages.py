"""
OPTIONAL AI-written messages. Everything here fails safe: any problem
returns None, and the caller falls back to the template library.
"""
from django.conf import settings

from .llm import LLMError, complete

SYSTEM_PROMPT = (
    "You write ONE short, warm, encouraging sentence (at most 25 words) for a "
    "personal-growth app, reacting to a task the user just completed. "
    "No emojis, no quotation marks, no hashtags. Do not mention being an AI. "
    "Reply with only the sentence."
)


def ai_enabled():
    return bool(settings.AI_MESSAGES_ENABLED and settings.AI_API_KEY)


def clean_ai_text(text):
    """Accept one sentence-sized line; reject anything else."""
    if not text:
        return None
    lines = text.strip().splitlines()
    if not lines:
        return None
    line = lines[0].strip().strip("\"“”'").strip()
    if not line or len(line) > 200:
        return None
    return line


def generate_ai_message(ctx):
    """Return a message string, or None if anything goes wrong."""
    title = " ".join(str(ctx["project"]).split())[:80]  # one line, bounded
    facts = (
        f'Project: "{title}". Progress: {ctx["percent"]}%. '
        f'Current stage: {ctx["milestone"] or "none"}. '
        f'Streak: {ctx["streak"]} days. '
        f'Project finished: {"yes" if ctx["finished"] else "no"}. '
        f'Reached a new stage just now: {"yes" if ctx["milestone_changed"] else "no"}. '
        f'All of today\'s tasks done: {"yes" if ctx["day_done"] else "no"}.'
    )
    try:
        return clean_ai_text(complete(SYSTEM_PROMPT, facts, 80, timeout=8))
    except LLMError:
        return None  # the caller uses the template library