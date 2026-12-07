/* Synthetic inbox threads and their independent sent history. */
(() => {
  const threads = [
    ["Dr. Elena Park", "Professors", "Reading notes for office hours", "Have a look at the notes on the last two chapters before our office hours.", 16, "Medium", "Dear Dr. Park, thank you for sharing the notes. I reviewed the last two chapters and will bring my questions. Kind regards, Bella"],
    ["Sam Okafor", "Teammates", "Friday lab meeting agenda", "Could you confirm that the pilot results are on the agenda for Friday?", 16, "Medium", "Hi Sam, I added the pilot results to Friday’s agenda. Thanks, Bella"],
    ["Jamie Patel", "Teammates", "Engineering handoff", "Please let me know when the revised mockups will be ready.", 15, "Medium", "Hi Jamie, the mockups are in the shared project folder. The two annotated screens still need a review. Best, Bella"],
    ["Aunt Rose", "Friends & Family", "Dinner last Sunday", "Thanks again for coming to dinner. Did you leave your scarf here?", 15, "Low", "Hey Rose, that’s my scarf! I can grab it when I stop by next. Love, Bella"],
    ["Nina Williams", "Recruiters", "Portfolio link received", "Thanks for applying. Can you share a direct link to your most recent portfolio?", 15, "Medium", "Dear Nina, here is the updated portfolio I mentioned. Thank you for taking a look. Best regards, Bella"],
    ["Dr. James Wilson", "Professors", "Methods seminar follow-up", "Could you send the title of the paper you brought up in our discussion?", 14, "Medium", "Dear Dr. Wilson, I sent the citation in the shared notes. Thank you for the discussion. Kind regards, Bella"],
    ["Morgan Lee", "Friends & Family", "Photos from the walk", "Can I share a few of the photos from our walk in the group chat?", 14, "Low", "Hey Morgan, of course! Could you send me the one near the bridge too? Thanks, Bella"],
    ["Taylor Brooks", "Recruiters", "Interview scheduling confirmation", "Can you confirm that the time on your interview invitation works?", 14, "Medium", "Dear Taylor, I received the invitation and can confirm the scheduled time. Thank you, Bella"],
    ["Prof. Amelia Scott", "Professors", "Feedback on your first outline", "Please take a pass at the research question before our next discussion.", 20, "High", "", true],
    ["Design Studio", "Teammates", "Review requested for the prototype", "Could you review the onboarding screen and flag anything unclear?", 20, "Medium", "", true],
    ["Campus Library", "Organizations", "Study room reservation confirmed", "Your reservation for the second-floor study room is confirmed.", 20, "Low"],
    ["Nora James", "Friends & Family", "A quick favor for Saturday", "Could you water my plants while I’m out this weekend?", 19, "Medium", "Hey Nora, I can stop by Saturday morning. Could you leave the watering can by the door? Thanks, Bella"],
    ["Travel Alerts", "Automated Emails", "Your trip receipt", "Your receipt for the train booking is ready in your account.", 19, "Low"],
    ["Arts Center", "Organizations", "Student gallery opening", "The student gallery opens Friday evening. Admission is free.", 19, "Low"],
    ["Devin Reed", "Recruiters", "Availability for a screening call", "Can you send two times when you could talk next week?", 19, "High", "Dear Devin, I’m available Tuesday at 11 AM or Wednesday at 2 PM. Please let me know which works for you. Best regards, Bella"],
    ["Prof. Imani Reed", "Professors", "Annotated bibliography deadline", "Please upload the annotated bibliography by the end of the month.", 18, "High", "", false, "2026-11-30"],
    ["Chris Park", "Teammates", "Shared notes from the client call", "I added the open questions from this morning to the shared notes.", 18, "Low"],
    ["Riley Chen", "Friends & Family", "Coffee sometime next week?", "I’ll be in town next week. Want to grab coffee?", 18, "Low", "Hey Riley, I’d love to. Would Thursday afternoon work? Bella"],
    ["Campus IT", "Organizations", "Scheduled network maintenance", "The campus network will have a short service window Saturday morning.", 18, "Low"],
    ["Design Jobs Digest", "Automated Emails", "Five new design roles", "Here are the roles added to your saved search this week.", 18, "Low"],
    ["Parcel Desk", "Other", "Package ready to pick up", "Your package is at the lobby desk and can be collected until 7 PM.", 17, "Medium"],
    ["Dr. Leo Shah", "Professors", "Guest lecture reading", "I’ve posted the optional reading for the guest lecture in the course folder.", 17, "Low"],
    ["Jordan Lee", "Teammates", "Which deck should we present?", "Can you tell me which deck we should use for the client demo?", 17, "High", "", true],
    ["Avery Lewis", "Recruiters", "Research internship update", "We’re still reviewing applicants and expect to share decisions next week.", 17, "Low"],
    ["Mia Patel", "Friends & Family", "Restaurant ideas", "Any preferences for where we go for dinner next weekend?", 16, "Low", "", true],
    ["Department Office", "Organizations", "Spring course planning", "The department’s spring course list is open for planning.", 16, "Medium"],
    ["Software Notices", "Automated Emails", "Monthly account summary", "Your monthly account activity summary is available.", 16, "Low"],
    ["Prof. Grace Kim", "Professors", "Pick a project check-in slot", "Please reply with your preferred slot before the end of this week.", 15, "High", "Dear Professor Kim, I’d prefer the Thursday morning slot if it’s still open. Thank you, Bella"],
    ["Ellis Martin", "Teammates", "File names for the submission", "Should we put our team name at the start of each file?", 15, "Medium", "Hi Ellis, yes. I’ll rename the deck to match the rest of our files. Thanks, Bella"],
    ["Career Fair Team", "Organizations", "Career fair arrival details", "Check-in opens at nine. Bring your student ID to the south entrance.", 15, "Low", "Hi Career Fair Team, thank you for the details. I’ll check in at the south entrance. Best, Bella"],
    ["Cameron Wells", "Recruiters", "Position filled", "The role has been filled. We appreciate the time you spent speaking with us.", 15, "Low"],
    ["Transcription Service", "Automated Emails", "Your transcript is ready", "The transcript you requested is now available for download.", 14, "Low"],
    ["Ben Ford", "Friends & Family", "Tickets for Sunday", "I found two seats for Sunday’s show. Do you want the second one?", 14, "Medium", "", true],
    ["Dana Torres", "Teammates", "Updated testing script", "I shortened the walkthrough and added an optional follow-up task.", 13, "Medium"],
    ["Science Museum", "Organizations", "Evening talk on data visualization", "The talk starts at six, with a short demonstration beforehand.", 13, "Low"],
    ["Alumni Network", "Organizations", "Mentoring session registration", "Registration for the next mentoring session is now open.", 12, "Low"],
    ["Model OS Weekly", "Automated Emails", "Your weekly product digest — Nov 9", "Last week’s product updates and community news.", 9, "Low"],
    ["Dr. Alice Wu", "Professors", "Office hours moved online", "This week’s office hours will take place online at the usual time.", 11, "Low"],
  ];

  const additions = [
    ["Dr. Maya Chen", "Professors", "Research meeting — location update", "Could you confirm you saw the new room for Thursday’s meeting? We’ll be in Room 220.", 20, "High", "", true],
    ["Brooke", "Teammates", "One last check before the demo", "Could you check the revised prototype and let me know whether the draft flow is ready?", 20, "High", "", true],
    ["Family", "Friends & Family", "Photo from the weekend", "We found the group photo and thought you’d like a copy.", 20, "Low"],
  ];

  function mockThread([sender, category, subject, summary, day, priority, sentReply, replyNeeded, deadline], index) {
    return {
      id: "m" + (index + 13), sender, category, subject, summary, priority, sentReply: sentReply || "",
      action_needed: Boolean(replyNeeded || deadline), reply_needed: Boolean(replyNeeded), deadline: deadline || "",
      date: "Nov " + day, address: sender === "Model OS Weekly" ? "updates@modelosai.net" : sender.toLowerCase().replace(/[^a-z]+/g, ".").replace(/\.$/, "") + "@example.com",
      body: "Hi Bella,\n\n" + summary + "\n\n" + sender,
    };
  }
  window.ModelOSSampleThreads = {
    initial: threads.map(mockThread),
    newMail: additions.map((thread, index) => mockThread(thread, threads.length + index)),
  };
})();
