from django.urls import path
from .views import ClimateAnalyticsView

urlpatterns = [
    path('visualize/', ClimateAnalyticsView.as_view(), name='visualize'),
]