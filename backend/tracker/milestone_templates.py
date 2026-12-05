from .models import Milestone

MILESTONE_TEMPLATES = {
    "generic": [
        (0, "Just Starting", "🌱", "Every journey begins with a first step."),
        (25, "Building Momentum", "🌿", "You are getting into a rhythm."),
        (50, "Halfway There", "🌳", "Real progress is showing."),
        (75, "Almost There", "🌟", "The finish line is in sight."),
        (100, "Goal Achieved", "🏆", "You did what you promised yourself."),
    ],
    "speaking": [
        (0, "Shy Speaker", "🤫", "Hesitant to speak, but you have begun."),
        (20, "Practicing Speaker", "🗣️", "Practicing and slowly gaining courage."),
        (40, "Comfortable Speaker", "🙂", "Becoming more comfortable."),
        (60, "Confident Speaker", "😃", "Communicating clearly."),
        (80, "Articulate Speaker", "🎤", "Presenting with confidence."),
        (100, "Powerful Presenter", "🏆", "Delivering a powerful presentation."),
    ],
    "fitness": [
        (0, "Beginner", "🚶", "Day one. The hardest step is behind you."),
        (25, "Active", "🏃", "Moving consistently."),
        (50, "Stronger", "💪", "Strength is building."),
        (75, "Fit", "🏋️", "Fitness is becoming part of who you are."),
        (100, "Powerful", "🏆", "Strong, capable, and proud."),
    ],
    "writing": [
        (0, "Beginner", "✏️", "Words on the page, however small."),
        (25, "Practicing", "📝", "Writing regularly."),
        (50, "Improving", "📖", "Your voice is emerging."),
        (75, "Skilled", "🖋️", "Clear, confident writing."),
        (100, "Accomplished", "🏆", "A writer with something to say."),
    ],
    "programming": [
        (0, "Beginner", "💡", "Curious and just getting started."),
        (25, "Learning", "📚", "Concepts are starting to click."),
        (50, "Building", "🛠️", "You are making real things."),
        (75, "Developing", "⚙️", "Solving harder problems."),
        (100, "Proficient", "🏆", "Building with skill and confidence."),
    ],
    "glow": [
        (0, "Fresh Start", "🌱", "The routine begins today."),
        (20, "Hydrated", "💧", "Water and moisture are becoming a habit."),
        (40, "Nourished", "🥗", "You are feeding your skin from the inside."),
        (60, "Moving", "🏃", "Regular exercise is part of your routine."),
        (80, "Glowing", "🌸", "Your consistency is starting to show."),
        (100, "Radiant", "✨", "A healthy routine that is truly yours."),
    ],
}


def create_milestones(project):
    stages = MILESTONE_TEMPLATES.get(
        project.visual_theme, MILESTONE_TEMPLATES["generic"]
    )
    Milestone.objects.bulk_create(
        Milestone(
            project=project,
            threshold_percentage=threshold,
            title=title,
            icon=icon,
            description=description,
        )
        for threshold, title, icon, description in stages
    )