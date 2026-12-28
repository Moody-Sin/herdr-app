use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::{OnceLock, RwLock};

pub const DEFAULT_LOCALE: &str = "en-US";
pub const SUPPORTED_LOCALES: &[&str] = &["en-US", "zh-CN"];

/// The language the interface is in right now.
///
/// The settings live in a thread-local, but the language is one setting for
/// the whole app: work that leaves the window thread (a file write, a WSL
/// call, the thread that sends feedback) still shows the person's language.
static CURRENT: RwLock<&'static str> = RwLock::new(DEFAULT_LOCALE);

/// The language the interface is in, whichever thread asks.
pub fn current_locale() -> &'static str {
    CURRENT.read().map(|current| *current).unwrap_or(DEFAULT_LOCALE)
}

/// Sets the language. An unsupported or absent choice follows the system.
pub fn set_locale(locale: Option<&str>) {
    let next = locale
        .and_then(|locale| SUPPORTED_LOCALES.iter().find(|known| **known == locale).copied())
        .unwrap_or_else(default_locale);
    if let Ok(mut current) = CURRENT.write() {
        *current = next;
    }
}

/// Holds the language still while a test changes it.
///
/// The language is one value for the whole process, so the tests that set it
/// share it: without this they would change it under each other.
#[cfg(test)]
pub(crate) struct LanguageGuard {
    _lock: std::sync::MutexGuard<'static, ()>,
    previous: &'static str,
}

#[cfg(test)]
impl LanguageGuard {
    /// Holds the language at a choice for as long as the guard lives.
    pub(crate) fn set(locale: &str) -> Self {
        let lock = language_lock();
        let previous = current_locale();
        set_locale(Some(locale));
        Self { _lock: lock, previous }
    }

    /// Holds the language at English for as long as the guard lives.
    pub(crate) fn english() -> Self {
        Self::set(DEFAULT_LOCALE)
    }
}

#[cfg(test)]
impl Drop for LanguageGuard {
    fn drop(&mut self) {
        set_locale(Some(self.previous));
    }
}

/// The lock the language tests share.
#[cfg(test)]
fn language_lock() -> std::sync::MutexGuard<'static, ()> {
    static LOCK: OnceLock<std::sync::Mutex<()>> = OnceLock::new();
    LOCK.get_or_init(|| std::sync::Mutex::new(()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

const EN_US: &str = include_str!("../defaults/locales/en-US.json");
const ZH_CN: &str = include_str!("../defaults/locales/zh-CN.json");

/// The shipped locales, as `(file name, content)`. They are written to the
/// app's folder on start so a mod can read the keys it wants to translate
/// with, and so the files a person edits stay theirs.
pub fn shipped_locales() -> [(&'static str, &'static str); 2] {
    [("en-US.json", EN_US), ("zh-CN.json", ZH_CN)]
}

pub enum Lookup {
    Text(String),
    Missing,
}

fn locale_data(locale: &str) -> &'static Value {
    static ENGLISH: OnceLock<Value> = OnceLock::new();
    static CHINESE: OnceLock<Value> = OnceLock::new();
    match locale {
        "zh-CN" => CHINESE
            .get_or_init(|| serde_json::from_str(ZH_CN).expect("shipped locale is valid JSON")),
        _ => ENGLISH
            .get_or_init(|| serde_json::from_str(EN_US).expect("shipped locale is valid JSON")),
    }
}

fn fill(template: &str, args: &BTreeMap<String, String>) -> String {
    args.iter()
        .fold(template.to_owned(), |text, (name, replacement)| {
            text.replace(&format!("{{{name}}}"), replacement)
        })
}

pub fn is_supported(locale: &str) -> bool {
    SUPPORTED_LOCALES.contains(&locale)
}

/// Maps an OS/POSIX locale tag (e.g. `zh-CN`, `zh_CN.UTF-8`, `zh-Hans`) to a supported locale.
pub fn resolve_tag(tag: &str) -> &'static str {
    let normalized = tag
        .split(['.', '@'])
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase()
        .replace('_', "-");
    if normalized.is_empty() {
        return DEFAULT_LOCALE;
    }
    if normalized == "zh"
        || normalized.starts_with("zh-cn")
        || normalized.starts_with("zh-sg")
        || normalized.starts_with("zh-hans")
    {
        return "zh-CN";
    }
    DEFAULT_LOCALE
}

#[cfg(windows)]
fn os_locale_tag() -> Option<String> {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetUserDefaultLocaleName(lp_locale_name: *mut u16, cch_locale_name: i32) -> i32;
    }
    let mut buf = [0u16; 85];
    // SAFETY: `buf` is a stack buffer of 85 UTF-16 code units, matching LOCALE_NAME_MAX_LENGTH.
    let len = unsafe { GetUserDefaultLocaleName(buf.as_mut_ptr(), buf.len() as i32) };
    if len > 1 {
        Some(String::from_utf16_lossy(&buf[..(len as usize - 1)]))
    } else {
        None
    }
}

#[cfg(target_os = "macos")]
fn os_locale_tag() -> Option<String> {
    let output = std::process::Command::new("defaults")
        .args(["read", "-g", "AppleLanguages"])
        .output()
        .ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    text.lines()
        .map(str::trim)
        .find_map(|line| line.strip_prefix('"').and_then(|s| s.split('"').next()).map(str::to_owned))
}

#[cfg(not(any(windows, target_os = "macos")))]
fn os_locale_tag() -> Option<String> {
    None
}

/// Returns the default locale for this machine, preferring Simplified Chinese on zh-CN systems.
pub fn default_locale() -> &'static str {
    if cfg!(test) {
        return DEFAULT_LOCALE;
    }
    static DETECTED: OnceLock<&'static str> = OnceLock::new();
    DETECTED.get_or_init(|| {
        for var in ["LC_ALL", "LC_MESSAGES", "LANG"] {
            if let Ok(value) = std::env::var(var) {
                let tag = value.trim();
                if !tag.is_empty() && tag != "C" && tag != "POSIX" {
                    return resolve_tag(tag);
                }
            }
        }
        os_locale_tag().map_or(DEFAULT_LOCALE, |tag| resolve_tag(&tag))
    })
}

pub fn lookup(locale: &str, key: &str, args: &BTreeMap<String, String>) -> Lookup {
    let selected = locale_data(locale).get(key).and_then(Value::as_str);
    let english = locale_data(DEFAULT_LOCALE).get(key).and_then(Value::as_str);
    match selected.or(english) {
        Some(template) => Lookup::Text(fill(template, args)),
        None => Lookup::Missing,
    }
}

pub fn text(locale: &str, key: &str, args: &BTreeMap<String, String>) -> String {
    match lookup(locale, key, args) {
        Lookup::Text(text) => text,
        Lookup::Missing => key.to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_text_in_the_selected_locale() {
        assert_eq!(text("zh-CN", "app.settings", &BTreeMap::new()), "设置");
    }

    #[test]
    fn falls_back_to_english_when_translation_is_missing() {
        assert_eq!(
            text("zh-CN", "english.only", &BTreeMap::new()),
            "English only"
        );
    }

    #[test]
    fn missing_keys_are_distinguishable_from_translated_text() {
        assert!(matches!(
            lookup("zh-CN", "missing.key", &BTreeMap::new()),
            Lookup::Missing
        ));
    }

    /// The language is one setting for the whole app: a thread that is not the
    /// window's answers in it too. The settings live in a thread-local, so a
    /// thread that read them would get the default instead.
    #[test]
    fn the_language_is_the_same_on_every_thread() {
        // The language is one value for the whole process, so the tests that
        // set it share it: they run one at a time.
        let _guard = super::LanguageGuard::set("zh-CN");
        let seen = std::thread::spawn(current_locale).join().unwrap();
        assert_eq!(seen, "zh-CN");
        assert_eq!(text(seen, "app.settings", &BTreeMap::new()), "设置");
        set_locale(None);
        assert_eq!(current_locale(), default_locale());
    }

    #[test]
    fn an_unsupported_language_follows_the_system() {
        let _guard = super::LanguageGuard::english();
        set_locale(Some("fr-FR"));
        assert_eq!(current_locale(), default_locale());
        set_locale(Some("zh-CN"));
        assert_eq!(current_locale(), "zh-CN");
        set_locale(None);
    }

    #[test]
    fn replaces_named_arguments() {
        let args = BTreeMap::from([(String::from("version"), String::from("1.2.3"))]);
        assert_eq!(text("zh-CN", "window.updated_to", &args), "已更新到 1.2.3");
    }

    #[test]
    fn invalid_locales_use_english() {
        assert_eq!(text("fr-FR", "app.settings", &BTreeMap::new()), "Settings");
    }

    /// The mod guide says the keys ship in the app's folder. They must be
    /// there, and be the same files the app itself reads.
    #[test]
    fn the_shipped_locales_are_written_where_the_guide_says() {
        let root = crate::test_tmp().join(format!("herdr-locales-{}", std::process::id()));
        let app = root.join("app");
        std::fs::create_dir_all(&app).unwrap();
        crate::mods::write_shipped_locales(&app).unwrap();
        for (name, content) in shipped_locales() {
            let path = app.join("locales").join(name);
            assert_eq!(std::fs::read_to_string(&path).unwrap(), content, "{name}");
        }
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn resolves_os_locale_tags_to_supported_locales() {
        assert_eq!(resolve_tag("zh-CN"), "zh-CN");
        assert_eq!(resolve_tag("zh_CN.UTF-8"), "zh-CN");
        assert_eq!(resolve_tag("zh-Hans-CN"), "zh-CN");
        assert_eq!(resolve_tag("zh-SG"), "zh-CN");
        assert_eq!(resolve_tag("zh-TW"), "en-US");
        assert_eq!(resolve_tag("en-US"), "en-US");
        assert_eq!(resolve_tag("fr-FR"), "en-US");
        assert_eq!(resolve_tag(""), "en-US");
    }

    #[test]
    fn the_shipped_languages_hold_the_same_keys_and_placeholders() {
        let english: serde_json::Value = serde_json::from_str(EN_US).unwrap();
        let chinese: serde_json::Value = serde_json::from_str(ZH_CN).unwrap();
        let names = |text: &str| -> Vec<String> {
            let mut found: Vec<String> = text
                .match_indices('{')
                .filter_map(|(at, _)| text[at..].find('}').map(|end| text[at + 1..at + end].trim().to_owned()))
                .collect();
            found.sort();
            found
        };
        for (key, value) in english.as_object().unwrap() {
            // "english.only" is deliberately English in every language.
            if key == "english.only" {
                continue;
            }
            let translated = chinese.get(key).and_then(|v| v.as_str());
            let translated = translated.unwrap_or_else(|| panic!("{key} has no Chinese translation"));
            assert_eq!(names(translated), names(value.as_str().unwrap()), "{key}");
        }
        for key in chinese.as_object().unwrap().keys() {
            assert!(english.get(key).is_some(), "{key} is not an English key");
        }
    }

    /// Every user-visible string the Rust side shows goes through a key.
    ///
    /// The scan looks at the places a message reaches the screen and at the
    /// English literals that reach them. A literal that gets there without a
    /// key stays in one language whichever the person picked.
    ///
    /// The protocol is the exception: an error an agent reads back as
    /// `{"error": "..."}` stays English, so the agent reads the same text in
    /// every language. The functions that carry it say so.
    #[test]
    fn the_rust_side_shows_no_english_of_its_own() {
        let english: serde_json::Value = serde_json::from_str(EN_US).unwrap();
        let keys: Vec<&str> = english.as_object().unwrap().keys().map(String::as_str).collect();

        // The places a message reaches the screen. A message that is only
        // logged, or that names an internal step, is not one of them.
        let sinks = [
            "\"title\"", "\"body\"", ".child(", ".tooltip(", ".placeholder(", "fail(",
            "error_notice(", "layout_notice(", "Undecodable(", "Blocked(", "Unavailable(",
            "title:", "body:", "hint:", "eprintln!", "Err(", "ok_or(", "Error::other(",
            "ensure!(", "bail!(", ".context(",
        ];
        let literal_pattern = regex::Regex::new(r#""([^"]+)""#).unwrap();
        let mut leftovers: Vec<String> = Vec::new();
        for path in rust_sources() {
            // The scan's own patterns would match themselves, and a test
            // fixture is not a message the app shows.
            let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if name == "i18n.rs" || name.ends_with("_tests.rs") {
                continue;
            }
            let source = std::fs::read_to_string(&path).unwrap();
            let mut in_tests = false;
            for (number, line) in source.lines().enumerate() {
                let trimmed = line.trim();
                if trimmed.starts_with("//") || trimmed.starts_with("*") {
                    continue;
                }
                // A test's own module is not a message the app shows. A
                // `#[cfg(test)]` helper inside production code is not the
                // start of that module, and must not hide what follows it.
                if trimmed == "mod tests {" {
                    in_tests = true;
                    continue;
                }
                if in_tests {
                    continue;
                }
                // A line that asks for a translation is already covered.
                if asks_for_a_translation(trimmed) {
                    continue;
                }
                // A test asserting on it is not a message.
                if trimmed.starts_with("assert") {
                    continue;
                }
                // A JavaScript fixture a test runs is not a message either.
                if trimmed.contains("systemNotify(") || trimmed.contains("notify({") {
                    continue;
                }
                // The protocol: an error an agent reads back stays English.
                if is_protocol(trimmed) {
                    continue;
                }
                if !sinks.iter().any(|sink| trimmed.contains(sink)) {
                    continue;
                }
                for found in literal_pattern.find_iter(&line) {
                    let literal = found.as_str().trim_matches('"');
                    // A message: a capital word and at least one more word.
                    let words: Vec<&str> = literal.split(' ').collect();
                    if words.len() < 2 || !words[0].chars().next().is_some_and(char::is_uppercase) {
                        continue;
                    }
                    // A key the app asks for is not a leftover.
                    if keys.iter().any(|key| *key == literal) {
                        continue;
                    }
                    // A path, a command or a name is not a message.
                    if literal.contains('/') || literal.contains('\\') || literal.contains('_') {
                        continue;
                    }
                    leftovers.push(format!("{}:{}: {trimmed}", path.display(), number + 1));
                }
                // A message that starts with a placeholder is a message too:
                // `{id} size is set by a layout option` reads as English.
                for found in regex::Regex::new(r#"\{[a-z_][a-z0-9_]*(?::[^}]*)?\} [^"]*[A-Z][^"]*"#).unwrap().find_iter(&line) {
                    let literal = found.as_str().trim_matches('"');
                    let words: Vec<&str> = literal.split(' ').collect();
                    if words.len() < 4 {
                        continue;
                    }
                    if literal.contains('/') || literal.contains('\\') || literal.contains('_') {
                        continue;
                    }
                    leftovers.push(format!("{}:{}: {trimmed}", path.display(), number + 1));
                }
            }
        }
        leftovers.sort();
        leftovers.dedup();
        assert!(leftovers.is_empty(), "user-visible English left in Rust:\n{}", leftovers.join("\n"));
    }

    /// Whether the line asks for a translation.
    ///
    /// The two names are built here rather than written out, because the
    /// translation test in `scripts/locales.test.ts` scans this file for the
    /// calls it knows and would read them as keys the app asks for.
    fn asks_for_a_translation(line: &str) -> bool {
        let short = format!("{}r", 't');
        let long = format!("{}ranslate", 't');
        line.contains(&format!("{short}(")) || line.contains(&format!("{long}("))
    }

    /// Whether the line carries a message an agent reads back.
    ///
    /// `self.fail(...)` becomes `{"error": "..."}` in the command's reply: the
    /// agent parses that text, so it stays English whichever language the
    /// person picked. The toast that shows it has its own translated title.
    /// A `PROTOCOL_` constant is the same thing, said once.
    fn is_protocol(line: &str) -> bool {
        line.contains("self.fail(") || line.contains("PROTOCOL_")
    }

    /// The Rust files that draw the window.
    fn rust_sources() -> Vec<std::path::PathBuf> {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut files = Vec::new();
        collect_rs(&root, &mut files);
        files.sort();
        files
    }

    /// Every `.rs` under `dir`, at any depth.
    fn collect_rs(dir: &std::path::Path, files: &mut Vec<std::path::PathBuf>) {
        let Ok(entries) = std::fs::read_dir(dir) else { return };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                collect_rs(&path, files);
            } else if path.extension().is_some_and(|e| e == "rs") {
                files.push(path);
            }
        }
    }
}
