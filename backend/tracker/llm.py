"""
The ONLY place that talks to an AI provider. Raises LLMError on any problem;
callers decide how to explain it. The key is sent in a header (never in the
URL, which tends to end up in logs) and is never logged.
"""
import json
import logging
import urllib.error
# import urllib.request

from django.conf import settings
import httpx


logger = logging.getLogger(__name__)

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
ANTHROPIC_URL = "https://api.anthropic.com/v1/messages"


class LLMError(Exception):
    pass

_transport = httpx.HTTPTransport(local_address="0.0.0.0", retries=1)


def _post(url, headers, body, timeout):
    with httpx.Client(transport=_transport, timeout=timeout) as client:
        response = client.post(url, headers=headers, json=body)
        response.raise_for_status()
        return response.json()
    
def _post(url, headers, body, timeout):
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"content-type": "application/json", **headers},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


def _gemini(system, user_text, max_tokens, timeout):
    body = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": user_text}]}],
        # Some Gemini models "think" first, and thinking tokens count against
        # this limit. The extra headroom stops answers being cut off.
        "generationConfig": {"maxOutputTokens": max_tokens + 1024, "temperature": 0.7},
    }
    data = _post(
        GEMINI_URL.format(model=settings.AI_MODEL),
        {"x-goog-api-key": settings.AI_API_KEY},
        body,
        timeout,
    )
    parts = data["candidates"][0]["content"]["parts"]
    return "".join(part.get("text", "") for part in parts)


def _anthropic(system, user_text, max_tokens, timeout):
    body = {
        "model": settings.AI_MODEL,
        "max_tokens": max_tokens,
        "system": system,
        "messages": [{"role": "user", "content": user_text}],
    }
    data = _post(
        ANTHROPIC_URL,
        {"x-api-key": settings.AI_API_KEY, "anthropic-version": "2023-06-01"},
        body,
        timeout,
    )
    return data["content"][0]["text"]


PROVIDERS = {"gemini": _gemini, "anthropic": _anthropic}


def complete(system, user_text, max_tokens, timeout):
    """Return the model's text, or raise LLMError."""
    call = PROVIDERS.get(settings.AI_PROVIDER)
    if call is None:
        raise LLMError(f"Unknown AI_PROVIDER: {settings.AI_PROVIDER!r}")
    try:
        return call(system, user_text, max_tokens, timeout)
    except httpx.HTTPStatusError as exc:
        # The status and Google's explanation are safe to log. The key and prompt are not.
        status_name, reason = "", ""
        try:
            info = exc.response.json().get("error", {})
            status_name = info.get("status", "")
            reason = str(info.get("message", ""))[:200]
        except Exception:
            pass
        logger.warning(
            "AI request failed: HTTP %s %s - %s", exc.response.status_code, status_name, reason
        )
        raise LLMError("The AI provider returned an error.") from exc
    except Exception as exc:
        logger.warning("AI request failed (%s).", type(exc).__name__)
        raise LLMError("The AI provider could not be reached.") from exc