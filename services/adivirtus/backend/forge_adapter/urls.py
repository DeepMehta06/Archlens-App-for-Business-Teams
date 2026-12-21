from django.urls import path

from forge_adapter import views

urlpatterns = [
    path("health", views.health),
    path("capability-jobs", views.create_capability_job),
    path("capability-jobs/<uuid:job_id>", views.get_capability_job),
    path("taxonomy", views.taxonomy),
    path("team-members", views.list_team_members),
    path("team-members/<str:account_id>", views.put_team_member),
    path("team-members/<str:account_id>/skills", views.put_member_skills),
]
