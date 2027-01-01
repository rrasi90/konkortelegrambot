use axum::http::HeaderMap;
use chrono::Utc;
use hmac::{Hmac, KeyInit, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use std::collections::BTreeMap;
use subtle::ConstantTimeEq;
use uuid::Uuid;

use crate::common::AppError;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct TelegramUserInfo {
    pub id: i64,
    pub username: Option<String>,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub language_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionClaims {
    pub uid: Uuid,
    pub tgid: i64,
    pub exp: i64,
}

pub fn constant_time_eq_str(a: &str, b: &str) -> bool {
    a.as_bytes().ct_eq(b.as_bytes()).into()
}

/// Verifies Telegram WebApp `initData` per official docs:
/// https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
pub fn verify_telegram_init_data(
    init_data: &str,
    bot_token: &str,
    max_age_secs: i64,
) -> Result<TelegramUserInfo, AppError> {
    let mut pairs: BTreeMap<String, String> = BTreeMap::new();
    let mut received_hash: Option<String> = None;

    for part in init_data.split('&') {
        if part.is_empty() {
            continue;
        }
        let (k, v) = part
            .split_once('=')
            .ok_or_else(|| AppError::Unauthorized("ساختار initData نامعتبر است".into()))?;
        let key = percent_decode(k)?;
        let val = percent_decode(v)?;
        if key == "hash" {
            received_hash = Some(val);
        } else {
            pairs.insert(key, val);
        }
    }

    let received_hash =
        received_hash.ok_or_else(|| AppError::Unauthorized("امضای initData یافت نشد".into()))?;

    let auth_date: i64 = pairs
        .get("auth_date")
        .ok_or_else(|| AppError::Unauthorized("تاریخ احراز هویت initData یافت نشد".into()))?
        .parse()
        .map_err(|_| AppError::Unauthorized("auth_date نامعتبر است".into()))?;

    let now = Utc::now().timestamp();
    if now - auth_date > max_age_secs || auth_date > now + 300 {
        return Err(AppError::Unauthorized("نشست تلگرام منقضی شده است".into()));
    }

    let data_check_string = pairs
        .iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join("\n");

    let mut secret_mac = HmacSha256::new_from_slice(b"WebAppData")
        .map_err(|_| AppError::Internal("hmac init error".into()))?;
    secret_mac.update(bot_token.as_bytes());
    let secret_key = secret_mac.finalize().into_bytes();

    let mut data_mac = HmacSha256::new_from_slice(&secret_key)
        .map_err(|_| AppError::Internal("hmac init error".into()))?;
    data_mac.update(data_check_string.as_bytes());
    let computed_hash = hex::encode(data_mac.finalize().into_bytes());

    if !constant_time_eq_str(&computed_hash, &received_hash.to_lowercase()) {
        return Err(AppError::Unauthorized("امضای initData نامعتبر است".into()));
    }

    let user_json = pairs
        .get("user")
        .ok_or_else(|| AppError::Unauthorized("اطلاعات کاربر در initData نیست".into()))?;
    let user: TelegramUserInfo = serde_json::from_str(user_json)
        .map_err(|_| AppError::Unauthorized("ساختار user در initData نامعتبر است".into()))?;

    Ok(user)
}

fn percent_decode(input: &str) -> Result<String, AppError> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b'%' if i + 2 < bytes.len() => {
                let h = std::str::from_utf8(&bytes[i + 1..i + 3])
                    .map_err(|_| AppError::Unauthorized("کدگذاری initData نامعتبر است".into()))?;
                let byte = u8::from_str_radix(h, 16)
                    .map_err(|_| AppError::Unauthorized("کدگذاری hex نامعتبر است".into()))?;
                out.push(byte);
                i += 3;
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8(out)
        .map_err(|_| AppError::Unauthorized("رشته UTF-8 نامعتبر در initData".into()))
}

pub fn issue_session_token(claims: &SessionClaims, secret: &str) -> Result<String, AppError> {
    let payload_json = serde_json::to_vec(claims).map_err(|e| AppError::Internal(e.to_string()))?;
    let payload_hex = hex::encode(payload_json);
    let sig = sign_hex(&payload_hex, secret)?;
    Ok(format!("{payload_hex}.{sig}"))
}

pub fn verify_session_token(token: &str, secret: &str) -> Result<SessionClaims, AppError> {
    let (payload_hex, sig) = token
        .split_once('.')
        .ok_or_else(|| AppError::Unauthorized("توکن نشست نامعتبر است".into()))?;
    let expected = sign_hex(payload_hex, secret)?;
    if !constant_time_eq_str(&expected, sig) {
        return Err(AppError::Unauthorized("امضای نشست نامعتبر است".into()));
    }
    let bytes = hex::decode(payload_hex)
        .map_err(|_| AppError::Unauthorized("محتوای توکن نامعتبر است".into()))?;
    let claims: SessionClaims = serde_json::from_slice(&bytes)
        .map_err(|_| AppError::Unauthorized("اطلاعات نشست نامعتبر است".into()))?;
    if Utc::now().timestamp() > claims.exp {
        return Err(AppError::Unauthorized("نشست منقضی شده است".into()));
    }
    Ok(claims)
}

pub fn extract_session_from_headers(
    headers: &HeaderMap,
    secret: &str,
) -> Result<SessionClaims, AppError> {
    let auth = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| AppError::Unauthorized("نیاز به احراز هویت است".into()))?;
    let token = auth
        .strip_prefix("Bearer ")
        .or_else(|| auth.strip_prefix("bearer "))
        .ok_or_else(|| AppError::Unauthorized("فرمت Authorization نامعتبر است".into()))?;
    verify_session_token(token.trim(), secret)
}

fn sign_hex(payload: &str, secret: &str) -> Result<String, AppError> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|_| AppError::Internal("hmac init error".into()))?;
    mac.update(payload.as_bytes());
    Ok(hex::encode(mac.finalize().into_bytes()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn session_token_roundtrip_and_tamper_rejection() {
        let secret = "test-secret-123";
        let claims = SessionClaims {
            uid: Uuid::new_v4(),
            tgid: 12345678,
            exp: Utc::now().timestamp() + 3600,
        };
        let token = issue_session_token(&claims, secret).unwrap();
        let parsed = verify_session_token(&token, secret).unwrap();
        assert_eq!(parsed.tgid, 12345678);
        assert!(verify_session_token(&token, "wrong-secret").is_err());
        assert!(verify_session_token(&format!("{token}x"), secret).is_err());
    }

    #[test]
    fn telegram_init_data_hmac_validation() {
        let bot_token = "123456:TEST_TOKEN";
        let auth_date = Utc::now().timestamp();
        let user_json = r#"{"id":999,"first_name":"Ali"}"#;
        let check = format!("auth_date={auth_date}\nuser={user_json}");

        let mut secret_mac = HmacSha256::new_from_slice(b"WebAppData").unwrap();
        secret_mac.update(bot_token.as_bytes());
        let secret_key = secret_mac.finalize().into_bytes();

        let mut data_mac = HmacSha256::new_from_slice(&secret_key).unwrap();
        data_mac.update(check.as_bytes());
        let hash = hex::encode(data_mac.finalize().into_bytes());

        let init_data = format!("auth_date={auth_date}&user={user_json}&hash={hash}");
        let verified = verify_telegram_init_data(&init_data, bot_token, 86400).unwrap();
        assert_eq!(verified.id, 999);
        assert_eq!(verified.first_name.as_deref(), Some("Ali"));

        assert!(verify_telegram_init_data(&init_data, "123456:OTHER", 86400).is_err());
    }
}
