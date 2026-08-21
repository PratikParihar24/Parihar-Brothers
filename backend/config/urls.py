"""
URL configuration for the Parihar Brothers backend.

/admin/     → Django Admin (primary product management tool)
/api/v1/    → DRF versioned API (all app routers registered here)
"""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("config.api_router")),
]

# Serve media files (product images) in development
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
