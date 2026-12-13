import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { tr } from "../ui.js";

export const keyboardPage = {
  keyboard(t) {
    const choices = [
      ["auto", tr("settings.option_auto", "Automatic (Alt on US keyboards)")],
      ["on", tr("settings.option_alt", "Alt")],
      ["off", tr("settings.option_type", "Types characters")],
      ["left", tr("settings.option_left", "Left Option is Alt")],
      ["right", tr("settings.option_right", "Right Option is Alt")],
    ];
    const rows = choices.map(([value, label], i) => {
      const on = (this.person.option_as_alt ?? "auto") === value;
      return h_flex()
        .id(`st-option-${value}`)
        .gap(10)
        .min_h(52)
        .px(16)
        .py(12)
        .items_center()
        .when(i === 0, (el) => el.rounded_t(10))
        .when(i === choices.length - 1, (el) => el.rounded_b(10))
        .cursor_pointer()
        .hover((s) => s.bg(t.rowHover))
        .on_click((_e, cx) => this.change((p) => { p.option_as_alt = value; }, cx, "option"))
        .child(div().text_color(on ? t.accent : t.muted).child(on ? "◉" : "○"))
        .child(div().text_size(13.5).font_medium().text_color(t.foreground).child(label));
    });
    if (this.settingsErrors?.option) rows.push(div().px(16).py(8).child(this.notice(t, this.settingsErrors.option)));
    return this.group(t, tr("settings.option_key", "Option key"), rows, tr("settings.option_hint", "Use Option for terminal shortcuts or to type accents and special characters."));
  },
};
