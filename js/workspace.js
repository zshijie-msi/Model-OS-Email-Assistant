/* Email workspace navigation and the handoffs between the teammate views. */
(() => {
  "use strict";
  const { createElement: h, Fragment, createContext, useContext, useEffect, useRef, useState } = React;
  const Accounts = window.ModelOSWorkspaceAccounts;
  const Feedback = window.ModelOSEmailFeedback;
  const draftActionLabels = window.ModelOSDraftActionLabels;
  const Inbox = window.EmailAssistantView;
  const defaultTone = "Professional and concise";
  const emptyInbox = { ready: false, rows: [], categories: [] };
  const EmailNavigationContext = createContext(null);
  const emailRoutes = [
    ["workspace", "Workspace"],
    ["personalize", "Personalize"],
  ];

  const drawings = {
    check: "m5 12 4 4L19 6",
    lock: "M7.5 10V7a4.5 4.5 0 0 1 9 0v3 M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z M12 14v3",
    spark: "M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z",
    mail: "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M2.5 7l9.5 6.5L21.5 7",
    x: "m6 6 12 12M18 6 6 18",
    edit: "m14 5 5 5M4 20l1-6L16 3l5 5L10 19z",
    save: "M4 3h13l4 4v14H3V4a1 1 0 0 1 1-1Z M7 3v6h9V3 M7 21v-7h10v7",
    send: "m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13",
  };

  function icon(name, attributes) {
    return h("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none",
      stroke: "currentColor", strokeWidth: 1.65, strokeLinecap: "round", strokeLinejoin: "round",
      "aria-hidden": true, ...attributes }, h("path", { d: drawings[name] }));
  }

  // Compose inbox drafts and the separate scripted evaluation fixtures.
  function composeWorkspaceDraft(row, note, tone, model) {
    const formal = tone === "Formal";
    const friendly = tone === "Friendly and warm";
    const name = row.sender.split(" <")[0];
    const greeting = (formal ? "Dear " : friendly ? "Hey " : "Hi ") + name + ",";
    const signoff = (formal ? "Kind regards" : friendly ? "Thanks" : "Best") + ",\n" + (row.mailbox?.profileName || "Bella");
    const bodies = {
      m01: "Thank you for suggesting Thursday at 2 PM. I'll check my availability and follow up about the meeting and revised experiment notes.",
      m02: "Thanks for sharing the updated email assistant flow. I appreciate the request for feedback on the navigation and categorization.",
      m03: "Thanks for sharing the latest product updates and research notes.",
      m04: "Thank you for sending the details about the interview preparation workshop.",
      m05: "Thanks for sharing the slides for Friday's check-in. I appreciate the heads-up about the navigation section.",
      m06: "Thank you for inviting me to interview for the design role. I appreciate the opportunity and will follow up with my availability.",
      m07: "Thank you for sharing the upcoming campus events.",
      m08: "Thanks for checking in! It would be lovely to catch up this weekend.",
      m09: "Thank you for sharing the monthly market update.",
      m10: "Thank you for sharing the details of the seasonal offer.",
      m11: "Thank you for letting me know about the volunteer opportunity.",
      m12: "Thank you for the update on my application. I appreciate you keeping me informed.",
      a01: "Thanks for sharing the workshop outline. I’ll take a look and flag any sections we could simplify.",
      a02: "Thanks for inviting me! I’ll check whether Saturday works and let you know.",
      a03: "Thank you for sharing the reading notes. I’ll review them before our discussion.",
      a04: "Thanks for sending the roundup. I’ll take a look at the upcoming workshops.",
      a05: "Thank you for inviting me to interview. I’ll check my schedule and send a few times that work.",
      a06: "Thanks for sharing the project files. I’ll use the versions in the shared folder.",
    };
    const id = row.sampleId || row.id;
    const briefBodies = {
      m01: "Thanks for suggesting Thursday at 2 PM. I’ll check my availability and follow up about the revised notes.",
      m02: "Thanks for sharing the updated flow. I’ll review the navigation and categories.",
      m05: "Thanks for the slides. I’ll review the navigation section before Friday.",
      m06: "Thank you for the interview invitation. I’ll follow up with my availability.",
      m08: "I’d love to catch up this weekend!",
      a01: "I’ll review the outline and flag places to simplify.",
      a02: "Thanks for the invite! I’ll check my Saturday plans.",
      a05: "Thank you for the invitation. I’ll send my availability.",
    };
    const context = row.replyContext;
    const version = model?.version || 0;
    const brief = model?.brief?.[row.category] && briefBodies[id];
    let body = context
      ? (version >= context.detailVersion ? context.full : context.baseline)
      : brief || bodies[id] || "Thank you for your message.";
    const extra = note.trim();
    // The prototype incorporates explicitly supplied facts. Live instruction-following is not implemented.
    if (extra) {
      if (id === "m01" && /Thursday|2\s*PM/i.test(extra)) body = "Thank you for suggesting a time for our research meeting.";
      if (id === "m06" && /available|availability|Monday|Tuesday|Wednesday|Thursday|Friday/i.test(extra)) body = "Thank you for inviting me to interview for the design role.";
      body += "\n\n" + extra;
    }
    if (friendly) body = body.replace(/^Thank you/, "Thanks");
    return [greeting, body, signoff].join("\n\n");
  }
  function ModelSelect({ feedback, onSelect = feedback.chooseModel }) {
    return h("label", { className: "row between workspace-model-select" },
      h("strong", null, "Reply model"),
      h("select", { className: "select", value: feedback.activeModel.id,
        onChange: event => onSelect(event.target.value) },
        feedback.models.map(model => h("option", { key: model.id, value: model.id }, model.name))));
  }

  function suggestedTone(row, model) {
    const inferred = row.category === "Professors" || row.category === "Recruiters" ? "Formal"
      : row.category === "Friends & Family" ? "Friendly and warm" : defaultTone;
    if (row.replyContext) return model.version >= 2 && row.replyContext.learnedTone || inferred;
    return model.voices?.[row.category] || inferred;
  }

  function Reply({ row, feedback, showComposer, onStart, onPatch, onDashboard, whenSafe, onOpenDraft, guidePreview }) {
    const model = feedback.activeModel;
    const state = feedback.draftFor(row.id, model.id);
    const note = state.feedbackNote || "";
    const tone = suggestedTone({ ...row, ...state.propertyPatch }, model);
    const hasDraft = typeof state.draft === "string";
    const working = feedback.hasWorkingDraft(row.id, model.id);
    const sent = feedback.sentReplies[row.id];
    const canSend = Boolean(state.reply?.trim());
    const editorRef = useRef(null);
    const [savedAt, setSavedAt] = useState(0);
    useEffect(() => {
      if (!savedAt) return;
      const timer = window.setTimeout(() => setSavedAt(0), 3300);
      return () => window.clearTimeout(timer);
    }, [savedAt]);

    function edit(fields) {
      setSavedAt(0);
      feedback.editWorkspaceDraft(row, model, fields);
    }
    function generate() {
      if (hasDraft && state.reply !== state.draft &&
          !window.confirm("Replace your edited reply with a new draft?")) return;
      const draft = composeWorkspaceDraft({ ...row, ...state.propertyPatch }, note, tone, model);
      edit({ draft, reply: draft, generatedNote: note });
      requestAnimationFrame(() => editorRef.current?.focus());
    }
    function save() {
      const patch = feedback.saveWorkspaceDraft(row, model);
      if (!patch) return;
      if (Object.keys(patch).length) onPatch(patch);
      setSavedAt(Date.now());
    }
    function sendReply() {
      if (!feedback.sendWorkspaceReply(row, model)) return;
      onPatch({ ...state.propertyPatch, reply_needed: false });
      setSavedAt(0);
    }
    const provider = row.mailbox?.provider;
    const providerLink = h(Accounts.DraftFolderLink, { provider, onOpen: onOpenDraft });
    const actions = h("div", { className: "workspace-draft-buttons" },
      h("button", { type: "button", className: "btn btn-secondary", disabled: !working || !canSend, onClick: save, "data-guide-target": "save" },
        icon("save"), draftActionLabels.save),
      h("div", { className: "workspace-draft-notice", role: "status" },
        h("span", { className: "workspace-draft-saved", key: savedAt, "data-visible": savedAt > 0, "aria-hidden": !savedAt },
          icon("check", { width: 15, height: 15 }), "Saved to " + Accounts.draftFolderName(provider))),
      h("button", { type: "button", className: "btn btn-primary", disabled: !canSend, onClick: sendReply },
        icon("send"), "Send"));
    return h("section", { id: guidePreview ? undefined : "workspace-reply", className: "workspace-reply stack", "aria-label": "Reply draft" },
      h("h2", { className: "h3 workspace-reply-title" }, "Draft reply"),
      row.mailbox && h("div", { className: "workspace-from" },
        h(Accounts.ProviderIcon, { provider: row.mailbox.provider, size: 16 }),
        h("span", null, "From ", h("strong", null, row.mailbox.address))),
      sent
        ? h("div", { className: "workspace-reply-idle stack" },
          h("p", { className: "workspace-sent-status", role: "status" }, icon("check"), "Sample reply sent"),
          h("p", { className: "workspace-sent-text" }, sent.text),
          h("div", null, h("button", { type: "button", className: "btn btn-secondary",
            onClick: onDashboard }, "Go back to dashboard")))
      : !showComposer
        ? h("div", { className: "row between wrap workspace-reply-idle" },
          h("p", null, "This email doesn’t need a reply."),
          h("button", { type: "button", className: "btn btn-secondary", onClick: onStart }, "Draft reply"))
      : h(Fragment, null,
        feedback.hasCompletedRun ? h(ModelSelect, { feedback, onSelect: id => {
          if (id !== model.id) whenSafe(() => { setSavedAt(0); feedback.chooseModel(id); });
        } }) : h("div", { className: "row between workspace-model-label" },
          h("strong", null, "Reply model"), h("span", null, model.name)),
        h("div", { className: "workspace-style-note" },
          h("span", { className: "workspace-style-dot", "aria-hidden": true }),
          h("strong", null, tone === "Formal" ? "A formal tone fits this reply."
            : tone === "Friendly and warm" ? "A warm, friendly tone fits this reply." : "A clear, professional tone fits this reply.")),
        h("label", { className: "ef-field" }, "Anything to add? (optional)",
          h("textarea", { className: "textarea workspace-draft-prompt", rows: 2, maxLength: 1000, value: note,
            placeholder: "Add details to include in the reply", onChange: event => edit({ feedbackNote: event.target.value }) })),
        h("button", { className: "btn btn-primary workspace-generate", type: "button", onClick: generate, "data-guide-target": "generate" },
          hasDraft ? "Regenerate draft" : draftActionLabels.generate),
        hasDraft && h(Feedback.DraftEditor, { key: model.id, row, model, feedback, original: state.draft, reply: state.reply,
          onEdit: reply => edit({ reply }), editorRef, icon, workspaceActions: actions, workspaceLink: providerLink })));
  }
  window.ModelOSWorkspaceReply = Reply;

  function DraftFolder({ mailbox, drafts, selectedId, onSelect, onBack }) {
    const title = useRef(null);
    useEffect(() => { title.current?.focus(); }, []);
    const selected = drafts.find(draft => draft.id === selectedId) || drafts[0];
    const recipient = selected?.address ? selected.sender + " <" + selected.address + ">" : selected?.sender;
    return h("section", { className: "draft-folder", "aria-labelledby": "draft-folder-title" },
      h("button", { type: "button", className: "btn btn-ghost btn-sm draft-folder-back", onClick: onBack }, "← Back to ModelOS"),
      h("header", { className: "draft-folder-heading" },
        h(Accounts.ProviderIcon, { provider: mailbox.provider, size: 26 }),
        h("div", null,
          h("div", { className: "row draft-folder-title-row" },
            h("h1", { id: "draft-folder-title", ref: title, tabIndex: -1 }, Accounts.draftFolderName(mailbox.provider)),
            h("span", { className: "draft-folder-demo" }, "Demo")),
          h("p", null, mailbox.address))),
      !selected ? h("div", { className: "card draft-folder-preview" }, "No saved drafts yet.") :
      h("div", { className: "draft-folder-content" },
        h("div", { className: "card draft-folder-list", "aria-label": "Saved drafts" },
          drafts.map(draft => h("button", { key: draft.id, type: "button", className: "draft-folder-item",
            "aria-pressed": draft.id === selected.id, onClick: () => onSelect(draft.id) },
            h("strong", null, "Re: " + draft.subject), h("span", null, draft.sender)))),
        h("article", { className: "card draft-folder-preview", "aria-label": "Saved reply" },
          h("dl", { className: "draft-folder-fields" },
            h("div", null, h("dt", null, "To"), h("dd", null, recipient)),
            h("div", null, h("dt", null, "Subject"), h("dd", null, "Re: " + selected.subject))),
          h("div", { className: "draft-folder-body" }, selected.reply))));
  }

  function trainingMaterials(inbox, feedback) {
    return inbox.rows.map(email => {
      const outgoing = feedback.sentReplies[email.id];
      return { id: email.id, key: outgoing?.id || email.id, category: email.category,
        sender: email.sender, subject: email.subject, message: email.body, reply: outgoing?.text || email.sentReply || "" };
    });
  }

  function PersonalizeStatus({ symbol, title, explanation, action, onAction }) {
    return h("div", { className: "personalize-empty" },
      h("div", { className: "personalize-empty-inner" },
        h("div", { className: "personalize-symbol" }, icon(symbol, { width: 26, height: 26 })),
        h("h1", null, title),
        h("p", null, explanation),
        h("button", { className: "btn btn-primary", type: "button", onClick: onAction }, action)));
  }

  function Personalize({ inbox, feedback, emails, onWorkspace, onExpandRange, onSetup, onRestart, restarting,
    mailboxPicker, onManageModels }) {
    const [guideOpen, setGuideOpen] = useState(false);
    const [showNoMaterial, setShowNoMaterial] = useState(false);
    const entries = feedback.feedbackEntries;
    const canUpdate = emails.length > 0 || entries.length > 0;
    const { EmailMaterial, FeedbackItems } = window.ModelOSTrainingMaterials;
    const feedbackHelp = h("button", { type: "button", className: "feedback-help-button", "aria-label": "How feedback works",
      onClick: () => setGuideOpen(true) }, "?");
    const feedbackSection = h("section", { className: "card card-pad workspace-feedback-list", "aria-labelledby": "workspace-feedback-heading" },
      h("div", { className: "row feedback-section-heading" },
        h("h2", { id: "workspace-feedback-heading", className: "h3" }, "New feedback"),
        feedbackHelp),
      entries.length ? h(FeedbackItems, { entries }) : h("p", { className: "feedback-empty-text" }, "No new feedback yet"));
    const guide = guideOpen && h(window.ModelOSFeedbackGuide, { hasTrained: feedback.hasTrained, onClose: () => setGuideOpen(false) });
    if (!inbox.ready) return h(PersonalizeStatus, {
      symbol: "lock", title: "Connect your email",
      explanation: "Give Model OS access to your email in Workspace to fine-tune a reply model.",
      action: "Go to Workspace", onAction: onWorkspace,
    });
    const restart = h("button", { type: "button", className: "btn btn-ghost btn-sm", disabled: restarting,
      onClick: onRestart }, restarting ? "Restarting…" : "Restart demo");

    if (!feedback.hasTrained) return h("section", { className: "personalize-before-training", "aria-label": "Personalize" },
      h("div", { className: "row personalize-actions" }, mailboxPicker, feedbackHelp, restart),
      guide,
      (entries.length > 0 || emails.some(email => email.reply)) ? h(PersonalizeStatus, {
        symbol: "spark", title: "Fine-tune your first reply model",
        explanation: entries.length > 0
          ? "Use your emails and saved feedback to help Model OS write in your style."
          : "Use your sent replies to help Model OS write in your style.",
        action: "Set up fine-tuning", onAction: onSetup,
      }) : h(PersonalizeStatus, {
        symbol: "mail", title: "Not enough previous context",
        explanation: "Try a wider date range to find sent replies, or draft and save an edited reply in Workspace.",
        action: "Expand date range", onAction: onExpandRange,
      }));

    return h("section", { className: "stack personalize-content", "aria-label": "Personalize" },
      h("div", { className: "row personalize-actions" }, mailboxPicker, restart),
      h("div", { className: "card card-pad workspace-models", "aria-label": "Reply models" },
        h(ModelSelect, { feedback }),
        h("div", { className: "row workspace-model-actions" },
          h("button", { className: "btn btn-secondary", type: "button", onClick: onManageModels }, "Manage models"),
          h("div", { className: "workspace-update" },
          h("button", { className: "btn btn-primary", type: "button", "aria-disabled": !canUpdate,
            onClick: () => canUpdate ? onSetup() : setShowNoMaterial(value => !value) }, "Train new version"),
          !canUpdate && showNoMaterial && h("p", { role: "status", className: "workspace-no-material" }, "No new emails or feedback to fine-tune with.")))),
      h("div", { className: "material-columns" },
        h("section", { className: "card card-pad workspace-feedback-list", "aria-labelledby": "new-mail-heading" },
          h("h2", { id: "new-mail-heading", className: "h3" }, "New emails"),
          emails.length === 0 ? h("p", { className: "feedback-empty-text" }, "No new emails yet") :
            emails.map(email => h("article", { className: "workspace-material-email", key: email.id }, h(EmailMaterial, { email })))),
        feedbackSection),
      guide);
  }

  function UnsavedDraftDialog({ onClose, onDiscard }) {
    const dialog = useRef(null);
    useEffect(() => {
      const modal = dialog.current;
      modal.showModal();
      return () => { if (modal.open) modal.close(); };
    }, []);
    return h("dialog", { ref: dialog, className: "workspace-unsaved-dialog",
      "aria-labelledby": "unsaved-draft-title", "aria-describedby": "unsaved-draft-message",
      onCancel: event => { event.preventDefault(); onClose(); } },
      h("h2", { id: "unsaved-draft-title" }, "Leave without saving?"),
      h("p", { id: "unsaved-draft-message" }, "Your draft changes will be lost."),
      h("div", { className: "row wrap" },
        h("button", { type: "button", className: "btn btn-secondary", autoFocus: true, onClick: onClose }, "Cancel"),
        h("button", { type: "button", className: "btn btn-primary", onClick: onDiscard }, "Leave")));
  }

  function EmailWorkspaceProvider({ children }) {
    const [section, setSection] = useState("inbox");
    const [expanded, setExpanded] = useState(true);
    const [dialog, setDialog] = useState("");
    const mailbox = Accounts.useMailboxes();
    const guard = useRef(null);
    function run(next) {
      const current = guard.current;
      if (current) current(next);
      else next();
    }
    function switchProfile(id) {
      run(() => { setDialog(""); setSection("inbox"); mailbox.setProfile(id); });
    }
    function connect(provider, address) {
      run(() => { mailbox.connect(provider, address); setDialog(""); });
    }
    return h(EmailNavigationContext.Provider, { value: {
      section, setSection, expanded, setExpanded, guard, mailbox, run, setDialog, connect, switchProfile,
    } }, children,
    dialog === "connect" && h(Accounts.Dialog, { key: "connect", title: "Add email account", id: "mailbox-connect-dialog",
      onClose: () => setDialog("") }, h(Accounts.ConnectForm, { onConnect: connect, showSample: false })),
    dialog === "manage" && h(Accounts.ManageAccounts, { key: "manage", mailbox, run, onClose: () => setDialog(""),
      onAdd: () => setDialog("connect") }),
    dialog === "profiles" && h(Accounts.Dialog, { key: "profiles", title: "Switch profile", id: "switch-profile-dialog",
      onClose: () => setDialog("") }, h(Accounts.ProfileChoices, { onSelect: switchProfile })));
  }

  function EmailNavigation({ active, onSelect, close, label, icon, chevron }) {
    const { section, setSection, expanded, setExpanded, guard } = useContext(EmailNavigationContext);
    const showPages = active && expanded;
    const currentSection = section === "training" ? "personalize" : ["inbox", "organize", "detail", "workspace"].includes(section) ? "workspace" : section;
    return h(Fragment, null,
      h("button", { type: "button", className: "nav-item email-nav-parent",
        "data-on": active ? "1" : "0", "aria-expanded": showPages, "aria-controls": "email-workspace-nav",
        onClick: () => {
          if (active) {
            setExpanded(!expanded);
            return;
          }
          setExpanded(true);
          onSelect();
        } },
        icon, h("span", null, label), h("span", { className: "email-nav-chevron", "aria-hidden": true }, chevron)),
      h("div", { id: "email-workspace-nav", className: "email-nav-pages", role: "group",
        "aria-label": "Email workspace", hidden: !showPages },
        emailRoutes.map(([id, title]) => h("button", { key: id, type: "button", className: "email-nav-page",
          "aria-current": currentSection === id ? "page" : undefined,
          onClick: () => {
            if (section === id) { close(); return; }
            const openPage = () => { setSection(id); close(); };
            if (guard.current) guard.current(openPage);
            else openPage();
          } }, title))));
  }
  window.ModelOSEmailNavigation = EmailNavigation;

  function EmailHeader({ view, children, menuButton }) {
    const { section, mailbox, run, setDialog, switchProfile } = useContext(EmailNavigationContext);
    if (view !== "emailAssistant") return children;

    return h("header", { className: "topbar organize-topbar" },
      menuButton,
      h("div", { className: "organize-breadcrumb" },
        h("span", { className: "organize-ancestor" }, "Templates"),
        h("span", { className: "organize-divider", "aria-hidden": true }, "/"),
        h("span", { className: "organize-ancestor" }, "AI Email Assistant"),
        h("span", { className: "organize-divider", "aria-hidden": true }, "/"),
        h("strong", null, ["personalize", "training"].includes(section) ? "Personalize" : "Workspace")),
      h("div", { className: "organize-topbar-links" },
        h("span", { className: "organize-demo-status" },
          h("span", { className: "organize-demo-dot", "aria-hidden": true }), "Demo data"),
        h("a", { className: "organize-original",
          href: "https://modelos-email-client-preview-zihe.notablebarracuda256.chatgpt.site",
          target: "_blank", rel: "noopener noreferrer" }, "Original frontend"),
        h(Accounts.HeaderMenus, { mailbox, run, onDialog: setDialog, onSignOut: () => switchProfile("") })));
  }
  window.ModelOSEmailHeader = EmailHeader;

  function Workspace() {
    const { mailbox, switchProfile } = useContext(EmailNavigationContext);
    if (!mailbox.profile) return h("main", { className: "mailbox-connect-page" },
      h("section", { className: "card mailbox-connect-card" }, h("h1", null, "Choose a demo profile"),
        h(Accounts.ProfileChoices, { onSelect: switchProfile })));
    return h(ProfileWorkspace, { key: mailbox.profile.id });
  }

  function ProfileWorkspace() {
    const { section, setSection, guard, mailbox, connect, setDialog } = useContext(EmailNavigationContext);
    const [trainingMailbox, setTrainingMailbox] = useState("");
    const accountId = mailbox.scope === "all" && mailbox.connected.some(item => item.id === trainingMailbox)
      ? trainingMailbox : mailbox.current?.id;
    const feedback = Feedback.useFeedback(true, mailbox.profile.id, accountId);
    const personalization = { ...feedback, feedbackEntries: feedback.feedbackEntries.filter(item => item.accountId === accountId) };
    const [manageModels, setManageModels] = useState(false);
    const [inbox, setInbox] = useState(emptyInbox);
    const [request, setRequest] = useState(null);
    const [draftFolder, setDraftFolder] = useState(null);
    const folderMailbox = section === "detail" && draftFolder && mailbox.connected.find(item => item.id === draftFolder.accountId);
    const folderDrafts = folderMailbox ? Object.keys(feedback.drafts).flatMap(id => {
      const draft = feedback.mailboxDraft(id);
      if (!draft) return [];
      const previousRow = draft.mailboxCopy ? null : inbox.rows.find(email => email.id === id);
      const copy = draft.mailboxCopy || (previousRow && { ...previousRow, accountId: previousRow.mailbox?.id });
      return copy?.accountId === folderMailbox.id ? [{ ...copy, id, reply: draft.reply }] : [];
    }).sort((a, b) => (b.at || 0) - (a.at || 0)) : [];
    const readyRef = useRef(false);
    const setupOpened = useRef(false);
    const mailboxRef = useRef(mailbox);
    mailboxRef.current = mailbox;
    const [training, setTraining] = useState(null);
    const [pendingNavigation, setPendingNavigation] = useState(null);
    const [restarting, setRestarting] = useState(false);
    const [restartError, setRestartError] = useState("");
    const restartTimer = useRef(null);
    const frame = useRef(null);
    const canvas = useRef(null);
    const feedbackRef = useRef(feedback);
    feedbackRef.current = feedback;

    const accountRows = inbox.rows.filter(email => email.mailbox?.id === accountId);
    const newEmails = trainingMaterials({ rows: accountRows }, feedback).filter(email => feedback.seenMaterials[email.id] !== email.key);

    function whenSafe(next) {
      if (feedbackRef.current.hasUnsavedDraft) setPendingNavigation(() => next);
      else next();
    }
    useEffect(() => {
      guard.current = whenSafe;
      window.ModelOSRequestWorkspaceExit = whenSafe;
      return () => {
        guard.current = null;
        delete window.ModelOSRequestWorkspaceExit;
      };
    }, []);
    useEffect(() => {
      if (!feedback.hasUnsavedDraft) return;
      function confirmUnload(event) { event.preventDefault(); event.returnValue = ""; }
      window.addEventListener("beforeunload", confirmUnload);
      return () => window.removeEventListener("beforeunload", confirmUnload);
    }, [feedback.hasUnsavedDraft]);
    function discardAndLeave() {
      feedback.discardWorkingDrafts();
      const next = pendingNavigation;
      setPendingNavigation(null);
      next?.();
    }

    function go(next) {
      setSection(next === "workspace" ? ((readyRef.current || setupOpened.current) ? "organize" : "inbox") : next);
      if (canvas.current) canvas.current.scrollTop = 0;
    }
    useEffect(() => {
      if (section !== "detail") setDraftFolder(null);
      if (section === "workspace") go("workspace");
      if (section === "personalize" && training && inbox.ready) go("training");
      if (canvas.current) canvas.current.scrollTop = 0;
    }, [section, training, inbox.ready]);
    function send(type, data = {}) {
      frame.current?.contentWindow?.postMessage({ channel: "modelos-workspace", type, ...data }, "*");
    }
    function configureOrganizer() {
      const state = mailboxRef.current;
      send("mailboxes", { accounts: state.accounts, scope: state.scope });
    }
    useEffect(() => {
      setTraining(null);
      setManageModels(false);
      setRequest(null);
      setDraftFolder(null);
      setTrainingMailbox("");
      if (!mailbox.scope) {
        setInbox(emptyInbox);
        setupOpened.current = false;
        readyRef.current = false;
        setSection(current => current === "personalize" ? current : "inbox");
      } else {
        setupOpened.current = true;
        setSection(current => current === "personalize" || current === "training" ? "personalize" : "organize");
      }
    }, [mailbox.scope]);
    useEffect(configureOrganizer, [mailbox.accounts, mailbox.scope]);
    function syncReplyStatuses() {
      const drafts = Object.keys(feedback.drafts).filter(id =>
        feedback.mailboxDraft(id));
      send("reply-status", { drafts, sent: Object.keys(feedback.sentReplies) });
    }
    useEffect(syncReplyStatuses, [feedback.drafts, feedback.sentReplies]);
    function restartFailed() {
      setRestarting(false);
      setRestartError("The demo could not restart. Please try again.");
    }
    function restartDemo() {
      if (restartTimer.current !== null || !window.confirm(
        "Restart the demo? This clears sample email changes, drafts, feedback, and trained models in this version."
      )) return;
      setRestarting(true);
      setRestartError("");
      restartTimer.current = setTimeout(() => {
        restartTimer.current = null;
        restartFailed();
      }, 5000);
      send("reset-demo");
    }
    function openReply(id, showReply = false) {
      setRequest({ id, showReply });
      go("detail");
    }
    useEffect(() => {
      function receive(event) {
        if (event.source !== frame.current?.contentWindow || event.data?.channel !== "modelos-organizer") return;
        const { type, id } = event.data;
        if (type === "inbox") {
          if (event.data.scope !== mailboxRef.current.scope) return;
          readyRef.current = event.data.ready;
          setInbox({ ready: event.data.ready, rows: event.data.rows, categories: event.data.categories, demoToday: event.data.demoToday });
          if (event.data.ready) setSection(current => current === "inbox" || current === "workspace" ? "organize" : current);
        }
        if (type === "open-email") openReply(id);
        if (type === "draft") openReply(id, true);
        if (type === "request-restart") restartDemo();
        if (type === "reset-complete" && restartTimer.current !== null) {
          clearTimeout(restartTimer.current);
          restartTimer.current = null;
          if (!event.data.ok) {
            restartFailed();
            return;
          }
          try {
            Feedback.clearDemoReplies(mailboxRef.current.profile.id);
            mailboxRef.current.reset();
            // Persist the reset before remounting the same profile.
            setTimeout(() => window.location.reload(), 50);
          } catch {
            restartFailed();
          }
        }
      }
      window.addEventListener("message", receive);
      configureOrganizer();
      return () => {
        window.removeEventListener("message", receive);
        clearTimeout(restartTimer.current);
      };
    }, []);
    function openDraftFolder(id) {
      const email = inbox.rows.find(row => row.id === id);
      if (!email?.mailbox) return;
      setDraftFolder({ selectedId: id, accountId: email.mailbox.id });
      if (canvas.current) canvas.current.scrollTop = 0;
    }
    function closeDraftFolder() {
      setDraftFolder(null);
      requestAnimationFrame(() => canvas.current?.querySelector(".workspace-provider-link")?.focus());
    }
    function onDashboard() {
      whenSafe(() => {
        send("go-overview");
        go("organize");
      });
    }
    function onSample() {
      setupOpened.current = true;
      send("setup");
      go("organize");
    }
    function openTraining() {
      if (!inbox.ready) { go("workspace"); return; }
      const entries = personalization.feedbackEntries;
      if (!newEmails.length && !entries.length) return;
      if (!feedback.hasCompletedRun && !newEmails.some(email => email.reply) && !entries.length) { onSample(); return; }
      setTraining({ emails: newEmails, entries, accountId });
      go("training");
    }
    function leaveTraining() {
      setTraining(null);
      go("personalize");
    }
    const picker = mailbox.scope === "all" && h("label", { className: "row workspace-training-mailbox" },
      "Model account",
      h("select", { className: "select", value: accountId, onChange: event => setTrainingMailbox(event.target.value) },
        mailbox.connected.map(item => h("option", { key: item.id, value: item.id }, item.address))));
    return h(Fragment, null,
        h("div", { className: "workspace-canvas", ref: canvas },
          restartError && h("p", { className: "workspace-restart-error", role: "alert" }, restartError),
          !mailbox.scope && ["inbox", "workspace"].includes(section) && h(Accounts.ConnectPage, {
            mailbox, onConnect: connect, onManage: () => setDialog("manage"),
          }),
          folderMailbox && h(DraftFolder, { mailbox: folderMailbox, drafts: folderDrafts, selectedId: draftFolder.selectedId,
            onSelect: id => setDraftFolder({ ...draftFolder, selectedId: id }), onBack: closeDraftFolder }),
          h("div", { hidden: section !== "detail" || Boolean(folderMailbox), className: "unified-email-detail" },
            h(Inbox, { workspace: { inbox, offline: true, detailOnly: true, onBack: () => whenSafe(() => go("organize")), whenSafe,
              replyRequest: request, onSample, onDashboard, onOpenDraft: openDraftFolder, onPatch: (id, patch) => send("patch", { id, patch }), feedback } })),
          h("iframe", { ref: frame, className: "workspace-organizer", title: "Workspace dashboard and all emails",
            src: "organization/index.html?workspace=1&profile=" + mailbox.profile.id, hidden: section !== "organize" || !mailbox.scope,
            onLoad: () => {
              configureOrganizer();
              syncReplyStatuses();
            } }),
          h("div", { hidden: section !== "personalize", className: "page page-wide workspace-personalize" },
            h(Personalize, { inbox, feedback: personalization, emails: newEmails, onWorkspace: () => go("workspace"),
              onExpandRange: onSample, onSetup: openTraining, onRestart: restartDemo, restarting,
              mailboxPicker: picker, onManageModels: () => setManageModels(true) })),
          manageModels && h(window.ModelOSModelManagement, { feedback, onClose: () => setManageModels(false),
            draft: (row, model) => {
              const tone = suggestedTone(row, model);
              return { tone, text: composeWorkspaceDraft({ ...row, mailbox: { profileName: mailbox.profile.name } }, "", tone, model) };
            } }),
          training && h("section", { hidden: section !== "training", className: "page page-wide workspace-training" },
            h(window.EmailFineTuneFlow, {
              emails: training.emails, entries: training.entries, previousModel: feedback.models[feedback.models.length - 1], firstModel: !feedback.hasCompletedRun, modelName: feedback.nextModelName,
              onBack: leaveTraining,
              onComplete: (run, materials, entries) => feedbackRef.current.finishRun(run, materials, entries, training.accountId),
            })),
          pendingNavigation && h(UnsavedDraftDialog, { onClose: () => setPendingNavigation(null), onDiscard: discardAndLeave })));
  }

  window.EmailAssistantView = Workspace;
  window.ModelOSMountEmailPreview(EmailWorkspaceProvider);
})();
