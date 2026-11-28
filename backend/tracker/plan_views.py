from django.db import transaction
from django.db.models import Max
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from .models import Project, Task
from .plan_ai import PlanError, generate_plan, plans_enabled
from .plan_serializers import BulkTasksSerializer, PlanRequestSerializer
from .serializers import ProjectSerializer
from .services import reopen_project_if_incomplete
from .validation import MAX_ID


class PlanRateThrottle(UserRateThrottle):
    scope = "ai_plan"  # the 10/hour rate in settings.py


def own_project(request, project_id):
    """The project, only if it is YOURS. Anyone else's looks like a 404."""
    if project_id > MAX_ID:
        raise Http404
    return get_object_or_404(Project, pk=project_id, owner=request.user)


class AiStatusView(APIView):
    """Lets the UI explain "AI is off" instead of failing on click."""

    def get(self, request):
        return Response({"plans_enabled": plans_enabled()})


class GeneratePlanView(APIView):
    """Returns a DRAFT. Saves nothing."""

    throttle_classes = [PlanRateThrottle]

    def post(self, request, project_id):
        project = own_project(request, project_id)
        form = PlanRequestSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data

        try:
            tasks = generate_plan(project.title, data["prompt"], data["slots"])
        except PlanError as error:
            return Response({"detail": str(error)}, status=error.status)

        return Response(
            {"ai_generated": True, "requested": len(data["slots"]), "tasks": tasks}
        )


class BulkTasksView(APIView):
    """Saves the list you reviewed. All or nothing."""

    def post(self, request, project_id):
        project = own_project(request, project_id)
        form = BulkTasksSerializer(data=request.data)
        form.is_valid(raise_exception=True)  # nothing is written if any task is invalid

        # sorted() is stable, so tasks on the same date keep the order you gave.
        ordered = sorted(form.validated_data["tasks"], key=lambda item: item["scheduled_date"])

        with transaction.atomic():
            last = project.tasks.aggregate(highest=Max("position"))["highest"] or 0
            for offset, item in enumerate(ordered, start=1):
                Task.objects.create(project=project, position=last + offset, **item)

        reopen_project_if_incomplete(project)  # new work reopens a finished project
        return Response(
            {
                "created": len(ordered),
                "project": ProjectSerializer(project, context={"request": request}).data,
            },
            status=201,
        )