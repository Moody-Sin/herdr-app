import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { telemetry } from "herdr";

import { MONO, tr } from "../ui.js";

// The mod engine has no Intl: `toLocaleString` ignores the language and
// always answers in English. The date and the time are written here.
const at = (secs) => {
  const d = new Date(secs * 1000);
  const clock = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `${day} ${clock}`;
};

export const privacyPage = {
  // A report as it goes out, one line per line of JSON.
  report(t, id, title, about, report) {
    const lines = JSON.stringify(report, null, 2).split("\n");
    return v_flex()
      .w_full()
      .px(16)
      .py(12)
      .gap(4)
      .child(div().text_size(13.5).font_medium().text_color(t.foreground).child(title))
      .when(Boolean(about), (el) => el.child(div().text_size(12).line_height("17px").text_color(t.muted).child(about)))
      .child(
        v_flex()
          .id(id)
          .mt(4)
          .w_full()
          .min_w(0)
          .p(10)
          .rounded(8)
          .border_1()
          .border_color(t.subtleBorder)
          .bg(t.rail)
          .children(lines.map((l) => div().font_family(MONO).text_size(12).line_height("17px").text_color(t.muted).child(l || " "))),
      );
  },

  privacy(t) {
    const s = telemetry();
    const on = s ? s.setting : this.person.telemetry !== false;
    const why = s?.off_because ? tr("settings.off_for_now", "Off for now: {reason} is set where Herdr started.", { reason: s.off_because }) : null;
    const rows = [
      this.row(
          t,
          tr("settings.share_usage", "Share anonymous usage data"),
          why ?? tr("settings.usage_about", "Once a day: which agents and features you use, how many spaces and tabs, your system and Herdr's version. Never what's in your terminals, never names of files, folders or projects."),
          this.toggle(t, "st-telemetry", on, (_e, cx) =>
            this.change((p) => {
              if (on) p.telemetry = false;
              else delete p.telemetry;
            }, cx, "telemetry"),
          ),
          "telemetry",
      ),
      this.row(
          t,
          tr("settings.what_we_send", "What we send"),
          s && !s.sends ? tr("settings.never_sends", "This build never sends: it's built from source. You can still see what a release would send.") : tr("settings.exactly_this", "Exactly what leaves your computer, word for word."),
          this.button(t, "st-telemetry-show", this.showData ? tr("settings.hide", "Hide") : tr("settings.show", "Show"), (_e, cx) => {
            this.showData = !this.showData;
            cx.notify();
          }),
      ),
    ];
    if (!this.showData) return this.group(t, tr("settings.usage_data", "Usage data"), rows);
    if (!s?.enabled) return this.group(t, tr("settings.usage_data", "Usage data"), rows, tr("settings.telemetry_off", "Nothing is collected or sent while it's off."));
    rows.push(...s.queued.map((r, i) => this.report(t, `st-tq-${i}`, tr("settings.waiting_to_send", "Waiting to send: {day}", { day: r.day }), tr("settings.sent_as_is", "Sent as is, soon."), r)));
    if (s.draft) rows.push(this.report(t, "st-td", tr("settings.today_so_far", "Today so far"), tr("settings.draft_note", "A draft: it changes until the day ends (UTC), then goes out once."), s.draft));
    if (s.last_sent) rows.push(this.report(t, "st-tl", tr("settings.last_sent", "Last sent: {day}", { day: s.last_sent.report.day }), tr("settings.sent_at", "Sent {time}.", { time: at(s.last_sent.at) }), s.last_sent.report));
    return this.group(t, tr("settings.usage_data", "Usage data"), rows);
  },
};
