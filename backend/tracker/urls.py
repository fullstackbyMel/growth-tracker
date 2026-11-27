from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .history_views import HistoryView
from .views import AchievementsView, ProjectViewSet, TaskViewSet, TodayView

router = DefaultRouter()
router.register("projects", ProjectViewSet, basename="project")
router.register("tasks", TaskViewSet, basename="task")

urlpatterns = [
    path("today/", TodayView.as_view()),
    path("achievements/", AchievementsView.as_view()),
    path("history/", HistoryView.as_view()),
    path("", include(router.urls)),
]