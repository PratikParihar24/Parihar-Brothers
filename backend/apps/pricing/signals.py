"""
Signals for the pricing app.

pre_save  on Product → stash _original_price before the save.
post_save on Product → create PriceHistory if current_price changed.

SRS §4.7 + SRS §13.4 rule 3:
- PriceHistory rows are created ONLY here — never from views or serializers.
- Registered via apps.products.apps.ProductsConfig.ready().
"""

from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver


@receiver(pre_save, sender="products.Product")
def stash_original_price(sender, instance, **kwargs):
    """
    Before saving a Product, stash the current DB price on the instance.
    This lets the post_save handler detect whether the price actually changed
    without an additional DB query after the save.
    """
    if instance.pk:
        try:
            original = sender.all_objects.get(pk=instance.pk)
            instance._original_price = original.current_price
        except sender.DoesNotExist:
            instance._original_price = None
    else:
        # New object — no original price exists.
        instance._original_price = None


@receiver(post_save, sender="products.Product")
def record_price_history(sender, instance, created, **kwargs):
    """
    Auto-create a PriceHistory entry when a Product's current_price changes.

    - For new products: always records the initial price.
    - For updates: only records if current_price differs from _original_price.
    """
    # Avoid circular import — import inside handler, not at module level.
    from apps.pricing.models import PriceHistory

    if created:
        # Record initial price for newly created products.
        PriceHistory.objects.create(
            product=instance,
            price=instance.current_price,
            changed_by=getattr(instance, "_current_user", None),
        )
    else:
        original_price = getattr(instance, "_original_price", None)
        if original_price is not None and original_price != instance.current_price:
            PriceHistory.objects.create(
                product=instance,
                price=instance.current_price,
                changed_by=getattr(instance, "_current_user", None),
            )
