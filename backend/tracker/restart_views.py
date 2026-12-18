from rest_framework.response import Response
from rest_framework.views import APIView

from .plan_views import own_project
from .services import restart_preview, restart_project
from .validation import check_completion_date
from .views import read_date

DATE_FIELDS = ("old_first", "old_last", "new_first", "new_last")


def present(plan):
    data = dict(plan)
    for name in DATE_FIELDS:
        data[name] = data[name].isoformat()
    return data


class RestartPreviewView(APIView):
    """What a restart would do. Changes nothing."""

    def get(self, request, project_id):
        project = own_project(request, project_id)  # 404 unless it is YOUR project
        today = read_date(request.query_params, "date")  # your local date
        check_completion_date(today)
        try:
            return Response(present(restart_preview(project, today)))
        except ValueError as error:
            return Response({"detail": str(error)}, status=400)


class RestartView(APIView):
    """Back to Day 1."""

    def post(self, request, project_id):
        project = own_project(request, project_id)
        today = read_date(request.data, "date")
        check_completion_date(today)
        try:
            return Response(present(restart_project(project, today)))
        except ValueError as error:
            return Response({"detail": str(error)}, status=400)