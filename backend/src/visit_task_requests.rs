//! Owner requests explicitly share one property photo with the active provider.
use crate::photo_storage::PhotoStorageConfig;
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};

#[derive(Deserialize)]
pub struct NewTaskRequest {
    pub request_id: String,
    pub title: String,
    pub media_id: String,
}

#[derive(Serialize)]
pub struct TaskRequest {
    pub id: String,
    pub title: String,
    pub status: String,
    pub reference_url: Option<String>,
    pub delivered_report_path: Option<String>,
}

pub async fn create(
    pool: &PgPool,
    owner: &str,
    property: &str,
    req: &NewTaskRequest,
) -> Result<bool, sqlx::Error> {
    let wrote = sqlx::query("INSERT INTO owner_task_requests(id,owner_id,property_id,activation_id,media_id,title)
      SELECT $1::text::uuid,$2,$3,rel.activation_id,m.id,$5 FROM owner_intake_media m
      JOIN owner_provider_active_relationships rel ON rel.owner_property_id=m.property_id AND rel.status='active'
      JOIN owner_properties p ON p.id=m.property_id AND p.owner_user_id=$2 AND p.status <> 'archived'
      WHERE m.owner_user_id=$2 AND m.property_id=$3 AND m.id=$4 AND m.status='ready'
      ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title WHERE owner_task_requests.owner_id=EXCLUDED.owner_id
        AND owner_task_requests.property_id=EXCLUDED.property_id AND owner_task_requests.activation_id=EXCLUDED.activation_id
        AND owner_task_requests.media_id=EXCLUDED.media_id AND owner_task_requests.title=EXCLUDED.title")
      .bind(&req.request_id).bind(owner).bind(property).bind(&req.media_id).bind(req.title.trim()).execute(pool).await?;
    Ok(wrote.rows_affected() == 1)
}

const JOB_SCOPE: &str = " JOIN owner_provider_active_relationships rel ON rel.activation_id=r.activation_id AND rel.status='active'
    JOIN service_jobs j ON j.organization_id=rel.organization_id AND j.customer_account_id=rel.customer_account_id
      AND (j.customer_property_id=rel.customer_property_id OR EXISTS (
        SELECT 1 FROM owner_provider_service_releases release WHERE release.activation_id=r.activation_id AND release.service_job_id=j.id))
    WHERE j.id=$2 AND (r.checklist_item_id IS NULL OR EXISTS (SELECT 1 FROM job_checklist_items linked WHERE linked.id=r.checklist_item_id AND linked.job_id=j.id)) AND EXISTS (SELECT 1 FROM organization_memberships membership WHERE membership.organization_id=j.organization_id
      AND membership.user_id=$1 AND membership.status='active' AND
      ((membership.role IN ('organization_owner','manager','support_admin') AND membership.scope_type='organization')
       OR (membership.role IN ('crew_lead','crew_member') AND membership.scope_type='crew' AND membership.scope_id=j.assigned_crew_id)))";

pub async fn list(
    pool: &PgPool,
    actor: &str,
    scope: &str,
    owner: bool,
) -> Result<Vec<TaskRequest>, sqlx::Error> {
    let predicate = if owner {
        "WHERE r.owner_id=$1 AND r.property_id=$2"
    } else {
        JOB_SCOPE
    };
    let (authorization, report_token) = if owner {
        (crate::customer_portal_access::CUSTOMER_PORTAL_AUTHORIZATION_CTES,
         "(SELECT report.share_token FROM job_completion_reports report
           JOIN valid_grants g ON g.activation_id=r.activation_id AND g.access_role='property_owner'
           CROSS JOIN validation v
           WHERE report.job_id=c.job_id AND report.report_status='delivered'
             AND report.delivered_snapshot IS NOT NULL AND v.active_grant_count=v.valid_grant_count)")
    } else {
        ("", "NULL::text")
    };
    let query=format!("{authorization} SELECT r.id::text AS id,r.title,CASE WHEN c.completed THEN 'completed' WHEN c.id IS NOT NULL THEN 'picked_up' ELSE 'requested' END AS status,
      {report_token} AS delivered_token,
      m.upload_mode,m.object_key FROM owner_task_requests r LEFT JOIN job_checklist_items c ON c.id=r.checklist_item_id
      LEFT JOIN owner_intake_media m ON m.id=r.media_id AND m.status='ready' {predicate} ORDER BY r.created_at,r.id");
    let rows = sqlx::query(&query)
        .bind(actor)
        .bind(scope)
        .fetch_all(pool)
        .await?;
    let storage = PhotoStorageConfig::from_env();
    Ok(rows
        .into_iter()
        .map(|r| TaskRequest {
            id: r.get("id"),
            title: r.get("title"),
            status: r.get("status"),
            delivered_report_path: r
                .get::<Option<String>, _>("delivered_token")
                .map(|token| crate::completion_reports::shared_report_url(&token)),
            reference_url: r
                .get::<Option<String>, _>("object_key")
                .map(|key| storage.display_url(r.get("upload_mode"), &key)),
        })
        .collect())
}

pub async fn pick_up(pool: &PgPool, actor: &str, job: &str, id: &str) -> Result<bool, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let query=format!("SELECT r.title,r.checklist_item_id, j.status FROM owner_task_requests r {JOB_SCOPE} AND r.id=$3::text::uuid FOR UPDATE OF r,j");
    let Some(row) = sqlx::query(&query)
        .bind(actor)
        .bind(job)
        .bind(id)
        .fetch_optional(&mut *tx)
        .await?
    else {
        return Ok(false);
    };
    if let Some(task) = row.get::<Option<String>, _>("checklist_item_id") {
        return sqlx::query_scalar(
            "SELECT EXISTS (SELECT 1 FROM job_checklist_items WHERE job_id=$1 AND id=$2)",
        )
        .bind(job)
        .bind(task)
        .fetch_one(&mut *tx)
        .await;
    }
    if row.get::<String, _>("status") == "completed" {
        return Ok(false);
    }
    let task = format!("owner_task_{id}");
    let wrote=sqlx::query("INSERT INTO job_checklist_items(id,job_id,label,completed,sort_order)
        SELECT $1,$2,$3,false,COALESCE((SELECT MAX(sort_order)+1 FROM job_checklist_items WHERE job_id=$2),1)
        WHERE NOT EXISTS (SELECT 1 FROM job_completion_reports WHERE job_id=$2 AND report_status <> 'draft')")
        .bind(&task).bind(job).bind(row.get::<String,_>("title")).execute(&mut *tx).await?;
    if wrote.rows_affected() != 1 {
        return Ok(false);
    }
    sqlx::query("UPDATE service_jobs SET checklist_items=checklist_items+1 WHERE id=$1")
        .bind(job)
        .execute(&mut *tx)
        .await?;
    sqlx::query("UPDATE owner_task_requests SET checklist_item_id=$2,accepted_by=$3 WHERE id=$1::text::uuid").bind(id).bind(task).bind(actor).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(true)
}
