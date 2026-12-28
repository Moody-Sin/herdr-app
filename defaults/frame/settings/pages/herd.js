import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Popup } from "gpui-base";
import { MONO, tr } from "../ui.js";
import { hc, exec, run, updates, settings, shared, openOverlay, window } from "herdr";

async function herdCommand(args) {
  const r = await hc(["--json", ...args]);
  let value;
  try { value = JSON.parse(r.stdout || r.stderr); } catch {}
  if (r.code === 0 && value) return value;
  throw Object.assign(new Error(value?.error?.message ?? (r.stderr || r.stdout || tr("herd.core_no_answer", "Herdr core didn't answer.")).trim()),
    { kind: value?.error?.kind });
}

function accessLabel(member) {
  return member.outbound === "everyone" && !member.expires_at ? tr("herd.full_access", "Full access") : tr("herd.limited_access", "Limited access");
}

function herdAddAction(status) {
  if (!status || status.error || status.equivocated || ["removed", "equivocated"].includes(status.sync_state)) return null;
  if (status.joined === false) return "setup";
  if (status.joined && status.admin && status.sync_state === "connected" && !["cut", "expired"].includes(status.relay_state)) return "invite";
  return null;
}

export const herdEnabled = () => Boolean(shared("herd.enabled"));

export const herdPage = {
  initHerd() {
    this.machineList = null;
    this.machineBusy = {};
    this.machineResults = {};
    this.wslDistros = [];
    this.renameInput = InputState.new();
    this.renameInput.on("focus", (_e, cx) => { this.renameFocused = true; cx.notify(); });
    this.renameInput.on("blur", (_e, cx) => { this.renameFocused = false; cx.notify(); });
    this.renameInput.on("change", (_e, cx) => {
      if (this.machineEdit?.action === "rename") this.machineEdit.name = this.renameInput.value();
      cx.notify();
    });
    this.renameInput.on("submit", (_e, cx) => {
      const edit = this.machineEdit;
      if (edit?.action === "rename") this.machineAction(edit.machine, "rename", cx, edit.name);
    });
  },

  enterHerd(cx) {
    cx.spawn(async (cx) => {
      await Promise.all([this.loadMachines(), window()?.platform === "windows" && this.loadWsl()]);
      cx.notify();
    });
    this.machinePoll = cx.timer.every(3000, (cx) => {
      if (this.section !== "machines" || !window()?.visible || this.herdBusy || Object.keys(this.machineBusy).length) return;
      cx.spawn(async (cx) => {
        await this.loadMachines();
        cx.notify();
      });
    });
  },

  leaveHerd() {
    this.machinePoll?.cancel();
    this.machinePoll = null;
    this.copyReset?.cancel();
    this.copyReset = null;
    this.copied = null;
  },

  cancelHerdEdit() {
    if (!this.machineEdit && !this.herdConfirm) return false;
    this.machineEdit = null;
    this.herdConfirm = null;
    return true;
  },

  copyHerdText(text, cx) {
    cx.write_to_clipboard(text);
    this.copyReset?.cancel();
    this.copied = text;
    this.copyReset = cx.timer.after(1800, (cx) => {
      this.copied = null;
      cx.notify();
    });
    cx.notify();
  },

  openMachineAdd(tab, herdSsh) {
    const { width } = globalThis.window.viewport_size();
    const zoom = settings().zoom;
    this.closeWindow();
    openOverlay({
      mod: "machine-add", kind: "dialog", modal: true,
      width: Math.min(920, Math.max(1, width / zoom - 24)),
      props: { from: "settings", tab, herdSsh },
    });
  },

  loadMachines() {
    if (!this.machineLoad) {
      this.machineLoad = this.readMachines().finally(() => { this.machineLoad = null; });
    }
    return this.machineLoad;
  },

  async readMachines() {
    const herd = herdEnabled() ? herdCommand(["network", "status"]).catch(error => ({ error })) : Promise.resolve(null);
    try {
      const r = await hc(["machine", "ls", "--json"]);
      if (r.code !== 0) throw new Error(r.stderr || r.stdout || tr("settings.machines_error", "Couldn't read machines."));
      const list = JSON.parse(r.stdout).machines;
      if (!Array.isArray(list)) throw new Error(tr("settings.machines_error", "Couldn't read machines."));
      this.machineList = list;
      this.machineError = null;
    } catch (e) {
      this.machineError = String(e);
    } finally {
      this.herd = await herd;
    }
  },

  async refreshMachines() {
    await this.machineLoad;
    await this.loadMachines();
  },

  async loadWsl() {
    try {
      const w = await exec("wsl.exe", ["--list", "--quiet"]);
      if (w.code !== 0) throw new Error(w.stderr || w.stdout || `wsl.exe exited with ${w.code}`);
      this.wslListError = null;
      this.wslDistros = w.stdout
        .split(/\r?\n/)
        .map((s) => s.replace(/\0/g, "").trim())
        .filter((s, i, all) => s && !["docker-desktop", "docker-desktop-data"].includes(s.toLowerCase()) && all.findIndex((d) => d.toLowerCase() === s.toLowerCase()) === i);
    } catch (e) { this.wslListError = tr("settings.wsl_list_error", "Couldn't list WSL distros: {error}", { error: String(e) }); }
  },

  machineAction(machine, action, cx, name) {
    if (this.machineBusy[machine]) return;
    if (action === "rename" && (!name?.trim() || name.trim() === machine)) return;
    this.machineBusy[machine] = action;
    delete this.machineResults[machine];
    this.machineEdit = null;
    this.handle.focus();
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const args = ["machine", action, machine];
        if (action === "rename") args.push(name.trim());
        const r = await hc(args);
        let payload = null;
        try { payload = JSON.parse(r.stdout || r.stderr); } catch {}
        if (r.code !== 0) throw new Error(payload?.error?.message || (r.stderr || r.stdout || tr("settings.action_failed", "It didn't work.")).trim());
        const message = action === "update"
          ? (payload?.version
            ? tr("settings.updated_machine_to", "Updated {machine} to hc {version}; its terminals kept running.", { machine, version: payload.version })
            : tr("settings.updated_machine", "Updated {machine}; its terminals kept running.", { machine }))
          : action === "rename"
            ? tr("settings.renamed_machine", "Renamed {from} to {to}.", { from: machine, to: name.trim() })
            : tr("settings.removed_machine", "Removed {machine}; its terminals keep running there.", { machine });
        if (action === "update") this.machineResults[machine] = { message, ok: true };
        else this.machineNotice = message;
      } catch (e) {
        this.machineResults[machine] = { message: String(e), ok: false };
      } finally {
        await this.refreshMachines();
        delete this.machineBusy[machine];
        cx.notify();
      }
    });
  },

  olderCore(remote, local) {
    const parse = (v) => /^(\d+)\.(\d+)\.(\d+)(?:-([^+]+))?(?:\+.*)?$/.exec(v ?? "");
    const a = parse(remote), b = parse(local);
    if (!a || !b) return false;
    for (let i = 1; i <= 3; i++) {
      if (+a[i] !== +b[i]) return +a[i] < +b[i];
    }
    if (!a[4] || !b[4]) return Boolean(a[4] && !b[4]);
    const x = a[4].split("."), y = b[4].split(".");
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === y[i]) continue;
      if (x[i] === undefined || y[i] === undefined) return x[i] === undefined;
      const xn = /^\d+$/.test(x[i]), yn = /^\d+$/.test(y[i]);
      return xn && yn ? +x[i] < +y[i] : xn !== yn ? xn : x[i] < y[i];
    }
    return false;
  },

  machineRow(t, m, localVersion) {
    const busy = this.machineBusy[m.name];
    const edit = this.machineEdit?.machine === m.name ? this.machineEdit : null;
    const stateLabel = {
      connected: tr("settings.connected", "Connected"),
      online: tr("herd.online", "Online"),
      connecting: tr("spaces.state_connecting", "connecting"),
      reconnecting: tr("spaces.state_reconnecting", "reconnecting"),
      needs_update: tr("spaces.state_needs_update", "needs update"),
      needs_login: tr("common.needs_login_state", "needs a login"),
      asleep: tr("spaces.state_asleep", "asleep"),
      unavailable: tr("spaces.state_unavailable", "unavailable"),
      offline: tr("spaces.state_offline", "offline"),
      unreachable: tr("spaces.state_unreachable", "unreachable"),
    }[m.state] ?? tr("spaces.state_unknown", "unknown");
    const color = ["connected", "online"].includes(m.state) ? t.ansi2 : ["connecting", "reconnecting"].includes(m.state) ? t.working : t.blocked;
    const result = this.machineResults[m.name];
    const members = herdEnabled() ? this.herd?.members ?? [] : [];
    const shadow = m.shadows_network && members.find(member => member.name === m.shadows_network);
    const controls = h_flex().max_w_full().flex_wrap().gap(6).items_center();
    if (busy) controls.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900)).child(div().text_size(12).text_color(t.muted).child(busy === "update" ? tr("settings.machine_updating", "Updating…") : busy === "rename" ? tr("settings.machine_renaming", "Renaming…") : tr("settings.machine_removing", "Removing…")));
    else {
      if (shadow) {
        if (!this.herdBusy) controls.child(this.button(t, `st-switch-${m.name}`, tr("herd.switch_to_herd", "Switch to herd"), (_e, cx) => {
          this.herdAction(["machine", "rm", "--ssh", m.name], cx, "ssh:" + m.name);
        }));
      } else if (herdEnabled() && this.herd?.admin && !members.some(member => member.name === m.name)) {
        controls.child(this.button(t, `st-add-herd-${m.name}`, tr("herd.add_to_herd", "Add to herd"), () => this.openMachineAdd("invite", {
          name: m.name, target: m.target, existing: true,
        })));
      }
      if (this.olderCore(m.version, localVersion)) controls.child(this.button(t, `st-m-update-${m.name}`, tr("settings.update", "Update"), (_e, cx) => this.machineAction(m.name, "update", cx)));
      for (const [action, label] of [["rename", tr("settings.rename", "Rename")], ["rm", tr("settings.remove_short", "Remove")]]) {
        if (action === "rm" && (shadow || edit?.action === "rm")) continue;
        controls.child(this.button(t, `st-m-${action}-${m.name}`, label, (_e, cx) => {
          this.machineEdit = { machine: m.name, action, name: m.name };
          if (action === "rename") {
            this.renameInput.set_value(m.name);
            this.renameInput.set_selected_range({ start: 0, end: encodeURIComponent(m.name).replace(/%[0-9A-F]{2}/g, "_").length });
            this.renameFocused = true;
            this.renameInput.focus();
          }
          cx.notify();
        }, action === "rm" ? "danger" : "secondary"));
      }
    }
    const row = v_flex().w_full().min_h(54).px(16).py(12).gap(8)
      .child(h_flex().gap(12).items_center().flex_wrap()
        .child(this.iconBox(t, "server"))
        .child(v_flex().flex_grow(1).flex_basis(130).min_w(0).gap(3)
          .child(h_flex().gap(6).items_center()
            .child(div().text_size(13.5).font_medium().text_color(t.foreground).child(m.name))
            .child(this.pill(t, "SSH")))
          .child(div().text_size(12).line_height("17px").text_color(t.muted).child(`${m.target ?? ""}${shadow ? " · " + tr("herd.also_in_herd", "Also in your herd") : ""} · ${stateLabel} · ${m.version ? `hc ${m.version}` : tr("settings.hc_version_unknown", "hc version unknown")}`)))
        .when(m.keeps_running_after_logout === false, el => el.child(div().id(`st-m-logout-${m.name}`)
          .text_color(t.danger).cursor_pointer().tooltip(tr("settings.disconnect_hint", "Agents stop when you disconnect. Click for the fix."))
          .on_click(() => this.openMachineAdd("ssh")).child("⚠")))
        .child(controls.flex_none())
        .child(div().w(7).h(7).flex_none().rounded(4).bg(color)));
    if (m.state === "needs_login") {
      const command = `hc machine login ${m.name}`;
      row.child(v_flex().gap(5)
        .child(div().text_size(12.5).text_color(t.danger).child(tr("common.needs_login", "needs a login: run")))
        .child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).text_size(12.5).font_family(MONO).text_color(t.foreground).child(command))
          .child(this.button(t, `st-m-login-copy-${m.name}`, this.copied === command ? tr("settings.copied", "Copied") : tr("settings.copy", "Copy"), (_e, cx) => {
            this.copyHerdText(command, cx);
          }))));
    }
    if (busy === "update") row.child(div().text_size(12.5).text_color(t.dim).child(tr("settings.core_copying", "Copying this computer's herdr-core. Its terminals keep running.")));
    if (edit && !busy) {
      const cancelEdit = (_e, cx) => { this.machineEdit = null; this.handle.focus(); cx.notify(); };
      if (edit.action === "rm") row.child(this.confirmStrip(t, `st-m-rm-${m.name}-strip`,
        tr("settings.remove_question", "Remove {name}? Its terminals keep running there.", { name: m.name }), cancelEdit,
        (_e, cx) => this.machineAction(m.name, "rm", cx)));
      else row.child(v_flex().gap(6)
        .child(div().text_size(12).text_color(t.dim).child(tr("settings.rename_hint", "New name (addresses using the old name stop working)")))
        .child(h_flex().gap(6).items_center()
          .child(div().flex_1().min_w(0).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .child(Input.new(this.renameInput).w_full().h(32).px(10).rounded(7).border_1()
              .border_color(this.renameFocused ? t.accent : t.input).bg(t.rail).text_size(13).text_color(t.foreground)))
          .child(this.button(t, `st-m-cancel-${m.name}`, tr("settings.cancel", "Cancel"), cancelEdit)).child(this.button(t, `st-m-save-${m.name}`, tr("settings.save", "Save"), (_e, cx) => this.machineAction(m.name, "rename", cx, edit.name)))));
    }
    if (result) row.child(div().text_size(12.5).text_color(result.ok ? t.ansi2 : t.danger).child(result.message));
    const error = this.herdErrors?.["ssh:" + m.name];
    if (error) row.child(this.notice(t, error));
    return row;
  },

  selectWsl(value, cx) {
    const now = this.person.wsl ?? null;
    this.picking = null;
    this.handle.focus();
    if (now === value) {
      cx.notify();
      return;
    }
    // Saved at once: the next start applies it, and Setup installs hc or offers a retry there.
    this.change((p) => {
      if (value === null) delete p.wsl;
      else p.wsl = value;
    }, cx, "wsl");
  },

  wslButton(t) {
    const open = this.picking === "wsl";
    const label = this.person.wsl ? `${this.person.wsl} (WSL)` : tr("settings.windows", "Windows");
    const trigger = h_flex()
      .id("st-wsl-button")
      .min_w(140)
      .px(12)
      .py(5)
      .gap(8)
      .items_center()
      .justify_between()
      .rounded(7)
      .border_1()
      .border_color(open ? t.accent : t.border)
      .bg(t.control)
      .cursor_pointer()
      .hover((s) => s.bg(t.controlHover))
      .child(div().text_size(13).text_color(t.foreground).child(label))
      .child(svg("mods/workspace-chrome/chevron-down.svg").size(12).text_color(t.muted));
    trigger.on_click((_e, cx) => {
      this.picking = open ? null : "wsl";
      if (open) this.handle.focus();
      cx.notify();
    });
    return Popup.new("st-wsl-popover", trigger)
      .when(open, (el) => el.content(this.wslList(t)));
  },

  wslList(t) {
    const now = this.person.wsl ?? null;
    const distros = [...this.wslDistros];
    if (now && !distros.includes(now)) distros.unshift(now);
    const choices = [[null, tr("settings.windows", "Windows")], ...distros.map((d) => [d, `${d} (WSL)`])];
    return v_flex()
      .id("st-wsl-list")
      .on_mouse_down_out((_e, cx) => { this.picking = null; cx.notify(); })
      .min_w(140)
      .mt(4)
      .p(4)
      .rounded(8)
      .border_1()
      .border_color(t.border)
      .bg(t.card)
      .shadow_md()
      .children(
        choices.map(([value, label]) => {
          const on = now === value;
          return h_flex()
            .id(`st-wsl-${value ?? "windows"}`)
            .px(10)
            .py(6)
            .gap(12)
            .items_center()
            .justify_between()
            .rounded(6)
            .cursor_pointer()
            .hover((s) => s.bg(t.rowHover))
            .on_click((_e, cx) => this.selectWsl(value, cx))
            .child(div().text_size(13).text_color(on ? t.foreground : t.muted).child(label))
            .when(on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(12).text_color(t.accent)));
        }),
      );
  },

  machineHeaderAction(t) {
    if (!herdEnabled()) return this.primaryButton(t, "st-m-add", `+ ${tr("settings.add_machine", "Add a machine")}`, () => this.openMachineAdd("ssh"));
    const action = herdAddAction(this.herd);
    if (action === "setup") return this.primaryButton(t, "st-herd-setup", tr("herd.set_up", "Set up"), () => this.openMachineAdd());
    return this.primaryButton(t, "st-herd-invite", `+ ${tr("settings.add_machine", "Add a machine")}`, () => this.openMachineAdd(action === "invite" ? undefined : "ssh"));
  },

  herdStatus(t) {
    const status = this.herd;
    let title = tr("herd.reading_status", "Reading herd status…");
    let subtitle = "";
    let color = t.dim;
    let cloud = false;
    let paused = false;
    if (status?.error) {
      const unsupported = ["usage", "unknown_method", "method_not_found"].includes(status.error.kind);
      title = unsupported ? tr("settings.update_core", "Update herdr-core") : tr("herd.status_unavailable", "Herd status unavailable");
      subtitle = unsupported ? tr("herd.update_core_hint", "Install the latest herdr-core to use Your herd.") : status.error.message;
    } else if (status?.sync_state === "removed") {
      title = tr("herd.removed", "Removed");
      subtitle = tr("herd.removed_hint", "This computer was removed from the herd and needs a new invite to rejoin.");
      color = t.blocked;
    } else if (status?.equivocated || status?.sync_state === "equivocated") {
      title = tr("herd.quarantined", "Quarantined");
      subtitle = tr("herd.conflict_detected", "Network conflict detected");
      color = t.blocked;
    } else if (status?.joined) {
      if (status.relay_state === "cut" || status.relay_state === "expired") {
        paused = true;
        title = tr("herd.relay_paused", "Relay access paused");
        color = t.working;
        cloud = true;
        subtitle = tr("herd.relay_paused_hint", "Check your account to restore relay access.");
      } else if (status.sync_state === "kx_mismatch") {
        title = tr("herd.update_needed", "Update needed");
        color = t.working;
        subtitle = tr("herd.update_needed_hint", "Update herdr-core to sync.");
      } else if (status.sync_state === "connected") {
        title = tr("settings.connected", "Connected");
        color = t.ansi2;
        cloud = status.mode === "hosted";
        const relay = status.relays?.[0]?.replace(/^https?:\/\//, "").replace(/\/$/, "");
        subtitle = cloud ? "Herdr Cloud" : [tr("herd.self_hosted", "Self-hosted"), relay].filter(Boolean).join(" · ");
      } else {
        title = tr("herd.offline", "Offline");
        subtitle = tr("herd.reconnecting", "Reconnecting to herd…");
      }
    } else if (status?.joined === false) {
      title = tr("herd.set_up_your_herd", "Set up your herd");
      subtitle = tr("herd.set_up_your_herd_hint", "Connect another computer or your phone.");
    }

    const subRow = h_flex().gap(6).items_center().flex_wrap()
      .when(Boolean(subtitle), el => el.child(div().text_size(12).text_color(t.muted).child(subtitle)))
      .when(cloud, el => el
        .when(Boolean(subtitle), r => r.child(div().text_size(12).text_color(t.dim).child("·")))
        .child(div().id("st-herd-cloud").text_size(12).text_color(t.accent).cursor_pointer()
          .hover(s => s.opacity(0.8)).on_click((_e, cx) => cx.open_url("https://cloud.herdr.dev"))
          .child("cloud.herdr.dev ↗")));
    return v_flex().gap(5).rounded(11).border_1().border_color(paused ? t.working + "60" : t.subtleBorder)
      .bg(t.card)
      .child(h_flex().w_full().px(16).py(14).gap(12).items_center().justify_between()
        .child(h_flex().gap(10).items_center().flex_1().min_w(0)
          .child(div().size(8).flex_none().rounded_full().bg(color))
          .child(v_flex().gap(3).flex_1().min_w(0)
            .child(div().text_size(13.5).font_semibold().text_color(t.foreground).child(title))
            .child(subRow))))
      .when(status?.joined && !status.admin, el => el.child(div().px(16).pb(12).text_size(12).text_color(t.muted).child(tr("herd.limited_admin_hint", "Limited access · only herd admins can invite devices and manage access."))));
  },

  herdAction(args, cx, key) {
    if (this.herdBusy) return;
    const errors = this.herdErrors ??= {};
    delete errors[key];
    this.herdBusy = true;
    cx.notify();
    cx.spawn(async cx => {
      try {
        await herdCommand(args);
        await this.refreshMachines();
        if (args[1] === "rm" && !args.includes("--ssh") && this.stack?.at(-1)?.key === args[2]) this.popPage(cx);
      } catch (error) {
        errors[key] = error.message;
      } finally {
        this.herdBusy = false;
        cx.notify();
      }
    });
  },

  memberRow(t, member, machines, device = false) {
    const machine = machines.find(m => m.key === member.key || m.shadows_network === member.name);
    const online = ["connected", "online"].includes(machine?.state) || Boolean(device && member.core_id);
    const limited = member.outbound !== "everyone" || Boolean(member.expires_at);
    const status = member.blocked ? tr("herd.blocked", "Blocked") : online ? tr("herd.online", "Online") : tr("herd.offline", "Offline");
    return h_flex().id("st-device-" + member.key).w_full().min_h(44).px(14).py(9).gap(10).items_center()
      .cursor_pointer().hover(s => s.bg(t.rowHover))
      .on_click((_e, cx) => {
        this.pushDevice(member, cx);
      })
      .child(this.iconBox(t, device ? "smartphone" : "server"))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().gap(6).items_center()
          .child(div().min_w(0).truncate().text_size(13).font_medium().text_color(t.foreground).child(member.name))
          .when(limited, el => el.child(this.pill(t, tr("herd.limited", "Limited"), "warn"))))
        .child(h_flex().gap(6).items_center().flex_wrap().text_size(11.5).text_color(t.muted)
          .child(device ? accessLabel(member) : tr("herd.your_herd", "Your herd"))
          .when(Boolean(machine?.version), el => el.child(div().font_family(MONO).child("· hc " + machine.version)))))
      .child(h_flex().flex_none().items_center().gap(8)
        .child(div().size(7).rounded_full().bg(member.blocked ? t.blocked : online ? t.ansi2 : t.dim))
        .child(div().text_size(11.5).text_color(t.dim).child(status))
        .child(svg("mods/workspace-chrome/chevron-right.svg").size(14).text_color(t.dim)));
  },

  deviceDetail(t, member) {
    const machines = (this.herd.members ?? []).filter(m => !m.blocked && m.inbound !== "nobody");
    const all = member.outbound === "everyone";
    const limited = !all || Boolean(member.expires_at);
    const scope = new Set((member.outbound ?? "").split(","));
    const selected = machine => all || scope.has(machine.name) || scope.has(machine.key);
    const canChange = this.herd.admin && !this.herdBusy;
    const lastAdmin = member.admin && this.herd.members.filter(m => m.admin && !m.expires_at).length <= 1;
    const key = member.fingerprint ?? member.key;
    const adminKey = "admin:" + member.key;
    const scopeKey = "scope:" + member.key;
    const expiryKey = "expiry:" + member.key;
    const access = (key, args, cx) => this.herdAction(["machine", "access", member.key, ...args], cx, key);
    const error = key => this.herdErrors?.[key];
    const admin = this.toggle(t, "st-device-admin", member.admin, canChange && !lastAdmin && !limited
      ? (_e, cx) => access(adminKey, ["--admin", member.admin ? "off" : "on"], cx) : undefined);
    const accessRows = [
      this.row(t, limited ? tr("herd.limited_access", "Limited access") : tr("herd.full_access", "Full access"),
        limited ? tr("herd.limited_access_hint", "Access can be limited by machine or expiry.") : tr("herd.full_access_hint", "Every machine, no end"), div()),
      this.row(t, tr("herd.manage_herd", "Manage the herd"), lastAdmin ? tr("herd.last_admin_hint", "At least one admin is required.") : limited ? tr("herd.admin_full_access_hint", "Admins need full access with no expiry.") : "", admin),
    ];
    if (error(adminKey)) accessRows.push(div().px(16).py(8).child(this.notice(t, error(adminKey))));
    if (machines.length) {
      const editable = this.herd.admin && !member.admin;
      accessRows.push(v_flex().gap(6).px(16).py(12)
        .child(div().text_size(12).font_medium().text_color(t.muted).child(tr("herd.can_reach", "Can reach these machines")))
        .when(!editable, el => el.child(div().text_size(12).text_color(t.dim)
          .child(machines.filter(selected).map(machine => machine.name).join(", ") || tr("herd.none", "None"))))
        .when(editable, el => el.child(v_flex().children(machines.map(machine => {
          const on = selected(machine);
          return h_flex().id("st-device-scope-" + machine.key).gap(9).items_center()
            .px(8).py(5).rounded(6).text_size(12.5).text_color(t.foreground)
            .when(canChange, row => row.cursor_pointer().hover(s => s.bg(t.rowHover)).on_click((_e, cx) => {
              const keys = machines.filter(other => other.key === machine.key ? !on : selected(other)).map(other => other.key);
              const outbound = keys.length === machines.length ? "everyone" : keys.join(",") || "off";
              access(scopeKey, ["--outbound", outbound], cx);
            }))
            .child(div().size(16).flex_none().rounded(4).flex().justify_center().items_center()
              .bg(on ? t.accent : t.control).border_1().border_color(on ? t.accent : t.border)
              .when(on, box => box.child(svg("mods/workspace-chrome/check.svg").size(11).text_color(t.accent_foreground))))
            .child(machine.name);
        }))))
        .when(Boolean(error(scopeKey)), el => el.child(this.notice(t, error(scopeKey)))));
    }
    if (member.expires_at) {
      const days = Math.max(0, Math.ceil((member.expires_at - Date.now() / 1000) / 86400));
      const expiry = this.herd.admin ? h_flex().gap(6).flex_wrap()
        .child(this.button(t, "st-device-extend", tr("herd.extend_7d", "Extend +7d"), canChange ? (_e, cx) => {
          const seconds = Math.max(0, Math.ceil(member.expires_at - Date.now() / 1000)) + 604800;
          access(expiryKey, ["--extend", seconds + "s"], cx);
        } : undefined))
        .child(this.button(t, "st-device-no-expiry", tr("herd.remove_expiry", "Remove expiry"), canChange
          ? (_e, cx) => access(expiryKey, ["--no-expiry"], cx) : undefined)) : div();
      accessRows.push(this.row(t, days === 1
        ? tr("herd.access_ends_in_one", "Access ends in 1 day")
        : days ? tr("herd.access_ends_in", "Access ends in {days} days", { days: String(days) }) : tr("herd.access_expired", "Access expired"), "", expiry));
      if (error(expiryKey)) accessRows.push(div().px(16).py(8).child(this.notice(t, error(expiryKey))));
    }
    return v_flex().gap(20)
      .child(this.group(t, tr("herd.access", "Access"), accessRows))
      .child(this.group(t, tr("herd.key", "Key"), [this.row(t, tr("herd.fingerprint", "Fingerprint"), null, h_flex().gap(8).flex_wrap().items_center()
        .child(div().text_size(12).max_w_full().min_w(0).font_family(MONO).text_color(t.muted).child(key))
        .child(this.button(t, "st-device-copy", this.copied === key ? tr("settings.copied", "Copied") : tr("settings.copy", "Copy"),
          (_e, cx) => this.copyHerdText(key, cx))))]))
      .when(this.herd.admin, el => el.child(this.herdDanger(t, tr("herd.remove_from_herd", "Remove from herd"),
        tr("herd.remove_from_herd_hint", "Remove {name}? This device will need a new invite to rejoin.", { name: member.name }),
        ["machine", "rm", member.key])));
  },

  herdDanger(t, title, about, args) {
    const key = "danger:" + args.join(":");
    const confirming = this.herdConfirm === key;
    const error = this.herdErrors?.[key];
    const controls = confirming
      ? this.confirmStrip(t, "st-herd-confirm", null,
          (_e, cx) => { this.herdConfirm = null; cx.notify(); },
          (_e, cx) => {
            if (this.herdConfirm !== key) return;
            this.herdConfirm = null;
            this.herdAction(args, cx, key);
          })
      : this.button(t, "st-herd-danger", title, this.herdBusy
          ? undefined : (_e, cx) => { this.herdConfirm = key; cx.notify(); }, "danger");
    return this.card(t, [
      this.row(t, title, about, controls),
      ...(error ? [div().px(14).py(8).child(this.notice(t, error))] : []),
    ]);
  },

  machines(t) {
    const version = updates().core.version;
    const activeWsl = settings()?.wsl ?? null;
    const selectedWsl = this.person.wsl ?? null;
    const hasWsl = window()?.platform === "windows" && (this.wslDistros.length > 0 || Boolean(selectedWsl) || Boolean(activeWsl));
    const connected = Boolean(version);
    const pendingRestart = hasWsl && selectedWsl !== activeWsl;
    const localAbout = `${activeWsl ? `WSL (${activeWsl}) · ` : ""}${connected || !hasWsl ? tr("settings.connected", "Connected") + " · " : ""}${version ? `hc ${version}` : tr("settings.hc_version_unknown", "hc version unknown")}${pendingRestart ? ` · ${tr("settings.restart_to_switch_wsl", "Restart to switch to {target}", { target: selectedWsl ?? tr("settings.windows", "Windows") })}` : ""}`;
    const restartBtn = this.button(t, "st-wsl-restart", tr("settings.restart", "Restart"), () => run("app.restart"));
    const statusDot = div().w(7).h(7).rounded(4).bg(t.ansi2);
    const localControl = hasWsl
      ? h_flex()
          .gap(8)
          .items_center()
          .child(this.wslButton(t))
          .when(pendingRestart, (el) => el.child(restartBtn))
          .when(connected, (el) => el.child(statusDot))
      : statusDot;
    const allMachines = this.machineList ?? [];
    const remote = allMachines.filter(m => !m.temporary && (herdEnabled() || !m.network));
    if (!herdEnabled()) {
      const plainRows = [
        this.row(t, tr("settings.this_computer", "This computer"), localAbout, localControl).id("st-local-machine"),
        ...((hasWsl && this.wslListError) || this.settingsErrors?.wsl ? [this.row(t, tr("settings.wsl", "WSL"), this.wslListError, div(), "wsl")] : []),
        ...remote.map(m => this.machineRow(t, m, version)),
      ];
      const needsFooter = !this.machineList || remote.length === 0 || this.machineError || this.machineNotice;
      const plainFooter = v_flex().w_full().min_h(52).px(16).py(12).gap(8).justify_center()
        .when(this.machineList === null && !this.machineError, (el) => el.child(h_flex().gap(8).items_center().child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900)).child(div().text_size(12).text_color(t.muted).child(tr("settings.reading_machines", "Reading machines…")))))
        .when(this.machineList && remote.length === 0, (el) => el.child(div().text_size(12).text_color(t.muted).child(tr("settings.no_machines", "No other machines yet."))))
        .when(Boolean(this.machineError), (el) => el.child(div().text_size(12).text_color(t.danger).child(this.machineError)))
        .when(Boolean(this.machineNotice), (el) => el.child(div().text_size(12).text_color(t.ansi2).child(this.machineNotice)));
      return this.group(t, tr("settings.machines", "Machines"), needsFooter ? [...plainRows, plainFooter] : plainRows);
    }
    const members = this.herd?.members ?? [];
    const hidden = new Set(allMachines.filter(m => m.temporary).map(m => m.key));
    const ssh = remote.filter(m => !m.network);
    const localRow = h_flex().id("st-local-machine").w_full().min_h(44).px(14).py(9).gap(10).items_center()
      .child(this.iconBox(t, "monitor"))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().gap(6).items_center()
          .child(div().text_size(13).font_medium().text_color(t.foreground).child(this.herd?.own_name ?? tr("settings.this_computer", "This computer")))
          .when(Boolean(this.herd?.own_name), el => el.child(this.pill(t, tr("settings.this_computer", "This computer")))))
        .child(h_flex().gap(6).items_center().flex_wrap().text_size(11.5).text_color(t.muted)
          .when(Boolean(activeWsl), el => el.child("WSL (" + activeWsl + ") ·"))
          .when(connected || !hasWsl, el => el.child(tr("settings.connected", "Connected") + " ·"))
          .child(div().font_family(MONO).child(version ? "hc " + version : tr("settings.hc_version_unknown", "hc version unknown")))
          .when(pendingRestart, el => el.child("· " + tr("settings.restart_to_switch_wsl", "Restart to switch to {target}", { target: selectedWsl ?? tr("settings.windows", "Windows") })))))
      .child(div().flex_none().child(localControl));
    const rows = [
      localRow,
      ...((hasWsl && this.wslListError) || this.settingsErrors?.wsl ? [this.row(t, tr("settings.wsl", "WSL"), this.wslListError, div(), "wsl")] : []),
      ...remote.filter(m => m.network && !members.some(member => member.key === m.key)).map(m => this.row(t, m.name, tr("herd.your_herd", "Your herd"), div())),
      ...members.filter(m => !m.is_self && m.inbound !== "nobody" && !m.blocked && !hidden.has(m.key)
        && !ssh.some(s => s.shadows_network === m.name)).map(m => this.memberRow(t, m, remote)),
      ...ssh.map(m => this.machineRow(t, m, version)),
    ];
    const showFooter = (this.machineList === null && !this.machineError)
      || (this.machineList && remote.length === 0)
      || Boolean(this.machineError)
      || Boolean(this.machineNotice);
    const footer = showFooter ? [v_flex().w_full().min_h(44).px(16).py(10).gap(6).justify_center()
      .when(this.machineList === null && !this.machineError, (el) => el.child(h_flex().gap(8).items_center().child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900)).child(div().text_size(12).text_color(t.muted).child(tr("settings.reading_machines", "Reading machines…")))))
      .when(this.machineList && remote.length === 0, (el) => el.child(div().text_size(12).text_color(t.muted).child(tr("settings.no_machines", "No other machines yet."))))
      .when(Boolean(this.machineError), (el) => el.child(div().text_size(12).text_color(t.danger).child(this.machineError)))
      .when(Boolean(this.machineNotice), (el) => el.child(div().text_size(12).text_color(t.ansi2).child(this.machineNotice)))] : [];
    const devices = members.filter(m => !m.is_self && m.inbound === "nobody");
    return v_flex().gap(20).child(this.herdStatus(t))
      .child(this.group(t, tr("settings.machines", "Machines"), [...rows, ...footer], null, tr("herd.shown_in_sidebar", "Shown in your sidebar")))
      .when(devices.length > 0, el => el.child(this.group(t, tr("herd.other_devices", "Other devices"),
        devices.map(m => this.memberRow(t, m, allMachines, true)), null, tr("herd.not_in_sidebar", "Not shown in sidebar"))))
      .when(this.herd?.joined, el => el.child(this.herdDanger(t, tr("herd.leave_herd", "Leave this herd"),
        tr("herd.leave_herd_hint", "This computer will lose access to your herd and need a new invite to rejoin."), ["network", "leave"])));
  },
};
