/* Inbox signals and the preference form shared by setup and Workspace. */
(() => {
  "use strict";

  const topics = [
    ["work", "Work & projects", /\b(projects?|workshop|team|design|prototype|mockups?|slides|stakeholders?|deliverables?|release|handoff|sprint)\b/i],
    ["school", "School & research", /\b(research|experiment|course|seminar|syllabus|lab|assignment|campus|class|office hours|reading notes|thesis)\b/i],
    ["personal", "Family & personal", /\b(family|dinner|lunch|birthday|weekend plans|catch up|airport pickup|holiday plans)\b/i],
    ["career", "Job opportunities", /\b(interview|application|offer letter|position|hiring|recruiter|career|portfolio)\b/i],
    ["accounts", "Bills & appointments", /\b(bills?|invoice|payment|rent|lease|renewal|appointment|dentist|medical|prescription|reservation)\b/i],
  ];
  const replyTypes = [
    ["questions", "Questions addressed to me"],
    ["requests", "Requests for my input or approval"],
    ["invitations", "Invitations that need an RSVP"],
    ["followups", "Follow-ups waiting on me"],
  ];
  const presets = {
    "24": { months: 0, days: 0, hours: 24 },
    "72": { months: 0, days: 3, hours: 0 },
    "168": { months: 0, days: 7, hours: 0 },
  };
  const defaultPrefs = { topics: [], priorityRule: "", reply: replyTypes.map(([id]) => id), replyRule: "",
    sender: "", deadline: { preset: "168", ...presets[168] } };
  const units = [["months", "Months", 12], ["days", "Days", 31], ["hours", "Hours", 24]];
  const hour = 60 * 60 * 1000;
  const stopWords = new Set("a an and are about above all always add as be by can could do email emails flag for from have in is it me message messages my need on of or please prioritize reply require requiring should show that the their them they to when which with would you your asking asks ask".split(" "));
  const wordParts = value => (value.toLowerCase().match(/[a-z0-9]+/g) || [])
    .map(word => word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word);

  function readPrefs(saved) {
    if (!saved) return defaultPrefs;
    const oldPreset = String(Number(saved.days) * 24);
    return { ...defaultPrefs, ...saved,
      deadline: saved.deadline || (presets[oldPreset] ? { preset: oldPreset, ...presets[oldPreset] } : defaultPrefs.deadline) };
  }

  function textFor(email) {
    return [email.subject, email.summary, email.body, email.purpose, email.sender].join(" ");
  }

  function matchesRule(rule, message) {
    const words = new Set(wordParts(message));
    return rule.split(/[;,\n]+|\s+(?:or|and)\s+/i).some(phrase => {
      const terms = wordParts(phrase).filter(word => !stopWords.has(word));
      return terms.length > 0 && terms.every(term => words.has(term));
    });
  }

  function priorityMatch(email, prefs) {
    const text = textFor(email);
    return (Boolean(prefs.sender) && email.address === prefs.sender) ||
      topics.some(([id, , pattern]) => prefs.topics.includes(id) && pattern.test(text)) ||
      matchesRule(prefs.priorityRule, text);
  }

  function needsReply(email, prefs, sent) {
    if (email.replyOverride) return email.reply_needed;
    if (sent || email.sentReply) return false;
    const text = textFor(email);
    const invitation = /\b(invitation|rsvp|availability|weekend plans|can you make|are you free|interview scheduling|what times work|let.s meet)\b/i.test(text);
    const following = /\b(following up|checking in|checking back|still waiting|circling back|gentle reminder)\b/i.test(text);
    const question = Boolean(email.questions?.length || email.body?.includes("?"));
    const request = /\b(please (review|approve|send|share|confirm|provide|let)|could you|can you|need your|approval|feedback|let us know|let me know)\b/i.test(text);
    const selected = { invitations: invitation, followups: following && (request || question || email.reply_needed),
      questions: question, requests: request && !invitation };
    if (matchesRule(prefs.replyRule, text)) return true;
    if (email.category === "Automated Emails") return false;
    if (Object.values(selected).some(Boolean)) return prefs.reply.some(id => selected[id]);
    return email.reply_needed && prefs.reply.includes("requests");
  }

  function inDeadlineWindow(deadline, deadlineAt, from, window) {
    if (!deadline) return false;
    const end = new Date(from);
    const day = end.getUTCDate();
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + window.months);
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, lastDay) + window.days);
    end.setUTCHours(end.getUTCHours() + window.hours);
    if (deadlineAt) {
      const at = Date.parse(deadlineAt);
      return at >= from && at <= end.getTime();
    }
    const startOfDay = Date.parse(deadline + "T00:00:00-05:00");
    return startOfDay <= end.getTime() && startOfDay + 24 * hour > from;
  }

  function renderFields(prefs, esc, senders) {
    const options = (name, values, chosen) => values.map(([id, label]) =>
      `<label class="pref-check"><input type="checkbox" name="${name}" value="${esc(id)}" ${chosen.includes(id) ? "checked" : ""}>${esc(label)}</label>`).join("");
    const custom = prefs.deadline.preset === "custom";
    return `<fieldset class="pref-section"><legend>What should your inbox prioritize?</legend>
      <div class="preferences-choices">${options("topic", topics, prefs.topics)}</div>
      <label class="pref-rule">Custom priority<input class="input" type="text" name="priority-rule" maxlength="200" value="${esc(prefs.priorityRule)}" placeholder="e.g. Research feedback, lease renewals"></label>
      ${senders ? `<details class="pref-contacts"${prefs.sender ? " open" : ""}><summary>Always prioritize a contact</summary>
        <label class="pref-contact-picker">Contact<select class="select" name="sender"><option value="">Any sender</option>
          ${senders.map(([category, contacts]) => `<optgroup label="${esc(category)}">${contacts.map(([email, name]) => `<option value="${esc(email)}" ${email === prefs.sender ? "selected" : ""}>${esc(name)}</option>`).join("")}</optgroup>`).join("")}</select></label></details>` : ""}
    </fieldset>
    <fieldset class="pref-section"><legend>Which messages should be flagged for a reply?</legend>
      <div class="preferences-choices">${options("reply", replyTypes, prefs.reply)}</div>
      <label class="pref-rule">Custom reply rule<input class="input" type="text" name="reply-rule" maxlength="200" value="${esc(prefs.replyRule)}" placeholder="e.g. Confirm a delivery date"></label>
    </fieldset>
    <fieldset class="pref-section"><legend>How far ahead should we highlight deadlines?</legend>
      <div class="preferences-choices">${[["24", "24 hours"], ["72", "3 days"], ["168", "7 days"], ["custom", "Custom"]].map(([id, label]) =>
        `<label class="pref-check"><input type="radio" name="deadline-preset" value="${id}" ${prefs.deadline.preset === id ? "checked" : ""}>${label}</label>`).join("")}</div>
      <div class="pref-wheels" ${custom ? "" : "hidden"}>${units.map(([id, label, max]) =>
        `<div class="pref-wheel-column"><span id="deadline-label-${id}">${label}</span><div role="listbox" tabindex="0"
          class="pref-wheel" data-unit="${id}" aria-labelledby="deadline-label-${id}"
          aria-activedescendant="deadline-${id}-${prefs.deadline[id]}">
          ${Array.from({ length: max + 1 }, (_, value) => `<div role="option" id="deadline-${id}-${value}" aria-selected="${value === prefs.deadline[id]}" data-value="${value}">${value}</div>`).join("")}
        </div><input name="${id}" type="hidden" value="${prefs.deadline[id]}"></div>`).join("")}</div>
    </fieldset>`;
  }

  function fromForm(form, previous) {
    const data = new FormData(form);
    const preset = data.get("deadline-preset");
    const value = presets[preset] || Object.fromEntries(units.map(([id]) => [id, Number(data.get(id))]));
    return { topics: data.getAll("topic"), priorityRule: data.get("priority-rule").trim(), reply: data.getAll("reply"),
      replyRule: data.get("reply-rule").trim(), sender: data.get("sender") ?? previous.sender, deadline: { preset, ...value } };
  }

  function installWheel(form) {
    function choose(wheel, index, jump) {
      const values = wheel.children;
      const value = Math.max(0, Math.min(values.length - 1, index));
      const option = values[value];
      const input = form.elements[wheel.dataset.unit];
      values[Number(input.value)]?.setAttribute("aria-selected", "false");
      option.setAttribute("aria-selected", "true");
      wheel.setAttribute("aria-activedescendant", option.id);
      input.value = value;
      if (jump) wheel.scrollTop = value * option.offsetHeight;
    }
    function showWheels() {
      const group = form.querySelector(".pref-wheels");
      group.hidden = form.elements["deadline-preset"].value !== "custom";
      if (group.hidden) return;
      group.querySelectorAll(".pref-wheel").forEach(wheel => choose(wheel, Number(form.elements[wheel.dataset.unit].value), true));
    }
    form.addEventListener("change", event => {
      if (event.target.name === "deadline-preset") showWheels();
    });
    form.querySelectorAll(".pref-wheel").forEach(wheel => {
      wheel.addEventListener("scroll", () => {
        const height = wheel.firstElementChild.offsetHeight;
        if (height) choose(wheel, Math.round(wheel.scrollTop / height), false);
      }, { passive: true });
      wheel.addEventListener("click", event => {
        const option = event.target.closest("[data-value]");
        if (option) choose(wheel, Number(option.dataset.value), true);
      });
      wheel.addEventListener("keydown", event => {
        const position = Number(form.elements[wheel.dataset.unit].value);
        const moves = { ArrowDown: position + 1, ArrowUp: position - 1, PageDown: position + 5,
          PageUp: position - 5, Home: 0, End: wheel.children.length - 1 };
        if (moves[event.key] === undefined) return;
        event.preventDefault();
        choose(wheel, moves[event.key], true);
      });
    });
    showWheels();
  }

  window.ModelOSInboxPreferences = { defaultPrefs, readPrefs, priorityMatch, needsReply, inDeadlineWindow, renderFields, fromForm, installWheel };
})();
