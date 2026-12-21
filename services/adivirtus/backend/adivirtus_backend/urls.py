"""
URL configuration for adivirtus_backend project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, include
from . import views

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', views.health_check, name='health_check'),
    path('api/', include('api.urls')),
    path('api/assessments/', include('assessments.urls')),
    path('api/hr-analytics/', include('hr_analytics.urls')),
    path('api/hr-analytics-demo/', include('hr_analytics.demo_urls')),
    path('', include('chat.urls')),
    path('forge/v1/', include('forge_adapter.urls')),
    # TODO: Re-enable when learning_pathways module is created
    # path('api/learning-pathways/', include('learning_pathways.urls')),
]
