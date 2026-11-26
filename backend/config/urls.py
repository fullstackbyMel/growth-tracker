from django.contrib import admin
from django.urls import include, path

from .views import hello

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/hello/", hello),
    path("api/", include("tracker.urls")),
]