import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { MONO, tr } from "../ui.js";
import { playSound, run, window } from "herdr";

export const alertsPage = {
  alerts(t) {
    const sounds = this.person.sounds ?? {};
    const on = sounds.enabled !== false;
    const file = (f) => (f ? div().font_family(MONO).child(f.split(/[\\/]/).pop()) : tr("settings.using_herdr_sound", "Herdr's sound"));
    return v_flex().w_full().gap(26)
      .child(this.group(t, tr("settings.sounds", "Sounds"), [
        this.row(
          t,
          tr("settings.play_sounds", "Play sounds"),
          tr("settings.sounds_hint", "When an agent needs you, and when one finishes while you're not looking. A note shows in the corner either way."),
          this.toggle(t, "st-sounds", on, (_e, cx) => this.change((p) => (p.sounds = { ...(p.sounds ?? {}), enabled: !on }), cx, "sounds")),
          "sounds",
        ),
        this.row(t, tr("settings.agent_needs", "An agent needs you"), file(sounds.blocked), this.button(t, "st-play-blocked", tr("settings.play", "Play"), () => playSound("blocked"))),
        this.row(t, tr("settings.agent_finished", "An agent finished"), file(sounds.done), this.button(t, "st-play-done", tr("settings.play", "Play"), () => playSound("done"))),
      ], tr("common.sounds_hint", "Want your own sounds? Ask your agent to set sounds.done and sounds.blocked in settings.json to an MP3.")))
      .child(this.group(t, tr("settings.notifications", "Notifications"), [
        this.row(
          t,
          tr("settings.show_notifications", "Show notifications"),
          tr("settings.show_notifications_hint", "Choose where Herdr shows app and agent alerts."),
          this.segmented(t, "st-notifications", [
            ["in_app", tr("settings.in_app", "In-app"), "in_app"], ["system", tr("settings.notification_system", "System"), "system"],
          ], this.person.notifications ?? "in_app", (value, cx) => this.change((p) => {
            if (value === "in_app") delete p.notifications;
            else p.notifications = value;
          }, cx, "notifications")),
          "notifications",
        ),
        this.row(
          t,
          tr("settings.test_notification", "Send a test notification"),
          window()?.platform === "macos"
            ? tr("settings.test_notification_mac", "macOS may ask for permission the first time.")
            : tr("settings.test_notification_hint", "See how a notification shows outside Herdr."),
          this.button(t, "st-test-notification", tr("common.send", "Send"), () => run("app.test_notification")),
        ),
      ]));
  },
};
