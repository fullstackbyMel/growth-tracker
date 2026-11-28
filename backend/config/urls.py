from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path

from .views import hello, spa

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/hello/", hello),
    path("api/", include("tracker.urls")),
]

# Local rehearsal only: with DEBUG on, Django serves the built files itself.
# (static() returns nothing when DEBUG is off. On the server, PythonAnywhere does this.)
urlpatterns += static("/assets/", document_root=settings.FRONTEND_DIST / "assets")

# Every page-looking URL (no dot in it, not api/admin/static/assets) gets the React app.
# Anything with a dot, such as /missing.js, stays a real 404.
urlpatterns += [
    re_path(r"^(?!(?:api|admin|static|assets)(?:/|$))[^.]*$", spa),
]