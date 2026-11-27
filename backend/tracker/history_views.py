from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from .history import build_history
from .models import Achievement
from .serializers import AchievementSerializer
from .views import read_date

MILESTONE_TYPES = [
    Achievement.Type.PROJECT_MILESTONE,
    Achievement.Type.PROJECT_COMPLETED,
]


class HistoryView(APIView):
    """Everything the History page needs, relative to the user's LOCAL date."""

    def get(self, request):
        today = read_date(request.query_params, "date", required=False) or timezone.localdate()
        data = build_history(request.user, today)

        milestones = Achievement.objects.filter(
            owner=request.user, achievement_type__in=MILESTONE_TYPES
        ).select_related("project")[:50]
        data["milestones"] = AchievementSerializer(milestones, many=True).data
        return Response(data)