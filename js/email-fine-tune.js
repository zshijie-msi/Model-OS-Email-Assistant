/* Selection and training stages for the offline workspace. */
(() => {
  const h = React.createElement;
  const { useEffect, useRef, useState } = React;
  const countText = (count, noun) => count + " " + noun + (count === 1 ? "" : "s");

  function toneOf(reply) {
    if (/^dear\b/i.test(reply)) return "Formal";
    if (/^hey\b/i.test(reply)) return "Friendly and warm";
    return "Professional and concise";
  }

  function trainingSummary(emails, entries, previousModel) {
    const examplesByCategory = new Map();
    const seenReplies = new Set();
    const lengths = new Map();
    const voiceExamples = [...emails, ...entries.filter(hasFeedbackReply)];
    for (const example of voiceExamples) {
      const reply = example.reply?.trim();
      if (!reply) continue;
      const key = JSON.stringify([example.emailId || example.id, reply]);
      if (seenReplies.has(key)) continue;
      seenReplies.add(key);
      const categoryLengths = lengths.get(example.category) || [];
      categoryLengths.push(reply.split(/\s+/).length);
      lengths.set(example.category, categoryLengths);
      const votes = examplesByCategory.get(example.category) || new Map();
      const tone = toneOf(reply);
      votes.set(tone, (votes.get(tone) || 0) + 1);
      examplesByCategory.set(example.category, votes);
    }
    const voices = new Map(Object.entries(previousModel?.voices || {}));
    for (const [category, votes] of examplesByCategory) {
      voices.set(category, [...votes].sort((a, b) => b[1] - a[1])[0][0]);
    }
    const brief = { ...previousModel?.brief };
    for (const [category, counts] of lengths) {
      brief[category] = counts.filter(count => count <= 23).length > counts.length / 2;
    }
    return { voices: Object.fromEntries(voices), brief };
  }

  function MaterialTitle({ subject, sender }) {
    return h("summary", null, h("span", { className: "training-mail-subject" }, subject),
      h("span", { className: "training-mail-sender" }, sender));
  }

  function EmailMaterial({ email }) {
    return h("details", null,
      h(MaterialTitle, email),
      h("div", { className: "training-mail-preview" },
        h("div", null, h("strong", null, "Original email"), h("p", null, email.message)),
        h("div", { className: email.reply ? undefined : "training-reply-empty" },
          email.reply ? h(React.Fragment, null, h("strong", null, "Your sent reply"), h("p", null, email.reply))
            : h(React.Fragment, null, h("strong", null, "Your reply"), h("p", null, "No reply yet")))));
  }

  function FeedbackItems({ entries, isIncluded, onToggle }) {
    return entries.map(entry => h("article", { key: entry.id,
      className: onToggle ? "training-mail-row" : "workspace-feedback-item" },
      onToggle && h("input", { type: "checkbox", checked: isIncluded(entry.id),
        "aria-label": "Include feedback for " + entry.subject, onChange: () => onToggle(entry.id) }),
      h("details", null,
        onToggle ? h(MaterialTitle, entry)
          : h("summary", null, h("strong", null, entry.subject), h("span", { className: "caption" }, entry.sender)),
        h(window.ModelOSEmailFeedback.FeedbackDetails, { entry }))));
  }

  function SelectionCheck({ label, state, onClick, count }) {
    return h("button", { type: "button", role: "checkbox", "aria-checked": state, "aria-label": label,
      className: "training-choice", onClick },
      h("span", { className: "training-check", "aria-hidden": true },
        state === "mixed" ? "−" : state ? "✓" : ""),
      h("span", null, label),
      count !== undefined && h("span", { className: "training-choice-count", "aria-hidden": true }, count));
  }

  function RecipientGroups({ emails, groups, stateFor, toggle }) {
    const [open, setOpen] = useState(false);
    const container = useRef(null);
    const trigger = useRef(null);
    useEffect(() => {
      if (!open) return;
      function closeOutside(event) {
        if (!container.current?.contains(event.target)) setOpen(false);
      }
      document.addEventListener("pointerdown", closeOutside);
      document.addEventListener("focusin", closeOutside);
      return () => {
        document.removeEventListener("pointerdown", closeOutside);
        document.removeEventListener("focusin", closeOutside);
      };
    }, [open]);
    return h("div", { ref: container, className: "training-group-select",
      onKeyDown: event => {
        if (event.key !== "Escape" || !open) return;
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      } },
      h("button", { ref: trigger, type: "button", className: "btn btn-secondary btn-sm training-group-trigger",
        "aria-expanded": open, "aria-controls": "training-recipient-options", onClick: () => setOpen(value => !value) },
        "Labels",
        h("svg", { width: 13, height: 13, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true },
          h("path", { d: "m4 6 4 4 4-4", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" }))),
      h("div", { id: "training-recipient-options", className: "training-group-options",
        role: "group", "aria-label": "Labels", hidden: !open },
        h(SelectionCheck, { label: "All", state: stateFor(emails), onClick: () => toggle(emails) }),
        [...groups].map(([label, rows]) =>
          h(SelectionCheck, { key: label, label, state: stateFor(rows), onClick: () => toggle(rows), count: rows.length }))));
  }

  function hasFeedbackReply(entry) {
    return Boolean(entry.reply?.trim() && entry.reply.trim() !== entry.original?.trim());
  }

  function ChooseMaterials({ emails, entries, firstModel, onBack, onContinue }) {
    const [excluded, setExcluded] = useState(() => new Set());
    const [excludedFeedback, setExcludedFeedback] = useState(() => new Set());
    const groups = new Map();
    for (const email of emails) {
      if (!groups.has(email.category)) groups.set(email.category, []);
      groups.get(email.category).push(email);
    }
    const active = emails.filter(email => !excluded.has(email.id));
    const activeFeedback = entries.filter(entry => !excludedFeedback.has(entry.id));
    const hasReplyContext = active.some(email => email.reply) || activeFeedback.some(hasFeedbackReply);
    const canContinue = (active.length > 0 || activeFeedback.length > 0) && (!firstModel || hasReplyContext);
    function toggleFeedback(id) {
      setExcludedFeedback(previous => {
        const next = new Set(previous);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    }
    function stateFor(rows) {
      const selected = rows.filter(row => !excluded.has(row.id)).length;
      return selected === 0 ? false : selected === rows.length ? true : "mixed";
    }
    function toggle(rows) {
      setExcluded(previous => {
        const next = new Set(previous);
        const uncheck = rows.every(row => !previous.has(row.id));
        for (const row of rows) {
          if (uncheck) next.add(row.id);
          else next.delete(row.id);
        }
        return next;
      });
    }
    const emailsColumn = h("section", { className: "training-material-column", "aria-label": "Training emails" },
      h("header", { className: "training-material-heading row between" },
        h("h2", { className: "material-column-title" }, firstModel ? "All Emails" : "New Emails"),
        emails.length > 0 && h(RecipientGroups, { emails, groups, stateFor, toggle })),
      h("div", { className: "training-mail-list" },
        emails.length === 0 ? h("p", { className: "training-material-empty" }, "No new emails yet")
          : emails.map(email => h("div", { className: "training-mail-row", key: email.id },
            h("input", { type: "checkbox", checked: !excluded.has(email.id), onChange: () => toggle([email]),
              "aria-label": "Include email " + email.subject }),
            h(EmailMaterial, { email })))));
    const feedbackColumn = entries.length > 0 && h("section", { className: "training-material-column", "aria-label": "Training feedback" },
      h("header", { className: "training-material-heading row between" },
        h("h2", { className: "material-column-title" }, "Feedback")),
      h("div", { className: "training-mail-list" },
        h(FeedbackItems, { entries, isIncluded: id => !excludedFeedback.has(id), onToggle: toggleFeedback })));
    return h("section", { className: "training-selection", "aria-labelledby": "training-selection-heading" },
      h("header", { className: "training-choice-heading row between wrap" },
        h("div", null,
          h("h1", { id: "training-selection-heading" }, entries.length ? "Choose training material" : "Choose training emails"),
          h("p", null, countText(emails.length, firstModel ? "email" : "new email") +
            (firstModel ? " found" : "") + (entries.length ? " · " + entries.length + " feedback" : ""))),
        h("button", { className: "btn btn-ghost btn-sm", type: "button", onClick: onBack }, "Back to Personalize")),
      h("div", { className: entries.length ? "material-columns" : undefined },
        emailsColumn, feedbackColumn),
      h("footer", { className: "training-selection-footer row between wrap" },
        h("span", { role: "status" }, active.length || activeFeedback.length
          ? firstModel && !hasReplyContext ? "Select an email with a sent reply or an edited draft." :
            countText(active.length, "email") + (entries.length ? " · " + activeFeedback.length + " feedback" : "") + " selected"
          : "0 selected"),
        h("button", { className: "btn btn-primary", type: "button", disabled: !canContinue,
          onClick: () => onContinue({ emails: active, entries: activeFeedback }) }, "Continue to train")));
  }

  function StageIcon({ done = false }) {
    return h("div", { className: done ? "stage-icon stage-icon-complete" : "stage-icon", "aria-hidden": true },
      done && h("div", { className: "stage-rays" }, [0, 1, 2, 3, 4, 5].map(ray =>
        h("i", { key: ray, style: { "--ray": ray } }))),
      h("svg", { viewBox: "0 0 32 32", width: 32, height: 32, fill: "none", stroke: "currentColor",
        strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" },
        h("path", { d: done ? "m8.5 16 5.2 5.3L24 11" :
          "M16 4c0 8-4 12-12 12 8 0 12 4 12 12 0-8 4-12 12-12-8 0-12-4-12-12Z" })));
  }

  function updateSummary(emailCount, groupCount, feedbackCount) {
    const sources = [emailCount ? countText(emailCount, "email") : "",
      feedbackCount ? feedbackCount + " feedback" : ""].filter(Boolean).join(" and ");
    return sources + " across " + countText(groupCount, "label");
  }

  function Train({ emails, entries, materials, previousModel, firstModel, modelName, onComplete, onBack, onReview }) {
    const [run, setRun] = useState(null);
    const [percent, setPercent] = useState(0);
    const [name, setName] = useState(modelName);
    const heading = useRef(null);
    const saved = useRef(false);
    const completed = percent === 100;
    const groupCount = new Set([...emails, ...entries].map(item => item.category)).size;
    const sentCount = emails.filter(email => email.reply).length;
    useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [completed]);
    useEffect(() => {
      if (!run || completed) return;
      const timer = setInterval(() => setPercent(previous => Math.min(previous + 10, 100)), 320);
      return () => clearInterval(timer);
    }, [run, completed]);

    function start() {
      const id = globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
      setRun({ id: "run-" + id, createdAt: new Date().toISOString(), ...trainingSummary(emails, entries, previousModel) });
    }

    function saveModel(event) {
      event.preventDefault();
      if (saved.current) return;
      saved.current = true;
      const customName = name.trim() || modelName;
      onComplete({ ...run, customName }, materials, entries);
      onBack();
    }

    if (completed) return h("section", { className: "training-stage training-stage-complete", "aria-labelledby": "training-done-title" },
      h("div", { className: "training-stage-content" },
        h(StageIcon, { done: true }),
        h("h1", { id: "training-done-title", ref: heading, tabIndex: -1 }, "Fine-tuning completed!"),
        h("form", { className: "training-complete-form", onSubmit: saveModel },
          h("label", { className: "ef-field", htmlFor: "trained-model-name" },
            firstModel ? "Name your first fine-tuned model" : "Name your fine-tuned model",
            h("input", { id: "trained-model-name", className: "input", value: name, maxLength: 60,
              placeholder: modelName, onChange: event => setName(event.target.value) })),
          h("details", { className: "training-summary" },
            h("summary", null, "Show more"),
            h("dl", { className: "training-summary-stats" },
              h("div", null, h("dt", null, emails.length === 1 ? "email" : "emails"), h("dd", null, emails.length)),
              h("div", null, h("dt", null, sentCount === 1 ? "reply" : "replies"), h("dd", null, sentCount)),
              h("div", null, h("dt", null, "feedback"), h("dd", null, entries.length)))),
          h("button", { className: "btn btn-primary btn-lg", type: "submit" }, "Save model"))));

    return h("section", { className: "training-stage", "aria-labelledby": "training-stage-title" },
      h("div", { className: "training-stage-content" },
        h(StageIcon),
        h("h1", { id: "training-stage-title", ref: heading, tabIndex: -1 },
          run ? "Fine-tuning your reply model" : "Ready to fine-tune"),
        h("p", null, "This round uses " + updateSummary(emails.length, groupCount, entries.length) + "."),
        !run && h("p", { className: "training-time-note" }, "Demo training takes a few seconds. Actual training can take several hours."),
        run ? h("div", { className: "training-stage-progress" },
          h("div", { className: "row between" },
            h("span", null, percent < 50 ? "Reading training material" : "Preparing your reply model"),
            h("span", null, percent + "%")),
          h("progress", { value: percent, max: 100, "aria-label": "Fine-tuning progress" })) :
          h("div", { className: "row wrap training-actions" },
            h("button", { className: "btn btn-primary btn-lg", type: "button", onClick: start }, "Start training"),
            h("button", { className: "btn btn-ghost", type: "button", onClick: onReview || onBack },
              onReview ? "Back to selection" : "Back to Personalize"))));
  }

  window.ModelOSTrainingMaterials = { EmailMaterial, FeedbackItems };
  window.EmailFineTuneFlow = function EmailFineTuneFlow({
    emails, entries, previousModel, firstModel, modelName, onBack, onComplete,
  }) {
    const [selection, setSelection] = useState(null);
    return h(React.Fragment, null,
      h("div", { hidden: Boolean(selection) },
        h(ChooseMaterials, { emails, entries, firstModel, onBack, onContinue: setSelection })),
      selection && h(Train, {
        emails: selection.emails, entries: selection.entries, materials: emails, previousModel,
        firstModel, modelName, onBack, onComplete, onReview: () => setSelection(null),
      }));
  };
})();
