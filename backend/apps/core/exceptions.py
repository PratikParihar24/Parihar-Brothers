"""
Custom exception handler for production API errors.
Ensures no Python tracebacks, raw SQL, or secret values leak to clients.
"""

import logging
from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("parihar.security")


def custom_exception_handler(exc, context):
    # Call REST framework's default exception handler first to get the standard error response.
    response = drf_exception_handler(exc, context)

    if response is not None:
        # Standardize detail response format
        if isinstance(response.data, list):
            response.data = {"detail": response.data[0] if response.data else "Invalid input."}
        elif isinstance(response.data, dict) and "detail" not in response.data:
            # If serializer errors dict returned, keep it clean or format field errors
            pass
        return response

    # Handle Django-native exceptions
    if isinstance(exc, Http404):
        return Response({"detail": "Resource not found."}, status=status.HTTP_404_NOT_FOUND)
    elif isinstance(exc, PermissionDenied):
        return Response({"detail": "Permission denied."}, status=status.HTTP_403_FORBIDDEN)
    elif isinstance(exc, DjangoValidationError):
        msg = exc.message if hasattr(exc, "message") else str(exc)
        return Response({"detail": msg}, status=status.HTTP_400_BAD_REQUEST)

    # Unhandled 500 server error — log securely server-side without leaking to client
    view = context.get("view")
    view_name = view.__class__.__name__ if view else "UnknownView"
    logger.error(f"Unhandled server error in {view_name}: {exc}", exc_info=True)

    return Response(
        {"detail": "An internal server error occurred. Please try again later."},
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
