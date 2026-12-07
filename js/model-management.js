/* Model management and paired evaluation in one workspace dialog. */
(() => {
  "use strict";
  const { createElement: h, Fragment, useMemo, useState } = React;
  const { Dialog } = window.ModelOSWorkspaceAccounts;
  const { metrics, evaluate } = window.ModelOSReplyEvaluation;

  function percent(count, size) { return Math.round(100 * count / size); }

  function QualityRing({ value, label, side }) {
    return h("div", { className: "model-quality" },
      h("div", { className: "model-ring", "data-side": side },
        h("svg", { width: 60, height: 60, viewBox: "0 0 60 60", "aria-hidden": true },
          h("circle", { cx: 30, cy: 30, r: 25, className: "model-ring-track" }),
          h("circle", { cx: 30, cy: 30, r: 25, pathLength: 100, className: "model-ring-progress",
            strokeDasharray: value + " 100", transform: "rotate(-90 30 30)" })),
        h("strong", { className: "model-ring-value" }, value + "%")),
      h("span", { className: "model-quality-label" }, label));
  }

  function Scale({ count, total, label, side }) {
    const value = percent(count, total);
    return h("div", { className: "model-scale", "data-side": side, "aria-label": label + ": " + count + " of " + total + " passed" },
      h("div", { className: "model-scale-track", "aria-hidden": true }, h("span", { style: { width: 100 * count / total + "%" } })),
      h("span", { className: "model-scale-value", "aria-hidden": true }, value + "%", h("small", null, count + "/" + total)));
  }

  function Evidence({ metric, evaluations: [before, after], models }) {
    const index = before.rows.findIndex((row, i) => row.output.checks[metric] !== after.rows[i].output.checks[metric]);
    const panel = { id: "comparison-example-" + metric, className: "model-evidence" };
    if (index === -1) return h("div", panel, "Same result on all " + before.size + " emails.");

    const sample = before.rows[index];
    const outputs = [sample.output, after.rows[index].output];
    const detail = metric === "ready"
      ? ["coverage", "accuracy", "tone"].find(check => outputs[0].checks[check] !== outputs[1].checks[check]) || metric
      : metric;
    return h("div", panel,
      h("strong", { className: "model-example-title" }, sample.row.subject),
      h("div", { className: "model-compare-grid" }, outputs.map((output, i) => {
        const [greeting, body, signature] = output.text.split("\n\n");
        const excerpt = detail === "tone" ? [greeting, signature?.split("\n")[0]].filter(Boolean).join(" … ") : body || output.text;
        const passed = output.checks[metric];
        return h("article", { key: models[i].id, className: "model-compare-card" },
          h("strong", null, models[i].name),
          h("p", { className: "model-case-reason", "data-pass": passed },
            h("span", { "aria-hidden": true }, passed ? "✓ " : "× "), output.reasons[detail]),
          h("p", { className: "model-compare-text" }, excerpt));
      })));
  }

  function Compare({ models, onBack, draft }) {
    const [first, setFirst] = useState("");
    const [second, setSecond] = useState("");
    const [metricId, setMetricId] = useState("");
    const left = models.find(model => model.id === first);
    const right = models.find(model => model.id === second);
    const scores = useMemo(() => left && right ? [evaluate(left, draft), evaluate(right, draft)] : null, [left, right, draft]);
    const modelPicker = (label, selected, other, onChange) => h("label", { className: "ef-field" }, label,
      h("select", { className: "select", value: selected, onChange: event => { onChange(event.target.value); setMetricId(""); } },
        h("option", { value: "" }, "Select a model"),
        models.map(model => h("option", { key: model.id, value: model.id, disabled: model.id === other }, model.name))));
    return h(Fragment, null,
      h("div", { className: "model-compare-settings" },
        modelPicker("Model A", first, second, setFirst), modelPicker("Model B", second, first, setSecond)),
      scores ? h(Fragment, null,
        h("section", { className: "model-scorecard", "aria-labelledby": "draft-quality-heading" },
          h("div", { className: "model-scorecard-header" },
            h("h3", { id: "draft-quality-heading" }, "Draft quality"),
            h("span", { className: "model-score-source" }, "Demo rubric · " + scores[0].size + " held-out emails")),
          h("div", { className: "model-quality-pair" },
            h(QualityRing, { value: scores[0].quality, label: left.name, side: "a" }),
            h(QualityRing, { value: scores[1].quality, label: right.name, side: "b" })),
          h("details", { className: "model-score-method" },
            h("summary", null, "How it’s scored"),
            h("p", null, "Draft quality averages coverage, accuracy, and tone. Send-ready drafts pass all three checks and have no placeholders."))),
        h("div", { className: "model-metrics" },
          h("div", { className: "model-metric-heading", "aria-hidden": true },
            h("span", null, "Metric"), h("span", null, "Model A"), h("span", null, "Model B")),
          metrics.map(metric => {
            const isOpen = metricId === metric.id;
            return h(Fragment, { key: metric.id },
              h("button", { type: "button", className: "model-metric",
                "aria-label": metric.label + ", Model A " + scores[0].counts[metric.id] + " of " + scores[0].size +
                  ", Model B " + scores[1].counts[metric.id] + " of " + scores[1].size,
                "aria-expanded": isOpen, "aria-controls": isOpen ? "comparison-example-" + metric.id : undefined,
                onClick: () => setMetricId(isOpen ? "" : metric.id) },
              h("span", { className: "model-metric-label" }, metric.label),
              h(Scale, { count: scores[0].counts[metric.id], total: scores[0].size, label: "Model A", side: "a" }),
              h(Scale, { count: scores[1].counts[metric.id], total: scores[1].size, label: "Model B", side: "b" })),
              isOpen && h(Evidence, { metric: metric.id, evaluations: scores, models: [left, right] }));
          })))
      : h("p", { className: "model-compare-note" }, "Not evaluated"),
      h("div", { className: "row management-actions" },
        h("button", { type: "button", className: "btn btn-ghost", onClick: onBack }, "Back to models")));
  }

  function TrashIcon() {
    return h("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
      strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
      h("path", { d: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" }));
  }

  function ModelManagement({ feedback, onClose, draft }) {
    const [stage, setStage] = useState("list");
    const deleting = feedback.models.find(model => model.id === stage);
    return h(Dialog, {
      title: deleting ? "Delete model?" : stage === "compare" ? "Compare models" : "Manage models",
      id: "workspace-model-manager-title", onClose, wide: stage === "compare" ? "model-comparison-dialog" : "mailbox-management",
    }, deleting ? h(Fragment, null,
      h("p", null, deleting.name + " will be removed. " + (deleting.id === feedback.activeModel.id ? "Replies will use Default model." : "")),
      h("div", { className: "row management-actions" },
        h("button", { type: "button", className: "btn btn-secondary", onClick: () => setStage("list") }, "Cancel"),
        h("button", { type: "button", className: "btn btn-primary", onClick: () => {
          feedback.deleteModel(deleting.id); setStage("list");
        } }, "Delete model")))
      : stage === "compare" ? h(Compare, { models: feedback.models, draft, onBack: () => setStage("list") })
      : h(Fragment, null,
        h("ul", { className: "management-list" }, feedback.models.map(model => h("li", { key: model.id },
          h("div", { className: "management-name" }, h("strong", null, model.name),
            model.id === feedback.activeModel.id && h("small", null, "Active")),
          model.id !== "base" && h("button", { type: "button", className: "btn btn-ghost btn-sm model-delete-button",
            title: "Delete " + model.name, "aria-label": "Delete " + model.name, onClick: () => setStage(model.id) }, h(TrashIcon))))),
        h("div", { className: "row management-actions" }, h("button", { className: "btn btn-primary", type: "button",
          disabled: feedback.models.length < 2, onClick: () => setStage("compare") }, "Compare models"))));
  }

  window.ModelOSModelManagement = ModelManagement;
})();
