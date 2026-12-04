use super::{AppState, AuthPrincipal};
use axum::{
    extract::{Extension, State},
    http::StatusCode,
    Json,
};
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
    async fn send(&self, endpoint: &str) -> Result<StatusCode, ()> {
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
        // A payloadless wake-up keeps property, billing and identity details off the lock screen.
        self.client
            .post(url)
            .header("Authorization", format!("vapid t={jwt}, k={}", self.public))
            .header("TTL", "3600")
            .header("Content-Length", "0")
            .send()
            .await
            .map(|r| r.status())
            .map_err(|_| ())
    }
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
    let result=sqlx::query("INSERT INTO phone_push_subscriptions(actor,endpoint) VALUES($1,$2) ON CONFLICT(endpoint) DO UPDATE SET actor=excluded.actor WHERE phone_push_subscriptions.actor=excluded.actor")
        .bind(actor.subject).bind(device.endpoint).execute(&pool).await.map_err(|_|StatusCode::SERVICE_UNAVAILABLE)?;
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
    let r=sqlx::query("UPDATE phone_push_subscriptions SET last_test_at=now() WHERE actor=$1 AND endpoint=$2 AND (last_test_at IS NULL OR last_test_at<now()-interval '1 minute')").bind(actor.subject).bind(&device.endpoint).execute(&pool).await.map_err(|_|StatusCode::SERVICE_UNAVAILABLE)?;
    if r.rows_affected() == 0 {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    match sender.send(&device.endpoint).await {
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
    sqlx::query("INSERT INTO phone_push_deliveries(subscription_id,event_key) SELECT DISTINCT s.id,f.event_key FROM phone_push_subscriptions s JOIN job_completion_feed f ON f.actor=s.actor WHERE f.occurred_at>=s.enabled_at ON CONFLICT DO NOTHING").execute(pool).await?;
    for _ in 0..50 {
        let mut tx = pool.begin().await?;
        let row=sqlx::query("SELECT s.id,s.endpoint,d.event_key FROM phone_push_deliveries d JOIN phone_push_subscriptions s ON s.id=d.subscription_id WHERE NOT d.delivered AND d.retry_at<=now() AND EXISTS(SELECT 1 FROM job_completion_feed f WHERE f.actor=s.actor AND f.event_key=d.event_key) ORDER BY d.retry_at LIMIT 1 FOR UPDATE OF d SKIP LOCKED").fetch_optional(&mut *tx).await?;
        let Some(row) = row else { break };
        let id: i64 = row.get("id");
        let status = sender.send(row.get("endpoint")).await.ok();
        if matches!(status, Some(StatusCode::GONE | StatusCode::NOT_FOUND)) {
            sqlx::query("DELETE FROM phone_push_subscriptions WHERE id=$1")
                .bind(id)
                .execute(&mut *tx)
                .await?;
        } else {
            sqlx::query("UPDATE phone_push_deliveries SET delivered=$3,retry_at=now()+interval '5 minutes' WHERE subscription_id=$1 AND event_key=$2")
                .bind(id).bind(row.get::<String,_>("event_key")).bind(status.is_some_and(|s|s.is_success())).execute(&mut *tx).await?;
        }
        tx.commit().await?;
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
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
