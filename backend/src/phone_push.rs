use super::{AppState, AuthPrincipal};
use axum::{
    extract::{Extension, State},
    http::StatusCode,
    Json,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use jsonwebtoken::{encode, Algorithm, EncodingKey, Header};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};
use std::{
    sync::Arc,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

struct Sender {
    public: String,
    private: EncodingKey,
    subject: String,
    client: reqwest::Client,
}
impl Sender {
    fn configured() -> Option<Self> {
        let public = std::env::var("WEB_PUSH_PUBLIC_KEY").ok()?;
        let der = std::fs::read(std::env::var("WEB_PUSH_PRIVATE_KEY_FILE").ok()?).ok()?;
        let private = EncodingKey::from_ec_der(&der);
        let subject = std::env::var("WEB_PUSH_CONTACT").ok()?;
        if !subject.starts_with("mailto:") && !subject.starts_with("https://") {
            return None;
        }
        let client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(6))
            .build()
            .ok()?;
        Some(Self {
            public,
            private,
            subject,
            client,
        })
    }
    async fn send(&self, endpoint: &str, payload: Option<Vec<u8>>) -> Result<StatusCode, ()> {
        let url = push_url(endpoint).ok_or(())?;
        let exp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|_| ())?
            .as_secs()
            + 3600;
        let jwt = encode(
            &Header::new(Algorithm::ES256),
            &json!({"aud":url.origin().ascii_serialization(),"exp":exp,"sub":self.subject}),
            &self.private,
        )
        .map_err(|_| ())?;
        let request = self
            .client
            .post(url)
            .header("Authorization", format!("vapid t={jwt}, k={}", self.public))
            .header("TTL", "3600");
        let request = match payload {
            Some(bytes) => request
                .header("Content-Encoding", "aes128gcm")
                .header("Content-Type", "application/octet-stream")
                .body(bytes),
            None => request.header("Content-Length", "0"),
        };
        request.send().await.map(|r| r.status()).map_err(|_| ())
    }
}
fn encrypted_notice(
    public: &str,
    secret: &str,
    event: &str,
    unread: i64,
    as_of: i64,
) -> Result<Vec<u8>, ()> {
    let public = URL_SAFE_NO_PAD.decode(public).map_err(|_| ())?;
    let secret = URL_SAFE_NO_PAD.decode(secret).map_err(|_| ())?;
    let data = json!({"event":event,"unread":unread,"as_of":as_of}).to_string();
    ece::encrypt(&public, &secret, data.as_bytes()).map_err(|_| ())
}

fn push_url(endpoint: &str) -> Option<reqwest::Url> {
    let url = reqwest::Url::parse(endpoint).ok()?;
    let host = url.host_str()?;
    (endpoint.len() <= 4096
        && url.scheme() == "https"
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url.fragment().is_none()
        && url.path().len() > 1
        && (host == "fcm.googleapis.com"
            || host == "web.push.apple.com"
            || host.ends_with(".push.apple.com")
            || host == "updates.push.services.mozilla.com"
            || host.ends_with(".push.services.mozilla.com")
            || host.ends_with(".notify.windows.com")))
    .then_some(url)
}
pub async fn config() -> Json<Value> {
    Json(json!({"public_key":Sender::configured().map(|s|s.public)}))
}
#[derive(Deserialize)]
pub struct Device {
    endpoint: String,
    client_key: Option<String>,
    auth_secret: Option<String>,
}
pub async fn subscribe(
    State(state): State<Arc<AppState>>,
    Extension(actor): Extension<AuthPrincipal>,
    Json(device): Json<Device>,
) -> Result<StatusCode, StatusCode> {
    if Sender::configured().is_none() {
        return Err(StatusCode::SERVICE_UNAVAILABLE);
    }
    push_url(&device.endpoint).ok_or(StatusCode::BAD_REQUEST)?;
    let pool = state.jobs.pool().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    if device.client_key.is_some() || device.auth_secret.is_some() {
        let public = URL_SAFE_NO_PAD
            .decode(device.client_key.as_deref().unwrap_or(""))
            .map_err(|_| StatusCode::BAD_REQUEST)?;
        let secret = URL_SAFE_NO_PAD
            .decode(device.auth_secret.as_deref().unwrap_or(""))
            .map_err(|_| StatusCode::BAD_REQUEST)?;
        if public.len() != 65 || public.first() != Some(&4) || secret.len() != 16 {
            return Err(StatusCode::BAD_REQUEST);
        }
    }
    let result=sqlx::query("INSERT INTO phone_push_subscriptions(actor,endpoint,client_key,auth_secret) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO UPDATE SET client_key=COALESCE(excluded.client_key,phone_push_subscriptions.client_key),auth_secret=COALESCE(excluded.auth_secret,phone_push_subscriptions.auth_secret) WHERE phone_push_subscriptions.actor=excluded.actor")
        .bind(actor.subject).bind(device.endpoint).bind(device.client_key).bind(device.auth_secret).execute(&pool).await.map_err(|_|StatusCode::SERVICE_UNAVAILABLE)?;
    if result.rows_affected() == 0 {
        return Err(StatusCode::CONFLICT);
    }
    Ok(StatusCode::NO_CONTENT)
}
pub async fn unsubscribe(
    State(state): State<Arc<AppState>>,
    Extension(actor): Extension<AuthPrincipal>,
    Json(device): Json<Device>,
) -> Result<StatusCode, StatusCode> {
    let pool = state.jobs.pool().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    sqlx::query("DELETE FROM phone_push_subscriptions WHERE actor=$1 AND endpoint=$2")
        .bind(actor.subject)
        .bind(device.endpoint)
        .execute(&pool)
        .await
        .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
    Ok(StatusCode::NO_CONTENT)
}
pub async fn test_push(
    State(state): State<Arc<AppState>>,
    Extension(actor): Extension<AuthPrincipal>,
    Json(device): Json<Device>,
) -> Result<StatusCode, StatusCode> {
    let sender = Sender::configured().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let pool = state.jobs.pool().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let row = sqlx::query(r#"UPDATE phone_push_subscriptions s SET last_test_at=now()
        WHERE actor=$1 AND endpoint=$2 AND (last_test_at IS NULL OR last_test_at<now()-interval '1 minute')
        RETURNING client_key,auth_secret,floor(extract(epoch FROM statement_timestamp())*1000)::bigint AS as_of,
        (SELECT count(*) FROM notification_inbox i WHERE i.actor=s.actor AND NOT EXISTS
        (SELECT 1 FROM notification_reads r WHERE r.actor=i.actor AND r.event_id=i.id)) AS unread"#)
        .bind(actor.subject).bind(&device.endpoint).fetch_optional(&pool).await
        .map_err(|_|StatusCode::SERVICE_UNAVAILABLE)?.ok_or(StatusCode::TOO_MANY_REQUESTS)?;
    let payload = match (
        row.get::<Option<String>, _>("client_key"),
        row.get::<Option<String>, _>("auth_secret"),
    ) {
        (Some(key), Some(auth)) => Some(
            encrypted_notice(&key, &auth, "inbox", row.get("unread"), row.get("as_of"))
                .map_err(|_| StatusCode::UNPROCESSABLE_ENTITY)?,
        ),
        _ => None,
    };
    match sender.send(&device.endpoint, payload).await {
        Ok(status) if status.is_success() => Ok(StatusCode::ACCEPTED),
        _ => Err(StatusCode::BAD_GATEWAY),
    }
}
pub fn start(pool: PgPool) {
    let Some(sender) = Sender::configured() else {
        return;
    };
    tokio::spawn(async move {
        loop {
            if cycle(&pool, &sender).await.is_err() {
                tracing::warn!("Phone alert delivery cycle could not finish")
            }
            tokio::time::sleep(Duration::from_secs(30)).await;
        }
    });
}
async fn cycle(pool: &PgPool, sender: &Sender) -> Result<(), sqlx::Error> {
    // Capture opt-outs as terminal so enabling a category cannot revive old alerts.
    sqlx::query(
        r#"INSERT INTO phone_push_deliveries(subscription_id,event_key,suppressed)
        SELECT DISTINCT s.id,f.id,NOT CASE f.category
          WHEN 'assignment' THEN COALESCE(p.assignment,true)
          WHEN 'schedule' THEN COALESCE(p.schedule,true)
          ELSE COALESCE(p.completion,true) END
        FROM phone_push_subscriptions s JOIN notification_inbox f ON f.actor=s.actor
        LEFT JOIN notification_phone_preferences p ON p.actor=s.actor
        WHERE f.occurred_at>=s.enabled_at ON CONFLICT DO NOTHING"#,
    )
    .execute(pool)
    .await?;
    sqlx::query(r#"UPDATE phone_push_deliveries d SET suppressed=true
        FROM phone_push_subscriptions s WHERE d.subscription_id=s.id AND NOT d.delivered AND NOT d.suppressed
        AND (NOT EXISTS (SELECT 1 FROM notification_inbox i WHERE i.actor=s.actor AND i.id=d.event_key)
          OR EXISTS(SELECT 1 FROM notification_reads r WHERE r.actor=s.actor AND r.event_id=d.event_key)
          OR EXISTS(SELECT 1 FROM notification_inbox f JOIN notification_phone_preferences p ON p.actor=f.actor
            WHERE f.actor=s.actor AND f.id=d.event_key AND NOT CASE f.category WHEN 'assignment' THEN p.assignment
            WHEN 'schedule' THEN p.schedule ELSE p.completion END))"#).execute(pool).await?;
    for _ in 0..50 {
        let mut tx = pool.begin().await?;
        let row=sqlx::query(r#"SELECT s.id,s.endpoint,s.client_key,s.auth_secret,d.event_key, floor(extract(epoch FROM statement_timestamp())*1000)::bigint AS as_of,
            (SELECT count(*) FROM notification_inbox i WHERE i.actor=s.actor AND NOT EXISTS
              (SELECT 1 FROM notification_reads r WHERE r.actor=i.actor AND r.event_id=i.id)) AS unread
            FROM phone_push_deliveries d JOIN phone_push_subscriptions s ON s.id=d.subscription_id
            JOIN notification_inbox f ON f.actor=s.actor AND f.id=d.event_key
            LEFT JOIN notification_phone_preferences p ON p.actor=s.actor
            WHERE NOT d.delivered AND NOT d.suppressed AND d.retry_at<=now() AND
              CASE f.category WHEN 'assignment' THEN COALESCE(p.assignment,true) WHEN 'schedule' THEN COALESCE(p.schedule,true) ELSE COALESCE(p.completion,true) END
            AND (p.quiet_start IS NULL OR CASE WHEN p.quiet_start < p.quiet_end
              THEN (now() AT TIME ZONE p.zone)::time NOT BETWEEN p.quiet_start AND p.quiet_end
              ELSE (now() AT TIME ZONE p.zone)::time BETWEEN p.quiet_end AND p.quiet_start END)
            ORDER BY d.retry_at LIMIT 1 FOR UPDATE OF d,s SKIP LOCKED"#).fetch_optional(&mut *tx).await?;
        let Some(row) = row else { break };
        let id: i64 = row.get("id");
        let event: String = row.get("event_key");
        let started = std::time::Instant::now();
        let status = match (
            row.get::<Option<String>, _>("client_key"),
            row.get::<Option<String>, _>("auth_secret"),
        ) {
            (Some(key), Some(auth)) => {
                match encrypted_notice(&key, &auth, &event, row.get("unread"), row.get("as_of")) {
                    Ok(payload) => sender.send(row.get("endpoint"), Some(payload)).await.ok(),
                    Err(()) => Some(StatusCode::UNPROCESSABLE_ENTITY),
                }
            }
            // Already-enrolled devices get the generic alert until they refresh their registration.
            (None, None) => sender.send(row.get("endpoint"), None).await.ok(),
            _ => Some(StatusCode::UNPROCESSABLE_ENTITY),
        };
        tracing::info!(outcome=?status.map(|s|s.as_u16()), latency_ms=started.elapsed().as_millis() as u64,"Phone push service response");
        if matches!(status, Some(StatusCode::GONE | StatusCode::NOT_FOUND)) {
            sqlx::query("DELETE FROM phone_push_subscriptions WHERE id=$1")
                .bind(id)
                .execute(&mut *tx)
                .await?;
        } else {
            let accepted = status.is_some_and(|s| s.is_success());
            let retryable = status.is_none_or(|s| {
                s.is_server_error()
                    || matches!(
                        s,
                        StatusCode::TOO_MANY_REQUESTS | StatusCode::REQUEST_TIMEOUT
                    )
            });
            sqlx::query("UPDATE phone_push_deliveries SET delivered=$3,accepted_at=CASE WHEN $3 THEN now() ELSE NULL END,
                suppressed=$4,last_http_status=$5,attempts=attempts+1,
                retry_at=now()+(interval '1 minute' * (1 << least(attempts,6))) WHERE subscription_id=$1 AND event_key=$2")
                .bind(id).bind(&event).bind(accepted).bind(!accepted && !retryable).bind(status.map(|s|i32::from(s.as_u16())))
                .execute(&mut *tx).await?;
        }
        tx.commit().await?;
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn notice_round_trip_contains_only_the_destination_and_badge_state() {
        let (receiver, secret) = ece::generate_keypair_and_auth_secret().unwrap();
        let public = URL_SAFE_NO_PAD.encode(receiver.pub_as_raw().unwrap());
        let encrypted =
            encrypted_notice(&public, &URL_SAFE_NO_PAD.encode(secret), "event", 3, 100).unwrap();
        let plain = ece::decrypt(&receiver.raw_components().unwrap(), &secret, &encrypted).unwrap();
        assert_eq!(
            serde_json::from_slice::<Value>(&plain).unwrap(),
            json!({"event":"event","unread":3,"as_of":100})
        );
        assert!(encrypted_notice("bad", "bad", "event", 1, 2).is_err());
    }
    #[test]
    fn only_phone_push_origins_are_accepted() {
        assert!(push_url("https://fcm.googleapis.com/fcm/send/example").is_some());
        assert!(push_url("https://web.push.apple.com/example").is_some());
        for invalid in [
            "https://localhost/test",
            "https://fcm.googleapis.com.example.org/test",
            "https://user@web.push.apple.com/test",
            "http://web.push.apple.com/test",
        ] {
            assert!(push_url(invalid).is_none())
        }
    }
}
