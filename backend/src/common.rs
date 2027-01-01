use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde_json::json;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Db(#[from] sqlx::Error),
    #[error("bad request: {0}")]
    BadRequest(String),
    #[error("unauthorized: {0}")]
    Unauthorized(String),
    #[error("forbidden: {0}")]
    Forbidden(String),
    #[error("not found: {0}")]
    NotFound(String),
    #[error("conflict: {0}")]
    Conflict(String),
    #[error("too many requests")]
    RateLimited,
    #[error("internal error: {0}")]
    Internal(String),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code, msg) = match self {
            AppError::Db(err) => {
                tracing::error!(error = %err, "database error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "db_error",
                    "خطای داخلی پایگاه داده".to_string(),
                )
            }
            AppError::BadRequest(m) => (StatusCode::BAD_REQUEST, "bad_request", m),
            AppError::Unauthorized(m) => (StatusCode::UNAUTHORIZED, "unauthorized", m),
            AppError::Forbidden(m) => (StatusCode::FORBIDDEN, "forbidden", m),
            AppError::NotFound(m) => (StatusCode::NOT_FOUND, "not_found", m),
            AppError::Conflict(m) => (StatusCode::CONFLICT, "conflict", m),
            AppError::RateLimited => (
                StatusCode::TOO_MANY_REQUESTS,
                "rate_limited",
                "تعداد درخواست‌ها بیش از حد مجاز است".to_string(),
            ),
            AppError::Internal(m) => {
                tracing::error!(error = %m, "internal error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal_error",
                    "خطای داخلی سرور".to_string(),
                )
            }
        };

        (
            status,
            Json(json!({
                "ok": false,
                "error": { "code": code, "message": msg }
            })),
        )
            .into_response()
    }
}

#[allow(dead_code)]
pub fn normalize_persian(input: &str) -> String {
    input
        .replace('\u{064A}', "\u{06CC}") // Arabic Yeh -> Persian Yeh
        .replace('\u{0643}', "\u{06A9}") // Arabic Kaf -> Persian Kaf
        .replace('\u{200C}', " ") // ZWNJ -> space
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

#[allow(dead_code)]
pub fn is_typed_answer_correct(expected: &str, submitted: &str) -> bool {
    let a = normalize_persian(expected);
    let b = normalize_persian(submitted);
    !a.is_empty() && a == b
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn typed_answer_rejects_partial_substring() {
        assert!(!is_typed_answer_correct("مدیریت علمی", "مدیریت"));
        assert!(is_typed_answer_correct("مدیریت علمی", "مدیریت‌علمی"));
        assert!(is_typed_answer_correct("هزينه فرصت", "هزینه فرصت"));
        assert!(!is_typed_answer_correct("هزینه فرصت", ""));
    }
}
