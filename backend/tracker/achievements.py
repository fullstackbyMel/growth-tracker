"""
Achievement rules. Everything is decided from real CompletionRecords.
Called only when a completion is newly created, never when the app is opened.
"""
from .models import Achievement, CompletionRecord, Milestone, Project, Task
from .services import current_streak, has_active_completion

# (type, title, description, icon, target)
# `type` must match Achievement.Type values (a test checks this).
GLOBAL_CATALOG = [
    ("first_task", "First Task Completed", "You completed your very first task.", "🎯", 1),
    ("first_day", "First Day of Progress", "You finished every task planned for a single day.", "🌅", None),
    ("tasks_5", "5 Tasks Completed", "Five tasks done. A habit is forming.", "⭐", 5),
    ("tasks_10", "10 Tasks Completed", "Ten tasks done. Real momentum.", "🔥", 10),
    ("streak_7", "7-Day Consistency", "You showed up 7 days in a row.", "📅", 7),
    ("streak_30", "30-Day Consistency", "Thirty days in a row. This is who you are now.", "🏅", 30),
]


def total_completed(user):
    """Tasks currently marked done, across all of the user's projects."""
    return CompletionRecord.objects.filter(
        task__project__owner=user, undone_at__isnull=True
    ).count()


def day_is_done(user, day):
    """True if the day has tasks and every one of them is done."""
    todays = Task.objects.filter(
        project__owner=user,
        # Completed projects count too, or finishing a project's last
        # task would remove that task from the day.
        project__status__in=[Project.Status.ACTIVE, Project.Status.COMPLETED],
        status=Task.Status.ACTIVE,
        scheduled_date=day,
    ).annotate(done=has_active_completion())
    return todays.exists() and not todays.filter(done=False).exists()


def _award(user, achievement_type, title, description, icon, project=None, milestone=None):
    """Create the achievement once. Returns it if new, else None."""
    achievement, created = Achievement.objects.get_or_create(
        owner=user,
        achievement_type=achievement_type,
        project=project,
        milestone=milestone,
        defaults={
            "title": title[:100],
            "description": description[:255],
            "icon": icon[:16],
        },
    )
    return achievement if created else None


def evaluate_achievements(user, task, progress, milestone_changed, local_date):
    """
    Award whatever this completion has earned. Returns the NEW achievements.
    `progress` is the project's serialized progress (a dict).
    """
    project = task.project
    total = total_completed(user)
    streak = current_streak(user, local_date)

    conditions = {
        "first_task": total >= 1,
        "first_day": day_is_done(user, local_date),
        "tasks_5": total >= 5,
        "tasks_10": total >= 10,
        "streak_7": streak >= 7,
        "streak_30": streak >= 30,
    }

    new = []
    for type_, title, description, icon, _target in GLOBAL_CATALOG:
        if conditions[type_]:
            award = _award(user, type_, title, description, icon)
            if award:
                new.append(award)

    # Project-specific awards
    if progress["percentage"] >= 100:
        award = _award(
            user, "project_completed",
            f"Completed: {project.title}",
            f"You finished {project.title}. You did what you promised yourself.",
            "🏆", project=project,
        )
        if award:
            new.append(award)
    elif milestone_changed and progress["current_milestone"]:
        milestone = Milestone.objects.filter(
            pk=progress["current_milestone"]["id"], project=project
        ).first()
        if milestone:
            award = _award(
                user, "project_milestone",
                f"{milestone.title} reached",
                f"Reached the {milestone.title} stage in {project.title}.",
                milestone.icon or "🏅", project=project, milestone=milestone,
            )
            if award:
                new.append(award)

    return new


def locked_entries(earned_types, total, streak):
    """Global achievements not earned yet, with progress toward each."""
    current = {
        "first_task": total,
        "tasks_5": total,
        "tasks_10": total,
        "streak_7": streak,
        "streak_30": streak,
    }
    locked = []
    for type_, title, description, icon, target in GLOBAL_CATALOG:
        if type_ in earned_types:
            continue
        value = current.get(type_)
        locked.append({
            "achievement_type": type_,
            "title": title,
            "description": description,
            "icon": icon,
            "target": target,
            "current": min(value, target) if target and value is not None else None,
        })
    return locked