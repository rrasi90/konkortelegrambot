use std::{collections::HashMap, fs, ops::Range, path::Path};

/// One answer key entry from the server-only client bank registry
/// (`apps/worker/src/data/client-bank-keys.server.ts`).
#[derive(Debug, Clone)]
pub struct ClientBankKey {
    pub bank: String,
    pub correct_option: i32,
    pub explanation: String,
    pub trap_note: String,
}

/// Compact view of the 12 MB answer-key registry.
///
/// Instead of parsing every line into four owned `String`s at boot (which
/// roughly doubles resident memory on the 256 MB Altare instance), the raw
/// file text is kept once and only a tiny `id -> byte range` index is built.
/// A lookup parses just the one line it needs and drops it afterwards.
pub struct ClientKeyStore {
    raw: String,
    offsets: HashMap<String, Range<usize>>,
}

impl ClientKeyStore {
    fn empty() -> Self {
        Self {
            raw: String::new(),
            offsets: HashMap::new(),
        }
    }

    fn from_text(text: String) -> Self {
        let mut offsets = HashMap::new();
        let mut line_start = 0usize;
        for line in text.split_inclusive('\n') {
            let trimmed = line.trim();
            if let Some(id) = parse_id_from_line(trimmed) {
                let leading = line.len() - line.trim_start().len();
                let start = line_start + leading;
                let end = start + trimmed.len();
                offsets.insert(id, start..end);
            }
            line_start += line.len();
        }
        Self { raw: text, offsets }
    }

    /// Parses the registry line for `question_id` on demand.
    pub fn get(&self, question_id: &str) -> Option<ClientBankKey> {
        let range = self.offsets.get(question_id)?;
        let line = self.raw.get(range.clone())?;
        parse_key_line(line).map(|(_, key)| key)
    }

    pub fn len(&self) -> usize {
        self.offsets.len()
    }

    #[allow(dead_code)]
    pub fn is_empty(&self) -> bool {
        self.offsets.is_empty()
    }
}

/// Loads the server-only client bank answer registry (concept checks, authored
/// chapter questions and the school's question bank) at startup.
/// Only the id index is built eagerly; full entries are parsed on lookup.
pub fn load_client_bank_keys(root: &Path) -> ClientKeyStore {
    let path = root.join("apps/worker/src/data/client-bank-keys.server.ts");
    let Ok(text) = fs::read_to_string(&path) else {
        tracing::warn!(path = %path.display(), "client bank key registry not found");
        return ClientKeyStore::empty();
    };

    let store = ClientKeyStore::from_text(text);
    tracing::info!(keys = store.len(), "loaded client bank answer keys");
    store
}

fn parse_id_from_line(line: &str) -> Option<String> {
    let rest = line.strip_prefix("{ id: ")?;
    let (id, _) = take_quoted(rest)?;
    Some(id)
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
    fn store_indexes_lines_and_parses_on_lookup() {
        let line = r#"{ id: "q.test.2", bank: "examArchiveDerived", correctOption: 1, explanation: "one", trapNote: "two" },"#;
        let text = format!("// header\n{line}\n// footer\n");
        let store = ClientKeyStore::from_text(text);
        assert_eq!(store.len(), 1);
        let key = store.get("q.test.2").expect("indexed key");
        assert_eq!(key.bank, "examArchiveDerived");
        assert_eq!(key.correct_option, 1);
        assert_eq!(key.explanation, "one");
        assert_eq!(key.trap_note, "two");
        assert!(store.get("q.missing").is_none());
    }

    #[test]
    fn accepted_options_only_include_equivalents_when_canonical_matches() {
        assert_eq!(accepted_options_for("q.k1392.264", 3), vec![0, 3]);
        assert_eq!(accepted_options_for("q.k1392.264", 1), vec![1]);
        assert_eq!(accepted_options_for("q.other", 1), vec![1]);
    }
}
