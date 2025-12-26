from django.urls import path
from .views import ClimateAnalyticsView , RegionViewSet

urlpatterns = [
    path('visualize/', ClimateAnalyticsView.as_view(), name='visualize'),
    path('map/', RegionViewSet.as_view({'get': 'list'}), name='map')
]