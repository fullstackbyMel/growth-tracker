from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .auth_views import LoginView, LogoutView, MeView
from .calendar_views import CalendarView
from .history_views import HistoryView
from .import_views import ImportPreviewView, ImportTemplateView
from .output_views import ReviewSubmissionView, TaskSubmissionsView
from .plan_views import AiStatusView, BulkTasksView, GeneratePlanView
from .restart_views import RestartPreviewView, RestartView
from .views import AchievementsView, ProjectViewSet, TaskViewSet, TodayView

router = DefaultRouter()
router.register("projects", ProjectViewSet, basename="project")
router.register("tasks", TaskViewSet, basename="task")

urlpatterns = [
    path("auth/me/", MeView.as_view()),
    path("auth/login/", LoginView.as_view()),
    path("auth/logout/", LogoutView.as_view()),
    path("today/", TodayView.as_view()),
    path("calendar/", CalendarView.as_view()),
    path("achievements/", AchievementsView.as_view()),
    path("history/", HistoryView.as_view()),
    path("ai/status/", AiStatusView.as_view()),
    path("import/template/", ImportTemplateView.as_view()),
    path("projects/<int:project_id>/generate_plan/", GeneratePlanView.as_view()),
    path("projects/<int:project_id>/bulk_tasks/", BulkTasksView.as_view()),
    path("projects/<int:project_id>/import_preview/", ImportPreviewView.as_view()),
    path("projects/<int:project_id>/restart_preview/", RestartPreviewView.as_view()),
    path("projects/<int:project_id>/restart/", RestartView.as_view()),
    path("tasks/<int:task_id>/submissions/", TaskSubmissionsView.as_view()),
    path("submissions/<int:submission_id>/review/", ReviewSubmissionView.as_view()),
    path("", include(router.urls)),
]