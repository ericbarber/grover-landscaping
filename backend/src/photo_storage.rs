use crate::PhotoUploadMetadata;
use hmac::{Hmac, Mac};
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use reqwest::{header::RANGE, StatusCode};
use sha2::{Digest, Sha256};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

type HmacSha256 = Hmac<Sha256>;
const PHOTO_METADATA_RANGE_BYTES: u64 = 512 * 1024;
const PHOTO_THUMBNAIL_SOURCE_MAX_BYTES: u64 = 20 * 1024 * 1024;
pub const PHOTO_THUMBNAIL_CONTENT_TYPE: &str = "image/jpeg";
pub const PHOTO_THUMBNAIL_MAX_DIMENSION_PX: u32 = 640;
const PHOTO_THUMBNAIL_JPEG_QUALITY: u8 = 78;

#[derive(Clone, Debug)]
pub enum PhotoStorageConfig {
    Local,
    S3(Box<S3PhotoStorageConfig>),
}

#[derive(Clone, Debug)]
pub struct S3PhotoStorageConfig {
    pub endpoint: Option<reqwest::Url>,
    pub internal_endpoint: Option<reqwest::Url>,
    pub bucket: String,
    pub region: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub session_token: Option<String>,
    pub key_prefix: String,
    pub upload_expires_seconds: u32,
    pub display_expires_seconds: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PhotoStorageTicket {
    pub upload_mode: &'static str,
    pub upload_url: String,
    pub object_key: String,
    pub thumbnail_upload_url: Option<String>,
    pub thumbnail_object_key: Option<String>,
    pub thumbnail_content_type: Option<&'static str>,
    pub thumbnail_max_dimension_px: Option<u32>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PhotoObjectDeletionResult {
    pub deleted_object_key_count: i64,
    pub failed_object_keys: Vec<String>,
}

#[derive(Clone, Debug)]
pub enum UploadedPhotoInspection {
    Extracted(PhotoUploadMetadata),
    Rejected(&'static str),
    Unavailable,
}

impl PhotoStorageConfig {
    pub fn from_env() -> Self {
        Self::try_from_env().unwrap_or(Self::Local)
    }

    pub fn try_from_env() -> Result<Self, String> {
        match std::env::var("PHOTO_STORAGE_MODE") {
            Ok(mode) if mode.eq_ignore_ascii_case("s3") => {
                let bucket = required_env("S3_PHOTO_BUCKET")?;
                let region = std::env::var("S3_PHOTO_REGION")
                    .or_else(|_| std::env::var("AWS_REGION"))
                    .unwrap_or_else(|_| "us-east-1".to_string());
                let access_key_id = required_env("AWS_ACCESS_KEY_ID")?;
                let secret_access_key = required_env("AWS_SECRET_ACCESS_KEY")?;
                let session_token = std::env::var("AWS_SESSION_TOKEN")
                    .ok()
                    .filter(|token| !token.trim().is_empty());
                let key_prefix =
                    std::env::var("S3_PHOTO_KEY_PREFIX").unwrap_or_else(|_| "photos".to_string());
                let upload_expires_seconds =
                    env_u32("S3_PHOTO_UPLOAD_EXPIRES_SECONDS").unwrap_or(900);
                let display_expires_seconds =
                    env_u32("S3_PHOTO_DISPLAY_EXPIRES_SECONDS").unwrap_or(900);

                Ok(Self::S3(Box::new(S3PhotoStorageConfig {
                    endpoint: endpoint_from_env("S3_PHOTO_ENDPOINT")?,
                    internal_endpoint: endpoint_from_env("S3_PHOTO_INTERNAL_ENDPOINT")?,
                    bucket,
                    region,
                    access_key_id,
                    secret_access_key,
                    session_token,
                    key_prefix,
                    upload_expires_seconds,
                    display_expires_seconds,
                })))
            }
            Ok(mode) if mode.eq_ignore_ascii_case("local") => Ok(Self::Local),
            Ok(mode) if mode.eq_ignore_ascii_case("local-placeholder") => Ok(Self::Local),
            Ok(mode) => Err(format!(
                "PHOTO_STORAGE_MODE must be local or s3, received {mode}"
            )),
            _ => Ok(Self::Local),
        }
    }

    pub fn upload_ticket(
        &self,
        job_id: &str,
        photo_type: &str,
        upload_nonce: u128,
        safe_file_name: &str,
        content_type: &str,
    ) -> PhotoStorageTicket {
        self.scoped_upload_ticket(
            &format!("jobs/{job_id}"),
            photo_type,
            upload_nonce,
            safe_file_name,
            content_type,
        )
    }

    #[allow(dead_code)]
    pub fn owner_intake_upload_ticket(
        &self,
        owner_user_id: &str,
        property_id: &str,
        shot_type: &str,
        upload_nonce: u128,
        safe_file_name: &str,
        content_type: &str,
    ) -> PhotoStorageTicket {
        let owner_scope = format!("{:x}", Sha256::digest(owner_user_id.as_bytes()));
        self.scoped_upload_ticket(
            &format!("owner-intake/{}/{property_id}", &owner_scope[..24]),
            shot_type,
            upload_nonce,
            safe_file_name,
            content_type,
        )
    }

    fn scoped_upload_ticket(
        &self,
        scope: &str,
        photo_type: &str,
        upload_nonce: u128,
        safe_file_name: &str,
        content_type: &str,
    ) -> PhotoStorageTicket {
        match self {
            Self::Local => {
                let object_key =
                    format!("local/{scope}/{photo_type}/{upload_nonce}_{safe_file_name}");
                PhotoStorageTicket {
                    upload_mode: "local-placeholder",
                    upload_url: format!("local://{object_key}?content_type={content_type}"),
                    object_key,
                    thumbnail_upload_url: None,
                    thumbnail_object_key: None,
                    thumbnail_content_type: None,
                    thumbnail_max_dimension_px: None,
                }
            }
            Self::S3(config) => {
                let object_key =
                    config.scoped_object_key(scope, photo_type, upload_nonce, safe_file_name);
                let thumbnail_object_key = config.scoped_thumbnail_object_key(
                    scope,
                    photo_type,
                    upload_nonce,
                    safe_file_name,
                );
                let upload_url =
                    config.presigned_url("PUT", &object_key, config.upload_expires_seconds);
                let thumbnail_upload_url = config.presigned_url(
                    "PUT",
                    &thumbnail_object_key,
                    config.upload_expires_seconds,
                );
                PhotoStorageTicket {
                    upload_mode: "s3-presigned",
                    upload_url,
                    object_key,
                    thumbnail_upload_url: Some(thumbnail_upload_url),
                    thumbnail_object_key: Some(thumbnail_object_key),
                    thumbnail_content_type: Some(PHOTO_THUMBNAIL_CONTENT_TYPE),
                    thumbnail_max_dimension_px: Some(PHOTO_THUMBNAIL_MAX_DIMENSION_PX),
                }
            }
        }
    }

    pub fn display_url(&self, upload_mode: &str, object_key: &str) -> String {
        self.display_url_for_seconds(upload_mode, object_key, u32::MAX)
    }

    #[allow(dead_code)]
    pub fn display_authorization_seconds(&self, maximum_expires_seconds: u32) -> u32 {
        let configured = match self {
            Self::Local => 900,
            Self::S3(config) => config.display_expires_seconds,
        };
        configured.min(maximum_expires_seconds.max(1))
    }

    pub fn display_url_for_seconds(
        &self,
        upload_mode: &str,
        object_key: &str,
        maximum_expires_seconds: u32,
    ) -> String {
        if upload_mode == "s3-presigned" {
            if let Self::S3(config) = self {
                return config.presigned_url(
                    "GET",
                    object_key,
                    config
                        .display_expires_seconds
                        .min(maximum_expires_seconds.max(1)),
                );
            }
        }

        format!("local://{object_key}")
    }

    pub fn thumbnail_url(
        &self,
        upload_mode: &str,
        thumbnail_object_key: Option<&str>,
    ) -> Option<String> {
        self.thumbnail_url_for_seconds(upload_mode, thumbnail_object_key, u32::MAX)
    }

    pub fn thumbnail_url_for_seconds(
        &self,
        upload_mode: &str,
        thumbnail_object_key: Option<&str>,
        maximum_expires_seconds: u32,
    ) -> Option<String> {
        let thumbnail_object_key = thumbnail_object_key?;
        if upload_mode == "s3-presigned" {
            if let Self::S3(config) = self {
                return Some(
                    config.presigned_url(
                        "GET",
                        thumbnail_object_key,
                        config
                            .display_expires_seconds
                            .min(maximum_expires_seconds.max(1)),
                    ),
                );
            }
        }

        Some(format!("local://{thumbnail_object_key}"))
    }

    pub async fn uploaded_photo_inspection(
        &self,
        upload_mode: &str,
        object_key: &str,
    ) -> UploadedPhotoInspection {
        if normalized_upload_mode(upload_mode) != "s3-presigned" {
            return UploadedPhotoInspection::Unavailable;
        }

        let Self::S3(config) = self else {
            return UploadedPhotoInspection::Unavailable;
        };

        config
            .uploaded_photo_inspection(object_key)
            .await
            .unwrap_or(UploadedPhotoInspection::Unavailable)
    }

    pub async fn generate_uploaded_thumbnail(
        &self,
        upload_mode: &str,
        object_key: &str,
        thumbnail_object_key: &str,
    ) -> bool {
        if normalized_upload_mode(upload_mode) != "s3-presigned" {
            return false;
        }

        let Self::S3(config) = self else {
            return false;
        };

        config
            .generate_uploaded_thumbnail(object_key, thumbnail_object_key)
            .await
            .unwrap_or(false)
    }

    pub async fn delete_objects(&self, object_keys: &[String]) -> PhotoObjectDeletionResult {
        if object_keys.is_empty() {
            return PhotoObjectDeletionResult::default();
        }

        match self {
            Self::Local => PhotoObjectDeletionResult {
                deleted_object_key_count: object_keys.len() as i64,
                failed_object_keys: Vec::new(),
            },
            Self::S3(config) => config
                .delete_objects(object_keys)
                .await
                .unwrap_or_else(|_| PhotoObjectDeletionResult {
                    deleted_object_key_count: 0,
                    failed_object_keys: object_keys.to_vec(),
                }),
        }
    }
}

impl S3PhotoStorageConfig {
    fn scoped_object_key(
        &self,
        scope: &str,
        photo_type: &str,
        upload_nonce: u128,
        safe_file_name: &str,
    ) -> String {
        let prefix = self.key_prefix.trim_matches('/');
        if prefix.is_empty() {
            format!("{scope}/{photo_type}/{upload_nonce}_{safe_file_name}")
        } else {
            format!("{prefix}/{scope}/{photo_type}/{upload_nonce}_{safe_file_name}")
        }
    }

    fn scoped_thumbnail_object_key(
        &self,
        scope: &str,
        photo_type: &str,
        upload_nonce: u128,
        safe_file_name: &str,
    ) -> String {
        let prefix = self.key_prefix.trim_matches('/');
        let thumbnail_file_name = thumbnail_file_name(safe_file_name);
        if prefix.is_empty() {
            format!("thumbnails/{scope}/{photo_type}/{upload_nonce}_{thumbnail_file_name}")
        } else {
            format!("{prefix}/thumbnails/{scope}/{photo_type}/{upload_nonce}_{thumbnail_file_name}")
        }
    }

    fn presigned_url(&self, method: &str, object_key: &str, expires_seconds: u32) -> String {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|duration| duration.as_secs())
            .unwrap_or(0);
        self.presigned_url_at(method, object_key, expires_seconds, now)
    }

    async fn uploaded_photo_inspection(
        &self,
        object_key: &str,
    ) -> Result<UploadedPhotoInspection, reqwest::Error> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()?;
        let head_response = client
            .head(self.server_url("HEAD", object_key, self.display_expires_seconds))
            .send()
            .await?;

        if !head_response.status().is_success() {
            return Ok(UploadedPhotoInspection::Unavailable);
        }

        let file_size_bytes = head_response.content_length().and_then(|content_length| {
            i64::try_from(content_length)
                .ok()
                .filter(|value| *value > 0)
        });
        let range_header = format!("bytes=0-{}", PHOTO_METADATA_RANGE_BYTES - 1);
        let get_response = client
            .get(self.server_url("GET", object_key, self.display_expires_seconds))
            .header(RANGE, range_header)
            .send()
            .await?;

        if !get_response.status().is_success()
            && get_response.status() != StatusCode::PARTIAL_CONTENT
        {
            return Ok(UploadedPhotoInspection::Unavailable);
        }

        let bytes = get_response.bytes().await?;
        let Some((image_width_px, image_height_px)) = image_dimensions(&bytes) else {
            return Ok(UploadedPhotoInspection::Rejected(
                "unsupported_or_invalid_image_header",
            ));
        };

        Ok(UploadedPhotoInspection::Extracted(PhotoUploadMetadata {
            file_size_bytes: file_size_bytes.or_else(|| i64::try_from(bytes.len()).ok()),
            image_width_px: Some(image_width_px),
            image_height_px: Some(image_height_px),
            metadata_source: Some("server_extracted".to_string()),
        }))
    }

    async fn generate_uploaded_thumbnail(
        &self,
        object_key: &str,
        thumbnail_object_key: &str,
    ) -> Result<bool, reqwest::Error> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .build()?;
        let head_response = client
            .head(self.server_url("HEAD", object_key, self.display_expires_seconds))
            .send()
            .await?;

        let Some(content_length) = head_response.content_length() else {
            return Ok(false);
        };
        if !head_response.status().is_success() || content_length > PHOTO_THUMBNAIL_SOURCE_MAX_BYTES
        {
            return Ok(false);
        }

        let get_response = client
            .get(self.server_url("GET", object_key, self.display_expires_seconds))
            .send()
            .await?;

        if !get_response.status().is_success() {
            return Ok(false);
        }

        let original = get_response.bytes().await?;
        if original.len() as u64 > PHOTO_THUMBNAIL_SOURCE_MAX_BYTES {
            return Ok(false);
        }
        let Some(thumbnail) = thumbnail_jpeg(&original, PHOTO_THUMBNAIL_MAX_DIMENSION_PX) else {
            return Ok(false);
        };
        let put_response = client
            .put(self.server_url("PUT", thumbnail_object_key, self.upload_expires_seconds))
            .header("content-type", PHOTO_THUMBNAIL_CONTENT_TYPE)
            .body(thumbnail)
            .send()
            .await?;

        Ok(put_response.status().is_success())
    }

    async fn delete_objects(
        &self,
        object_keys: &[String],
    ) -> Result<PhotoObjectDeletionResult, reqwest::Error> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()?;
        let mut deleted_object_key_count = 0;
        let mut failed_object_keys = Vec::new();

        for object_key in object_keys {
            let response = client
                .delete(self.server_url("DELETE", object_key, self.upload_expires_seconds))
                .send()
                .await?;
            if response.status().is_success() || response.status() == StatusCode::NOT_FOUND {
                deleted_object_key_count += 1;
            } else {
                failed_object_keys.push(object_key.clone());
            }
        }

        Ok(PhotoObjectDeletionResult {
            deleted_object_key_count,
            failed_object_keys,
        })
    }

    fn server_url(&self, method: &str, key: &str, expires: u32) -> String {
        if let Some(endpoint) = &self.internal_endpoint {
            let mut internal = self.clone();
            internal.endpoint = Some(endpoint.clone());
            return internal.presigned_url(method, key, expires);
        }
        self.presigned_url(method, key, expires)
    }

    fn presigned_url_at(
        &self,
        method: &str,
        object_key: &str,
        expires_seconds: u32,
        unix_seconds: u64,
    ) -> String {
        let date_time = aws_date_time(unix_seconds);
        let date = &date_time[..8];
        let (scheme, host, path) = match &self.endpoint {
            Some(url) => (
                url.scheme(),
                url.authority().to_string(),
                format!("{}/{}", self.bucket, object_key),
            ),
            None => (
                "https",
                s3_host(&self.bucket, &self.region),
                object_key.to_string(),
            ),
        };
        let canonical_uri = format!("/{}", uri_encode_path(&path));
        let credential_scope = format!("{date}/{}/s3/aws4_request", self.region);
        let credential = format!("{}/{}", self.access_key_id, credential_scope);
        let mut query = vec![
            (
                "X-Amz-Algorithm".to_string(),
                "AWS4-HMAC-SHA256".to_string(),
            ),
            ("X-Amz-Credential".to_string(), credential),
            ("X-Amz-Date".to_string(), date_time.clone()),
            ("X-Amz-Expires".to_string(), expires_seconds.to_string()),
            ("X-Amz-SignedHeaders".to_string(), "host".to_string()),
        ];

        if let Some(session_token) = &self.session_token {
            query.push(("X-Amz-Security-Token".to_string(), session_token.clone()));
        }

        let canonical_query = canonical_query_string(&query);
        let canonical_request = format!(
            "{method}\n{canonical_uri}\n{canonical_query}\nhost:{host}\n\nhost\nUNSIGNED-PAYLOAD"
        );
        let string_to_sign = format!(
            "AWS4-HMAC-SHA256\n{date_time}\n{credential_scope}\n{}",
            hex_sha256(canonical_request.as_bytes())
        );
        let signing_key = signing_key(&self.secret_access_key, date, &self.region);
        let signature = hex_hmac(&signing_key, string_to_sign.as_bytes());

        format!("{scheme}://{host}{canonical_uri}?{canonical_query}&X-Amz-Signature={signature}")
    }
}

fn endpoint_from_env(name: &str) -> Result<Option<reqwest::Url>, String> {
    let Ok(value) = std::env::var(name) else {
        return Ok(None);
    };
    let invalid = || format!("{name} must be an HTTP(S) origin");
    let url = reqwest::Url::parse(&value).map_err(|_| invalid())?;
    if !matches!(url.scheme(), "http" | "https")
        || url.path() != "/"
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(invalid());
    }
    Ok(Some(url))
}

fn required_env(name: &str) -> Result<String, String> {
    std::env::var(name).map_err(|_| format!("{name} is required when PHOTO_STORAGE_MODE=s3"))
}

fn env_u32(name: &str) -> Option<u32> {
    std::env::var(name)
        .ok()
        .and_then(|value| value.parse::<u32>().ok())
}

fn s3_host(bucket: &str, region: &str) -> String {
    if region == "us-east-1" {
        format!("{bucket}.s3.amazonaws.com")
    } else {
        format!("{bucket}.s3.{region}.amazonaws.com")
    }
}

fn canonical_query_string(params: &[(String, String)]) -> String {
    let mut encoded = params
        .iter()
        .map(|(key, value)| (uri_encode(key), uri_encode(value)))
        .collect::<Vec<_>>();
    encoded.sort();
    encoded
        .into_iter()
        .map(|(key, value)| format!("{key}={value}"))
        .collect::<Vec<_>>()
        .join("&")
}

fn signing_key(secret_access_key: &str, date: &str, region: &str) -> Vec<u8> {
    let date_key = hmac_sha256(
        format!("AWS4{secret_access_key}").as_bytes(),
        date.as_bytes(),
    );
    let region_key = hmac_sha256(&date_key, region.as_bytes());
    let service_key = hmac_sha256(&region_key, b"s3");
    hmac_sha256(&service_key, b"aws4_request")
}

fn hmac_sha256(key: &[u8], message: &[u8]) -> Vec<u8> {
    let mut mac = HmacSha256::new_from_slice(key).expect("HMAC accepts any key length");
    mac.update(message);
    mac.finalize().into_bytes().to_vec()
}

fn hex_hmac(key: &[u8], message: &[u8]) -> String {
    hex(&hmac_sha256(key, message))
}

fn hex_sha256(message: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(message);
    hex(&hasher.finalize())
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn uri_encode_path(path: &str) -> String {
    path.split('/')
        .map(uri_encode)
        .collect::<Vec<_>>()
        .join("/")
}

fn thumbnail_file_name(safe_file_name: &str) -> String {
    let stem = safe_file_name
        .rsplit_once('.')
        .map(|(stem, _)| stem)
        .filter(|stem| !stem.is_empty())
        .unwrap_or(safe_file_name);
    format!("{stem}.jpg")
}

fn thumbnail_jpeg(bytes: &[u8], max_dimension_px: u32) -> Option<Vec<u8>> {
    if max_dimension_px == 0 {
        return None;
    }

    let image = image::load_from_memory(bytes).ok()?;
    let resized = image.resize(max_dimension_px, max_dimension_px, FilterType::Triangle);
    let mut thumbnail = Vec::new();
    JpegEncoder::new_with_quality(&mut thumbnail, PHOTO_THUMBNAIL_JPEG_QUALITY)
        .encode_image(&resized)
        .ok()?;

    Some(thumbnail)
}

fn uri_encode(value: &str) -> String {
    value
        .bytes()
        .flat_map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                vec![byte as char]
            }
            _ => format!("%{byte:02X}").chars().collect(),
        })
        .collect()
}

fn aws_date_time(unix_seconds: u64) -> String {
    let days = (unix_seconds / 86_400) as i64;
    let seconds_of_day = unix_seconds % 86_400;
    let (year, month, day) = civil_from_days(days);
    let hour = seconds_of_day / 3_600;
    let minute = (seconds_of_day % 3_600) / 60;
    let second = seconds_of_day % 60;

    format!("{year:04}{month:02}{day:02}T{hour:02}{minute:02}{second:02}Z")
}

fn civil_from_days(days_since_epoch: i64) -> (i32, u32, u32) {
    let z = days_since_epoch + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    (year as i32, m as u32, d as u32)
}

pub fn normalized_upload_mode(upload_mode: &str) -> &'static str {
    if upload_mode == "s3-presigned" {
        "s3-presigned"
    } else {
        "local-placeholder"
    }
}

fn image_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    png_dimensions(bytes)
        .or_else(|| gif_dimensions(bytes))
        .or_else(|| jpeg_dimensions(bytes))
        .or_else(|| webp_dimensions(bytes))
}

fn png_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    if bytes.len() < 24 || &bytes[..8] != b"\x89PNG\r\n\x1a\n" || bytes.get(12..16) != Some(b"IHDR")
    {
        return None;
    }

    dimensions_from_u32(read_be_u32(bytes, 16)?, read_be_u32(bytes, 20)?)
}

fn gif_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    if bytes.len() < 10 || !(bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a")) {
        return None;
    }

    dimensions_from_u32(
        u16::from_le_bytes([bytes[6], bytes[7]]) as u32,
        u16::from_le_bytes([bytes[8], bytes[9]]) as u32,
    )
}

fn jpeg_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    if bytes.len() < 4 || bytes[0] != 0xff || bytes[1] != 0xd8 {
        return None;
    }

    let mut index = 2;
    while index + 3 < bytes.len() {
        while index < bytes.len() && bytes[index] != 0xff {
            index += 1;
        }
        while index < bytes.len() && bytes[index] == 0xff {
            index += 1;
        }
        if index >= bytes.len() {
            return None;
        }

        let marker = bytes[index];
        index += 1;

        if marker == 0xd9 || marker == 0xda {
            return None;
        }
        if marker == 0xd8 || (0xd0..=0xd7).contains(&marker) {
            continue;
        }
        if index + 2 > bytes.len() {
            return None;
        }

        let segment_length = read_be_u16(bytes, index)? as usize;
        if segment_length < 2 || index + segment_length > bytes.len() {
            return None;
        }

        if is_jpeg_start_of_frame(marker) && segment_length >= 7 {
            let height = read_be_u16(bytes, index + 3)? as u32;
            let width = read_be_u16(bytes, index + 5)? as u32;
            return dimensions_from_u32(width, height);
        }

        index += segment_length;
    }

    None
}

fn is_jpeg_start_of_frame(marker: u8) -> bool {
    matches!(
        marker,
        0xc0 | 0xc1 | 0xc2 | 0xc3 | 0xc5 | 0xc6 | 0xc7 | 0xc9 | 0xca | 0xcb | 0xcd | 0xce | 0xcf
    )
}

fn webp_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    if bytes.len() < 16 || bytes.get(0..4) != Some(b"RIFF") || bytes.get(8..12) != Some(b"WEBP") {
        return None;
    }

    match bytes.get(12..16)? {
        b"VP8X" => webp_extended_dimensions(bytes),
        b"VP8L" => webp_lossless_dimensions(bytes),
        b"VP8 " => webp_lossy_dimensions(bytes),
        _ => None,
    }
}

fn webp_extended_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    dimensions_from_u32(1 + read_le_u24(bytes, 24)?, 1 + read_le_u24(bytes, 27)?)
}

fn webp_lossless_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    if *bytes.get(20)? != 0x2f {
        return None;
    }

    let byte_0 = *bytes.get(21)? as u32;
    let byte_1 = *bytes.get(22)? as u32;
    let byte_2 = *bytes.get(23)? as u32;
    let byte_3 = *bytes.get(24)? as u32;
    let width = 1 + byte_0 + ((byte_1 & 0x3f) << 8);
    let height = 1 + (byte_1 >> 6) + (byte_2 << 2) + ((byte_3 & 0x0f) << 10);

    dimensions_from_u32(width, height)
}

fn webp_lossy_dimensions(bytes: &[u8]) -> Option<(i32, i32)> {
    if bytes.get(23..26) != Some([0x9d, 0x01, 0x2a].as_slice()) {
        return None;
    }

    dimensions_from_u32(
        (read_le_u16(bytes, 26)? & 0x3fff) as u32,
        (read_le_u16(bytes, 28)? & 0x3fff) as u32,
    )
}

fn dimensions_from_u32(width: u32, height: u32) -> Option<(i32, i32)> {
    Some((
        i32::try_from(width).ok().filter(|value| *value > 0)?,
        i32::try_from(height).ok().filter(|value| *value > 0)?,
    ))
}

fn read_le_u16(bytes: &[u8], index: usize) -> Option<u16> {
    Some(u16::from_le_bytes([
        *bytes.get(index)?,
        *bytes.get(index + 1)?,
    ]))
}

fn read_le_u24(bytes: &[u8], index: usize) -> Option<u32> {
    Some(
        *bytes.get(index)? as u32
            | ((*bytes.get(index + 1)? as u32) << 8)
            | ((*bytes.get(index + 2)? as u32) << 16),
    )
}

fn read_be_u16(bytes: &[u8], index: usize) -> Option<u16> {
    Some(u16::from_be_bytes([
        *bytes.get(index)?,
        *bytes.get(index + 1)?,
    ]))
}

fn read_be_u32(bytes: &[u8], index: usize) -> Option<u32> {
    Some(u32::from_be_bytes([
        *bytes.get(index)?,
        *bytes.get(index + 1)?,
        *bytes.get(index + 2)?,
        *bytes.get(index + 3)?,
    ]))
}

#[cfg(test)]
mod tests {
    use super::{
        aws_date_time, canonical_query_string, image_dimensions, thumbnail_jpeg, uri_encode,
        PhotoStorageConfig, S3PhotoStorageConfig,
    };
    use image::{DynamicImage, ImageFormat, RgbImage};
    use std::io::Cursor;

    #[test]
    fn local_storage_ticket_matches_existing_placeholder_shape() {
        let ticket = PhotoStorageConfig::Local.upload_ticket(
            "job_1001",
            "before",
            123,
            "front-yard.jpg",
            "image/jpeg",
        );

        assert_eq!(ticket.upload_mode, "local-placeholder");
        assert_eq!(
            ticket.object_key,
            "local/jobs/job_1001/before/123_front-yard.jpg"
        );
        assert_eq!(
            ticket.upload_url,
            "local://local/jobs/job_1001/before/123_front-yard.jpg?content_type=image/jpeg"
        );
        assert_eq!(ticket.thumbnail_upload_url, None);
        assert_eq!(ticket.thumbnail_object_key, None);
        assert_eq!(ticket.thumbnail_content_type, None);
        assert_eq!(ticket.thumbnail_max_dimension_px, None);
    }

    #[test]
    fn owner_intake_ticket_uses_a_private_non_job_scope() {
        let ticket = PhotoStorageConfig::Local.owner_intake_upload_ticket(
            "cognito|private-owner",
            "owner_property_1",
            "front_yard",
            456,
            "front-yard.jpg",
            "image/jpeg",
        );

        assert!(ticket.object_key.starts_with("local/owner-intake/"));
        assert!(ticket.object_key.contains("/owner_property_1/front_yard/"));
        assert!(!ticket.object_key.contains("cognito|private-owner"));
        assert!(!ticket.object_key.contains("/jobs/"));
    }

    #[test]
    fn s3_storage_ticket_returns_presigned_put_url() {
        let config = PhotoStorageConfig::S3(Box::new(S3PhotoStorageConfig {
            endpoint: None,
            internal_endpoint: None,
            bucket: "yardfolio-dev-photos".to_string(),
            region: "us-west-2".to_string(),
            access_key_id: "AKIDEXAMPLE".to_string(),
            secret_access_key: "secret".to_string(),
            session_token: None,
            key_prefix: "evidence".to_string(),
            upload_expires_seconds: 600,
            display_expires_seconds: 300,
        }));

        let ticket = config.upload_ticket("job_1001", "after", 99, "after.jpg", "image/jpeg");

        assert_eq!(ticket.upload_mode, "s3-presigned");
        assert_eq!(
            ticket.object_key,
            "evidence/jobs/job_1001/after/99_after.jpg"
        );
        assert_eq!(
            ticket.thumbnail_object_key.as_deref(),
            Some("evidence/thumbnails/jobs/job_1001/after/99_after.jpg")
        );
        assert_eq!(ticket.thumbnail_content_type, Some("image/jpeg"));
        assert_eq!(ticket.thumbnail_max_dimension_px, Some(640));
        assert!(ticket.upload_url.starts_with(
            "https://yardfolio-dev-photos.s3.us-west-2.amazonaws.com/evidence/jobs/job_1001/after/99_after.jpg?"
        ));
        assert!(ticket
            .thumbnail_upload_url
            .as_deref()
            .unwrap_or("")
            .starts_with(
                "https://yardfolio-dev-photos.s3.us-west-2.amazonaws.com/evidence/thumbnails/jobs/job_1001/after/99_after.jpg?"
            ));
        assert!(ticket
            .upload_url
            .contains("X-Amz-Algorithm=AWS4-HMAC-SHA256"));
        assert!(ticket.upload_url.contains("X-Amz-SignedHeaders=host"));
    }

    #[test]
    fn s3_display_url_is_presigned_for_s3_rows_only() {
        let config = PhotoStorageConfig::S3(Box::new(S3PhotoStorageConfig {
            endpoint: None,
            internal_endpoint: None,
            bucket: "yardfolio-dev-photos".to_string(),
            region: "us-east-1".to_string(),
            access_key_id: "AKIDEXAMPLE".to_string(),
            secret_access_key: "secret".to_string(),
            session_token: Some("session/token".to_string()),
            key_prefix: "photos".to_string(),
            upload_expires_seconds: 600,
            display_expires_seconds: 120,
        }));

        let display_url = config.display_url("s3-presigned", "photos/jobs/job_1001/before/a.jpg");
        assert!(display_url.starts_with(
            "https://yardfolio-dev-photos.s3.amazonaws.com/photos/jobs/job_1001/before/a.jpg?"
        ));
        assert!(display_url.contains("X-Amz-Expires=120"));
        assert!(display_url.contains("X-Amz-Security-Token=session%2Ftoken"));
        assert_eq!(
            config.display_url("local-placeholder", "local/jobs/job_1001/before/a.jpg"),
            "local://local/jobs/job_1001/before/a.jpg"
        );

        let thumbnail_url = config.thumbnail_url(
            "s3-presigned",
            Some("photos/thumbnails/jobs/job_1001/before/a.jpg"),
        );
        assert!(thumbnail_url
            .as_deref()
            .unwrap_or("")
            .starts_with(
                "https://yardfolio-dev-photos.s3.amazonaws.com/photos/thumbnails/jobs/job_1001/before/a.jpg?"
            ));
    }

    #[tokio::test]
    async fn local_object_deletion_treats_placeholders_as_deleted() {
        let object_keys = vec![
            "local/jobs/job_1001/before/a.jpg".to_string(),
            "local/jobs/job_1001/after/b.jpg".to_string(),
        ];

        let result = PhotoStorageConfig::Local.delete_objects(&object_keys).await;

        assert_eq!(result.deleted_object_key_count, 2);
        assert!(result.failed_object_keys.is_empty());
    }

    #[test]
    fn s3_delete_url_is_presigned_with_delete_method() {
        let config = S3PhotoStorageConfig {
            endpoint: None,
            internal_endpoint: None,
            bucket: "yardfolio-dev-photos".to_string(),
            region: "us-west-2".to_string(),
            access_key_id: "AKIDEXAMPLE".to_string(),
            secret_access_key: "secret".to_string(),
            session_token: None,
            key_prefix: "photos".to_string(),
            upload_expires_seconds: 600,
            display_expires_seconds: 120,
        };

        let delete_url =
            config.presigned_url_at("DELETE", "photos/jobs/job_1001/before/a.jpg", 600, 0);
        let get_url = config.presigned_url_at("GET", "photos/jobs/job_1001/before/a.jpg", 600, 0);

        assert!(delete_url.starts_with(
            "https://yardfolio-dev-photos.s3.us-west-2.amazonaws.com/photos/jobs/job_1001/before/a.jpg?"
        ));
        assert!(delete_url.contains("X-Amz-Expires=600"));
        assert_ne!(delete_url, get_url);
    }

    #[test]
    fn aws_date_format_uses_utc_calendar() {
        assert_eq!(aws_date_time(0), "19700101T000000Z");
        assert_eq!(aws_date_time(1_704_067_200), "20240101T000000Z");
    }

    #[test]
    fn canonical_query_sorting_percent_encodes_values() {
        let query = canonical_query_string(&[
            ("X-Amz-Security-Token".to_string(), "a/b c".to_string()),
            ("X-Amz-Date".to_string(), "20240101T000000Z".to_string()),
        ]);

        assert_eq!(
            query,
            "X-Amz-Date=20240101T000000Z&X-Amz-Security-Token=a%2Fb%20c"
        );
        assert_eq!(
            uri_encode("jobs/before photo.jpg"),
            "jobs%2Fbefore%20photo.jpg"
        );
    }

    #[test]
    fn image_dimensions_reads_png_gif_jpeg_and_webp_headers() {
        let mut png = vec![0x89, b'P', b'N', b'G', b'\r', b'\n', 0x1a, b'\n'];
        png.extend_from_slice(&[0, 0, 0, 13]);
        png.extend_from_slice(b"IHDR");
        png.extend_from_slice(&1600_u32.to_be_bytes());
        png.extend_from_slice(&900_u32.to_be_bytes());

        let mut gif = b"GIF89a".to_vec();
        gif.extend_from_slice(&1600_u16.to_le_bytes());
        gif.extend_from_slice(&900_u16.to_le_bytes());

        let jpeg = vec![
            0xff, 0xd8, 0xff, 0xc0, 0x00, 0x07, 0x08, 0x03, 0x84, 0x06, 0x40,
        ];
        let mut webp_extended = b"RIFF\x1e\0\0\0WEBPVP8X\x0a\0\0\0\0\0\0\0".to_vec();
        webp_extended.extend_from_slice(&[0x3f, 0x06, 0x00, 0x83, 0x03, 0x00]);
        let mut webp_lossless = b"RIFF\x19\0\0\0WEBPVP8L\x0d\0\0\0\x2f".to_vec();
        webp_lossless.extend_from_slice(&[0x3f, 0xc6, 0xe0, 0x00]);
        let mut webp_lossy = b"RIFF\x1e\0\0\0WEBPVP8 \x0a\0\0\0\0\0\0\x9d\x01\x2a".to_vec();
        webp_lossy.extend_from_slice(&1600_u16.to_le_bytes());
        webp_lossy.extend_from_slice(&900_u16.to_le_bytes());

        assert_eq!(image_dimensions(&png), Some((1600, 900)));
        assert_eq!(image_dimensions(&gif), Some((1600, 900)));
        assert_eq!(image_dimensions(&jpeg), Some((1600, 900)));
        assert_eq!(image_dimensions(&webp_extended), Some((1600, 900)));
        assert_eq!(image_dimensions(&webp_lossless), Some((1600, 900)));
        assert_eq!(image_dimensions(&webp_lossy), Some((1600, 900)));
    }

    #[test]
    fn image_dimensions_rejects_incomplete_headers() {
        assert_eq!(image_dimensions(b"not an image"), None);
        assert_eq!(image_dimensions(&[0xff, 0xd8, 0xff, 0xc0, 0x00]), None);
    }

    #[test]
    fn thumbnail_jpeg_resizes_to_policy_bounds() {
        let source_image = DynamicImage::ImageRgb8(
            RgbImage::from_raw(1600, 900, vec![180; 1600 * 900 * 3]).unwrap(),
        );
        let mut source = Cursor::new(Vec::new());
        source_image
            .write_to(&mut source, ImageFormat::Png)
            .expect("test source image should encode");

        let thumbnail = thumbnail_jpeg(source.get_ref(), 640).expect("thumbnail should encode");
        let thumbnail_image = image::load_from_memory(&thumbnail).expect("thumbnail should decode");

        assert_eq!(thumbnail_image.width(), 640);
        assert_eq!(thumbnail_image.height(), 360);
    }
}
