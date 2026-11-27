from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone

from .models import CompletionRecord, Project, Task


def has_active_completion():
    return Exists(
        CompletionRecord.objects.filter(
            task=OuterRef("pk"), undone_at__isnull=True
        )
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
    # Milestones are sorted by threshold, so "how many are reached" minus one
    # is the index of the current one.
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


def complete_task(task, local_date, notes=""):
    if task.status != Task.Status.ACTIVE:
        raise ValueError("Cancelled tasks cannot be completed.")
    if task.project.status != Project.Status.ACTIVE:
        raise ValueError("Resume the project before completing its tasks.")

    existing = task.completions.filter(undone_at__isnull=True).first()
    if existing:
        return existing, False

    try:
        with transaction.atomic():
            record = CompletionRecord.objects.create(
                task=task, completion_date=local_date, notes=notes
            )
        return record, True
    except IntegrityError:
        # Two requests raced; the database constraint stopped the duplicate.
        return task.completions.filter(undone_at__isnull=True).first(), False


def undo_task(task):
    record = task.completions.filter(undone_at__isnull=True).first()
    if record is None:
        return None
    record.undone_at = timezone.now()
    record.save(update_fields=["undone_at"])
    return record