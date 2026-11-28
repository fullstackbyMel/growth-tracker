import logging

from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from .models import Submission, Task
from .output_ai import ReviewError, review_output, reviews_enabled
from .serializers import SubmissionSerializer, TaskSerializer
from .validation import MAX_ID

logger = logging.getLogger(__name__)

MAX_TEXT = 5000
MAX_ATTEMPTS = 20


class ReviewRateThrottle(UserRateThrottle):
    scope = "ai_review"  # the 30/hour rate in settings.py


def own_task(request, task_id):
    """The task, only if it is YOURS. Anyone else's looks like a 404."""
    if task_id > MAX_ID:
        raise Http404
    return get_object_or_404(
        Task.objects.select_related("project"), pk=task_id, project__owner=request.user
    )


def apply_review(submission):
    """
    Try the AI review and store it. Returns None on success (or when reviews
    are off), or a message explaining what went wrong. NEVER raises: the
    submission is already saved, and a review problem must not lose it.
    """
    if not reviews_enabled():
        return None

    previous = (
        submission.task.submissions.filter(score__isnull=False)
        .exclude(pk=submission.pk)
        .first()
    )
    improvements = []
    if previous and isinstance(previous.review, dict):
        improvements = previous.review.get("improvements") or []

    try:
        result = review_output(submission.task, submission.output_text, improvements)
    except ReviewError as error:
        return str(error)
    except Exception:
        logger.exception("Unexpected error while reviewing an output")
        return "Something went wrong while reviewing your output."

    submission.score = result["score"]
    submission.review = result["review"]
    submission.reviewed_at = timezone.now()
    submission.save(update_fields=["score", "review", "reviewed_at"])
    return None


class TaskSubmissionsView(APIView):
    """List the attempts for a task, or submit a new one."""

    def get_throttles(self):
        # Only submitting is limited; reading your attempts is free.
        return [ReviewRateThrottle()] if self.request.method == "POST" else []

    def get(self, request, task_id):
        task = own_task(request, task_id)
        return Response({
            "reviews_enabled": reviews_enabled(),
            "attempts": SubmissionSerializer(task.submissions.all(), many=True).data,
        })

    def post(self, request, task_id):
        task = own_task(request, task_id)
        data = request.data
        if not isinstance(data, dict):  # e.g. someone posts a JSON list
            return Response({"detail": "Send an object with output_text."}, status=400)

        text = str(data.get("output_text") or "").strip()
        if not text:
            return Response({"output_text": ["Write or paste your output first."]}, status=400)
        if len(text) > MAX_TEXT:
            return Response(
                {"output_text": [f"Keep your output under {MAX_TEXT} characters."]}, status=400
            )
        if task.status != Task.Status.ACTIVE:
            return Response({"detail": "Cancelled tasks cannot take submissions."}, status=400)
        if task.submissions.count() >= MAX_ATTEMPTS:
            return Response(
                {"detail": f"You have reached the limit of {MAX_ATTEMPTS} attempts for this task."},
                status=400,
            )

        # Save FIRST, then review. No database transaction is open during the
        # (possibly slow) AI call, and a failed review never loses your work.
        submission = Submission.objects.create(task=task, output_text=text)
        review_error = apply_review(submission)

        return Response(
            {
                "attempt": SubmissionSerializer(submission).data,
                "review_error": review_error,
                "reviews_enabled": reviews_enabled(),
                "task": TaskSerializer(task, context={"request": request}).data,
            },
            status=201,
        )


class ReviewSubmissionView(APIView):
    """Retry the AI review of an attempt that has none yet."""

    throttle_classes = [ReviewRateThrottle]

    def post(self, request, submission_id):
        if submission_id > MAX_ID:
            raise Http404
        submission = get_object_or_404(
            Submission.objects.select_related("task__project"),
            pk=submission_id,
            task__project__owner=request.user,
        )
        if not reviews_enabled():
            return Response(
                {"detail": "AI reviews are switched off. Your output is saved, and you can still mark the task done."},
                status=503,
            )
        if submission.score is None:  # already reviewed? just return it
            error = apply_review(submission)
            if error:
                return Response({"detail": error}, status=502)
        return Response({"attempt": SubmissionSerializer(submission).data})