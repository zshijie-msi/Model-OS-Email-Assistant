/* The feedback walkthrough uses the same view components as Workspace. */
(() => {
  "use strict";
  const { createElement: h, Fragment, useEffect, useLayoutEffect, useRef, useState } = React;
  const actions = { generate: "Generate draft", save: "Save draft" };
  window.ModelOSDraftActionLabels = actions;
  const steps = [
    { target: "generate", title: "Generate a draft", before: "Open an email in Workspace and choose ", action: actions.generate },
    { target: "save", title: "Edit and save", before: "Edit the reply, then choose ", action: actions.save, after: " to add your feedback." },
    { target: "review", title: "Review your feedback" },
  ];
  const row = { id: "m01", sender: "Dr. Maya Chen", subject: "Research meeting — Thursday at 2 PM", category: "Professors",
    mailbox: { address: "bella@gmail.com", provider: "gmail", profileName: "Bella" } };
  const original = "Dear Dr. Maya Chen,\n\nThank you for suggesting Thursday at 2 PM. I’ll check my availability and follow up about the revised notes.\n\nKind regards,\nBella";
  const reply = original.replace("I’ll check my availability and follow up about the revised notes.", "I’ll check my availability and print two copies of the revised notes.");
  const entry = { ...row, id: "guide-feedback", original, reply, changes: {} };
  const noAction = () => {};

  function GuidePreview({ step, hasTrained }) {
    if (step.target === "review") {
      const { FeedbackItems } = window.ModelOSTrainingMaterials;
      const selectionProps = hasTrained ? {} : { onToggle: noAction, isIncluded: () => true };
      return h("section", { className: "card card-pad workspace-feedback-list" },
        h("h2", { className: "h3" }, hasTrained ? "New feedback" : "Feedback"),
        h(FeedbackItems, { entries: [entry], ...selectionProps }));
    }
    const feedback = {
      activeModel: window.ModelOSEmailFeedback.baseModel,
      hasCompletedRun: false, hasWorkingDraft: () => true,
      draftFor: () => step.target === "save" ? { draft: original, reply } : {},
      sentReplies: {},
    };
    return h(window.ModelOSWorkspaceReply, { row, feedback, showComposer: true, guidePreview: true });
  }

  window.ModelOSFeedbackGuide = function FeedbackGuide({ onClose, hasTrained }) {
    const dialog = useRef(null);
    const heading = useRef(null);
    const figure = useRef(null);
    const spotlight = useRef(null);
    const [stepIndex, setStepIndex] = useState(0);
    const step = steps[stepIndex];
    useLayoutEffect(() => {
      const modal = dialog.current;
      modal.showModal();
      return () => { if (modal.open) modal.close(); };
    }, []);
    useLayoutEffect(() => {
      const preview = figure.current.querySelector(".guide-preview");
      const target = step.target === "review" ? preview.querySelector("summary") : preview.querySelector('[data-guide-target="' + step.target + '"]');
      if (!target) return;
      if (step.target === "review") target.closest("details").open = true;
      preview.querySelectorAll("button, a, textarea, summary, input, select").forEach(control => { control.tabIndex = -1; });
      function place() {
        const bounds = figure.current.getBoundingClientRect();
        const rect = target.getBoundingClientRect();
        const ring = spotlight.current;
        if (!ring || !bounds.width) return;
        Object.assign(ring.style, { left: rect.left - bounds.left - 5 + "px", top: rect.top - bounds.top - 5 + "px",
          width: rect.width + 8 + "px", height: rect.height + 8 + "px" });
      }
      place();
      const observer = new ResizeObserver(place);
      observer.observe(preview);
      observer.observe(target);
      return () => observer.disconnect();
    }, [step, hasTrained]);
    useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [stepIndex]);

    const reviewCopy = hasTrained
      ? h(Fragment, null, "In Personalize, open an item under ", h("strong", null, "New feedback"), " to see what changed.")
      : h(Fragment, null, "Open ", h("strong", null, "Set up fine-tuning"), " and review your edits under ", h("strong", null, "Feedback"), ".");
    return h("dialog", { ref: dialog, className: "feedback-guide", "aria-labelledby": "feedback-guide-title",
      onCancel: event => { event.preventDefault(); onClose(); } },
      h("header", { className: "feedback-guide-header row between" },
        h("h2", { id: "feedback-guide-title" }, "How feedback works"),
        h("button", { type: "button", className: "icon-btn guide-dismiss", "aria-label": "Close feedback guide", onClick: onClose }, "×")),
      h("div", { className: "feedback-guide-layout" },
        h("figure", { className: "guide-figure", ref: figure },
          h("div", { className: "guide-preview", key: step.target, "data-step": step.target, inert: "", "aria-hidden": true },
            h(GuidePreview, { step, hasTrained })),
          h("div", { className: "guide-spotlight", ref: spotlight, "aria-hidden": true },
            h("span", { className: "guide-arrow" }))),
        h("div", { className: "guide-copy" },
          h("span", { className: "guide-count" }, (stepIndex + 1) + " of " + steps.length),
          h("h3", { ref: heading, tabIndex: -1 }, step.title),
          h("p", null, step.action ? h(Fragment, null, step.before, h("strong", null, step.action), step.after || ".") : reviewCopy))),
      h("footer", { className: "feedback-guide-actions row between" },
        h("button", { type: "button", className: "btn btn-ghost", disabled: stepIndex === 0,
          onClick: () => setStepIndex(stepIndex - 1) }, "Back"),
        h("button", { type: "button", className: "btn btn-primary",
          onClick: stepIndex + 1 === steps.length ? onClose : () => setStepIndex(stepIndex + 1) },
          stepIndex + 1 === steps.length ? "Done" : "Next")));
  };
})();
