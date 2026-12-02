import logging
from itertools import groupby

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .achievements import evaluate_achievements, locked_entries, total_completed
from .milestone_templates import create_milestones
from .models import Achievement, Project, Task
from .motivation import completion_message, dashboard_message, tough_love_message
from .serializers import AchievementSerializer, ProjectSerializer, TaskSerializer
from .validation import check_completion_date, read_int 
from .services import (
    complete_task,
    current_streak,
    has_active_completion,
    progress_snapshot,
    reopen_project_if_incomplete,
    undo_task,
)

logger = logging.getLogger(__name__)


def read_date(source, name, required=True):
    """Read a YYYY-MM-DD date from query params or a request body."""
    raw = source.get(name)
    if not raw:
        if required:
            raise ValidationError({name: "This field is required (YYYY-MM-DD)."})
        return None
    try:
        value = parse_date(raw)
    except (ValueError, TypeError):
        value = None
    if value is None:
        raise ValidationError({name: "Enter a valid date in YYYY-MM-DD format."})
    return value


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer

    def get_queryset(self):
        # Only ever the current user's projects.
        queryset = Project.objects.filter(owner=self.request.user)
        status = self.request.query_params.get("status")
        if status:
            queryset = queryset.filter(status=status)
        return queryset

    def perform_create(self, serializer):
        # All-or-nothing: the project and its milestones are saved together.
        with transaction.atomic():
            project = serializer.save(owner=self.request.user)
            create_milestones(project)

    @action(detail=True, methods=["post"])
    def reorder_tasks(self, request, pk=None):
        """Body: {"order": [task ids, in the new order]}"""
        project = self.get_object()  # 404 if it isn't yours
        order = request.data.get("order")

        if not isinstance(order, list) or not all(type(i) is int for i in order):
            raise ValidationError({"order": "Send a list of task ids."})

        tasks = {task.id: task for task in project.tasks.all()}
        if len(order) != len(set(order)) or set(order) != set(tasks):
            raise ValidationError(
                {"order": "The list must contain every task of this project exactly once."}
            )

        now = timezone.now()
        for position, task_id in enumerate(order, start=1):
            tasks[task_id].position = position
            tasks[task_id].updated_at = now

        with transaction.atomic():
            # One query that updates every row (save() would be one per task).
            Task.objects.bulk_update(tasks.values(), ["position", "updated_at"])

        context = self.get_serializer_context()
        return Response(
            TaskSerializer(project.tasks.all(), many=True, context=context).data
        )


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer

    def get_queryset(self):
        params = self.request.query_params
        queryset = Task.objects.filter(
            project__owner=self.request.user
        ).select_related("project")

        project_id = read_int(params, "project")
        if project_id is not None:
            queryset = queryset.filter(project_id=project_id)
        if params.get("status"):
            queryset = queryset.filter(status=params["status"])
        if params.get("date"):
            queryset = queryset.filter(scheduled_date=read_date(params, "date"))
        if params.get("date_from"):
            queryset = queryset.filter(scheduled_date__gte=read_date(params, "date_from"))
        if params.get("date_to"):
            queryset = queryset.filter(scheduled_date__lte=read_date(params, "date_to"))

        # When browsing by date, show a calendar order.
        if any(params.get(key) for key in ("date", "date_from", "date_to")):
            queryset = queryset.order_by("scheduled_date", "project_id", "position", "id")
        return queryset

    # A finished project goes back to ACTIVE if new work appears in it.
    def perform_create(self, serializer):
        task = serializer.save()
        reopen_project_if_incomplete(task.project)

    def perform_update(self, serializer):
        task = serializer.save()
        reopen_project_if_incomplete(task.project)

    def perform_destroy(self, instance):
        project = instance.project
        instance.delete()
        reopen_project_if_incomplete(project)

    def _result(self, task, changed, milestone_before):
        """Everything React needs to update the screen in one response."""
        context = self.get_serializer_context()
        after = progress_snapshot(task.project)["current_milestone"]
        return {
            "task": TaskSerializer(task, context=context).data,
            "project": ProjectSerializer(task.project, context=context).data,
            "changed": changed,
            "milestone_changed": getattr(milestone_before, "id", None)
            != getattr(after, "id", None),
            "message": None,  # filled in only when a completion is newly created
            "achievements": [],  # same: only newly earned ones
        }

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        task = self.get_object()
        local_date = read_date(request.data, "date")  # the user's local date
        local_date = read_date(request.data, "date")  # the user's local date
        check_completion_date(local_date)
        notes = str(request.data.get("notes") or "")[:2000]
        before = progress_snapshot(task.project)["current_milestone"]
        try:
            _, created = complete_task(task, local_date, notes)
        except ValueError as error:
            raise ValidationError(str(error))

        result = self._result(task, created, before)
        if created:
            # The completion is already saved. These extras must NEVER be
            # able to turn it into an error, so each is isolated and logged.
            try:
                result["message"] = completion_message(
                    request.user,
                    task,
                    result["project"]["progress"],
                    result["milestone_changed"],
                    local_date,
                )
            except Exception:
                logger.exception("Could not build the motivation message")

            try:
                earned = evaluate_achievements(
                    request.user,
                    task,
                    result["project"]["progress"],
                    result["milestone_changed"],
                    local_date,
                )
                result["achievements"] = AchievementSerializer(earned, many=True).data
            except Exception:
                logger.exception("Could not evaluate achievements")

        return Response(result)

    @action(detail=True, methods=["post"])
    def undo(self, request, pk=None):
        task = self.get_object()
        before = progress_snapshot(task.project)["current_milestone"]
        record = undo_task(task)
        return Response(self._result(task, record is not None, before))


class TodayView(APIView):
    """Everything the dashboard needs for one calendar day."""

    def get(self, request):
        day = read_date(request.query_params, "date", required=False) or timezone.localdate()
        context = {"request": request}

        # Active tasks in active OR completed projects. Completed projects
        # stay in, so finishing a project's last task doesn't shrink today's total.
        tasks = (
            Task.objects.filter(
                project__owner=request.user,
                project__status__in=[Project.Status.ACTIVE, Project.Status.COMPLETED],
                status=Task.Status.ACTIVE,
            )
            .select_related("project")
            .annotate(done=has_active_completion())
        )

        todays = list(
            tasks.filter(scheduled_date=day).order_by("project_id", "position", "id")
        )
        completed_count = sum(1 for task in todays if task.done)
        total = len(todays)

        daily = {
            "total": total,
            "completed": completed_count,
            "remaining": total - completed_count,
            "percentage": completed_count * 100 // total if total else 0,
        }

        grouped = []
        for _, group in groupby(todays, key=lambda task: task.project_id):
            group = list(group)
            project = group[0].project
            grouped.append({
                "project": {"id": project.id, "title": project.title, "icon": project.icon},
                "tasks": TaskSerializer(group, many=True, context=context).data,
            })

        # Missed tasks are NEVER auto-completed. They are just listed.
        overdue = tasks.filter(scheduled_date__lt=day, done=False).order_by(
            "scheduled_date", "project_id", "position"
        )
        upcoming = tasks.filter(scheduled_date__gt=day).order_by(
            "scheduled_date", "project_id", "position"
        )[:5]

        return Response({
            "date": day,
            "daily": daily,
            "motivation": dashboard_message(request.user, day, daily),
            "tough_love": tough_love_message(request.user, day, daily, overdue.count()),
            "projects": grouped,
            "overdue": TaskSerializer(overdue, many=True, context=context).data,
            "upcoming": TaskSerializer(upcoming, many=True, context=context).data,
        })


class AchievementsView(APIView):
    """Earned achievements, locked ones with progress, and two headline stats."""

    def get(self, request):
        day = read_date(request.query_params, "date", required=False) or timezone.localdate()

        earned = Achievement.objects.filter(owner=request.user).select_related("project")
        earned_types = set(
            earned.filter(project__isnull=True).values_list("achievement_type", flat=True)
        )
        total = total_completed(request.user)
        streak = current_streak(request.user, day)

        return Response({
            "stats": {"tasks_completed": total, "current_streak": streak},
            "earned": AchievementSerializer(earned, many=True).data,
            "locked": locked_entries(earned_types, total, streak),
        })