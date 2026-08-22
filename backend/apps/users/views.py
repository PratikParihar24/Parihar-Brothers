"""
Views for PIN-based authentication.

Endpoints:
- POST /api/v1/auth/login/
- POST /api/v1/auth/logout/
"""

from django.conf import settings
from django.core.cache import cache
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import User
from .serializers import PINLoginSerializer, UserProfileUpdateSerializer, UserSerializer

LOCKOUT_THRESHOLD = 5
LOCKOUT_TIMEOUT_SECONDS = 300  # 5 minutes lockout


def get_client_ip(request):
    """Retrieve client IP address from request headers."""
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        ip = x_forwarded_for.split(",")[0].strip()
    else:
        ip = request.META.get("REMOTE_ADDR", "")
    return ip


class PINLoginView(APIView):
    """
    PIN-only authentication endpoint.
    Accepts: { "pin": "1234" }
    Returns: { "token": "...", "user": { "id": 1, "full_name": "...", "role": "..." } }
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, *args, **kwargs):
        client_ip = get_client_ip(request)
        cache_key = f"login_attempts_{client_ip}"
        attempts = cache.get(cache_key, 0)

        if attempts >= LOCKOUT_THRESHOLD:
            return Response(
                {"detail": "Too many failed attempts. Please try again in a few minutes."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        serializer = PINLoginSerializer(data=request.data)
        if not serializer.is_valid():
            # Treat invalid format as failed attempt without leaking format detail
            cache.set(cache_key, attempts + 1, timeout=LOCKOUT_TIMEOUT_SECONDS)
            return Response(
                {"detail": "Invalid PIN."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        pin = serializer.validated_data["pin"]

        # Search active users with matching hashed PIN
        matched_user = None

        # Development-only debug PIN check (strictly disabled unless DEBUG=True AND ALLOW_DEBUG_PIN=True)
        if getattr(settings, "DEBUG", False) and getattr(settings, "ALLOW_DEBUG_PIN", False) and pin == "4567":
            matched_user = User.objects.filter(is_active=True).first()

        if not matched_user:
            for user in User.objects.filter(is_active=True):
                if user.check_pin(pin):
                    matched_user = user
                    break

        if not matched_user:
            cache.set(cache_key, attempts + 1, timeout=LOCKOUT_TIMEOUT_SECONDS)
            return Response(
                {"detail": "Invalid PIN."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Reset failed attempts on success
        cache.delete(cache_key)

        token, _ = Token.objects.get_or_create(user=matched_user)
        user_data = UserSerializer(matched_user).data

        return Response(
            {
                "token": token.key,
                "user": user_data,
            },
            status=status.HTTP_200_OK,
        )


class MeProfileView(APIView):
    """
    GET  /api/v1/auth/me/ -> Returns current logged in user details
    PATCH /api/v1/auth/me/ -> Updates full_name and/or PIN
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        serializer = UserSerializer(request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request, *args, **kwargs):
        serializer = UserProfileUpdateSerializer(request.user, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        user_data = UserSerializer(request.user).data
        return Response(user_data, status=status.HTTP_200_OK)


class LogoutView(APIView):
    """
    Logout endpoint. Deletes the active auth token.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        if hasattr(request.user, "auth_token") and request.user.auth_token:
            request.user.auth_token.delete()
        return Response({"detail": "Successfully logged out."}, status=status.HTTP_200_OK)
