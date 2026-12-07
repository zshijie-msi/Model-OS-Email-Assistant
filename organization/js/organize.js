/* ModelOS Analyze & Organize — working UX prototype.
   Uses fictional emails only. No Gmail access, model calls, or training operations. */
(() => {
  "use strict";

  const embedded = window.parent !== window && new URLSearchParams(location.search).has("workspace");
  if (embedded) document.documentElement.classList.add("organizer-embedded");
  const send = (type, data = {}) => {
    if (embedded) window.parent.postMessage({ channel: "modelos-organizer", type, ...data }, "*");
  };
  const DEFAULT_CATEGORIES = ["Professors", "Teammates", "Recruiters", "Friends & Family", "Organizations", "Automated Emails", "Other"];
  let categories = [...DEFAULT_CATEGORIES];
  const profile = new URLSearchParams(location.search).get("profile") || "bella";
  const profileName = profile === "alex" ? "Alex" : "Bella";
  const storagePrefix = "modelos.email-assistant.v10." + profile + ".";
  const STORAGE_KEY = embedded ? storagePrefix + "mail" : "modelos.email.organize.prototype.v1";
  const ONBOARD_KEY = embedded ? storagePrefix + "analysis" : "modelos.email.organize.setup.v1";
  const DRAFT_KEY = embedded ? storagePrefix + "analysis-draft" : "modelos.email.organize.draft.v1";
  const NEW_MAIL_KEY = storagePrefix + "new-mail";
  const PREFERENCES_KEY = storagePrefix + "preferences";
  const DEMO_TODAY = "2026-11-20";
  const demoNow = Date.parse(DEMO_TODAY + "T09:00:00-05:00");
  const Prefs = window.ModelOSInboxPreferences;
  const readLocal = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  let mailboxScope = "";
  let mailboxes = [];
  let savedDrafts = new Set();
  let sentReplies = new Set();
  let preferencesByScope = readLocal(PREFERENCES_KEY, {});
  let newMailCounts = readLocal(NEW_MAIL_KEY, {});
  const preferences = () => Prefs.readPrefs(preferencesByScope[mailboxScope]);

  function dueSoon(email) {
    if (!embedded) return Boolean(email.deadline);
    return Prefs.inDeadlineWindow(email.deadline, matchingDeadlineTime(email), demoNow, preferences().deadline);
  }
  function matchingDeadlineTime(email) {
    return email.deadlineAt?.startsWith(email.deadline + "T") ? email.deadlineAt : null;
  }
  function readSetup() {
    try { return JSON.parse(localStorage.getItem(ONBOARD_KEY) || "null"); }
    catch { return null; }
  }
  function hasCompletedSetup() {
    try { return readSetup()?.completed === true; }
    catch { return false; }
  }
  function readDraft() {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      return draft && typeof draft === "object" && Array.isArray(draft.labels) ? draft : null;
    } catch { return null; }
  }
  const savedSetup = readSetup();
  const savedDraft = readDraft();
  const startingPreferences = savedDraft || savedSetup;
  const forceSetupPreview = new URLSearchParams(window.location.search).has("setup");
  const mailDetails = {
    m01: { deadline: "2026-11-26", action_needed: true, questions: ["Does Thursday at 2 PM work for you?", "What should Maya know about the revised notes?"] },
    m02: { action_needed: true, reply_needed: true },
    m05: { deadline: "2026-11-20", deadlineAt: "2026-11-20T12:00:00-05:00", action_needed: true, reply_needed: false },
    m06: { action_needed: true, questions: ["What times work for the interview?"] },
    m08: { reply_needed: true }
  };
  const emailGroups = {
    all: { label: "All emails", title: "All emails", matches: () => true },
    high: { label: "High priority", title: "High-priority emails", matches: email => email.priority === "High" },
    reply: { label: "Needs reply", title: "Emails that need a reply", matches: email => email.reply_needed },
    action: { label: "Needs action", title: "Emails that need action", matches: email => email.action_needed },
    deadline: { label: "Deadlines", title: "Upcoming deadlines", matches: dueSoon },
    focus: { label: "Your priorities", title: "Your priorities", matches: email => email.preferencePriority },
    drafts: { label: "Drafts", title: "Saved drafts", matches: email => savedDrafts.has(email.id) }
  };
  const initialEmails = [
    { id: "m01", sender: "Dr. Maya Chen", address: "maya.chen@umich.edu", subject: "Research meeting — Thursday at 2 PM", category: "Professors", priority: "High", date: "Nov 17", reviewed: false, summary: "Confirm the research meeting and bring revised experiment notes.", body: "Hi Bella,\n\nLet's meet on Thursday at 2 PM to discuss the research project. Please bring the revised experiment notes so we can review the next steps together.\n\nBest,\nMaya" },
    { id: "m02", sender: "UX Team", address: "ux-team@modelos.technology", subject: "Review the new email assistant flow", category: "Teammates", priority: "Medium", date: "Nov 16", reviewed: false, summary: "Share feedback on the proposed email assistant screens.", body: "Hi team,\n\nPlease review the updated email assistant flow before our next meeting. In particular, take a look at how people browse emails, check categories, and make corrections.\n\nThanks,\nUX Team" },
    { id: "m03", sender: "Model OS Weekly", address: "updates@modelosai.net", subject: "Your weekly product digest", category: "Automated Emails", priority: "Low", date: "Nov 16", reviewed: false, summary: "A weekly roundup of product updates and research notes.", body: "Hello,\n\nHere is this week's product digest. Explore the latest updates and upcoming community events.\n\nThe Model OS Team" },
    { id: "m04", sender: "Career Center", address: "careercenter@example.edu", subject: "Interview preparation workshop", category: "Organizations", priority: "Medium", date: "Nov 15", reviewed: false, summary: "Invitation to a workshop about preparing for interviews.", sentReply: "Hi Career Center, thanks for sharing this. I registered and look forward to the session. Best, Bella", body: "Hello,\n\nWe're hosting an interview preparation workshop next week. Students are welcome to register and join the session.\n\nBest,\nCareer Center" },
    { id: "m05", sender: "Brooke", address: "brooke@example.com", subject: "Slides for our Friday check-in", category: "Teammates", priority: "High", date: "Nov 15", reviewed: false, summary: "Review the latest slides before Friday's meeting.", body: "Hi Bella,\n\nI shared the latest slides for our Friday check-in. Could you review the navigation section and let me know by noon on Friday if anything should change?\n\nThanks,\nBrooke" },
    { id: "m06", sender: "Alex Morgan", address: "alex.morgan@example.com", subject: "Invitation to a design interview", category: "Recruiters", priority: "High", date: "Nov 14", reviewed: false, summary: "Invitation to schedule an interview next week.", body: "Hello Bella,\n\nThank you for your interest in the design role. We'd like to invite you to a short interview next week. Please let us know your availability.\n\nBest regards,\nAlex" },
    { id: "m07", sender: "Student Services", address: "services@example.edu", subject: "Campus events this month", category: "Organizations", priority: "Low", date: "Nov 13", reviewed: false, summary: "Information about several upcoming campus events.", body: "Hello students,\n\nHere are the upcoming campus events this month. Join us for workshops, lectures, and community activities.\n\nStudent Services" },
    { id: "m08", sender: "Family", address: "family@example.com", subject: "Weekend plans", category: "Friends & Family", priority: "Low", date: "Nov 13", reviewed: false, summary: "A quick check-in about weekend plans.", body: "Hi Bella,\n\nWhat are your plans this weekend? Let's find a time to catch up.\n\nLove,\nFamily" },
    { id: "m09", sender: "Finance Updates", address: "newsletter@example.org", subject: "Monthly market newsletter", category: "Automated Emails", priority: "Low", date: "Nov 12", reviewed: false, summary: "General market news and commentary for the month.", body: "Hello,\n\nThis month's newsletter covers economic news and broad market trends.\n\nFinance Updates" },
    { id: "m10", sender: "Store Updates", address: "sales@example.store", subject: "A seasonal offer for you", category: "Automated Emails", priority: "Low", date: "Nov 12", reviewed: false, summary: "A promotional email about a seasonal sale.", body: "Hello,\n\nOur seasonal offer is available for a limited time. Visit our website to find out more.\n\nStore Updates" },
    { id: "m11", sender: "Community Group", address: "hello@example.community", subject: "Volunteer opportunity this weekend", category: "Organizations", priority: "Medium", date: "Nov 11", reviewed: false, summary: "Details about a local volunteer opportunity.", body: "Hello,\n\nWe're looking for volunteers to help with a community event this weekend. Let us know if you'd like to participate.\n\nCommunity Group" },
    { id: "m12", sender: "Hiring Team", address: "hiring@example.org", subject: "Following up on your application", category: "Recruiters", priority: "Medium", date: "Nov 10", reviewed: false, summary: "A short follow-up about an application.", sentReply: "Dear Hiring Team, thank you for the update. I appreciate your consideration and look forward to hearing from you. Best regards, Bella", body: "Hi Bella,\n\nWe're following up on your application. We will share next steps with you shortly.\n\nBest,\nHiring Team" }
  ];

  const { initial: moreEmails, newMail } = window.ModelOSSampleThreads;
  if (embedded) initialEmails.push(...moreEmails);
  const secondarySamples = [
    { id: "a01", date: "Nov 19", sender: "Jordan Lee", address: "jordan@example.com", category: "Teammates", priority: "High",
      subject: "Feedback on the workshop outline", summary: "Jordan asks for comments on the workshop outline.",
      body: "Hi, could you review the workshop outline and flag anything we should simplify? Thanks, Jordan", reply_needed: true, deadline: "2026-11-23" },
    { id: "a02", date: "Nov 18", sender: "Mina", address: "mina@example.com", category: "Friends & Family", priority: "Medium",
      subject: "Dinner this weekend?", summary: "Mina wants to know if Saturday dinner works.",
      body: "Hey! Are you free for dinner on Saturday?", reply_needed: true },
    { id: "a03", date: "Nov 17", sender: "Dr. Priya Rao", address: "prao@example.edu", category: "Professors", priority: "Medium",
      subject: "Reading notes for next week", summary: "Dr. Rao shared notes for the next discussion.",
      body: "Hello, I’ve attached the reading notes for next week’s discussion. Best, Priya",
      sentReply: "Dear Dr. Rao, thank you for sending the notes. I’ll review them before we meet." },
    { id: "a04", date: "Nov 16", sender: "Design Club", address: "events@example.org", category: "Organizations", priority: "Low",
      subject: "November events roundup", summary: "The club shared this month’s talks and workshops.",
      body: "Here are the talks and workshops coming up this month. See you there!" },
    { id: "a05", date: "Nov 15", sender: "Morgan Kim", address: "morgan@example.com", category: "Recruiters", priority: "High",
      subject: "Interview availability next week", summary: "Morgan asks for interview availability next week.",
      body: "Thanks for applying. We’d like to schedule a short call next week. Could you send a few times that work for you?",
      reply_needed: true, deadline: "2026-11-24" },
    { id: "a06", date: "Nov 12", sender: "Sam Rivera", address: "sam@example.com", category: "Teammates", priority: "Low",
      subject: "Shared project files", summary: "Sam shared a link to the latest project files.",
      body: "I put the current files in our shared folder. Let me know if you need an older version.",
      sentReply: "Hi Sam, thanks for sharing!" },
  ];
  function mailSource() {
    if (!embedded) return initialEmails;
    return mailboxes.flatMap(account => {
      const samples = account.primarySamples ? initialEmails : secondarySamples;
      const incoming = newMail.slice(0, newMailCounts[account.id] || 0);
      return [...samples, ...incoming].map(item => ({
        ...item, ...mailDetails[item.id], id: account.id + ":" + item.id, sampleId: item.id,
        body: item.body?.replace(/\bBella\b/g, profileName),
        sentReply: item.sentReply?.replace(/\bBella\b/g, profileName),
        mailbox: { id: account.id, address: account.address, provider: account.provider, profileName },
      }));
    });
  }
  function scopedMail() {
    if (!embedded) return emails;
    const connected = new Set(mailboxes.filter(account => account.connected).map(account => account.id));
    return emails.filter(email => connected.has(email.mailbox.id) &&
      (mailboxScope === "all" || email.mailbox.id === mailboxScope));
  }

  const ui = {
    screen: forceSetupPreview || !hasCompletedSetup() ? "setup" : "overview",
    setupRange: ["7", "30", "90", "custom"].includes(startingPreferences?.range) ? startingPreferences.range : "30",
    setupStart: startingPreferences?.start || "2026-11-01",
    setupEnd: startingPreferences?.end || "2026-11-18",
    setupLabels: new Set(Array.isArray(startingPreferences?.labels) ? startingPreferences.labels : DEFAULT_CATEGORIES),
    setupError: "",
    setupProgress: 0,
    overviewGroup: embedded ? "focus" : "high",
    preferencesOpen: false,
    setupPrefs: null,
    listGroup: "all",
    category: "All",
    sortBy: "date-newest",
    priority: "All",
    review: "All",
    query: "",
    selectingEmails: false,
    selected: new Set(),
    detailId: null,
    detailCategory: "",
    detailNotice: "",
    returnCategory: "All",
    datasetModal: false,
    bulkModal: false,
    bulkCategory: "Teammates",
    labelsModal: false,
    resetModal: false,
    renamingLabel: null,
    mergingLabel: null,
    newLabelDraft: "",
    renameDraft: "",
    undoState: null,
    chatDraft: "",
    chat: [{ role: "assistant", text: "Your sample inbox is ready. Ask about priorities, action items, deadlines, or categories." }]
  };

  const main = document.getElementById("main-content");
  const modalRoot = document.getElementById("modal-root");
  const toast = document.getElementById("toast");
  let toastTimer;
  let analysisTimer;
  let analysisFinishTimer;

  const esc = (input) => String(input ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const icons = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4.1-4.1"/>',
    arrowLeft: '<path d="m15 18-6-6 6-6"/><path d="M9 12h12"/>',
    arrowRight: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
    inbox: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 14h5l2 3h4l2-3h5"/>',
    tag: '<path d="M20 13l-7 7-10-10V3h7l10 10Z"/><circle cx="7.5" cy="7.5" r="1"/>',
    edit: '<path d="m4 20 4.4-1 11-11-3.4-3.4-11 11L4 20Z"/><path d="m14 6 4 4"/>',
    x: '<path d="M5 5l14 14M19 5 5 19"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14 5l2-2"/><path d="M20 20v-4h-4"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5m-18 5 9 5 9-5"/>'
  };
  function icon(name, size = 17) { return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.info}</svg>`; }

  // Fictional sent messages for demonstrating automatic style profiles; no live AI.
  const standaloneSent = [
    { id: "m01", subject: "Research meeting — revised notes", text: "Dear Professor Chen, thank you for arranging our research meeting. I will bring the revised experiment notes. Kind regards, Bella" },
    { id: "m01", subject: "Research meeting — availability", text: "Dear Professor Chen, thank you for the meeting details. I will follow up if my availability changes. Kind regards, Bella" },
    { id: "m02", text: "Hi team, thanks for the update. I will review the file. Best, Bella" },
    { id: "m05", text: "Hi Brooke, thanks for sharing. I will send feedback tomorrow. Best, Bella" },
    { id: "m08", subject: "Weekend plans — Saturday afternoon", text: "Hey! How about catching up on Saturday afternoon? Love, Bella" },
    { id: "m08", subject: "Weekend plans — checking in", text: "Hey! I would love to catch up this weekend. Let me know what works for you. Love, Bella" },
    { id: "m06", text: "Dear Alex, thank you for considering my application. Best regards, Bella" },
    { id: "m12", text: "Dear Hiring Team, thank you for the update. Best regards, Bella" }
  ];
  function writingProfile(label, config) {
    const scoped = inRange(config);
    const examples = embedded
      ? scoped.filter(email => email.suggestedCategory === label && email.sentReply).map(email => ({ text: email.sentReply }))
      : standaloneSent.filter(sent => scoped.some(e => e.id === sent.id && e.suggestedCategory === label));
    if (!examples.length || label === "Other") return { tone: "Professional and concise", count: 0, description: "Default style" };
    const formal = examples.filter(e => /^Dear /i.test(e.text)).length;
    const warm = examples.filter(e => /^Hey[! ]/i.test(e.text)).length;
    const tone = formal > examples.length / 2 ? "Formal" : warm > examples.length / 2 ? "Friendly and warm" : "Professional and concise";
    return { tone, count: examples.length, description: tone };
  }
  function sampleMail(email) {
    const e = { deadline: "", deadline_ambiguous: false, action_needed: false, ...email, ...mailDetails[email.sampleId || email.id] }; return { ...e, reply_needed: e.reply_needed ?? e.action_needed, purpose: ({m01:"Meeting confirmation",m02:"Request for feedback",m03:"Newsletter",m04:"Event invitation",m05:"Document review",m06:"Interview invitation",m07:"Announcement",m08:"Personal check-in",m09:"Newsletter",m10:"Promotion",m11:"Volunteer invitation",m12:"Application update"})[e.sampleId || e.id] || "Other" };
  }

  function loadEmails(source = mailSource()) {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (stored && !Array.isArray(stored) && Array.isArray(stored.labels)) {
        const labels = stored.labels.filter(x => typeof x === "string" && x.trim().length > 0 && x.trim().length <= 24).map(x => x.trim());
        if (labels.length && labels.length <= 20 && new Set(labels.map(x => x.toLowerCase())).size === labels.length) categories = labels;
      }
      const savedEmails = Array.isArray(stored) ? stored : stored?.emails;
      if (!Array.isArray(savedEmails)) return source.map(sampleMail);
      const changes = new Map(savedEmails.filter(x => x && typeof x.id === "string" && categories.includes(x.category)).map(x => [x.id, x]));
      return source.map(e => {
        const saved = changes.get(e.id);
        const category = saved?.category || e.category;
        const suggestedCategory = typeof saved?.suggestedCategory === "string" ? saved.suggestedCategory : e.category;
        const reviewStatus = ["pending", "confirmed", "corrected", "flagged"].includes(saved?.reviewStatus)
          ? saved.reviewStatus : saved?.reviewed === true ? (category === suggestedCategory ? "confirmed" : "corrected") : "pending";
        const reviewed = reviewStatus === "confirmed" || reviewStatus === "corrected";
        return { ...sampleMail(e), ...saved?.triage, category, suggestedCategory, reviewStatus, reviewed,
          includeInDataset: reviewed && saved?.includeInDataset !== false,
          history: Array.isArray(saved?.history) ? saved.history.slice(-20) : [] };
      });
    } catch { return source.map(sampleMail); }
  }
  let analyzed = hasCompletedSetup();
  function materializeMail() {
    const previous = new Map((emails || []).map(email => [email.id, email]));
    return loadEmails().map(email => ({ ...email, ...previous.get(email.id),
      suggestedCategory: previous.get(email.id)?.suggestedCategory || email.suggestedCategory || email.category,
      reviewStatus: previous.get(email.id)?.reviewStatus || email.reviewStatus || "pending",
      includeInDataset: (previous.get(email.id)?.includeInDataset ?? email.includeInDataset) === true,
      history: previous.get(email.id)?.history || email.history || [],
    }));
  }
  let emails;
  emails = materializeMail();
  if (!categories.includes("Other")) categories.push("Other");
  ui.setupLabels = new Set([...ui.setupLabels].filter(label => categories.includes(label)));
  let activeConfig = {
    range: ["7", "30", "90", "custom"].includes(savedSetup?.range) ? savedSetup.range : "30",
    start: savedSetup?.start || "2026-11-01",
    end: savedSetup?.end || "2026-11-18",
    labels: new Set((Array.isArray(savedSetup?.labels) ? savedSetup.labels : DEFAULT_CATEGORIES).filter(label => categories.includes(label)))
  };
  activeConfig.labels.add("Other");
  ui.setupLabels.add("Other");
  function configuredLabels(config = activeConfig) { return categories.filter(c => config.labels.has(c)); }
  function dateRange(config) {
    if (config.range === "custom") return [config.start, config.end];
    const end = new Date(`${DEMO_TODAY}T12:00:00Z`);
    const start = new Date(end);
    start.setUTCDate(end.getUTCDate() - (Number(config.range) - 1));
    return [start.toISOString().slice(0, 10), DEMO_TODAY];
  }
  function inRange(config) {
    const [start, end] = dateRange(config);
    return scopedMail().filter(e => {
      const iso = `2026-11-${e.date.split(" ")[1].padStart(2, "0")}`;
      return iso >= start && iso <= end;
    });
  }
  function draftConfig() { return { range: ui.setupRange, start: ui.setupStart, end: ui.setupEnd, labels: ui.setupLabels }; }
  function settingsChanged() {
    if (!hasCompletedSetup()) return false;
    if (ui.setupRange !== activeConfig.range) return true;
    if (ui.setupRange === "custom" && (ui.setupStart !== activeConfig.start || ui.setupEnd !== activeConfig.end)) return true;
    return ui.setupLabels.size !== activeConfig.labels.size || [...ui.setupLabels].some(label => !activeConfig.labels.has(label));
  }
  function saveDraft() {
    if (hasCompletedSetup() && !settingsChanged()) { clearDraft(); return true; }
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ range: ui.setupRange, start: ui.setupStart, end: ui.setupEnd, labels: [...ui.setupLabels] }));
      return true;
    } catch { showToast("Your draft settings could not be saved. Please keep this tab open."); return false; }
  }
  function clearDraft() {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* Browser storage may be unavailable. */ }
  }
  function analyzedEmails(config = activeConfig) {
    const prefs = preferences();
    const customPriority = prefs.topics.length > 0 || prefs.priorityRule !== "" || prefs.sender !== "";
    return inRange(config).map(e => {
      const needsFallback = !config.labels.has(e.category);
      const matchedPriority = embedded && Prefs.priorityMatch(e, prefs);
      const priority = matchedPriority && !e.priorityOverride ? "High" : e.priority;
      const preferencePriority = customPriority && !e.priorityOverride ? matchedPriority : priority === "High";
      const needsReply = embedded ? Prefs.needsReply(e, prefs, sentReplies.has(e.id)) : e.reply_needed;
      return { ...e, priority, preferencePriority, reply_needed: needsReply,
        writingProfile: writingProfile(needsFallback ? "Other" : e.category, config), category: needsFallback ? "Other" : e.category,
        reviewed: needsFallback ? false : e.reviewed,
        reviewStatus: needsFallback ? "pending" : e.reviewStatus,
        includeInDataset: needsFallback ? false : e.includeInDataset };
    });
  }
  function saveActiveSetup() {
    try { localStorage.setItem(ONBOARD_KEY, JSON.stringify({ completed: true, range: activeConfig.range, start: activeConfig.start, end: activeConfig.end, labels: [...activeConfig.labels] })); return true; }
    catch { showToast("Your analysis settings could not be saved in this browser."); return false; }
  }

  function syncInbox() {
    const ready = analyzed && Boolean(mailboxScope);
    send("inbox", { scope: mailboxScope, ready, rows: ready ? analyzedEmails() : [], categories: configuredLabels(), demoToday: DEMO_TODAY });
  }
  function persist() {
    syncInbox();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ labels: categories, emails: emails.map(e => ({ id: e.id,
        category: e.category, suggestedCategory: e.suggestedCategory, reviewed: e.reviewed,
        reviewStatus: e.reviewStatus, includeInDataset: e.includeInDataset, history: e.history,
        triage: { priority: e.priority, priorityOverride: e.priorityOverride, deadline: e.deadline, deadline_ambiguous: e.deadline_ambiguous, action_needed: e.action_needed, reply_needed: e.reply_needed, replyOverride: e.replyOverride } })) }));
      return true;
    } catch { showToast("Unable to save changes in this browser."); return false; }
  }
  function snapshot() { return { labels: [...categories], emails: emails.map(e => ({ ...e, history: e.history.map(h => ({ ...h })) })), setupLabels: [...ui.setupLabels], activeLabels: [...activeConfig.labels], view: { screen: ui.screen, detailId: ui.detailId, detailCategory: ui.detailCategory, returnCategory: ui.returnCategory } }; }
  function showToast(message, canUndo = false) {
    clearTimeout(toastTimer);
    toast.innerHTML = `<span>${esc(message)}</span>${canUndo ? '<button type="button" data-action="undo-change" class="toast-undo">Undo</button>' : ""}`;
    toast.classList.add("show");
    toastTimer = setTimeout(() => toast.classList.remove("show"), canUndo ? 8500 : 3200);
  }
  function recordChange(before, message) { ui.undoState = before; persist(); render(); showToast(message, true); }
  function countFor(category) { return analyzedEmails().filter(e => e.category === category).length; }
  function reviewedCount() { return analyzedEmails().filter(e => e.reviewed).length; }
  function heading(title, description, label = "AI EMAIL ASSISTANT · WORKSPACE") {
    return `<div class="page-heading"><div><span class="eyebrow-text">${esc(label)}</span><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="heading-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="open-setup">${icon("layers",14)} Analysis setup</button>${embedded ? '<button type="button" class="btn btn-ghost btn-sm" data-action="open-preferences">Preferences</button>' : '<span class="badge badge-neutral">Sample inbox</span>'}<button type="button" class="btn btn-ghost btn-sm" data-action="reset-demo">${icon("refresh",14)} ${embedded ? "Restart demo" : "Start over"}</button></div></div>`;
  }
  function tabs(active) {
    return `<nav class="segmented-tabs" aria-label="Workspace pages"><button type="button" class="segment" data-action="go-overview" ${active === "overview" ? 'aria-current="page"' : ""}>Dashboard</button><button type="button" class="segment" data-action="go-list" ${active === "list" ? 'aria-current="page"' : ""}>All Emails</button></nav>`;
  }
  function rangeName(config = draftConfig()) {
    return config.range === "custom" ? `${config.start || "Start date"} – ${config.end || "End date"}` : `Past ${config.range} days`;
  }
  function renderSetup() {
    const allowedLabels = categories.filter(c => ui.setupLabels.has(c));
    const total = scopedMail().length;
    const sampleCount = inRange(draftConfig()).length;
    const scopeName = !embedded ? "Sample email inbox" : mailboxScope === "all" ? "All accounts"
      : mailboxes.find(account => account.id === mailboxScope)?.address || "Sample inbox";
    const returning = hasCompletedSetup();
    const pending = settingsChanged();
    return `<div class="setup-page">
      <div class="page-heading setup-heading"><div><span class="eyebrow-text">AI EMAIL ASSISTANT · ${returning ? "ANALYSIS SETTINGS" : "FIRST-TIME SETUP"}</span><h1>${returning ? "Update your email analysis" : "Set up your email analysis"}</h1><p>Choose the email history to import. The default model will suggest relationship labels and analyze writing patterns.</p></div></div>
      ${returning ? `<div class="setup-context" role="status"><strong>${pending ? "Settings not yet applied" : "Current analysis is ready"}</strong><span>${pending ? "Your choices are saved as a draft. Run the sample analysis to update your dashboard; the current results remain unchanged until then." : "You can change the time range here. Your existing results stay unchanged until you run the analysis again."}</span><button type="button" class="text-link setup-discard" data-action="discard-draft" ${pending ? "" : "hidden"}>Discard draft</button></div>` : readDraft() ? `<div class="setup-context" role="status"><strong>Continue your setup</strong><span>Your previous choices were restored. Run the sample analysis when you are ready.</span></div>` : ""}
      ${steps(0)}<div class="setup-grid">
        <div class="setup-primary">
          <section class="panel setup-panel"><div class="setup-section-head"><span class="setup-section-no">01</span><div><h2>Email source</h2><p>These messages are ready for a sample analysis.</p></div></div>
            <div class="source-card"><div class="source-icon">${icon("inbox", 21)}</div><div class="source-copy"><strong>${esc(scopeName)}</strong><span>${total} fictional emails · November 2026</span></div><span class="source-ready">${icon("check", 14)} Ready</span></div>

          </section>
          <section class="panel setup-panel"><div class="setup-section-head"><span class="setup-section-no">02</span><div><h2>Choose a time range</h2><p>How far back should the assistant look?</p></div></div>
            <div class="range-options" role="radiogroup" aria-label="Email analysis time range">${[["7", "Past 7 days"], ["30", "Past 30 days"], ["90", "Past 90 days"], ["custom", "Custom range"]].map(([value, name]) => `<label class="range-option ${ui.setupRange === value ? "selected" : ""}"><input type="radio" name="setup-range" value="${value}" ${ui.setupRange === value ? "checked" : ""}/><span>${esc(name)}</span><span class="range-radio-indicator" aria-hidden="true"></span></label>`).join("")}</div>
            ${ui.setupRange === "custom" ? `<div class="custom-dates"><label>From<input class="input" id="setup-start" type="date" value="${esc(ui.setupStart)}" max="2026-11-20" /></label><label>To<input class="input" id="setup-end" type="date" value="${esc(ui.setupEnd)}" max="2026-11-20" /></label></div>` : ""}
            <p class="setup-helper">Time ranges use November 20, 2026 as the demo's reference date. Only emails within your selected range will appear in the results.</p>
          </section>

        </div>
        <aside class="setup-aside"><section class="panel setup-summary"><span class="eyebrow-text">YOUR ANALYSIS PLAN</span><h2>Ready to organize</h2><p class="setup-summary-intro">Review these settings before you begin.</p>
          <div class="setup-summary-list"><div><span>Inbox</span><strong>${total} sample emails available</strong></div><div><span>Time range</span><strong id="range-summary">${esc(rangeName())}</strong></div><div><span>Emails in range</span><strong id="count-summary">${sampleCount} of ${total}</strong></div><div><span>Model</span><strong>Default model</strong></div></div>
          <p class="setup-zero-note" id="setup-zero-note" ${sampleCount ? "hidden" : ""}>No sample emails match these dates. You can still preview the empty-result state, or change the time range.</p>

          <p id="setup-error" class="setup-error" role="alert" ${ui.setupError ? "" : "hidden"}>${esc(ui.setupError)}</p>
          <button class="btn btn-primary setup-start" type="button" data-action="start-analysis">${returning ? "Run sample analysis again" : "Start sample analysis"}</button>
          ${hasCompletedSetup() ? `<button class="setup-return" type="button" data-action="go-overview">Return to current dashboard</button>` : ""}
        </section></aside>
      </div>
    </div>`;
  }
  function updateDraftSummary() {
    const range = document.getElementById("range-summary");
    if (range) range.textContent = rangeName();
    const count = document.getElementById("count-summary");
    const sampleCount = inRange(draftConfig()).length;
    if (count) count.textContent = `${sampleCount} of ${scopedMail().length}`;
    const zero = document.getElementById("setup-zero-note");
    if (zero) zero.hidden = sampleCount !== 0;
    if (ui.setupError) { ui.setupError = ""; const error = document.getElementById("setup-error"); if (error) error.hidden = true; }
    const context = document.querySelector(".setup-context");
    if (context && hasCompletedSetup()) {
      const changed = settingsChanged();
      context.querySelector("strong").textContent = changed ? "Settings not yet applied" : "Current analysis is ready";
      context.querySelector("span").textContent = changed ? "Your choices are saved as a draft. Run the sample analysis to update your dashboard; the current results remain unchanged until then." : "You can change the time range here. Your existing results stay unchanged until you run the analysis again.";
      const discard = context.querySelector(".setup-discard");
      if (discard) discard.hidden = !changed;
    }
  }
  const analysisPhases = ["Importing email history", "Identifying contacts and relationships", "Analyzing priorities, deadlines and action items", "Analyzing writing patterns and preparing labels"];
  function renderAnalyzing() {
    const ready = ui.setupProgress >= 100;
    const step = Math.min(3, Math.floor(ui.setupProgress / 25));
    const sampleCount = inRange(draftConfig()).length;
    return `<div class="setup-page"><div class="page-heading setup-heading"><div><span class="eyebrow-text">AI EMAIL ASSISTANT · SAMPLE ANALYSIS</span><h1>${ready ? "Your overview is ready" : "Analyzing your emails"}</h1><p>${ready ? "Preparing your suggested labels..." : "The default model would analyze your email history and communication habits."}</p></div><span class="badge badge-neutral">Demo progress</span></div>
      ${steps(1)}<div class="run-layout"><section class="panel run-panel"><div class="run-illustration ${ready ? "run-done" : ""}"><span class="run-orbit run-orbit-one"></span><span class="run-orbit run-orbit-two"></span><span class="run-center-icon">${icon(ready ? "check" : "layers", 30)}</span></div><span class="eyebrow-text">${ready ? "PREVIEW COMPLETE" : "SIMULATED ANALYSIS"}</span><h2>${ready ? `${sampleCount} sample email${sampleCount === 1 ? "" : "s"} in this analysis` : analysisPhases[step]}</h2><p class="run-description">${ready ? sampleCount ? "Your suggested relationship labels and writing profiles are ready." : "There are no sample emails in this period. You can adjust your settings from the overview." : "We're demonstrating what the analysis experience could look like. No real emails or models are being processed."}</p>
        <div class="run-progress-head"><span>${ready ? "Complete" : "Analyzing email history"}</span><strong id="run-progress-text">${ui.setupProgress}%</strong></div><div class="run-meter" role="progressbar" aria-label="Demo analysis progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${ui.setupProgress}" id="run-progress-meter"><div id="run-progress-fill" class="run-meter-fill" style="width:${ui.setupProgress}%"></div></div>
        <div class="run-phase-list">${analysisPhases.map((p, i) => `<div class="run-phase ${ready || i < step ? "phase-done" : i === step ? "phase-current" : ""}" data-phase="${i}"><span class="run-phase-icon">${ready || i < step ? icon("check", 14) : String(i + 1)}</span><span>${p}</span></div>`).join("")}</div>
        ${ready ? "" : `<div class="run-actions"><button type="button" class="btn btn-secondary" data-action="cancel-analysis">Back to setup</button></div>`}
      </section><aside class="run-side"><div class="panel setup-summary"><span class="eyebrow-text">CURRENT SETTINGS</span><div class="setup-summary-list"><div><span>Source</span><strong>Sample inbox</strong></div><div><span>Time range</span><strong>${esc(rangeName())}</strong></div><div><span>Emails in range</span><strong>${sampleCount} of ${scopedMail().length}</strong></div><div><span>Model</span><strong>Default model</strong></div></div><p class="setup-helper">The default model is already available. This demo simulates contact and writing-pattern analysis using fictional messages; no model is trained or connected.</p></div></aside></div>
    </div>`;
  }
  function renderSuggestedLabels() {
    const config = draftConfig();
    const scoped = inRange(config);
    return `<div class="setup-page">
      <div class="page-heading setup-heading"><div><span class="eyebrow-text">AI EMAIL ASSISTANT · ANALYSIS COMPLETE</span><h1>Review suggested labels</h1><p>We found these groups in your sample email history. Review the suggested labels for your inbox.</p></div><span class="badge badge-neutral">Sample inbox</span></div>
      ${steps(2)}<div class="setup-grid"><div class="setup-primary"><section class="panel setup-panel">
        <div class="setup-section-head setup-section-head-with-action"><span class="setup-section-no">01</span><div><h2>Suggested relationship labels</h2><p>Based on who you communicate with.</p></div><button type="button" class="text-link" data-action="manage-labels">Manage labels</button></div>
        <div class="label-manager-list">${configuredLabels(config).map(label => {
          const n = scoped.filter(e => e.category === label).length;
          const profile = writingProfile(label, config);
          return `<div class="label-manager-row"><span class="label-manager-name">${categoryTag(label)}</span><span class="label-manager-count">${n} email${n === 1 ? "" : "s"}</span><span class="label-manager-count">${profile.count ? esc(profile.description) : "Default style"}</span></div>`;
        }).join("")}</div>
        <p class="setup-helper">Accept the suggestions now or rename and add labels. You can always adjust individual emails later.</p>
      </section></div><aside class="setup-aside"><section class="panel setup-summary">
        <span class="eyebrow-text">ANALYSIS RESULTS</span><h2>${embedded && !analyzed ? "Labels are ready" : "Your workspace is ready"}</h2>
        <div class="setup-summary-list"><div><span>Emails analyzed</span><strong>${scoped.length}</strong></div><div><span>Suggested labels</span><strong>${configuredLabels(config).length}</strong></div><div><span>Model</span><strong>Default model</strong></div></div>
        <button class="btn btn-primary setup-start" type="button" data-action="accept-labels">${embedded && !analyzed ? "Continue to preferences" : "Continue to workspace"}</button>
        <button class="setup-return" type="button" data-action="open-setup">Back to analysis settings</button>
      </section></aside></div>
    </div>`;
  }
  function stopAnalysis() { clearInterval(analysisTimer); clearTimeout(analysisFinishTimer); }
  function completeAnalysis() {
    activeConfig = { range: ui.setupRange, start: ui.setupStart, end: ui.setupEnd, labels: new Set(ui.setupLabels) };
    activeConfig.labels.add("Other");
    resetListFilters();
    exitSelectionMode();
    ui.chat = [{ role: "assistant", text: `${inRange(activeConfig).length} sample emails are in your selected range. Ask about priorities, action items, deadlines, or categories.` }];
    analyzed = true;
    if (saveActiveSetup()) clearDraft();
    ui.setupError = "";
    persist();
  }
  function goOverview() { stopAnalysis(); ui.screen = "overview"; exitSelectionMode(); render(); window.scrollTo({ top: 0, behavior: "instant" }); }
  function startAnalysis() {
    ui.setupError = "";
    if (ui.setupRange === "custom" && (!/^\d{4}-\d{2}-\d{2}$/.test(ui.setupStart) || !/^\d{4}-\d{2}-\d{2}$/.test(ui.setupEnd) || ui.setupStart > ui.setupEnd || ui.setupEnd > DEMO_TODAY)) {
      ui.setupError = "Check your dates: the start must be on or before the end, and neither date can be after November 20, 2026.";
      render(); document.getElementById("setup-error")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return;
    }
    saveDraft();
    stopAnalysis(); ui.setupProgress = 0; ui.screen = "analyzing"; render(); window.scrollTo({ top: 0, behavior: "instant" });
    analysisTimer = setInterval(() => {
      ui.setupProgress = Math.min(100, ui.setupProgress + 2);
      const fill = document.getElementById("run-progress-fill"); if (fill) fill.style.width = `${ui.setupProgress}%`;
      const meter = document.getElementById("run-progress-meter"); if (meter) meter.setAttribute("aria-valuenow", String(ui.setupProgress));
      const text = document.getElementById("run-progress-text"); if (text) text.textContent = `${ui.setupProgress}%`;
      const stage = Math.min(3, Math.floor(ui.setupProgress / 25));
      const heading = document.querySelector(".run-panel h2"); if (heading) heading.textContent = analysisPhases[stage];
      document.querySelectorAll(".run-phase").forEach((element, i) => {
        element.classList.toggle("phase-done", i < stage);
        element.classList.toggle("phase-current", i === stage);
        element.querySelector(".run-phase-icon").innerHTML = i < stage ? icon("check", 14) : String(i + 1);
      });
      if (ui.setupProgress === 100) {
        clearInterval(analysisTimer); render();
        analysisFinishTimer = setTimeout(() => { if (ui.screen === "analyzing") { ui.setupLabels = new Set([...inRange(draftConfig()).map(e => e.category), ...(hasCompletedSetup() ? activeConfig.labels : []), "Other"]); ui.screen = "suggestedLabels"; render(); window.scrollTo(0,0); } }, 650);
      }
    }, 95);
  }
  function categoryTag(category) { return `<span class="email-tag label-color" data-label="${esc(category)}">${esc(category)}</span>`; }
  function priorityTag(p) { return `<span class="priority-tag" data-priority="${esc(p.toLowerCase())}"><i></i>${esc(p)}</span>`; }
  function dateText(iso) { return iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-US", {month:"short",day:"numeric"}) : "—"; }
  function steps(n) {
    const stages = embedded && !analyzed ? ["Import", "Analyze", "Review labels", "Preferences"] : ["Import", "Analyze", "Review labels"];
    return `<div class="onboard-steps" aria-label="Setup progress">${stages.map((label, i) =>
      `<span class="${i === n ? "current" : i < n ? "complete" : ""}" ${i === n ? 'aria-current="step"' : ""}><i>${i < n ? icon("check", 13) : i + 1}</i>${label}</span>`).join("")}</div>`;
  }
  function deadlineText(email) {
    const at = matchingDeadlineTime(email);
    if (!at) return dateText(email.deadline);
    return new Date(at).toLocaleString("en-US", { timeZone: "America/Detroit", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function mailboxName(email) {
    return mailboxScope === "all" ? " · " + email.mailbox.address : "";
  }
  function emailSnippet(email) {
    return email.summary ? `<span class="email-preview-snippet" title="${esc(email.summary)}">${esc(email.summary)}</span>` : "";
  }
  function previewEmail(email) {
    const meta = ui.overviewGroup === "deadline" ? `Due ${deadlineText(email)}` : email.date;
    return `<button type="button" class="recent-email" data-action="open-email" data-id="${esc(email.id)}"><span style="min-width:0"><strong class="email-name">${esc(email.sender)}</strong><span class="email-subject">${esc(email.subject)}</span>${embedded ? emailSnippet(email) : ""}<span class="email-meta">${esc(meta + mailboxName(email))}${email.reply_needed ? " · Needs reply" : ""}</span></span><span class="preview-tags">${priorityTag(email.priority)}${categoryTag(email.category)}</span></button>`;
  }
  function renderOverviewPreview(scoped) {
    const group = emailGroups[ui.overviewGroup];
    const prefs = preferences();
    const senderRank = email => email.address === prefs.sender ? 0 : 1;
    const matches = scoped.filter(group.matches).sort((a, b) => {
      if (ui.overviewGroup === "deadline") return (matchingDeadlineTime(a) || a.deadline).localeCompare(matchingDeadlineTime(b) || b.deadline);
      return senderRank(a) - senderRank(b) || Number(dueSoon(b)) - Number(dueSoon(a)) ||
        priorityRank[a.priority] - priorityRank[b.priority];
    });
    return `<div class="panel-top metric-preview-head">
        <h2 class="panel-title" id="metric-preview-title">${group.title}</h2>
        ${matches.length ? `<button type="button" class="text-link" data-action="review-metric-emails">View ${matches.length} email${matches.length === 1 ? "" : "s"} in All Emails</button>` : ""}
      </div>
      ${matches.length ? matches.slice(0, 3).map(previewEmail).join("") : '<p class="metric-preview-empty">No matching emails in this period.</p>'}`;
  }
  function renderChat() {
    const suggestions = embedded
      ? ["Which categories need more training examples?", "Which replies should I handle first?", "Which recurring emails can I skip replying to?",
        "Which email has the earliest deadline?", "Draft a reply to the first one"]
      : ["Which emails are most urgent?", "Which emails need action?", "Which email has the earliest deadline?", "Who do I communicate with most?", "Draft a reply to the first one"];
    return `<section class="panel assistant-card" aria-label="Ask about this analysis">
      <div class="panel-top"><div><div class="panel-title">Ask your assistant</div></div></div>
      <div id="assistant-chatlog" class="assistant-chatlog" role="log" aria-label="Sample assistant conversation">${ui.chat.map(m => `<div class="assistant-message" data-role="${m.role}">${esc(m.text)}${m.links?.length ? `<ul class="assistant-threads">${m.links.map(link =>
        `<li><button class="text-link" type="button" data-action="open-email" data-id="${esc(link.id)}">${esc(link.title)}</button>${link.reason ? `<span>${esc(link.reason)}</span>` : ""}</li>`).join("")}</ul>` : ""}</div>`).join("")}</div>
      <div class="assistant-suggestions">${suggestions.map(p => `<button type="button" class="assistant-chip" data-action="chat-suggestion" data-prompt="${esc(p)}">${esc(p)}</button>`).join("")}</div>
      <form id="assistant-form" class="assistant-form"><input id="assistant-input" class="input" type="text" autocomplete="off" maxlength="250" aria-label="Ask about your sample emails" placeholder="Ask about your emails..." value="${esc(ui.chatDraft)}" /><button type="submit" class="btn btn-primary assistant-send" aria-label="Send message">${icon("arrowRight",16)}</button></form>
    </section>`;
  }
  function hasSentReply(email) {
    return Boolean(email.sentReply?.trim() || sentReplies.has(email.id));
  }

  function pendingReplies(scoped) {
    return scoped.filter(email => email.reply_needed && !hasSentReply(email));
  }

  function assistantLinks(rows, reason) {
    return rows.map(email => ({ id: email.id, title: email.subject,
      reason: (reason?.(email) || email.sender) + mailboxName(email) }));
  }

  function replyOrder(scoped) {
    const deadlineOrder = email => {
      if (!email.deadline) return Infinity;
      return Date.parse(matchingDeadlineTime(email) || email.deadline + "T23:59:59-05:00");
    };
    return pendingReplies(scoped).sort((a, b) =>
      Number(dueSoon(b)) - Number(dueSoon(a))
      || priorityRank[a.priority] - priorityRank[b.priority]
      || deadlineOrder(a) - deadlineOrder(b)
      || a.id.localeCompare(b.id));
  }

  function replyReason(email) {
    const detail = email.questions?.[0] || email.summary;
    if (email.deadline && !email.deadline_ambiguous) return "Due " + deadlineText(email) + " · " + detail;
    return (email.priority === "High" ? "High priority · " : "") + detail;
  }

  function recurringNotices(scoped) {
    const series = new Map();
    scoped.forEach(email => {
      if (email.category !== "Automated Emails" || email.reply_needed || email.action_needed || email.deadline || hasSentReply(email)) return;
      const subject = email.subject.toLowerCase().replace(/\s+[—–]\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2}$/i, "").trim();
      const key = JSON.stringify([email.mailbox?.id, email.address || email.sender, subject]);
      const group = series.get(key) || [];
      group.push(email);
      series.set(key, group);
    });
    return [...series.values()].filter(group => group.length > 1).sort((a, b) => b.length - a.length);
  }

  function answerSampleQuestion(message) {
    const q = message.toLowerCase();
    const scoped = analyzedEmails();
    const high = scoped.filter(emailGroups.high.matches);
    const action = scoped.filter(emailGroups.action.matches);
    const deadlines = scoped.filter(emailGroups.deadline.matches);
    if (!scoped.length) return "No sample emails match your current date range. Open Analysis setup to select a period with messages, then analyze again.";
    if (/train|examples|fine.?tun/.test(q)) {
      const counts = configuredLabels().map(label => {
        const group = scoped.filter(email => email.category === label);
        return { label, replies: group.filter(hasSentReply).length, total: group.length, pending: pendingReplies(group).length };
      }).filter(item => item.replies || item.pending).sort((a, b) => a.replies - b.replies || b.total - a.total);
      const samples = counts.slice(0, 3);
      if (!samples.length) return "I couldn’t find any categories with sent or pending replies in this view. Try a wider date range.";
      return "I’d look for more sent examples in these categories. They have the fewest to learn from in this view.\n" +
        samples.map(item => `• ${item.label} · ${item.replies} sent ${item.replies === 1 ? "reply" : "replies"} across ${item.total} ${item.total === 1 ? "email" : "emails"}`).join("\n");
    }
    if (/(recurr|repeat|routine|digest|newsletters?)/.test(q) && /(repl|respond|ignor|skip|notice)/.test(q)) {
      const groups = recurringNotices(scoped);
      if (!groups.length) return "I didn’t find repeated notices with no reply or action needed in this view. Try a wider date range.";
      return { text: "You can skip replying to these recurring notices. They share updates and have no questions or deadlines.",
        links: groups.slice(0, 3).map(group => ({ id: group[0].id, title: group[0].sender,
          reason: group.length + " updates · " + group[0].summary + mailboxName(group[0]) })) };
    }
    if (/already (replied|responded)|did i (reply|respond)|sent replies|replied emails/.test(q)) {
      const rows = scoped.filter(hasSentReply);
      return { text: rows.length ? `You’ve replied to ${rows.length} ${rows.length === 1 ? "email" : "emails"} in this view. Here are a few of those threads.`
        : "There are no sent replies in this view.", links: assistantLinks(rows.slice(0, 3)) };
    }
    if (/don[’']?t need a reply|no[- ]reply|do not need a reply|skip repl|no response needed/.test(q)) {
      const rows = scoped.filter(email => !email.reply_needed && !hasSentReply(email));
      return { text: rows.length ? `You can leave ${rows.length} ${rows.length === 1 ? "email" : "emails"} unanswered. Here are a few.`
        : "I didn’t find any unanswered emails that can be left without a reply.", links: assistantLinks(rows.slice(0, 3), email => email.summary) };
    }
    if (/(urgent|priority|first|prioriti[sz])/.test(q) && /(categor|label|repl|respond)/.test(q)) {
      const replies = replyOrder(scoped);
      if (!replies.length) return "You’re caught up on replies in this view.";
      const urgent = replies.filter(email => dueSoon(email) || email.priority === "High");
      const groups = configuredLabels().map(label => [label, urgent.filter(email => email.category === label).length])
        .filter(([, count]) => count).sort((a, b) => b[1] - a[1]);
      return { text: groups.length
        ? "I’d start with these replies. The most urgent categories are " + groups.map(([label, count]) => `${label} (${count})`).join(", ") + "."
        : "No pending replies are marked high priority or due soon. Here’s what I’d reply to next.",
        links: assistantLinks((urgent.length ? urgent : replies).slice(0, 3), replyReason) };
    }
    if (/draft|write|reply to the first/.test(q)) {
      const target = high[0] || scoped[0];
      return `Demo draft for “${target.subject}”:\n\nHi ${target.sender.split(" ")[0]},\n\nThanks for your email. I'll review the details and get back to you shortly.\n\nBest,\n${profileName}\n\nNothing was sent.`;
    }
    if (/deadline|due|earliest/.test(q)) return deadlines.length ? `These ${deadlines.length} emails in your selected range mention a deadline:\n${deadlines.map(e=>`• ${e.subject} (${e.deadline})`).join("\n")}` : "None of the emails in this date range mention a tracked deadline.";
    if (/repl|respond/.test(q)) {
      const replies = replyOrder(scoped);
      return { text: replies.length ? `${replies.length} ${replies.length === 1 ? "email needs" : "emails need"} a reply. I’d start with these.`
        : "You’re caught up on replies in this view.", links: assistantLinks(replies.slice(0, 3), replyReason) };
    }
    if (/action/.test(q)) return `${action.length} emails may need action:\n${action.map(e=>`• ${e.sender}: ${e.summary}`).join("\n")}`;
    if (/urgent|priority|important/.test(q)) return `${high.length} emails are marked high priority:\n${high.map(e=>`• ${e.sender}: ${e.subject}`).join("\n")}`;
    if (/percentage|percent/.test(q)) return configuredLabels().map(c => c + ": " + Math.round(countFor(c) / scoped.length * 100) + "%").join("; ");
    if (/categor|label|group|type|communicate/.test(q)) return `Your analysis uses ${configuredLabels().length} labels. The largest categories are ${configuredLabels().sort((a,b)=>countFor(b)-countFor(a)).slice(0,3).map(c=>`${c} (${countFor(c)})`).join(", ")}.`;
    return "This demo can answer questions about priorities, action items, deadlines and category counts. Try a suggested question above. No AI model is connected.";
  }
  function sendChat(text) {
    const message = text.trim();
    if (!message) { document.getElementById("assistant-input")?.focus(); return; }
    if (embedded && /^(draft|write|reply to the first)/i.test(message)) {
      const rows = analyzedEmails();
      const target = replyOrder(rows)[0];
      if (target) { send("draft", { id: target.id }); return; }
    }
    const answer = answerSampleQuestion(message);
    ui.chat.push({ role: "user", text: message }, { role: "assistant", ...(typeof answer === "string" ? { text: answer } : answer) });
    ui.chatDraft = "";
    render();
    const chatlog = document.getElementById("assistant-chatlog");
    if (chatlog) chatlog.scrollTop = chatlog.scrollHeight;
    document.getElementById("assistant-input")?.focus();
  }

  function renderOverview() {
    const scoped = analyzedEmails();
    const activeLabels = configuredLabels();
    const maxCount = Math.max(1, ...activeLabels.map(countFor));
    return `${heading("Dashboard", "See what matters in your inbox, explore categories, and open emails to take action.")}
      <div class="row between wrap overview-actions">${tabs("overview")}${embedded && incomingMailbox() ? '<button type="button" class="btn btn-ghost btn-sm" data-action="check-new-mail">Check for new mail</button>' : ""}</div>
      <div class="summary-grid" role="group" aria-label="Choose which emails to preview">
        ${Object.entries(emailGroups).filter(([key]) => ["all", "high", "reply", "deadline"].includes(key)).map(([key, group]) => `<button type="button" class="metric-card" data-action="preview-metric" data-group="${key}" aria-pressed="${ui.overviewGroup === key}" ${scoped.length ? 'aria-controls="metric-preview"' : "disabled"}><span class="metric-top"><span class="metric-label">${group.label}</span></span><span class="metric-number">${scoped.filter(group.matches).length}</span></button>`).join("")}
      </div>
      ${!scoped.length ? `<section class="panel no-results-panel"><div class="empty-state">${icon("inbox",38)}<strong>No emails in this period</strong><p>The sample inbox has no messages in ${esc(rangeName(activeConfig))}. Choose a different date range to see analysis results.</p><button class="btn btn-primary" type="button" data-action="open-setup">Change analysis settings</button></div></section>` : `
      <div class="analysis-layout">
        <div class="analysis-primary">
          <section class="panel metric-preview" id="metric-preview" aria-labelledby="metric-preview-title">${renderOverviewPreview(scoped)}</section>
          <section class="panel" aria-label="Categories">
            <div class="panel-top"><div><div class="panel-title">Who you communicate with</div><div class="panel-subtitle">Select a category to browse its emails</div></div><button class="text-link" data-action="manage-labels" type="button">Manage labels</button></div>
            <div class="category-list">${activeLabels.map(cat => `<button class="category-row" type="button" data-action="open-category" data-category="${esc(cat)}"><span class="category-name" data-label="${esc(cat)}"><i></i>${esc(cat)}</span><span class="category-bar" data-label="${esc(cat)}"><i style="width:${countFor(cat) ? countFor(cat) / maxCount * 100 : 0}%"></i></span><span class="category-count">${countFor(cat)}</span></button>`).join("")}</div>
          </section>
        </div>
        ${renderChat()}
      </div>`}`;
  }

  function matchesListScope(email) {
    return emailGroups[ui.listGroup].matches(email) && (ui.priority === "All" || email.priority === ui.priority);
  }
  function matchingEmails() {
    const q = ui.query.trim().toLowerCase();
    return analyzedEmails().filter(e => matchesListScope(e) && (ui.category === "All" || e.category === ui.category)
      && (ui.review === "All" || (ui.review === "Reviewed" ? e.reviewed
        : ui.review === "Needs review" ? e.reviewStatus === "pending"
        : ui.review === "Flagged" ? e.reviewStatus === "flagged" : e.reviewStatus === "corrected"))
      && (!q || [e.sender, e.address, e.subject, e.summary, e.category, e.purpose || ""].some(v => v.toLowerCase().includes(q))));
  }
  const priorityRank = { High: 0, Medium: 1, Low: 2 };
  function sortedMatchingEmails() {
    const rows = matchingEmails();
    const newestFirst = (a,b) => Number(b.date.split(" ")[1]) - Number(a.date.split(" ")[1]) || a.id.localeCompare(b.id);
    if (ui.sortBy === "date-oldest") return rows.sort((a,b) => -newestFirst(a,b));
    if (ui.sortBy === "category") return rows.sort((a,b) => configuredLabels().indexOf(a.category) - configuredLabels().indexOf(b.category) || newestFirst(a,b));
    if (ui.sortBy === "priority") return rows.sort((a,b) => priorityRank[a.priority] - priorityRank[b.priority] || newestFirst(a,b));
    return rows.sort(newestFirst);
  }
  function reviewLabel(e) {
    return ({ pending: "Needs review", confirmed: "Confirmed", corrected: "Corrected", flagged: "Flagged" })[e.reviewStatus] || "Needs review";
  }
  function emailRow(e) {
    const selected = ui.selected.has(e.id);
    const openAttributes = ui.selectingEmails ? "" : `role="button" tabindex="0" aria-label="Open ${esc(e.subject)}" data-action="open-email" data-id="${esc(e.id)}"`;
    return `<div class="mail-table-row ${selected ? "row-selected" : ""}" ${openAttributes}>
      ${ui.selectingEmails ? `<span><input type="checkbox" class="row-check select-mail" id="select-${esc(e.id)}" data-id="${esc(e.id)}" aria-label="Select ${esc(e.subject)}" ${selected ? "checked" : ""} /></span>` : ""}
      <span class="mail-row-main"><strong class="mail-table-subject">${esc(e.subject)}</strong>${embedded ? emailSnippet(e) : ""}<span class="mail-table-name">${esc(e.sender)}</span><span class="email-meta">${esc(e.date + mailboxName(e))}</span></span>
      <span class="mail-table-category">${categoryTag(e.category)}</span><span class="mail-table-date">${priorityTag(e.priority)}</span><span class="mail-table-deadline">${esc(deadlineText(e))}</span><span class="mail-table-status">${savedDrafts.has(e.id) ? '<span class="reply-state">Draft saved</span>' : e.reply_needed ? '<span class="reply-state">Needs reply</span>'  : e.action_needed && !embedded ? `<span class="action-state">Needs action</span>` : `<span class="no-action-state">—</span>`}${ui.selectingEmails ? `<small class="review-status review-status-${esc(e.reviewStatus)}">${reviewLabel(e)}</small>` : ""}</span>
    </div>`;
  }
  function groupedEmailRows(rows) {
    if ((ui.category !== "All" && ui.sortBy === "category") || !["category", "priority"].includes(ui.sortBy)) return rows.map(emailRow).join("");
    const groups = ui.sortBy === "category" ? configuredLabels() : ["High", "Medium", "Low"];
    return groups.map(group => {
      const entries = rows.filter(e => (ui.sortBy === "category" ? e.category : e.priority) === group);
      return entries.length ? `<div class="mail-group-heading">${esc(group)}${ui.sortBy === "priority" ? " priority" : ""}<span>${entries.length} email${entries.length === 1 ? "" : "s"}</span></div>${entries.map(emailRow).join("")}` : "";
    }).join("");
  }
  function renderList() {
    const rows = sortedMatchingEmails();
    const scoped = analyzedEmails();
    const emailsByCategory = scoped.filter(matchesListScope);
    const allSelected = rows.length > 0 && rows.every(e => ui.selected.has(e.id));
    const reviewed = scoped.filter(e => e.reviewed).length;
    const editLabel = ui.selectingEmails ? "Done editing" : "Edit emails";
    return `${heading("All Emails", "Browse, filter, and open emails to manage labels and draft replies.")}${tabs("list")}
      <div class="label-navigation">
        <div class="label-tabs-scroll"><nav class="label-tabs" aria-label="Email category tabs">${["All", ...configuredLabels()].map(cat => `<button type="button" class="label-tab ${ui.category === cat ? "is-active" : ""}" data-action="switch-category" data-category="${esc(cat)}" ${ui.category === cat ? 'aria-current="page"' : ""}>${esc(cat)} <span>${cat === "All" ? emailsByCategory.length : emailsByCategory.filter(email => email.category === cat).length}</span></button>`).join("")}</nav></div>
        <button class="text-link" type="button" data-action="manage-labels">Manage labels</button>
      </div>
      <div class="quick-filter-bar" aria-label="Filter by email status">${[["all","All messages"],["high","High priority"],["deadline","Deadlines"],["reply","Needs reply"],["drafts","Drafts"],["action","Needs action"]].filter(([key]) =>
        embedded ? key !== "action" && (key !== "drafts" || scoped.some(email => savedDrafts.has(email.id))) : key !== "drafts").map(([key,label])=>`<button type="button" class="quick-filter" data-action="quick-filter" data-group="${key}" aria-pressed="${key==="high" ? ui.priority==="High" : ui.listGroup===key && ui.priority==="All"}">${label}</button>`).join("")}</div>
      <div class="list-tools list-tools-review">
        <label class="list-tool"><span class="list-tool-label">Search emails</span><span class="search-wrap">${icon("search")}<input id="mail-search" class="input" type="search" placeholder="Search sender or subject..." value="${esc(ui.query)}" autocomplete="off" /></span></label>
        <label class="list-tool"><span class="list-tool-label">Sort by</span><select id="sort-filter" class="select filter-control">${[["date-newest","Date · newest first"],["date-oldest","Date · oldest first"],["category","Category"],["priority","Priority · high first"]].map(([value,title])=>`<option value="${value}" ${ui.sortBy === value ? "selected" : ""}>${title}</option>`).join("")}</select></label>
        <label class="list-tool"><span class="list-tool-label">Priority</span><select id="priority-filter" class="select filter-control"><option value="All">All priorities</option>${["High","Medium","Low"].map(p=>`<option ${ui.priority === p ? "selected" : ""} value="${p}">${p} priority</option>`).join("")}</select></label>
        ${ui.selectingEmails ? `<label class="list-tool"><span class="list-tool-label">Label verification</span><select id="review-filter" class="select filter-control"><option value="All">All review states</option>${["Needs review", "Reviewed", "Corrected", "Flagged"].map(status=>`<option ${ui.review === status ? "selected" : ""} value="${status}">${status}</option>`).join("")}</select></label>` : ""}
      </div>
      ${ui.selectingEmails ? `<div class="list-review-summary">
        <div class="list-review-progress"><span><strong>${reviewed} / ${scoped.length}</strong> labels reviewed</span><progress value="${reviewed}" max="${Math.max(scoped.length,1)}" aria-label="Label review progress"></progress></div>
        <button type="button" class="btn btn-secondary btn-sm" data-action="open-dataset">Preview dataset</button>
      </div>` : ""}
      <div class="filter-feedback">
        <div class="filter-feedback-context"><span>${rows.length} email${rows.length === 1 ? "" : "s"} shown · ${esc(rangeName(activeConfig))}</span>
          ${ui.listGroup === "all" ? "" : `<button type="button" class="filter-chip" data-action="clear-metric-filter" aria-label="Clear filter for ${emailGroups[ui.listGroup].title.toLowerCase()}">${emailGroups[ui.listGroup].label}${icon("x", 13)}</button>`}
        </div>
        <button type="button" id="edit-emails" class="icon-button edit-emails-button" data-action="toggle-selection" aria-controls="email-list" aria-label="${editLabel}" title="${editLabel}" ${!rows.length && !ui.selectingEmails ? "disabled" : ""}>${icon(ui.selectingEmails ? "check" : "edit", 17)}</button>
      </div>
      ${ui.selectingEmails ? `<div class="selection-toolbar"><strong>${ui.selected.size} email${ui.selected.size === 1 ? "" : "s"} selected</strong><div class="row"><button class="btn btn-secondary btn-sm" type="button" data-action="bulk-confirm" ${ui.selected.size ? "" : "disabled"}>Confirm selected</button><button class="btn btn-primary btn-sm" type="button" data-action="bulk-open" ${ui.selected.size ? "" : "disabled"}>Change category</button><button class="btn btn-ghost btn-sm" type="button" data-action="clear-selection" ${ui.selected.size ? "" : "disabled"}>Clear selection</button></div></div>` : ""}
      <section id="email-list" class="mail-table${ui.selectingEmails ? " mail-table-selecting" : ""}" aria-label="Email list">
        <div class="mail-table-head">${ui.selectingEmails ? `<span><input type="checkbox" id="select-all" class="row-check" aria-label="Select all visible emails" ${allSelected ? "checked" : ""} ${!rows.length ? "disabled" : ""}/></span>` : ""}<span>Email</span><span class="mail-table-category">Label</span><span>Priority</span><span class="mail-table-deadline">Deadline</span><span class="mail-table-status">Action</span></div>
        ${rows.length ? groupedEmailRows(rows) : scoped.length ? `<div class="empty-state">${icon("search",38)}<strong>No emails found</strong><p>Try another search, category, or filter.</p><button type="button" class="btn btn-secondary" data-action="clear-filters">Clear filters</button></div>` : `<div class="empty-state">${icon("inbox",38)}<strong>No emails in this period</strong><p>Change your analysis dates to include sample messages.</p><button type="button" class="btn btn-primary" data-action="open-setup">Change analysis settings</button></div>`}
      </section>
      <div class="review-hint">${icon("info")} <span>Open any email to read, update its label, or reply. Label corrections are saved in this browser.</span></div>`;
  }

  function renderDetail() {
    const e = analyzedEmails().find(x => x.id === ui.detailId);
    if (!e) { ui.screen = "list"; return renderList(); }
    const changed = ui.detailCategory !== e.category;
    const pendingInView = sortedMatchingEmails().filter(mail => mail.reviewStatus === "pending").length;
    return `<button type="button" class="crumb-back" data-action="back-list">${icon("arrowLeft")} Back to emails</button>
      ${ui.detailNotice ? `<div class="review-advance-note" role="status">${icon("check",15)} ${esc(ui.detailNotice)}</div>` : ""}
      <div class="detail-grid">
        <article class="panel detail-main"><div class="detail-topline"><span class="eyebrow-text">EMAIL DETAILS</span><span class="email-tag">${esc(e.priority)} priority</span></div><h1>${esc(e.subject)}</h1>
          <div class="detail-sender"><div class="avatar">${esc(e.sender.split(" ").map(n=>n[0]).slice(0,2).join(""))}</div><div class="sender-info"><strong>${esc(e.sender)}</strong><p>${esc(e.address)}</p></div><span class="small-helper">${esc(e.date)}</span></div><div class="email-body">${esc(e.body)}</div>${embedded ? `<div class="detail-actions"><button class="btn btn-secondary" type="button" data-action="draft-email" data-id="${esc(e.id)}">Draft a reply</button></div>` : ""}</article>
        <aside class="panel detail-side"><div class="panel-title">Review this label</div><p class="small-helper">Compare the AI's suggestion with the email, then confirm it, correct it, or flag it for later.</p>
          <div class="review-suggestion"><span>AI suggestion</span><strong>${esc(e.suggestedCategory)}</strong><small>Sample AI label · preserved for comparison</small></div>
          <label class="side-heading" style="display:block" for="detail-category">Your final label</label><select id="detail-category" class="select large-select">${configuredLabels().map(c=>`<option value="${esc(c)}" ${ui.detailCategory === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
          <p class="note">${changed ? `${esc(e.category)} → ${esc(ui.detailCategory)}. Save to record your correction.` : e.reviewed ? "This email was reviewed. You can still change its final label." : "If the suggestion is right, confirm it. Otherwise choose the correct label."}</p>
          <div class="review-decision-status"><span>Status</span><strong class="review-status review-status-${esc(e.reviewStatus)}">${reviewLabel(e)}</strong></div>
          <div class="side-actions review-side-actions"><button class="btn btn-secondary" type="button" data-action="flag-detail">Flag for later</button><button class="btn btn-primary" type="button" data-action="save-detail" ${e.reviewed && !changed ? "disabled" : ""}>${changed ? "Save & next" : e.reviewed ? "Already reviewed" : "Confirm & next"}</button></div>
          <div class="info-line">${pendingInView} unreviewed email${pendingInView === 1 ? "" : "s"} in this view. Confirming or flagging opens the next unreviewed email automatically.</div>
          ${e.history.length ? `<div class="review-history"><strong>Review history</strong>${e.history.slice(-3).reverse().map(h=>`<div>${esc(h.action)}${h.from !== h.to ? ` · ${esc(h.from)} → ${esc(h.to)}` : ""}</div>`).join("")}</div>` : ""}
        </aside>
      </div>`;
  }
  function renderReviewDone() {
    const remainingHere = sortedMatchingEmails().filter(e => e.reviewStatus === "pending").length;
    const remainingAll = analyzedEmails().filter(e => e.reviewStatus === "pending").length;
    const flagged = analyzedEmails().filter(e => e.reviewStatus === "flagged").length;
    return `${heading("Review queue complete", "Your last decision was saved. You can continue reviewing other emails or return to the list.")}${tabs("list")}
      <section class="panel review-done"><div class="review-done-icon">${icon("check",29)}</div><h2>${remainingHere ? "Continue reviewing" : "No more unreviewed emails in this view"}</h2>
      <p>${esc(ui.detailNotice || "Your review was saved.")}</p><div class="review-done-stats"><span><strong>${remainingAll}</strong> unreviewed across all categories</span><span><strong>${flagged}</strong> flagged for later</span></div>
      <div class="review-done-actions">${remainingAll ? `<button type="button" class="btn btn-primary" data-action="review-all-next">Review remaining emails</button>` : ""}<button type="button" class="btn btn-secondary" data-action="back-list">Return to email list</button></div></section>`;
  }
  function renderSetupPreferences() {
    return `<div class="setup-page setup-preferences">
      <div class="page-heading setup-heading"><div><h1>Set your inbox preferences</h1></div></div>
      ${steps(3)}
      <form id="setup-preferences-form" class="panel setup-preferences-form">
        ${Prefs.renderFields(ui.setupPrefs || preferences(), esc)}
        <div class="modal-actions"><button type="button" class="btn btn-ghost" data-action="back-to-labels">Back</button>
          <button type="submit" class="btn btn-primary">Open workspace</button></div>
      </form>
    </div>`;
  }
  function renderPreferences() {
    const senders = new Map();
    const seen = new Set();
    for (const email of analyzedEmails().sort((a, b) => a.sender.localeCompare(b.sender))) {
      if (!email.address || seen.has(email.address)) continue;
      seen.add(email.address);
      const group = senders.get(email.category) || [];
      group.push([email.address, email.sender]);
      senders.set(email.category, group);
    }
    modalRoot.innerHTML = `<dialog class="preferences-panel" aria-labelledby="preferences-title">
      <div class="preferences-head row between"><h2 id="preferences-title">Preferences</h2>
        <button type="button" class="icon-button" data-action="close-preferences" aria-label="Close preferences">${icon("x", 16)}</button></div>
      <form id="preferences-form">
        ${Prefs.renderFields(preferences(), esc, [...senders])}
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-action="close-preferences">Cancel</button><button type="submit" class="btn btn-primary">Save</button>
        </div>
      </form>
    </dialog>`;
    const dialog = modalRoot.querySelector("dialog");
    dialog.addEventListener("cancel", event => { event.preventDefault(); closePreferences(); });
    dialog.showModal();
    Prefs.installWheel(dialog.querySelector("form"));
  }
  function closePreferences() {
    ui.preferencesOpen = false;
    renderModal();
    main.querySelector('[data-action="open-preferences"]')?.focus();
  }
  function savePreferences(form) {
    const setup = form.id === "setup-preferences-form";
    preferencesByScope = { ...preferencesByScope, [mailboxScope]: Prefs.fromForm(form, ui.setupPrefs || preferences()) };
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferencesByScope)); }
    catch { /* Keep the preferences until the demo closes. */ }
    ui.overviewGroup = "focus";
    ui.preferencesOpen = false;
    ui.setupPrefs = null;
    if (setup) {
      completeAnalysis();
      goOverview();
      main.querySelector("h1")?.setAttribute("tabindex", "-1");
      main.querySelector("h1")?.focus({ preventScroll: true });
    } else {
      syncInbox();
      render();
      main.querySelector('[data-action="open-preferences"]')?.focus();
    }
  }

  function renderModal() {
    if (ui.preferencesOpen) {
      if (!modalRoot.querySelector(".preferences-panel")) renderPreferences();
      return;
    }
    if (ui.resetModal) {
      modalRoot.innerHTML = `<div class="modal-backdrop" role="presentation"><div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-description"><div class="row between"><div id="reset-title" class="modal-title">Reset email analysis?</div><button type="button" class="icon-button" data-action="cancel-reset" aria-label="Close">${icon("x",15)}</button></div><p id="reset-description" class="modal-description">This returns you to onboarding and removes your current sample analysis settings, added or renamed labels, category edits, and review marks from this browser. You cannot undo a reset.</p><div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="cancel-reset">Keep my work</button><button type="button" class="btn btn-primary" data-action="confirm-reset">Reset analysis</button></div></div></div>`;
      modalRoot.querySelector('[data-action="cancel-reset"]')?.focus();
      return;
    }
    if (ui.datasetModal) {
      const scoped = analyzedEmails();
      const reviewed = scoped.filter(e => e.reviewed);
      const included = reviewed.filter(e => e.includeInDataset);
      const flagged = scoped.filter(e => e.reviewStatus === "flagged").length;
      modalRoot.innerHTML = `<div class="modal-backdrop" role="presentation"><div class="modal-box dataset-modal" role="dialog" aria-modal="true" aria-labelledby="dataset-title">
        <div class="row between"><div id="dataset-title" class="modal-title">Classification dataset preview</div><button type="button" class="icon-button" data-action="close-dataset" aria-label="Close">${icon("x",15)}</button></div>
        <p class="modal-description">Export reviewed emails and their labels for improving classification. Flagged and unreviewed emails are left out.</p>
        <div class="dataset-summary"><span><strong>${included.length}</strong> included</span><span><strong>${reviewed.length - included.length}</strong> excluded</span><span><strong>${flagged}</strong> flagged</span></div>
        <div class="dataset-column-head"><span>Include</span><span>Verified email and final category</span><span>Decision</span></div>
        <div class="dataset-rows">${reviewed.length ? reviewed.map(e => `<label class="dataset-row"><span><input class="row-check dataset-include" type="checkbox" data-id="${esc(e.id)}" ${e.includeInDataset ? "checked" : ""} aria-label="Include ${esc(e.subject)} in export" /></span><span class="dataset-email"><strong>${esc(e.subject)}</strong><small>AI: ${esc(e.suggestedCategory)} → Final: ${esc(e.category)}</small></span><span class="review-status review-status-${esc(e.reviewStatus)}">${reviewLabel(e)}</span></label>`).join("") : `<p class="dataset-empty">No verified emails yet. Confirm or correct some labels in Review & Label to prepare classification examples.</p>`}</div>
        <p class="dataset-footnote">Each exported row contains the sample email text, original AI suggestion, your final label, and the review decision. Clear a checkbox to omit that example.</p>
        <div class="modal-actions"><button type="button" class="btn btn-secondary" data-action="close-dataset">Close</button><button type="button" class="btn btn-primary" data-action="export-dataset" ${!included.length ? "disabled" : ""}>Export ${included.length} verified row${included.length === 1 ? "" : "s"} · CSV</button></div>
      </div></div>`;
      return;
    }
    if (ui.bulkModal) {
      modalRoot.innerHTML = `<div class="modal-backdrop" role="presentation"><div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="bulk-title"><div class="row between"><div id="bulk-title" class="modal-title">Change Category</div><button type="button" class="icon-button" data-action="close-bulk" aria-label="Close">${icon("x",15)}</button></div><p class="modal-description">Apply one category to ${ui.selected.size} selected email${ui.selected.size === 1 ? "" : "s"}. You can review any email again later.</p><label class="side-heading" style="display:block" for="bulk-category">New category</label><select id="bulk-category" class="select large-select">${configuredLabels().map(c=>`<option ${ui.bulkCategory === c ? "selected" : ""} value="${esc(c)}">${esc(c)}</option>`).join("")}</select><p class="note" id="bulk-change-preview">${esc(selectedCategoryChange(ui.bulkCategory))}</p><div class="modal-actions"><button class="btn btn-secondary" data-action="close-bulk" type="button">Cancel</button><button class="btn btn-primary" data-action="apply-bulk" type="button">Apply to ${ui.selected.size} email${ui.selected.size === 1 ? "" : "s"}</button></div></div></div>`;
      document.getElementById("bulk-category")?.focus();
      return;
    }
    if (ui.labelsModal) {
      const config = ["setup", "suggestedLabels"].includes(ui.screen) ? draftConfig() : activeConfig;
      const scoped = analyzedEmails(config);
      const labelRows = configuredLabels(config).map(label => {
        const count = scoped.filter(email => email.category === label).length;
        const action = label === "Other" ? '<span class="label-manager-count">Required</span>' : `<button class="text-link" type="button" data-action="rename-label-start" data-category="${esc(label)}">Rename</button><button class="text-link" type="button" data-action="merge-label-start" data-category="${esc(label)}">Merge</button>`;
        return `<div class="label-manager-row"><span class="label-manager-name">${esc(label)}</span><span class="label-manager-count">${count} email${count === 1 ? "" : "s"}</span><span class="label-manager-actions">${action}</span></div>`;
      }).join("");
      modalRoot.innerHTML = `<div class="modal-backdrop" role="presentation"><div class="modal-box label-modal" role="dialog" aria-modal="true" aria-labelledby="labels-title">
        <div class="row between"><div id="labels-title" class="modal-title">Manage Labels</div><button type="button" class="icon-button" data-action="close-labels" aria-label="Close">${icon("x",15)}</button></div>
        <p class="modal-description">${ui.screen === "suggestedLabels" ? "These are the suggested relationship labels." : "These are the labels enabled for your current analysis."} Use Add label to create a new relationship label.</p>
        <div class="label-manager-list">${labelRows}</div>
        ${ui.renamingLabel ? `<form id="rename-label-form" class="label-edit-block"><label for="rename-label-input">Rename “${esc(ui.renamingLabel)}”</label><div class="row" style="gap:8px"><input id="rename-label-input" class="input" maxlength="24" required value="${esc(ui.renameDraft)}" /><button class="btn btn-primary btn-sm" type="submit">Save</button><button class="btn btn-secondary btn-sm" type="button" data-action="rename-label-cancel">Cancel</button></div></form>` : ""}
        ${ui.mergingLabel ? `<form id="merge-label-form" class="label-edit-block"><label for="merge-label-target">Move emails from “${esc(ui.mergingLabel)}” to:</label><div class="row" style="gap:8px"><select id="merge-label-target" class="select" required>${configuredLabels(config).filter(c=>c!==ui.mergingLabel).map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select><button class="btn btn-primary btn-sm" type="submit">Merge labels</button><button class="btn btn-secondary btn-sm" type="button" data-action="merge-label-cancel">Cancel</button></div><p class="setup-helper">This removes the old label, not its emails. Choose Other to remove the label without assigning a specific group.</p></form>` : ""} 
        <form id="new-label-form" class="label-edit-block"><label for="new-label-input">New label</label><div class="row" style="gap:9px"><input id="new-label-input" class="input" maxlength="24" required placeholder="e.g. Managers" value="${esc(ui.newLabelDraft)}" /><button class="btn btn-primary btn-sm" type="submit">Add label</button></div></form>
        <div class="modal-actions"><button class="btn btn-secondary" type="button" data-action="close-labels">Done</button></div>
      </div></div>`;
      return;
    }
    modalRoot.innerHTML = "";
  }
  function render() {
    main.innerHTML = ui.screen === "setup" ? renderSetup() : ui.screen === "analyzing" ? renderAnalyzing() : ui.screen === "suggestedLabels" ? renderSuggestedLabels() : ui.screen === "setupPreferences" ? renderSetupPreferences() : ui.screen === "overview" ? renderOverview() : ui.screen === "detail" ? renderDetail() : ui.screen === "reviewDone" ? renderReviewDone() : renderList();
    const setupPreferences = main.querySelector("#setup-preferences-form");
    if (setupPreferences) Prefs.installWheel(setupPreferences);
    const selectAll = document.getElementById("select-all");
    if (selectAll) selectAll.indeterminate = ui.selected.size > 0 && !selectAll.checked;
    renderModal();
  }
  function exitSelectionMode() {
    ui.selectingEmails = false;
    ui.review = "All";
    ui.selected.clear();
    ui.bulkModal = false;
  }
  function resetListFilters(category = "All", group = "all") {
    ui.category = category;
    ui.listGroup = group === "high" ? "all" : group;
    ui.priority = group === "high" ? "High" : "All";
    ui.query = "";
    ui.review = "All";
    ui.selected.clear();
  }
  function openList(category = "All", group = "all") {
    ui.screen = "list";
    resetListFilters(category, group);
    exitSelectionMode();
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function openDetail(id) {
    const email = analyzedEmails().find(item => item.id === id);
    if (!email) return;
    if (embedded) { send("open-email", { id }); return; }
    if (ui.screen === "overview") resetListFilters("All", ui.overviewGroup);
    ui.returnCategory = ui.category;
    ui.detailId = id;
    ui.detailCategory = email.category;
    ui.detailNotice = "";
    ui.screen = "detail";
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function showMetricGroup(group) {
    ui.overviewGroup = group;
    document.querySelectorAll('[data-action="preview-metric"]').forEach(card => {
      card.setAttribute("aria-pressed", String(card.dataset.group === group));
    });
    const preview = document.getElementById("metric-preview");
    preview.innerHTML = renderOverviewPreview(analyzedEmails());
    if (preview.getBoundingClientRect().top > window.innerHeight - 88) preview.scrollIntoView({ block: "start" });
  }
  function reviewDecision(kind) {
    const current = analyzedEmails().find(e => e.id === ui.detailId);
    if (!current) return;
    const target = kind === "flagged" ? current.category : ui.detailCategory;
    if (!configuredLabels().includes(target)) { showToast("Please choose an enabled category."); return; }
    const queue = sortedMatchingEmails();
    const index = queue.findIndex(e => e.id === current.id);
    const candidates = [...queue.slice(Math.max(0,index + 1)), ...queue.slice(0,Math.max(0,index))]
      .filter(e => e.id !== current.id && e.reviewStatus === "pending");
    const nextId = candidates[0]?.id || null;
    const before = snapshot();
    const status = kind === "flagged" ? "flagged" : target === current.suggestedCategory ? "confirmed" : "corrected";
    const action = status === "flagged" ? "Flagged" : status === "confirmed" ? "Confirmed" : "Corrected";
    emails = emails.map(e => e.id === current.id ? { ...e, category: target, reviewStatus: status,
      reviewed: status !== "flagged", includeInDataset: status !== "flagged" && (e.reviewed ? e.includeInDataset : true),
      history: [...e.history, { from: current.category, to: target, action, at: new Date().toISOString() }].slice(-20) } : e);
    ui.detailNotice = `${current.subject} ${action.toLowerCase()}.${nextId ? " Showing the next unreviewed email." : " This review queue is complete."}`;
    if (nextId) {
      const next = analyzedEmails().find(e => e.id === nextId);
      ui.detailId = nextId; ui.detailCategory = next.category; ui.screen = "detail";
    } else ui.screen = "reviewDone";
    recordChange(before, `${action}: ${current.category}${current.category === target ? "" : ` → ${target}`}.`);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function validateLabel(value, labels, oldLabel = null) {
    const label = value.trim();
    if (label.length < 2 || label.length > 24) { showToast("Labels must contain 2–24 characters."); return null; }
    if (labels.some(c => c.toLowerCase() === label.toLowerCase() && c !== oldLabel)) { showToast("A label with that name already exists."); return null; }
    return label;
  }
  function selectedCategoryChange(target) {
    const previous = [...new Set(analyzedEmails().filter(e => ui.selected.has(e.id)).map(e => e.category))];
    return `${previous.join(", ") || "No category"} → ${target}`;
  }
  function addLabel() {
    const inSetup = ["setup", "suggestedLabels"].includes(ui.screen);
    const name = validateLabel(ui.newLabelDraft, configuredLabels(inSetup ? draftConfig() : activeConfig));
    if (!name) return;
    const existing = categories.find(label => label.toLowerCase() === name.toLowerCase());
    if (!existing && categories.length >= 20) { showToast("This demo supports up to 20 labels."); return; }
    const label = existing ?? name;
    const before = snapshot();
    if (!existing) categories.push(label);
    ui.setupLabels.add(label);
    if (!inSetup) { activeConfig.labels.add(label); saveActiveSetup(); }
    if (inSetup || readDraft()) saveDraft();
    ui.newLabelDraft = "";
    recordChange(before, `${existing ? "Enabled" : "Created"} label “${label}”.`);
    document.getElementById("new-label-input")?.focus();
  }
  function renameLabel() {
    const previous = ui.renamingLabel;
    if (!previous || !categories.includes(previous)) return;
    if (previous === "Other") { showToast("Other is required as a fallback label."); return; }
    const label = validateLabel(ui.renameDraft, categories, previous);
    if (!label) return;
    if (label === previous) { ui.renamingLabel = null; renderModal(); return; }
    const before = snapshot();
    categories = categories.map(c => c === previous ? label : c);
    if (ui.setupLabels.has(previous)) { ui.setupLabels.delete(previous); ui.setupLabels.add(label); }
    if (activeConfig.labels.has(previous)) { activeConfig.labels.delete(previous); activeConfig.labels.add(label); if (hasCompletedSetup()) saveActiveSetup(); }
    emails = emails.map(e => ({ ...e,
      category: e.category === previous ? label : e.category,
      suggestedCategory: e.suggestedCategory === previous ? label : e.suggestedCategory,
      history: e.history.map(h => ({ ...h, from: h.from === previous ? label : h.from, to: h.to === previous ? label : h.to })) }));
    if (ui.category === previous) ui.category = label;
    if (ui.returnCategory === previous) ui.returnCategory = label;
    if (ui.detailCategory === previous) ui.detailCategory = label;
    if (ui.bulkCategory === previous) ui.bulkCategory = label;
    if (["setup", "suggestedLabels"].includes(ui.screen) || readDraft()) saveDraft();
    ui.renamingLabel = null;
    ui.renameDraft = "";
    recordChange(before, `Renamed “${previous}” to “${label}”.`);
  }
  function mergeLabel(target) {
    const source = ui.mergingLabel;
    const config = ["setup","suggestedLabels"].includes(ui.screen) ? draftConfig() : activeConfig;
    if (!source || source === "Other" || source === target || !configuredLabels(config).includes(target)) return;
    if (!window.confirm("Move all emails from "+source+" to "+target+" and remove "+source+"?")) return;
    const before = snapshot();
    categories = categories.filter(c=>c!==source);
    ui.setupLabels.delete(source);
    activeConfig.labels.delete(source);
    emails = emails.map(e=>e.category===source || e.suggestedCategory===source ? {...e, category:e.category===source?target:e.category, suggestedCategory:e.suggestedCategory===source?target:e.suggestedCategory, history:[...e.history,{from:source,to:target,action:"Merged label",at:new Date().toISOString()}].slice(-20)} : e);
    if (ui.category===source) ui.category=target;
    if (ui.bulkCategory===source) ui.bulkCategory=target;
    if (ui.returnCategory===source) ui.returnCategory=target;
    ui.mergingLabel=null;
    if (hasCompletedSetup()) saveActiveSetup();
    if (["setup","suggestedLabels"].includes(ui.screen) || readDraft()) saveDraft();
    recordChange(before, "Merged “"+source+"” into “"+target+"”.");
  }
  function undoChange() {
    if (!ui.undoState) return;
    categories = [...ui.undoState.labels];
    ui.setupLabels = new Set(ui.undoState.setupLabels || [...ui.setupLabels].filter(c => categories.includes(c)));
    activeConfig.labels = new Set(ui.undoState.activeLabels || [...activeConfig.labels].filter(c => categories.includes(c)));
    if (categories.includes("Other")) ui.setupLabels.add("Other");
    activeConfig.labels.add("Other");
    emails = ui.undoState.emails.map(e => ({ ...e }));
    const oldView = ui.undoState.view;
    if (oldView) { ui.screen = oldView.screen; ui.detailId = oldView.detailId; ui.detailCategory = oldView.detailCategory; ui.returnCategory = oldView.returnCategory; }
    if (ui.screen !== "list") exitSelectionMode();
    ui.undoState = null;
    if (ui.category !== "All" && !categories.includes(ui.category)) ui.category = "All";
    if (ui.returnCategory !== "All" && !categories.includes(ui.returnCategory)) ui.returnCategory = "All";
    if (!categories.includes(ui.bulkCategory)) ui.bulkCategory = categories[0];
    if (ui.detailId) ui.detailCategory = analyzedEmails().find(e => e.id === ui.detailId)?.category || categories[0];
    ui.renamingLabel = null;
    ui.detailNotice = "";
    persist(); if (hasCompletedSetup()) saveActiveSetup();
    if (["setup", "suggestedLabels"].includes(ui.screen) || readDraft()) saveDraft();
    render(); showToast("Last change undone.");
  }
  function updateSelectedEmails(targetCategory = null) {
    if (!ui.selectingEmails) return;
    const selected = analyzedEmails().filter(e => ui.selected.has(e.id));
    if (!selected.length) return;
    const before = snapshot();
    const count = selected.length;
    const targetMap = new Map(selected.map(e => [e.id, targetCategory || e.category]));
    const action = targetCategory ? "Bulk category change" : "Bulk confirmation";
    emails = emails.map(e => {
      if (!targetMap.has(e.id)) return e;
      const target = targetMap.get(e.id);
      const status = target === e.suggestedCategory ? "confirmed" : "corrected";
      return { ...e, category: target, reviewed: true, reviewStatus: status,
        includeInDataset: e.reviewed ? e.includeInDataset : true,
        history: [...e.history, { from: e.category, to: target, action, at: new Date().toISOString() }].slice(-20) };
    });
    exitSelectionMode();
    recordChange(before, `${count} email${count === 1 ? "" : "s"} ${targetCategory ? `moved to ${targetCategory} and reviewed` : "confirmed"}.`);
    document.getElementById("edit-emails")?.focus();
  }
  function exportDataset() {
    const rows = analyzedEmails().filter(e => e.reviewed && e.includeInDataset);
    if (!rows.length) return;
    const protect = value => {
      let cell = String(value ?? "");
      if (/^[\s]*[=+@-]/.test(cell)) cell = "'" + cell;
      return `"${cell.replace(/"/g, '""')}"`;
    };
    const table = [["email_id", "subject", "email_text", "ai_suggested_label", "human_verified_label", "review_decision"],
      ...rows.map(e => [e.id, e.subject, e.body, e.suggestedCategory, e.category, e.reviewStatus])];
    const blob = new Blob(["\uFEFF", table.map(row => row.map(protect).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "modelos-verified-email-sample.csv";
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`${rows.length} fictional verified examples exported.`);
  }

  function incomingMailbox() {
    return mailboxes.find(account => account.connected && (mailboxScope === "all" || account.id === mailboxScope) &&
      (newMailCounts[account.id] || 0) < newMail.length);
  }

  document.addEventListener("click", (event) => {
    if (event.target.classList?.contains("modal-backdrop")) { ui.datasetModal = false; ui.bulkModal = false; ui.labelsModal = false; ui.resetModal = false; renderModal(); return; }
    if (event.target.closest(".row-check")) return;
    const el = event.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;
    const id = el.dataset.id;
    if (action === "go-overview") goOverview();
    if (action === "open-preferences") { ui.preferencesOpen = true; renderModal(); }
    if (action === "close-preferences") closePreferences();
    if (action === "open-setup") { stopAnalysis(); exitSelectionMode(); ui.screen = "setup"; render(); window.scrollTo({ top: 0, behavior: "instant" }); }
    if (action === "discard-draft") {
      ui.setupRange = activeConfig.range; ui.setupStart = activeConfig.start; ui.setupEnd = activeConfig.end;
      ui.setupLabels = new Set(activeConfig.labels); ui.setupError = "";
      clearDraft(); render(); showToast("Draft discarded. Current analysis settings restored.");
    }
    if (action === "start-analysis") startAnalysis();
    if (action === "accept-labels") {
      if (embedded && !analyzed) {
        ui.screen = "setupPreferences";
        render();
        window.scrollTo(0, 0);
        main.focus({ preventScroll: true });
      } else {
        completeAnalysis(); goOverview(); showToast("Suggested labels accepted. Your workspace is ready.");
      }
    }
    if (action === "back-to-labels") {
      ui.setupPrefs = Prefs.fromForm(main.querySelector("#setup-preferences-form"), ui.setupPrefs || preferences());
      ui.screen = "suggestedLabels";
      render();
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
    if (action === "cancel-analysis") { stopAnalysis(); ui.screen = "setup"; ui.setupProgress = 0; render(); }
    if (action === "go-list") openList("All");
    if (action === "preview-metric") showMetricGroup(el.dataset.group);
    if (action === "review-metric-emails") { openList("All", ui.overviewGroup); main.focus({ preventScroll: true }); }
    if (action === "chat-suggestion") sendChat(el.dataset.prompt || "");
    if (action === "manage-labels") { ui.bulkModal = false; ui.labelsModal = true; ui.renamingLabel = null; ui.newLabelDraft = ""; renderModal(); document.getElementById("new-label-input")?.focus(); }
    if (action === "draft-email") send("draft", { id });
    if (action === "open-inbox") send("open-inbox");
    if (action === "open-dataset") { ui.datasetModal = true; renderModal(); }
    if (action === "close-dataset") { ui.datasetModal = false; renderModal(); }
    if (action === "export-dataset") exportDataset();
    if (action === "close-labels") { ui.labelsModal = false; ui.mergingLabel = null; ui.renamingLabel = null; renderModal(); }
    if (action === "cancel-reset") { ui.resetModal = false; renderModal(); }
    if (action === "merge-label-start") { ui.renamingLabel = null; ui.mergingLabel = el.dataset.category; renderModal(); document.getElementById("merge-label-target")?.focus(); }
    if (action === "merge-label-cancel") { ui.mergingLabel = null; renderModal(); }
    if (action === "rename-label-start") { ui.mergingLabel = null; ui.renamingLabel = el.dataset.category; ui.renameDraft = el.dataset.category; renderModal(); document.getElementById("rename-label-input")?.focus(); }
    if (action === "rename-label-cancel") { ui.renamingLabel = null; renderModal(); }
    if (action === "undo-change") undoChange();
    if (action === "open-category") openList(el.dataset.category);
    if (action === "quick-filter") { const group = el.dataset.group; ui.listGroup = group==="high" ? "all" : group; ui.priority = group==="high" ? "High" : "All"; ui.selected.clear(); render(); }
    if (action === "switch-category") { ui.category = el.dataset.category; ui.selected.clear(); render(); }
    if (action === "toggle-selection") {
      if (ui.selectingEmails) exitSelectionMode(); else ui.selectingEmails = true;
      render();
      document.getElementById("edit-emails")?.focus();
    }
    if (action === "open-email") openDetail(id);
    if (action === "back-list") { ui.screen = "list"; ui.category = ui.returnCategory; render(); }
    if (action === "review-all-next") {
      resetListFilters();
      ui.review = "Needs review"; ui.sortBy = "date-newest";
      const next = sortedMatchingEmails()[0];
      if (next) openDetail(next.id); else openList("All");
    }
    if (action === "clear-selection") { ui.selected.clear(); render(); }
    if (action === "clear-filters") { resetListFilters(); render(); }
    if (action === "clear-metric-filter") {
      ui.listGroup = "all";
      ui.selected.clear();
      render();
      document.getElementById("mail-search")?.focus({ preventScroll: true });
    }
    if (action === "bulk-open") { if (!ui.selectingEmails || !ui.selected.size) return; ui.bulkCategory = analyzedEmails().find(e=>ui.selected.has(e.id))?.category || configuredLabels()[0] || "Other"; ui.bulkModal = true; renderModal(); }
    if (action === "bulk-confirm") updateSelectedEmails();
    if (action === "close-bulk") { ui.bulkModal = false; renderModal(); }
    if (action === "apply-bulk") {
      if (!configuredLabels().includes(ui.bulkCategory)) { showToast("Please select an enabled category."); return; }
      updateSelectedEmails(ui.bulkCategory);
    }
    if (action === "save-detail") reviewDecision("verified");
    if (action === "flag-detail") reviewDecision("flagged");
    if (action === "check-new-mail" && embedded) {
      const account = incomingMailbox();
      if (!account) return;
      newMailCounts = { ...newMailCounts, [account.id]: (newMailCounts[account.id] || 0) + 1 };
      emails = materializeMail();
      try { localStorage.setItem(NEW_MAIL_KEY, JSON.stringify(newMailCounts)); } catch { /* Keep the new sample email in memory. */ }
      persist();
      render();
      showToast("1 new sample email");
      return;
    }
    if (action === "reset-demo") {
      if (embedded) { send("request-restart"); return; }
      ui.bulkModal = false; ui.labelsModal = false; ui.resetModal = true; renderModal();
    }
    if (action === "confirm-reset") {
      stopAnalysis();
      analyzed = false;
      categories = [...DEFAULT_CATEGORIES]; emails = initialEmails.map(e=>({...sampleMail(e), suggestedCategory:e.category,
        reviewStatus:"pending", includeInDataset:false, history:[]}));
      ui.setupRange = "30"; ui.setupStart = "2026-11-01"; ui.setupEnd = "2026-11-18";
      ui.setupLabels = new Set(DEFAULT_CATEGORIES); ui.setupProgress = 0; ui.setupError = "";
      activeConfig = { range: "30", start: "2026-11-01", end: "2026-11-18", labels: new Set(DEFAULT_CATEGORIES) };
      resetListFilters();
      exitSelectionMode();
      ui.overviewGroup = "high"; ui.undoState = null; ui.screen = "setup"; ui.sortBy = "date-newest"; ui.labelsModal = false; ui.datasetModal = false; ui.resetModal = false; ui.detailNotice = "";
      ui.chat = [{ role: "assistant", text: "Your sample inbox is ready. Ask about priorities, action items, deadlines, or categories." }]; ui.chatDraft = "";
      clearDraft();
      try { localStorage.removeItem(ONBOARD_KEY); } catch { showToast("Unable to clear previous settings in this browser."); }
      persist(); render(); window.scrollTo({ top: 0, behavior: "instant" }); showToast("Demo reset. Begin again with your analysis settings.");
    }
  });

  document.addEventListener("submit", (event) => {
    const formId = event.target.id;
    if (!["assistant-form", "new-label-form", "rename-label-form", "merge-label-form", "preferences-form", "setup-preferences-form"].includes(formId)) return;
    event.preventDefault();
    if (["preferences-form", "setup-preferences-form"].includes(formId)) savePreferences(event.target);
    if (formId === "assistant-form") sendChat(document.getElementById("assistant-input")?.value || ui.chatDraft);
    if (formId === "new-label-form") addLabel();
    if (formId === "rename-label-form") renameLabel();
    if (formId === "merge-label-form") mergeLabel(document.getElementById("merge-label-target")?.value);
  });

  document.addEventListener("change", (event) => {
    const t = event.target;
    if (t.name === "setup-range") { ui.setupRange = t.value; ui.setupError = ""; saveDraft(); render(); return; }
    if (t.classList.contains("setup-label-check")) {
      if (t.checked) ui.setupLabels.add(t.value); else ui.setupLabels.delete(t.value);
      if (categories.includes("Other")) ui.setupLabels.add("Other");
      ui.setupError = ""; saveDraft(); render(); return;
    }
    if (t.id === "setup-start") { ui.setupStart = t.value; saveDraft(); updateDraftSummary(); return; }
    if (t.id === "setup-end") { ui.setupEnd = t.value; saveDraft(); updateDraftSummary(); return; }
    if (t.id === "sort-filter") { ui.sortBy = t.value; ui.selected.clear(); render(); }
    if (t.id === "priority-filter") { ui.priority = t.value; ui.selected.clear(); render(); }
    if (t.id === "review-filter") { ui.review = t.value; ui.selected.clear(); render(); }
    if (t.id === "detail-category") { ui.detailCategory = t.value; render(); document.getElementById("detail-category")?.focus(); }
    if (t.id === "bulk-category") { ui.bulkCategory = t.value; const preview = document.getElementById("bulk-change-preview"); if (preview) preview.textContent = selectedCategoryChange(t.value); }
    if (ui.selectingEmails && (t.id === "select-all" || t.classList.contains("select-mail"))) {
      const ids = t.id === "select-all" ? matchingEmails().map(email => email.id) : [t.dataset.id];
      for (const id of ids) t.checked ? ui.selected.add(id) : ui.selected.delete(id);
      render();
      document.getElementById(t.id)?.focus();
      return;
    }
    if (t.classList.contains("dataset-include")) {
      const e = analyzedEmails().find(x => x.id === t.dataset.id);
      if (!e || !e.reviewed) return;
      const before = snapshot();
      emails = emails.map(x => x.id === e.id ? { ...x, includeInDataset: t.checked } : x);
      recordChange(before, t.checked ? "Example included in the dataset preview." : "Example excluded from the dataset preview.");
    }
  });
  document.addEventListener("input", (event) => {
    if (event.target.id === "assistant-input") { ui.chatDraft = event.target.value; return; }
    if (event.target.id === "new-label-input") { ui.newLabelDraft = event.target.value; return; }
    if (event.target.id === "rename-label-input") { ui.renameDraft = event.target.value; return; }
    if (event.target.id !== "mail-search") return;
    ui.query = event.target.value;
    ui.selected.clear();
    const cursor = event.target.selectionStart;
    render();
    const input = document.getElementById("mail-search");
    input?.focus();
    try { input?.setSelectionRange(cursor,cursor); } catch {}
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && (ui.bulkModal || ui.labelsModal || ui.datasetModal || ui.resetModal)) { ui.bulkModal = false; ui.labelsModal = false; ui.datasetModal = false; ui.resetModal = false; renderModal(); return; }
    if ((event.key === "Enter" || event.key === " ") && event.target.matches('[role="button"][data-action="open-email"]')) { event.preventDefault(); openDetail(event.target.dataset.id); }
  });

  function updateFromInbox(id, patch) {
    const current = analyzedEmails().find(email => email.id === id);
    if (!current) return;
    const next = {};
    if (["High", "Medium", "Low"].includes(patch.priority)) Object.assign(next, { priority: patch.priority, priorityOverride: true });
    if (typeof patch.action_needed === "boolean") next.action_needed = patch.action_needed;
    if (typeof patch.reply_needed === "boolean") {
      next.reply_needed = patch.reply_needed;
      next.replyOverride = true;
    }
    if (typeof patch.deadline === "string" && /^(|\d{4}-\d{2}-\d{2})$/.test(patch.deadline)) next.deadline = patch.deadline;
    if (typeof patch.deadline_ambiguous === "boolean") next.deadline_ambiguous = patch.deadline_ambiguous;
    if (configuredLabels().includes(patch.category) && (current.category !== patch.category || patch.confirm_category)) {
      const category = patch.category;
      Object.assign(next, { category, reviewed: true, includeInDataset: current.reviewed ? current.includeInDataset : true,
        reviewStatus: category === current.suggestedCategory ? "confirmed" : "corrected",
        history: [...current.history, { from: current.category, to: category, action: "Verified in workspace", at: new Date().toISOString() }].slice(-20) });
    }
    if (!Object.keys(next).length) return;
    emails = emails.map(email => email.id === id ? { ...email, ...next } : email);
    if (ui.detailId === id && next.category) ui.detailCategory = next.category;
    // An earlier undo snapshot cannot overwrite a later change from the inbox.
    ui.undoState = null;
    persist();
    render();
  }
  if (embedded) {
    window.addEventListener("message", event => {
      if (event.source !== window.parent || event.data?.channel !== "modelos-workspace") return;
      const { type, id, patch } = event.data;
      if (type === "sync") syncInbox();
      if (type === "mailboxes") {
        const changed = mailboxScope !== event.data.scope;
        mailboxScope = event.data.scope;
        mailboxes = event.data.accounts;
        emails = materializeMail();
        if (changed) {
          ui.preferencesOpen = false;
          ui.datasetModal = false;
          ui.labelsModal = false;
          ui.undoState = null;
          resetListFilters();
          exitSelectionMode();
          ui.overviewGroup = "focus";
          ui.chatDraft = "";
          ui.chat = [{ role: "assistant", text: "Ask about priorities, replies, or training examples." }];
          if (["analyzing", "suggestedLabels", "setupPreferences"].includes(ui.screen)) {
            ui.setupPrefs = null;
            stopAnalysis();
            ui.screen = "setup";
          }
        }
        syncInbox();
        render();
      }
      if (type === "reply-status") {
        savedDrafts = new Set(event.data.drafts);
        sentReplies = new Set(event.data.sent);
        if (ui.screen === "list") render();
      }
      if (type === "go-overview" && analyzed) goOverview();
      if (type === "setup") {
        stopAnalysis(); exitSelectionMode(); ui.screen = "setup"; render(); window.scrollTo(0, 0);
      }
      if (type === "patch" && patch) updateFromInbox(id, patch);
      if (type === "reset-demo") {
        stopAnalysis();
        try {
          for (const key of [STORAGE_KEY, ONBOARD_KEY, DRAFT_KEY, NEW_MAIL_KEY, PREFERENCES_KEY]) localStorage.removeItem(key);
          send("reset-complete", { ok: true });
        } catch {
          send("reset-complete", { ok: false });
        }
      }
    });
  }
  render();
  syncInbox();
})();
