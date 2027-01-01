//! Opt-in owner property references. No Google response content is persisted.
use super::{AppState, AuthPrincipal, OwnerReadResult};
use axum::{
    extract::{Extension, Path, State},
    http::{header::CACHE_CONTROL, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, OnceLock},
    time::{Duration, Instant},
};

#[derive(Deserialize)]
pub(super) struct AddressInput {
    address_line_1: String,
    #[serde(default)]
    address_line_2: String,
    city: String,
    region: String,
    postal_code: String,
}

impl AddressInput {
    fn valid(&self) -> bool {
        [
            (&self.address_line_1, 160),
            (&self.city, 100),
            (&self.region, 100),
            (&self.postal_code, 20),
        ]
        .into_iter()
        .all(|(field, limit)| !field.trim().is_empty() && field.len() <= limit)
            && self.address_line_2.len() <= 160
    }
}

fn reply(status: StatusCode, body: Value) -> Response {
    (status, [(CACHE_CONTROL, "private, no-store")], Json(body)).into_response()
}

fn unavailable() -> Response {
    reply(StatusCode::OK, json!({"status": "unavailable"}))
}

fn provider_key(name: &str) -> Option<String> {
    if !matches!(
        std::env::var("PROPERTY_INTELLIGENCE_LIVE_ENABLED").as_deref(),
        Ok("1")
    ) {
        return None;
    }
    std::env::var(name)
        .ok()
        .filter(|value| !value.trim().is_empty())
}

// The per-process ceiling protects staging against repeated requests. Hosted
// deployments also require provider quotas and distributed rate controls.
const REQUEST_WINDOW: Duration = Duration::from_secs(60);
const PER_OWNER_LIMIT: u32 = 5;
const PROCESS_LIMIT: u32 = 30;

#[derive(Default)]
struct AddressCheckLimit {
    requests: HashMap<String, (Instant, u32)>,
}

impl AddressCheckLimit {
    fn allow(&mut self, owner: &str, now: Instant) -> bool {
        self.requests
            .retain(|_, (start, _)| now.duration_since(*start) < REQUEST_WINDOW);
        if self.requests.values().map(|(_, count)| count).sum::<u32>() >= PROCESS_LIMIT {
            return false;
        }
        let (_, count) = self.requests.entry(owner.to_owned()).or_insert((now, 0));
        if *count >= PER_OWNER_LIMIT {
            return false;
        }
        *count += 1;
        true
    }
}

fn allow_address_check(owner: &str) -> bool {
    static LIMIT: OnceLock<Mutex<AddressCheckLimit>> = OnceLock::new();
    LIMIT
        .get_or_init(|| Mutex::new(AddressCheckLimit::default()))
        .lock()
        .is_ok_and(|mut limit| limit.allow(owner, Instant::now()))
}

fn validation_result(value: &Value) -> Value {
    let result = &value["result"];
    let verdict = &result["verdict"];
    let matched = verdict["addressComplete"].as_bool() == Some(true)
        && matches!(
            verdict["validationGranularity"].as_str(),
            Some("PREMISE" | "SUB_PREMISE")
        )
        && verdict["possibleNextAction"].as_str() == Some("ACCEPT");
    let suggestion = result["address"]["formattedAddress"]
        .as_str()
        .filter(|value| !value.is_empty() && value.len() <= 512);
    json!({
        "status": if matched { "matched" } else { "review" },
        "suggested_address": suggestion,
    })
}

pub(super) async fn validate_address(
    State(state): State<Arc<AppState>>,
    Extension(principal): Extension<AuthPrincipal>,
    Json(input): Json<AddressInput>,
) -> Response {
    if principal.verified_email.is_none() {
        return reply(
            StatusCode::FORBIDDEN,
            json!({"error": "verified_email_required"}),
        );
    }
    if !input.valid() {
        return reply(StatusCode::BAD_REQUEST, json!({"error": "invalid_address"}));
    }
    match state
        .owner_acquisition
        .get_workspace(&principal.subject)
        .await
    {
        OwnerReadResult::Loaded(_) => {}
        OwnerReadResult::NotFound => {
            return reply(
                StatusCode::CONFLICT,
                json!({"error": "owner_workspace_required"}),
            );
        }
        OwnerReadResult::Unavailable => return unavailable(),
    }
    let Some(key) = provider_key("GOOGLE_ADDRESS_VALIDATION_API_KEY") else {
        return unavailable();
    };
    if !allow_address_check(&principal.subject) {
        return reply(
            StatusCode::TOO_MANY_REQUESTS,
            json!({"error": "address_check_rate_limited"}),
        );
    }
    let mut lines = vec![input.address_line_1.trim()];
    if !input.address_line_2.trim().is_empty() {
        lines.push(input.address_line_2.trim());
    }
    let Ok(client) = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .build()
    else {
        return unavailable();
    };
    let Ok(response) = client
        .post("https://addressvalidation.googleapis.com/v1:validateAddress")
        .header("X-Goog-Api-Key", key)
        .json(&json!({
            "address": {
                "regionCode": "US",
                "addressLines": lines,
                "locality": input.city.trim(),
                "administrativeArea": input.region.trim(),
                "postalCode": input.postal_code.trim()
            }
        }))
        .send()
        .await
    else {
        return unavailable();
    };
    if !response.status().is_success() {
        return unavailable();
    }
    match response.json::<Value>().await {
        Ok(value) if value["result"]["verdict"].is_object() => {
            reply(StatusCode::OK, validation_result(&value))
        }
        _ => unavailable(),
    }
}

fn aerial_url(key: &str, address: &str) -> String {
    let mut url = reqwest::Url::parse("https://www.google.com/maps/embed/v1/place")
        .expect("constant Google Maps URL");
    url.query_pairs_mut()
        .append_pair("key", key)
        .append_pair("q", address)
        .append_pair("maptype", "satellite");
    url.to_string()
}

pub(super) async fn aerial_reference(
    State(state): State<Arc<AppState>>,
    Extension(principal): Extension<AuthPrincipal>,
    Path(property_id): Path<String>,
) -> Response {
    if principal.verified_email.is_none() {
        return reply(
            StatusCode::FORBIDDEN,
            json!({"error": "verified_email_required"}),
        );
    }
    let property = match state
        .owner_acquisition
        .get_property(&principal.subject, &property_id)
        .await
    {
        OwnerReadResult::Loaded(property) => property,
        OwnerReadResult::NotFound => {
            return reply(
                StatusCode::NOT_FOUND,
                json!({"error": "owner_property_not_found"}),
            );
        }
        OwnerReadResult::Unavailable => return unavailable(),
    };
    if property.status == "archived" || property.address_status != "owner_confirmed" {
        return unavailable();
    }
    let Some(key) = provider_key("GOOGLE_MAPS_EMBED_API_KEY") else {
        return unavailable();
    };
    // A unit number is not necessary for overhead reference imagery.
    let address = format!(
        "{}, {}, {} {}, {}",
        property.address_line_1,
        property.city,
        property.region,
        property.postal_code,
        property.country_code
    );
    reply(
        StatusCode::OK,
        json!({"status": "available", "embed_url": aerial_url(&key, &address)}),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn address_checks_are_bounded_and_reset_after_window() {
        let mut limit = AddressCheckLimit::default();
        let now = Instant::now();
        for _ in 0..PER_OWNER_LIMIT {
            assert!(limit.allow("owner-a", now));
        }
        assert!(!limit.allow("owner-a", now));
        for index in 0..(PROCESS_LIMIT - PER_OWNER_LIMIT) {
            assert!(limit.allow(&format!("other-{index}"), now));
        }
        assert!(!limit.allow("new-owner", now));
        assert!(limit.allow("owner-a", now + REQUEST_WINDOW));
    }

    #[test]
    fn incomplete_or_ambiguous_response_requires_review() {
        assert_eq!(validation_result(&json!({}))["status"], "review");
        let value = json!({"result": {"verdict": {
            "addressComplete": true, "validationGranularity": "ROUTE",
            "possibleNextAction": "ACCEPT"
        }}});
        assert_eq!(validation_result(&value)["status"], "review");
    }

    #[test]
    fn accepted_premise_is_a_match_not_owner_confirmation() {
        let value = json!({"result": {
            "verdict": {"addressComplete": true, "validationGranularity": "PREMISE", "possibleNextAction": "ACCEPT"},
            "address": {"formattedAddress": "Example address"}
        }});
        assert_eq!(validation_result(&value)["status"], "matched");
        assert_eq!(
            validation_result(&value)["suggested_address"],
            "Example address"
        );
    }

    #[test]
    fn aerial_reference_encodes_address_and_uses_satellite_mode() {
        let url = reqwest::Url::parse(&aerial_url("example", "12 A&B Street")).unwrap();
        assert_eq!(url.host_str(), Some("www.google.com"));
        assert!(url
            .query_pairs()
            .any(|(k, v)| k == "q" && v == "12 A&B Street"));
        assert!(url
            .query_pairs()
            .any(|(k, v)| k == "maptype" && v == "satellite"));
    }
}
