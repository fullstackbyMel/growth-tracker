from datetime import date

from django.db.models import Max
from django.utils import timezone
from rest_framework import serializers

from .milestone_templates import MILESTONE_TEMPLATES
from .models import Achievement, Milestone, Project, Submission, Task
from .services import output_ready, progress_snapshot

MIN_DATE = date(2000, 1, 1)
MAX_DATE = date(2100, 12, 31)


def check_date_range(value):
    """Reject absurd dates. None (an optional date left empty) is fine."""
    if value is not None and not (MIN_DATE <= value <= MAX_DATE):
        raise serializers.ValidationError("Choose a date between 2000 and 2100.")
    return value


class MilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = Milestone
        fields = ["id", "title", "threshold_percentage", "icon", "description"]


class ProjectSerializer(serializers.ModelSerializer):
    visual_theme = serializers.ChoiceField(
        choices=list(MILESTONE_TEMPLATES), default="generic"
    )
    # Computed on the fly from real task data (never stored).
    progress = serializers.SerializerMethodField()
    # All stages of this project, ordered by threshold (read-only here).
    milestones = MilestoneSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = [
            "id", "title", "description", "start_date", "target_date",
            "status", "icon", "visual_theme", "created_at", "updated_at",
            "progress", "milestones", "restart_count", "restarted_at",
        ]
        read_only_fields = ["created_at", "updated_at", "restart_count", "restarted_at"]
        extra_kwargs = {"description": {"max_length": 2000}}

    def get_progress(self, obj):
        snap = progress_snapshot(obj)
        current = snap["current_milestone"]
        upcoming = snap["next_milestone"]
        return {
            "total_tasks": snap["total_tasks"],
            "completed_tasks": snap["completed_tasks"],
            "percentage": snap["percentage"],
            "stage_index": snap["stage_index"],
            "stage_count": snap["stage_count"],
            "current_milestone": MilestoneSerializer(current).data if current else None,
            "next_milestone": MilestoneSerializer(upcoming).data if upcoming else None,
        }

    def validate_start_date(self, value):
        return check_date_range(value)

    def validate_target_date(self, value):
        return check_date_range(value)

    def validate_status(self, value):
        # 'completed' must be earned, not typed in. Keeping an
        # already-completed project completed is fine.
        already = self.instance is not None and self.instance.status == value
        if value == Project.Status.COMPLETED and not already:
            raise serializers.ValidationError(
                "Projects are completed through progress, not set by hand."
            )
        return value

    def validate_visual_theme(self, value):
        # Milestones were copied from the theme at creation, so it is locked.
        if self.instance is not None and value != self.instance.visual_theme:
            raise serializers.ValidationError(
                "The theme cannot be changed after the project is created."
            )
        return value

    def validate(self, attrs):
        instance = self.instance
        start = attrs.get("start_date") or (
            instance.start_date if instance else timezone.localdate()
        )
        # "target_date" in attrs distinguishes "set it to empty" from "not sent".
        if "target_date" in attrs:
            target = attrs["target_date"]
        else:
            target = instance.target_date if instance else None

        if target and target < start:
            raise serializers.ValidationError(
                {"target_date": "Target date cannot be before the start date."}
            )
        return attrs


class TaskSerializer(serializers.ModelSerializer):
    project_title = serializers.CharField(source="project.title", read_only=True)
    is_completed = serializers.SerializerMethodField()
    completed_at = serializers.SerializerMethodField()
    submission_count = serializers.SerializerMethodField()
    output_ready = serializers.SerializerMethodField()
    latest_score = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id", "project", "project_title", "title", "description",
            "scheduled_date", "scheduled_time", "position",
            "estimated_minutes", "requires_output", "status",
            "is_completed", "completed_at", "submission_count", "output_ready", "latest_score",
            "created_at", "updated_at",
        ]
        # `position` only changes through the reorder endpoint.
        read_only_fields = ["position", "created_at", "updated_at"]
        extra_kwargs = {
            "estimated_minutes": {"min_value": 1, "max_value": 1440},
            "description": {"max_length": 5000},
        }

    def _active_completion(self, obj):
        return obj.completions.filter(undone_at__isnull=True).first()

    def get_is_completed(self, obj):
        return self._active_completion(obj) is not None

    def get_completed_at(self, obj):
        record = self._active_completion(obj)
        return record.completed_at if record else None

    def get_submission_count(self, obj):
        return obj.submissions.count()

    def get_output_ready(self, obj):
        return output_ready(obj)

    def get_latest_score(self, obj):
        # Submissions are ordered newest first; unreviewed ones have no score.
        return (
            obj.submissions.filter(score__isnull=False)
            .values_list("score", flat=True)
            .first()
        )

    def validate_scheduled_date(self, value):
        return check_date_range(value)

    def validate_project(self, project):
        # Security: you may only add tasks to YOUR projects.
        request = self.context["request"]
        if project.owner_id != request.user.id:
            raise serializers.ValidationError("Project not found.")
        # A task belongs to its project for life.
        if self.instance is not None and project.pk != self.instance.project_id:
            raise serializers.ValidationError(
                "A task cannot be moved to another project."
            )
        return project

    def create(self, validated_data):
        # New tasks go to the end of their project.
        last = Task.objects.filter(
            project=validated_data["project"]
        ).aggregate(highest=Max("position"))["highest"]
        validated_data["position"] = (last or 0) + 1
        return super().create(validated_data)


class AchievementSerializer(serializers.ModelSerializer):
    project_title = serializers.SerializerMethodField()

    class Meta:
        model = Achievement
        fields = [
            "id", "achievement_type", "title", "description", "icon",
            "project", "project_title", "date_earned",
        ]
        read_only_fields = fields

    def get_project_title(self, obj):
        return obj.project.title if obj.project_id else None


class SubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Submission
        fields = [
            "id", "task", "output_text", "score", "review",
            "reviewed_at", "created_at",
        ]
        read_only_fields = fields