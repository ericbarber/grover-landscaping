use sqlx::postgres::PgPoolOptions;
use sqlx::Row;
use std::time::Duration;
use yardfolio_api::{
    db::{
        CustomerPhotoErasureResult, CustomerPrivacyExportResult, JobRepository,
        PhotoErasureDeletionHistoryFilter, PhotoErasureDeletionResolveResult,
        PhotoErasureDeletionRetryResult, PhotoProcessingHistoryFilter,
        PhotoProcessingResolveResult, PhotoProcessingRetryResult, ResourceReadResult,
    },
    photo_processing::{process_photo_processing_once, PhotoProcessingCycleResult},
    photo_storage::PhotoStorageConfig,
    PhotoUploadMetadata, PhotoUploadRequest,
};
mod common;

static PHOTO_PERSISTENCE_TEST_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn loaded<T: std::fmt::Debug>(result: ResourceReadResult<T>, context: &str) -> T {
    match result {
        ResourceReadResult::Loaded(value) => value,
        other => panic!("{context}, got {other:?}"),
    }
}

trait ResourceReadTestExt<T> {
    fn expect_loaded(self, context: &str) -> T;
}

impl<T: std::fmt::Debug> ResourceReadTestExt<T> for ResourceReadResult<T> {
    fn expect_loaded(self, context: &str) -> T {
        loaded(self, context)
    }
}

#[tokio::test]
async fn repository_distinguishes_unavailable_photo_recovery_writes() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let pool = PgPoolOptions::new()
        .acquire_timeout(Duration::from_millis(100))
        .connect_lazy("postgres://yardfolio:yardfolio@127.0.0.1:1/yardfolio")
        .expect("unavailable test pool URL should be valid");
    let repository = JobRepository::from_pool(pool);

    assert_eq!(
        repository
            .reject_photo_upload("job_1001", "photo_1001", "invalid_image")
            .await,
        ResourceReadResult::Unavailable
    );
    assert_eq!(
        repository
            .queue_photo_processing_retry(
                "job_1001",
                "photo_1001",
                "thumbnail_generation",
                "thumbnail_generation_unavailable",
            )
            .await,
        ResourceReadResult::Unavailable
    );
}

#[tokio::test]
async fn repository_distinguishes_unavailable_photo_writes() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let pool = PgPoolOptions::new()
        .acquire_timeout(Duration::from_millis(100))
        .connect_lazy("postgres://yardfolio:yardfolio@127.0.0.1:1/yardfolio")
        .expect("unavailable test pool URL should be valid");
    let repository = JobRepository::from_pool(pool);

    assert!(matches!(
        repository
            .create_photo_upload(
                "job_1001".to_string(),
                PhotoUploadRequest {
                    checklist_item_id: None,
                    file_name: "outage.jpg".to_string(),
                    content_type: "image/jpeg".to_string(),
                    photo_type: "before".to_string(),
                    client_mutation_id: None,
                },
            )
            .await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository
            .complete_photo_upload(
                "job_1001",
                "photo_outage",
                PhotoUploadMetadata {
                    file_size_bytes: None,
                    image_width_px: None,
                    image_height_px: None,
                    metadata_source: None,
                },
            )
            .await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository.claim_photo_processing_batch(10, 3).await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository.claim_photo_erasure_deletion_batch(10, 3).await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository
            .list_photo_processing_history(PhotoProcessingHistoryFilter {
                organization_ids: vec!["org_demo_landscaping".to_string()],
                task_type: None,
                status: None,
                limit: 25,
            })
            .await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository
            .list_photo_erasure_deletion_history(PhotoErasureDeletionHistoryFilter {
                organization_ids: vec!["org_demo_landscaping".to_string()],
                status: None,
                limit: 25,
            })
            .await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository
            .mark_photo_processing_completed("processing_outage")
            .await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository
            .mark_photo_processing_failed("processing_outage", 1, 3, "outage")
            .await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository
            .mark_photo_erasure_deletion_completed("deletion_outage")
            .await,
        ResourceReadResult::Unavailable
    ));
    assert!(matches!(
        repository
            .mark_photo_erasure_deletion_failed("deletion_outage", 1, 3, "outage")
            .await,
        ResourceReadResult::Unavailable
    ));
}

#[tokio::test]
async fn repository_reuses_photo_ticket_for_offline_mutation() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };

    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");
    let mutation_id = uuid::Uuid::new_v4().to_string();

    let first = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "offline-before.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "before".to_string(),
                client_mutation_id: Some(mutation_id.clone()),
            },
        )
        .await
        .expect_loaded("first photo ticket should persist");
    let replay = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "offline-before.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "before".to_string(),
                client_mutation_id: Some(mutation_id.clone()),
            },
        )
        .await
        .expect_loaded("replayed photo ticket should persist");

    assert_eq!(
        first.photo_id,
        format!(
            "photo_offline_{}",
            uuid::Uuid::parse_str(&mutation_id).unwrap().simple()
        )
    );
    assert_eq!(replay.photo_id, first.photo_id);
    assert_eq!(replay.object_key, first.object_key);
    assert_eq!(replay.upload_mode, first.upload_mode);
}

#[tokio::test]
async fn repository_persists_and_lists_photo_evidence() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };

    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");

    let ticket = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "issue-test.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "issue".to_string(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("photo ticket should persist");

    let pending_photos = loaded(
        repository.list_photo_evidence("job_1001").await,
        "pending photo evidence should load",
    );
    assert!(
        pending_photos
            .iter()
            .all(|photo| photo.id != ticket.photo_id),
        "pending upload tickets should not be visible as photo evidence"
    );

    repository
        .complete_photo_upload(
            "job_1001",
            &ticket.photo_id,
            PhotoUploadMetadata {
                file_size_bytes: Some(24_576),
                image_width_px: Some(1600),
                image_height_px: Some(900),
                metadata_source: Some("client_reported".to_string()),
            },
        )
        .await
        .expect_loaded("processed photo ticket should persist");

    let photos = loaded(
        repository.list_photo_evidence("job_1001").await,
        "photo evidence should load",
    );
    let photo = photos
        .iter()
        .find(|photo| photo.id == ticket.photo_id)
        .expect("uploaded photo evidence should be listed");

    assert_eq!(photo.job_id, "job_1001");
    assert_eq!(photo.photo_type, "issue");
    assert_eq!(photo.file_name, "issue-test.jpg");
    assert_eq!(photo.content_type, "image/jpeg");
    assert_eq!(photo.status, "uploaded");
    assert_eq!(photo.upload_mode, "local-placeholder");
    assert_eq!(photo.object_key, ticket.object_key);
    assert_eq!(photo.thumbnail_url, None);
    assert_eq!(photo.file_size_bytes, Some(24_576));
    assert_eq!(photo.image_width_px, Some(1600));
    assert_eq!(photo.image_height_px, Some(900));
    assert_eq!(photo.metadata_source.as_deref(), Some("client_reported"));
    assert!(photo.display_url.starts_with("local://"));

    let processed_ticket = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "server-processed.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "after".to_string(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("rejected photo ticket should persist");

    repository
        .complete_photo_upload(
            "job_1001",
            &processed_ticket.photo_id,
            PhotoUploadMetadata {
                file_size_bytes: Some(49_152),
                image_width_px: Some(2048),
                image_height_px: Some(1536),
                metadata_source: Some("server_extracted".to_string()),
            },
        )
        .await
        .expect_loaded("processing photo ticket should persist");

    let processed_photos = loaded(
        repository.list_photo_evidence("job_1001").await,
        "processed photo evidence should load",
    );
    let processed_photo = processed_photos
        .iter()
        .find(|photo| photo.id == processed_ticket.photo_id)
        .expect("server-extracted photo evidence should be listed");

    assert_eq!(processed_photo.status, "processed");
    assert_eq!(
        processed_photo.metadata_source.as_deref(),
        Some("server_extracted")
    );

    let rejected_ticket = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "invalid-image.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "before".to_string(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("worker photo ticket should persist");
    let pool = repository
        .pool()
        .expect("photo persistence test should have a PostgreSQL pool");
    let before_count: i32 =
        sqlx::query_scalar("SELECT before_photos FROM service_jobs WHERE id = 'job_1001'")
            .fetch_one(&pool)
            .await
            .unwrap();

    assert_eq!(
        repository
            .reject_photo_upload(
                "job_1001",
                &rejected_ticket.photo_id,
                "unsupported_or_invalid_image_header",
            )
            .await,
        ResourceReadResult::Loaded(true)
    );
    assert_eq!(
        repository
            .reject_photo_upload(
                "job_1001",
                "photo_missing_for_rejection",
                "unsupported_or_invalid_image_header",
            )
            .await,
        ResourceReadResult::NotFound,
        "rejecting an unknown photo id should report a missing upload"
    );

    let rejected_row = sqlx::query(
        r#"
        SELECT status, metadata_source, rejected_reason, rejected_at IS NOT NULL AS has_rejected_at
        FROM job_photos
        WHERE id = $1
        "#,
    )
    .bind(&rejected_ticket.photo_id)
    .fetch_one(&pool)
    .await
    .unwrap();
    let after_count: i32 =
        sqlx::query_scalar("SELECT before_photos FROM service_jobs WHERE id = 'job_1001'")
            .fetch_one(&pool)
            .await
            .unwrap();
    let visible_photos = loaded(
        repository.list_photo_evidence("job_1001").await,
        "visible photo evidence should load",
    );

    assert_eq!(rejected_row.get::<String, _>("status"), "rejected");
    assert_eq!(
        rejected_row.get::<String, _>("metadata_source"),
        "server_rejected"
    );
    assert_eq!(
        rejected_row.get::<String, _>("rejected_reason"),
        "unsupported_or_invalid_image_header"
    );
    assert!(rejected_row.get::<bool, _>("has_rejected_at"));
    assert_eq!(after_count, before_count);
    assert!(
        visible_photos
            .iter()
            .all(|photo| photo.id != rejected_ticket.photo_id),
        "rejected photo evidence should stay quarantined from evidence reads"
    );
}

#[tokio::test]
async fn repository_queues_and_retries_photo_processing_jobs() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };

    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");

    let ticket = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "needs-thumbnail.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "after".to_string(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("recovery photo ticket should persist");

    assert_eq!(
        repository
            .queue_photo_processing_retry(
                "job_1001",
                &ticket.photo_id,
                "thumbnail_generation",
                "thumbnail_generation_unavailable",
            )
            .await,
        ResourceReadResult::NotFound,
        "photos without thumbnail object keys should not enqueue thumbnail work"
    );

    let pool = repository
        .pool()
        .expect("photo processing test should have a PostgreSQL pool");
    sqlx::query(
        r#"
        UPDATE job_photos
        SET upload_mode = 's3-presigned',
            thumbnail_object_key = $2
        WHERE id = $1
        "#,
    )
    .bind(&ticket.photo_id)
    .bind("jobs/job_1001/photos/thumbnails/needs-thumbnail.jpg")
    .execute(&pool)
    .await
    .unwrap();

    let queued = repository
        .queue_photo_processing_retry(
            "job_1001",
            &ticket.photo_id,
            "thumbnail_generation",
            "thumbnail_generation_unavailable",
        )
        .await
        .expect_loaded("thumbnail processing job should be queued");
    let duplicate = repository
        .queue_photo_processing_retry(
            "job_1001",
            &ticket.photo_id,
            "thumbnail_generation",
            "storage_inspection_unavailable",
        )
        .await
        .expect_loaded("duplicate thumbnail processing queue should return existing row");

    assert_eq!(duplicate.id, queued.id);
    assert_eq!(queued.photo_id, ticket.photo_id);
    assert_eq!(queued.job_id, "job_1001");
    assert_eq!(queued.organization_id, "org_demo_landscaping");
    assert_eq!(queued.task_type, "thumbnail_generation");
    assert_eq!(queued.status, "queued");
    assert_eq!(queued.attempt_count, 0);

    let claimed = loaded(
        repository.claim_photo_processing_batch(10, 3).await,
        "photo processing claims should load",
    );
    assert_eq!(claimed.len(), 1);
    let claim = &claimed[0];
    assert_eq!(claim.id, queued.id);
    assert_eq!(claim.photo_id, ticket.photo_id);
    assert_eq!(claim.upload_mode, "s3-presigned");
    assert_eq!(claim.object_key, ticket.object_key);
    assert_eq!(
        claim.thumbnail_object_key,
        "jobs/job_1001/photos/thumbnails/needs-thumbnail.jpg"
    );
    assert_eq!(claim.attempt_count, 1);

    assert!(loaded(
        repository
            .mark_photo_processing_failed(&claim.id, claim.attempt_count, 3, "temporary failure",)
            .await,
        "photo processing failure should persist",
    ));
    assert!(
        loaded(
            repository.claim_photo_processing_batch(10, 3).await,
            "delayed photo processing claims should load",
        )
        .is_empty(),
        "failed jobs should wait for retry availability before being claimed again"
    );

    sqlx::query("UPDATE photo_processing_jobs SET available_at = now() WHERE id = $1")
        .bind(&claim.id)
        .execute(&pool)
        .await
        .unwrap();

    let retry_claimed = loaded(
        repository.claim_photo_processing_batch(10, 3).await,
        "retry photo processing claims should load",
    );
    assert_eq!(retry_claimed.len(), 1);
    assert_eq!(retry_claimed[0].id, queued.id);
    assert_eq!(retry_claimed[0].attempt_count, 2);

    assert!(loaded(
        repository
            .mark_photo_processing_completed(&retry_claimed[0].id)
            .await,
        "photo processing completion should persist",
    ));
    assert!(
        !loaded(
            repository
                .mark_photo_processing_failed(
                    &retry_claimed[0].id,
                    retry_claimed[0].attempt_count,
                    3,
                    "late failure",
                )
                .await,
            "late photo processing failure should be checked",
        ),
        "completed processing jobs should not be failed afterward"
    );

    let status: String =
        sqlx::query_scalar("SELECT status FROM photo_processing_jobs WHERE id = $1")
            .bind(&queued.id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(status, "completed");
    assert!(loaded(
        repository.claim_photo_processing_batch(10, 3).await,
        "completed photo processing claims should load",
    )
    .is_empty());
}

#[tokio::test]
async fn photo_processing_worker_marks_failed_thumbnail_jobs() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };

    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");

    let ticket = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "worker-thumbnail.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "after".to_string(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("privacy photo ticket should persist");
    let pool = repository
        .pool()
        .expect("photo worker test should have a PostgreSQL pool");
    sqlx::query(
        r#"
        UPDATE job_photos
        SET upload_mode = 's3-presigned',
            thumbnail_object_key = $2
        WHERE id = $1
        "#,
    )
    .bind(&ticket.photo_id)
    .bind("jobs/job_1001/photos/thumbnails/worker-thumbnail.jpg")
    .execute(&pool)
    .await
    .unwrap();

    let queued = repository
        .queue_photo_processing_retry(
            "job_1001",
            &ticket.photo_id,
            "thumbnail_generation",
            "thumbnail_generation_unavailable",
        )
        .await
        .expect_loaded("thumbnail processing job should be queued");

    let processed =
        process_photo_processing_once(&repository, &PhotoStorageConfig::Local, 10, 1).await;
    assert_eq!(
        processed,
        ResourceReadResult::Loaded(PhotoProcessingCycleResult {
            claimed: 1,
            finalized: 1,
            stale: 0,
        })
    );

    let row = sqlx::query(
        r#"
        SELECT status, attempt_count, last_error
        FROM photo_processing_jobs
        WHERE id = $1
        "#,
    )
    .bind(&queued.id)
    .fetch_one(&pool)
    .await
    .unwrap();

    assert_eq!(row.get::<String, _>("status"), "dead_letter");
    assert_eq!(row.get::<i32, _>("attempt_count"), 1);
    assert_eq!(
        row.get::<String, _>("last_error"),
        "thumbnail_generation_failed"
    );
    assert_eq!(
        process_photo_processing_once(&repository, &PhotoStorageConfig::Local, 10, 1).await,
        ResourceReadResult::Loaded(PhotoProcessingCycleResult::default())
    );
}

#[tokio::test]
async fn repository_recovers_failed_photo_processing_jobs() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };

    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");

    let ticket = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "recover-thumbnail.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "after".to_string(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("recovery photo ticket should persist");
    let pool = repository
        .pool()
        .expect("photo recovery test should have a PostgreSQL pool");
    sqlx::query(
        r#"
        UPDATE job_photos
        SET upload_mode = 's3-presigned',
            thumbnail_object_key = $2
        WHERE id = $1
        "#,
    )
    .bind(&ticket.photo_id)
    .bind("jobs/job_1001/photos/thumbnails/recover-thumbnail.jpg")
    .execute(&pool)
    .await
    .unwrap();

    let queued = repository
        .queue_photo_processing_retry(
            "job_1001",
            &ticket.photo_id,
            "thumbnail_generation",
            "thumbnail_generation_unavailable",
        )
        .await
        .expect_loaded("thumbnail processing job should be queued");

    assert!(matches!(
        process_photo_processing_once(&repository, &PhotoStorageConfig::Local, 10, 1).await,
        ResourceReadResult::Loaded(result) if result.finalized >= 1
    ));

    let dead_letters = repository
        .list_photo_processing_history(PhotoProcessingHistoryFilter {
            organization_ids: vec!["org_demo_landscaping".to_string()],
            task_type: Some("thumbnail_generation".to_string()),
            status: Some("dead_letter".to_string()),
            limit: 10,
        })
        .await
        .expect_loaded("dead-letter photo processing history should load");
    let recovered_job = dead_letters
        .iter()
        .find(|job| job.id == queued.id)
        .expect("the test processing job should be dead-lettered");
    assert_eq!(recovered_job.file_name, "recover-thumbnail.jpg");
    assert_eq!(
        recovered_job.last_error.as_deref(),
        Some("thumbnail_generation_failed")
    );

    let retry = repository
        .retry_photo_processing_job(
            &queued.id,
            &["org_demo_landscaping".to_string()],
            "manager_user_1",
        )
        .await
        .unwrap();
    let PhotoProcessingRetryResult::Retried(retried) = retry else {
        panic!("dead-letter photo processing job should be retryable");
    };
    assert_eq!(retried.status, "queued");
    assert_eq!(retried.attempt_count, 0);
    assert_eq!(retried.last_error, None);

    assert_eq!(
        repository
            .retry_photo_processing_job(
                &queued.id,
                &["org_demo_landscaping".to_string()],
                "manager_user_1",
            )
            .await
            .unwrap(),
        PhotoProcessingRetryResult::InvalidStatus
    );

    assert_eq!(
        process_photo_processing_once(&repository, &PhotoStorageConfig::Local, 10, 1).await,
        ResourceReadResult::Loaded(PhotoProcessingCycleResult {
            claimed: 1,
            finalized: 1,
            stale: 0,
        })
    );

    let resolved = repository
        .resolve_photo_processing_job(
            &queued.id,
            &["org_demo_landscaping".to_string()],
            "manager_user_1",
            Some("Thumbnail regenerated manually"),
        )
        .await
        .unwrap();
    let PhotoProcessingResolveResult::Resolved(resolved) = resolved else {
        panic!("dead-letter photo processing job should be resolvable");
    };
    assert_eq!(resolved.status, "resolved");
    assert!(resolved.resolved_at.is_some());
    assert_eq!(
        resolved.resolution_note.as_deref(),
        Some("Thumbnail regenerated manually")
    );

    let audit_events: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM access_audit_events
        WHERE target_id = $1
          AND event_kind IN ('photo_processing_retried', 'photo_processing_resolved')
        "#,
    )
    .bind(&queued.id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(audit_events, 2);
}

#[tokio::test]
async fn photo_processing_worker_recovers_stale_erasure_deletions() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };

    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");
    let pool = repository
        .pool()
        .expect("photo erasure worker test should have a PostgreSQL pool");
    let deletion_id = format!(
        "photo_erasure_worker_test_{}",
        uuid::Uuid::new_v4().simple()
    );
    let exhausted_id = format!(
        "photo_erasure_exhausted_test_{}",
        uuid::Uuid::new_v4().simple()
    );
    let object_key = format!("jobs/job_1001/photos/{}.jpg", uuid::Uuid::new_v4().simple());

    sqlx::query(
        r#"
        INSERT INTO photo_erasure_deletion_jobs (
            id, account_id, organization_id, object_key, status, attempt_count, available_at,
            updated_at
        )
        VALUES (
            $1, 'acct_1001', 'org_demo_landscaping', $2, 'processing', 1,
            '2000-01-01', NOW() - INTERVAL '11 minutes'
        )
        "#,
    )
    .bind(&deletion_id)
    .bind(&object_key)
    .execute(&pool)
    .await
    .unwrap();

    sqlx::query(
        r#"
        INSERT INTO photo_erasure_deletion_jobs (
            id, account_id, organization_id, object_key, status, attempt_count, available_at,
            updated_at
        )
        VALUES (
            $1, 'acct_1001', 'org_demo_landscaping', $2, 'processing', 3,
            '2000-01-01', NOW() - INTERVAL '11 minutes'
        )
        "#,
    )
    .bind(&exhausted_id)
    .bind(format!("jobs/job_1001/photos/{exhausted_id}.jpg"))
    .execute(&pool)
    .await
    .unwrap();

    assert!(matches!(
        process_photo_processing_once(&repository, &PhotoStorageConfig::Local, 10, 3).await,
        ResourceReadResult::Loaded(result) if result.finalized >= 1
    ));

    let row = sqlx::query(
        r#"
        SELECT status, attempt_count, completed_at::text AS completed_at, last_error
        FROM photo_erasure_deletion_jobs
        WHERE id = $1
        "#,
    )
    .bind(&deletion_id)
    .fetch_one(&pool)
    .await
    .unwrap();

    assert_eq!(row.get::<String, _>("status"), "completed");
    assert_eq!(row.get::<i32, _>("attempt_count"), 2);
    assert!(row.get::<Option<String>, _>("completed_at").is_some());
    assert_eq!(row.get::<Option<String>, _>("last_error"), None);
    assert!(!loaded(
        repository
            .mark_photo_erasure_deletion_completed(&deletion_id)
            .await,
        "duplicate erasure completion should be checked",
    ));

    let exhausted_status: String =
        sqlx::query_scalar("SELECT status FROM photo_erasure_deletion_jobs WHERE id = $1")
            .bind(&exhausted_id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(exhausted_status, "dead_letter");

    sqlx::query("DELETE FROM photo_erasure_deletion_jobs WHERE id = ANY($1)")
        .bind(vec![deletion_id, exhausted_id])
        .execute(&pool)
        .await
        .unwrap();
}

#[tokio::test]
async fn repository_lists_retries_and_resolves_erasure_deletion_jobs() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };
    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");
    let pool = repository
        .pool()
        .expect("photo erasure recovery test should have a PostgreSQL pool");
    let deletion_id = format!(
        "photo_erasure_recovery_test_{}",
        uuid::Uuid::new_v4().simple()
    );
    sqlx::query(
        r#"
        INSERT INTO photo_erasure_deletion_jobs (
            id, account_id, organization_id, object_key, status, attempt_count, last_error
        )
        VALUES ($1, 'acct_1001', 'org_demo_landscaping', $2, 'dead_letter', 5, 'storage unavailable')
        "#,
    )
    .bind(&deletion_id)
    .bind(format!("jobs/job_1001/photos/{deletion_id}.jpg"))
    .execute(&pool)
    .await
    .unwrap();

    let organizations = vec!["org_demo_landscaping".to_string()];
    let history = repository
        .list_photo_erasure_deletion_history(PhotoErasureDeletionHistoryFilter {
            organization_ids: organizations.clone(),
            status: Some("dead_letter".to_string()),
            limit: 25,
        })
        .await
        .expect_loaded("photo erasure deletion history should load");
    assert!(history.iter().any(|item| item.id == deletion_id));

    let retried = repository
        .retry_photo_erasure_deletion_job(&deletion_id, &organizations, "manager_user_1")
        .await
        .unwrap();
    let PhotoErasureDeletionRetryResult::Retried(retried) = retried else {
        panic!("dead-lettered deletion should be retryable");
    };
    assert_eq!(retried.status, "queued");
    assert_eq!(retried.attempt_count, 0);

    sqlx::query(
        "UPDATE photo_erasure_deletion_jobs SET status = 'dead_letter', attempt_count = 5 WHERE id = $1",
    )
    .bind(&deletion_id)
    .execute(&pool)
    .await
    .unwrap();
    let resolved = repository
        .resolve_photo_erasure_deletion_job(
            &deletion_id,
            &organizations,
            "manager_user_1",
            Some("Object confirmed absent in storage"),
        )
        .await
        .unwrap();
    let PhotoErasureDeletionResolveResult::Resolved(resolved) = resolved else {
        panic!("dead-lettered deletion should be manually resolvable");
    };
    assert_eq!(resolved.status, "resolved");
    assert_eq!(
        resolved.resolution_note.as_deref(),
        Some("Object confirmed absent in storage")
    );
    assert!(resolved.resolved_at.is_some());

    let audit_count: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM access_audit_events
        WHERE target_id = $1
          AND event_kind IN (
              'photo_erasure_deletion_retried',
              'photo_erasure_deletion_resolved'
          )
        "#,
    )
    .bind(&deletion_id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(audit_count, 2);
}

#[tokio::test]
async fn repository_exports_and_erases_customer_photo_evidence() {
    let _test_guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };

    let repository = JobRepository::connect(&config)
        .await
        .expect("repository should connect and run migrations");
    let pool = repository
        .pool()
        .expect("photo privacy test should have a PostgreSQL pool");

    let ticket = repository
        .create_photo_upload(
            "job_1001".to_string(),
            PhotoUploadRequest {
                checklist_item_id: None,
                file_name: "privacy-export.jpg".to_string(),
                content_type: "image/jpeg".to_string(),
                photo_type: "before".to_string(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("privacy photo ticket should persist");

    repository
        .complete_photo_upload(
            "job_1001",
            &ticket.photo_id,
            PhotoUploadMetadata {
                file_size_bytes: Some(33_333),
                image_width_px: Some(1200),
                image_height_px: Some(800),
                metadata_source: Some("client_reported".to_string()),
            },
        )
        .await;

    let organization_ids = vec!["org_demo_landscaping".to_string()];
    let export = repository
        .export_customer_privacy_data("acct_1001", &organization_ids, "manager_user_1")
        .await;
    let CustomerPrivacyExportResult::Exported(export) = export else {
        panic!("customer privacy data should export for an account in scope");
    };
    assert_eq!(export.account.account_id, "acct_1001");
    assert!(export.jobs.iter().any(|job| job.job_id == "job_1001"));
    let exported_photo = export
        .photo_evidence
        .iter()
        .find(|photo| photo.photo_id == ticket.photo_id)
        .expect("export should include retained photo evidence");
    assert_eq!(
        exported_photo.object_key.as_deref(),
        Some(ticket.object_key.as_str())
    );
    assert_eq!(exported_photo.file_size_bytes, Some(33_333));
    assert_eq!(exported_photo.erased_at, None);

    let delivered_snapshot = serde_json::json!({
        "photo_evidence": [{ "photo_id": ticket.photo_id }],
        "before_photos": 1,
        "after_photos": 0,
        "issue_photos": 0,
        "snapshot_metadata": {
            "evidence": {
                "total_photo_evidence": 1,
                "before_photos": 1,
                "after_photos": 0,
                "issue_photos": 0
            }
        }
    });
    sqlx::query("DELETE FROM job_completion_reports WHERE job_id = 'job_1001'")
        .execute(&pool)
        .await
        .expect("privacy test should reset the proof fixture");
    sqlx::query(
        r#"
        INSERT INTO job_completion_reports (
            id,
            job_id,
            report_status,
            ready_for_customer,
            checklist_progress,
            before_photos,
            after_photos,
            issue_photos,
            delivered_at,
            delivered_snapshot,
            delivered_snapshot_at,
            share_token
        )
        VALUES (
            'privacy_report_job_1001',
            'job_1001',
            'delivered',
            TRUE,
            100,
            1,
            0,
            0,
            NOW(),
            $1,
            NOW(),
            $2
        )
        "#,
    )
    .bind(delivered_snapshot)
    .bind(format!("privacy-test-{}", uuid::Uuid::new_v4().simple()))
    .execute(&pool)
    .await
    .expect("privacy test should publish a proof snapshot containing the photo");

    let erasure = repository
        .erase_customer_photo_evidence(
            "acct_1001",
            &organization_ids,
            "manager_user_1",
            "Customer requested removal of retained photo evidence.",
        )
        .await;
    let CustomerPhotoErasureResult::Erased(erasure) = erasure else {
        panic!("customer photo evidence should be erased for an account in scope");
    };
    assert!(erasure.erased_photo_count >= 1);
    assert!(erasure.affected_job_count >= 1);
    assert!(
        erasure.deleted_object_key_count >= 1,
        "local placeholder object keys should be treated as deleted"
    );
    assert_eq!(erasure.failed_object_key_count, 0);
    assert!(erasure.object_keys_pending_deletion.is_empty());
    let redacted_snapshot: serde_json::Value = sqlx::query_scalar(
        "SELECT delivered_snapshot FROM job_completion_reports WHERE job_id = 'job_1001'",
    )
    .fetch_one(&pool)
    .await
    .expect("delivered proof should remain after privacy redaction");
    assert_eq!(redacted_snapshot["photo_evidence"], serde_json::json!([]));
    assert_eq!(redacted_snapshot["before_photos"], 0);
    assert_eq!(
        redacted_snapshot["snapshot_metadata"]["evidence"]["total_photo_evidence"],
        0
    );

    let unrelated_snapshot_rewrite = sqlx::query(
        r#"
        UPDATE job_completion_reports
        SET delivered_snapshot = jsonb_set(
            delivered_snapshot,
            '{before_photos}',
            '2'::jsonb
        )
        WHERE job_id = 'job_1001'
        "#,
    )
    .execute(&pool)
    .await;
    assert!(
        unrelated_snapshot_rewrite.is_err(),
        "privacy redaction must not permit unrelated snapshot rewrites"
    );
    let deletion_recovery_status: String = sqlx::query_scalar(
        r#"
        SELECT status
        FROM photo_erasure_deletion_jobs
        WHERE organization_id = 'org_demo_landscaping'
          AND object_key = $1
        "#,
    )
    .bind(&ticket.object_key)
    .fetch_one(&pool)
    .await
    .expect("photo erasure should durably queue original object deletion");
    assert!(matches!(
        deletion_recovery_status.as_str(),
        "queued" | "completed"
    ));

    let visible_photos = loaded(
        repository.list_photo_evidence("job_1001").await,
        "retained photo evidence should load",
    );
    assert!(
        visible_photos
            .iter()
            .all(|photo| photo.id != ticket.photo_id),
        "erased photo evidence should be hidden from standard evidence reads"
    );

    let export_after_erasure = repository
        .export_customer_privacy_data("acct_1001", &organization_ids, "manager_user_1")
        .await;
    let CustomerPrivacyExportResult::Exported(export_after_erasure) = export_after_erasure else {
        panic!("customer privacy data should still export after erasure");
    };
    let erased_photo = export_after_erasure
        .photo_evidence
        .iter()
        .find(|photo| photo.photo_id == ticket.photo_id)
        .expect("export should keep an erasure proof row");
    assert_eq!(erased_photo.status, "erased");
    assert_eq!(erased_photo.object_key, None);
    assert_eq!(erased_photo.file_name, None);
    assert!(erased_photo.erased_at.is_some());
    assert_eq!(
        erased_photo.erasure_reason.as_deref(),
        Some("Customer requested removal of retained photo evidence.")
    );

    let audit_events: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM access_audit_events
        WHERE target_id = 'acct_1001'
          AND event_kind IN ('customer_privacy_exported', 'customer_photo_evidence_erased')
        "#,
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert!(
        audit_events >= 3,
        "initial export, erasure, and post-erasure export should be audited"
    );
}

#[tokio::test]
async fn task_scoped_uploads_keep_their_original_job_and_task_on_retry() {
    let _guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };
    let repository = JobRepository::connect(&config).await.unwrap();
    let pool = repository.pool().unwrap();
    let mutation = uuid::Uuid::new_v4().to_string();
    let request = |task: &str| PhotoUploadRequest {
        checklist_item_id: Some(task.into()),
        file_name: "task.jpg".into(),
        content_type: "image/jpeg".into(),
        photo_type: "before".into(),
        client_mutation_id: Some(mutation.clone()),
    };
    let upload = |task: &str| repository.create_photo_upload("job_1001".into(), request(task));
    assert!(matches!(
        upload("job_1002_yard_service").await,
        ResourceReadResult::NotFound
    ));
    let photo = upload("job_1001_yard_service")
        .await
        .expect_loaded("valid task");
    assert_eq!(
        upload("job_1001_yard_service")
            .await
            .expect_loaded("retry")
            .photo_id,
        photo.photo_id
    );
    assert!(matches!(
        upload("job_1001_completion_notes").await,
        ResourceReadResult::NotFound
    ));
    let recorded: String =
        sqlx::query_scalar("SELECT checklist_item_id FROM job_photos WHERE id=$1")
            .bind(&photo.photo_id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(recorded, "job_1001_yard_service");
}

#[tokio::test]
async fn saving_service_evidence_completes_only_the_matching_visit_capture_step() {
    let _guard = PHOTO_PERSISTENCE_TEST_LOCK.lock().await;
    let Some(config) = common::database_config() else {
        return;
    };
    let repo = JobRepository::connect(&config).await.unwrap();
    let pool = repo.pool().unwrap();
    let job = format!("capture_step_{}", uuid::Uuid::new_v4());
    sqlx::query("INSERT INTO service_jobs (id,customer_name,property_address,status,scheduled_date,organization_id,checklist_items)
        SELECT $1,customer_name,property_address,'in_progress',scheduled_date,organization_id,3 FROM service_jobs WHERE id='job_1001'")
        .bind(&job).execute(&pool).await.unwrap();
    for suffix in ["before_photos", "yard_service", "after_photos"] {
        sqlx::query(
            "INSERT INTO job_checklist_items (id,job_id,label,sort_order) VALUES ($1,$2,$3,1)",
        )
        .bind(format!("{job}_{suffix}"))
        .bind(&job)
        .bind(suffix)
        .execute(&pool)
        .await
        .unwrap();
    }
    let photo = repo
        .create_photo_upload(
            job.clone(),
            PhotoUploadRequest {
                checklist_item_id: Some(format!("{job}_yard_service")),
                file_name: "result.jpg".into(),
                content_type: "image/jpeg".into(),
                photo_type: "after".into(),
                client_mutation_id: None,
            },
        )
        .await
        .expect_loaded("ticket");
    assert_eq!(
        repo.get_job(job.clone())
            .await
            .expect_loaded("pending")
            .completed_checklist_items,
        0
    );
    for _ in 0..2 {
        repo.complete_photo_upload(&job, &photo.photo_id, PhotoUploadMetadata::default())
            .await
            .expect_loaded("saved");
    }
    let saved = repo.get_job(job.clone()).await.expect_loaded("visit");
    assert_eq!(saved.completed_checklist_items, 1);
    assert_eq!(saved.after_photos, 1);
    for step in saved.checklist {
        assert_eq!(step.completed, step.id == format!("{job}_after_photos"));
    }
    assert_eq!(
        repo.update_checklist_item(&job, &format!("{job}_after_photos"), false, None, "crew")
            .await,
        yardfolio_api::db::ChecklistWriteResult::CaptureStepManaged
    );
}
