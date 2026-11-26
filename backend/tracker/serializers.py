from django.db.models import Max
from django.utils import timezone
from rest_framework import serializers

from .milestone_templates import MILESTONE_TEMPLATES
from .models import Milestone, Project, Task
from .services import progress_snapshot


class MilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = Milestone
        fields = ["id", "title", "threshold_percentage", "icon", "description"]


class ProjectSerializer(serializers.ModelSerializer):
    visual_theme = serializers.ChoiceField(
        choices=list(MILESTONE_TEMPLATES), default="generic"
    )
    progress = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "id", "title", "description", "start_date", "target_date",
            "status", "icon", "visual_theme", "created_at", "updated_at",
            "progress",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def get_progress(self, obj):
        snap = progress_snapshot(obj)
        current = snap["current_milestone"]
        upcoming = snap["next_milestone"]
        return {
            "total_tasks": snap["total_tasks"],
            "completed_tasks": snap["completed_tasks"],
            "percentage": snap["percentage"],
            "current_milestone": MilestoneSerializer(current).data if current else None,
            "next_milestone": MilestoneSerializer(upcoming).data if upcoming else None,
        }

    def validate(self, attrs):
        start = attrs.get("start_date") or (
            self.instance.start_date if self.instance else timezone.localdate()
        )
        target = attrs.get("target_date") or (
            self.instance.target_date if self.instance else None
        )
        if target and target < start:
            raise serializers.ValidationError(
                {"target_date": "Target date cannot be before the start date."}
            )
        return attrs


class TaskSerializer(serializers.ModelSerializer):
    project_title = serializers.CharField(source="project.title", read_only=True)
    is_completed = serializers.SerializerMethodField()
    completed_at = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id", "project", "project_title", "title", "description",
            "scheduled_date", "scheduled_time", "position",
            "estimated_minutes", "status", "is_completed", "completed_at",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def _active_completion(self, obj):
        return obj.completions.filter(undone_at__isnull=True).first()

    def get_is_completed(self, obj):
        return self._active_completion(obj) is not None

    def get_completed_at(self, obj):
        record = self._active_completion(obj)
        return record.completed_at if record else None

    def validate_project(self, project):
        request = self.context["request"]
        if project.owner_id != request.user.id:
            raise serializers.ValidationError("Project not found.")
        return project

    def create(self, validated_data):
        if not validated_data.get("position"):
            last = Task.objects.filter(
                project=validated_data["project"]
            ).aggregate(highest=Max("position"))["highest"]
            validated_data["position"] = (last or 0) + 1
        return super().create(validated_data)