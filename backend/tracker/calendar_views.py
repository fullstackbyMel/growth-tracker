from collections import defaultdict
from datetime import time

from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Project, Submission, Task
from .services import has_active_completion
from .validation import MAX_DATE, MIN_DATE
from .views import read_date

MAX_RANGE_DAYS = 42  # a month grid is at most six weeks


class CalendarView(APIView):
    """Your tasks between two dates, for the week and month views."""

    def get(self, request):
        start = read_date(request.query_params, "start")
        end = read_date(request.query_params, "end")
        if end < start:
            raise ValidationError({"end": "The end date cannot be before the start date."})
        if (end - start).days + 1 > MAX_RANGE_DAYS:
            raise ValidationError({"end": f"Ask for at most {MAX_RANGE_DAYS} days at a time."})
        if start < MIN_DATE or end > MAX_DATE:
            raise ValidationError({"start": "Choose dates between 2000 and 2100."})

        tasks = list(
            Task.objects.filter(
                project__owner=request.user,
                # Same projects as the Today page.
                project__status__in=[Project.Status.ACTIVE, Project.Status.COMPLETED],
                status=Task.Status.ACTIVE,
                scheduled_date__range=(start, end),
            )
            .select_related("project")
            .annotate(done=has_active_completion())
        )
        # Timed tasks first, then untimed ones, in project and position order.
        tasks.sort(key=lambda t: (
            t.scheduled_date, t.scheduled_time is None, t.scheduled_time or time.min,
            t.project_id, t.position, t.id,
        ))

        # One query for all submissions, instead of one per task.
        submitted = defaultdict(list)
        needing = [t.id for t in tasks if t.requires_output and not t.done]
        for task_id, created in Submission.objects.filter(task_id__in=needing).values_list("task_id", "created_at"):
            submitted[task_id].append(created)

        def ready(task):
            if not task.requires_output or task.done:
                return True
            since = task.project.restarted_at
            return any(since is None or created >= since for created in submitted.get(task.id, []))

        return Response({
            "start": start.isoformat(),
            "end": end.isoformat(),
            "tasks": [
                {
                    "id": t.id,
                    "project": t.project_id,
                    "project_title": t.project.title,
                    "project_icon": t.project.icon,
                    "title": t.title,
                    "description": t.description,
                    "scheduled_date": t.scheduled_date.isoformat(),
                    "scheduled_time": t.scheduled_time.strftime("%H:%M") if t.scheduled_time else None,
                    "estimated_minutes": t.estimated_minutes,
                    "requires_output": t.requires_output,
                    "output_ready": ready(t),
                    "is_completed": t.done,
                }
                for t in tasks
            ],
        })