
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


class ProjectManagementTests(ApiTestCase):
    def patch(self, project, data):
        return self.client.patch(f"/api/projects/{project.id}/", data, format="json")

    def test_pause_archive_and_reactivate(self):
        for status in ("paused", "archived", "active"):
            response = self.patch(self.project, {"status": status})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["status"], status)

    def test_completed_status_cannot_be_set_by_hand(self):
        response = self.patch(self.project, {"status": "completed"})
        self.assertEqual(response.status_code, 400)

    def test_theme_cannot_change_after_creation(self):
        response = self.patch(self.project, {"visual_theme": "fitness"})
        self.assertEqual(response.status_code, 400)

    def test_target_date_can_be_cleared_while_moving_start_date(self):
        project = Project.objects.create(
            owner=self.user, title="Dated",
            start_date=date(2026, 11, 1), target_date=date(2026, 12, 1),
        )
        response = self.patch(
            project, {"start_date": "2027-01-01", "target_date": None}
        )
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["target_date"])

    def test_deleting_a_project_removes_its_tasks_and_history(self):
        task = self.make_tasks(1)[0]
        CompletionRecord.objects.create(task=task, completion_date=TODAY)
        response = self.client.delete(f"/api/projects/{self.project.id}/")
        self.assertEqual(response.status_code, 204)
        self.assertEqual(Task.objects.count(), 0)
        self.assertEqual(CompletionRecord.objects.count(), 0)

class TaskManagementTests(ApiTestCase):
    def reorder(self, project, order):
        return self.client.post(
            f"/api/projects/{project.id}/reorder_tasks/", {"order": order}, format="json"
        )

    def test_reorder_tasks(self):
        a, b, c = self.make_tasks(3)
        response = self.reorder(self.project, [c.id, a.id, b.id])
        self.assertEqual(response.status_code, 200)
        self.assertEqual([t["id"] for t in response.data], [c.id, a.id, b.id])
        for expected, task in enumerate([c, a, b], start=1):
            task.refresh_from_db()
            self.assertEqual(task.position, expected)

    def test_reorder_rejects_missing_or_duplicate_ids(self):
        a, b = self.make_tasks(2)
        self.assertEqual(self.reorder(self.project, [a.id]).status_code, 400)
        self.assertEqual(self.reorder(self.project, [a.id, a.id]).status_code, 400)
        self.assertEqual(self.reorder(self.project, "nope").status_code, 400)

    def test_cannot_reorder_other_users_project(self):
        theirs = Project.objects.create(owner=self.other, title="Secret")
        self.assertEqual(self.reorder(theirs, []).status_code, 404)

    def test_task_cannot_be_moved_to_another_project(self):
        task = self.make_tasks(1)[0]
        other_project = Project.objects.create(owner=self.user, title="Other")
        response = self.client.patch(
            f"/api/tasks/{task.id}/", {"project": other_project.id}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_position_cannot_be_set_directly(self):
        task = self.make_tasks(1)[0]
        self.client.patch(f"/api/tasks/{task.id}/", {"position": 99}, format="json")
        task.refresh_from_db()
        self.assertEqual(task.position, 1)

    def test_date_range_filter_orders_by_date(self):
        later = self.make_tasks(1, day=TOMORROW)[0]
        sooner = self.make_tasks(1, day=TODAY)[0]
        self.make_tasks(1, day=date(2027, 1, 1)) 
        response = self.client.get("/api/tasks/?date_from=2026-11-26&date_to=2026-11-27")
        self.assertEqual([t["id"] for t in response.data], [sooner.id, later.id])

    def test_estimated_minutes_must_be_positive(self):
        response = self.client.post(
            "/api/tasks/",
            {
                "project": self.project.id, "title": "T",
                "scheduled_date": "2026-11-26", "estimated_minutes": 0,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

class CompletionRulesTests(ApiTestCase):
    def complete(self, task, day="2026-11-26", **extra):
        return self.client.post(
            f"/api/tasks/{task.id}/complete/", {"date": day, **extra}, format="json"
        )

    def undo(self, task):
        return self.client.post(f"/api/tasks/{task.id}/undo/", {}, format="json")

    def test_cannot_complete_task_in_paused_project(self):
        task = self.make_tasks(1)[0]
        self.project.status = Project.Status.PAUSED
        self.project.save()
        self.assertEqual(self.complete(task).status_code, 400)
        self.assertFalse(CompletionRecord.objects.filter(task=task).exists())

    def test_can_undo_after_project_is_paused(self):
        task = self.make_tasks(1)[0]
        self.complete(task)
        self.project.status = Project.Status.PAUSED
        self.project.save()
        response = self.undo(task)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["changed"])

    def test_completion_date_is_the_date_the_browser_sent(self):
        # Finishing tomorrow's task today records TODAY as the completion date.
        task = self.make_tasks(1, day=TOMORROW)[0]
        self.complete(task, "2026-11-26")
        record = CompletionRecord.objects.get(task=task)
        self.assertEqual(record.completion_date, TODAY)
        task.refresh_from_db()
        self.assertEqual(task.scheduled_date, TOMORROW)

    def test_completed_overdue_task_leaves_the_overdue_list(self):
        missed = self.make_tasks(1, day=YESTERDAY)[0]
        before = self.client.get("/api/today/?date=2026-11-26")
        self.assertEqual(len(before.data["overdue"]), 1)

        self.complete(missed)
        after = self.client.get("/api/today/?date=2026-11-26")
        self.assertEqual(len(after.data["overdue"]), 0)

    def test_daily_progress_follows_complete_and_undo(self):
        tasks = self.make_tasks(2)
        self.complete(tasks[0])
        daily = self.client.get("/api/today/?date=2026-11-26").data["daily"]
        self.assertEqual(
            (daily["completed"], daily["remaining"], daily["percentage"]), (1, 1, 50)
        )

        self.undo(tasks[0])
        daily = self.client.get("/api/today/?date=2026-11-26").data["daily"]
        self.assertEqual(
            (daily["completed"], daily["remaining"], daily["percentage"]), (0, 2, 0)
        )

    def test_milestone_changed_flag(self):
        # Generic milestones sit at 0 / 25 / 50 / 75 / 100 percent.
        tasks = self.make_tasks(8)
        first = self.complete(tasks[0])   # 12%: still the first milestone
        second = self.complete(tasks[1])  # 25%: crosses a milestone
        self.assertFalse(first.data["milestone_changed"])
        self.assertTrue(second.data["milestone_changed"])
        milestone = second.data["project"]["progress"]["current_milestone"]
        self.assertEqual(milestone["threshold_percentage"], 25)

    def test_null_notes_do_not_crash(self):
        task = self.make_tasks(1)[0]
        response = self.complete(task, notes=None)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(CompletionRecord.objects.get(task=task).notes, "")

class StageTests(ApiTestCase):
    def make_speaking_project(self):
        response = self.client.post(
            "/api/projects/",
            {"title": "Speaking", "visual_theme": "speaking"},
            format="json",
        )
        return Project.objects.get(id=response.data["id"])

    def test_stage_index_and_count(self):
        project = self.make_speaking_project()
        tasks = self.make_tasks(20, project=project)
        self.complete_via_orm(tasks[:9])  # 45% -> thresholds 0, 20, 40 reached
        progress = self.client.get(f"/api/projects/{project.id}/").data["progress"]
        self.assertEqual(progress["stage_index"], 2)
        self.assertEqual(progress["stage_count"], 6)

    def test_last_stage_only_at_one_hundred_percent(self):
        project = self.make_speaking_project()
        tasks = self.make_tasks(10, project=project)
        self.complete_via_orm(tasks[:9])  # 90%
        progress = self.client.get(f"/api/projects/{project.id}/").data["progress"]
        self.assertEqual(progress["stage_index"], 4)
        self.complete_via_orm(tasks[9:])  # 100%
        progress = self.client.get(f"/api/projects/{project.id}/").data["progress"]
        self.assertEqual(progress["stage_index"], 5)

    def test_project_without_milestones_is_safe(self):
        bare = Project.objects.create(owner=self.user, title="Bare")
        progress = self.client.get(f"/api/projects/{bare.id}/").data["progress"]
        self.assertEqual(progress["stage_count"], 0)
        self.assertEqual(progress["stage_index"], 0)
        self.assertIsNone(progress["current_milestone"])

    def test_project_includes_its_milestones_in_order(self):
        project = self.make_speaking_project()
        data = self.client.get(f"/api/projects/{project.id}/").data
        thresholds = [m["threshold_percentage"] for m in data["milestones"]]
        self.assertEqual(thresholds, [0, 20, 40, 60, 80, 100])