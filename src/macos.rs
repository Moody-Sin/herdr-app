use std::collections::BTreeMap;

use gpui::*;
use herdr_shell::action::ShellAction;

actions!(herdr, [Quit, Hide, HideOthers, ShowAll, Settings]);

pub fn init(cx: &mut App) {
    cx.on_action(|_: &Quit, cx| cx.quit());
    cx.on_action(|_: &Hide, cx| cx.hide());
    cx.on_action(|_: &HideOthers, cx| cx.hide_other_apps());
    cx.on_action(|_: &ShowAll, cx| cx.unhide_other_apps());
    cx.on_action(|_: &Settings, _| crate::mods::request(crate::mods::Request::Run { name: "app.settings".into(), args: serde_json::Value::Null }));
    refresh_menus(cx);
}

pub fn action(name: &str) -> Option<Box<dyn Action>> {
    match name {
        "app.quit" => Some(Box::new(Quit)),
        "app.hide" => Some(Box::new(Hide)),
        "app.hide_others" => Some(Box::new(HideOthers)),
        "app.show_all" => Some(Box::new(ShowAll)),
        "app.settings" => Some(Box::new(Settings)),
        _ => None,
    }
}

/// Builds the menu bar again. macOS takes each item's key from the keymap
/// when the bar is built, so this runs after keys.json loads, and when the
/// layouts or the shown layout change.
pub fn refresh_menus(cx: &mut App) {
    let shown = crate::mods::shared("layout").and_then(|v| v.as_str().map(str::to_owned));
    cx.set_menus(menus(&crate::window::layout_names(), shown.as_deref()));
}

/// The app's built-in text in the current language.
fn tr(key: &str) -> String {
    crate::i18n::text(crate::i18n::current_locale(), key, &BTreeMap::new())
}

/// An item that runs a command as keys.json names it (`pane.split:right`).
/// It is the same action as the key's, so the item shows the person's key.
fn command(title: &str, command: &str) -> MenuItem {
    MenuItem::Action {
        name: tr(title).into(),
        action: action(command).unwrap_or_else(|| Box::new(ShellAction::new(command.to_owned()))),
        os_action: None,
        checked: false,
        disabled: false,
    }
}

/// Menu items keep the terminal command's shortcut, but editing belongs to
/// a focused control that handles editing. Other focus keeps the terminal fallback.
pub fn dispatch_edit(action: &ShellAction, terminal_focused: bool, window: &mut Window, cx: &mut App) -> bool {
    if terminal_focused {
        return false;
    }
    let action: Box<dyn Action> = match action.id() {
        "terminal.copy" => Box::new(gpui_base::input::Copy),
        "terminal.paste" => Box::new(gpui_base::input::Paste),
        _ => return false,
    };
    if !window.is_action_available(action.as_ref(), cx) {
        return false;
    }
    window.dispatch_action(action, cx);
    true
}

/// GPUI registers the menu named "Window" as the app's windows menu, so
/// macOS adds its own window items there (tiling, the window list).
///
/// The name stays "Window" in every language: macOS looks the menu up by that
/// exact name, and a translated one leaves the app without its window menu.
pub(crate) fn menus(layouts: &[String], shown: Option<&str>) -> Vec<Menu> {
    let layout_items = layouts
        .iter()
        // A layout's name is the person's own text: it stays as it is.
        .map(|name| MenuItem::Action {
            name: name.clone().into(),
            action: action(&format!("layout.switch:{name}")).unwrap_or_else(|| Box::new(ShellAction::new(format!("layout.switch:{name}")))),
            os_action: None,
            checked: Some(name.as_str()) == shown,
            disabled: false,
        })
        .chain([MenuItem::separator(), command("menu.macos_next_layout", "layout.switch")]);
    vec![
        Menu::new(tr("menu.macos_herdr")).items([
            command("menu.macos_whats_new", "app.whats_new"),
            command("menu.macos_check_updates", "app.settings:updates"),
            MenuItem::separator(),
            command("menu.macos_settings", "app.settings"),
            MenuItem::separator(),
            MenuItem::os_submenu(tr("menu.macos_services"), SystemMenuType::Services),
            MenuItem::separator(),
            command("menu.macos_hide", "app.hide"),
            command("menu.macos_hide_others", "app.hide_others"),
            command("menu.macos_show_all", "app.show_all"),
            MenuItem::separator(),
            command("menu.macos_quit", "app.quit"),
        ]),
        Menu::new(tr("menu.macos_file")).items([
            command("menu.macos_new_tab", "tab.new"),
            command("menu.macos_new_space", "space.new"),
            MenuItem::separator(),
            command("menu.macos_split_right", "pane.split:right"),
            command("menu.macos_split_down", "pane.split:down"),
            MenuItem::separator(),
            command("menu.macos_rename_tab", "tab.rename"),
            command("menu.macos_rename_space", "space.rename"),
            MenuItem::separator(),
            command("menu.macos_close_pane", "pane.close"),
            command("menu.macos_close_tab", "tab.close"),
            command("menu.macos_close_space", "space.close"),
        ]),
        Menu::new(tr("menu.macos_edit")).items([
            MenuItem::os_action(tr("menu.macos_copy"), ShellAction::new("terminal.copy"), OsAction::Copy),
            MenuItem::os_action(tr("menu.macos_paste"), ShellAction::new("terminal.paste"), OsAction::Paste),
            MenuItem::separator(),
            command("menu.macos_find", "terminal.search"),
        ]),
        Menu::new(tr("menu.macos_view")).items([
            MenuItem::submenu(Menu::new(tr("menu.macos_layout")).items(layout_items)),
            command("menu.macos_toggle_sidebar", "layout.toggle:sidebar"),
            command("menu.macos_zoom_pane", "pane.zoom"),
            MenuItem::separator(),
            command("menu.macos_actual_size", "app.zoom_reset"),
            command("menu.macos_zoom_in", "app.zoom_in"),
            command("menu.macos_zoom_out", "app.zoom_out"),
            MenuItem::separator(),
            command("menu.macos_palette", "app.palette"),
        ]),
        Menu::new("Window").items([
            command("menu.macos_minimize", "window.minimize"),
            command("menu.macos_zoom", "window.maximize"),
            MenuItem::separator(),
            command("menu.macos_goto_tab", "mod.open:picker"),
            command("menu.macos_next_tab", "tab.next"),
            command("menu.macos_prev_tab", "tab.prev"),
            command("menu.macos_next_space", "space.next"),
            command("menu.macos_prev_space", "space.prev"),
            command("menu.macos_next_agent", "agent.next"),
            command("menu.macos_prev_agent", "agent.prev"),
        ]),
        Menu::new(tr("menu.macos_help")).items([
            command("menu.macos_shortcuts", "app.help"),
            command("menu.macos_welcome", "app.welcome"),
            MenuItem::separator(),
            command("menu.macos_feedback", "app.feedback"),
        ]),
    ]
}

#[cfg(test)]
mod tests {
    // Not `super::*`: gpui's `test` attribute would replace the standard one.
    use super::{ShellAction, menus};
    use gpui::{Action, Keymap, Menu, MenuItem};

    fn actions(items: &[MenuItem], out: &mut Vec<(String, Box<dyn Action>)>) {
        for item in items {
            match item {
                MenuItem::Action { name, action, .. } => out.push((name.to_string(), action.boxed_clone())),
                MenuItem::Submenu(menu) => actions(&menu.items, out),
                _ => {}
            }
        }
    }

    fn all(menus: &[Menu]) -> Vec<(String, Box<dyn Action>)> {
        let mut out = Vec::new();
        for menu in menus {
            actions(&menu.items, &mut out);
        }
        out
    }

    /// A renamed command would leave an item that does nothing.
    #[test]
    fn every_menu_item_runs_a_command() {
        let _guard = crate::i18n::LanguageGuard::english();
        let menus = menus(&["main".into(), "terminals".into()], Some("main"));
        for (title, action) in all(&menus) {
            let Some(shell) = action.as_any().downcast_ref::<ShellAction>() else { continue };
            let (name, value) = shell.id().split_once(':').map_or((shell.id(), None), |(n, v)| (n, Some(v)));
            let c = crate::commands::find(name).unwrap_or_else(|| panic!("{title}: no command {name:?}"));
            if let Some(v) = value {
                assert!(!crate::commands::shorthand(c, v).is_null(), "{title}: {name} takes no {v:?}");
            }
        }
        assert!(menus.iter().any(|m| m.name == "Window"));
    }

    /// macOS looks the window menu up by its exact name.
    ///
    /// A translated name leaves the app without the window menu: macOS adds
    /// its own items (tiling, the window list) to the menu called "Window".
    #[test]
    fn the_window_menu_keeps_its_name_in_every_language() {
        let _guard = crate::i18n::LanguageGuard::set("zh-CN");
        let menus = menus(&[], None);
        let names: Vec<&str> = menus.iter().map(|m| m.name.as_ref()).collect();
        assert!(names.contains(&"Window"), "the window menu lost its name: {names:?}");
    }

    /// Items show the key the keymap binds to the same command.
    #[cfg(target_os = "macos")]
    #[gpui::test]
    fn menu_items_show_the_shipped_keys(cx: &mut gpui::TestAppContext) {
        let _guard = crate::i18n::LanguageGuard::english();
        let keymap = Keymap::new(cx.read(|cx| crate::keys::parse(crate::keys::DEFAULTS, cx)).unwrap());
        let menus = menus(&[], None);
        let items = all(&menus);
        let key = |title: &str| {
            let (_, action) = items.iter().find(|(t, _)| t == title).unwrap();
            keymap.bindings_for_action(action.as_ref()).next().map(|b| b.keystrokes()[0].unparse(gpui::OperatingSystem::Mac))
        };
        assert_eq!(key("New Tab").as_deref(), Some("cmd-t"));
        assert_eq!(key("Split Right").as_deref(), Some("cmd-d"));
        assert_eq!(key("Settings…").as_deref(), Some("cmd-,"));
        assert_eq!(key("Quit Herdr").as_deref(), Some("cmd-q"));
        assert_eq!(key("Copy").as_deref(), Some("cmd-c"));
        assert_eq!(key("Toggle Sidebar").as_deref(), Some("cmd-b"));
        assert_eq!(key("Minimize").as_deref(), Some("cmd-m"));
    }

    #[gpui::test]
    fn clipboard_items_show_personal_keys(cx: &mut gpui::TestAppContext) {
        let _guard = crate::i18n::LanguageGuard::english();
        let keymap = Keymap::new(cx.read(|cx| crate::keys::parse(r#"{"global":{"cmd-alt-c":"terminal.copy","cmd-alt-v":"terminal.paste"}}"#, cx)).unwrap());
        let items = all(&menus(&[], None));
        for (title, shortcut) in [("Copy", "cmd-alt-c"), ("Paste", "cmd-alt-v")] {
            let (_, action) = items.iter().find(|(name, _)| name == title).unwrap();
            assert_eq!(keymap.bindings_for_action(action.as_ref()).next().unwrap().keystrokes()[0], gpui::KeyBinding::new(shortcut, gpui::NoAction, None).keystrokes()[0]);
        }
    }

    #[test]
    fn the_layout_menu_marks_the_shown_layout() {
        let menus = menus(&["main".into(), "terminals".into()], Some("terminals"));
        let view = menus.iter().find(|m| m.name == "View").unwrap();
        let Some(MenuItem::Submenu(layouts)) = view.items.first() else { panic!("View starts with Layout") };
        let checked: Vec<String> = layouts
            .items
            .iter()
            .filter_map(|i| match i {
                MenuItem::Action { name, checked: true, .. } => Some(name.to_string()),
                _ => None,
            })
            .collect();
        assert_eq!(checked, ["terminals"]);
    }
}
