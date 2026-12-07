/**
 * AI Email Assistant — redesigned workspace view.
 * Overrides window.EmailAssistantView after app.bundle.js loads.
 * Reuses /api/email/* , local runtime health, and ModelOSUserStorage.
 */
(function () {
  "use strict";

  const h = React.createElement;
  const LOCAL_URL_DEFAULT = "http://127.0.0.1:8765";
  const TONES = ["Professional and concise", "Friendly and warm", "Brief", "Formal"];
  const PRIORITIES = ["HIGH", "MEDIUM", "LOW"];
  const CATEGORIES = ["School", "Work", "Personal", "Promotions", "Other"];
  const FILTERS = [
    { id: "attention", label: "Needs attention" },
    { id: "deadlines", label: "Deadlines" },
    { id: "reply", label: "Needs a reply" },
    { id: "all", label: "All emails" },
  ];
  const IMPORT_STAGES = [
    { id: "connecting", label: "Connecting to Gmail" },
    { id: "importing", label: "Importing emails" },
    { id: "analyzing", label: "Analyzing emails" },
    { id: "ready", label: "Ready to review" },
  ];
  const PRIORITY_BADGE = {
    HIGH: "badge-bad",
    MEDIUM: "badge-warn",
    LOW: "badge-neutral",
  };

  function isoDate(d) {
    const x = d instanceof Date ? d : new Date(d);
    if (Number.isNaN(x.getTime())) return "";
    return x.toISOString().slice(0, 10);
  }

  function daysAgo(n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return isoDate(d);
  }

  function formatWhen(iso) {
    if (!iso) return "";
    const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: iso.length > 10 ? "numeric" : undefined,
      minute: iso.length > 10 ? "2-digit" : undefined,
    });
  }

  function senderName(sender) {
    const m = String(sender || "").match(/^([^<]+)</);
    return (m ? m[1] : String(sender || "")).replace(/"/g, "").trim() || "Unknown";
  }

  function deadlineLabel(email, today = isoDate(new Date())) {
    if (!email?.deadline) return null;
    const ambiguous = !!email.deadline_ambiguous;
    const past = email.deadline < today;
    const prefix = ambiguous ? "Possible deadline" : past ? "Past deadline" : "Deadline";
    return `${prefix}: ${formatWhen(email.deadline)}`;
  }

  function needsAttention(email) {
    return (
      email.priority === "HIGH" ||
      email.action_needed ||
      (!!email.deadline && !email.deadline_ambiguous && email.priority !== "LOW")
    );
  }

  function loadPref(uid, key, fallback) {
    return window.ModelOSUserStorage?.load?.(uid, "email." + key, fallback) ?? fallback;
  }

  function savePref(uid, key, value) {
    window.ModelOSUserStorage?.save?.(uid, "email." + key, value);
  }

  function getUser() {
    return window.firebaseAuth?.currentUser || null;
  }

  async function emailApi(path, options = {}) {
    const user = getUser();
    if (!user) {
      const err = new Error("Sign in to connect Gmail and use live analysis.");
      err.code = "auth_required";
      throw err;
    }
    const token = await user.getIdToken();
    const res = await fetch("/api/email" + path, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || data.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function localFetch(base, path, options = {}) {
    const res = await fetch(String(base || LOCAL_URL_DEFAULT).replace(/\/$/, "") + path, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Local runtime failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  /** Expanded demo inbox — clearly fictional, labeled as preview analysis. */
  const SAMPLE_INBOX = Object.freeze({
    source: "demo",
    preview: true,
    preview_note:
      "Sample preview: these classifications are prepared demo results, not live model output.",
    analyzed_range: { from: daysAgo(7), to: isoDate(new Date()) },
    results: [
      {
        id: "demo-explicit-deadline",
        sender: "Dr. Maya Chen <maya.chen@umich.edu>",
        subject: "Research meeting — Thursday at 2 PM",
        date: "2026-11-17T09:20:00Z",
        summary: "Confirm Thursday 2 PM research meeting and bring revised experiment notes.",
        priority: "HIGH",
        priority_reason:
          "Direct request with a specific meeting time tomorrow and materials to prepare.",
        action_needed: true,
        reply_needed: true,
        deadline: "2026-11-18",
        deadline_ambiguous: false,
        deadline_evidence: "Thursday at 2 PM",
        category: "School",
        next_action: "Confirm attendance and note what you will bring.",
        questions: [
          "Can you meet Thursday at 2 PM?",
          "Will you bring the revised experiment notes?",
        ],
        body_excerpt:
          "Hi Florence,\n\nCan we meet Thursday at 2 PM to review the lab results? Please bring the revised experiment notes so we can walk through the changes together.\n\nThanks,\nMaya",
      },
      {
        id: "demo-ambiguous-deadline",
        sender: "Jordan Lee <jordan.lee@umich.edu>",
        subject: "Can we sync sometime next week?",
        date: "2026-11-16T15:40:00Z",
        summary: "Wants to schedule a project sync sometime next week — timing is unclear.",
        priority: "MEDIUM",
        priority_reason: "Scheduling request without a fixed date; useful to answer soon.",
        action_needed: true,
        reply_needed: true,
        deadline: "2026-11-23",
        deadline_ambiguous: true,
        deadline_evidence: "sometime next week",
        category: "Work",
        next_action: "Propose two concrete times for next week.",
        questions: ["When are you free sometime next week?"],
        body_excerpt:
          "Hey Florence,\n\nCould we sync sometime next week about the email assistant handoff? No rush on a specific hour — just whenever works.\n\nJordan",
      },
      {
        id: "demo-important-no-deadline",
        sender: "Prof. Elena Ruiz <eruiz@umich.edu>",
        subject: "Recommendation letter request",
        date: "2026-11-15T18:05:00Z",
        summary: "Asks whether you can write a graduate-school recommendation letter.",
        priority: "HIGH",
        priority_reason:
          "High-stakes personal request that needs a clear yes/no, even without a stated deadline.",
        action_needed: true,
        reply_needed: true,
        deadline: "",
        deadline_ambiguous: false,
        deadline_evidence: "",
        category: "School",
        next_action: "Decide whether you can write the letter and say what you need from them.",
        questions: [
          "Are you able to write a recommendation letter?",
          "What materials should I send you?",
        ],
        body_excerpt:
          "Dear Florence,\n\nI am applying to graduate programs and would be grateful if you could write a recommendation letter. If you are willing, I can send my CV, statement draft, and program list.\n\nThere is no hard deadline in this note — I mainly need to know if you can do it.\n\nWarmly,\nElena",
      },
      {
        id: "demo-promo-expiry",
        sender: "Campus Gear Outlet <deals@campusgear.example>",
        subject: "Flash sale ends Friday — 40% off",
        date: "2026-11-16T08:10:00Z",
        summary: "Promotional sale ends Friday; no personal action required.",
        priority: "LOW",
        priority_reason:
          "Marketing expiry date is not a personal deadline and does not need a reply.",
        action_needed: false,
        reply_needed: false,
        deadline: "2026-11-21",
        deadline_ambiguous: false,
        deadline_evidence: "sale ends Friday",
        category: "Promotions",
        next_action: "No action needed unless you want the sale.",
        questions: [],
        body_excerpt:
          "FLASH SALE — 40% off campus apparel through Friday. Use code GOBLUE40. Unsubscribe anytime.\n\nThis message is promotional.",
      },
      {
        id: "demo-multi-questions",
        sender: "Sam Okonkwo <sokonkwo@umich.edu>",
        subject: "Quick questions on the midterm checklist",
        date: "2026-11-17T11:00:00Z",
        summary: "Asks three concrete questions about the midterm project checklist.",
        priority: "HIGH",
        priority_reason: "Multiple unanswered questions that block the sender’s next steps.",
        action_needed: true,
        reply_needed: true,
        deadline: "",
        deadline_ambiguous: false,
        deadline_evidence: "",
        category: "School",
        next_action: "Answer each listed question in your reply.",
        questions: [
          "Is the demo video required for the mid-term submission?",
          "Should the checklist be uploaded as PDF or DOCX?",
          "Can teammates share one Gmail connection for the prototype?",
        ],
        body_excerpt:
          "Hi Florence,\n\nA few questions on the midterm checklist:\n1) Is the demo video required for the mid-term submission?\n2) Should the checklist be uploaded as PDF or DOCX?\n3) Can teammates share one Gmail connection for the prototype?\n\nThanks!\nSam",
      },
      {
        id: "demo-no-action",
        sender: "Model OS Weekly <updates@modelosai.net>",
        subject: "Your weekly product digest",
        date: "2026-11-16T07:30:00Z",
        summary: "FYI product digest summarizing shipped updates — no reply needed.",
        priority: "LOW",
        priority_reason: "Informational newsletter with no requests or decisions.",
        action_needed: false,
        reply_needed: false,
        deadline: "",
        deadline_ambiguous: false,
        deadline_evidence: "",
        category: "Promotions",
        next_action: "No action needed.",
        questions: [],
        body_excerpt:
          "This week: clearer email triage labels, optional writing preferences, and local model health checks.\n\nNo action required — reading is optional.",
      },
    ],
  });

  const SAMPLE_DRAFTS = {
    "demo-explicit-deadline":
      "Hi Maya,\n\nThursday at 2 PM works for me. I will bring the revised experiment notes and can walk through the changes.\n\nBest,\nFlorence",
    "demo-ambiguous-deadline":
      "Hi Jordan,\n\nNext week works. I can do Tuesday 11:00–11:30 AM or Wednesday 2:00–2:30 PM. Do either of those work for you?\n\nThanks,\nFlorence",
    "demo-important-no-deadline":
      "Dear Elena,\n\nThank you for asking. I can write the recommendation letter. Please send your CV, statement draft, program list, and any points you would like me to emphasize.\n\nBest regards,\nFlorence",
    "demo-multi-questions":
      "Hi Sam,\n\n1) Yes — include a short demo video with the mid-term submission.\n2) Upload the checklist as PDF.\n3) Teammates should use separate Gmail connections for the prototype so permissions stay clear.\n\nHappy to clarify further.\nFlorence",
  };

  function normalizeEmail(row) {
    const action = !!row.action_needed;
    return {
      id: String(row.id || ""),
      sender: row.sender || "Unknown",
      address: row.address || "",
      mailbox: row.mailbox,
      sampleId: row.sampleId,
      subject: row.subject || "(no subject)",
      date: row.date || "",
      summary: row.summary || "",
      priority: PRIORITIES.includes(row.priority) ? row.priority : "MEDIUM",
      priority_reason: row.priority_reason || "",
      action_needed: action,
      reply_needed: row.reply_needed != null ? !!row.reply_needed : action,
      deadline: row.deadline || "",
      deadline_ambiguous: !!row.deadline_ambiguous,
      deadline_evidence: row.deadline_evidence || "",
      category: row.category || "Other",
      writingProfile: row.writingProfile || null,
      purpose: row.purpose || "",
      reviewed: !!row.reviewed,
      reviewStatus: row.reviewStatus || "pending",
      next_action: row.next_action || (action ? "Review and respond." : "No action needed."),
      questions: Array.isArray(row.questions) ? row.questions : [],
      body_excerpt: row.body_excerpt || row.body || "",
      analysis_status: row.analysis_status || "ok",
      error: row.error || "",
      _localEdits: row._localEdits || false,
    };
  }

  function filterEmails(list, filterId) {
    switch (filterId) {
      case "attention":
        return list.filter(needsAttention);
      case "deadlines":
        return list.filter((e) => !!e.deadline);
      case "reply":
        return list.filter((e) => e.reply_needed || e.action_needed);
      default:
        return list;
    }
  }

  function PageHeader({ eyebrow, title, sub, children }) {
    return h(
      "div",
      { className: "between wrap fu", style: { gap: 16, marginBottom: 18, alignItems: "flex-end" } },
      h(
        "div",
        { className: "stack", style: { gap: 6 } },
        eyebrow ? h("div", { className: "eyebrow" }, eyebrow) : null,
        h("h1", { className: "h1" }, title),
        sub ? h("p", { className: "sub", style: { margin: 0, color: "var(--ink-2)", maxWidth: "54ch" } }, sub) : null
      ),
      children || null
    );
  }

  function Banner({ kind, children, actions }) {
    return h(
      "div",
      { className: "ea2-banner", "data-kind": kind || "info", role: "status" },
      h("div", { className: "grow" }, children),
      actions || null
    );
  }

  function ModelBar({ model, onChange, onRecheck, showSetup, onToggleSetup }) {
    const ready = !!(model?.ok && model?.model);
    return h(
      React.Fragment,
      null,
      h(
        "div",
        { className: "ea2-modelbar", "data-ready": ready ? "1" : "0" },
        h("span", { className: "status-dot", "aria-hidden": "true" }),
        h(
          "div",
          { className: "grow" },
          ready
            ? h(
                React.Fragment,
                null,
                h("strong", null, "Model ready"),
                " · ",
                model.model,
                model.backend ? h("span", { className: "caption" }, ` (${model.backend})`) : null
              )
            : h(
                React.Fragment,
                null,
                h("strong", null, "No compatible model detected"),
                h("div", { className: "caption" }, model?.error || "Sample preview still works. Connect a local runtime for live analysis.")
              )
        ),
        h(
          "button",
          { type: "button", className: "btn btn-ghost btn-sm", onClick: onRecheck },
          "Recheck"
        ),
        h(
          "button",
          { type: "button", className: "btn btn-secondary btn-sm", onClick: onChange },
          "Change model"
        ),
        !ready
          ? h(
              "button",
              { type: "button", className: "btn btn-primary btn-sm", onClick: onToggleSetup },
              showSetup ? "Hide setup" : "Setup guide"
            )
          : null
      ),
      showSetup && !ready
        ? h(
            "div",
            { className: "ea2-setup", style: { marginTop: 10 } },
            h("strong", null, "Guided local model setup"),
            h(
              "ol",
              null,
              h(
                "li",
                null,
                "Install Ollama from ",
                h("a", { href: "https://ollama.com/download", target: "_blank", rel: "noreferrer" }, "ollama.com/download"),
                "."
              ),
              h("li", null, "Download the Model OS project and unzip it."),
              h(
                "li",
                null,
                "In a terminal, run ",
                h("code", null, "bash email-agent/start_local.sh"),
                " from the project folder."
              ),
              h("li", null, "Return here and click Recheck. We only mark a model ready after a successful health check.")
            )
          )
        : null
    );
  }

  function ChangeModelModal({ open, localUrl, aiWhere, onClose, onSave, onRecheck }) {
    const [url, setUrl] = React.useState(localUrl);
    const [where, setWhere] = React.useState(aiWhere);
    React.useEffect(() => {
      if (open) {
        setUrl(localUrl);
        setWhere(aiWhere);
      }
    }, [open, localUrl, aiWhere]);
    if (!open) return null;
    return h(
      "div",
      {
        className: "scrim",
        role: "presentation",
        onMouseDown: (e) => {
          if (e.target === e.currentTarget) onClose();
        },
      },
      h(
        "div",
        { className: "modal", role: "dialog", "aria-modal": "true", "aria-label": "Change model" },
        h(
          "div",
          { className: "modal-hd between" },
          h("div", { className: "h3" }, "Change model"),
          h(
            "button",
            { type: "button", className: "icon-btn", onClick: onClose, "aria-label": "Close" },
            "×"
          )
        ),
        h(
          "div",
          { className: "stack card-pad", style: { gap: 12 } },
          h(
            "p",
            { className: "caption", style: { margin: 0 } },
            "We recommend a compatible installed runtime when health checks succeed. Nothing here pretends a model is installed."
          ),
          h(
            "label",
            null,
            "Where to run analysis",
            h(
              "select",
              {
                className: "ea2-select",
                value: where,
                onChange: (e) => setWhere(e.target.value),
                style: { width: "100%" },
              },
              h("option", { value: "auto" }, "Auto — prefer local when healthy"),
              h("option", { value: "local" }, "Local runtime only"),
              h("option", { value: "server" }, "Model OS server")
            )
          ),
          h(
            "label",
            null,
            "Local runtime URL",
            h("input", {
              className: "ea2-field",
              value: url,
              onChange: (e) => setUrl(e.target.value),
              style: { width: "100%" },
            })
          ),
          h(
            "div",
            { className: "row", style: { gap: 8, justifyContent: "flex-end" } },
            h(
              "button",
              {
                type: "button",
                className: "btn btn-secondary",
                onClick: () => onRecheck(url),
              },
              "Check health"
            ),
            h(
              "button",
              {
                type: "button",
                className: "btn btn-primary",
                onClick: () => onSave({ localUrl: url, aiWhere: where }),
              },
              "Save"
            )
          )
        )
      )
    );
  }

  function ImportPanel({
    from,
    to,
    setFrom,
    setTo,
    stage,
    elapsedSec,
    counts,
    error,
    tech,
    onImport,
    onRetry,
    busy,
  }) {
    const stageIndex = IMPORT_STAGES.findIndex((s) => s.id === stage);
    return h(
      "div",
      { className: "ea2-import fu" },
      h("div", { className: "h3" }, "Import from Gmail"),
      h(
        "p",
        { className: "caption", style: { margin: 0 } },
        "Choose a date range before importing. Default is the last seven days."
      ),
      h(
        "div",
        { className: "range-row" },
        h(
          "label",
          null,
          "From",
          h("input", {
            type: "date",
            value: from,
            onChange: (e) => setFrom(e.target.value),
            disabled: busy,
          })
        ),
        h(
          "label",
          null,
          "To",
          h("input", {
            type: "date",
            value: to,
            onChange: (e) => setTo(e.target.value),
            disabled: busy,
          })
        ),
        h(
          "button",
          {
            type: "button",
            className: "btn btn-primary",
            onClick: onImport,
            disabled: busy || !from || !to,
          },
          busy ? "Working…" : "Import & analyze"
        )
      ),
      stage
        ? h(
            "div",
            { className: "ea2-stages", "aria-live": "polite" },
            IMPORT_STAGES.map((s, i) => {
              let state = "pending";
              if (error && i === stageIndex) state = "error";
              else if (stage === "ready" && i <= stageIndex) state = "done";
              else if (i < stageIndex) state = "done";
              else if (i === stageIndex) state = "active";
              const countText =
                s.id === "importing" && counts?.imported != null
                  ? `${counts.imported} imported`
                  : s.id === "analyzing" && counts?.analyzed != null
                    ? `${counts.analyzed} analyzed`
                    : s.id === "ready" && counts?.ready != null
                      ? `${counts.ready} ready`
                      : "";
              return h(
                "div",
                { key: s.id, className: "ea2-stage", "data-state": state },
                h("span", null, state === "done" ? "✓" : state === "active" ? "●" : "○"),
                h("span", null, s.label),
                h("span", { className: "caption" }, countText)
              );
            }),
            h(
              "div",
              { className: "caption" },
              error
                ? error
                : stage === "ready"
                  ? "Import complete."
                  : `Elapsed ${elapsedSec}s — progress reflects real backend stages only.`
            )
          )
        : null,
      error
        ? h(
            "div",
            { className: "row", style: { gap: 8 } },
            h("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: onRetry }, "Retry"),
            h(
              "span",
              { className: "ea2-note" },
              "Completed analysis from earlier steps is kept when the backend returns it."
            )
          )
        : null,
      tech
        ? h(
            "details",
            { className: "ea2-tech" },
            h("summary", null, "Technical details"),
            h("pre", null, tech)
          )
        : null
    );
  }

  function EmailRow({ email, selected, onSelect, demoToday, hasDraft }) {
    const dl = deadlineLabel(email, demoToday);
    return h(
      "button",
      {
        type: "button",
        className: "ea2-mail",
        "data-p": email.priority,
        "aria-current": selected ? "true" : undefined,
        onClick: () => onSelect(email.id),
      },
      h("div", { className: "from" }, senderName(email.sender)),
      h("div", { className: "subj" }, email.subject),
      h("div", { className: "sum" }, email.summary),
      h(
        "div",
        { className: "meta-row" },
        h("span", { className: `badge ${PRIORITY_BADGE[email.priority] || "badge-neutral"}` }, email.priority),
        email.reply_needed || email.action_needed
          ? h("span", { className: "badge badge-info" }, "Needs reply")
          : h("span", { className: "badge badge-neutral" }, "No reply needed"),
        dl ? h("span", { className: "badge badge-warn" }, dl) : null,
        hasDraft ? h("span", { className: "badge badge-good" }, "Draft") : null,
        email._localEdits && !demoToday ? h("span", { className: "badge badge-accent" }, "Local edit") : null
      )
    );
  }

  function workspaceLabelPatch(checked) { return { reply_needed: checked }; }
  function DetailPanel({
    email,
    source,
    categories = CATEGORIES, demoToday, replyEditor, workspaceDetail,
    draftState,
    onPatch,
    onStartReply,
    onFactChange,
    onGenerateDraft,
    onDraftChange,
    onShorten,
    onTone,
    onRegenerate,
    onCopy,
    onOpenGmail,
    busyDraft,
    tone,
    gmailSupported,
  }) {
    if (!email) {
      return h(
        "div",
        { className: "ea2-detail-panel" },
        h("div", { className: "ea2-empty" }, h("div", { className: "h3" }, "Select an email"), h("p", { className: "caption" }, "Review suggestions, correct labels, then draft a reply."))
      );
    }

    const dl = deadlineLabel(email, demoToday);
    const facts = draftState?.facts || {};
    const questions = email.questions || [];
    const missing = questions.filter((q) => !String(facts[q] || "").trim());
    const showReply = !!draftState?.open;

    return h(
      "div",
      { className: "ea2-detail-panel" },
      h(
        "div",
        { className: "ea2-detail-hd between" },
        h(
          "div",
          { className: "stack", style: { gap: 2, minWidth: 0 } },
          h("div", { className: "eyebrow" }, senderName(email.sender)),
          h("div", { className: "h3", style: { overflow: "hidden", textOverflow: "ellipsis" } }, email.subject)
        ),
        !replyEditor && h(
          "button",
          {
            type: "button",
            className: workspaceDetail ? "btn btn-ghost btn-sm" : "btn btn-primary btn-sm",
            onClick: onStartReply,
            disabled: !workspaceDetail && !(email.reply_needed || email.action_needed) && email.priority === "LOW",
          },
          workspaceDetail ? "Draft a reply" : "Help me reply"
        )
      ),
      h(
        "div",
        { className: "ea2-detail-body", "data-has-reply": Boolean(replyEditor) },
        h(
          "div",
          { className: "stack", style: { gap: 6 } },
          h("div", { className: "eyebrow" }, "Original email"),
          h("div", { className: "ea2-orig" }, email.body_excerpt || "(No body available for this message.)")
        ),
        h(
          "div",
          { className: "ea2-explain" },
          h("div", { className:"eyebrow" }, "AI insights"),
          h("div", null, h("strong", null, "Summary: "), email.summary),
          !workspaceDetail && email.purpose && h("div", null, h("strong", null, "Purpose: "), email.purpose),
          !workspaceDetail && h("div", null, h("strong", null, "Suggested next action: "), email.next_action),
          !workspaceDetail && email.priority_reason
            ? h("div", null, h("strong", null, "Why this priority: "), email.priority_reason)
            : null,
          dl
            ? h(
                "div",
                null,
                h("strong", null, dl),
                !workspaceDetail && email.deadline_evidence
                  ? h("span", { className: "caption" }, ` — supporting text: “${email.deadline_evidence}”`)
                  : null
              )
            : !workspaceDetail && h("div", { className: "caption" }, "No deadline extracted. Ambiguous or missing dates are not invented."),
          source === "demo" && !demoToday
            ? h("div", { className: "caption" }, "Preview analysis (sample data).")
            : null
        ),
        h(
          "div",
          { className: "stack", style: { gap: 8 } },
          h("div", { className: "eyebrow" }, "Email properties"),
          h(
            "div",
            { className: "ea2-correct", "data-workspace-detail": workspaceDetail ? "" : undefined },
            h(
              "label",
              null,
              "Priority",
              h(
                "select",
                {
                  className: "ea2-select",
                  "aria-label": "Priority",
                  value: email.priority,
                  onChange: (e) => onPatch({ priority: e.target.value }),
                },
                PRIORITIES.map((p) => h("option", { key: p, value: p }, p))
              )
            ),
            !workspaceDetail && h(
              "label",
              null,
              "Deadline",
              h("input", {
                type: "date",
                "aria-label": "Deadline",
                className: "ea2-field",
                value: email.deadline || "",
                onChange: (e) =>
                  onPatch({
                    deadline: e.target.value,
                    deadline_ambiguous: false,
                    deadline_evidence: e.target.value
                      ? email.deadline_evidence || "Corrected by you"
                      : "",
                  }),
              })
            ),
            h(
              "label",
              null,
              "Label",
              h(
                "select",
                {
                  className: "ea2-select",
                  "aria-label": "Label",
                  value: email.category,
                  onChange: (e) => onPatch({ category: e.target.value }),
                },
                categories.map((c) => h("option", { key: c, value: c }, c))
              )
            )
          ),
          !workspaceDetail && h(
            "label",
            { className: "row", style: { gap: 8, fontSize: 13 } },
            h("input", {
              type: "checkbox",
              checked: !!email.reply_needed,
              onChange: (e) =>
                onPatch(workspaceLabelPatch(e.target.checked)),
            }),
            "Needs a reply"
          ),
          !workspaceDetail && h("label", { className:"row", style:{ gap:8, fontSize:13 } }, h("input",{type:"checkbox",checked:!!email.action_needed,onChange:e=>onPatch({action_needed:e.target.checked})}), "Needs action"),
          !workspaceDetail && h(
            "label",
            { className: "row", style: { gap: 8, fontSize: 13 } },
            h("input", {
              type: "checkbox",
              checked: !!email.deadline_ambiguous,
              onChange: (e) => onPatch({ deadline_ambiguous: e.target.checked }),
              disabled: !email.deadline,
            }),
            "Mark deadline as possible (ambiguous)"
          ),
          !demoToday && h(
            "p",
            { className: "ea2-note", style: { margin: 0 } },
            "Corrections update local organization in this workspace only. They are not written back to Gmail with the current permission scope."
          )
        ),
        replyEditor || (!workspaceDetail && showReply
          ? h(
              "div",
              { className: "stack", style: { gap: 12 } },
              h("div", { className: "h3" }, "Help me reply"),
              h("p", { className: "ea2-note", style: { margin: 0 } }, "Original message stays above. We only use facts you provide — availability and commitments are never invented."),
              questions.length
                ? h(
                    "div",
                    { className: "ea2-questions" },
                    h("div", { className: "eyebrow" }, "Questions / requests to answer"),
                    questions.map((q) => h("div", { key: q, className: "ea2-q" }, q))
                  )
                : h("div", { className: "caption" }, "No explicit questions detected. Add any facts you want included."),
              h(
                "div",
                { className: "ea2-facts" },
                (questions.length ? questions : ["Anything the reply should include"]).map((q) =>
                  h(
                    "label",
                    { key: q },
                    q,
                    h("input", {
                      className: "ea2-field",
                      style: { width: "100%" },
                      value: facts[q] || "",
                      onChange: (e) => onFactChange(q, e.target.value),
                      placeholder: "Your answer or fact (required before drafting if listed)",
                    })
                  )
                )
              ),
              missing.length
                ? h(
                    "div",
                    { className: "caption" },
                    `Provide answers for ${missing.length} item(s) before generating a draft.`
                  )
                : null,
              h(
                "div",
                { className: "ea2-draft-tools" },
                h(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-primary btn-sm",
                    disabled: busyDraft || missing.length > 0,
                    onClick: onGenerateDraft,
                  },
                  busyDraft ? "Drafting…" : draftState?.text ? "Update draft" : "Generate draft"
                ),
                h(
                  "select",
                  {
                    className: "ea2-select",
                    value: tone,
                    onChange: (e) => onTone(e.target.value),
                    "aria-label": "Tone",
                  },
                  TONES.map((t) => h("option", { key: t, value: t }, t))
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-secondary btn-sm",
                    disabled: !draftState?.text || busyDraft,
                    onClick: onShorten,
                  },
                  "Shorten"
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-secondary btn-sm",
                    disabled: busyDraft || missing.length > 0,
                    onClick: onRegenerate,
                  },
                  "Regenerate"
                ),
                h(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-secondary btn-sm",
                    disabled: !draftState?.text,
                    onClick: onCopy,
                  },
                  "Copy draft"
                ),
                gmailSupported
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "btn btn-ghost btn-sm",
                        disabled: !draftState?.text,
                        onClick: onOpenGmail,
                      },
                      "Open in Gmail"
                    )
                  : null
              ),
              draftState?.text != null
                ? h("textarea", {
                    className: "ea2-textarea",
                    value: draftState.text,
                    onChange: (e) => onDraftChange(e.target.value),
                    "aria-label": "Editable reply draft",
                  })
                : null,
              draftState?.note
                ? h("div", { className: "caption" }, draftState.note)
                : h(
                    "div",
                    { className: "ea2-note" },
                    "Nothing is sent from this app. Copy the draft into your email client."
                  )
            )
          : null)
      )
    );
  }

  function PreferencesPanel({ open, prefs, onChange, onSave, onClear, onClose }) {
    if (!open) return null;
    return h(
      "div",
      { className: "ea2-prefs fu" },
      h(
        "div",
        { className: "between" },
        h("div", { className: "h3" }, "Writing preferences"),
        h("button", { type: "button", className: "icon-btn", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      h(
        "p",
        { className: "ea2-note", style: { margin: 0 } },
        "Persistent preferences (like shorter greetings) are separate from one-time reply facts. Editing a draft does not train the model."
      ),
      h(
        "label",
        { className: "row", style: { gap: 8 } },
        h("input", {
          type: "checkbox",
          checked: !!prefs.enabled,
          onChange: (e) => onChange({ ...prefs, enabled: e.target.checked }),
        }),
        "Save and use these preferences for future drafts"
      ),
      h(
        "label",
        null,
        "Default tone",
        h(
          "select",
          {
            className: "ea2-select",
            style: { width: "100%", marginTop: 5 },
            value: prefs.tone || TONES[0],
            onChange: (e) => onChange({ ...prefs, tone: e.target.value }),
          },
          TONES.map((t) => h("option", { key: t, value: t }, t))
        )
      ),
      h(
        "label",
        null,
        "Style notes",
        h("textarea", {
          className: "ea2-textarea",
          style: { marginTop: 5, minHeight: 80 },
          value: prefs.instructions || "",
          onChange: (e) => onChange({ ...prefs, instructions: e.target.value }),
          placeholder: "e.g. Shorter greetings. Confirm deadlines explicitly. Sign as Florence.",
        })
      ),
      h(
        "div",
        { className: "row", style: { gap: 8 } },
        h("button", { type: "button", className: "btn btn-primary btn-sm", onClick: onSave }, "Save preferences"),
        h("button", { type: "button", className: "btn btn-ghost btn-sm", onClick: onClear }, "Remove saved preferences"),
        h(
          "button",
          {
            type: "button",
            className: "btn btn-ghost btn-sm",
            onClick: () => window.ModelOSSetView?.("conversations"),
          },
          "Training Data Studio"
        )
      )
    );
  }

  function buildPrompt(email, facts, tone, styleNotes) {
    const factLines = Object.entries(facts || {})
      .filter(([, v]) => String(v || "").trim())
      .map(([k, v]) => `- ${k}: ${v}`)
      .join("\n");
    return [
      `Write a reply to this email.`,
      `Tone: ${tone}.`,
      styleNotes ? `Style preferences: ${styleNotes}` : "",
      `Subject: ${email.subject}`,
      `From: ${email.sender}`,
      `Summary: ${email.summary}`,
      email.body_excerpt ? `Original:\n${email.body_excerpt}` : "",
      factLines ? `Facts from the user (do not invent others):\n${factLines}` : "No extra facts provided.",
      "Do not invent availability, commitments, or personal information.",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  function shortenText(text) {
    const parts = String(text || "")
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length <= 2) {
      return parts.join("\n\n").replace(/\s+/g, " ").trim();
    }
    return [parts[0], parts[parts.length - 1]].join("\n\n");
  }

  function EmailAssistantView({ workspace } = {}) {
    const [user, setUser] = React.useState(() => getUser());
    const uid = user?.uid || "anon";

    React.useEffect(() => {
      let unsub = () => {};
      let cancelled = false;
      (async () => {
        try {
          const { auth, authSdk } = await window.ModelOSAuth.initialize();
          if (cancelled) return;
          setUser(auth.currentUser || null);
          unsub = authSdk.onAuthStateChanged(auth, (u) => setUser(u || null));
        } catch (_) {
          setUser(getUser());
        }
      })();
      return () => {
        cancelled = true;
        unsub();
      };
    }, []);

    const [phase, setPhase] = React.useState("onboarding"); // onboarding | import | workspace
    const [source, setSource] = React.useState(null); // demo | google
    const [emails, setEmails] = React.useState([]);
    const [selectedId, setSelectedId] = React.useState(null);
    const [detailOpen, setDetailOpen] = React.useState(false);
    const [manualReplyId, setManualReplyId] = React.useState(null);
    const [filter, setFilter] = React.useState("attention");
    const [banner, setBanner] = React.useState(null);
    const [model, setModel] = React.useState({ checked: false, ok: false, model: "", backend: "", error: "" });
    const [localUrl, setLocalUrl] = React.useState(() => loadPref(uid, "localUrl", LOCAL_URL_DEFAULT));
    const [aiWhere, setAiWhere] = React.useState(() => loadPref(uid, "aiWhere", "auto"));
    const [showSetup, setShowSetup] = React.useState(false);
    const [changeOpen, setChangeOpen] = React.useState(false);
    const [from, setFrom] = React.useState(daysAgo(7));
    const [to, setTo] = React.useState(isoDate(new Date()));
    const [importStage, setImportStage] = React.useState("");
    const [importBusy, setImportBusy] = React.useState(false);
    const [importError, setImportError] = React.useState("");
    const [importCounts, setImportCounts] = React.useState(null);
    const [importTech, setImportTech] = React.useState("");
    const [elapsedSec, setElapsedSec] = React.useState(0);
    const importStarted = React.useRef(0);
    const [connectionsOpen, setConnectionsOpen] = React.useState(false);
    const [drafts, setDrafts] = React.useState({}); // id -> { open, facts, text, dirty, note, baseline }
    const [busyDraft, setBusyDraft] = React.useState(false);
    const [tone, setTone] = React.useState(() => loadPref(uid, "tone", TONES[0]));
    const [prefsOpen, setPrefsOpen] = React.useState(false);
    const [prefs, setPrefs] = React.useState(() => ({
      enabled: !!loadPref(uid, "prefsEnabled", false),
      tone: loadPref(uid, "tone", TONES[0]),
      instructions: loadPref(uid, "policy", ""),
    }));
    const [gmailConnected, setGmailConnected] = React.useState(false);
    const [rangeMeta, setRangeMeta] = React.useState(null);

    const selected = emails.find((e) => e.id === selectedId) || null;
    const workspaceDetail = Boolean(workspace && source === "demo");
    const scopedFeedback = workspaceDetail && selected
      ? { ...workspace.feedback, ...workspace.feedback.modelScope(selected.mailbox?.id) } : workspace?.feedback;
    const workspaceModel = workspaceDetail ? scopedFeedback.activeModel : null;
    const workspaceDraft = workspaceModel && selected ? workspace.feedback.draftFor(selected.id, workspaceModel.id) : null;
    const showWorkspaceReply = workspaceDetail && selected &&
      (selected.reply_needed || selected.id === manualReplyId || typeof workspaceDraft?.draft === "string");
    function openWorkspaceComposer() {
      if (!selected) return;
      setManualReplyId(selected.id);
      requestAnimationFrame(() => document.getElementById("workspace-reply")?.scrollIntoView({ block: "nearest" }));
    }
    const visible = filterEmails(emails, filter);
    const sampleRows = workspace?.inbox.rows;
    const sampleReady = workspace?.inbox.ready;
    const replyRequest = workspace?.replyRequest;

    React.useEffect(() => {
      if (!workspace || source === "google") return;
      if (!sampleReady) {
        setEmails([]);
        setSelectedId(null);
        if (source === "demo") {
          setSource(null);
          setPhase("onboarding");
        }
        return;
      }
      const next = sampleRows.map(row => normalizeEmail({
        ...row, sender: row.sender + " <" + row.address + ">", priority: row.priority.toUpperCase(),
      }));
      setEmails(next);
      setSelectedId(current => next.some(email => email.id === current) ? current :
        next.find(needsAttention)?.id || next[0]?.id || null);
      setSource("demo");
      setPhase("workspace");
    }, [sampleRows, sampleReady, source]);

    React.useEffect(() => {
      if (!replyRequest || !sampleRows?.some(row => row.id === replyRequest.id)) return;
      setPhase("workspace");
      setSource("demo");
      setSelectedId(replyRequest.id);
      setDetailOpen(true);
      setFilter("all");
      setManualReplyId(replyRequest.showReply ? replyRequest.id : null);
    }, [replyRequest]);

    const checkModel = React.useCallback(
      async (url = localUrl) => {
        try {
          const health = await localFetch(url, "/health");
          const ok = !!(health && (health.ok === true || health.model));
          const name =
            (typeof health.model === "string" && health.model) ||
            health.model?.model ||
            health.model_name ||
            "";
          const backend = health.backend || health.engine || "local";
          const next = {
            checked: true,
            ok: ok && !!name,
            model: ok ? name || "" : "",
            backend,
            error: ok && name ? "" : "Local runtime responded but no compatible model name was reported.",
            where: "local",
          };
          if (!next.ok) next.error = next.error || "Local runtime is not ready.";
          setModel(next);
          return next;
        } catch (err) {
          // Optional: probe server path without claiming success
          let serverNote = "";
          try {
            if (getUser()) {
              await emailApi("/connections");
              serverNote = " Account API reachable; local model still required for private inference.";
            }
          } catch (_) {}
          const next = {
            checked: true,
            ok: false,
            model: "",
            backend: "",
            error: (err.message || "Could not reach local runtime.") + serverNote,
            where: "none",
          };
          setModel(next);
          return next;
        }
      },
      [localUrl]
    );

    React.useEffect(() => {
      if (!workspace) checkModel();
    }, [checkModel, workspace]);

    React.useEffect(() => {
      const params = new URLSearchParams(window.location.search);
      const flag = params.get("email_assistant");
      if (flag === "connected") {
        setBanner({ kind: "ok", text: "Gmail connected. Choose a date range to import." });
        setPhase("import");
        setSource("google");
        setGmailConnected(true);
      } else if (flag === "connection_error") {
        setBanner({
          kind: "error",
          text: "Gmail connection was not completed. You can retry or try sample emails.",
        });
      }
    }, []);

    React.useEffect(() => {
      if (!importBusy) return undefined;
      importStarted.current = Date.now();
      const t = setInterval(() => {
        setElapsedSec(Math.round((Date.now() - importStarted.current) / 1000));
      }, 500);
      return () => clearInterval(t);
    }, [importBusy]);

    React.useEffect(() => {
      let alive = true;
      (async () => {
        if (!getUser()) return;
        try {
          const data = await emailApi("/connections");
          if (!alive) return;
          const providers = data.providers || data.connected || [];
          const list = Array.isArray(providers) ? providers : Object.keys(providers).filter((k) => providers[k]);
          setGmailConnected(list.includes("google") || list.includes("gmail"));
        } catch (_) {}
      })();
      return () => {
        alive = false;
      };
    }, []);

    const useLocal =
      aiWhere === "local" || (aiWhere === "auto" && model.ok);

    async function runChat(payload) {
      if (source === "demo") {
        // Demo / preview path handled by callers
        return null;
      }
      if (useLocal && model.ok) {
        const cloud = await emailApi("/chat", {
          method: "POST",
          body: JSON.stringify({ ...payload, execution: "local" }),
        });
        if (cloud.run_locally && cloud.endpoint) {
          const local = await localFetch(localUrl, "/" + String(cloud.endpoint).replace(/^\//, ""), {
            method: "POST",
            body: JSON.stringify(cloud.payload || payload),
          });
          try {
            await emailApi("/complete", {
              method: "POST",
              body: JSON.stringify({
                action: payload.action,
                result: { ...local, results: (local.results || []).map(({ body_excerpt, ...rest }) => rest) },
              }),
            });
          } catch (_) {}
          return local;
        }
        return cloud;
      }
      return emailApi("/chat", { method: "POST", body: JSON.stringify(payload) });
    }

    function enterSample() {
      if (workspace) { setBanner(null); workspace.onSample(); return; }
      const rows = SAMPLE_INBOX.results.map(normalizeEmail);
      setSource("demo");
      setEmails(rows);
      setSelectedId(rows.find((r) => needsAttention(r))?.id || rows[0]?.id || null);
      setFilter("attention");
      setRangeMeta(SAMPLE_INBOX.analyzed_range);
      setPhase("workspace");
      setBanner({
        kind: "demo",
        text: SAMPLE_INBOX.preview_note,
      });
      setDrafts({});
    }

    async function startGmailConnect() {
      setBanner(null);
      if (workspace?.offline) {
        setBanner({ kind: "error", text: "Gmail is available in the hosted Model OS app. You can try the full workflow with sample emails here." });
        return;
      }
      if (!getUser()) {
        setBanner({
          kind: "error",
          text: "Sign in to Model OS first, then connect Gmail. Sample emails still work without Gmail.",
        });
        return;
      }
      try {
        setImportStage("connecting");
        setImportBusy(true);
        setImportError("");
        const data = await emailApi("/oauth/google/start", { method: "POST", body: "{}" });
        if (data.url) {
          window.location.assign(data.url);
          return;
        }
        // Already connected
        setGmailConnected(true);
        setSource("google");
        setPhase("import");
        setImportBusy(false);
        setImportStage("");
      } catch (err) {
        setImportBusy(false);
        setImportStage("");
        if (err.status === 403 || err.status === 401) {
          setImportError("Permission denied. Check Gmail access was granted.");
        } else {
          setImportError(err.message || "Could not start Gmail connection.");
        }
        setPhase("import");
        setSource("google");
        setBanner({ kind: "error", text: err.message || "Connection failed." });
      }
    }

    async function importGmail() {
      setImportBusy(true);
      setImportError("");
      setImportTech("");
      setImportCounts(null);
      setElapsedSec(0);
      setImportStage("connecting");
      try {
        if (!getUser()) throw Object.assign(new Error("Sign in required."), { code: "auth_required" });
        setImportStage("importing");
        const payload = {
          provider: "google",
          from,
          to,
          max_emails: Number(loadPref(uid, "limit", 25)) || 25,
          action: "triage",
          priority_policy: prefs.enabled ? prefs.instructions : loadPref(uid, "policy", ""),
        };
        setImportStage("analyzing");
        let result;
        try {
          result = await runChat(payload);
        } catch (err) {
          // Preserve any partial results the backend attached
          if (err.data?.results?.length) {
            const partial = err.data.results.map(normalizeEmail);
            setEmails((prev) => {
              const map = new Map(prev.map((e) => [e.id, e]));
              partial.forEach((e) => map.set(e.id, e));
              return [...map.values()];
            });
            setImportCounts({
              imported: err.data.imported ?? partial.length,
              analyzed: partial.length,
              ready: partial.length,
            });
          }
          throw err;
        }
        if (!result) {
          throw new Error("Live Gmail analysis is unavailable in this environment. Try sample emails, or ensure the API and model runtime are running.");
        }
        const rows = (result.results || []).map(normalizeEmail);
        setImportCounts({
          imported: result.imported ?? rows.length,
          analyzed: rows.length,
          ready: rows.length,
        });
        if (!rows.length) {
          setImportStage("ready");
          setImportBusy(false);
          setBanner({
            kind: "error",
            text: "No emails found in that date range. Adjust the range and retry, or try sample emails.",
          });
          setEmails([]);
          setPhase("workspace");
          setSource("google");
          return;
        }
        setEmails(rows);
        setSelectedId(rows.find((r) => needsAttention(r))?.id || rows[0].id);
        setRangeMeta(result.analyzed_range || { from, to });
        setSource("google");
        setImportStage("ready");
        setImportBusy(false);
        setPhase("workspace");
        setFilter("attention");
        setBanner({
          kind: "ok",
          text: `Analyzed ${rows.length} email${rows.length === 1 ? "" : "s"} from Gmail (${from} → ${to}).`,
        });
        if (result.storage || result.backend || result.model_backend) {
          setImportTech(
            JSON.stringify(
              {
                storage: result.storage,
                backend: result.backend || result.model_backend,
                analyzed_range: result.analyzed_range,
                note: "Formats such as Parquet, if used by the backend, appear only in technical details.",
              },
              null,
              2
            )
          );
        }
      } catch (err) {
        setImportBusy(false);
        setImportError(err.message || "Import failed.");
        setBanner({ kind: "error", text: err.message || "Import failed." });
        if (err.status === 403) {
          setImportError("Permission denied for Gmail. Reconnect and grant access, then retry.");
        }
      }
    }

    function patchEmail(id, patch) {
      if (workspace && source === "demo") {
        const sharedPatch = { ...patch };
        if (patch.priority) sharedPatch.priority = patch.priority[0] + patch.priority.slice(1).toLowerCase();
        workspace.onPatch(id, sharedPatch);
      }
      setEmails((list) =>
        list.map((e) => (e.id === id ? normalizeEmail({ ...e, ...patch, _localEdits: true }) : e))
      );
    }

    function ensureDraft(id) {
      setDrafts((d) => {
        if (d[id]) return { ...d, [id]: { ...d[id], open: true } };
        return {
          ...d,
          [id]: { open: true, facts: {}, text: null, dirty: false, note: "", baseline: null },
        };
      });
    }

    function confirmReplace(id) {
      const cur = drafts[id];
      if (cur?.dirty && cur?.text) {
        return window.confirm("Replace your edited draft with a new one?");
      }
      return true;
    }

    async function generateDraft(regenerate = false) {
      if (!selected) return;
      const id = selected.id;
      const st = drafts[id] || { facts: {}, text: null, dirty: false };
      if (regenerate || st.text) {
        if (!confirmReplace(id)) return;
      }
      setBusyDraft(true);
      try {
        const styleNotes = prefs.enabled ? prefs.instructions : "";
        const activeTone = prefs.enabled && prefs.tone ? prefs.tone : tone;

        if (source === "demo" || !model.ok) {
          let base =
            SAMPLE_DRAFTS[id] ||
            `Hi ${senderName(selected.sender)},\n\nThank you for your message regarding “${selected.subject}”.\n\nBest,\nFlorence`;
          const factLines = Object.entries(st.facts || {})
            .filter(([, v]) => String(v || "").trim())
            .map(([k, v]) => `${k} → ${v}`);
          if (factLines.length) {
            base += `\n\n(/* Preview incorporated your facts:\n${factLines.join("\n")}\n*/)`;
            // Cleaner: weave a short note instead of comment
            base = base.replace(/\n\(\/\*[\s\S]*\*\/\)/, "");
            const answers = Object.values(st.facts)
              .map((v) => String(v || "").trim())
              .filter(Boolean);
            if (answers.length) {
              const insert = answers.map((a) => `- ${a}`).join("\n");
              base = base.replace(
                /\n\nBest,/m,
                `\n\nRegarding your questions:\n${insert}\n\nBest,`
              );
              if (!base.includes("Regarding your questions")) {
                base += `\n\nRegarding your questions:\n${insert}`;
              }
            }
          }
          if (activeTone === "Brief") base = shortenText(base);
          if (activeTone === "Friendly and warm") {
            base = base.replace(/^Hi /, "Hi there, ").replace(/^Dear /, "Hello ");
          }
          setDrafts((d) => ({
            ...d,
            [id]: {
              open: true,
              facts: st.facts || {},
              text: base,
              dirty: false,
              baseline: base,
              note:
                source === "demo" || !model.ok
                  ? "Preview draft (sample / offline). Not generated by a live model."
                  : "",
            },
          }));
          setBusyDraft(false);
          return;
        }

        const prompt = buildPrompt(selected, st.facts, activeTone, styleNotes);
        const result = await runChat({
          provider: "google",
          from: rangeMeta?.from || from,
          to: rangeMeta?.to || to,
          action: "draft",
          selected_id: id,
          prompt,
          reply_style: activeTone,
          approved_knowledge: styleNotes,
          selected_category: selected.category,
          prior_triage: selected,
        });
        const draft = result?.results?.[0]?.draft;
        if (!draft) throw new Error("No draft was returned.");
        const review = result.results[0].review || {};
        setDrafts((d) => ({
          ...d,
          [id]: {
            open: true,
            facts: st.facts || {},
            text: draft,
            dirty: false,
            baseline: draft,
            note: review.approved
              ? "Draft ready. Nothing has been sent."
              : `Draft ready with ${review.issues?.length || 0} reviewer flag(s). Nothing has been sent.`,
          },
        }));
      } catch (err) {
        setBanner({ kind: "error", text: err.message || "Could not draft reply." });
        // Preserve facts/edits
        setDrafts((d) => ({
          ...d,
          [id]: { ...(d[id] || {}), open: true, facts: st.facts || {}, note: err.message },
        }));
      } finally {
        setBusyDraft(false);
      }
    }

    async function copyDraft() {
      const text = drafts[selectedId]?.text;
      if (!text) return;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          throw new Error("clipboard_unavailable");
        }
        setBanner({ kind: "ok", text: "Draft copied. Paste it into your email app to send." });
      } catch (_) {
        try {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand("copy");
          document.body.removeChild(ta);
          if (!ok) throw new Error("execCommand failed");
          setBanner({ kind: "ok", text: "Draft copied. Paste it into your email app to send." });
        } catch (__) {
          setBanner({
            kind: "error",
            text: "Could not copy automatically. Select the draft text and copy manually (⌘/Ctrl+C).",
          });
        }
      }
    }

    function openGmailHandoff() {
      const text = drafts[selectedId]?.text || "";
      const subj = selected?.subject ? `Re: ${selected.subject}` : "";
      const url = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subj)}&body=${encodeURIComponent(text)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    }

    function savePrefs() {
      savePref(uid, "prefsEnabled", !!prefs.enabled);
      savePref(uid, "tone", prefs.tone || TONES[0]);
      savePref(uid, "policy", prefs.instructions || "");
      setTone(prefs.tone || TONES[0]);
      setBanner({
        kind: "ok",
        text: prefs.enabled
          ? "Writing preferences saved for future drafts."
          : "Preferences stored but not applied until you enable them.",
      });
    }

    function clearPrefs() {
      setPrefs({ enabled: false, tone: TONES[0], instructions: "" });
      savePref(uid, "prefsEnabled", false);
      savePref(uid, "tone", TONES[0]);
      savePref(uid, "policy", "");
      setTone(TONES[0]);
      setBanner({ kind: "ok", text: "Saved writing preferences removed." });
    }

    const draftState = selectedId ? drafts[selectedId] : null;

    return h(
      "div",
      { className: "page page-wide ea2-page" },
      h(PageHeader, {
        eyebrow: workspace ? null : "Templates",
        title: workspace && phase === "workspace" ? "Email Detail" : "AI Email Assistant",
        sub: phase === "onboarding" ? "Find the emails that need your attention and draft replies." : null,
        children: h(
          "div",
          { className: "row", style: { gap: 8, flexWrap: "wrap" } },
          workspace?.detailOnly
            ? h("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: workspace.onBack }, "← Back to workspace")
            : phase === "workspace"
            ? h(
                "button",
                {
                  type: "button",
                  className: "btn btn-ghost btn-sm",
                  onClick: () => {
                    setPhase("onboarding");
                    setBanner(null);
                  },
                },
                "Start over"
              )
            : null,
          (!workspace || source === "google") && h(
            "button",
            {
              type: "button",
              className: "btn btn-secondary btn-sm",
              onClick: () => setPrefsOpen((v) => !v),
            },
            "Writing preferences"
          )
        ),
      }),

      banner
        ? h(
            Banner,
            {
              kind: banner.kind,
              actions:
                banner.kind === "error"
                  ? h(
                      "button",
                      {
                        type: "button",
                        className: "btn btn-secondary btn-sm",
                        onClick: () => setBanner(null),
                      },
                      "Dismiss"
                    )
                  : null,
            },
            banner.text
          )
        : null,

      workspace && phase === "onboarding" && sampleReady && h("button", {
        type: "button", className: "btn btn-secondary inbox-return",
        onClick: () => { if (workspace?.onBack) workspace.onBack(); else setPhase("workspace"); setBanner(null); },
      }, "Return to workspace"),
      workspace && phase !== "workspace" && h("button", {
        type: "button", className: "btn btn-ghost btn-sm", "aria-expanded": connectionsOpen,
        onClick: () => { setConnectionsOpen(!connectionsOpen); if (!connectionsOpen) checkModel(); },
      }, "Model setup"),
      (!workspace || connectionsOpen) && h(ModelBar, {
        model,
        onChange: () => setChangeOpen(true),
        onRecheck: () => checkModel(),
        showSetup,
        onToggleSetup: () => setShowSetup((v) => !v),
      }),

      h(ChangeModelModal, {
        open: changeOpen,
        localUrl,
        aiWhere,
        onClose: () => setChangeOpen(false),
        onRecheck: (url) => checkModel(url),
        onSave: ({ localUrl: url, aiWhere: where }) => {
          setLocalUrl(url);
          setAiWhere(where);
          savePref(uid, "localUrl", url);
          savePref(uid, "aiWhere", where);
          setChangeOpen(false);
          checkModel(url);
        },
      }),

      h(PreferencesPanel, {
        open: prefsOpen,
        prefs,
        onChange: setPrefs,
        onSave: savePrefs,
        onClear: clearPrefs,
        onClose: () => setPrefsOpen(false),
      }),

      phase === "onboarding"
        ? h(
            "div",
            { className: "stack fu", style: { gap: 16, marginTop: 18 } },
            h(
              "div",
              { className: "ea2-start" },
              h(
                "button",
                { type: "button", className: "ea2-start-card", "aria-label": "Connect Gmail", onClick: startGmailConnect },
                h("div", { className: "title" }, "Connect Gmail"),
                h(
                  "p",
                  { className: "desc" },
                  "Authorize read access, pick a date range, and analyze messages that need attention."
                ),
                h(
                  "div",
                  { className: "meta" },
                  workspace?.offline ? "Available in hosted Model OS" : gmailConnected ? "Gmail connected" : "Read-only access"
                )
              ),
              h(
                "button",
                { type: "button", className: "ea2-start-card sample-start", "aria-label": "Try sample emails", onClick: enterSample },
                h("div", { className: "title" }, "Try sample emails"),
                h(
                  "p",
                  { className: "desc" },
                  "Explore a fictional inbox with deadlines, questions, and promo noise — no Gmail required."
                ),
                null
              )
            ),
            !workspace && !model.ok
              ? h(
                  "p",
                  { className: "caption" },
                  "Sample preview stays available without a model. Live Gmail analysis needs a healthy compatible runtime or server path."
                )
              : !workspace && h(
                  "p",
                  { className: "caption" },
                  `Recommended model: ${model.model} (${model.backend || "local"}).`
                )
          )
        : null,

      phase === "import" || (phase === "workspace" && source === "google" && importBusy)
        ? h(
            "div",
            { style: { marginTop: 18 } },
            h(ImportPanel, {
              from,
              to,
              setFrom,
              setTo,
              stage: importStage,
              elapsedSec,
              counts: importCounts,
              error: importError,
              tech: importTech,
              onImport: importGmail,
              onRetry: importGmail,
              busy: importBusy,
            }),
            h(
              "div",
              { className: "row", style: { gap: 8, marginTop: 12 } },
              h(
                "button",
                { type: "button", className: "btn btn-ghost btn-sm", onClick: enterSample },
                "Try sample emails instead"
              ),
              phase !== "onboarding"
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "btn btn-ghost btn-sm",
                      onClick: () => setPhase("onboarding"),
                    },
                    "Back"
                  )
                : null
            )
          )
        : null,

      phase === "workspace"
        ? h(
            "div",
            { className: "stack", style: { gap: 12, marginTop: 18 } },
            h(
              "div",
              { className: "between wrap", style: { gap: 8 } },
              h(
                "div",
                { className: "caption" },
                source === "demo"
                  ? (workspace ? null : "Sample inbox · preview analysis")
                  : `Gmail · ${rangeMeta?.from || from} → ${rangeMeta?.to || to}`
              ),
              source === "google"
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "btn btn-secondary btn-sm",
                      onClick: () => {
                        setPhase("import");
                        setImportStage("");
                        setImportError("");
                      },
                    },
                    "Import another range"
                  )
                : null
            ),
            h(
              "div",
              { className: "ea2-workspace", "data-mail-detail": workspace ? (detailOpen ? "open" : "closed") : undefined },
              workspace && !workspace.detailOnly && detailOpen && h("button", {
                type: "button", className: "btn btn-ghost workspace-back-mail",
                onClick: () => workspace.whenSafe(() => setDetailOpen(false)),
              }, "Back to messages"),
              !workspace?.detailOnly && h(
                "div",
                { className: "ea2-list-panel" },
                h(
                  "div",
                  { className: "ea2-list-hd between" },
                  h("div", { className: "h3" }, workspace ? "Messages" : "Inbox"),
                  h("span", { className: "caption" }, `${visible.length} shown`)
                ),
                h(
                  "div",
                  { className: "ea2-filters", role: "toolbar", "aria-label": "Email filters" },
                  FILTERS.map((f) =>
                    h(
                      "button",
                      {
                        key: f.id,
                        type: "button",
                        className: "ea2-filter",
                        "aria-pressed": filter === f.id ? "true" : "false",
                        onClick: () => setFilter(f.id),
                      },
                      f.label
                    )
                  )
                ),
                h(
                  "div",
                  { className: "ea2-mail-list", role: "group", "aria-label": "Filtered emails" },
                  visible.length
                    ? visible.map((email) =>
                        h(EmailRow, {
                          key: email.id,
                          email,
                          selected: email.id === selectedId,
                          onSelect: id => {
                            const open = () => {
                              setSelectedId(id);
                              setDetailOpen(true);
                              if (workspace && matchMedia("(max-width: 960px)").matches) {
                                requestAnimationFrame(() => document.querySelector(".ea2-detail-panel")?.scrollIntoView({ block: "nearest" }));
                              }
                            };
                            if (workspace && id !== selectedId) workspace.whenSafe(open);
                            else open();
                          },
                          demoToday: source === "demo" ? workspace?.inbox.demoToday : undefined,
                          hasDraft: Object.values(workspace?.feedback.drafts[email.id] || {}).some(draft => draft.draft),
                        })
                      )
                    : h(
                        "div",
                        { className: "ea2-empty" },
                        h("div", { className: "h3" }, "No emails in this filter"),
                        h("p", { className: "caption" }, "Try All emails, or import a wider date range.")
                      )
                )
              ),
              h(DetailPanel, {
                email: workspaceDraft?.propertyPatch ? { ...selected, ...workspaceDraft.propertyPatch } : selected,
                source,
                categories: source === "demo" ? workspace?.inbox.categories : undefined,
                demoToday: source === "demo" ? workspace?.inbox.demoToday : undefined,
                workspaceDetail,
                replyEditor: workspaceDetail && selected && h(window.ModelOSWorkspaceReply, {
                  key: selected.id, row: selected, feedback: scopedFeedback,
                  showComposer: showWorkspaceReply, onStart: openWorkspaceComposer, onDashboard: workspace.onDashboard, whenSafe: workspace.whenSafe,
                  onPatch: patch => patchEmail(selected.id, patch), onOpenDraft: () => workspace.onOpenDraft(selected.id),
                }),
                draftState,
                tone,
                busyDraft,
                gmailSupported: true,
                onPatch: (patch) => {
                  if (!selected) return;
                  const hasPropertyChange = patch.priority || patch.category;
                  if (showWorkspaceReply && typeof workspaceDraft?.draft === "string" && hasPropertyChange) {
                    const propertyPatch = { ...workspaceDraft.propertyPatch };
                    for (const [key, value] of Object.entries(patch)) {
                      if (value === selected[key]) delete propertyPatch[key];
                      else propertyPatch[key] = value;
                    }
                    workspace.feedback.editWorkspaceDraft(selected, workspaceModel, { propertyPatch });
                  } else {
                    if (workspaceDetail && hasPropertyChange) {
                      workspace.feedback.recordWorkspaceProperties(selected, workspaceModel, patch);
                    }
                    patchEmail(selected.id, patch);
                  }
                },
                onStartReply: () => {
                  if (!selected) return;
                  if (workspaceDetail) openWorkspaceComposer();
                  else ensureDraft(selected.id);
                },
                onFactChange: (q, val) => {
                  if (!selected) return;
                  const id = selected.id;
                  setDrafts((d) => ({
                    ...d,
                    [id]: {
                      open: true,
                      facts: { ...(d[id]?.facts || {}), [q]: val },
                      text: d[id]?.text ?? null,
                      dirty: d[id]?.dirty || false,
                      baseline: d[id]?.baseline ?? null,
                      note: d[id]?.note || "",
                    },
                  }));
                },
                onGenerateDraft: () => generateDraft(false),
                onRegenerate: () => generateDraft(true),
                onDraftChange: (text) => {
                  if (!selected) return;
                  const id = selected.id;
                  setDrafts((d) => ({
                    ...d,
                    [id]: {
                      ...(d[id] || { open: true, facts: {} }),
                      text,
                      dirty: text !== (d[id]?.baseline ?? null),
                    },
                  }));
                },
                onShorten: () => {
                  if (!selected) return;
                  const id = selected.id;
                  const cur = drafts[id];
                  if (!cur?.text) return;
                  if (cur.dirty && !window.confirm("Shorten and replace your edited draft?")) return;
                  const next = shortenText(cur.text);
                  setDrafts((d) => ({
                    ...d,
                    [id]: { ...d[id], text: next, dirty: next !== d[id].baseline },
                  }));
                },
                onTone: (t) => {
                  setTone(t);
                  savePref(uid, "tone", t);
                },
                onCopy: copyDraft,
                onOpenGmail: openGmailHandoff,
              })
            )
          )
        : null
    );
  }

  window.EmailAssistantView = EmailAssistantView;
  window.ModelOSEmailAssistantV2 = { SAMPLE_INBOX, version: "2.0.0" };
})();
