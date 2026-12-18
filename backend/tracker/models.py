from django.db import models
from django.conf import settings
from django.core.validators import MaxValueValidator
from django.db.models import F, Q
from django.utils import timezone

# Create your models here.
class Project(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        PAUSED = "paused", "Paused"
        ARCHIVED = "archived", "Archived"
        COMPLETED = "completed", "Completed"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="projects",
    )
    title = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    start_date = models.DateField(default=timezone.localdate)
    target_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.ACTIVE
    )
    icon = models.CharField(max_length=16, default="🌱")
    visual_theme = models.CharField(max_length=30, default="generic")
    # Set each time the project is restarted ("back to Day 1").
    restarted_at = models.DateTimeField(null=True, blank=True)
    restart_count = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(target_date__isnull=True)
                | Q(target_date__gte=F("start_date")),
                name="project_target_not_before_start",
            ),
        ]

    def __str__(self):
        return self.title


class Task(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(
        Project, on_delete=models.CASCADE, related_name="tasks"
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    scheduled_date = models.DateField()
    scheduled_time = models.TimeField(null=True, blank=True)
    
    position = models.PositiveIntegerField(default=0)
    estimated_minutes = models.PositiveIntegerField(null=True, blank=True)
    requires_output = models.BooleanField(default=False)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.ACTIVE
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["project", "position", "id"]

    def __str__(self):
        return f"{self.project.title}: {self.title}"


class CompletionRecord(models.Model):
    task = models.ForeignKey(
        Task, on_delete=models.CASCADE, related_name="completions"
    )
    completion_date = models.DateField()
    completed_at = models.DateTimeField(default=timezone.now)
    undone_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    # True when a restart put this completion away. It still counts for history
    # and streaks, but no longer counts toward the project's progress.
    restarted = models.BooleanField(default=False)

    class Meta:
        ordering = ["-completed_at"]
        constraints = [
            # At most ONE active (not undone) completion per task.
            models.UniqueConstraint(
                fields=["task"],
                condition=Q(undone_at__isnull=True),
                name="one_active_completion_per_task",
            ),
        ]

    @property
    def is_active(self):
        return self.undone_at is None

    def __str__(self):
        state = "active" if self.is_active else "undone"
        return f"{self.task.title} ({self.completion_date}, {state})"


class Milestone(models.Model):
    

    project = models.ForeignKey(
        Project, on_delete=models.CASCADE, related_name="milestones"
    )
    title = models.CharField(max_length=100)
    threshold_percentage = models.PositiveSmallIntegerField(
        validators=[MaxValueValidator(100)]
    )
    icon = models.CharField(max_length=16, blank=True)
    description = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["project", "threshold_percentage"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "threshold_percentage"],
                name="unique_threshold_per_project",
            ),
        ]

    def __str__(self):
        return f"{self.project.title}: {self.title} ({self.threshold_percentage}%)"


class Achievement(models.Model):
    class Type(models.TextChoices):
        FIRST_TASK = "first_task", "First Task Completed"
        FIRST_DAY = "first_day", "First Day of Progress"
        TASKS_5 = "tasks_5", "5 Tasks Completed"
        TASKS_10 = "tasks_10", "10 Tasks Completed"
        STREAK_7 = "streak_7", "7-Day Consistency"
        STREAK_30 = "streak_30", "30-Day Consistency"
        PROJECT_MILESTONE = "project_milestone", "Project Milestone Reached"
        PROJECT_COMPLETED = "project_completed", "Project Completed"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="achievements",
    )
    achievement_type = models.CharField(max_length=20, choices=Type.choices)
    title = models.CharField(max_length=100)
    description = models.CharField(max_length=255, blank=True)
    icon = models.CharField(max_length=16, default="🏆")
    
    project = models.ForeignKey(
        Project, null=True, blank=True, on_delete=models.CASCADE,
        related_name="achievements",
    )
    milestone = models.ForeignKey(
        Milestone, null=True, blank=True, on_delete=models.CASCADE,
        related_name="achievements",
    )
    date_earned = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-date_earned"]
        constraints = [
            
            models.UniqueConstraint(
                fields=["owner", "achievement_type"],
                condition=Q(project__isnull=True),
                name="unique_global_achievement",
            ),
            
            models.UniqueConstraint(
                fields=["owner", "achievement_type", "project"],
                condition=Q(project__isnull=False, milestone__isnull=True),
                name="unique_project_achievement",
            ),
            
            models.UniqueConstraint(
                fields=["owner", "milestone"],
                condition=Q(milestone__isnull=False),
                name="unique_milestone_achievement",
            ),
        ]

    def __str__(self):
        return self.title

class MotivationLog(models.Model):
    """Remembers what we said, so the same message is not repeated too soon."""

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="motivation_logs",
    )
    text = models.CharField(max_length=300)
    source = models.CharField(max_length=10, default="template")  # "template" or "ai"
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.text

class Submission(models.Model):
    """One attempt at a task's output, with its (optional) AI review."""

    task = models.ForeignKey(
        Task, on_delete=models.CASCADE, related_name="submissions"
    )
    output_text = models.TextField()
    # Filled in only when an AI review succeeded.
    score = models.PositiveSmallIntegerField(null=True, blank=True)
    review = models.JSONField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(score__isnull=True) | Q(score__lte=10),
                name="submission_score_at_most_10",
            ),
        ]

    def __str__(self):
        return f"{self.task.title} (attempt {self.pk})"