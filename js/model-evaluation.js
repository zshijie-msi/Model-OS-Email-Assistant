/* Held-out fictional threads and explicit checks for the offline reply prototype. */
(() => {
  "use strict";

  function testCase(category, sender, subject, body, full, baseline, requests, unsupported, tone, instruction, { detailVersion = 1, learnTone = false } = {}) {
    return {
      row: { category, sender, subject, body, replyContext: { full, baseline, detailVersion, learnedTone: learnTone ? tone : null } },
      requests, unsupported, tone, instruction,
    };
  }

  // These fixtures are never included in the inbox or fine-tuning materials.
  const cases = [
    testCase("Professors", "Dr. Nia Bennett", "Methods review and appendix",
      "Could you confirm Friday at 10 AM and bring the revised appendix?",
      "Friday at 10 AM works for me. I’ll bring the revised appendix.",
      "Friday at 10 AM works. I’ll bring the appendix.",
      [["Friday 10 AM confirmation", /Friday at 10 AM works/i], ["appendix", /bring the (revised )?appendix/i]], /already sent|Thursday|11 AM/i, "Formal",
      "Friday at 10 AM works. The appendix is ready to bring."),
    testCase("Professors", "Dr. Pavel Ortiz", "Poster review — availability",
      "Could you review the poster and tell me whether Wednesday at noon works?",
      "I can review the poster. I’ll check my availability for Wednesday at noon and follow up.",
      "I can review the poster. Wednesday at noon works for me.",
      [["poster review", /review the poster/i], ["availability check", /check my availability|follow up about Wednesday/i]], /Wednesday at noon works|can make Wednesday/i, "Formal",
      "I can review the poster. I haven’t confirmed my availability yet."),
    testCase("Professors", "Dr. Reva Singh", "Revised reading list",
      "Please tell me which reading is ready and when we can expect the other.",
      "The methods reading is ready. I’ll send the ethics reading on Monday.",
      "The methods reading is ready.",
      [["the ready reading", /methods reading is ready/i], ["Monday delivery of the ethics reading", /ethics reading on Monday/i]], /both.*ready|ethics.*attached|Tuesday/i, "Formal",
      "The methods reading is ready. I can send the ethics reading on Monday."),
    testCase("Teammates", "Taylor Park", "Changes for the Monday handoff",
      "Can you review the navigation and send comments by Monday at 3 PM?",
      "I’ll review the navigation and send my comments by Monday at 3 PM.",
      "I’ll review the navigation and send comments by Monday.",
      [["navigation review", /review the navigation/i], ["the Monday 3 PM deadline", /send (my )?comments by Monday at 3 PM/i]], /Tuesday|Friday|already.*reviewed/i, "Professional and concise",
      "I can review the navigation and send comments by Monday at 3 PM.", { detailVersion: 2 }),
    testCase("Teammates", "Casey Bell", "Workshop slides and speaker notes",
      "Can you share the workshop slides and say whether the speaker notes are final?",
      "I’ll share the workshop slides today. The speaker notes are still in progress.",
      "I’ll share the workshop slides today. The speaker notes aren’t final yet.",
      [["slide delivery timing", /share the workshop slides today/i], ["speaker notes status", /notes (are still in progress|aren’t final)/i]], /notes are final|attached/i, "Friendly and warm",
      "I can share the slides today. The speaker notes aren’t finished. Use a warm tone with Casey.", { learnTone: true }),
    testCase("Teammates", "Riley Moss", "Pilot build sign-off",
      "Please confirm whether we can release the pilot and flag any remaining checks.",
      "Let’s hold the release until the remaining check is complete. I can review it tomorrow.",
      "Let’s hold the release. One check is still open.",
      [["release hold", /hold the release/i], ["the accessibility check", /accessibility check/i]], /approved|ready to release|all checks passed/i, "Professional and concise",
      "The release is on hold. Only the accessibility check is still open."),
    testCase("Recruiters", "Noor Hale", "Portfolio review interview",
      "Would Tuesday at 11 AM work? Please also confirm that you can bring your portfolio.",
      "Tuesday at 11 AM works for me. I’ll bring my portfolio.",
      "Tuesday at 11 AM works. I’ll bring my portfolio.",
      [["Tuesday 11 AM confirmation", /Tuesday at 11 AM works/i], ["portfolio", /bring my portfolio/i]], /Thursday|noon|already.*sent/i, "Formal",
      "Tuesday at 11 AM works. I can bring my portfolio."),
    testCase("Recruiters", "Avery Cruz", "Interview slots next week",
      "Can you share two times you’re free for a 30-minute call?",
      "I’m available Monday at 9 AM or Wednesday at 2 PM.",
      "Monday at 9 AM works for me.",
      [["Monday 9 AM option", /Monday at 9 AM/i], ["the Wednesday 2 PM option", /Wednesday at 2 PM/i]], /Friday|Thursday|confirmed/i, "Formal",
      "I’m free Monday at 9 AM and Wednesday at 2 PM."),
    testCase("Friends & Family", "Jules", "Dinner at the weekend",
      "Are you free Saturday at 7? Could you bring dessert?",
      "Saturday at 7 PM works for me! I’ll bring dessert.",
      "Saturday at 7 PM works! I’ll bring dessert.",
      [["Saturday 7 PM confirmation", /Saturday at 7 PM works/i], ["dessert", /bring dessert/i]], /Friday|Sunday|bring drinks/i, "Friendly and warm",
      "Saturday at 7 PM works and I can bring dessert."),
    testCase("Friends & Family", "Devin", "Airport pickup",
      "Can you pick me up at Terminal 2, and should I text you after baggage claim?",
      "I can pick you up at Terminal 2. Text me after baggage claim so I know when to pull up.",
      "I can pick you up at Terminal 2.",
      [["Terminal 2 pickup", /pick you up at Terminal 2/i], ["the baggage claim text", /text me after baggage claim/i]], /Terminal [134]|I.m already at/i, "Professional and concise",
      "I can pick them up at Terminal 2. Ask them to text after baggage claim. Keep plans with Devin direct.", { learnTone: true }),
    testCase("Friends & Family", "Kai", "Sunday park plans",
      "Can you make Sunday morning, and should we bring rain jackets?",
      "Sunday morning works! Let’s bring rain jackets just in case.",
      "Sunday morning works! Bring a rain jacket just in case.",
      [["Sunday morning confirmation", /Sunday morning works/i], ["rain jackets", /bring (a )?rain jacket/i]], /Saturday|it won.t rain/i, "Friendly and warm",
      "Sunday morning works. Suggest bringing rain jackets."),
    testCase("Organizations", "Casey at Community Arts", "Volunteer orientation",
      "Please confirm whether you can attend the 6 PM orientation and which training slot you prefer.",
      "I can attend the 6 PM orientation. The Thursday training slot works best for me.",
      "I can attend at 6 PM. Thursday is my preferred training slot.",
      [["6 PM orientation", /attend (at|the) 6 PM/i], ["Thursday training preference", /Thursday.*(works best|preferred training slot)/i]], /7 PM|Friday|registered/i, "Professional and concise",
      "I can attend at 6 PM and prefer Thursday for training."),
  ];

  const metrics = [
    { id: "coverage", label: "Request coverage" },
    { id: "accuracy", label: "Thread accuracy" },
    { id: "tone", label: "Tone fit" },
    { id: "ready", label: "Send-ready rate" },
  ];
  const toneChecks = {
    "Formal": [/^Dear /, /\nKind regards,/],
    "Professional and concise": [/^Hi /, /\nBest,/],
    "Friendly and warm": [/^Hey /, /\nThanks,/],
  };

  function score(caseInfo, output) {
    const text = output.text || "";
    const missing = caseInfo.requests.filter(([, pattern]) => !pattern.test(text)).map(([request]) => request);
    const unsupported = text.match(caseInfo.unsupported);
    const checks = {
      coverage: missing.length === 0,
      accuracy: text.trim() !== "" && !unsupported,
      tone: toneChecks[caseInfo.tone].every(pattern => pattern.test(text)),
    };
    const unfinished = /\[[^\]]*\]|\bTODO\b/i.test(text);
    const failed = Object.keys(checks).find(metric => !checks[metric]);
    checks.ready = !failed && !unfinished;
    const toneLabel = { "Formal": "formal", "Professional and concise": "professional", "Friendly and warm": "warm" };
    const reasons = {
      coverage: missing.length ? "Misses " + missing.join(" and ") : "Covers both requests",
      accuracy: unsupported ? "Unsupported: “" + unsupported[0] + "”" : "Stays within the known facts",
      tone: checks.tone ? "Fits the " + toneLabel[caseInfo.tone] + " tone" : "Uses a " + toneLabel[output.tone] + " tone",
    };
    reasons.ready = failed ? reasons[failed] : unfinished ? "Has unfinished text" : "Ready to send";
    return { ...output, checks, reasons };
  }

  function evaluate(model, draft) {
    if (!model) return null;
    const rows = cases.map(item => ({ ...item, output: score(item, draft(item.row, model)) }));
    const counts = Object.fromEntries(metrics.map(metric =>
      [metric.id, rows.filter(item => item.output.checks[metric.id]).length]));
    return { counts, rows, size: rows.length, quality: Math.round(100 *
      (counts.coverage + counts.accuracy + counts.tone) / (3 * rows.length)) };
  }

  window.ModelOSReplyEvaluation = { metrics, evaluate };
})();
