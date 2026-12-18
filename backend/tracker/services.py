from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef, Q
from django.utils import timezone

from .models import CompletionRecord, Project, Task
from .validation import MAX_DATE

WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def has_active_completion():
    """
    A reusable database condition: 'this task has a completion record
    that has not been undone'. Use it as: Task.objects.filter(has_active_completion())
    """
    return Exists(
        CompletionRecord.objects.filter(
            task=OuterRef("pk"), undone_at__isnull=True
        )
    )


def counted_completions(user):
    """
    Completions that count for history, streaks and totals: the active ones,
    plus the ones a restart put away. (Ones you undid yourself do not count.)
    """
    return CompletionRecord.objects.filter(task__project__owner=user).filter(
        Q(undone_at__isnull=True) | Q(restarted=True)
    )


def progress_snapshot(project):
    """
    Project progress = completed eligible tasks / eligible tasks.
    'Eligible' = tasks that are not cancelled.
    Percentage is rounded DOWN, so 100% only happens at exactly 100%.
    """
    eligible = project.tasks.filter(status=Task.Status.ACTIVE)
    total = eligible.count()
    completed = eligible.filter(has_active_completion()).count()
    percentage = completed * 100 // total if total else 0

    milestones = project.milestones
    current = (
        milestones.filter(threshold_percentage__lte=percentage)
        .order_by("-threshold_percentage")
        .first()
    )
    upcoming = (
        milestones.filter(threshold_percentage__gt=percentage)
        .order_by("threshold_percentage")
        .first()
    )

    # Position of the current stage in the ordered list (0 = first stage).
    stage_count = milestones.count()
    reached = milestones.filter(threshold_percentage__lte=percentage).count()
    stage_index = max(reached - 1, 0)

    return {
        "total_tasks": total,
        "completed_tasks": completed,
        "percentage": percentage,
        "current_milestone": current,
        "next_milestone": upcoming,
        "stage_index": stage_index,
        "stage_count": stage_count,
    }


def finish_project_if_done(project):
    """
    ACTIVE project at 100% -> COMPLETED. Only called right after a real
    completion, so a project is finished by progress and nothing else.
    """
    if project.status != Project.Status.ACTIVE:
        return False
    snap = progress_snapshot(project)
    if snap["total_tasks"] == 0 or snap["percentage"] < 100:
        return False
    project.status = Project.Status.COMPLETED
    project.save(update_fields=["status", "updated_at"])
    return True


def reopen_project_if_incomplete(project):
    """
    COMPLETED project that is no longer at 100% (a task was undone, added,
    or restored) -> ACTIVE again.
    """
    if project.status != Project.Status.COMPLETED:
        return False
    snap = progress_snapshot(project)
    if snap["total_tasks"] > 0 and snap["percentage"] >= 100:
        return False
    project.status = Project.Status.ACTIVE
    project.save(update_fields=["status", "updated_at"])
    return True


def output_ready(task):
    """
    True when nothing blocks completing the task. A task that requires an
    output needs at least one submission made since the project's last restart.
    """
    if not task.requires_output:
        return True
    submissions = task.submissions.all()
    restarted_at = task.project.restarted_at
    if restarted_at is not None:
        submissions = submissions.filter(created_at__gte=restarted_at)
    return submissions.exists()


def complete_task(task, local_date, notes=""):
    """
    Mark a task done. Returns (record, created).
    Safe to call twice: the second call returns the existing record.
    """
    if task.status != Task.Status.ACTIVE:
        raise ValueError("Cancelled tasks cannot be completed.")

    # Already done? Report that, even if the project has since been finished.
    existing = task.completions.filter(undone_at__isnull=True).first()
    if existing:
        return existing, False

    if task.project.status == Project.Status.COMPLETED:
        raise ValueError(
            "This project is completed. Reactivate it before completing more tasks."
        )
    if task.project.status != Project.Status.ACTIVE:
        raise ValueError("Resume the project before completing its tasks.")
    if not output_ready(task):
        raise ValueError(
            "This task needs an output first. Submit your output, then mark it done."
        )

    try:
        with transaction.atomic():
            record = CompletionRecord.objects.create(
                task=task, completion_date=local_date, notes=notes
            )
    except IntegrityError:
        # Two requests raced; the database constraint stopped the duplicate.
        return task.completions.filter(undone_at__isnull=True).first(), False

    finish_project_if_done(task.project)
    return record, True


def undo_task(task):
    """
    Undo a completion WITHOUT deleting it: stamp `undone_at`.
    Returns the record, or None if the task wasn't completed.
    """
    record = task.completions.filter(undone_at__isnull=True).first()
    if record is None:
        return None
    record.undone_at = timezone.now()
    record.save(update_fields=["undone_at"])
    reopen_project_if_incomplete(task.project)
    return record


def current_streak(user, today):
    """
    Consecutive days (ending today, or yesterday if you haven't done anything
    yet today) on which the user has at least one counted completion.
    Uses completion_date, the day the user actually showed up.
    """
    days = set(
        counted_completions(user).values_list("completion_date", flat=True).distinct()
    )
    # A streak is not broken just because today isn't finished yet.
    day = today if today in days else today - timedelta(days=1)
    streak = 0
    while day in days:
        streak += 1
        day -= timedelta(days=1)
    return streak


# ---------- Restart ("back to Day 1") ----------
def _restart_plan(project, today):
    """Work out what a restart would do, without changing anything."""
    if project.status == Project.Status.ARCHIVED:
        raise ValueError("Reactivate this project before restarting it.")
    tasks = list(project.tasks.filter(status=Task.Status.ACTIVE))
    if not tasks:
        raise ValueError("This project has no active tasks to restart.")

    dates = [task.scheduled_date for task in tasks]
    first, last = min(dates), max(dates)
    weekdays = sorted({day.weekday() for day in dates})
    daily = len(weekdays) == 7  # tasks on every weekday

    if daily:
        new_first = today  # Day 1 is today
    else:
        # The next day (today included) with the same weekday as the old Day 1,
        # so every task stays on its weekday.
        new_first = today + timedelta(days=(first.weekday() - today.weekday()) % 7)

    shift = new_first - first
    if last + shift > MAX_DATE:
        raise ValueError("The restarted plan would run past the year 2100.")

    return {
        "tasks": tasks,
        "task_count": len(tasks),
        "completed_count": CompletionRecord.objects.filter(
            task__in=tasks, undone_at__isnull=True
        ).count(),
        "mode": "daily" if daily else "weekdays",
        "weekday_names": [WEEKDAY_NAMES[index] for index in weekdays],
        "old_first": first,
        "old_last": last,
        "new_first": new_first,
        "new_last": last + shift,
        "shift_days": shift.days,
    }


def restart_preview(project, today):
    plan = _restart_plan(project, today)
    plan.pop("tasks")
    return plan


@transaction.atomic
def restart_project(project, today):
    """
    Everything goes back to 'not done' and every date slides forward together.
    Completions are put away (not deleted), so history and streaks survive.
    """
    plan = _restart_plan(project, today)
    tasks = plan.pop("tasks")
    now = timezone.now()
    shift = timedelta(days=plan["shift_days"])

    CompletionRecord.objects.filter(task__in=tasks, undone_at__isnull=True).update(
        undone_at=now, restarted=True
    )
    for task in tasks:
        task.scheduled_date += shift
        task.updated_at = now
    Task.objects.bulk_update(tasks, ["scheduled_date", "updated_at"])

    project.start_date = plan["new_first"]
    if project.target_date:
        target = project.target_date + shift
        project.target_date = None if target > MAX_DATE else max(target, plan["new_first"])
    project.restarted_at = now
    project.restart_count += 1
    project.status = Project.Status.ACTIVE
    project.save(
        update_fields=["start_date", "target_date", "restarted_at", "restart_count", "status", "updated_at"]
    )
    return plan