from datetime import date, timedelta

from django.utils import timezone
from rest_framework.exceptions import ValidationError

MIN_DATE = date(2000, 1, 1)
MAX_DATE = date(2100, 12, 31)
MAX_ID = 2**31 - 1


def read_int(source, name):
    """
    Read an optional whole-number query parameter. Returns None if absent.
    Without this, ?project=abc reaches the database and becomes a 500 error.
    """
    raw = source.get(name)
    if raw in (None, ""):
        return None
    try:
        value = int(raw)
    except (TypeError, ValueError):
        raise ValidationError({name: "Must be a whole number."})
    if not 0 <= value <= MAX_ID:
        raise ValidationError({name: "That number is out of range."})
    return value


def check_completion_date(day):
    """
    The browser tells us today's date, and the server can't verify it, but it
    can reject nonsense. Anyone's local date is within one day of the server's
    UTC date (time zones run from UTC-12 to UTC+14), so more than one day
    ahead is impossible. Past dates are allowed: the API can't tell a late
    click from backdating.
    """
    latest = timezone.now().date() + timedelta(days=1)
    if day > latest:
        raise ValidationError({"date": "The date cannot be in the future."})
    if day < MIN_DATE:
        raise ValidationError({"date": "That date is too far in the past."})