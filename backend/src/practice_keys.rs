use std::{collections::HashMap, fs, path::Path};

/// One answer key entry from the server-only client bank registry
/// (`apps/worker/src/data/client-bank-keys.server.ts`).
#[derive(Debug, Clone)]
pub struct ClientBankKey {
    pub bank: String,
    pub correct_option: i32,
    pub explanation: String,
    pub trap_note: String,
}

pub type ClientKeyMap = HashMap<String, ClientBankKey>;

/// Loads the server-only client bank answer registry (concept checks, authored
/// chapter questions and the school's question bank) at startup.
/// The file is tiny to parse (one object per line) and never shipped to clients.
pub fn load_client_bank_keys(root: &Path) -> ClientKeyMap {
    let path = root.join("apps/worker/src/data/client-bank-keys.server.ts");
    let Ok(text) = fs::read_to_string(&path) else {
        tracing::warn!(path = %path.display(), "client bank key registry not found");
        return HashMap::new();
    };

    let mut map = HashMap::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if !trimmed.starts_with("{ id:") {
            continue;
        }
        if let Some((id, key)) = parse_key_line(trimmed) {
            map.insert(id, key);
        }
    }
    tracing::info!(keys = map.len(), "loaded client bank answer keys");
    map
}

fn parse_key_line(line: &str) -> Option<(String, ClientBankKey)> {
    let rest = line.strip_prefix("{ id: ")?;
    let (id, rest) = take_quoted(rest)?;
    let rest = rest.strip_prefix(", bank: ")?;
    let (bank, rest) = take_quoted(rest)?;
    let rest = rest.strip_prefix(", correctOption: ")?;
    let comma = rest.find(',')?;
    let correct_option: i32 = rest[..comma].trim().parse().ok()?;
    let rest = rest[comma + 1..].strip_prefix(" explanation: ")?;
    let (explanation, rest) = take_quoted(rest)?;
    let rest = rest.strip_prefix(", trapNote: ")?;
    let (trap_note, _) = take_quoted(rest)?;
    Some((
        id,
        ClientBankKey {
            bank,
            correct_option,
            explanation,
            trap_note,
        },
    ))
}

fn take_quoted(input: &str) -> Option<(String, &str)> {
    let bytes = input.as_bytes();
    if bytes.first() != Some(&b'"') {
        return None;
    }
    let mut i = 1usize;
    while i < bytes.len() {
        match bytes[i] {
            b'\\' => i += 2,
            b'"' => {
                let raw = &input[..=i];
                let value: String = serde_json::from_str(raw).ok()?;
                return Some((value, &input[i + 1..]));
            }
            _ => i += 1,
        }
    }
    None
}

/// Accepted options for a question: the canonical key plus any explicitly
/// recorded duplicate-text equivalent (0-based indices), mirroring
/// `exam-option-equivalents.server.ts`.
pub fn accepted_options_for(question_id: &str, correct: i32) -> Vec<i32> {
    let equivalents: Option<&[i32]> = match question_id {
        "q.k1392.264" => Some(&[0, 3]),
        "q.k1392.274" => Some(&[0, 2]),
        "q.k1399.148" => Some(&[0, 1]),
        _ => None,
    };
    match equivalents {
        Some(list) if list.contains(&correct) => list.to_vec(),
        _ => vec![correct],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_registry_line_with_escaped_quotes_and_newlines() {
        let line = r#"{ id: "q.test.1", bank: "konkorData", correctOption: 2, explanation: "خط اول\nگزینهٔ \"ب\" درست است", trapNote: "دام" },"#;
        let (id, key) = parse_key_line(line).unwrap();
        assert_eq!(id, "q.test.1");
        assert_eq!(key.bank, "konkorData");
        assert_eq!(key.correct_option, 2);
        assert!(key.explanation.contains('\n'));
        assert!(key.explanation.contains("\"ب\""));
        assert_eq!(key.trap_note, "دام");
    }

    #[test]
    fn accepted_options_only_include_equivalents_when_canonical_matches() {
        assert_eq!(accepted_options_for("q.k1392.264", 3), vec![0, 3]);
        assert_eq!(accepted_options_for("q.k1392.264", 1), vec![1]);
        assert_eq!(accepted_options_for("q.other", 1), vec![1]);
    }
}
