from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework.authentication import BaseAuthentication


class DevSingleUserAuthentication(BaseAuthentication):
    def authenticate(self, request):
        if not settings.DEBUG:
            return None
        user = get_user_model().objects.order_by("id").first()
        if user is None:
            return None
        return (user, None)