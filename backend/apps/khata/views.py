from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from .models import KhataCustomer, KhataEntry
from .serializers import KhataCustomerSerializer, KhataEntrySerializer


class KhataCustomerViewSet(viewsets.ModelViewSet):
    queryset = KhataCustomer.objects.filter(is_active=True).order_by("name")
    serializer_class = KhataCustomerSerializer
    permission_classes = [IsAuthenticated]


class KhataEntryViewSet(viewsets.ModelViewSet):
    serializer_class = KhataEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = KhataEntry.objects.select_related("customer").all()
        customer_id = self.request.query_params.get("customer")
        date = self.request.query_params.get("date")
        if customer_id:
            qs = qs.filter(customer_id=customer_id)
        if date:
            qs = qs.filter(date=date)
        return qs
