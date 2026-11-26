from django.contrib import admin
from .models import Achievement, CompletionRecord, Milestone, Project, Task

# Register your models here.
class TaskInline(admin.TabularInline):
    model = Task
    extra = 0
    fields = ("position", "title", "scheduled_date", "status")


class MilestoneInline(admin.TabularInline):
    model = Milestone
    extra = 0


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("title", "owner", "status", "start_date", "target_date")
    list_filter = ("status",)
    inlines = [MilestoneInline, TaskInline]


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("title", "project", "scheduled_date", "position", "status")
    list_filter = ("status", "project")


@admin.register(CompletionRecord)
class CompletionRecordAdmin(admin.ModelAdmin):
    list_display = ("task", "completion_date", "completed_at", "undone_at")


@admin.register(Milestone)
class MilestoneAdmin(admin.ModelAdmin):
    list_display = ("title", "project", "threshold_percentage")


@admin.register(Achievement)
class AchievementAdmin(admin.ModelAdmin):
    list_display = ("title", "owner", "achievement_type", "date_earned")