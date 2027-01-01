//! Tiny in-memory response cache for the near-static catalog endpoints.
//!
//! Solves the catalog N+1 round-trip problem: `/api/catalog`, `/api/majors`
//! and `/api/subjects` change only when content is imported, so the serialized
//! JSON body and its ETag are cached in memory for a short TTL. Clients get
//! `ETag` + `Cache-Control` and conditional requests receive `304 Not Modified`.

use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

const CACHE_CONTROL_VALUE: &str = "public, max-age=300, stale-while-revalidate=600";

struct Entry {
    body: Arc<str>,
    etag: Arc<str>,
    expires_at: Instant,
}

pub struct ResponseCache {
    ttl: Duration,
    entries: RwLock<HashMap<String, Entry>>,
}

impl ResponseCache {
    pub fn new(ttl: Duration) -> Self {
        Self {
            ttl,
            entries: RwLock::new(HashMap::new()),
        }
    }

    /// Returns a fresh cached response, or `None` when the entry is missing or stale.
    pub fn cached(&self, key: &str, request_headers: &HeaderMap) -> Option<Response> {
        let (body, etag) = {
            let guard = self.entries.read().ok()?;
            let entry = guard.get(key)?;
            if entry.expires_at <= Instant::now() {
                return None;
            }
            (entry.body.clone(), entry.etag.clone())
        };
        Some(build_response(&body, &etag, request_headers))
    }

    /// Serializes `value`, stores it under `key`, and returns the HTTP response.
    pub fn store(&self, key: &str, request_headers: &HeaderMap, value: &Value) -> Response {
        let body: Arc<str> =
            Arc::from(serde_json::to_string(value).unwrap_or_else(|_| "{}".to_string()));
        let etag: Arc<str> = Arc::from(compute_etag(&body));
        if let Ok(mut guard) = self.entries.write() {
            guard.insert(
                key.to_string(),
                Entry {
                    body: body.clone(),
                    etag: etag.clone(),
                    expires_at: Instant::now() + self.ttl,
                },
            );
        }
        build_response(&body, &etag, request_headers)
    }

    /// Drops every entry; called after a content import so the next request
    /// sees fresh catalog data.
    pub fn invalidate_all(&self) {
        if let Ok(mut guard) = self.entries.write() {
            guard.clear();
        }
    }

    pub fn cleanup(&self) {
        if let Ok(mut guard) = self.entries.write() {
            let now = Instant::now();
            guard.retain(|_, entry| entry.expires_at > now);
        }
    }
}

/// Builds a JSON response with ETag/Cache-Control without touching the cache.
pub fn uncached_json_response(value: &Value, request_headers: &HeaderMap) -> Response {
    let body: Arc<str> =
        Arc::from(serde_json::to_string(value).unwrap_or_else(|_| "{}".to_string()));
    let etag: Arc<str> = Arc::from(compute_etag(&body));
    build_response(&body, &etag, request_headers)
}

fn compute_etag(body: &str) -> String {
    let digest = Sha256::digest(body.as_bytes());
    format!("\"{}\"", &hex::encode(digest)[..16])
}

fn etag_matches(headers: &HeaderMap, etag: &str) -> bool {
    headers
        .get(header::IF_NONE_MATCH)
        .and_then(|value| value.to_str().ok())
        .map(|value| {
            value.split(',').any(|candidate| {
                let candidate = candidate.trim();
                candidate == "*" || candidate == etag || candidate.strip_prefix("W/") == Some(etag)
            })
        })
        .unwrap_or(false)
}

fn build_response(body: &Arc<str>, etag: &Arc<str>, request_headers: &HeaderMap) -> Response {
    let etag_value =
        HeaderValue::from_str(etag).unwrap_or_else(|_| HeaderValue::from_static("\"0\""));
    let cache_control = HeaderValue::from_static(CACHE_CONTROL_VALUE);

    if etag_matches(request_headers, etag) {
        let mut response = StatusCode::NOT_MODIFIED.into_response();
        let headers = response.headers_mut();
        headers.insert(header::ETAG, etag_value);
        headers.insert(header::CACHE_CONTROL, cache_control);
        return response;
    }

    let mut response = (
        [(
            header::CONTENT_TYPE,
            HeaderValue::from_static("application/json"),
        )],
        body.to_string(),
    )
        .into_response();
    let headers = response.headers_mut();
    headers.insert(header::ETAG, etag_value);
    headers.insert(header::CACHE_CONTROL, cache_control);
    response
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn stores_and_serves_etag_with_304_on_match() {
        let cache = ResponseCache::new(Duration::from_secs(60));
        let mut first = HeaderMap::new();
        let response = cache.store("k", &first, &json!({ "ok": true }));
        assert_eq!(response.status(), StatusCode::OK);
        let etag = response
            .headers()
            .get(header::ETAG)
            .and_then(|v| v.to_str().ok())
            .unwrap()
            .to_string();
        assert_eq!(
            response
                .headers()
                .get(header::CACHE_CONTROL)
                .and_then(|v| v.to_str().ok()),
            Some(CACHE_CONTROL_VALUE)
        );

        first.insert(header::IF_NONE_MATCH, HeaderValue::from_str(&etag).unwrap());
        let cached = cache.cached("k", &first).expect("cache hit");
        assert_eq!(cached.status(), StatusCode::NOT_MODIFIED);
    }

    #[test]
    fn invalidates_and_expires_entries() {
        let cache = ResponseCache::new(Duration::from_millis(0));
        let headers = HeaderMap::new();
        let _ = cache.store("k", &headers, &json!({ "ok": true }));
        assert!(
            cache.cached("k", &headers).is_none(),
            "zero ttl expires immediately"
        );

        let cache = ResponseCache::new(Duration::from_secs(60));
        let _ = cache.store("k", &headers, &json!({ "ok": true }));
        assert!(cache.cached("k", &headers).is_some());
        cache.invalidate_all();
        assert!(cache.cached("k", &headers).is_none());
    }
}
