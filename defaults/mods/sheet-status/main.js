import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, theme, translate } from "herdr";

const tr = (key, fallback, args) => {
  const text = typeof translate === "function" ? translate(key, args) : key;
  return String(text === key ? (fallback ?? "") : text).replace(/\{(\w+)\}/g, (whole, name) => String(args?.[name] ?? whole));
};

export default class SheetStatus extends View {
  render() {
    const t = theme();
    const space = spaces().find(s => s.active);
    const list = agents();
    const needs = list.filter(a => a.status === "blocked").length;
    return h_flex().size_full().px(14).gap(16).items_center().text_size(11.8).text_color(t.muted)
      .when(Boolean(space?.branch), el => el.child(h_flex().min_w(0).gap(6).items_center()
        .child(svg("mods/workspace-chrome/branch.svg").size(13).flex_none())
        .child(div().min_w(0).truncate().child(space.branch))))
      .child(h_flex().flex_none().gap(6).items_center().child(div().size(6).rounded(3).bg(t.dim))
        .child(list.length === 1 ? tr("sheet.status_agent_one", "{count} agent", { count: list.length }) : tr("status.agents_plural", "{count} agents", { count: list.length }))
        .when(needs > 0, el => el.child(div().text_color(t.blocked).child(needs === 1 ? tr("sheet.status_needs_one", "· {count} needs you", { count: needs }) : tr("status.needs_you_plural", "· {count} need you", { count: needs })))));
  }
}
