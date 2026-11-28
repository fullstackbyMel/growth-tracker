from rest_framework import serializers

from .models import Task
from .plan_ai import FREQUENCIES, MAX_BATCH, MAX_DAYS, MAX_TASKS, plan_slots
from .serializers import check_date_range


class PlanRequestSerializer(serializers.Serializer):
    prompt = serializers.CharField(max_length=1000)  # blank is rejected by default
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    frequency = serializers.ChoiceField(choices=FREQUENCIES)

    def validate_start_date(self, value):
        return check_date_range(value)

    def validate_end_date(self, value):
        return check_date_range(value)

    def validate(self, attrs):
        start, end = attrs["start_date"], attrs["end_date"]
        if end < start:
            raise serializers.ValidationError(
                {"end_date": "The end date cannot be before the start date."}
            )
        if (end - start).days + 1 > MAX_DAYS:
            raise serializers.ValidationError(
                {"end_date": f"A plan can cover at most {MAX_DAYS} days."}
            )
        slots = plan_slots(start, end, attrs["frequency"])
        if not slots:
            raise serializers.ValidationError(
                {"frequency": "No days in that range match this frequency."}
            )
        if len(slots) > MAX_TASKS:
            raise serializers.ValidationError(
                {
                    "frequency": f"That would need {len(slots)} tasks and the limit is "
                    f"{MAX_TASKS}. Shorten the range or choose a lower frequency."
                }
            )
        attrs["slots"] = slots  # handed to the view, so the dates are computed once
        return attrs


class PlannedTaskSerializer(serializers.ModelSerializer):
    """One reviewed task. Same rules as creating a task by hand."""

    class Meta:
        model = Task
        fields = ["title", "description", "scheduled_date", "scheduled_time", "estimated_minutes", "requires_output"]
        extra_kwargs = {
            "estimated_minutes": {"min_value": 1, "max_value": 1440},
            "description": {"max_length": 5000},
        }

    def validate_scheduled_date(self, value):
        return check_date_range(value)


class BulkTasksSerializer(serializers.Serializer):
    tasks = PlannedTaskSerializer(many=True, allow_empty=False)

    def validate_tasks(self, value):
        if len(value) > MAX_BATCH:
            raise serializers.ValidationError(f"You can save at most {MAX_BATCH} tasks at once.")
        return value