/* Feedback and personalization for the Email Assistant review demo. */
(() => {
  const { createElement: h, Fragment, useEffect, useMemo, useRef, useState } = React;
  const storageKey = "modelos.email-assistant.v9.replies";
  const profileStorageKey = profile => profile ? "modelos.email-assistant.v10.replies." + profile : storageKey;
  const emptyRecords = {};
  const baseModel = { id: "base", name: "Default model" };
  function exampleId(emailId, modelId) {
    // Existing V4 drafts came from the default model.
    return "draft:" + emailId + (modelId === baseModel.id ? "" : ":" + modelId);
  }

  const autoModelName = (version, profile) => (profile === "alex" ? "Alex" : "Bella") + "’s fine-tuned V" + version;
  const draftKey = (emailId, modelId) => JSON.stringify([emailId, modelId]);

  function mergePropertyChanges(changes, row, patch) {
    const next = { ...changes };
    for (const key of ["priority", "category"]) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
      const to = patch[key];
      const from = next[key]?.from ?? row[key];
      if (from === to) delete next[key];
      else next[key] = { from, to };
    }
    return next;
  }

  function withDraftFeedback(data, row, model, nextDraft) {
    const emailDrafts = data.drafts?.[row.id] || {};
    const drafts = { ...data.drafts, [row.id]: { ...emailDrafts, [model.id]: nextDraft } };
    const records = { ...data.draftFeedback };
    const id = draftKey(row.id, model.id);
    const previous = records[id];
    const hasDraft = typeof nextDraft.draft === "string";
    const original = hasDraft ? nextDraft.reviewedReply ?? nextDraft.draft : (previous?.original ?? "");
    const reply = hasDraft ? (nextDraft.reply ?? "") : (previous?.reply ?? "");
    const detail = hasDraft ? (nextDraft.generatedNote || "").trim() : (previous?.detail || "");
    const changes = nextDraft.changes || {};
    const hasContentEdit = reply.trim() !== original.trim();
    const hasDetail = detail !== (nextDraft.reviewedDetail || "");
    if (hasContentEdit || hasDetail || Object.keys(changes).length) {
      const entry = {
        id, emailId: row.id, accountId: row.mailbox?.id, modelId: model.id, subject: row.subject, sender: row.sender.split(" <")[0],
        email: row.body_excerpt || row.body || row.summary || "", original, reply,
        category: changes.category?.to || row.category,
        detail: hasDetail ? detail : "", changes,
      };
      if (!previous || Object.keys(entry).some(key => entry[key] !== previous[key])) records[id] = entry;
    } else {
      delete records[id];
    }
    return { ...data, drafts, draftFeedback: records };
  }

  const emptyPreferences = { category: "", guidance: "" };
  const styles = ["Professional and concise", "Friendly and warm", "Brief", "Formal"];
  const priorityLevels = { HIGH: "High", MEDIUM: "Medium", LOW: "Low" };
  const styleLabel = value => value.split(" and ")[0];
  const exampleEmails = [
    {
      id: "sent-lab-agenda",
      subject: "Agenda for Friday’s lab meeting",
      category: "School",
      email: "Could you share the agenda for Friday’s lab meeting and let me know who will present?",
      reply: "Hi Sam, we’ll review the pilot results first, then plan the next round. I’ll present the results. See you Friday!",
      status: "pending",
    },
    {
      id: "sent-design-handoff",
      subject: "Design handoff for next week",
      category: "Work",
      email: "Can you confirm when the revised mockups will be ready for engineering?",
      reply: "Hi Jamie, I’ll share the revised mockups by Tuesday at noon and flag the two screens that need a final review.",
      status: "pending",
    },
  ];
  const inboxContent = {
    "review-professor": {
      email: "Hi Florence, can you confirm that Thursday at 2 PM works for our research meeting? Please bring the revised experiment notes so we can go over the changes.",
      concise: "Thursday at 2 PM works for me. I’ll bring the revised experiment notes.",
      standard: "Thanks for reaching out. Thursday at 2 PM works for me. I’ll bring the revised experiment notes and would be happy to walk through the changes.",
    },
    "review-team": {
      email: "Hi Florence, could you review the new five-step email assistant flow and send us your feedback by November 20?",
      concise: "I’ll review the flow and send feedback by November 20.",
      standard: "Thanks for sharing the new email assistant flow. I’ll walk through all five steps and send my feedback by November 20.",
    },
    "review-news": {
      email: "Here’s this week’s ModelOS digest, including our latest product updates and research notes.",
      concise: "Thanks for sharing this week’s digest.",
      standard: "Thanks for sending this week’s product updates and research notes. I’ll take a look.",
    },
  };

  function loadFeedback(key) {
    try {
      const stored = localStorage.getItem(key);
      const saved = JSON.parse(stored);
      if (saved && Array.isArray(saved.examples) && saved.preferences) return saved;
    } catch {
      // The review demo also works in a browser that blocks localStorage.
    }
    return { examples: exampleEmails, preferences: emptyPreferences };
  }

  function useFeedback(enabled, profile, mailboxId) {
    const key = profileStorageKey(profile);
    const [data, setData] = useState(() => enabled ? loadFeedback(key) : null);
    const [workingDrafts, setWorkingDrafts] = useState({});
    const [notice, setNotice] = useState(null);
    const [savedSelected, setSavedSelected] = useState(false);

    useEffect(() => {
      if (!data) return;
      try {
        localStorage.setItem(key, JSON.stringify(data));
      } catch {
        // Keep in-memory changes available until the page closes.
      }
    }, [data, key]);

    if (!data) return null;
    const pending = data.examples.filter(example => example.status === "pending");
    const saved = data.examples.filter(example => example.status === "saved");
    function modelScope(accountId) {
      const runs = (data.runs || []).filter(run => run.accountId === accountId).map((run, index) => ({
        ...run, version: run.version ?? index + 1, name: run.customName || autoModelName(run.version ?? index + 1, profile),
      }));
      const models = [baseModel, ...runs];
      const activeId = accountId ? data.activeByMailbox?.[accountId] : data.activeModelId;
      const activeModel = models.find(model => model.id === activeId) || runs[0] || baseModel;
      const lastVersion = Math.max(data.lastVersion?.[accountId] || 0, ...runs.map(run => run.version));
      return { models, activeModel, hasCompletedRun: runs.length > 0, hasTrained: lastVersion > 0, nextModelName: autoModelName(lastVersion + 1, profile),
        chooseModel(modelId) {
          if (!models.some(model => model.id === modelId)) return;
          setData(current => accountId
            ? { ...current, activeByMailbox: { ...current.activeByMailbox, [accountId]: modelId } }
            : { ...current, activeModelId: modelId });
        },
        deleteModel(modelId) {
          if (!runs.some(run => run.id === modelId)) return;
          setData(current => {
            const next = { ...current, runs: current.runs.filter(run => run.id !== modelId),
              lastVersion: { ...current.lastVersion, [accountId]: lastVersion } };
            if (activeModel.id !== modelId) return next;
            return accountId ? { ...next, activeByMailbox: { ...next.activeByMailbox, [accountId]: baseModel.id } }
              : { ...next, activeModelId: baseModel.id };
          });
        },
      };
    }
    const legacy = data.preferences;
    const defaults = data.defaults ?? (legacy.category ? { [legacy.category]: legacy } : {});
    const priorities = data.priorities ?? {};

    function savedWorkspaceDraft(emailId, modelId) {
      const drafts = data.drafts?.[emailId];
      const own = drafts?.[modelId];
      if (own?.draft !== undefined) return own;
      const latest = drafts?.[data.savedDraftModels?.[emailId]];
      return latest?.draft !== undefined ? latest : own || {};
    }

    function changeExample(id, next, message, fromDraft = false) {
      const previous = data.examples.find(example => example.id === id);
      setData(current => {
        const examples = current.examples.flatMap(example => {
          if (example.id !== id) return [example];
          return next ? [next] : [];
        });
        if (next && !examples.some(example => example.id === id)) examples.unshift(next);
        return { ...current, examples };
      });
      setNotice({ id, previous, message, fromDraft });
    }

    return {
      ...modelScope(mailboxId),
      modelScope,
      seenMaterials: data.seenMaterials || {},
      sentReplies: data.sentReplies || emptyRecords,
      feedbackEntries: Object.values(data.draftFeedback || {}),
      drafts: data.drafts || emptyRecords,
      mailboxDraft(emailId) {
        const drafts = data.drafts?.[emailId];
        const saved = drafts?.[data.savedDraftModels?.[emailId]];
        return (saved?.reply?.trim() && saved) || Object.values(drafts || {}).find(draft => draft.reply?.trim());
      },
      draftFor(emailId, modelId) {
        return workingDrafts[draftKey(emailId, modelId)] || savedWorkspaceDraft(emailId, modelId);
      },
      hasWorkingDraft(emailId, modelId) {
        return Boolean(workingDrafts[draftKey(emailId, modelId)]);
      },
      hasUnsavedDraft: Object.keys(workingDrafts).length > 0,
      discardWorkingDrafts() { setWorkingDrafts({}); },
      editWorkspaceDraft(row, model, fields) {
        const id = draftKey(row.id, model.id);
        setWorkingDrafts(pending => {
          const savedDraft = savedWorkspaceDraft(row.id, model.id);
          const previous = pending[id] || savedDraft;
          const next = { ...previous, ...fields };
          if (fields.draft !== undefined && fields.draft !== previous.draft) delete next.reviewedReply;
          return { ...pending, [id]: next };
        });
      },
      recordWorkspaceProperties(row, model, patch) {
        setData(current => {
          const draft = current.drafts?.[row.id]?.[model.id] || {};
          const entry = current.draftFeedback?.[draftKey(row.id, model.id)];
          const changes = mergePropertyChanges(entry?.changes, row, patch);
          return withDraftFeedback(current, row, model, { ...draft, changes });
        });
      },
      saveWorkspaceDraft(row, model) {
        const id = draftKey(row.id, model.id);
        const working = workingDrafts[id];
        if (!working?.reply?.trim()) return null;
        const { propertyPatch = {}, ...draft } = working;
        const mailboxCopy = { accountId: row.mailbox?.id, sender: row.sender, address: row.address, subject: row.subject, at: Date.now() };
        setData(current => {
          const changes = mergePropertyChanges(current.draftFeedback?.[id]?.changes, row, propertyPatch);
          return { ...withDraftFeedback(current, row, model, { ...draft, changes, mailboxCopy }),
            savedDraftModels: { ...current.savedDraftModels, [row.id]: model.id } };
        });
        setWorkingDrafts(({ [id]: _, ...pending }) => pending);
        return propertyPatch;
      },
      sendWorkspaceReply(row, model) {
        const key = draftKey(row.id, model.id);
        const draft = workingDrafts[key] || savedWorkspaceDraft(row.id, model.id);
        if (!draft?.reply?.trim()) return false;
        const reply = {
          text: draft.reply.trim(),
          id: globalThis.crypto?.randomUUID?.() || String(Date.now()),
        };
        // In the sample inbox this records an outgoing message in the thread.
        // Sending is separate from the explicit Save action that adds feedback.
        setData(current => {
          const { [row.id]: _, ...drafts } = current.drafts || {};
          const { [row.id]: _saved, ...savedDraftModels } = current.savedDraftModels || {};
          return { ...current, drafts, savedDraftModels,
            sentReplies: { ...current.sentReplies, [row.id]: reply } };
        });
        setWorkingDrafts(({ [key]: _, ...pending }) => pending);
        return true;
      },
      finishRun(run, materials, reviewed, accountId) {
        setData(current => {
          const previous = current.runs || [];
          if (previous.some(model => model.id === run.id)) return current;
          const drafts = { ...current.drafts };
          const draftFeedback = { ...current.draftFeedback };
          for (const entry of reviewed) {
            // Clearing by identity leaves any edits made while training pending.
            if (draftFeedback[entry.id] !== entry) continue;
            delete draftFeedback[entry.id];
            const versions = drafts[entry.emailId];
            if (!versions?.[entry.modelId]) continue;
            const draft = versions[entry.modelId];
            drafts[entry.emailId] = {
              ...versions, [entry.modelId]: { ...draft, changes: {},
                reviewedReply: draft.reply, reviewedDetail: (draft.generatedNote || "").trim() },
            };
          }
          const seenMaterials = { ...current.seenMaterials };
          for (const material of materials) seenMaterials[material.id] = material.key;
          const mailboxRuns = previous.filter(model => model.accountId === accountId);
          const version = 1 + Math.max(current.lastVersion?.[accountId] || 0, ...mailboxRuns.map((model, index) => model.version ?? index + 1));
          const next = { ...current, drafts, draftFeedback, seenMaterials,
            runs: [...previous, { ...run, accountId, version }],
            lastVersion: { ...current.lastVersion, [accountId]: version } };
          if (mailboxRuns.length) return next;
          return accountId ? { ...next, activeByMailbox: { ...next.activeByMailbox, [accountId]: run.id } }
            : { ...next, activeModelId: run.id };
        });
      },
      pending,
      saved,
      defaults,
      priorities,
      savedSelected,
      setSavedSelected,
      notice,
      include(example) {
        changeExample(example.id, { ...example, status: "saved" }, "Example saved");
      },
      skip(example) {
        changeExample(example.id, { ...example, status: "skipped" }, "Example skipped");
      },
      remove(example) {
        changeExample(example.id, null, "Example removed");
      },
      saveDraft(row, original, reply, model) {
        const id = exampleId(row.id, model.id);
        changeExample(id, {
          id,
          subject: row.subject,
          modelId: model.id,
          modelName: model.name,
          category: row.category,
          email: inboxContent[row.id]?.email || row.body_excerpt || row.summary,
          original,
          reply: reply.trim(),
          status: "saved",
        }, "Example saved", true);
      },
      undo() {
        if (!notice) return;
        setData(current => {
          const examples = current.examples.filter(example => example.id !== notice.id);
          if (notice.previous) examples.unshift(notice.previous);
          return { ...current, examples };
        });
        setNotice(null);
      },
      clearNotice() {
        setNotice(null);
      },
      setDefault(category, tone) {
        setData(current => {
          const next = { ...(current.defaults ?? defaults) };
          if (tone) next[category] = { category, tone, guidance: "" };
          else delete next[category];
          return { ...current, defaults: next };
        });
      },
      setPriority(id, priority) {
        setData(current => {
          const next = { ...current.priorities };
          if (priority) next[id] = priority;
          else delete next[id];
          return { ...current, priorities: next };
        });
      },
    };
  }

  function matchingGuidance(row, preferences) {
    return row.category === preferences?.category ? preferences.guidance.toLowerCase() : "";
  }

  function preferredTone(row, preferences) {
    if (preferences?.category === row.category && preferences.tone) return preferences.tone;
    const guidance = matchingGuidance(row, preferences);
    if (/\b(friendly|warm|informal|casual)\b/.test(guidance)) return "Friendly and warm";
    if (/\b(formal|formally)\b/.test(guidance)) return "Formal";
    if (/\b(brief|short|concise|succinct|direct)\b/.test(guidance)) return "Brief";
    return "";
  }

  function draftText(row, tone, preferences, note = "", model = baseModel) {
    const content = inboxContent[row.id];
    const sender = row.sender.split(" <")[0];
    const preferred = preferredTone(row, preferences) || tone;
    const brief = preferred === "Brief" || /\b(brief|short|concise|succinct|direct)\b/.test(matchingGuidance(row, preferences));
    const formal = preferred === "Formal";
    const friendly = preferred === "Friendly and warm";
    const greeting = formal ? "Dear " : friendly ? "Hey " : "Hi ";
    const closing = formal ? "Best regards" : brief || friendly ? "Thanks" : "Best";
    if (model.id !== baseModel.id) {
      // Use tone and structure only. Never copy facts from an unrelated email.
      const academic = model.voice === "formal";
      const casual = model.voice === "friendly";
      const hello = formal ? "Dear " : friendly ? "Hey " : academic ? "Dear " : casual ? "Hey " : "Hi ";
      const signoff = formal ? "Best regards" : brief || friendly || casual ? "Thanks" : academic ? "Kind regards" : "Best";
      const opening = !brief && (academic ? "Thank you for your message." : casual ? "Sounds good!" : "Thank you for checking in.");
      return [hello + sender + ",", [opening, content.concise].filter(Boolean).join(" "),
        note.trim(), signoff + ",\nFlorence"].filter(Boolean).join("\n\n");
    }
    const body = brief ? content.concise : content.standard;
    return [greeting + sender + ",", body, note.trim(), closing + ",\nFlorence"].filter(Boolean).join("\n\n");
  }

  function action(label, onClick, kind = "secondary", props = {}) {
    return h("button", { type: "button", className: "btn btn-" + kind, onClick, ...props }, label);
  }

  function Priority({ row, originalPriority, feedback }) {
    const changed = row.priority !== originalPriority;
    return h("div", { className: "ef-priority" },
      h("label", { className: "ef-inline-field" }, "Priority",
        h("select", {
          className: "select",
          "data-priority": row.priority,
          value: row.priority,
          onChange: event => feedback.setPriority(row.id,
            event.target.value === originalPriority ? null : event.target.value),
        }, Object.entries(priorityLevels).map(([value, label]) => h("option", { key: value, value }, label)))),
      changed && action("Reset", () => feedback.setPriority(row.id, null), "ghost",
        { title: "Restore the original priority" }));
  }

  function DraftControls({ row, tone, chosen, onTone, note, onNote, onGenerate, hasDraft, pending, busy, feedback, modelId, onModel, icon, autoStyle }) {
    const savedTone = preferredTone(row, feedback.defaults[row.category]);
    const isDefault = Boolean(savedTone && savedTone === tone);
    return h("div", { className: "ef-draft-controls" },
      h("label", { className: "ef-field" }, "Reply model",
        h("select", { className: "select", "aria-label": "Reply model", value: modelId, onChange: event => onModel(event.target.value) },
          feedback.models.map(model => h("option", { key: model.id, value: model.id }, model.name)))),
      autoStyle ? h("p", { className: "caption", role: "status" }, autoStyle.count ? "Automatic style · " + row.category + " · " + autoStyle.description + " (sample sent history)" : "Automatic style · default (no matching sample sent history)") : h("fieldset", { className: "ef-style-field" },
        h("legend", null, "Reply style",
          isDefault && h("span", { className: "ef-default-status", role: "status" },
            icon("check", { "aria-hidden": true, style: { width: 14, height: 14 } }),
            "Default", h("span", { className: "ef-visually-hidden" }, " for " + row.category))),
        h("div", { className: "ef-tone-options" }, styles.map(value =>
          action(styleLabel(value), () => onTone(value), "secondary", {
            key: value, className: "chip", "aria-pressed": tone === value,
            "data-on": tone === value ? "1" : "0",
          })))),
      h("label", { className: "ef-field" }, "Add a detail (optional)",
        h("input", {
          className: "input", value: note, maxLength: 1000,
          placeholder: "e.g. I’ll bring a printed copy.",
          onChange: event => onNote(event.target.value),
        })),
      h("button", { className: "btn " + (hasDraft ? "btn-secondary" : "btn-primary"), type: "button", onClick: onGenerate, disabled: busy },
        icon("edit", { style: { width: 14, height: 14 } }), hasDraft ? (pending ? "Apply changes" : "Regenerate") : "Draft a reply"),
      !autoStyle && chosen && !isDefault && action("Set as " + row.category + " default",
        () => feedback.setDefault(row.category, tone), "secondary", { className: "btn btn-secondary ef-default-action" }));
  }

  function tokenize(text) {
    return text.match(/\r\n|[\r\n]|[^\S\r\n]+|(?:[\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*|[^\s])[^\S\r\n]*/gu) || [];
  }

  function diffEdits(original, reply) {
    const before = tokenize(original);
    const after = tokenize(reply);
    const parts = [];
    function append(type, text) {
      if (!text) return;
      const last = parts[parts.length - 1];
      if (last?.type === type) last.text += text;
      else parts.push({ type, text });
    }

    let start = 0;
    while (start < before.length && before[start] === after[start]) start++;
    let end = 0;
    while (end < Math.min(before.length, after.length) - start &&
      before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
    const left = before.slice(start, before.length - end);
    const right = after.slice(start, after.length - end);
    append("same", before.slice(0, start).join(""));

    if ((left.length + 1) * (right.length + 1) > 1_000_000) {
      append("removed", left.join(""));
      append("added", right.join(""));
    } else {
      const stride = right.length + 1;
      const longest = new Uint32Array((left.length + 1) * stride);
      for (let i = left.length - 1; i >= 0; i--) {
        for (let j = right.length - 1; j >= 0; j--) {
          longest[i * stride + j] = left[i] === right[j]
            ? 1 + longest[(i + 1) * stride + j + 1]
            : Math.max(longest[(i + 1) * stride + j], longest[i * stride + j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < left.length || j < right.length) {
        if (i < left.length && j < right.length && left[i] === right[j]) {
          append("same", left[i++]);
          j++;
        } else if (i < left.length && (j === right.length ||
          longest[(i + 1) * stride + j] >= longest[i * stride + j + 1])) {
          append("removed", left[i++]);
        } else {
          append("added", right[j++]);
        }
      }
    }
    if (end) append("same", before.slice(-end).join(""));
    return parts;
  }

  function DraftEdits({ original, reply }) {
    const parts = useMemo(() => diffEdits(original, reply), [original, reply]);
    if (original === reply) return h("p", { className: "ef-training-text" }, reply);
    return h("div", { className: "ef-changes" },
      h("p", { className: "ef-change-text" }, parts.map(({ type, text }, i) =>
        type === "same" ? text : h(type === "added" ? "ins" : "del", { key: i }, text))));
  }

  function DraftEditor({ row, original, reply, onEdit, model, feedback, editorRef, onOpen, icon, autoRecord = false, workspaceActions, workspaceLink }) {
    const [showEdits, setShowEdits] = useState(false);
    return h(Fragment, null,
      h("label", { className: "ef-field ef-editor" },
        h("span", { className: "ef-editor-title" },
          icon("edit", { style: { width: 16, height: 16 } }), "Edit reply",
          !workspaceActions && h("span", { className: "ef-draft-source" }, "Drafted by " + model.name)),
        h("textarea", {
          className: "textarea ef-reply-text", rows: 6, spellCheck: true,
          ref: editorRef, value: reply, onChange: event => onEdit(event.target.value),
          "aria-label": "Edit reply",
        })),
      (original !== reply || workspaceLink) && h("div", { className: "ef-edits-disclosure" },
        h("div", { className: workspaceLink ? "row between wrap workspace-review-links" : undefined },
          original !== reply && action(showEdits ? "Hide" : "View edits", () => setShowEdits(!showEdits), workspaceActions ? "secondary" : "ghost",
            { "aria-expanded": showEdits, className: workspaceActions ? "btn btn-secondary btn-sm workspace-view-edits" : "btn btn-ghost" }),
          workspaceLink),
        original !== reply && showEdits && h(DraftEdits, { original, reply })),
      workspaceActions || h(DraftActions, { row, original, reply, model, feedback, editorRef, onOpen, icon, autoRecord }));
  }

  function PersonalizeRow({ feedback, open, onClick, icon }) {
    return h("button", {
      type: "button", className: "btn btn-ghost ef-entry",
      "aria-expanded": open, "aria-controls": "ef-personalize", onClick,
    },
    icon("sliders", { style: { width: 16, height: 16 } }),
    h("span", null, "Personalize your assistant"),
    !open && feedback.pending.length > 0 &&
      h("span", { className: "ef-count" }, feedback.pending.length + " suggested"),
    icon("chevD", { style: { width: 15, height: 15, transform: open ? "rotate(180deg)" : undefined } }));
  }

  function Notice({ message, onUndo, focus }) {
    const status = useRef(null);
    useEffect(() => { if (focus) status.current?.focus(); }, [focus, message]);
    return h("div", { className: "ef-notice" },
      h("span", { role: "status", tabIndex: -1, ref: status }, message),
      onUndo && action("Undo", onUndo, "ghost"));
  }

  function DraftActions({ row, original, reply, model, feedback, editorRef, onOpen, icon, autoRecord }) {
    const [copy, setCopy] = useState(null);
    const existing = feedback.saved.find(example => example.id === exampleId(row.id, model.id));
    const upToDate = existing?.reply === reply.trim() && existing.original === original;
    const saveButton = useRef(null);
    const savedStatus = useRef(null);

    useEffect(() => {
      if (upToDate && feedback.notice?.id === existing.id) savedStatus.current?.focus();
    }, [upToDate, existing?.id, feedback.notice?.id]);

    useEffect(() => {
      if (!copy || copy.manual) return;
      const timer = setTimeout(() => setCopy(null), 1800);
      return () => clearTimeout(timer);
    }, [copy]);

    async function copyReply() {
      try {
        await navigator.clipboard.writeText(reply);
      } catch {
        const editor = editorRef.current;
        if (!editor) return;
        editor.focus();
        editor.select();
        let copied = false;
        try {
          copied = document.execCommand("copy");
        } catch {
          // Leave the text selected for the browser's keyboard shortcut.
        }
        if (!copied) {
          setCopy({ reply, manual: true });
          return;
        }
      }
      setCopy({ reply, manual: false });
    }

    const copyState = copy?.reply === reply ? copy : null;
    const copied = copyState && !copyState.manual;
    return h(Fragment, null,
      h("div", { className: "ef-reply-actions" },
        !autoRecord && (upToDate
          ? h("div", { className: "ef-saved-actions" },
              h("span", { className: "ef-success", role: "status", tabIndex: -1, ref: savedStatus },
                icon("check", { style: { width: 16, height: 16 } }), "Example saved"),
              feedback.notice?.id === existing.id && action("Undo", () => {
                feedback.undo();
                requestAnimationFrame(() => saveButton.current?.focus());
              }, "ghost"),
              action("View examples", onOpen, "ghost"))
          : action("Save example", () => feedback.saveDraft(row, original, reply, model), "primary", {
              disabled: !reply.trim(), ref: saveButton, title: "Save this email and reply as a training example",
            })),
        h("button", {
          type: "button", className: "icon-btn ef-copy", disabled: !reply.trim(),
          onClick: copyReply, "aria-label": "Copy reply", title: copied ? "Copied" : "Copy reply",
        }, icon(copied ? "check" : "copy", { "aria-hidden": true })),
        h("span", { className: "ef-visually-hidden", role: "status" }, copied ? "Copied" : "")),
      copyState?.manual && h("p", { className: "ef-draft-state", role: "status" },
        "Reply selected. Press ⌘C or Ctrl+C to copy."));
  }

  function WritingPreferences({ feedback, categories }) {
    const [category, setCategory] = useState(() => Object.keys(feedback.defaults)[0] || "");
    const [tone, setTone] = useState(() => preferredTone({ category }, feedback.defaults[category]));
    const active = preferredTone({ category }, feedback.defaults[category]);

    function chooseCategory(value) {
      setCategory(value);
      setTone(preferredTone({ category: value }, feedback.defaults[value]));
    }

    return h("section", { className: "ef-preferences", "aria-labelledby": "ef-preferences-heading" },
      h("h3", { id: "ef-preferences-heading" }, "Writing defaults"),
      h("form", { className: "ef-preference-form", onSubmit: event => {
        event.preventDefault();
        if (!category || tone === active) return;
        feedback.setDefault(category, tone);
      } },
        h("label", { className: "ef-field" }, "Category",
          h("select", { className: "select", value: category, onChange: event => chooseCategory(event.target.value) },
            h("option", { value: "" }, "Choose category"),
            categories.map(name => h("option", { key: name, value: name }, name)))),
        h("label", { className: "ef-field" }, "Reply style",
          h("select", { className: "select", value: tone, onChange: event => setTone(event.target.value) },
            h("option", { value: "" }, "Standard"),
            styles.map(value => h("option", { key: value, value }, styleLabel(value))))),
        h("button", { type: "submit", className: "btn btn-secondary", disabled: !category || tone === active },
          "Save default")),
      Object.keys(feedback.defaults).length > 0 && h("div", { className: "ef-defaults-list", "aria-label": "Active defaults" },
        Object.entries(feedback.defaults).map(([name, value]) => h("span", { key: name, className: "ef-default-pill" },
          name + " · " + (styleLabel(preferredTone({ category: name }, value)) || "Custom")))));
  }

  function exampleToggle(open, id, onClick) {
    return action(open ? "Hide" : "View", onClick, "secondary",
      { "aria-expanded": open, "aria-controls": id });
  }

  function ExampleDetails({ label, children }) {
    const [open, setOpen] = useState(false);
    return h("details", { className: "ef-versions", onToggle: event => setOpen(event.currentTarget.open) },
      h("summary", { "aria-label": open ? "Hide " + label.toLowerCase() : label }, open ? "Hide" : label),
      children);
  }

  function ExampleRow({ example, pending, feedback }) {
    const [open, setOpen] = useState(false);
    const detailsId = "ef-example-" + example.id;
    return h("article", { className: "ef-example" },
      h("div", { className: "ef-example-top" },
        h("div", null,
          h("h4", null, example.subject),
          h("div", { className: "ef-meta" }, example.category + " · " +
            (example.original ? "Drafted by " + (example.modelName || baseModel.name) : "Sent reply"))),
        h("div", { className: "ef-actions" },
          pending && action("Skip", () => feedback.skip(example), "ghost", { "aria-label": "Skip " + example.subject }),
          exampleToggle(open, detailsId, () => setOpen(!open)))),
      open && h("div", { id: detailsId, className: "ef-example-details" },
        example.original ? h(Fragment, null,
          h(DraftEdits, { original: example.original, reply: example.reply }),
          example.original !== example.reply && h(ExampleDetails, { label: "Full replies" },
            h("div", { className: "ef-example-preview" },
              h("div", null, h("strong", null, "AI draft"), h("p", null, example.original)),
              h("div", null, h("strong", null, "Your reply"), h("p", null, example.reply)))),
          h(ExampleDetails, { label: "Original email" },
            h("div", { className: "ef-example-preview" }, h("p", null, example.email)))) :
          h("div", { className: "ef-example-preview" },
            h("div", null, h("strong", null, "Original email"), h("p", null, example.email)),
            h("div", null, h("strong", null, "Sent reply"), h("p", null, example.reply))),
        pending ? action("Save example", () => feedback.include(example), "primary") :
          action("Remove", () => feedback.remove(example), "ghost")));
  }

  function TrainingCopy({ id, row, onEdit }) {
    const [editing, setEditing] = useState(false);
    const editButton = useRef(null);
    const replyHasEdits = !row.redacted && row.original && row.original !== row.reply;

    return h("div", { id, className: "ef-training-copy" },
      editing ? h("div", { className: "ef-review-fields" },
        h("label", { className: "ef-field" }, "Email",
          h("textarea", { className: "textarea", rows: 5, "aria-label": "Email", value: row.email, autoFocus: true,
            onChange: event => onEdit({ email: event.target.value }) })),
        h("label", { className: "ef-field" }, "Reply",
          h("textarea", { className: "textarea", rows: 5, "aria-label": "Reply", value: row.reply,
            onChange: event => onEdit({ reply: event.target.value }) }))) :
        h("div", { className: "ef-review-fields" },
          h("div", { className: "ef-field" }, h("strong", null, "Email"),
            h("p", { className: "ef-training-text" }, row.email)),
          h("div", { className: "ef-field" }, h("strong", null, "Reply"),
            replyHasEdits ? h(DraftEdits, { original: row.original, reply: row.reply }) :
              h("p", { className: "ef-training-text" }, row.reply))),
      h("div", { className: "ef-actions ef-training-actions" },
        editing ? action("Done", () => {
          setEditing(false);
          requestAnimationFrame(() => editButton.current?.focus());
        }) : action("Edit copy", () => setEditing(true), "secondary", { ref: editButton })));
  }

  function SavedTrainingExamples({ rows, setRows }) {
    const [openRows, setOpenRows] = useState({});
    function update(id, fields) {
      setRows(current => current.map(row => row.id === id ? { ...row, ...fields } : row));
    }

    return h(Fragment, null,
      h("h3", { className: "h3" }, "Saved examples"),
      h("div", { className: "ef-list" },
        rows.map((row, index) => {
          const id = "ef-training-copy-" + index;
          const open = !!openRows[row.id];
          return h("article", { className: "ef-example ef-review-example", key: row.id },
            h("div", { className: "ef-example-top" },
              h("label", { className: "ef-select-example" },
                h("input", { type: "checkbox", checked: row.included, onChange: event => {
                  update(row.id, { included: event.target.checked });
                  if (event.target.checked) setOpenRows(current => ({ ...current, [row.id]: true }));
                } }),
                h("span", null, h("strong", null, row.subject),
                  row.original && h("span", { className: "ef-review-source" }, "Drafted by " + (row.modelName || baseModel.name)))),
              exampleToggle(open, id, () => setOpenRows(current => ({ ...current, [row.id]: !open })))),
            open && h(TrainingCopy, { id, row, onEdit: fields => update(row.id, { ...fields, redacted: true }) }));
        })));
  }

  function Panel({ feedback, onClose, onDraft, focusRef, canDraft, categories, icon, onSetup, persistent = false }) {
    const panelContent = useRef(null);

    useEffect(() => { if (!persistent) panelContent.current?.focus({ preventScroll: true }); }, [persistent]);

    return h("section", { id: "ef-personalize", className: "card ef-panel", "aria-labelledby": "ef-heading" },
      h("div", { className: "ef-panel-top" },
        h("h2", { id: "ef-heading", ref: panelContent, tabIndex: -1 }, "Personalize your assistant"),
        action(feedback.hasCompletedRun ? "Fine-tuning" : "Set up fine-tuning", onSetup, "primary", { className: "btn btn-primary ef-setup" }),
        !persistent && h("button", {
          className: "icon-btn ef-close", type: "button", "aria-label": "Close personalization",
          onClick: () => {
            onClose();
            requestAnimationFrame(() => focusRef.current?.querySelector("button")?.focus());
          },
        }, icon("x", { style: { width: 16, height: 16 } }))),
      h(Fragment, null,
          h("div", { className: "ef-section-top" },
            h("h3", null, "Training examples"),
            h("div", { className: "tabs", role: "group", "aria-label": "Example status" },
              action("Suggested " + feedback.pending.length, () => {
                feedback.setSavedSelected(false);
                feedback.clearNotice();
              }, "secondary", { className: "tab", "aria-pressed": !feedback.savedSelected, "data-on": !feedback.savedSelected ? "1" : "0" }),
              action("Saved " + feedback.saved.length, () => {
                feedback.setSavedSelected(true);
                feedback.clearNotice();
              }, "secondary", { className: "tab", "aria-pressed": feedback.savedSelected, "data-on": feedback.savedSelected ? "1" : "0" }))),
          feedback.notice && h(Notice, { key: feedback.notice.id, message: feedback.notice.message, onUndo: feedback.undo, focus: !feedback.notice.fromDraft }),
          h("div", { className: "ef-list" },
            (feedback.savedSelected ? feedback.saved : feedback.pending).map(example =>
              h(ExampleRow, { key: example.id, example, pending: !feedback.savedSelected, feedback }))),
          feedback.savedSelected && !feedback.saved.length &&
            h("div", { className: "ef-empty" }, h("span", null, "No saved examples."),
              action(canDraft ? "Open draft" : "Analyze inbox", onDraft)),
          !feedback.savedSelected && !feedback.pending.length &&
            h("div", { className: "ef-empty" }, "You’re caught up."),
          h(WritingPreferences, { feedback, categories })));
  }

  function FeedbackDetails({ entry }) {
    const priority = value => priorityLevels[value.toUpperCase()] || value;
    return h("div", { className: "feedback-details stack" },
      entry.changes.priority && h("p", null, h("strong", null, "Priority "), priority(entry.changes.priority.from), " → ", priority(entry.changes.priority.to)),
      entry.changes.category && h("p", null, h("strong", null, "Label "), entry.changes.category.from, " → ", entry.changes.category.to),
      entry.detail && h("p", null, h("strong", null, "Added detail "), entry.detail),
      entry.original !== entry.reply && h(DraftEdits, { original: entry.original, reply: entry.reply }));
  }

  window.ModelOSEmailFeedback = {
    clearDemoReplies: profile => localStorage.removeItem(profileStorageKey(profile)),
    useFeedback, DraftEdits, FeedbackDetails, PersonalizeRow, Panel, Priority, DraftControls, DraftEditor, draftText, preferredTone, SavedTrainingExamples, baseModel,
    originalEmail: id => inboxContent[id]?.email,
  };
})();
