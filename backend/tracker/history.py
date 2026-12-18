"""
Progress history, built on demand from stored completion records.
Nothing here is saved separately, so a chart can never disagree with the data.
"""
from bisect import bisect_right
from collections import Counter
from datetime import date, timedelta

from .models import CompletionRecord, Project, Task
from .services import counted_completions, current_streak, has_active_completion

DAILY_DAYS = 30
WEEKS = 12
MONTHS = 6

# Same rule as the Today page: tasks in these projects count as "planned".
PLANNED_PROJECT_STATUSES = [Project.Status.ACTIVE, Project.Status.COMPLETED]


# ---------- Small date helpers ----------
def week_start(day):
    """The Monday of the week containing `day`."""
    return day - timedelta(days=day.weekday())


def month_start(day):
    return day.replace(day=1)


def add_months(first_of_month, months):
    """Move a first-of-month date forward (or back, if negative) by whole months."""
    index = first_of_month.year * 12 + (first_of_month.month - 1) + months
    return date(index // 12, index % 12 + 1, 1)


def rate(done, planned):
    """Whole-number percentage, rounded DOWN like the rest of the app. None if nothing was planned."""
    return done * 100 // planned if planned else None


def longest_streak(days):
    """Longest run of consecutive dates in a set of dates."""
    best = run = 0
    previous = None
    for day in sorted(days):
        run = run + 1 if previous and day - previous == timedelta(days=1) else 1
        best = max(best, run)
        previous = day
    return best


# ---------- Queries ----------
def user_completions(user):
    """Completions that count for history: active ones, plus ones a restart put away."""
    return counted_completions(user)

def daily_counts(user, today):
    """Completions per day for the last DAILY_DAYS days, zero-filled."""
    start = today - timedelta(days=DAILY_DAYS - 1)
    counts = Counter(
        user_completions(user)
        .filter(completion_date__range=(start, today))
        .values_list("completion_date", flat=True)
    )
    days = [start + timedelta(days=i) for i in range(DAILY_DAYS)]
    return [{"date": day.isoformat(), "count": counts.get(day, 0)} for day in days]


def period_stats(user, today, starts, bucket_of, key):
    """
    One row per bucket (a week or a month):
      completed    = completions whose completion_date falls in the bucket
      planned      = tasks scheduled in the bucket, up to today
      planned_done = how many of those are done (even if finished late)
      rate         = planned_done / planned, or None when nothing was planned
    """
    first = starts[0]

    completed = Counter(
        bucket_of(day)
        for day in user_completions(user)
        .filter(completion_date__range=(first, today))
        .values_list("completion_date", flat=True)
    )

    planned_tasks = (
        Task.objects.filter(
            project__owner=user,
            project__status__in=PLANNED_PROJECT_STATUSES,
            status=Task.Status.ACTIVE,
            scheduled_date__range=(first, today),  # the future is not "missed" yet
        )
        .annotate(done=has_active_completion())
        .values_list("scheduled_date", "done")
    )
    planned, planned_done = Counter(), Counter()
    for day, done in planned_tasks:
        bucket = bucket_of(day)
        planned[bucket] += 1
        if done:
            planned_done[bucket] += 1

    return [
        {
            key: start.isoformat(),
            "completed": completed.get(start, 0),
            "planned": planned.get(start, 0),
            "planned_done": planned_done.get(start, 0),
            "rate": rate(planned_done.get(start, 0), planned.get(start, 0)),
        }
        for start in starts
    ]


def project_progress(user, today, week_starts):
    """
    Each project's percentage at the end of every week (the last point is today).
    Uses the project's CURRENT eligible tasks as the denominator, so the last
    point always equals the live percentage.
    """
    checkpoints = [min(start + timedelta(days=6), today) for start in week_starts]
    projects = Project.objects.filter(owner=user).exclude(
        status=Project.Status.ARCHIVED
    )

    result = []
    for project in projects:
        eligible = project.tasks.filter(status=Task.Status.ACTIVE)
        total = eligible.count()
        if total == 0:
            continue  # nothing to draw yet
        # dates = sorted(
        #     user_completions(user)
        #     .filter(task__in=eligible)
        #     .values_list("completion_date", flat=True)
        # )
        dates = sorted(
            CompletionRecord.objects.filter(task__project__owner=user, undone_at__isnull=True)
            .filter(task__in=eligible)
            .values_list("completion_date", flat=True)
        )
        # bisect_right counts how many completions happened on or before each checkpoint.
        points = [bisect_right(dates, checkpoint) * 100 // total for checkpoint in checkpoints]
        result.append(
            {"id": project.id, "title": project.title, "icon": project.icon, "points": points}
        )

    return {"checkpoints": [c.isoformat() for c in checkpoints], "projects": result}


def recent_completions(user, limit=60):
    records = (
        user_completions(user)
        .select_related("task__project")
        .order_by("-completion_date", "-completed_at")[:limit]
    )
    return [
        {
            "id": record.id,
            "task_title": record.task.title,
            "project_id": record.task.project_id,
            "project_title": record.task.project.title,
            "project_icon": record.task.project.icon,
            "completion_date": record.completion_date.isoformat(),
            "completed_at": record.completed_at,
        }
        for record in records
    ]


def build_history(user, today):
    this_week = week_start(today)
    week_starts = [this_week - timedelta(weeks=i) for i in range(WEEKS - 1, -1, -1)]
    this_month = month_start(today)
    month_starts = [add_months(this_month, -i) for i in range(MONTHS - 1, -1, -1)]

    active_days = set(user_completions(user).values_list("completion_date", flat=True))

    return {
        "today": today.isoformat(),
        "summary": {
            "total_completed": user_completions(user).count(),
            "active_days": len(active_days),
            "current_streak": current_streak(user, today),
            "longest_streak": longest_streak(active_days),
        },
        "daily": daily_counts(user, today),
        "weekly": period_stats(user, today, week_starts, week_start, "week_start"),
        "monthly": period_stats(user, today, month_starts, month_start, "month_start"),
        "project_progress": project_progress(user, today, week_starts),
        "recent": recent_completions(user),
    }