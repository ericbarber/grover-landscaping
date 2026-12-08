pub mod access_audit;
pub mod access_control;
pub mod accounts;
pub mod application_identity;
pub mod auth;
pub mod completion_reports;
pub mod customer_portal_access;
pub mod customer_property_manager_access;
pub mod customer_visit_communication;
pub mod customer_visit_recommendations;
pub mod day_plans;
pub mod db;
pub mod local_review;
pub mod marketing_events;
pub mod marketing_leads;
pub mod notifications;
pub mod operational_exceptions;
pub mod organizations;
pub mod owner_acquisition;
pub mod photo_processing;
pub mod photo_storage;
pub mod project_bids;
pub mod property_crew_assignments;
pub mod property_onboarding;
pub mod property_portfolio_requests;
pub mod property_portfolios;
pub mod public_site;
pub mod service_mobilization;
pub mod stop_progress;
pub mod visit_task_requests;
pub mod workspace_rollout;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize)]
pub struct JobSummary {
    pub id: String,
    pub organization_id: String,
    pub assigned_crew_id: Option<String>,
    pub customer_name: String,
    pub property_address: String,
    pub status: String,
    pub scheduled_date: String,
    pub before_photos: u32,
    pub after_photos: u32,
    pub checklist_items: u32,
    pub completed_checklist_items: u32,
}

#[derive(Clone, Debug, Serialize)]
pub struct JobDetail {
    pub id: String,
    pub organization_id: String,
    pub assigned_crew_id: Option<String>,
    pub customer_name: String,
    pub property_address: String,
    pub status: String,
    pub scheduled_date: String,
    pub before_photos: u32,
    pub after_photos: u32,
    pub checklist_items: u32,
    pub completed_checklist_items: u32,
    pub checklist: Vec<ChecklistItem>,
}

#[derive(Clone, Debug, Serialize)]
pub struct ChecklistItem {
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub missed_photos: Vec<String>,
    pub id: String,
    pub label: String,
    pub completed: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct JobAddOn {
    pub id: String,
    pub job_id: String,
    pub service_name: String,
    pub service_description: Option<String>,
    pub quantity: u32,
    pub unit_price_cents: u32,
    pub note: Option<String>,
    pub status: String,
}

#[derive(Debug, Deserialize)]
pub struct PhotoUploadRequest {
    pub checklist_item_id: Option<String>,
    pub file_name: String,
    pub content_type: String,
    pub photo_type: String,
    pub client_mutation_id: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PhotoUploadResponse {
    pub status: &'static str,
    pub job_id: String,
    pub photo_id: String,
    pub photo_type: String,
    pub file_name: String,
    pub content_type: String,
    pub upload_mode: &'static str,
    pub upload_url: String,
    pub object_key: String,
    pub thumbnail_upload_url: Option<String>,
    pub thumbnail_object_key: Option<String>,
    pub thumbnail_content_type: Option<&'static str>,
    pub thumbnail_max_dimension_px: Option<u32>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PhotoEvidence {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub checklist_item_id: Option<String>,
    pub id: String,
    pub job_id: String,
    pub photo_type: String,
    pub file_name: String,
    pub content_type: String,
    pub object_key: String,
    pub status: String,
    pub upload_mode: &'static str,
    pub display_url: String,
    pub thumbnail_url: Option<String>,
    pub file_size_bytes: Option<i64>,
    pub image_width_px: Option<i32>,
    pub image_height_px: Option<i32>,
    pub metadata_source: Option<String>,
}

#[derive(Clone, Debug, Default)]
pub struct PhotoUploadMetadata {
    pub file_size_bytes: Option<i64>,
    pub image_width_px: Option<i32>,
    pub image_height_px: Option<i32>,
    pub metadata_source: Option<String>,
}

pub fn validate_photo_upload_request(request: &PhotoUploadRequest) -> Result<(), String> {
    if request.file_name.trim().is_empty() {
        return Err("file_name is required".to_string());
    }
    if !matches!(
        request.photo_type.as_str(),
        "before" | "after" | "issue" | "extra"
    ) {
        return Err("photo_type must be before, after, issue, or extra".to_string());
    }
    let content_type = request
        .content_type
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if !matches!(
        content_type.as_str(),
        "image/jpeg" | "image/png" | "image/gif" | "image/webp"
    ) {
        return Err(
            "content_type must be image/jpeg, image/png, image/gif, or image/webp".to_string(),
        );
    }
    if request
        .client_mutation_id
        .as_deref()
        .is_some_and(|id| uuid::Uuid::parse_str(id).is_err())
    {
        return Err("client_mutation_id must be a UUID when provided".to_string());
    }

    Ok(())
}
