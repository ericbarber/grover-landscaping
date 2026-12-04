use sqlx::postgres::PgPoolOptions;
use uuid::Uuid;
use yardfolio_api::db::JobRepository;
mod common;

#[tokio::test]
async fn only_committed_completions_reach_original_still_authorized_crew() {
    let Some(config) = common::database_config() else {
        return;
    };
    JobRepository::connect(&config).await.unwrap();
    let pool = PgPoolOptions::new()
        .connect(&config.database_url)
        .await
        .unwrap();
    let mut tx = pool.begin().await.unwrap();
    let job = format!("notice_{}", Uuid::new_v4().simple());
    let actor = format!("actor_{job}");
    sqlx::query("INSERT INTO organization_memberships(id,user_id,organization_id,role,status,scope_type,scope_id) VALUES ($1,$2,'org_demo_landscaping','crew_lead','active','crew','crew_1001')")
        .bind(&job).bind(&actor).execute(&mut *tx).await.unwrap();
    sqlx::query("INSERT INTO service_jobs(id,customer_name,property_address,status,scheduled_date,organization_id,assigned_crew_id) VALUES($1,'Test','Test property','in_progress','2026-12-03','org_demo_landscaping','crew_1001')")
        .bind(&job).execute(&mut *tx).await.unwrap();
    let complete = "UPDATE service_jobs SET status='completed' WHERE id=$1";
    sqlx::query("SAVEPOINT before_completion")
        .execute(&mut *tx)
        .await
        .unwrap();
    sqlx::query(complete)
        .bind(&job)
        .execute(&mut *tx)
        .await
        .unwrap();
    sqlx::query("ROLLBACK TO before_completion")
        .execute(&mut *tx)
        .await
        .unwrap();
    assert_eq!(
        sqlx::query_scalar::<_, i64>("SELECT count(*) FROM job_completion_notices WHERE job_id=$1")
            .bind(&job)
            .fetch_one(&mut *tx)
            .await
            .unwrap(),
        0
    );
    for _ in 0..2 {
        sqlx::query(complete)
            .bind(&job)
            .execute(&mut *tx)
            .await
            .unwrap();
    }
    let count = "SELECT count(*) FROM job_completion_feed WHERE actor=$1";
    assert_eq!(
        sqlx::query_scalar::<_, i64>(count)
            .bind(&actor)
            .fetch_one(&mut *tx)
            .await
            .unwrap(),
        1
    );
    sqlx::query("UPDATE organization_memberships SET status='suspended' WHERE id=$1")
        .bind(&job)
        .execute(&mut *tx)
        .await
        .unwrap();
    assert_eq!(
        sqlx::query_scalar::<_, i64>(count)
            .bind(&actor)
            .fetch_one(&mut *tx)
            .await
            .unwrap(),
        0
    );
    tx.rollback().await.unwrap();
}
