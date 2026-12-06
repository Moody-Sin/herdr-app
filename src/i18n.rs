use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::OnceLock;

pub const DEFAULT_LOCALE: &str = "en-US";
pub const SUPPORTED_LOCALES: &[&str] = &["en-US", "zh-CN"];

const EN_US: &str = include_str!("../defaults/locales/en-US.json");
const ZH_CN: &str = include_str!("../defaults/locales/zh-CN.json");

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

    #[test]
    fn replaces_named_arguments() {
        let args = BTreeMap::from([(String::from("version"), String::from("1.2.3"))]);
        assert_eq!(text("zh-CN", "window.updated_to", &args), "已更新到 1.2.3");
    }

    #[test]
    fn invalid_locales_use_english() {
        assert_eq!(text("fr-FR", "app.settings", &BTreeMap::new()), "Settings");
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
}
