"""
Parihar Brothers — Core views (health check).
"""

from django.db import connection
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """
    GET /api/v1/health/

    Lightweight health endpoint for Render/uptime monitoring.
    Performs a lightweight DB ping without exposing credentials or internal topology.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, *args, **kwargs):
        db_status = "ok"
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
        except Exception:
            db_status = "unavailable"

        payload = {
            "status": "ok" if db_status == "ok" else "degraded",
            "database": db_status,
        }
        http_status = status.HTTP_200_OK if db_status == "ok" else status.HTTP_503_SERVICE_UNAVAILABLE
        return Response(payload, status=http_status)


class AppVersionView(APIView):
    """
    GET /api/v1/app-version/

    Returns the latest Android APK version info for in-app update checks.
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, *args, **kwargs):
        return Response(
            {
                "latest_version": "1.4.0",
                "version_code": 5,
                "apk_url": "https://github.com/PratikParihar24/Parihar-Brothers/releases/latest/download/parihar-brothers.apk",
                "release_notes": "Past Bills history, one-tap Daily/Khata links, Got Payment, Share Due, and UI polish.",
            },
            status=status.HTTP_200_OK,
        )
