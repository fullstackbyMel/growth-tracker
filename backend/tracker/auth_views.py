from django.contrib.auth import authenticate, login, logout
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

BAD_LOGIN = "Incorrect username or password."


def who(user):
    if user.is_authenticated:
        return {"authenticated": True, "username": user.get_username()}
    return {"authenticated": False, "username": None}


@method_decorator(ensure_csrf_cookie, name="dispatch")
class MeView(APIView):
    """
    "Am I signed in?" The React app calls this first. Its side effect is
    important: it sets the csrftoken cookie that later POSTs need.
    """

    permission_classes = [AllowAny]

    def get(self, request):
        return Response(who(request.user))


# DRF views skip Django's CSRF check by default. For login we turn it back
# on, so a foreign site cannot sign your browser in as someone else.
@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"  # the 5/min rate in settings.py

    def post(self, request):
        data = request.data
        if not isinstance(data, dict):  # e.g. someone posts a JSON list
            return Response({"detail": BAD_LOGIN}, status=400)

        username = str(data.get("username") or "")[:150]
        password = str(data.get("password") or "")

        # authenticate() returns None for a wrong password, an unknown
        # user, AND an inactive user. We answer all three identically.
        user = authenticate(request, username=username, password=password)
        if user is None:
            return Response({"detail": BAD_LOGIN}, status=400)

        login(request, user)  # also gives you a fresh session and CSRF token
        return Response(who(user))


class LogoutView(APIView):
    # Open to everyone so "log out" never fails. When you ARE signed in,
    # DRF's session authentication enforces CSRF on this POST.
    permission_classes = [AllowAny]

    def post(self, request):
        logout(request)
        return Response(status=204)