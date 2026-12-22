"""
URLs for Learning Path Management
"""

from django.urls import path
from . import views

urlpatterns = [
    # Generate learning path metadata
    path('generate-metadata/', views.generate_path_metadata, name='generate_path_metadata'),
    
    # Get specific path metadata
    path('metadata/<str:skill_id>/', views.get_path_metadata, name='get_path_metadata'),
    
    # Get path generation status
    path('status/<str:skill_id>/', views.get_path_status, name='get_path_status'),
    
    # List all user paths
    path('', views.list_user_paths, name='list_user_paths'),
    
    # Generate learning path content
    path('generate-content/<str:path_id>/', views.generate_path_content, name='generate_path_content'),
    path('content-status/<str:path_id>/', views.get_content_generation_status, name='get_content_generation_status'),
    
    # Get node resource content
    path('nodes/<uuid:node_id>/resource/', views.get_node_resource, name='get_node_resource'),
] 