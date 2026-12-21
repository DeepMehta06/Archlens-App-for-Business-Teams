from django.urls import path

from forge_adapter import views, views_insights

urlpatterns = [
    path("health", views.health),
    path("capability-jobs", views.create_capability_job),
    path("capability-jobs/<uuid:job_id>", views.get_capability_job),
    path("taxonomy", views.taxonomy),
    path("team-members", views.list_team_members),
    path("team-members/<str:account_id>", views.put_team_member),
    path("team-members/<str:account_id>/skills", views.put_member_skills),
    path("team-analytics", views_insights.team_analytics),
    path("assessments", views_insights.assessments_collection),
    path("assessments/<uuid:assessment_id>", views_insights.assessment_detail),
    path("assessments/<uuid:assessment_id>/submit", views_insights.assessment_submit),
    path("learning-paths", views_insights.learning_paths_collection),
    path("learning-paths/<uuid:path_id>", views_insights.learning_path_detail),
    path("learning-paths/<uuid:path_id>/progress", views_insights.learning_path_progress),
]
