use crate::access_control::{
    can_deliver_completion_report, can_manage_crew_assignments, can_manage_organization,
    can_manage_property_portfolios, can_manage_schedule, can_review_completion_report,
    can_submit_completion_report, can_view_crew_route, can_view_customer_property_portfolios,
    AccessRole,
};
use crate::application_identity::APP_DISPLAY_NAME;
use crate::local_review::{
    default_local_reviewer, local_reviewer_by_id, local_reviewer_profiles, LocalReviewerProfile,
    LOCAL_REVIEWER_HEADER,
};
use crate::organizations::{
    OrganizationCollectionResult, OrganizationMembership, OrganizationRepository,
};
use axum::{
    extract::{Request, State},
    http::{header::AUTHORIZATION, HeaderMap, Method, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use jsonwebtoken::{
    decode, decode_header,
    jwk::{Jwk, JwkSet},
    Algorithm, DecodingKey, Validation,
};
use serde::{Deserialize, Serialize};
use std::{fmt, sync::Arc, time::Duration};
use tokio::sync::RwLock;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PublicAuthMode {
    Disabled,
    LocalReview,
    Cognito,
    LocalOidc,
}

#[derive(Clone, Debug, Serialize)]
pub struct PublicAuthConfig {
    pub mode: PublicAuthMode,
    pub issuer_url: Option<String>,
    pub client_id: Option<String>,
    pub login_domain: Option<String>,
    pub local_reviewers: Vec<LocalReviewerProfile>,
}

#[derive(Clone, Debug)]
pub struct AuthPrincipal {
    pub subject: String,
    pub username: String,
    pub verified_email: Option<String>,
    pub claim_roles: Vec<AccessRole>,
    pub roles: Vec<AccessRole>,
}

#[derive(Clone)]
pub struct AuthService {
    backend: AuthBackend,
    public_config: PublicAuthConfig,
    organizations: Option<OrganizationRepository>,
}

#[derive(Clone)]
enum AuthBackend {
    Disabled,
    LocalReview,
    Cognito(Arc<CognitoJwtVerifier>),
    #[cfg(test)]
    RejectAll,
}

struct CognitoJwtVerifier {
    issuer_url: String,
    client_id: String,
    jwks_url: String,
    http_client: reqwest::Client,
    jwks: RwLock<JwkSet>,
}

#[derive(Clone, Debug, Deserialize)]
struct CognitoAccessTokenClaims {
    sub: String,
    #[serde(default)]
    username: Option<String>,
    #[serde(default)]
    email: Option<String>,
    #[serde(default)]
    email_verified: bool,
    client_id: String,
    token_use: String,
    #[serde(rename = "cognito:groups", default)]
    groups: Vec<String>,
    #[serde(rename = "exp")]
    _exp: usize,
    iss: String,
}

#[derive(Debug)]
pub enum AuthError {
    Configuration(String),
    Http(reqwest::Error),
    Jwt(jsonwebtoken::errors::Error),
    MissingBearerToken,
    MissingSigningKey,
    InvalidToken(String),
}

impl fmt::Display for AuthError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Configuration(message) | Self::InvalidToken(message) => {
                formatter.write_str(message)
            }
            Self::Http(error) => write!(formatter, "failed to load Cognito signing keys: {error}"),
            Self::Jwt(error) => write!(formatter, "invalid access token: {error}"),
            Self::MissingBearerToken => formatter.write_str("a Bearer access token is required"),
            Self::MissingSigningKey => formatter.write_str("the token signing key was not found"),
        }
    }
}

impl std::error::Error for AuthError {}

impl From<reqwest::Error> for AuthError {
    fn from(error: reqwest::Error) -> Self {
        Self::Http(error)
    }
}

impl From<jsonwebtoken::errors::Error> for AuthError {
    fn from(error: jsonwebtoken::errors::Error) -> Self {
        Self::Jwt(error)
    }
}

impl AuthService {
    pub async fn from_env(production: bool) -> Result<Self, AuthError> {
        let mode = std::env::var("AUTH_MODE").unwrap_or_else(|_| {
            if production {
                "cognito"
            } else {
                "local_review"
            }
            .to_string()
        });
        ensure_auth_mode_permitted(&mode, production)?;

        match mode.as_str() {
            "disabled" => Ok(Self::disabled()),
            "local_review" => Ok(Self::local_review()),
            "cognito" | "local_oidc" => {
                let local = mode == "local_oidc";
                let issuer_url = required_env(if local {
                    "LOCAL_OIDC_ISSUER"
                } else {
                    "COGNITO_ISSUER_URL"
                })?;
                let client_id = required_env(if local {
                    "LOCAL_OIDC_CLIENT_ID"
                } else {
                    "COGNITO_CLIENT_ID"
                })?;
                let login_domain = if local {
                    issuer_url.clone()
                } else {
                    required_env("COGNITO_LOGIN_DOMAIN")?
                };
                let jwks_url = if local {
                    required_env("LOCAL_OIDC_JWKS_URL")?
                } else {
                    format!("{}/.well-known/jwks.json", issuer_url.trim_end_matches('/'))
                };

                if production
                    && (!issuer_url.starts_with("https://")
                        || !login_domain.starts_with("https://"))
                {
                    return Err(AuthError::Configuration(
                        "production Cognito URLs must use HTTPS".to_string(),
                    ));
                }

                let verifier = CognitoJwtVerifier::new(&issuer_url, &client_id, jwks_url).await?;
                Ok(Self {
                    backend: AuthBackend::Cognito(Arc::new(verifier)),
                    public_config: PublicAuthConfig {
                        mode: if local {
                            PublicAuthMode::LocalOidc
                        } else {
                            PublicAuthMode::Cognito
                        },
                        issuer_url: Some(issuer_url.trim_end_matches('/').to_string()),
                        client_id: Some(client_id),
                        login_domain: Some(login_domain.trim_end_matches('/').to_string()),
                        local_reviewers: Vec::new(),
                    },
                    organizations: None,
                })
            }
            unsupported => Err(AuthError::Configuration(format!(
                "unsupported AUTH_MODE: {unsupported}"
            ))),
        }
    }

    pub fn disabled() -> Self {
        Self {
            backend: AuthBackend::Disabled,
            public_config: PublicAuthConfig {
                mode: PublicAuthMode::Disabled,
                issuer_url: None,
                client_id: None,
                login_domain: None,
                local_reviewers: Vec::new(),
            },
            organizations: None,
        }
    }

    pub fn local_review() -> Self {
        Self {
            backend: AuthBackend::LocalReview,
            public_config: PublicAuthConfig {
                mode: PublicAuthMode::LocalReview,
                issuer_url: None,
                client_id: None,
                login_domain: None,
                local_reviewers: local_reviewer_profiles(),
            },
            organizations: None,
        }
    }

    pub fn is_local_review(&self) -> bool {
        matches!(self.backend, AuthBackend::LocalReview)
    }

    #[cfg(test)]
    pub fn rejecting() -> Self {
        Self {
            backend: AuthBackend::RejectAll,
            public_config: PublicAuthConfig {
                mode: PublicAuthMode::Cognito,
                issuer_url: Some("https://issuer.example.test/pool".to_string()),
                client_id: Some("test-client".to_string()),
                login_domain: Some("https://login.example.test".to_string()),
                local_reviewers: Vec::new(),
            },
            organizations: None,
        }
    }

    pub fn with_organization_repository(mut self, organizations: OrganizationRepository) -> Self {
        self.organizations = Some(organizations);
        self
    }

    pub fn public_config(&self) -> PublicAuthConfig {
        self.public_config.clone()
    }

    async fn authenticate(&self, headers: &HeaderMap) -> Result<AuthPrincipal, AuthError> {
        let mut principal = match &self.backend {
            AuthBackend::Disabled => Ok(AuthPrincipal {
                subject: "local-development-user".to_string(),
                username: "Local Developer".to_string(),
                verified_email: Some("invited@example.com".to_string()),
                claim_roles: vec![AccessRole::OrganizationOwner, AccessRole::SupportAdmin],
                roles: vec![AccessRole::OrganizationOwner, AccessRole::SupportAdmin],
            }),
            AuthBackend::LocalReview => {
                let reviewer = match headers.get(LOCAL_REVIEWER_HEADER) {
                    Some(value) => value
                        .to_str()
                        .ok()
                        .and_then(local_reviewer_by_id)
                        .ok_or_else(|| {
                            AuthError::InvalidToken(
                                "the requested local reviewer is not configured".to_string(),
                            )
                        })?,
                    None => default_local_reviewer(),
                };
                Ok(AuthPrincipal {
                    subject: reviewer.user_id,
                    username: reviewer.display_name,
                    verified_email: Some(reviewer.verified_email),
                    claim_roles: reviewer.roles.clone(),
                    roles: reviewer.roles,
                })
            }
            AuthBackend::Cognito(verifier) => {
                let token = bearer_token(headers)?;
                verifier.verify(token).await
            }
            #[cfg(test)]
            AuthBackend::RejectAll => {
                bearer_token(headers)?;
                Err(AuthError::InvalidToken("test token rejected".to_string()))
            }
        }?;
        if let Some(organizations) = &self.organizations {
            principal.roles = match organizations
                .list_active_memberships(&principal.subject)
                .await
            {
                OrganizationCollectionResult::Loaded(memberships) => {
                    merge_effective_roles(&principal.claim_roles, &memberships)
                }
                OrganizationCollectionResult::Unavailable => principal.claim_roles.clone(),
            };
        }
        Ok(principal)
    }
}

fn ensure_auth_mode_permitted(mode: &str, production: bool) -> Result<(), AuthError> {
    if production && matches!(mode, "disabled" | "local_review" | "local_oidc") {
        return Err(AuthError::Configuration(format!(
            "AUTH_MODE={mode} is not permitted in production"
        )));
    }
    Ok(())
}

fn merge_effective_roles(
    claim_roles: &[AccessRole],
    memberships: &[OrganizationMembership],
) -> Vec<AccessRole> {
    let mut roles = claim_roles.to_vec();
    for membership in memberships
        .iter()
        .filter(|membership| membership.status == "active")
    {
        if !roles.contains(&membership.role) {
            roles.push(membership.role.clone());
        }
    }
    roles
}

impl CognitoJwtVerifier {
    async fn new(issuer_url: &str, client_id: &str, jwks_url: String) -> Result<Self, AuthError> {
        let issuer_url = issuer_url.trim_end_matches('/').to_string();
        let http_client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()?;
        let jwks = fetch_jwks(&http_client, &jwks_url).await?;

        Ok(Self {
            issuer_url,
            client_id: client_id.to_string(),
            jwks_url,
            http_client,
            jwks: RwLock::new(jwks),
        })
    }

    async fn verify(&self, token: &str) -> Result<AuthPrincipal, AuthError> {
        let header = decode_header(token)?;
        if header.alg != Algorithm::RS256 {
            return Err(AuthError::InvalidToken(
                "access token must use RS256".to_string(),
            ));
        }
        let key_id = header.kid.ok_or_else(|| {
            AuthError::InvalidToken("access token is missing a key id".to_string())
        })?;
        let jwk = self.signing_key(&key_id).await?;
        let decoding_key = DecodingKey::from_jwk(&jwk)?;
        let mut validation = Validation::new(Algorithm::RS256);
        validation.set_issuer(&[self.issuer_url.as_str()]);
        validation.validate_aud = false;

        let token_data = decode::<CognitoAccessTokenClaims>(token, &decoding_key, &validation)?;
        let claims = token_data.claims;

        if claims.token_use != "access" {
            return Err(AuthError::InvalidToken(
                "an access token is required".to_string(),
            ));
        }
        if claims.client_id != self.client_id {
            return Err(AuthError::InvalidToken(
                "access token was issued for a different client".to_string(),
            ));
        }
        if claims.iss != self.issuer_url {
            return Err(AuthError::InvalidToken(
                "access token issuer does not match".to_string(),
            ));
        }

        let roles: Vec<AccessRole> = claims
            .groups
            .iter()
            .filter_map(|group| AccessRole::from_cognito_group(group))
            .collect();

        let verified_email =
            normalized_verified_email(claims.email.as_deref(), claims.email_verified);
        Ok(AuthPrincipal {
            username: claims.username.unwrap_or_else(|| claims.sub.clone()),
            subject: claims.sub,
            verified_email,
            claim_roles: roles.clone(),
            roles,
        })
    }

    async fn signing_key(&self, key_id: &str) -> Result<Jwk, AuthError> {
        if let Some(key) = self.jwks.read().await.find(key_id).cloned() {
            return Ok(key);
        }

        let refreshed = fetch_jwks(&self.http_client, &self.jwks_url).await?;
        let key = refreshed.find(key_id).cloned();
        *self.jwks.write().await = refreshed;

        key.ok_or(AuthError::MissingSigningKey)
    }
}

fn normalized_verified_email(email: Option<&str>, verified: bool) -> Option<String> {
    email
        .filter(|_| verified)
        .map(str::trim)
        .filter(|email| !email.is_empty() && email.contains('@'))
        .map(str::to_ascii_lowercase)
}

async fn fetch_jwks(client: &reqwest::Client, url: &str) -> Result<JwkSet, AuthError> {
    Ok(client
        .get(url)
        .send()
        .await?
        .error_for_status()?
        .json::<JwkSet>()
        .await?)
}

fn required_env(name: &str) -> Result<String, AuthError> {
    std::env::var(name)
        .ok()
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| AuthError::Configuration(format!("{name} is required for Cognito auth")))
}

fn bearer_token(headers: &HeaderMap) -> Result<&str, AuthError> {
    headers
        .get(AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .filter(|token| !token.is_empty())
        .ok_or(AuthError::MissingBearerToken)
}

#[derive(Serialize)]
struct AuthFailureResponse {
    error: &'static str,
    message: &'static str,
}

pub async fn require_api_auth(
    State(auth): State<AuthService>,
    mut request: Request,
    next: Next,
) -> Response {
    if request.method() == Method::OPTIONS {
        return next.run(request).await;
    }
    let path = request.uri().path();
    if !is_protected_api_path(path) || is_public_path(path, request.method()) {
        return next.run(request).await;
    }

    let principal = match auth.authenticate(request.headers()).await {
        Ok(principal) => principal,
        Err(error) => {
            tracing::warn!(reason = %error, path, "API authentication rejected");
            return (
                StatusCode::UNAUTHORIZED,
                [(
                    "www-authenticate",
                    format!("Bearer realm=\"{APP_DISPLAY_NAME}\""),
                )],
                Json(AuthFailureResponse {
                    error: "authentication_required",
                    message: "A valid sign-in session is required.",
                }),
            )
                .into_response();
        }
    };

    if !is_authorized(&principal, request.method(), path) {
        tracing::warn!(
            subject = %principal.subject,
            username = %principal.username,
            path,
            "API authorization rejected"
        );
        return (
            StatusCode::FORBIDDEN,
            Json(AuthFailureResponse {
                error: "access_denied",
                message: "Your account does not have access to this operation.",
            }),
        )
            .into_response();
    }

    request.extensions_mut().insert(principal);
    next.run(request).await
}

fn is_protected_api_path(path: &str) -> bool {
    path == "/me/notifications"
        || path.starts_with("/me/notifications/")
        || path == "/marketing-dashboard"
        || path == "/marketing-leads"
        || path.starts_with("/marketing-leads/")
        || path == "/marketing-events"
        || matches!(
            path,
            "/me/access" | "/me/completed-visits" | "/me/phone-push" | "/me/phone-push/test"
        )
        || path == "/customer-portal/visits"
        || path.starts_with("/customer-portal/visits/")
        || path == "/customer-property-manager-invitations"
        || path.starts_with("/customer-property-manager-invitations/")
        || path == "/owner-workspace"
        || path == "/owner-properties"
        || path.starts_with("/owner-properties/")
        || path == "/provider-invitations/opt-out"
        || path == "/provider-invitations/report"
        || path == "/provider-invitations/verify-recipient"
        || path == "/provider-invitations/organization-options"
        || path == "/provider-invitations/organization-claims"
        || path == "/provider-invitations/inbox"
        || path == "/provider-invitations/progress"
        || path == "/provider-opportunity-responses"
        || path == "/provider-disclosures/access"
        || path == "/provider-assessments"
        || path.starts_with("/provider-assessments/")
        || path.starts_with("/provider-relationships/")
        || path.starts_with("/provider-service-releases/")
        || path == "/provider-customer-visit-threads"
        || path.starts_with("/provider-customer-visit-threads/")
        || path.starts_with("/provider-invitation-organization-claims/")
        || path == "/provider-organization-claim-reviews"
        || path == "/provider-organization-claim-review-metrics"
        || path.starts_with("/provider-organization-claim-reviews/")
        || path == "/operational-activity"
        || path == "/operational-exceptions"
        || path.starts_with("/operational-exceptions/")
        || path == "/jobs"
        || path.starts_with("/jobs/")
        || path.starts_with("/organizations/")
        || path.starts_with("/organization-invitations/")
        || path.starts_with("/accounts/")
        || path == "/customer-accounts"
        || path.starts_with("/customer-accounts/")
        || path == "/completion-reports"
        || path.starts_with("/completion-reports/")
        || path == "/notifications"
        || path.starts_with("/notifications/")
        || path == "/photo-processing-jobs"
        || path.starts_with("/photo-processing-jobs/")
        || path == "/photo-erasure-deletion-jobs"
        || path.starts_with("/photo-erasure-deletion-jobs/")
        || path == "/property-portfolios"
        || path.starts_with("/property-portfolios/")
        || path.starts_with("/properties/")
        || path == "/crews"
        || path.starts_with("/crews/")
        || path == "/organization-branches"
        || path == "/service-territories"
        || path == "/day-plans"
        || path.starts_with("/day-plans/")
        || path.starts_with("/shared-bids/")
}

fn is_public_path(path: &str, method: &Method) -> bool {
    matches!(
        path,
        "/health" | "/health/live" | "/health/ready" | "/auth/config"
    ) || (*method == Method::POST && matches!(path, "/marketing-leads" | "/marketing-events"))
        || (*method == Method::POST && path == "/provider-invitations/preview")
        || (*method == Method::GET && path.starts_with("/reports/"))
        || (path.starts_with("/shared-bids/")
            && (*method == Method::GET || *method == Method::POST))
}

fn is_authorized(principal: &AuthPrincipal, method: &Method, path: &str) -> bool {
    if path == "/marketing-dashboard" {
        return principal.roles.contains(&AccessRole::SupportAdmin) && *method == Method::GET;
    }
    if path == "/marketing-leads" || path.starts_with("/marketing-leads/") {
        return principal.roles.contains(&AccessRole::SupportAdmin)
            && (*method == Method::GET || *method == Method::PUT);
    }
    if path.starts_with("/organization-invitations/") && path.ends_with("/accept") {
        return *method == Method::POST;
    }
    if path == "/me/notifications" {
        return *method == Method::GET;
    }
    if path.starts_with("/me/notifications/") {
        return matches!(*method, Method::GET | Method::PUT);
    }
    if path == "/me/phone-push" {
        return matches!(*method, Method::GET | Method::POST | Method::DELETE);
    }
    if path == "/me/phone-push/test" {
        return *method == Method::POST;
    }
    if matches!(path, "/me/access" | "/me/completed-visits") {
        return *method == Method::GET;
    }
    if path == "/customer-portal/visits" {
        return principal.verified_email.is_some() && *method == Method::GET;
    }
    if path.starts_with("/customer-portal/visits/") && path.ends_with("/messages") {
        return principal.verified_email.is_some()
            && (*method == Method::GET || *method == Method::POST);
    }
    if path.starts_with("/customer-portal/visits/") && path.ends_with("/proof") {
        return principal.verified_email.is_some() && *method == Method::GET;
    }
    if let Some(suffix) = path.strip_prefix("/customer-portal/visits/") {
        let segments = suffix.split('/').collect::<Vec<_>>();
        match segments.as_slice() {
            [_, "recommendations"] => {
                return principal.verified_email.is_some() && *method == Method::GET;
            }
            [_, "recommendations", _] => {
                return principal.verified_email.is_some()
                    && (*method == Method::GET || *method == Method::POST);
            }
            _ => {}
        }
    }
    if path == "/customer-property-manager-invitations" {
        return principal.verified_email.is_some() && *method == Method::GET;
    }
    if path.starts_with("/customer-property-manager-invitations/") && path.ends_with("/accept") {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path == "/owner-workspace" {
        return principal.verified_email.is_some()
            && (*method == Method::GET || *method == Method::PUT);
    }
    if path == "/owner-properties" {
        return principal.verified_email.is_some()
            && (*method == Method::GET || *method == Method::POST);
    }
    if path == "/owner-properties/address-validation" {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path == "/provider-invitations/opt-out" {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path == "/provider-invitations/report" {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path == "/provider-invitations/verify-recipient" {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if matches!(
        path,
        "/provider-invitations/organization-options"
            | "/provider-invitations/organization-claims"
            | "/provider-invitations/inbox"
            | "/provider-invitations/progress"
            | "/provider-opportunity-responses"
            | "/provider-disclosures/access"
            | "/provider-assessments"
    ) {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path.starts_with("/provider-assessments/") && path.ends_with("/transitions") {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path.starts_with("/provider-assessments/")
        && (path.ends_with("/messages")
            || path.ends_with("/private-notes")
            || path.ends_with("/initial-service-proposals")
            || path.ends_with("/initial-service-proposal-responses"))
    {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path.starts_with("/provider-relationships/")
        && (path.ends_with("/first-visit/status") || path.ends_with("/first-visit/proposal"))
    {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    let can_mobilize_service = principal
        .roles
        .iter()
        .any(|role| matches!(role, AccessRole::OrganizationOwner | AccessRole::Manager));
    if path.starts_with("/provider-relationships/") && path.ends_with("/service-release") {
        return can_mobilize_service && (*method == Method::GET || *method == Method::POST);
    }
    if path.starts_with("/provider-service-releases/") && path.ends_with("/customer-status") {
        return can_mobilize_service && *method == Method::POST;
    }
    if path == "/provider-customer-visit-threads" {
        return can_mobilize_service && *method == Method::GET;
    }
    if path.starts_with("/provider-customer-visit-threads/") {
        return can_mobilize_service
            && ((*method == Method::GET && !path.ends_with("/responses"))
                || (*method == Method::POST && path.ends_with("/responses")));
    }
    if path.starts_with("/provider-invitation-organization-claims/") && path.ends_with("/bootstrap")
    {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path.starts_with("/provider-invitation-organization-claims/") && path.ends_with("/appeals") {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path.starts_with("/provider-invitation-organization-claims/")
        && path.ends_with("/response-capabilities")
    {
        return principal.verified_email.is_some() && *method == Method::POST;
    }
    if path == "/provider-organization-claim-reviews" {
        return principal.roles.contains(&AccessRole::SupportAdmin) && *method == Method::GET;
    }
    if path == "/provider-organization-claim-review-metrics" {
        return principal.roles.contains(&AccessRole::SupportAdmin) && *method == Method::GET;
    }
    if path.starts_with("/provider-organization-claim-reviews/") && path.ends_with("/decisions") {
        return principal.roles.contains(&AccessRole::SupportAdmin) && *method == Method::POST;
    }
    if path.starts_with("/owner-properties/") {
        let owner_property_suffix = path.trim_start_matches("/owner-properties/");
        let segment_count = owner_property_suffix.split('/').count();
        let supported = (segment_count == 1 && *method == Method::GET)
            || (segment_count == 2
                && owner_property_suffix.ends_with("/aerial-reference")
                && *method == Method::GET)
            || (segment_count == 2
                && owner_property_suffix.ends_with("/task-requests")
                && (*method == Method::GET || *method == Method::POST))
            || (segment_count == 2
                && owner_property_suffix.ends_with("/yard-brief")
                && (*method == Method::GET || *method == Method::PUT))
            || (segment_count == 2
                && owner_property_suffix.ends_with("/intake-media")
                && (*method == Method::GET || *method == Method::POST))
            || (segment_count == 3
                && owner_property_suffix.contains("/intake-media/")
                && *method == Method::DELETE)
            || (segment_count == 4
                && owner_property_suffix.contains("/intake-media/")
                && owner_property_suffix.ends_with("/complete")
                && *method == Method::POST)
            || (segment_count == 2
                && owner_property_suffix.ends_with("/provider-invitations")
                && (*method == Method::GET || *method == Method::POST))
            || (segment_count == 2
                && owner_property_suffix.ends_with("/provider-connection-progress")
                && *method == Method::GET)
            || (segment_count == 2
                && owner_property_suffix.ends_with("/provider-disclosure-receipts")
                && *method == Method::GET)
            || (segment_count == 2
                && owner_property_suffix.ends_with("/provider-assessments")
                && *method == Method::GET)
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-assessments/")
                && owner_property_suffix.ends_with("/window-decision")
                && *method == Method::POST)
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-assessments/")
                && owner_property_suffix.ends_with("/messages")
                && (*method == Method::GET || *method == Method::POST))
            || (segment_count == 2
                && owner_property_suffix.ends_with("/initial-service-proposals")
                && *method == Method::GET)
            || (segment_count == 3
                && owner_property_suffix.contains("/initial-service-proposals/")
                && *method == Method::GET)
            || (segment_count == 4
                && owner_property_suffix.contains("/initial-service-proposals/")
                && owner_property_suffix.ends_with("/decision")
                && *method == Method::POST)
            || (segment_count == 4
                && owner_property_suffix.contains("/initial-service-proposals/")
                && owner_property_suffix.ends_with("/messages")
                && (*method == Method::GET || *method == Method::POST))
            || (segment_count == 4
                && owner_property_suffix.contains("/initial-service-proposals/")
                && owner_property_suffix.ends_with("/activation")
                && (*method == Method::GET || *method == Method::POST))
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-relationships/")
                && owner_property_suffix.ends_with("/first-visit")
                && *method == Method::GET)
            || (segment_count == 5
                && owner_property_suffix.contains("/provider-relationships/")
                && owner_property_suffix.ends_with("/first-visit/decision")
                && *method == Method::POST)
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-relationships/")
                && owner_property_suffix.ends_with("/manager-invitations")
                && (*method == Method::GET || *method == Method::POST))
            || (segment_count == 6
                && owner_property_suffix.contains("/provider-relationships/")
                && owner_property_suffix.contains("/manager-invitations/")
                && owner_property_suffix.ends_with("/revoke")
                && *method == Method::POST)
            || (segment_count == 3
                && owner_property_suffix.contains("/provider-invitations/")
                && *method == Method::GET)
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-invitations/")
                && owner_property_suffix.ends_with("/disclosure-review")
                && *method == Method::GET)
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-invitations/")
                && owner_property_suffix.ends_with("/disclosure-grants")
                && *method == Method::POST)
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-disclosure-grants/")
                && owner_property_suffix.ends_with("/revoke")
                && *method == Method::POST)
            || (segment_count == 4
                && owner_property_suffix.contains("/provider-invitations/")
                && owner_property_suffix.ends_with("/revoke")
                && *method == Method::POST);
        return principal.verified_email.is_some() && supported;
    }

    if principal.roles.is_empty() {
        return false;
    }

    let can_admin_organization = principal.roles.iter().any(can_manage_organization);
    let can_view_route = principal.roles.iter().any(can_view_crew_route);
    let can_manage_routes = principal.roles.iter().any(can_manage_schedule);
    let can_review_reports = principal.roles.iter().any(can_review_completion_report);
    let can_deliver_reports = principal.roles.iter().any(can_deliver_completion_report);
    let can_submit_reports = principal.roles.iter().any(can_submit_completion_report);
    let can_manage_portfolios = principal.roles.iter().any(can_manage_property_portfolios);
    let can_manage_assignments = principal.roles.iter().any(can_manage_crew_assignments);
    let can_view_customer_portfolios = principal
        .roles
        .iter()
        .any(can_view_customer_property_portfolios);

    if path.starts_with("/organizations/") && path.ends_with("/invitations") {
        return (*method == Method::GET || *method == Method::POST) && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.contains("/invitations/") {
        return (*method == Method::DELETE
            || (*method == Method::POST && path.ends_with("/reissue")))
            && can_admin_organization;
    }

    if path == "/organizations/bootstrap" {
        return *method == Method::POST && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.split('/').count() == 3 {
        return (*method == Method::GET || *method == Method::PUT) && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/role") {
        return *method == Method::PUT && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/profile") {
        return *method == Method::PUT && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/status") {
        return *method == Method::PUT && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/memberships") {
        return *method == Method::GET && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/workspace-rollout-enrollments") {
        return *method == Method::GET && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/workspace-rollout") {
        return *method == Method::PUT && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/team-activity") {
        return *method == Method::GET && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/branches") {
        return *method == Method::POST && can_admin_organization;
    }

    if path.starts_with("/organizations/") && path.ends_with("/territories") {
        return *method == Method::POST && can_admin_organization;
    }

    if path == "/operational-activity" {
        return *method == Method::GET && can_manage_routes;
    }

    if path == "/operational-exceptions" {
        return matches!(*method, Method::GET | Method::POST) && can_manage_routes;
    }
    if path.starts_with("/operational-exceptions/") {
        return *method == Method::PUT && can_manage_routes;
    }

    if path == "/completion-reports" {
        return *method == Method::GET && can_review_reports;
    }

    if path == "/notifications" {
        return *method == Method::GET && can_review_reports;
    }

    if path.starts_with("/notifications/") && path.ends_with("/retry") {
        return *method == Method::POST && can_review_reports;
    }

    if path.starts_with("/notifications/") && path.ends_with("/resolve") {
        return *method == Method::POST && can_review_reports;
    }

    if path == "/photo-processing-jobs" {
        return *method == Method::GET && can_review_reports;
    }

    if path.starts_with("/photo-processing-jobs/") && path.ends_with("/retry") {
        return *method == Method::POST && can_review_reports;
    }

    if path.starts_with("/photo-processing-jobs/") && path.ends_with("/resolve") {
        return *method == Method::POST && can_review_reports;
    }

    if path == "/photo-erasure-deletion-jobs" {
        return *method == Method::GET && can_review_reports;
    }

    if path.starts_with("/photo-erasure-deletion-jobs/") && path.ends_with("/retry") {
        return *method == Method::POST && can_review_reports;
    }

    if path.starts_with("/photo-erasure-deletion-jobs/") && path.ends_with("/resolve") {
        return *method == Method::POST && can_review_reports;
    }

    if path.starts_with("/completion-reports/") && path.ends_with("/review") {
        return *method == Method::POST && can_review_reports;
    }

    if path.starts_with("/completion-reports/") && path.ends_with("/request-changes") {
        return *method == Method::POST && can_review_reports;
    }

    if path.starts_with("/completion-reports/") && path.ends_with("/resubmit") {
        return *method == Method::POST && can_submit_reports;
    }

    if path.starts_with("/completion-reports/") && path.ends_with("/deliver") {
        return *method == Method::POST && can_deliver_reports;
    }

    if path.starts_with("/completion-reports/") && path.ends_with("/delivery-notifications") {
        return *method == Method::POST && can_deliver_reports;
    }

    if path.starts_with("/accounts/") && path.ends_with("/property-portfolios") {
        return *method == Method::GET && can_manage_portfolios;
    }

    if path == "/customer-accounts" {
        return (*method == Method::GET || *method == Method::POST) && can_manage_portfolios;
    }

    if path.starts_with("/customer-accounts/") {
        return matches!(
            *method,
            Method::GET | Method::POST | Method::PUT | Method::DELETE
        ) && can_manage_portfolios;
    }

    if path.starts_with("/accounts/") && path.ends_with("/customer-property-portfolio") {
        return *method == Method::GET && can_view_customer_portfolios;
    }

    if path.starts_with("/accounts/") && path.ends_with("/bids") {
        return *method == Method::GET && can_manage_portfolios;
    }

    if path.starts_with("/accounts/") && path.ends_with("/privacy-export") {
        return *method == Method::GET && can_review_reports;
    }

    if path.starts_with("/accounts/") && path.ends_with("/photo-erasure") {
        return *method == Method::POST && can_review_reports;
    }

    if path == "/property-portfolios" {
        return *method == Method::POST && can_manage_portfolios;
    }

    if path.starts_with("/property-portfolios/") && path.ends_with("/properties") {
        return *method == Method::POST && can_manage_portfolios;
    }

    if path.starts_with("/properties/") && path.ends_with("/completion-reports") {
        return *method == Method::GET && can_view_customer_portfolios;
    }

    if path.starts_with("/properties/") && path.ends_with("/crew-assignments") {
        return (*method == Method::GET || *method == Method::POST) && can_manage_assignments;
    }

    if path.starts_with("/properties/") && path.ends_with("/onboarding") {
        return (*method == Method::GET && can_view_customer_portfolios)
            || (*method == Method::PUT && can_manage_portfolios);
    }

    if path.starts_with("/crews/") && path.ends_with("/property-assignments/active") {
        return *method == Method::GET && can_manage_assignments;
    }

    if path == "/crews" {
        return *method == Method::GET && can_manage_assignments;
    }

    if path == "/organization-branches" || path == "/service-territories" {
        return *method == Method::GET && can_manage_assignments;
    }

    if path.starts_with("/day-plans/") && (path.ends_with("/bids") || path.ends_with("/bid")) {
        return can_manage_routes;
    }

    if path.starts_with("/day-plans/") && path.ends_with("/status") {
        return can_view_route;
    }

    if path.starts_with("/day-plans/") && path.ends_with("/amendments") {
        return can_view_route || can_manage_routes;
    }

    if path == "/day-plans" || path.starts_with("/day-plans/") {
        return *method == Method::GET && can_view_route || can_manage_routes;
    }

    can_view_route
}

#[cfg(test)]
mod tests {
    use super::{
        ensure_auth_mode_permitted, is_authorized, is_protected_api_path, is_public_path,
        merge_effective_roles, normalized_verified_email, require_api_auth, AuthPrincipal,
        AuthService,
    };
    use crate::access_control::AccessRole;
    use crate::application_identity::APP_DISPLAY_NAME;
    use crate::organizations::OrganizationMembership;
    use axum::{
        body::Body,
        http::{HeaderMap, HeaderValue, Method, Request, StatusCode},
        middleware,
        routing::get,
        Router,
    };
    use tower::ServiceExt;

    fn principal(role: AccessRole) -> AuthPrincipal {
        AuthPrincipal {
            subject: "test-user".to_string(),
            username: "test@example.com".to_string(),
            verified_email: Some("test@example.com".to_string()),
            claim_roles: vec![role.clone()],
            roles: vec![role],
        }
    }

    #[tokio::test]
    async fn local_review_auth_selects_only_a_fixed_reviewer_profile() {
        let service = AuthService::local_review();
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-yardfolio-local-reviewer",
            HeaderValue::from_static("crew-member"),
        );

        let principal = service.authenticate(&headers).await.unwrap();

        assert_eq!(principal.subject, "local-review-crew-member");
        assert_eq!(principal.roles, vec![AccessRole::CrewMember]);
        assert_eq!(principal.claim_roles, vec![AccessRole::CrewMember]);
        assert_eq!(
            principal.verified_email.as_deref(),
            Some("crew.member.local@example.test")
        );

        headers.insert(
            "x-yardfolio-local-reviewer",
            HeaderValue::from_static("unconfigured-user"),
        );
        assert!(service.authenticate(&headers).await.is_err());
    }

    #[tokio::test]
    async fn local_review_auth_defaults_to_the_organization_owner() {
        let principal = AuthService::local_review()
            .authenticate(&HeaderMap::new())
            .await
            .unwrap();

        assert_eq!(principal.subject, "local-review-organization-owner");
        assert_eq!(principal.roles, vec![AccessRole::OrganizationOwner]);
    }

    #[test]
    fn unsafe_development_auth_modes_are_rejected_in_production() {
        assert!(ensure_auth_mode_permitted("local_review", true).is_err());
        assert!(ensure_auth_mode_permitted("disabled", true).is_err());
        assert!(ensure_auth_mode_permitted("local_oidc", true).is_err());
        assert!(ensure_auth_mode_permitted("cognito", true).is_ok());
        assert!(ensure_auth_mode_permitted("local_review", false).is_ok());
    }

    #[test]
    fn active_membership_roles_extend_claim_authorization_without_duplicates() {
        let membership = OrganizationMembership {
            id: "membership_1".to_string(),
            organization_id: "org_1".to_string(),
            organization_name: "Test".to_string(),
            organization_type: "yard_care_company".to_string(),
            user_id: "user_1".to_string(),
            display_name: "Test User".to_string(),
            role: AccessRole::CrewMember,
            status: "active".to_string(),
            scope_type: "organization".to_string(),
            scope_id: Some("org_1".to_string()),
        };
        assert_eq!(
            merge_effective_roles(&[], std::slice::from_ref(&membership)),
            vec![AccessRole::CrewMember]
        );
        assert_eq!(
            merge_effective_roles(&[AccessRole::CrewMember], std::slice::from_ref(&membership),),
            vec![AccessRole::CrewMember]
        );
        assert!(merge_effective_roles(
            &[],
            &[OrganizationMembership {
                status: "suspended".to_string(),
                ..membership
            }],
        )
        .is_empty());
    }

    #[test]
    fn accepts_only_normalized_verified_recipient_email() {
        assert_eq!(
            normalized_verified_email(Some(" Crew.Member@Example.com "), true).as_deref(),
            Some("crew.member@example.com")
        );
        assert_eq!(
            normalized_verified_email(Some("crew.member@example.com"), false),
            None
        );
        assert_eq!(normalized_verified_email(None, true), None);
    }

    #[test]
    fn manager_can_change_day_plans() {
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            "/day-plans"
        ));
    }

    #[test]
    fn crew_member_cannot_change_day_plan_structure() {
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::DELETE,
            "/day-plans/plan-1/stops/stop-1"
        ));
    }

    #[test]
    fn crew_member_can_update_stop_progress() {
        assert!(is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            "/day-plans/plan-1/stops/stop-1/status"
        ));
    }

    #[test]
    fn crew_member_can_update_job_add_on_progress() {
        assert!(is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::PUT,
            "/jobs/job-1/add-ons/add-on-1/status"
        ));
    }

    #[test]
    fn crew_member_can_submit_day_plan_amendments() {
        assert!(is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            "/day-plans/plan-1/amendments"
        ));
    }

    #[test]
    fn only_managers_can_review_day_plan_amendments() {
        let path = "/day-plans/plan-1/amendments/amendment-1/review";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::PUT,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::PUT,
            path
        ));
    }

    #[test]
    fn only_managers_can_access_project_bids() {
        let path = "/day-plans/plan-1/bids";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::GET,
            path
        ));
    }

    #[test]
    fn only_completion_report_reviewers_can_start_manager_review() {
        let path = "/completion-reports/report-1/review";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::POST,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            path
        ));
    }

    #[test]
    fn only_schedule_managers_can_list_operational_activity() {
        let path = "/operational-activity";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::GET,
            path
        ));
    }

    #[test]
    fn only_schedule_managers_can_manage_operational_exceptions() {
        let path = "/operational-exceptions";

        for method in [Method::GET, Method::POST] {
            assert!(is_authorized(
                &principal(AccessRole::Manager),
                &method,
                path
            ));
            assert!(is_authorized(
                &principal(AccessRole::OrganizationOwner),
                &method,
                path
            ));
            assert!(!is_authorized(
                &principal(AccessRole::CrewMember),
                &method,
                path
            ));
        }
        let item_path = "/operational-exceptions/exception_1001";
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::PUT,
            item_path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::PUT,
            item_path
        ));
    }

    #[test]
    fn only_completion_report_reviewers_can_list_manager_report_queue() {
        let path = "/completion-reports";
        let method = Method::GET;

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &method,
            path,
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &method,
            path,
        ));
    }

    #[test]
    fn only_completion_report_reviewers_can_list_notification_history() {
        let path = "/notifications";
        let method = Method::GET;

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &method,
            path,
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &method,
            path,
        ));
    }

    #[test]
    fn only_completion_report_reviewers_can_retry_notifications() {
        let path = "/notifications/notification-1/retry";
        let method = Method::POST;

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &method,
            path,
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &method,
            path,
        ));
    }

    #[test]
    fn only_completion_report_reviewers_can_resolve_notifications() {
        let path = "/notifications/notification-1/resolve";
        let method = Method::POST;

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &method,
            path,
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &method,
            path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &method,
            path,
        ));
    }

    #[test]
    fn only_completion_report_reviewers_can_recover_photo_processing_jobs() {
        let processing_list_path = "/photo-processing-jobs";
        let deletion_list_path = "/photo-erasure-deletion-jobs";
        let processing_retry_path = "/photo-processing-jobs/photo-processing-1/retry";
        let processing_resolve_path = "/photo-processing-jobs/photo-processing-1/resolve";
        let deletion_retry_path = "/photo-erasure-deletion-jobs/photo-erasure-deletion-1/retry";
        let deletion_resolve_path = "/photo-erasure-deletion-jobs/photo-erasure-deletion-1/resolve";

        for path in [
            processing_list_path,
            deletion_list_path,
            processing_retry_path,
            processing_resolve_path,
            deletion_retry_path,
            deletion_resolve_path,
        ] {
            let method = if path == processing_list_path || path == deletion_list_path {
                Method::GET
            } else {
                Method::POST
            };

            assert!(is_authorized(
                &principal(AccessRole::Manager),
                &method,
                path,
            ));
            assert!(is_authorized(
                &principal(AccessRole::OrganizationOwner),
                &method,
                path,
            ));
            assert!(!is_authorized(
                &principal(AccessRole::CrewMember),
                &method,
                path,
            ));
            assert!(!is_authorized(
                &principal(AccessRole::PropertyOwner),
                &method,
                path,
            ));
        }
    }

    #[test]
    fn only_completion_report_reviewers_can_export_or_erase_customer_photo_data() {
        let export_path = "/accounts/acct_1001/privacy-export";
        let erasure_path = "/accounts/acct_1001/photo-erasure";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            export_path,
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::POST,
            erasure_path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewLead),
            &Method::GET,
            export_path,
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::POST,
            erasure_path,
        ));
    }

    #[test]
    fn only_completion_report_reviewers_can_request_changes() {
        let path = "/completion-reports/report-1/request-changes";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::SupportAdmin),
            &Method::POST,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewLead),
            &Method::POST,
            path
        ));
    }

    #[test]
    fn completion_report_submitters_can_resubmit_changes() {
        let path = "/completion-reports/report-1/resubmit";

        assert!(is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::CrewLead),
            &Method::POST,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::POST,
            path
        ));
    }

    #[test]
    fn only_completion_report_deliverers_can_deliver() {
        let path = "/completion-reports/report-1/deliver";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::POST,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            path
        ));
    }

    #[test]
    fn only_completion_report_deliverers_can_queue_delivery_notifications() {
        let path = "/completion-reports/report-1/delivery-notifications";

        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::POST,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            path
        ));
    }

    #[test]
    fn portfolio_managers_can_access_property_portfolio_routes() {
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            "/property-portfolios"
        ));
        assert!(is_authorized(
            &principal(AccessRole::PropertyManager),
            &Method::POST,
            "/property-portfolios/portfolio_1001/properties"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            "/accounts/acct_1001/property-portfolios"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            "/property-portfolios"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::POST,
            "/property-portfolios/portfolio_1001/properties"
        ));
    }

    #[test]
    fn organization_admins_manage_invitations_and_roles() {
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::POST,
            "/organizations/org_demo_landscaping/invitations"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            "/organizations/org_demo_landscaping/invitations"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::PUT,
            "/organizations/org_demo_landscaping"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::DELETE,
            "/organizations/org_demo_landscaping/invitations/invitation_1001"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::POST,
            "/organizations/org_demo_landscaping/invitations/invitation_1001/reissue"
        ));
        assert!(is_authorized(
            &principal(AccessRole::SupportAdmin),
            &Method::PUT,
            "/organizations/org_demo_landscaping/memberships/membership_1001/role"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::PUT,
            "/organizations/org_demo_landscaping/memberships/membership_1001/status"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            "/organizations/org_demo_landscaping/memberships"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            "/organizations/org_demo_landscaping/workspace-rollout-enrollments"
        ));
        assert!(is_authorized(
            &principal(AccessRole::SupportAdmin),
            &Method::PUT,
            "/organizations/org_demo_landscaping/memberships/membership_1001/workspace-rollout"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            "/organizations/org_demo_landscaping/team-activity"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            "/organizations/org_demo_landscaping/invitations"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            "/organizations/org_demo_landscaping/invitations"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::PUT,
            "/organizations/org_demo_landscaping"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::DELETE,
            "/organizations/org_demo_landscaping/invitations/invitation_1001"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            "/organizations/org_demo_landscaping/invitations/invitation_1001/reissue"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyManager),
            &Method::PUT,
            "/organizations/org_demo_landscaping/memberships/membership_1001/role"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::PUT,
            "/organizations/org_demo_landscaping/memberships/membership_1001/status"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            "/organizations/org_demo_landscaping/memberships"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            "/organizations/org_demo_landscaping/workspace-rollout-enrollments"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::PUT,
            "/organizations/org_demo_landscaping/memberships/membership_1001/workspace-rollout"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            "/organizations/org_demo_landscaping/team-activity"
        ));
    }

    #[test]
    fn authenticated_users_can_accept_organization_invitations_without_existing_roles() {
        let principal = AuthPrincipal {
            subject: "new-user".to_string(),
            username: "new-user@example.com".to_string(),
            verified_email: Some("new-user@example.com".to_string()),
            claim_roles: Vec::new(),
            roles: Vec::new(),
        };

        assert!(is_authorized(
            &principal,
            &Method::POST,
            "/organization-invitations/invite_token_1001/accept"
        ));
        assert!(!is_authorized(
            &principal,
            &Method::POST,
            "/organizations/org_demo_landscaping/invitations"
        ));
    }

    #[test]
    fn legacy_customer_portfolio_reads_are_management_only() {
        let path = "/accounts/acct_1001/customer-property-portfolio";

        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::PropertyManager),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::GET,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::POST,
            path
        ));
    }

    #[test]
    fn legacy_customer_bid_history_reads_are_provider_management_only() {
        let path = "/accounts/acct_1001/bids";

        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::PropertyManager),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::GET,
            path
        ));
    }

    #[test]
    fn legacy_property_completion_report_reads_are_management_only() {
        let path = "/properties/property_1001/completion-reports";

        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::PropertyManager),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::GET,
            path
        ));
    }

    #[test]
    fn property_onboarding_reads_and_writes_are_role_scoped() {
        let path = "/properties/property_1001/onboarding";

        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::GET,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::PropertyManager),
            &Method::PUT,
            path
        ));
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::PUT,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::PUT,
            path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::GET,
            path
        ));
    }

    #[tokio::test]
    async fn property_owner_middleware_rejects_legacy_account_and_property_reads() {
        let app = Router::new()
            .route(
                "/accounts/{account_id}/customer-property-portfolio",
                get(|| async { "ok" }),
            )
            .route(
                "/properties/{property_id}/completion-reports",
                get(|| async { "ok" }),
            )
            .route(
                "/properties/{property_id}/onboarding",
                get(|| async { "ok" }),
            )
            .layer(middleware::from_fn_with_state(
                AuthService::local_review(),
                require_api_auth,
            ));

        for path in [
            "/accounts/acct_1001/customer-property-portfolio",
            "/properties/property_1001/completion-reports",
            "/properties/property_1001/onboarding",
        ] {
            let owner_response = app
                .clone()
                .oneshot(
                    Request::builder()
                        .uri(path)
                        .header("x-yardfolio-local-reviewer", "property-owner")
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(owner_response.status(), StatusCode::FORBIDDEN, "{path}");

            let manager_response = app
                .clone()
                .oneshot(
                    Request::builder()
                        .uri(path)
                        .header("x-yardfolio-local-reviewer", "manager")
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(manager_response.status(), StatusCode::OK, "{path}");
        }
    }

    #[test]
    fn crew_assignment_managers_can_access_property_assignment_routes() {
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::POST,
            "/properties/property_1001/crew-assignments"
        ));
        assert!(is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            "/properties/property_1001/crew-assignments"
        ));
        assert!(is_authorized(
            &principal(AccessRole::SupportAdmin),
            &Method::GET,
            "/crews/crew_1001/property-assignments/active"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::POST,
            "/properties/property_1001/crew-assignments"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyManager),
            &Method::GET,
            "/crews/crew_1001/property-assignments/active"
        ));
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            "/crews"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::GET,
            "/crews"
        ));
    }

    #[test]
    fn customer_account_detail_routes_are_protected_and_manager_scoped() {
        for path in [
            "/customer-accounts/acct_1001",
            "/customer-accounts/acct_1001/properties",
        ] {
            assert!(is_protected_api_path(path));
            assert!(is_authorized(
                &principal(AccessRole::Manager),
                &Method::GET,
                path
            ));
            assert!(!is_authorized(
                &principal(AccessRole::CrewMember),
                &Method::GET,
                path
            ));
        }
        assert!(is_authorized(
            &principal(AccessRole::Manager),
            &Method::DELETE,
            "/customer-accounts/acct_1001"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::CrewMember),
            &Method::DELETE,
            "/customer-accounts/acct_1001"
        ));
    }

    #[test]
    fn service_mobilization_routes_require_provider_owner_or_manager_role() {
        for (method, path) in [
            (
                Method::GET,
                "/provider-relationships/activation-1/service-release",
            ),
            (
                Method::POST,
                "/provider-relationships/activation-1/service-release",
            ),
            (
                Method::POST,
                "/provider-service-releases/release-1/customer-status",
            ),
        ] {
            assert!(is_protected_api_path(path));
            assert!(is_authorized(
                &principal(AccessRole::OrganizationOwner),
                &method,
                path
            ));
            assert!(is_authorized(
                &principal(AccessRole::Manager),
                &method,
                path
            ));
            assert!(!is_authorized(
                &principal(AccessRole::CrewLead),
                &method,
                path
            ));
            assert!(!is_authorized(
                &principal(AccessRole::SupportAdmin),
                &method,
                path
            ));
        }
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::DELETE,
            "/provider-relationships/activation-1/service-release"
        ));
    }

    #[test]
    fn customer_visit_routes_separate_customer_and_provider_roles() {
        let customer_path = "/customer-portal/visits/customer_visit_1/messages";
        for method in [Method::GET, Method::POST] {
            assert!(is_protected_api_path(customer_path));
            assert!(is_authorized(
                &principal(AccessRole::PropertyOwner),
                &method,
                customer_path
            ));
        }
        let proof_path = "/customer-portal/visits/customer_visit_1/proof";
        assert!(is_protected_api_path(proof_path));
        assert!(is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::GET,
            proof_path
        ));
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::POST,
            proof_path
        ));

        let recommendation_list_path = "/customer-portal/visits/customer_visit_1/recommendations";
        let recommendation_detail_path =
            "/customer-portal/visits/customer_visit_1/recommendations/customer_recommendation_1";
        for role in [AccessRole::PropertyOwner, AccessRole::PropertyManager] {
            assert!(is_authorized(
                &principal(role.clone()),
                &Method::GET,
                recommendation_list_path
            ));
            for method in [Method::GET, Method::POST] {
                assert!(is_authorized(
                    &principal(role.clone()),
                    &method,
                    recommendation_detail_path
                ));
            }
        }
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::POST,
            recommendation_list_path
        ));
        let mut unverified = principal(AccessRole::PropertyOwner);
        unverified.verified_email = None;
        assert!(!is_authorized(
            &unverified,
            &Method::GET,
            recommendation_detail_path
        ));

        for (method, path) in [
            (Method::GET, "/provider-customer-visit-threads"),
            (
                Method::GET,
                "/provider-customer-visit-threads/customer_visit_1",
            ),
            (
                Method::POST,
                "/provider-customer-visit-threads/customer_visit_1/responses",
            ),
        ] {
            assert!(is_protected_api_path(path));
            assert!(is_authorized(
                &principal(AccessRole::OrganizationOwner),
                &method,
                path
            ));
            assert!(is_authorized(
                &principal(AccessRole::Manager),
                &method,
                path
            ));
            assert!(!is_authorized(
                &principal(AccessRole::CrewLead),
                &method,
                path
            ));
            assert!(!is_authorized(
                &principal(AccessRole::PropertyOwner),
                &method,
                path
            ));
        }
    }

    #[test]
    fn verified_users_can_access_only_supported_owner_self_service_operations() {
        let owner = AuthPrincipal {
            subject: "owner-user".to_string(),
            username: "owner@example.com".to_string(),
            verified_email: Some("owner@example.com".to_string()),
            claim_roles: vec![],
            roles: vec![],
        };
        for (method, path) in [
            (Method::GET, "/me/access"),
            (Method::GET, "/customer-portal/visits"),
            (Method::GET, "/customer-property-manager-invitations"),
            (
                Method::POST,
                "/customer-property-manager-invitations/invitation-1/accept",
            ),
            (Method::GET, "/owner-workspace"),
            (Method::PUT, "/owner-workspace"),
            (Method::GET, "/owner-properties"),
            (Method::POST, "/owner-properties"),
            (Method::POST, "/owner-properties/address-validation"),
            (Method::GET, "/owner-properties/property-1/aerial-reference"),
            (Method::GET, "/owner-properties/property-1"),
            (Method::GET, "/owner-properties/property-1/yard-brief"),
            (Method::PUT, "/owner-properties/property-1/yard-brief"),
            (Method::GET, "/owner-properties/property-1/intake-media"),
            (Method::POST, "/owner-properties/property-1/intake-media"),
            (
                Method::POST,
                "/owner-properties/property-1/intake-media/media-1/complete",
            ),
            (
                Method::DELETE,
                "/owner-properties/property-1/intake-media/media-1",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-invitations",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-connection-progress",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-disclosure-receipts",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-assessments",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-assessments/assessment-1/window-decision",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-assessments/assessment-1/messages",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-assessments/assessment-1/messages",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/initial-service-proposals",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/initial-service-proposals/proposal-1",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/initial-service-proposals/proposal-1/decision",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/initial-service-proposals/proposal-1/messages",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/initial-service-proposals/proposal-1/messages",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/initial-service-proposals/proposal-1/activation",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/initial-service-proposals/proposal-1/activation",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-relationships/activation-1/first-visit",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-relationships/activation-1/first-visit/decision",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-relationships/activation-1/manager-invitations",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-relationships/activation-1/manager-invitations",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-relationships/activation-1/manager-invitations/invitation-1/revoke",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-invitations",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-invitations/invitation-1",
            ),
            (
                Method::GET,
                "/owner-properties/property-1/provider-invitations/invitation-1/disclosure-review",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-invitations/invitation-1/disclosure-grants",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-disclosure-grants/grant-1/revoke",
            ),
            (
                Method::POST,
                "/owner-properties/property-1/provider-invitations/invitation-1/revoke",
            ),
            (Method::POST, "/provider-invitations/opt-out"),
            (Method::POST, "/provider-invitations/report"),
            (Method::POST, "/provider-invitations/verify-recipient"),
            (Method::POST, "/provider-invitations/organization-options"),
            (Method::POST, "/provider-invitations/organization-claims"),
            (Method::POST, "/provider-invitations/inbox"),
            (Method::POST, "/provider-invitations/progress"),
            (Method::POST, "/provider-opportunity-responses"),
            (Method::POST, "/provider-disclosures/access"),
            (Method::POST, "/provider-assessments"),
            (
                Method::POST,
                "/provider-assessments/assessment-1/transitions",
            ),
            (Method::POST, "/provider-assessments/assessment-1/messages"),
            (
                Method::POST,
                "/provider-relationships/activation-1/first-visit/status",
            ),
            (
                Method::POST,
                "/provider-relationships/activation-1/first-visit/proposal",
            ),
            (
                Method::POST,
                "/provider-assessments/assessment-1/private-notes",
            ),
            (
                Method::POST,
                "/provider-assessments/assessment-1/initial-service-proposals",
            ),
            (
                Method::POST,
                "/provider-assessments/assessment-1/initial-service-proposal-responses",
            ),
            (
                Method::POST,
                "/provider-invitation-organization-claims/claim-1/bootstrap",
            ),
            (
                Method::POST,
                "/provider-invitation-organization-claims/claim-1/appeals",
            ),
            (
                Method::POST,
                "/provider-invitation-organization-claims/claim-1/response-capabilities",
            ),
        ] {
            assert!(is_protected_api_path(path));
            assert!(is_authorized(&owner, &method, path));
        }
        assert!(!is_authorized(
            &owner,
            &Method::DELETE,
            "/owner-properties/property-1"
        ));

        let unverified = AuthPrincipal {
            verified_email: None,
            ..owner
        };
        assert!(!is_authorized(
            &unverified,
            &Method::GET,
            "/owner-workspace"
        ));
        assert!(!is_authorized(
            &unverified,
            &Method::POST,
            "/owner-properties/address-validation"
        ));
        assert!(!is_authorized(
            &unverified,
            &Method::GET,
            "/owner-properties/property-1/aerial-reference"
        ));
        assert!(!is_authorized(
            &unverified,
            &Method::GET,
            "/customer-portal/visits"
        ));
        assert!(!is_authorized(
            &unverified,
            &Method::GET,
            "/customer-property-manager-invitations"
        ));
    }

    #[test]
    fn shared_bid_reads_and_decisions_are_public_token_operations() {
        assert!(is_public_path("/shared-bids/token-1", &Method::GET));
        assert!(is_public_path(
            "/shared-bids/token-1/decision",
            &Method::POST
        ));
    }

    #[test]
    fn provider_invitation_preview_is_a_public_body_token_operation() {
        assert!(is_public_path(
            "/provider-invitations/preview",
            &Method::POST
        ));
        assert!(!is_public_path(
            "/provider-invitations/preview",
            &Method::GET
        ));
        assert!(is_protected_api_path("/provider-invitations/opt-out"));
        assert!(is_protected_api_path("/provider-invitations/report"));
        assert!(is_protected_api_path(
            "/provider-invitations/verify-recipient"
        ));
        assert!(is_protected_api_path(
            "/provider-invitations/organization-options"
        ));
        assert!(is_protected_api_path(
            "/provider-invitations/organization-claims"
        ));
        assert!(is_protected_api_path(
            "/provider-invitation-organization-claims/claim-1/bootstrap"
        ));
    }

    #[test]
    fn provider_claim_review_routes_are_support_admin_only() {
        let support = principal(AccessRole::SupportAdmin);
        let owner = principal(AccessRole::OrganizationOwner);
        for (method, path) in [
            (Method::GET, "/provider-organization-claim-reviews"),
            (Method::GET, "/provider-organization-claim-review-metrics"),
            (
                Method::POST,
                "/provider-organization-claim-reviews/claim-1/decisions",
            ),
        ] {
            assert!(is_protected_api_path(path));
            assert!(is_authorized(&support, &method, path));
            assert!(!is_authorized(&owner, &method, path));
        }
    }

    #[test]
    fn marketing_submission_is_public_but_inbox_is_support_admin_only() {
        assert!(is_protected_api_path("/marketing-leads"));
        assert!(is_public_path("/marketing-leads", &Method::POST));
        assert!(!is_public_path("/marketing-leads", &Method::GET));
        assert!(is_authorized(
            &principal(AccessRole::SupportAdmin),
            &Method::GET,
            "/marketing-leads"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::OrganizationOwner),
            &Method::GET,
            "/marketing-leads"
        ));
        assert!(is_authorized(
            &principal(AccessRole::SupportAdmin),
            &Method::PUT,
            "/marketing-leads/lead_1"
        ));
        assert!(is_protected_api_path("/marketing-dashboard"));
        assert!(is_authorized(
            &principal(AccessRole::SupportAdmin),
            &Method::GET,
            "/marketing-dashboard"
        ));
        assert!(!is_authorized(
            &principal(AccessRole::Manager),
            &Method::GET,
            "/marketing-dashboard"
        ));
    }

    #[test]
    fn customer_role_cannot_read_unscoped_job_routes() {
        assert!(!is_authorized(
            &principal(AccessRole::PropertyOwner),
            &Method::GET,
            "/jobs"
        ));
    }

    #[tokio::test]
    async fn protected_api_rejects_a_missing_bearer_token() {
        let app = Router::new().route("/jobs", get(|| async { "ok" })).layer(
            middleware::from_fn_with_state(AuthService::rejecting(), require_api_auth),
        );

        let response = app
            .oneshot(Request::builder().uri("/jobs").body(Body::empty()).unwrap())
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
        assert_eq!(
            response
                .headers()
                .get("www-authenticate")
                .and_then(|value| value.to_str().ok()),
            Some(format!("Bearer realm=\"{APP_DISPLAY_NAME}\"").as_str())
        );
    }

    #[tokio::test]
    async fn owner_self_service_rejects_a_missing_bearer_token() {
        let app = Router::new()
            .route("/owner-workspace", get(|| async { "ok" }))
            .layer(middleware::from_fn_with_state(
                AuthService::rejecting(),
                require_api_auth,
            ));

        let response = app
            .oneshot(
                Request::builder()
                    .uri("/owner-workspace")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn frontend_routes_remain_public_for_the_sign_in_screen() {
        let app = Router::new().route("/", get(|| async { "sign in" })).layer(
            middleware::from_fn_with_state(AuthService::rejecting(), require_api_auth),
        );

        let response = app
            .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
    }
}
