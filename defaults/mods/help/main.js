// The keybind list (Herdr's prefix+?), grouped, filterable by typing.
// Reads keys.json through keys(); edit keys.json to change any of them.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { keys, props, closeOverlay, theme, translate } from "herdr";

const tr = (key, fallback, args) => {
  const text = typeof translate === "function" ? translate(key, args) : key;
  return String(text === key ? (fallback ?? "") : text).replace(/\{(\w+)\}/g, (whole, name) => String(args?.[name] ?? whole));
};

const GROUPS = [
  ["help.group.spaces", "spaces", /^space\./],
  ["help.group.tabs", "tabs", /^tab\./],
  ["help.group.panes", "panes", /^pane\./],
  ["help.group.agents", "agents", /^agent\./],
  ["help.group.terminal", "terminal", /^terminal\.|^send:/],
  ["help.group.window", "window", /./],
];

// A command's own name is the person's own text: it stays as it is.
function label(action) {
  if (action.startsWith("send:")) return tr("help.action.send", "type {text}", { text: JSON.stringify(action.slice(5)) });
  const [name, arg] = action.split(":");
  const words = tr(`help.action.${name}`, name.replace(/[._]/g, " "));
  return arg ? `${words} ${arg}` : words;
}

export default class Help extends View {
  init(_props, cx) {
    this.filter = "";
    this.input = InputState.new({ placeholder: tr("help.placeholder", "Type to filter…") });
    this.input.on("change", (_e, cx) => { this.filter = this.input.value(); cx.notify(); });
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    this.handle = cx.focus_handle();
  }

  render(cx) {
    const t = theme();
    const f = this.filter.toLowerCase();
    const all = keys().filter((k) => !f || k.keys.includes(f) || label(k.action).includes(f));
    const seen = new Set();
    const groups = GROUPS.map(([key, name, re]) => {
      const rows = all.filter((k) => !seen.has(k) && re.test(k.action) && (seen.add(k) || true));
      return [key, name, rows];
    }).filter(([, , rows]) => rows.length > 0);
    return v_flex()
      .id("help")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") return closeOverlay(props().overlay);
      })
      .size_full()
      .min_h(0)
      .p(18)
      .gap(14)
      .bg(t.popover)
      .text_size(12)
      .child(
        h_flex()
          .h(22)
          .items_center()
          .justify_between()
          .child(div().text_size(15).font_semibold().text_color(t.foreground).child(tr("help.title", "Keybinds")))
          .child(div().id("help-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => closeOverlay(props().overlay)).child(tr("common.esc", "Esc"))),
      )
      .child(Input.new(this.input).h(36).flex_none().px(10).rounded(9).border_1().border_color(t.accent).bg(t.background).text_size(12.8).text_color(t.foreground))
      .child(
        v_flex()
          .flex_1()
          .min_h(0)
          .overflow_y_scrollbar()
          .py(2)
          .gap(10)
          .children(
            groups.map(([key, name, rows]) =>
              v_flex()
                .gap(2)
                .child(div().text_size(11.5).font_medium().text_color(t.dim).child(tr(key, name)))
                .children(
                  rows.map((k) =>
                    h_flex()
                      .h(32)
                      .px(8)
                      .rounded(7)
                      .items_center()
                      .child(div().w(190).text_color(t.accent).child(k.keys + (k.section !== "global" ? `  (${tr(`help.section.${k.section}`, k.section)})` : "")))
                      .child(div().text_color(t.foreground).child(label(k.action))),
                  ),
                ),
            ),
          ),
      );
  }
}
