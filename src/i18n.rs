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
}
