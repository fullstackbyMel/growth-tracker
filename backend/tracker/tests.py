
from datetime import date

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .milestone_templates import create_milestones
from .models import CompletionRecord, Project, Task
from .services import progress_snapshot

# Create your tests here.


TODAY = date(2026, 11, 26)
YESTERDAY = date(2026, 11, 25)
TOMORROW = date(2026, 11, 27)


class ApiTestCase(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user("me", password="pw")
        self.other = User.objects.create_user("other", password="pw")
        self.client.force_authenticate(self.user)
        self.project = Project.objects.create(owner=self.user, title="Becoming Articulate")
        create_milestones(self.project)

    def make_tasks(self, count, day=TODAY, project=None):
        project = project or self.project
        return [
            Task.objects.create(
                project=project, title=f"Task {i}", scheduled_date=day, position=i
            )
            for i in range(1, count + 1)
        ]

    def complete_via_orm(self, tasks):
        for task in tasks:
            CompletionRecord.objects.create(task=task, completion_date=TODAY)


class ProgressTests(ApiTestCase):
    def test_progress_is_completed_over_total(self):
        tasks = self.make_tasks(20)
        self.complete_via_orm(tasks[:5])
        snap = progress_snapshot(self.project)
        self.assertEqual(snap["total_tasks"], 20)
        self.assertEqual(snap["completed_tasks"], 5)
        self.assertEqual(snap["percentage"], 25)

    def test_cancelled_tasks_are_not_eligible(self):
        tasks = self.make_tasks(20)
        self.complete_via_orm(tasks[:5])
        tasks[19].status = Task.Status.CANCELLED
        tasks[19].save()
        snap = progress_snapshot(self.project)
        self.assertEqual(snap["total_tasks"], 19)
        self.assertEqual(snap["percentage"], 26)  # 500 // 19, rounded down

    def test_empty_project_is_zero_percent(self):
        self.assertEqual(progress_snapshot(self.project)["percentage"], 0)

    def test_milestone_matches_percentage(self):
        response = self.client.post(
            "/api/projects/",
            {"title": "Speaking", "visual_theme": "speaking"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        project = Project.objects.get(id=response.data["id"])
        self.assertEqual(project.milestones.count(), 6)

        tasks = self.make_tasks(20, project=project)
        self.complete_via_orm(tasks[:9])  # 45%
        snap = progress_snapshot(project)
        self.assertEqual(snap["percentage"], 45)
        self.assertEqual(snap["current_milestone"].threshold_percentage, 40)
        self.assertEqual(snap["next_milestone"].threshold_percentage, 60)


class CompletionTests(ApiTestCase):
    def test_complete_updates_progress(self):
        tasks = self.make_tasks(4)
        response = self.client.post(
            f"/api/tasks/{tasks[0].id}/complete/", {"date": "2026-11-26"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["task"]["is_completed"])
        self.assertEqual(response.data["project"]["progress"]["percentage"], 25)

    def test_completing_twice_creates_one_record(self):
        task = self.make_tasks(1)[0]
        url = f"/api/tasks/{task.id}/complete/"
        first = self.client.post(url, {"date": "2026-11-26"}, format="json")
        second = self.client.post(url, {"date": "2026-11-26"}, format="json")
        self.assertTrue(first.data["changed"])
        self.assertFalse(second.data["changed"])
        self.assertEqual(CompletionRecord.objects.filter(task=task).count(), 1)

    def test_undo_keeps_history_and_allows_recompletion(self):
        task = self.make_tasks(1)[0]
        complete = f"/api/tasks/{task.id}/complete/"
        undo = f"/api/tasks/{task.id}/undo/"

        self.client.post(complete, {"date": "2026-11-26"}, format="json")
        response = self.client.post(undo, {}, format="json")
        self.assertEqual(response.data["project"]["progress"]["percentage"], 0)
        self.assertEqual(CompletionRecord.objects.filter(task=task).count(), 1)
        self.assertIsNotNone(CompletionRecord.objects.get(task=task).undone_at)

        self.client.post(complete, {"date": "2026-11-26"}, format="json")
        self.assertEqual(CompletionRecord.objects.filter(task=task).count(), 2)
        self.assertEqual(
            CompletionRecord.objects.filter(task=task, undone_at__isnull=True).count(), 1
        )

    def test_undo_on_incomplete_task_changes_nothing(self):
        task = self.make_tasks(1)[0]
        response = self.client.post(f"/api/tasks/{task.id}/undo/", {}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["changed"])

    def test_cannot_complete_cancelled_task(self):
        task = self.make_tasks(1)[0]
        task.status = Task.Status.CANCELLED
        task.save()
        response = self.client.post(
            f"/api/tasks/{task.id}/complete/", {"date": "2026-11-26"}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_complete_requires_a_date(self):
        task = self.make_tasks(1)[0]
        response = self.client.post(f"/api/tasks/{task.id}/complete/", {}, format="json")
        self.assertEqual(response.status_code, 400)


class TodayTests(ApiTestCase):
    def test_today_groups_tasks_and_lists_overdue_without_completing_them(self):
        today_tasks = self.make_tasks(2, day=TODAY)
        missed = self.make_tasks(1, day=YESTERDAY)[0]
        self.make_tasks(1, day=TOMORROW)

        response = self.client.get("/api/today/?date=2026-11-26")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["daily"]["total"], 2)
        self.assertEqual(len(response.data["projects"]), 1)
        self.assertEqual(len(response.data["overdue"]), 1)
        self.assertEqual(len(response.data["upcoming"]), 1)
        self.assertFalse(response.data["overdue"][0]["is_completed"])
        self.assertFalse(
            CompletionRecord.objects.filter(task=missed).exists()
        )  # never silently completed

        self.complete_via_orm(today_tasks[:1])
        response = self.client.get("/api/today/?date=2026-11-26")
        self.assertEqual(response.data["daily"]["completed"], 1)
        self.assertEqual(response.data["daily"]["percentage"], 50)

    def test_rescheduling_a_missed_task(self):
        missed = self.make_tasks(1, day=YESTERDAY)[0]
        self.client.patch(
            f"/api/tasks/{missed.id}/", {"scheduled_date": "2026-11-26"}, format="json"
        )
        response = self.client.get("/api/today/?date=2026-11-26")
        self.assertEqual(response.data["daily"]["total"], 1)
        self.assertEqual(len(response.data["overdue"]), 0)

    def test_invalid_date_is_rejected(self):
        response = self.client.get("/api/today/?date=2026-02-31")
        self.assertEqual(response.status_code, 400)


class ValidationAndSecurityTests(ApiTestCase):
    def test_target_date_before_start_date_is_rejected(self):
        response = self.client.post(
            "/api/projects/",
            {"title": "Bad", "start_date": "2026-12-01", "target_date": "2026-11-01"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_task_position_is_assigned_automatically(self):
        for expected in (1, 2):
            response = self.client.post(
                "/api/tasks/",
                {"project": self.project.id, "title": "T", "scheduled_date": "2026-11-26"},
                format="json",
            )
            self.assertEqual(response.status_code, 201)
            self.assertEqual(response.data["position"], expected)

    def test_other_users_projects_are_invisible(self):
        theirs = Project.objects.create(owner=self.other, title="Secret")
        self.assertEqual(self.client.get(f"/api/projects/{theirs.id}/").status_code, 404)

    def test_cannot_add_task_to_other_users_project(self):
        theirs = Project.objects.create(owner=self.other, title="Secret")
        response = self.client.post(
            "/api/tasks/",
            {"project": theirs.id, "title": "Sneaky", "scheduled_date": "2026-11-26"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_api_requires_authentication_when_not_in_debug(self):
        self.client.force_authenticate(None)
        self.assertIn(self.client.get("/api/projects/").status_code, (401, 403))