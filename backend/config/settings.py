"""
Django settings. Everything that differs between your laptop and a real
server comes from environment variables (backend/.env), never from code.
"""
import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")  # real environment variables win over .env


def env_bool(name, default=False):
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def env_list(name, default=""):
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


# ---------- Core security ----------
DEBUG = env_bool("DEBUG", False)

SECRET_KEY = os.getenv("SECRET_KEY", "")
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "dev-only-insecure-key-never-use-in-production"
    else:
        raise ImproperlyConfigured(
            "SECRET_KEY is not set. Add SECRET_KEY=... to backend/.env "
            "(generate one with: python -c \"import secrets; print(secrets.token_urlsafe(50))\")."
        )

ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1")

# Origins allowed to submit state-changing requests. In development the
# browser talks to the Vite dev server, which forwards to Django.
CSRF_TRUSTED_ORIGINS = env_list(
    "CSRF_TRUSTED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)

# ---------- Apps and middleware ----------
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party
    "rest_framework",
    # Our apps
    "tracker",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# ---------- Database ----------
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}

# ---------- Passwords ----------
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# ---------- Internationalization ----------
LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Manila"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"  # `collectstatic` copies the admin's files here
FRONTEND_DIST = BASE_DIR / "frontend_dist"  # the built React app
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ---------- Sessions and cookies ----------
SESSION_COOKIE_AGE = 60 * 60 * 24 * 14  # stay signed in for 14 days
SESSION_COOKIE_HTTPONLY = True  # JavaScript cannot read the session cookie
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
# False on purpose: our JavaScript must read this cookie to send it back
# as the X-CSRFToken header. It is not the session, so it is safe to expose.
CSRF_COOKIE_HTTPONLY = False

# ---------- HTTPS (switched on in Phase 15, when we deploy) ----------
# ---------- HTTPS ----------
# HTTPS_ONLY marks cookies Secure and enables HSTS. It never redirects: on
# PythonAnywhere the redirect is done by the host's "Force HTTPS" switch, and
# a Django redirect behind their proxy could loop forever.
HTTPS_ONLY = env_bool("HTTPS_ONLY", False)
if HTTPS_ONLY:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 3600  # start small; raise it once HTTPS is proven
SECURE_SSL_REDIRECT = env_bool("SSL_REDIRECT", False)  # only for hosts that need it

# ---------- Django REST Framework ----------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "login": "5/min",
        "ai_plan": "10/hour",
        "ai_review": "30/hour",
        "xlsx_import": "30/hour",
    },
}
if not DEBUG:
    # The browsable API is a development convenience, so production is JSON only.
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = [
        "rest_framework.renderers.JSONRenderer",
    ]

# # ---------- Optional AI messages (OFF by default) ----------
# AI_MESSAGES_ENABLED = env_bool("AI_MESSAGES_ENABLED", False)
# ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
# ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-haiku-5-5")
# # Separate switch for plan generation. Your goal text, project title and dates
# # are sent to the AI provider, so this is off unless you turn it on.
# AI_PLANS_ENABLED = env_bool("AI_PLANS_ENABLED", False)

# ---------- Optional AI features (OFF by default) ----------
# Your goal text, project titles and dates are sent to the provider.
AI_PROVIDER = os.getenv("AI_PROVIDER", "gemini").strip().lower()  # "gemini" or "anthropic"
AI_API_KEY = os.getenv("AI_API_KEY", "")
_DEFAULT_MODELS = {"gemini": "gemini-3.5-flash-lite", "anthropic": "claude-haiku-5-5"}
AI_MODEL = os.getenv("AI_MODEL") or _DEFAULT_MODELS.get(AI_PROVIDER, "")
AI_MESSAGES_ENABLED = env_bool("AI_MESSAGES_ENABLED", False)
AI_PLANS_ENABLED = env_bool("AI_PLANS_ENABLED", False)
AI_REVIEWS_ENABLED = env_bool("AI_REVIEWS_ENABLED", False)

# Tests must never call a real AI service or depend on a developer's .env.
import sys

if "test" in sys.argv:
    AI_MESSAGES_ENABLED = False
    AI_PLANS_ENABLED = False
    AI_API_KEY = ""
    PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
    AI_REVIEWS_ENABLED = False