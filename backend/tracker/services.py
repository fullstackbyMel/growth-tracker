from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone

from .models import CompletionRecord, Task


def has_active_completion():
    return Exists(
        CompletionRecord.objects.filter(
            task=OuterRef("pk"), undone_at__isnull=True
        )
    )


def progress_snapshot(project):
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
    return {
        "total_tasks": total,
        "completed_tasks": completed,
        "percentage": percentage,
        "current_milestone": current,
        "next_milestone": upcoming,
    }


def complete_task(task, local_date, notes=""):
    if task.status != Task.Status.ACTIVE:
        raise ValueError("Cancelled tasks cannot be completed.")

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
        
        return task.completions.filter(undone_at__isnull=True).first(), False


def undo_task(task):
    record = task.completions.filter(undone_at__isnull=True).first()
    if record is None:
        return None
    record.undone_at = timezone.now()
    record.save(update_fields=["undone_at"])
    return record