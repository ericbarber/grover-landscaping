use super::{AppState, AuthPrincipal};
use axum::{
    extract::{Extension, Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

pub async fn list(
    State(state): State<Arc<AppState>>,
    Extension(actor): Extension<AuthPrincipal>,
) -> Result<impl IntoResponse, StatusCode> {
    let pool = state.jobs.pool().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let result:Value=sqlx::query_scalar(r#"
      WITH visible AS (SELECT n.*,r.event_id IS NOT NULL AS is_read FROM notification_inbox n
        LEFT JOIN notification_reads r ON r.event_id=n.id AND r.actor=n.actor WHERE n.actor=$1),
      recent AS (SELECT id,property,category,occurred_at,is_read FROM visible ORDER BY occurred_at DESC,id DESC LIMIT 100)
      SELECT jsonb_build_object('snapshot',statement_timestamp(),'as_of',floor(extract(epoch FROM statement_timestamp())*1000)::bigint,'unread',(SELECT count(*) FROM visible WHERE NOT is_read),
        'items',COALESCE((SELECT jsonb_agg(to_jsonb(recent) ORDER BY occurred_at DESC,id DESC) FROM recent),'[]'),
        'unread_items',COALESCE((SELECT jsonb_agg(to_jsonb(u) ORDER BY occurred_at DESC,id DESC) FROM (SELECT id,property,category,occurred_at,is_read FROM visible WHERE NOT is_read ORDER BY occurred_at DESC,id DESC LIMIT 100) u),'[]'),
        'preferences',jsonb_build_object('completion',COALESCE(p.completion,true),'assignment',COALESCE(p.assignment,true),'schedule',COALESCE(p.schedule,true),'quiet_start',to_char(p.quiet_start,'HH24:MI'),'quiet_end',to_char(p.quiet_end,'HH24:MI'),'zone',p.zone))
      FROM (SELECT 1) base LEFT JOIN notification_phone_preferences p ON p.actor=$1"#)
      .bind(actor.subject).fetch_one(&pool).await.map_err(|_|StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(([("cache-control", "private, no-store")], Json(result)))
}
#[derive(Deserialize)]
pub struct ReadUpdate {
    read: bool,
    snapshot: Option<String>,
}
pub async fn mark(
    State(state): State<Arc<AppState>>,
    Extension(actor): Extension<AuthPrincipal>,
    Path(id): Path<String>,
    Json(update): Json<ReadUpdate>,
) -> Result<StatusCode, StatusCode> {
    let pool = state.jobs.pool().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    if update.read {
        let query = "INSERT INTO notification_reads SELECT actor,id FROM notification_inbox
            WHERE actor=$1 AND (id=$2 OR ($2='all' AND occurred_at <= COALESCE($3::text::timestamptz,statement_timestamp())))
            ON CONFLICT DO NOTHING";
        sqlx::query(query)
            .bind(actor.subject)
            .bind(id)
            .bind(update.snapshot)
            .execute(&pool)
            .await
            .map_err(|error| {
                if error
                    .as_database_error()
                    .is_some_and(|db| db.code().as_deref() == Some("22007"))
                {
                    StatusCode::BAD_REQUEST
                } else {
                    StatusCode::SERVICE_UNAVAILABLE
                }
            })?;
    } else {
        sqlx::query("DELETE FROM notification_reads r USING notification_inbox n WHERE n.actor=$1 AND n.id=$2 AND r.actor=n.actor AND r.event_id=n.id")
            .bind(actor.subject).bind(id).execute(&pool).await.map_err(|_|StatusCode::SERVICE_UNAVAILABLE)?;
    }
    Ok(StatusCode::NO_CONTENT)
}
pub async fn detail(
    State(state): State<Arc<AppState>>,
    Extension(actor): Extension<AuthPrincipal>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, StatusCode> {
    let pool = state.jobs.pool().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let row=sqlx::query("SELECT n.property,j.status,j.scheduled_date::text AS scheduled,n.job_id FROM notification_inbox n JOIN service_jobs j ON j.id=n.job_id WHERE n.actor=$1 AND n.id=$2")
      .bind(actor.subject).bind(id).fetch_optional(&pool).await.map_err(|_|StatusCode::SERVICE_UNAVAILABLE)?.ok_or(StatusCode::NOT_FOUND)?;
    Ok((
        [("cache-control", "private, no-store")],
        Json(
            json!({"property":row.get::<String,_>("property"),"status":row.get::<String,_>("status"),"scheduled":row.get::<Option<String>,_>("scheduled"),"job_id":row.get::<String,_>("job_id")}),
        ),
    ))
}
#[derive(Deserialize)]
pub struct Preferences {
    completion: bool,
    assignment: bool,
    schedule: Option<bool>,
    quiet_start: Option<String>,
    quiet_end: Option<String>,
    zone: Option<String>,
}
pub async fn preferences(
    State(state): State<Arc<AppState>>,
    Extension(actor): Extension<AuthPrincipal>,
    Json(p): Json<Preferences>,
) -> Result<StatusCode, StatusCode> {
    let pool = state.jobs.pool().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let zone = p.zone.as_deref().unwrap_or("UTC");
    let valid: bool =
        sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=$1)")
            .bind(zone)
            .fetch_one(&pool)
            .await
            .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    if !valid {
        return Err(StatusCode::BAD_REQUEST);
    }
    sqlx::query("INSERT INTO notification_phone_preferences(actor,completion,assignment,quiet_start,quiet_end,zone,schedule)
        VALUES($1,$2,$3,$4::text::time,$5::text::time,$6,COALESCE($7,true)) ON CONFLICT(actor) DO UPDATE SET
        completion=excluded.completion,assignment=excluded.assignment,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,zone=excluded.zone,schedule=COALESCE($7,notification_phone_preferences.schedule)")
        .bind(actor.subject).bind(p.completion).bind(p.assignment).bind(p.quiet_start).bind(p.quiet_end).bind(zone).bind(p.schedule)
        .execute(&pool).await.map_err(|error| if error.as_database_error().is_some(){StatusCode::BAD_REQUEST}else{StatusCode::SERVICE_UNAVAILABLE})?;
    Ok(StatusCode::NO_CONTENT)
}
