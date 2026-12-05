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


# ---------- Tough-love messages (dashboard) ----------
# Blunt and demanding, but never demeaning. A test enforces that.
# Placeholders: {overdue} {remaining} {completed} {total} {streak}
TOUGH_LOVE = {
    "overdue": [
        "{overdue} overdue. Impressive how much time you've spent avoiding something that would take less time to finish.",
        "Your excuses are getting more attention than your goals. Fix your priorities.",
        "Nobody is coming to rescue your potential. Get up and clear that backlog.",
        "You keep saying you want a different life. Then why are you repeating the same habits?",
        "Your future self is paying for today's laziness. Stop sending her the bill.",
        "You don't need another plan. You need to execute the one you already made.",
        "While you're negotiating with your comfort zone, someone else is putting in the work.",
        "Your competition doesn't care that you're tired, distracted, or unmotivated. Neither should your standards.",
        "Imagine explaining to your future self that you had the opportunity but chose another day of procrastination.",
        "You said this mattered. Your actions are currently saying otherwise. Prove your words mean something.",
        "The longer you postpone it, the heavier it becomes. Stop making tomorrow suffer for today's avoidance.",
        "You cannot keep asking for extraordinary results while accepting ordinary excuses.",
        "Your goals are not impressed by your intentions. Finish something.",
        "Every unfinished task is evidence of a decision you haven't corrected yet. Correct it.",
        "Stop romanticizing your potential. Potential without execution is just wasted ability.",
    ],

    "done": [
        "Good. You finally acted like the woman you keep claiming you want to become. Maintain that standard.",
        "Another day, another receipt that you are capable of keeping promises to yourself.",
        "You finished. Remember this feeling the next time laziness starts negotiating.",
        "That's how you build a reputation with yourself. Keep delivering.",
        "One day of discipline. Now make it so consistent that your old habits become unrecognizable.",
        "You didn't wait for motivation. You executed. That's the difference.",
        "Let them underestimate you. Your job is to keep improving, not to announce it.",
        "Today's results are yours. Tomorrow, earn them again.",
        "You are becoming harder to defeat because you are learning to stop defeating yourself.",
        "Rest. You have earned it. But don't get comfortable with yesterday's victory.",
        "You kept your word when nobody was checking. That's real discipline.",
        "Quiet progress. Visible results. No announcement necessary.",
    ],

    "going": [
        "{completed}/{total} completed. Are you seriously considering stopping when you're this close?",
        "{remaining} remaining. Your excuses have had enough time. Back to work.",
        "You started this. Finish it. Halfway is not a destination.",
        "Don't celebrate halfway progress. Complete the assignment.",
        "Your attention is expensive. Stop wasting it on distractions.",
        "You have two choices: finish the task or explain to yourself why you didn't. Choose wisely.",
        "The version of you that keeps procrastinating is waiting for you to give up. Disappoint her.",
        "You're not overwhelmed. You're looking at the entire mountain instead of taking the next step.",
        "Nobody needs another announcement about your goals. They need to see the results.",
        "One more task. One less excuse. Keep moving.",
        "You wanted a challenging life with extraordinary results. This is what the work looks like.",
        "Don't let a temporary mood make a permanent decision about your progress.",
        "You have already spent enough time thinking about doing it. Execute.",
        "Finish the work. Your feelings can catch up later.",
    ],

    "streak_risk": [
        "{streak} days of discipline. Are you really going to throw away today's opportunity because you don't feel like working?",
        "Your streak represents consistency, not luck. Protect the habit.",
        "Don't let one lazy decision become another familiar pattern.",
        "You worked too hard to return to the habits you promised to outgrow.",
        "Your old self is comfortable with quitting. Your new self has different standards.",
        "You don't need a perfect day. You need to show up.",
        "The real competition begins when nobody is watching. Prove you can be trusted with your own goals.",
        "A streak is meaningless if you sacrifice your health to maintain it. Do the minimum sustainable task today.",
        "Consistency is not built on your best days. It's built on the ordinary ones.",
    ],

    "rest": [
        "No scheduled tasks? Congratulations. You now have time to prepare instead of inventing distractions.",
        "Free time is an opportunity, not an invitation to abandon your ambitions.",
        "Rest intentionally. Laziness disguised as rest will not build the life you want.",
        "You don't have to work every second. But you should know what you're working toward.",
        "Prepare your environment. Make tomorrow's excuses harder to manufacture.",
        "Successful people don't need to be busy every minute. They know when to work and when to recover.",
        "Rest without guilt. Return without excuses.",
        "A disciplined woman knows that recovery is part of the strategy.",
    ],

    "start": [
        "Nobody cares about your potential if you never turn it into results. Start.",
        "You keep waiting for the perfect mood. Meanwhile, the clock keeps moving.",
        "Your competitors are not waiting for you to feel ready. Why are you?",
        "You have goals that your current habits cannot support. Upgrade your habits.",
        "Stop watching other people become what you could have become. Get to work.",
        "You said you wanted to be exceptional. Exceptional requires uncomfortable consistency.",
        "Your future is not going to negotiate with your excuses.",
        "You are not too talented to fail. You are not too intelligent to procrastinate. Get moving.",
        "The woman you admire is not magically different from you. She simply does the work repeatedly.",
        "Nobody owes you the results you dream about. Earn them.",
        "Your plans are impressive. Your execution needs to catch up.",
        "You can either spend today building your future or spend another day explaining why you haven't.",
        "Stop looking for another motivational quote. This is your instruction: START.",
        "You want financial independence, professional excellence, and a better life? Then stop behaving like your time is unlimited.",
        "One day, you'll either be proud that you started or frustrated that you waited. Choose.",
        "You are competing against the version of yourself that keeps making promises and breaking them. Defeat that version today.",
        "No audience. No applause. No validation. Just you and the work. Begin.",
        "You don't need to prove everybody wrong today. You need to prove your excuses wrong.",
    ],

    "low_performance": [
        "That was below your own standard. Analyze it, correct it, and try again.",
        "You know better. Now start acting accordingly.",
        "Stop confusing being busy with being productive. What did you actually finish?",
        "Your results are telling you something. Listen instead of making excuses.",
        "You are allowed to fail. You are not allowed to stop learning from it.",
        "An uncomfortable truth: wanting success and preparing for success are two different things.",
        "Your effort needs to match the ambition you keep talking about.",
        "Don't defend your poor performance. Improve it.",
    ],

    "comeback": [
        "So you fell behind. And? Get back to work. A setback is not your identity.",
        "You lost a few days, not your entire future. Stop turning a delay into a defeat.",
        "Your comeback does not need an announcement. It needs a completed task.",
        "You are not starting from zero. You're starting with experience. Use it.",
        "The old pattern ends when you make a different decision. Make it now.",
        "Nobody needs to know how many times you restarted. Just keep rebuilding.",
        "You cannot rewrite yesterday, but you can refuse to repeat it.",
        "Get up. Reorganize. Execute. No dramatic speeches required.",
    ],

    "milestone": [
        "Another milestone. Remember when this felt impossible? Keep raising your standards.",
        "You are collecting evidence that you can do difficult things consistently.",
        "Your progress is becoming difficult to ignore. Keep your head down.",
        "Don't become arrogant because you improved. Become more disciplined.",
        "This is not the finish line. This is proof that your system works.",
        "You wanted to become someone you could respect. Look at the work you've put in.",
    ],

    "identity": [
        "Act like a woman who respects her time, protects her standards, and honors her commitments.",
        "You are not here to be impressive in conversation. You are here to become impressive through execution.",
        "Be educated. Be capable. Be financially independent. Be disciplined. Build substance.",
        "Stop chasing the appearance of success. Build the competence that sustains it.",
        "Become so consistent that you no longer need to convince yourself you're serious.",
        "Your standards should be higher than your desire for temporary comfort.",
        "Build a life that does not require constant validation from other people.",
        "Be the woman who can trust herself to finish what she starts.",
    ],
    "theme_glow": [
        "Glow is built daily, one small habit at a time.",
        "Hydrated, nourished and consistent. That is how a routine pays off.",
        "Your future self will thank you for today's care.",
        "Healthy habits are quiet work, and you just did yours.",
    ],
}


def tough_love_message(user, day, daily, overdue_count):
    """
    One blunt message for the dashboard. Stable for a given day and situation
    (so reloading doesn't change it), and not logged.
    """
    streak = current_streak(user, day)
    ctx = {
        "overdue": overdue_count,
        "remaining": daily["remaining"],
        "completed": daily["completed"],
        "total": daily["total"],
        "streak": streak,
    }

    if daily["total"] > 0 and daily["remaining"] == 0:
        name = "done"
    elif overdue_count > 0:
        name = "overdue"
    elif daily["completed"] > 0:
        name = "going"
    elif streak >= 2 and daily["total"] > 0:
        name = "streak_risk"
    elif daily["total"] == 0:
        name = "rest"
    else:
        name = "start"

    rng = random.Random(f"tough:{user.id}:{day.isoformat()}:{name}")
    return pick(TOUGH_LOVE[name], set(), rng, ctx)