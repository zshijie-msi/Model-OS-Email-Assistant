/* Local demo profiles and mailboxes for the email workspace. */
(() => {
  "use strict";
  const { createElement: h, Fragment, useEffect, useRef, useState } = React;
  const providers = {
    gmail: { label: "Gmail", domain: "gmail.com" },
    outlook: { label: "Outlook", domain: "outlook.com" },
    other: { label: "Other email", domain: "example.com" },
  };
  const profiles = [{ id: "bella", name: "Bella" }, { id: "alex", name: "Alex" }];
  const prefix = "modelos.email-assistant.v10.";

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(prefix + key, JSON.stringify(value)); } catch { /* In-memory demo state remains usable. */ }
  }

  function useMailboxes() {
    const [profileId, setProfile] = useState(() => read("profile", "bella"));
    const [records, setRecords] = useState(() => read("accounts", {}));
    const profile = profiles.find(item => item.id === profileId);
    const state = records[profileId] || { accounts: [], scope: "", current: "" };
    const connected = state.accounts.filter(item => item.connected);
    const current = connected.find(item => item.id === state.current) || connected[0];
    const scope = state.scope === "all" && connected.length > 1 ? "all" : current?.id || "";

    useEffect(() => write("accounts", records), [records]);
    useEffect(() => write("profile", profileId), [profileId]);

    function update(change) {
      setRecords(previous => ({ ...previous, [profileId]: change(previous[profileId] || state) }));
    }
    function connect(provider, enteredAddress) {
      const address = (enteredAddress || (profileId + "@" + providers[provider].domain)).toLowerCase();
      update(value => {
        const existing = value.accounts.find(mailbox => mailbox.address === address);
        const mailbox = existing ? { ...existing, connected: true } : {
          id: "mail-" + (crypto.randomUUID?.() || Date.now().toString(36)), address, provider, connected: true,
          primarySamples: !value.accounts.some(account => account.primarySamples),
        };
        const accounts = existing ? value.accounts.map(item => item.id === mailbox.id ? mailbox : item) : [...value.accounts, mailbox];
        return { accounts, scope: mailbox.id, current: mailbox.id };
      });
    }
    function select(id) {
      update(value => ({ ...value, scope: id, current: id === "all" ? current?.id : id }));
    }
    function setConnected(id, reconnect) {
      update(value => ({ ...value, accounts: value.accounts.map(item => item.id === id ? { ...item, connected: reconnect } : item),
        ...(reconnect ? { scope: id, current: id } : {}) }));
    }
    function remove(id) {
      update(value => ({ ...value, accounts: value.accounts.filter(item => item.id !== id) }));
    }
    function reset() { update(() => ({ accounts: [], current: "", scope: "" })); }
    return { profile, setProfile, accounts: state.accounts, connected, current, scope, connect, select, setConnected, remove, reset };
  }

  function ProviderIcon({ provider, size = 19 }) {
    const props = { width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": true, className: "provider-mark" };
    if (provider === "gmail") return h("svg", props,
      h("path", { d: "M3 19V7l4 3v9Z", fill: "#4285f4" }),
      h("path", { d: "M17 19v-9l4-3v12Z", fill: "#34a853" }),
      h("path", { d: "m7 10 5 4 5-4V5l-5 4-5-4Z", fill: "#ea4335" }),
      h("path", { d: "M3 7V5c0-1.3 1.4-2 2.4-1.2L7 5v5Z", fill: "#c5221f" }),
      h("path", { d: "M21 7V5c0-1.3-1.4-2-2.4-1.2L17 5v5Z", fill: "#fbbc04" }));
    if (provider === "outlook") return h("svg", props,
      h("rect", { x: 8, y: 4, width: 12, height: 14, rx: 1.5, fill: "#147cd4" }),
      h("path", { d: "M10 11h11v9H10Z", fill: "#39a7ee" }),
      h("path", { d: "m10 11 5.5 5 5.5-5v2l-5.5 5-5.5-5Z", fill: "#075ca6" }),
      h("rect", { x: 2, y: 7, width: 12, height: 12, rx: 2, fill: "#0767be" }),
      h("ellipse", { cx: 8, cy: 13, rx: 2.4, ry: 3.1, fill: "none", stroke: "white", strokeWidth: 1.45 }));
    return h("svg", { ...props, fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinejoin: "round" },
      h("rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }),
      h("path", { d: "m3 7 9 6 9-6" }));
  }

  function Dialog({ title, id, onClose, wide, children }) {
    const ref = useRef(null);
    useEffect(() => {
      const modal = ref.current;
      modal.showModal();
      return () => { if (modal.open) modal.close(); };
    }, []);
    return h("dialog", { className: "workspace-unsaved-dialog workspace-dialog" + (wide ? " " + wide : ""), ref,
      "aria-labelledby": id, onCancel: event => { event.preventDefault(); onClose(); } },
      h("div", { className: "workspace-dialog-head" }, h("h2", { id }, title),
        h("button", { type: "button", className: "btn btn-ghost btn-sm workspace-close", "aria-label": "Close", onClick: onClose }, "×")),
      children);
  }

  function ConnectForm({ onConnect, showSample = true }) {
    const email = useRef(null);
    function connect(provider) {
      if (email.current.reportValidity()) onConnect(provider, email.current.value.trim());
    }
    function submit(event) {
      event.preventDefault();
      const domain = email.current.value.trim().toLowerCase().split("@")[1];
      connect(["gmail.com", "googlemail.com"].includes(domain) || !domain ? "gmail"
        : ["outlook.com", "hotmail.com", "live.com", "msn.com"].includes(domain) ? "outlook" : "other");
    }
    return h("form", { className: "mailbox-connect-form", onSubmit: submit },
      h("label", { className: "ef-field" }, "Email address", h("input", {
        className: "input", type: "email", ref: email, placeholder: "you@example.com", autoComplete: "off", maxLength: 254,
      })),
      h("button", { className: "btn btn-primary", type: "submit" }, "Continue"),
      h("div", { className: "mailbox-providers", role: "group", "aria-label": "Email providers" },
        Object.entries(providers).map(([id, provider]) => h("button", { type: "button", className: "btn btn-secondary",
          key: id, onClick: () => connect(id) }, h(ProviderIcon, { provider: id }), provider.label))),
      showSample && h("button", { type: "button", className: "btn btn-ghost mailbox-sample", onClick: () => onConnect("gmail", "") }, "Try sample emails"));
  }

  function ConnectPage({ mailbox, onConnect, onManage }) {
    return h("main", { className: "mailbox-connect-page" }, h("section", { className: "card mailbox-connect-card" },
      h("div", { className: "personalize-symbol" }, h(ProviderIcon, { size: 25 })),
      h("h1", null, "Connect your email"),
      h(ConnectForm, { onConnect }),
      mailbox.accounts.length > 0 && h("button", { type: "button", className: "btn btn-ghost", onClick: onManage }, "Manage accounts")));
  }

  function ManageAccounts({ mailbox, onClose, onAdd, run }) {
    const [removeId, setRemoveId] = useState("");
    const selected = mailbox.accounts.find(item => item.id === removeId);
    return h(Dialog, { title: selected ? "Remove account?" : "Manage accounts", id: "mailbox-dialog-title", onClose, wide: "mailbox-management" },
      selected ? h(Fragment, null, h("p", null, selected.address + " will be removed from this demo profile."),
        h("div", { className: "row management-actions" },
          h("button", { type: "button", className: "btn btn-secondary", onClick: () => setRemoveId("") }, "Cancel"),
          h("button", { type: "button", className: "btn btn-primary", onClick: () => run(() => {
            mailbox.remove(selected.id); setRemoveId("");
          }) }, "Remove account"))) : h(Fragment, null,
        h("ul", { className: "management-list" }, mailbox.accounts.map(item => h("li", { key: item.id },
          h(ProviderIcon, { provider: item.provider }),
          h("div", { className: "management-name" }, h("strong", null, item.address),
            h("small", null, providers[item.provider].label + (item.connected ? "" : " · Signed out"))),
          h("div", { className: "row management-list-actions" },
            h("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () =>
              run(() => mailbox.setConnected(item.id, !item.connected)) }, item.connected ? "Sign out" : "Reconnect"),
            h("button", { type: "button", className: "btn btn-ghost btn-sm", onClick: () => setRemoveId(item.id),
              "aria-label": "Remove " + item.address }, "Remove"))))),
        h("div", { className: "row management-actions" },
          h("button", { type: "button", className: "btn btn-primary", onClick: onAdd }, "Add account"))));
  }

  function HeaderMenus({ mailbox, run, onDialog, onSignOut }) {
    const [menu, setMenu] = useState("");
    const root = useRef(null);
    const mailboxButton = useRef(null);
    const profileButton = useRef(null);
    const { profile, connected, current, scope } = mailbox;
    useEffect(() => {
      if (!menu) return;
      function close(event) { if (!root.current?.contains(event.target)) setMenu(""); }
      function key(event) {
        if (event.key !== "Escape") return;
        setMenu("");
        (menu === "mailbox" ? mailboxButton : profileButton).current?.focus();
      }
      document.addEventListener("pointerdown", close);
      document.addEventListener("keydown", key);
      return () => {
        document.removeEventListener("pointerdown", close);
        document.removeEventListener("keydown", key);
      };
    }, [menu]);

    function act(callback) { setMenu(""); callback(); }
    const option = (label, callback, provider, checked) => h("button", { key: label, type: "button",
      className: "workspace-popover-option", "aria-pressed": checked,
      onClick: () => act(callback) }, provider && h(ProviderIcon, { provider, size: 17 }), h("span", null, label),
      checked && h("span", { "aria-hidden": true }, "✓"));
    return h("div", { ref: root, className: "row workspace-header-menus" },
      profile && h("div", { className: "workspace-menu-anchor" },
        h("button", { className: "btn btn-secondary btn-sm mailbox-current", type: "button", ref: mailboxButton,
          "aria-label": "Email accounts", "aria-expanded": menu === "mailbox", onClick: () => setMenu(menu === "mailbox" ? "" : "mailbox") },
          h(ProviderIcon, { provider: scope !== "all" && current?.provider, size: 17 }),
          h("span", null, scope === "all" ? "All accounts" : current?.address || "Email accounts"),
          h("span", { className: "workspace-chevron", "aria-hidden": true })),
        menu === "mailbox" && h("div", { className: "workspace-popover", role: "group", "aria-label": "Switch email account" },
          connected.map(item => option(item.address, () => run(() => mailbox.select(item.id)), item.provider, scope === item.id)),
          connected.length > 1 && option("All accounts", () => run(() => mailbox.select("all")), "other", scope === "all"),
          h("div", { className: "workspace-popover-actions" }, option("Add account", () => onDialog("connect")),
            mailbox.accounts.length > 0 && option("Manage accounts", () => onDialog("manage"))))),
      profile && h("div", { className: "workspace-menu-anchor" },
        h("button", { className: "workspace-profile-avatar", type: "button", ref: profileButton,
          "aria-label": "Model OS profile", title: profile.name, "aria-expanded": menu === "profile",
          onClick: () => setMenu(menu === "profile" ? "" : "profile") }, profile.name[0]),
        menu === "profile" && h("div", { className: "workspace-popover", role: "group", "aria-label": "Model OS profile actions" },
          h("strong", { className: "workspace-popover-title" }, profile.name),
          option("Switch profile", () => onDialog("profiles")),
          option("Sign out", onSignOut))));
  }

  function ProfileChoices({ onSelect }) {
    return h("div", { className: "workspace-profile-choices" }, profiles.map(profile =>
      h("button", { key: profile.id, type: "button", className: "btn btn-secondary", "aria-label": profile.name, onClick: () => onSelect(profile.id) },
        h("span", { className: "workspace-profile-avatar", "aria-hidden": true }, profile.name[0]), profile.name)));
  }

  function DraftFolderLink({ provider, onOpen }) {
    const folder = draftFolderName(provider);
    return h("div", { className: "row workspace-provider-links" },
      h("button", { type: "button", className: "btn btn-ghost btn-sm workspace-provider-link",
        title: "Open " + folder, "aria-label": "Open " + folder, onClick: onOpen },
        h(ProviderIcon, { provider })));
  }

  function draftFolderName(provider) {
    return provider === "gmail" ? "Gmail Drafts" : provider === "outlook" ? "Outlook Drafts" : "Drafts";
  }

  window.ModelOSWorkspaceAccounts = { useMailboxes, ConnectPage, ConnectForm, HeaderMenus, Dialog, ManageAccounts, ProfileChoices,
    ProviderIcon, DraftFolderLink, draftFolderName };
})();
