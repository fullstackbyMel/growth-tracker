from django.conf import settings
from django.http import Http404, HttpResponse
from django.views.decorators.cache import never_cache
from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(["GET"])
def hello(request):
    """A tiny health-check endpoint (the Settings page uses it)."""
    return Response({"message": "Hello from Django!"})


# never_cache: index.html names the current build's files, so browsers must
# always fetch the newest copy after a deployment.
@never_cache
def spa(request):
    """React Router handles the page; Django just hands over the app."""
    index = settings.FRONTEND_DIST / "index.html"
    try:
        html = index.read_text(encoding="utf-8")
    except FileNotFoundError:
        raise Http404("The frontend has not been built yet (run npm run build).")
    return HttpResponse(html, content_type="text/html")