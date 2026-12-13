import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, updates } from "herdr";
import { MONO, tr } from "../ui.js";

export const updatesPage = {
  stopUpdateCheck() {
    this.updateCheck?.cancel();
    this.updateCheck = null;
    this.asked = null;
  },

  followUpdateCheck(cx) {
    this.updateCheck = cx.timer.after(300, (cx) => {
      if (updates().checking) this.asked = Date.now();
      if (Date.now() - this.asked < 3000) this.followUpdateCheck(cx);
      else this.stopUpdateCheck();
      cx.notify();
    });
  },


  updates(t) {
    const u = updates();
    const a = u.app;
    const c = u.core;
    const checks = !u.off_because && u.checks !== false;
    const at = (secs) => {
      const d = new Date(secs * 1000);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };
    const asked = this.asked && Date.now() - this.asked < 3000;
    const current = !a.ready && !a.available && !c.ready;
    const result = u.checking ? null : u.checked
      ? `${current ? `${asked ? "✓ " : ""}${tr("settings.up_to_date", "Up to date.")} ` : ""}${tr("settings.checked_at", "Checked at {time}.", { time: at(u.checked) })}`
      : u.check_failed
        ? tr("settings.no_check", "No successful check. Check your connection and try again.")
        : u.mode === "off" ? tr("settings.automatic_checks_off", "Automatic checks are off.") : tr("settings.checks_hourly", "Checks for updates every hour.");
    const check = u.checking
      ? div().px(12).py(5).text_size(13).text_color(t.dim).child(tr("settings.checking", "Checking…"))
      : this.button(t, "st-check-updates", tr("settings.check_now", "Check now"), (_e, cx) => {
          this.stopUpdateCheck();
          this.asked = Date.now();
          run("app.check_updates");
          this.followUpdateCheck(cx);
          cx.notify();
        });
    const disabled = tr("settings.updates_disabled_by_env", "Updates are turned off by HERDR_APP_NO_UPDATE.");
    const ready = !u.off_because && a.updates && a.ready;
    const staged = !ready ? null : u.mode === "auto"
      ? tr("settings.ready_installs_on_quit", "{version} is ready. It installs when you quit or restart.", { version: ready })
      : tr("settings.ready_restart_to_install", "{version} is ready. Restart to install it.", { version: ready });
    const appCanDownload = !u.off_because && a.updates && !a.downloading && Boolean(a.available);
    const primaryId = ready ? "st-app-update" : appCanDownload ? "st-app-download" : c.error ? "st-core-retry" : "st-core-update";
    const action = (id, label, callback) =>
      this.button(t, id, label, callback, id === primaryId ? "primary" : "secondary");
    let app;
    if (u.off_because) {
      app = [disabled, null];
    } else if (!a.updates) {
      app = [tr("settings.this_build_updates_with_git", "This build updates with git."), null];
    } else if (a.downloading) {
      app = [a.available ? tr("settings.downloading_version", "Downloading {version}…", { version: a.available }) : tr("settings.downloading", "Downloading…"), null];
    } else if (a.available || a.error) {
      app = [
        a.error ? tr("settings.download_failed", "Download failed. {error}", { error: a.error }) : tr("settings.version_available", "{version} is available.", { version: a.available }),
        a.available ? action("st-app-download", a.error ? tr("settings.try_again", "Try again") : tr("settings.download", "Download"), () => run("app.download_update")) : null,
      ];
    } else {
      app = [null, null];
    }
    const core = u.off_because
      ? [tr("settings.core_updates_off", "In-app core updates are off."), null]
      : c.managed
        ? [tr("settings.managed_by", "Managed by {manager}: update it there.", { manager: c.managed }) + (c.ready ? ` ${tr("settings.available", "{version} is available.", { version: c.ready })}` : ""), null]
        : c.updating
          ? [tr("settings.updating_terminals", "Updating… your terminals keep running."), null]
          : c.error
            ? [tr("settings.update_failed", "The update failed: {error}", { error: c.error }), action("st-core-retry", tr("settings.try_again", "Try again"), () => run("app.update_core"))]
            : c.ready
              ? [tr("settings.core_version_available", "{version} is available. Your terminals keep running through the update.", { version: c.ready }), action("st-core-update", tr("settings.update_core", "Update herdr-core"), () => run("app.update_core"))]
              : checks
                ? [null, null]
                : [tr("settings.no_core_release_checks", "This build does not check for new core releases."), null];

    const version = (label, value) => h_flex().items_center().gap(6).child(label)
      .when(Boolean(value), el => el.child(div().font_family(MONO).text_size(12).text_color(t.dim).child(value)));
    const descriptions = {
      auto: tr("settings.mode_auto_hint", "Checks hourly and installs downloaded updates when you quit or restart."),
      notify: tr("settings.mode_notify_hint", "Checks hourly. You choose when to download and restart."),
      off: tr("settings.mode_off_hint", "Checks only when you choose Check now."),
    };
    return v_flex().w_full().gap(20)
      .when(checks, (el) => el.child(this.group(t, tr("settings.update_mode", "Update mode"), [
        this.row(t, tr("settings.app_updates", "App updates"), descriptions[u.mode], this.segmented(t, "st-updates", [
          ["auto", tr("settings.mode_auto", "Automatic"), "auto"], ["notify", tr("settings.mode_notify", "Notify only"), "notify"], ["off", tr("settings.mode_off", "Off"), "off"],
        ], u.mode, (value, cx) => this.change((p) => {
          if (value === "auto") delete p.updates;
          else p.updates = value;
        }, cx, "updates")), "updates"),
        this.row(t, tr("settings.check_for_updates", "Check for updates"), result, check),
      ])))
      .child(this.group(t, "Herdr", [
        this.row(t, version("Herdr", a.version), [app[0], staged].filter(Boolean).join(" "), h_flex().max_w_full().flex_wrap().gap(8)
          .child(this.button(t, "st-whats-new", tr("settings.whats_new", "What's new"), () => run("app.whats_new")))
          .when(Boolean(app[1]), (el) => el.child(app[1]))
          .when(Boolean(ready), (el) => el.child(action("st-app-update", tr("settings.restart_to_update", "Restart to update"), () => run("app.update"))))),
      ]))
      .child(this.group(t, "herdr-core", [
        this.row(t, version("herdr-core", c.version), core[0], core[1]),
      ]));
  },
};
