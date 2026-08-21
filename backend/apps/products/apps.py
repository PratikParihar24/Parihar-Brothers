from django.apps import AppConfig


class ProductsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.products"
    label = "products"
    verbose_name = "Products"

    def ready(self):
        # Import signals so they register on app startup.
        # PriceHistory signal lives in apps.pricing but watches apps.products.Product.
        import apps.pricing.signals  # noqa: F401
