import random

from django.conf import settings

from .ai_messages import ai_enabled, generate_ai_message
from .models import MotivationLog, Project, Task
from .services import current_streak, has_active_completion

# Placeholders: {project} {percent} {streak} {milestone}
TEMPLATES = {
    "project_complete": [
        "You finished {project}. You did what you promised yourself.",
        "{project} is complete. Look how far you have come!",
        "100% of {project}, done. That is real follow-through.",
        "You turned a goal into a finished project: {project}. Be proud.",
        "{project} complete. The person who started it would be amazed.",
    ],
    "milestone": [
        "New stage unlocked: {milestone}. You earned this one.",
        "You have reached {milestone} in {project}. Your consistency is showing.",
        "{milestone}. That is what steady effort looks like.",
        "Stage up! {milestone} suits you.",
        "Look at you, now at {milestone}. Keep building.",
    ],
    "day_done": [
        "Everything planned for today is done. Rest well, you earned it.",
        "A clean sweep today. This is how habits are built.",
        "All of today's tasks are done. You showed up for yourself.",
        "Today's list is complete. Tomorrow's you says thanks.",
        "You finished what you planned today. That is real consistency.",
    ],
    "streak": [
        "{streak} days in a row. Your consistency is building something extraordinary.",
        "Day {streak} of showing up. Keep the chain going.",
        "{streak} days straight. Momentum is on your side.",
        "That is {streak} days of progress in a row. Impressive.",
    ],
    "early": [
        "You showed up for yourself today. Keep going!",
        "Every first step counts, and you just took another.",
        "Small steps today, stronger habits tomorrow.",
        "Another task done for {project}. The start is always the hardest part.",
        "Progress begins like this: one task at a time.",
        "You are on your way with {project}.",
    ],
    "middle": [
        "{project} is at {percent}%. Keep that rhythm going.",
        "Real progress is showing in {project}.",
        "Another one done. You are becoming the person you promised yourself to be.",
        "Steady wins here, and you are being steady.",
        "Your effort is adding up, one task at a time.",
        "Good work. {project} is moving forward because you are.",
    ],
    "late": [
        "The finish line is in sight for {project}. Stay with it.",
        "{percent}% done. You are so close.",
        "You have come a long way. Finish strong.",
        "Almost there with {project}. Your hard work is paying off.",
        "Look how far you have come. Just a little more.",
    ],
    "theme_speaking": [
        "Every practice makes your voice stronger.",
        "Your words are getting clearer with every session.",
        "Confidence in speaking is built exactly like this: by practicing.",
        "Your voice deserves to be heard, and you are training it.",
    ],
    "theme_fitness": [
        "Every rep counts. You are getting stronger.",
        "Strength is built one session at a time.",
        "Your body is thanking you for showing up.",
        "Consistency beats intensity. Nice work.",
    ],
    "theme_writing": [
        "Every page you write makes the next one easier.",
        "Your writing voice grows with each session.",
        "Words on the page are always a win.",
        "Writers write. Today, you did.",
    ],
    "theme_programming": [
        "Every bug you solve makes you a stronger developer.",
        "Code a little every day and watch the skill compound.",
        "You are building real skills, one task at a time.",
        "Today's practice is tomorrow's confidence.",
    ],
    # Dashboard-only pools
    "dash_start": [
        "A fresh day and a fresh chance to grow. Start with one small task.",
        "Your plan for today is ready. Begin with the easiest step.",
        "One task is all it takes to get the momentum going.",
    ],
    "dash_going": [
        "You have started today. Keep the momentum going.",
        "Good start. Each task you finish makes the next one easier.",
        "You are in motion, and that is the hardest part.",
    ],
    "dash_rest": [
        "Nothing scheduled today. Rest, reflect, or plan your next step.",
        "A quiet day is a good day to plan ahead.",
        "No tasks today. Recovery is part of growth too.",
    ],
}

RECENT_LIMIT = 8  # don't repeat any of the last 8 messages


def pick(pool, recent, rng, ctx):
    """Format every template, drop recently used ones, choose one at random."""
    rendered = [template.format(**ctx) for template in pool]
    fresh = [text for text in rendered if text not in recent]
    return rng.choice(fresh or rendered)  # if everything is recent, allow repeats


def _completion_pool(ctx, theme, milestone_changed, day_done):
    """The most meaningful moment wins."""
    if ctx["percent"] >= 100:
        return TEMPLATES["project_complete"]
    if milestone_changed:
        return TEMPLATES["milestone"]
    if day_done:
        return TEMPLATES["day_done"]

    percent = ctx["percent"]
    band = "early" if percent < 25 else "middle" if percent < 75 else "late"
    pool = list(TEMPLATES[band]) + TEMPLATES.get(f"theme_{theme}", [])
    if ctx["streak"] >= 3:
        pool += TEMPLATES["streak"]
    return pool


def completion_message(user, task, progress, milestone_changed, local_date):
    """
    Called once per NEW completion. Returns {"text": ..., "source": ...}.
    `progress` is the project's serialized progress (a dict).
    """
    project = task.project
    milestone = progress.get("current_milestone")

    todays = Task.objects.filter(
        project__owner=user,
        project__status=Project.Status.ACTIVE,
        status=Task.Status.ACTIVE,
        scheduled_date=local_date,
    ).annotate(done=has_active_completion())
    day_done = todays.count() > 0 and not todays.filter(done=False).exists()

    ctx = {
        "project": project.title,
        "percent": progress["percentage"],
        "streak": current_streak(user, local_date),
        "milestone": milestone["title"] if milestone else "",
        "finished": progress["percentage"] >= 100,
        "milestone_changed": milestone_changed,
        "day_done": day_done,
    }

    text, source = None, "template"
    if ai_enabled():
        text = generate_ai_message(ctx)  # None on ANY failure
        if text:
            source = "ai"

    if not text:
        recent = set(
            MotivationLog.objects.filter(owner=user)
            .values_list("text", flat=True)[:RECENT_LIMIT]
        )
        pool = _completion_pool(ctx, project.visual_theme, milestone_changed, day_done)
        text = pick(pool, recent, random.Random(), ctx)

    MotivationLog.objects.create(owner=user, text=text, source=source)
    return {"text": text, "source": source}


def dashboard_message(user, day, daily):
    """
    The dashboard card. Deterministic for a given day and progress, and NOT
    logged, so reloading the page never uses up the no-repeat memory.
    """
    streak = current_streak(user, day)
    ctx = {"project": "", "percent": daily["percentage"], "streak": streak, "milestone": ""}

    if daily["total"] > 0 and daily["remaining"] == 0:
        pool = TEMPLATES["day_done"]
    elif daily["completed"] > 0:
        pool = TEMPLATES["dash_going"]
    elif streak >= 2:
        pool = TEMPLATES["streak"]
    elif daily["total"] == 0:
        pool = TEMPLATES["dash_rest"]
    else:
        pool = TEMPLATES["dash_start"]

    rng = random.Random(f"{user.id}:{day.isoformat()}:{daily['completed']}")
    return pick(pool, set(), rng, ctx)