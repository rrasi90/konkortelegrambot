//! Lightweight in-process rate limiting for auth and write routes.
//!
//! Altare runs a single small backend instance behind its edge, so a
//! fixed-window counter per key (user id for authenticated writes, client IP
//! for auth) is enough protection against scripted abuse without adding a
//! dependency or an external store. Limits are intentionally generous so
//! normal practice/exam flows are never throttled.

use axum::{
    extract::{Request, State},
    http::{HeaderValue, Method, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use std::{
    collections::HashMap,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant},
};

use crate::{AppState, auth::extract_session_from_headers, common::AppError};

const MAX_BUCKETS: usize = 20_000;

struct Bucket {
    window_start: Instant,
    count: u32,
}

pub struct RateLimiter {
    limit: u32,
    window: Duration,
    buckets: Mutex<HashMap<String, Bucket>>,
    rejected: AtomicU64,
}

impl RateLimiter {
    pub fn new(limit: u32, window: Duration) -> Self {
        Self {
            limit: limit.max(1),
            window,
            buckets: Mutex::new(HashMap::new()),
            rejected: AtomicU64::new(0),
        }
    }

    /// Returns `true` when the request is allowed.
    pub fn check(&self, key: &str) -> bool {
        let now = Instant::now();
        let Ok(mut buckets) = self.buckets.lock() else {
            return true;
        };
        if !buckets.contains_key(key) && buckets.len() >= MAX_BUCKETS {
            // Never let an attacker grow the map without bound.
            return true;
        }
        let bucket = buckets.entry(key.to_string()).or_insert(Bucket {
            window_start: now,
            count: 0,
        });
        if now.duration_since(bucket.window_start) >= self.window {
            bucket.window_start = now;
            bucket.count = 0;
        }
        if bucket.count >= self.limit {
            self.rejected.fetch_add(1, Ordering::Relaxed);
            return false;
        }
        bucket.count += 1;
        true
    }

    pub fn cleanup(&self) {
        let now = Instant::now();
        if let Ok(mut buckets) = self.buckets.lock() {
            buckets.retain(|_, bucket| now.duration_since(bucket.window_start) < self.window);
        }
    }

    pub fn rejected_count(&self) -> u64 {
        self.rejected.load(Ordering::Relaxed)
    }
}

fn client_ip(req: &Request) -> String {
    for name in ["x-forwarded-for", "x-real-ip", "cf-connecting-ip"] {
        if let Some(value) = req.headers().get(name).and_then(|v| v.to_str().ok()) {
            let first = value.split(',').next().unwrap_or("").trim();
            if !first.is_empty() && first.len() <= 45 {
                return first.to_string();
            }
        }
    }
    "unknown".to_string()
}

/// Middleware applied to the API router. Read-only GET routes are untouched;
/// auth endpoints use the stricter IP bucket and all other writes use the
/// authenticated user's bucket (falling back to IP for anonymous writes).
pub async fn rate_limit_middleware(
    State(state): State<Arc<AppState>>,
    req: Request,
    next: Next,
) -> Response {
    let path = req.uri().path().to_string();
    if path == "/api/telegram/webhook" {
        return next.run(req).await;
    }
    let is_auth = path.starts_with("/api/auth/");
    let is_write = !matches!(*req.method(), Method::GET | Method::HEAD | Method::OPTIONS);
    if !is_auth && !is_write {
        return next.run(req).await;
    }

    let (limiter, key) = if is_auth {
        (&state.auth_limiter, format!("ip:{}", client_ip(&req)))
    } else {
        let key = extract_session_from_headers(req.headers(), &state.config.session_secret)
            .map(|session| format!("u:{}", session.uid))
            .unwrap_or_else(|_| format!("ip:{}", client_ip(&req)));
        (&state.write_limiter, key)
    };

    if !limiter.check(&key) {
        tracing::warn!(path = %path, rate_limited = limiter.rejected_count(), "request rate limited");
        let mut response = AppError::RateLimited.into_response();
        let headers = response.headers_mut();
        headers.insert(header::RETRY_AFTER, HeaderValue::from_static("60"));
        return response;
    }

    next.run(req).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_up_to_limit_then_rejects_and_recovers_after_window() {
        let limiter = RateLimiter::new(2, Duration::from_millis(30));
        assert!(limiter.check("u:1"));
        assert!(limiter.check("u:1"));
        assert!(!limiter.check("u:1"));
        assert!(limiter.check("u:2"), "separate buckets are independent");
        std::thread::sleep(Duration::from_millis(40));
        assert!(limiter.check("u:1"), "window resets");
    }

    #[test]
    fn cleanup_drops_stale_buckets() {
        let limiter = RateLimiter::new(1, Duration::from_millis(10));
        assert!(limiter.check("u:1"));
        std::thread::sleep(Duration::from_millis(20));
        limiter.cleanup();
        assert!(!limiter.buckets.lock().unwrap().contains_key("u:1"));
    }
}
