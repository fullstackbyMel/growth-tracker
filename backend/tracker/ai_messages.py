"""
OPTIONAL AI-written messages. Everything here fails safe: any problem
returns None, and the caller falls back to the template library.
The API key is read from Django settings (.env), never from React.
"""
import json
import logging
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)

API_URL = "https://api.anthropic.com/v1/messages"

SYSTEM_PROMPT = (
    "You write ONE short, warm, encouraging sentence (at most 25 words) for a "
    "personal-growth app, reacting to a task the user just completed. "
    "No emojis, no quotation marks, no hashtags. Do not mention being an AI. "
    "Reply with only the sentence."
)


def ai_enabled():
    return bool(settings.AI_MESSAGES_ENABLED and settings.ANTHROPIC_API_KEY)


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
    body = {
        "model": settings.ANTHROPIC_MODEL,
        "max_tokens": 80,
        "system": SYSTEM_PROMPT,
        "messages": [{"role": "user", "content": facts}],
    }
    request = urllib.request.Request(
        API_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "content-type": "application/json",
            "x-api-key": settings.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=4) as response:
            data = json.load(response)
        return clean_ai_text(data["content"][0]["text"])
    except Exception as exc:  # deliberately broad: ANY failure means "use templates"
        # Log only the error type, never the request (it holds the key).
        logger.warning("AI message failed (%s); using templates.", type(exc).__name__)
        return None