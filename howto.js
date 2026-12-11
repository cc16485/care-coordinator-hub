/* =============================================================================
   HOW-TO FOR CARE COORDINATORS (2026-11-13; her ask: "build out a very clear how to for telling care coordinators what
   to do - maybe best to put them all in their own tab and sub tabs in the operations board")
   One pill, "How-to", on the Operations Board row (Today). Inside it, seven sub tabs: Your day, New families,
   Scheduling, Clients, Caregivers, When something goes wrong, Programs. Each sub tab is a short list of cards: when
   it happens, the steps with the Hub's own button names, our rules, and what done looks like.
   It is NOT a second procedure library. The written procedures stay in SOPs > Procedures (app_data sop_library, the
   owner publishes them); each sub tab lists the published ones for its moment and opens them there. The full
   payor steps stay on SOPs > Payors & Programs.
   2026-12-11 (her "Yes, start", simplify the Hub): rewritten for how the office works now. Shifts, open shifts, call-offs,
   write-ups, caregiver check-ins and training records are in AxisCare; the Hub no longer fills shifts. Scheduling cards now
   say what to do in AxisCare, and links to removed tabs (Caregiver Matching, How scheduling works, Care Match, Training
   Platform, Team Meetings) are gone.
   Reads only; nothing here sends or saves. The rules quoted are hers (dates in the comments beside each).
   ============================================================================= */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = (tab, label) => '<a href="javascript:void(0)" onclick="switchTab(\'' + tab + '\')" style="font-weight:700;color:var(--teal);">' + label + '</a>';
  const ax = (label) => '<b>AxisCare: ' + label + '</b>';   /* 2026-12-11: scheduling steps happen in AxisCare, not the Hub */
  const b = (s) => '<b>' + s + '</b>';

  const VIEWS = [
    ['day', 'Your day'], ['families', 'New families'], ['scheduling', 'Scheduling'], ['clients', 'Clients'],
    ['caregivers', 'Caregivers'], ['wrong', 'When something goes wrong'], ['programs', 'Programs'], ['reports', 'Reports'],
  ];
  /* sub tab -> the SOP Library moments whose published procedures are listed under it */
  const MOMENTS = { day: ['office'], families: ['lead', 'assess'], scheduling: [], clients: ['ongoing', 'ending'], caregivers: ['caregivers'], wrong: ['wrong'], programs: [], reports: [] };

  const LEAD = {
    day: 'Start on the Operations Board and work it top to bottom. Care or safety comes first. If something needs a person, it is on the board.',
    families: 'From the first call to the first shift. Sound like us: warm, local and helpful. Never promise what we do not control, such as a start date or a certain caregiver.',
    scheduling: 'Shifts, open shifts, call-offs and finding cover all happen in AxisCare. The Hub does not fill shifts. Caregivers see open shifts in their AxisCare app and ask for the ones they want.',
    clients: 'Keeping every client well looked after between visits. Families should trust Caring Companions, not one caregiver.',
    caregivers: 'From applicant to working caregiver, and looking after the ones we have. Once someone is hired, their training, certifications, check-ins and write-ups live in AxisCare.',
    wrong: 'Safety first, then tell the right people, then write it down the same day.',
    programs: 'Knowing who pays is your job. You help each family sign up for the right program.',
    reports: 'AxisCare\'s lists and reports show who needs what: which visits have nobody, which caregiver notes need a call, which visits will not bill, whose checks are expiring. Pull them at the same times every day and every Monday. All reports are under ' + b('Reports') + ' in AxisCare.',
  };

  /* Each card: t title, when, steps[], rules[] (ours), done */
  const CARDS = {
    day: [
      { t: 'When your shift starts', when: 'First thing, before anything else.', steps: [
          'Open ' + go('mywork', 'Today: Operations Board') + '.',
          'Read the handoff from the last shift at the top and tap ' + b('Got it') + '.',
          'Check ' + ax('open shifts') + ' for the next two days. Those come first.',
          'Work the lanes in this order: ' + b('Care today') + ', then ' + b('Waiting on us') + ', then ' + b('Batches') + '.',
          'Open ' + go('callfollowups', 'Operations Board: AI call reader') + ' and ' + go('inbox', 'Operations Board: Inbox') + ' for anything that came in overnight.' ],
        done: 'Nothing is left in Care today, and everyone in Waiting on us has heard from us or has a day we will call.' },
      { t: 'Working a card', when: 'Every card on the board.', steps: [
          'Each card has one button that says what to do: ' + b('Call back') + ', ' + b('Confirm times') + ', ' + b('Read the note') + ', ' + b('Countersign') + ', ' + b('Fix the send') + ' and so on. Press it and do that one thing.',
          'When it is finished, press ' + b('Done') + '.',
          'It is nobody\'s yet and you can do it: press ' + b('Take it') + '.',
          'It cannot be done today: press ' + b('Later this week') + ' so it comes back.',
          'You are stuck: press ' + b('Ask for help') + ' on the card. The person you ask sees it on their board.',
          'You need to talk it through: write in the card\'s conversation. ' + b('Ask') + ' a question, ' + b('Assign') + ' a step, or ' + b('Pin as the decision') + '.' ],
        rules: [ 'One owner per card. If it is not yours, hand it to the person who owns that part of the work. Do not leave it sitting.',
                 'Thanks or praise for a caregiver or the office goes in the Kind Words jar, not on a work card.' ],
        done: 'The card is closed, or it has an owner and a day.' },
      { t: 'Calls and texts to answer', when: 'A missed call, a voicemail or a text that needs a person.', steps: [
          'They are in the ' + b('Waiting on us') + ' lane, and on ' + b('Follow-ups') + '.',
          'Press ' + b('Call or text') + ' and answer them.',
          'A new family: press ' + b('Make this a lead') + '. A wrong number or a sales call: ' + b('Not for us') + '.',
          'Press ' + b('Done') + ' when they have their answer.' ],
        rules: [ 'Call from the office line with the Hub\'s Call buttons, not from your own cell.',
                 'Following up with a family is your call. The Hub sends one "we got your message" note by itself and nothing after that.' ],
        done: 'Nobody is waiting on us without knowing when they will hear back.' },
      { t: 'Something comes up that is not on the board', when: 'A phone call, a walk-in, something a caregiver tells you.', steps: [
          'A new family asking about care: press ' + b('＋ Add Lead') + ' at the top of any page.',
          'A worry about a client or their care: press ' + b('＋ Report a concern') + ' at the top of any page. It asks four questions and puts it on the right person\'s list.',
          'Anything else that needs doing: press ' + b('＋ Work') + ' at the top, say who it is about, and give it an owner and a day.' ],
        done: 'It is written down where the next person will see it.' },
      { t: 'When your shift ends', when: 'Before you leave.', steps: [
          'Press ' + b('End my shift') + ' at the top of any page.',
          'Write what is still open and what the next person must know.',
          'Press ' + b('Post my handoff') + '.' ],
        done: 'The next person can pick up without calling you.' },
      { t: 'Every week', when: 'Mondays, and before the team meeting.', steps: [
          'Monday: look at ' + ax('open shifts') + ' for the whole week, so nothing is a surprise on Friday.',
          'Look at ' + b('Older than a week') + ' at the bottom of the board and clear it.' ] },
    ],

    families: [
      { t: 'The first call', when: 'A family calls, texts, or sends a form.', steps: [
          'Press ' + b('＋ Add Lead') + ' at the top of any page. The call screen walks you through the call.',
          'Get a phone number or an email. A lead cannot be saved without one.',
          'Listen first. Then ask the five program questions: a veteran or the spouse of one? A long-term care insurance policy? Dementia, with traditional Medicare? On Medicaid? If none of those, it is private pay.',
          'On Medicaid: tell them about our sister company, Caring Companions Consumer Directed Services, 417-218-2888, caringcds.com.',
          'Press ' + b('Fill from the call') + ' if the call was recorded, check what it filled in, then ' + b('Save lead') + '.',
          'Before you hang up, agree on the next step and press ' + b('Set follow-up') + ' or ' + b('Schedule assessment') + '.' ],
        rules: [ 'Warm, local, confident and helpful. Not salesy.',
                 'Never promise a start date, a certain caregiver, or how fast a program will approve them.',
                 'Minimum hours questions: point them to the client app. App visits depend on a caregiver being free, so they are never promised.' ],
        done: 'The lead is saved with who pays, and it has a follow-up day or an assessment booked.' },
      { t: 'Following up', when: 'A lead who has not decided.', steps: [
          'Open ' + go('leadsstarts', 'Leads: Leads board') + '. Work ' + b('Need you now') + ' first, then ' + b('Scheduled') + '. ' + b('Waiting') + ' is waiting on them.',
          'Press ' + b('Call') + ' or ' + b('Text back') + '. After a call, press ' + b('Log call') + ' and write what they said.',
          'Set the next ' + b('Set follow-up') + ' day before you leave the lead.' ],
        rules: [ 'There are no automatic day 1 or day 3 texts. Every family is different, so you decide when to reach out.',
                 'Say "I promised I would call," not "you asked us to."' ],
        done: 'Every open lead has a next day on it.' },
      { t: 'Booking the assessment', when: 'They want us to come out.', steps: [
          'The five program questions must be answered first. They show red on the lead until they are.',
          'Press ' + b('Schedule assessment') + ' on the lead, or ' + b('Book the assessment visit') + ' on their profile.',
          'Pick the folder for their level from ' + go('docfolders', 'SOPs: Client Folders') + ' and put it together before you go.' ],
        done: 'The visit is on the calendar and the folder is ready.' },
      { t: 'The home visit', when: 'The day of the assessment.', steps: [
          'Open the lead and press ' + b('Start the visit') + '.',
          'Go through the care needs with the client and family. Confirm who pays.',
          'The Client Care Agreement is signed on the tablet at the visit. A family member who is not there can sign from home with a 6-digit code. The code can be sent at any hour, because they asked for it.',
          'Press ' + b('Finish the visit') + '.' ],
        rules: [ 'The assessment sets the care plan. Do not promise hours or a schedule before it.' ],
        done: 'The visit is finished in the Hub and the agreement is signed or on its way.' },
      { t: 'They said yes', when: 'The family wants to start.', steps: [
          'Press ' + b('They said yes') + ' on the lead.',
          'They move to ' + go('soc', 'Client Care: Getting ready, Before staffing') + '. Finish each step listed there.',
          'Put the first shifts on the schedule in AxisCare. Shifts with nobody on them show as open shifts in the caregivers\' AxisCare app.',
          'Call caregivers who fit and confirm the one who says yes in AxisCare.',
          'Call the family with who is coming and when. Then send the family the caregiver\'s profile: on the caregiver\'s page in ' + go('cgdir', 'Caregivers: Directory') + ', press ' + b('Introduce to a family') + '.' ],
        rules: [ 'Introduce the team, not one person. On low-hour clients never promise the same caregiver every time.' ],
        done: 'Every Before staffing step is done and the first shift is on the schedule.' },
      { t: 'The first shift, and the days after', when: 'A new client\'s first week.', steps: [
          'Watch ' + go('clientqueue', 'Client Care: Getting ready, First shift') + ' on the day.',
          'Call the family 1 to 3 days after the first shift. It shows on the board as a first shift follow-up.',
          'Read any family check-in answers in ' + go('clientcheckins', 'Client Care: Check-ins') + '. Anything about how the caregiver and client are getting along goes in a note on the client in AxisCare.' ],
        done: 'The first shift happened, the family has been called, and the check-in is logged.' },
    ],

    scheduling: [
      { t: 'A caregiver calls off', when: 'Any time a caregiver cannot work a shift.', steps: [
          'Thank them for calling and make sure the client is safe today.',
          'In ' + ax('the visit') + ', record the call-off with the right reason. The shift becomes an open shift that caregivers see in their app.',
          'Call caregivers who fit from the office line. When one says yes, put them on the visit in AxisCare.',
          'Tell the client or family who is coming and when.',
          'Still nobody: tell an owner. The coordinator on duty may need to cover it in person.' ],
        rules: [ 'Never ask a caregiver to cover a shift when AxisCare shows them working or scheduled at that time.',
                 'Taking a caregiver off a shift is not a call-off. The client may have cancelled, or time off was approved. Unassign them in AxisCare with the right reason.',
                 'A caregiver with no availability on file is unknown, not free. Ask them.',
                 'Caregivers call (417) 234-8494, day or night. There is no separate after-hours number.' ],
        done: 'The shift has a caregiver in AxisCare, and the client knows.' },
      { t: 'Nobody clocked in, or out', when: 'A shift started and there is no clock-in, or it ended with no clock-out.', steps: [
          'Find the visit in AxisCare.',
          'Call the caregiver from the office line.',
          'They cannot work: treat it as a call-off (the card above).',
          'The visit happened but the times are missing: call the client to confirm the times, then fix the visit in AxisCare.' ],
        done: 'The visit has real times, or it has cover.' },
      { t: 'A visit needs to change', when: 'A different day, time or caregiver.', steps: [
          'Ask the client or family first. Many changes need their yes.',
          'Then change the visit in AxisCare.',
          'Then confirm with the caregiver.',
          'A new caregiver for this client: send the family their profile with ' + b('Introduce to a family') + ' on the caregiver\'s page in ' + go('cgdir', 'Caregivers: Directory') + '.' ],
        done: 'The client agreed, AxisCare shows it, the caregiver knows, and the family has met the new caregiver\'s profile.' },
      { t: 'A new client, or regular hours to fill', when: 'A new start, or a regular shift with nobody on it.', steps: [
          'Put the shifts on the schedule in AxisCare. Unfilled shifts show as open shifts in the caregivers\' app.',
          'Call caregivers who fit. PRN caregivers look at AxisCare open shifts too.',
          'Confirm the caregiver in AxisCare and tell the family.' ],
        done: 'Every regular shift has a name on it in AxisCare.' },
      { t: 'Everything else in scheduling', when: 'Which AxisCare reason to pick, cancelled visits, and anything not on these cards.', steps: [
          'Check the written procedures on ' + go('sops', 'SOPs: Procedures') + '.',
          'Still not sure: ask an owner before you change the schedule.' ] },
    ],

    clients: [
      { t: 'Check-ins and plan reviews', when: 'Every week.', steps: [
          'Open ' + go('clientsboard', 'Client Care: Clients') + '.',
          'Press ' + b('Due this week') + '. Then ' + b('Check-ins') + ' and ' + b('Plan reviews') + ' to see each list.',
          'Call the client or family, ask how care is going, and log it on the client.',
          'A worry they raise: write it down on the check-in, and press ' + b('＋ Report a concern') + ' at the top of the page if someone needs to act.' ],
        done: 'Nothing is left in Due this week.' },
      { t: 'A client needs something', when: 'A family request, a concern, or a check-in that raised one.', steps: [
          'On ' + go('clientsboard', 'Clients') + ', press ' + b('Needs something') + ', ' + b('Concerns') + ' and ' + b('Family requests') + '.',
          'Open the client, read what was asked, and call them back.',
          'Write what you did on the client so the next person sees it.' ],
        done: 'The family has an answer and the client\'s history shows it.' },
      { t: 'Family Circles and feedback', when: 'The board shows "Family Circles need a look" or new feedback.', steps: [
          'Press ' + b('Open Family Circles') + ' or ' + b('Open Feedback') + ' on the board row.',
          'On ' + go('fccheck', 'Client Care: Family Circles') + ', tick ' + b('texts ok') + ' for each family member who agreed to texts, and check that everyone with HIPAA has had the AxisCare login email.',
          'Read each one. Answer the family, or pass praise to the Kind Words jar.',
          'A happy family: on ' + go('feedback', 'Referrals & Marketing: Feedback') + ' press ' + b('Copy message') + ', send it from the office line, then press ' + b('I asked') + '.' ],
        done: 'The board row is gone.' },
      { t: 'Pausing or ending care', when: 'A hospital stay, a move, or the family stops care.', steps: [
          'Open the client and press ' + b('Pause care') + ' or ' + b('End care') + '. ' + b('Resume care') + ' brings them back.',
          'Follow the written procedure under Ending care below. If none is listed, ask an owner before you promise the family anything.',
          'Take their visits off the schedule in AxisCare with the right reason.' ],
        done: 'The Hub and AxisCare both show the same thing, and the family knows what happens next.' },
    ],

    caregivers: [
      { t: 'A new applicant', when: 'Someone applies.', steps: [
          'Open ' + go('applicants', 'Recruit & Onboard: Applicants') + '.',
          'New caregivers must be 21 or older.',
          'Book the interview. Interviews are in person at our office.',
          go('apjourney', 'Applicant journey') + ' shows every message and screen an applicant gets, so you know what they have already been told.' ],
        rules: [ 'Say "interview" and "background checks." Keep it simple.',
                 'Never talk about pay on the screens that ask about their experience.' ],
        done: 'The applicant has an interview time, or a clear no.' },
      { t: 'Interview, offer and checks', when: 'After they apply.', steps: [
          'The row runs left to right: ' + go('interviews', 'Interviews') + ', ' + go('cgbackground', 'Onboarding') + ', ' + go('orientprog', 'Orientation') + '.',
          'After the interview, record how it went and make the offer from Onboarding.',
          'Run the background checks from Onboarding. Anyone in the office can show an applicant\'s Social Security number or birth date when a check needs it. Every time is logged.',
          'Office steps that are waiting show on the board under ' + b('Hiring steps waiting on the office') + '. Press ' + b('Countersign') + ' or ' + b('Next step') + '.' ],
        done: 'Every check is back clear and every office step is signed.' },
      { t: 'Orientation and training', when: 'Before their first shift.', steps: [
          'Only the 2-hour Agency Orientation is required.',
          'Orientation, training, driving and every certification are recorded in AxisCare, on the caregiver\'s Compliance tab.' ],
        done: 'Orientation is finished and shows on their AxisCare Compliance tab.' },
      { t: 'A concern about a caregiver', when: 'Lateness, a complaint, something a client said.', steps: [
          'Write it as a Caregiver Coaching note on their AxisCare profile (Notes), starting with CAREGIVER COACHING. Write what happened and what you agreed.',
          'Write-ups are done by the owners in AxisCare. Tell Samantha or Zachary what happened.',
          'Hurt at work: press ' + b('+ New work injury report') + ' the same day.' ],
        done: 'It is written down and the caregiver knows where they stand.' },
      { t: 'Where caregiver records live', when: 'You need a caregiver\'s details.', steps: [
          'AxisCare: the schedule, availability, certifications, driving, training, check-ins and write-ups.',
          go('cgdir', 'Caregivers: Directory') + ' in the Hub: their profile for families, texts and emails, and their history with us.',
          'When the two disagree, AxisCare is right. Fix the Hub to match.' ] },
      { t: 'Praise for a caregiver', when: 'A family or a teammate says something kind.', steps: [
          'Put it in the Kind Words jar. It is never a work card.' ] },
    ],

    wrong: [
      /* 2026-11-13: these four follow her published procedures (SOPs > Procedures, reviewed 2026-10-18) word for word on
         what to press and who to tell. My first wording had "+ New incident report", "tell an owner" and the wrong
         hotline hours; the published ones use Report a concern and name the hours as 7 am to 8 pm. */
      { t: 'A fall, an injury or a hospital trip', when: 'A caregiver, the client or the family tells us the client fell, got hurt, went to the ER or was admitted. Every fall counts, even if they say they are fine.', steps: [
          'If a caregiver is calling from the home, remind them: never lift the client. Check them, keep them comfortable on the floor, and call 911 if they are hurt.',
          'If the client hit their head, is in severe pain, has an injury, or cannot get up on their own, make sure 911 has been called.',
          'Press ' + b('＋ Report a concern') + ' and pick ' + b('Fall, injury or hospitalisation') + '. Fill in what happened, when, any injuries, which hospital, who was there, and whether the family has been told. This alerts the person in charge.',
          'Call the family. Share details only with people marked in AxisCare as allowed to hear about the client\'s care.',
          'In the hospital: press ' + b('Pause care') + ' on their profile, take their upcoming visits off in AxisCare and tell their caregivers.',
          'Before care restarts, review the care plan with the family. When they are home, press ' + b('Resume care') + ' and put their visits back in AxisCare.' ],
        rules: [ 'Caregivers never lift a fallen client, even if asked.',
                 'The office line reaches us after hours.' ],
        done: 'The client is safe, the concern is reported in the Hub, the family knows, and the schedule matches where the client really is.' },
      { t: 'A complaint', when: 'A client or family member tells us they are unhappy with our care, a caregiver, the schedule, billing or how we treated them. It counts however it reaches us.', steps: [
          'Listen. Thank them for telling us. Do not argue or explain it away. Write down their own words and ask what they would like to happen.',
          'If what they describe could be abuse, neglect or exploitation, it is not a complaint. Follow the card below and report it first.',
          'Press ' + b('＋ Report a concern') + '. Pick ' + b('Grievance') + ' if they are unhappy with our services overall, or ' + b('Family complaint about a caregiver') + ' if it is about one caregiver.',
          'Tell the person in charge the same day. They decide what we do.',
          'Look into it: talk to the caregiver, and check the visits and shift notes in AxisCare.',
          'Fix what we can. A refund, a credit or ending service is a leadership decision.',
          'Nothing about their care changes because they complained. Tell them so.',
          'Follow up within 14 days to check it stayed fixed, then close the card.' ],
        done: 'The family has their answer, it stayed fixed, and the card is closed.' },
      { t: 'You suspect abuse, neglect or someone taking advantage', when: 'You see, hear or are told something that makes you suspect a client is being hurt, neglected, bullied or taken advantage of.', steps: [
          'If the client is in danger right now, call 911 first.',
          'Report it yourself, right away, to the Missouri Adult Abuse and Neglect Hotline: 800-392-0210, 7 am to 8 pm every day. Any other time, report online at moapss.health.mo.gov.',
          'Write down when you reported, how, who you spoke with and any reference number.',
          'In the Hub, press ' + b('＋ Report a concern') + ' and pick ' + b('Possible abuse, neglect or exploitation') + '. This alerts the person in charge.',
          'Do not question the client or the person suspected, and do not tell the person suspected that a report was made.',
          'Keep the client\'s care going.' ],
        rules: [ 'Never wait for anyone\'s OK to report, and do not wait until you are sure.' ],
        done: 'The hotline has the report, it is recorded in the Hub, and the person in charge knows.' },
      { t: 'After hours', when: 'Nights, weekends and holidays.', steps: [
          'The steps and who to call are in the After-Hours Escalation Protocol on ' + go('sops', 'SOPs: Procedures') + '.',
          'Leave a handoff with ' + b('End my shift') + ' so the morning starts with what happened.' ] },
      { t: 'A text or an email did not go out', when: 'The board shows "Texts or emails that didn\'t go out".', steps: [
          'Open the row and press ' + b('Fix the send') + '.',
          'It is usually a wrong number or an address with a typo. Correct it on the person and send again, or call them.' ],
        done: 'The person got the message another way, or the row is closed.' },
    ],

    programs: [
      { t: 'Who pays? Ask on every first call', when: 'Every new family.', steps: [
          b('A veteran, or the spouse of one') + ': VA Community Care, or Aid and Attendance.',
          b('A long-term care insurance policy') + ': the policy may pay us or pay them back.',
          b('Dementia, with traditional Medicare') + ': the Medicare GUIDE program.',
          b('On Medicaid') + ': our sister company, Caring Companions Consumer Directed Services, 417-218-2888, caringcds.com.',
          b('None of those') + ': private pay.' ],
        done: 'The Payer tab on the lead is answered before the assessment.' },
      { t: 'Getting a family started in each program', when: 'Once you know who pays.', steps: [
          'Open ' + go('sopref', 'SOPs: Payors & Programs') + '. Each program has its own numbered "Getting a family started" steps.',
          'For a veteran, the call screen has a VA paperwork card that walks you through it.',
          'Folders and printed pieces for each care level are on ' + go('docfolders', 'SOPs: Client Folders') + '.',
          'Forms are on ' + go('docs', 'SOPs: Forms & Templates') + '.' ],
        rules: [ 'Never promise how fast a program will approve someone. That is not ours to control.',
                 'Referral rewards are for private pay only.' ],
        done: 'The family knows which program they are in and what happens next.' },
    ],
    reports: [
      /* 2026-12-11 her ask: "tell them how to pull reports and which reports to use to show who needs what". From the
         Care Coordinator AxisCare Manual (sections 1, 8 and 11, ~/Claude/AxisCare), which she approved section by section. */
      { t: 'Every day: the AxisCare lists (10 minutes)', when: 'Krystal by 9:00 AM every weekday. Mary at 12:30 PM when she starts. Whoever is in the office, again before 5:00 PM. On Monday, look back over the weekend.', steps: [
          b('Care Analytics') + ' (AxisCare Intelligence > Care Analytics Dashboard). Status To Do and In Progress, Visit Date Range Last 3 days (Monday: Last 4 days), then ' + b('RUN') + '. These are caregiver notes that may need a call: falls, health, memory, eating, safety. Work High first. Nothing left To Do.',
          b('Care Vision answers') + ' marked "Office needs to know: Yes". Acknowledge each one and act on it.',
          b('Open shifts a caregiver accepted') + ': the Dashboard ' + b('Assign Open Visits') + ', or the Automated Scheduling Center ' + b('Ready to Assign') + ' column. Assign or decline each one.',
          b('Visit Verification') + ' (Scheduling > Visit Verification): yesterday\'s visits (Monday: Friday to Sunday), Unverified, ' + b('LOAD VISITS') + '. A visit that is not verified is never billed and never paid. Read the Verification Errors column and fix each one.',
          b('Expiring checks') + ': the Dashboard ' + b('Compliance') + ' widget. Anything expired or due in the next 2 weeks.' ],
        rules: [ 'Write what you did on each one in AxisCare the same day (Staff Note, Incidents, a client note or a Task).',
                 'A fall or an injury also goes under Incidents in AxisCare, and the family member allowed to hear about care gets a call.' ],
        done: 'Nothing is left To Do in Care Analytics, every accepted open shift is assigned or declined, and nothing from last week is unverified by Monday at noon.' },
      { t: 'Every Monday: who needs what this week', when: 'Monday morning, about 15 minutes, before the weekly meeting. Last 7 days, and the next 14 days where it says so.', steps: [
          b('Scheduled Visit Report') + ' (Reports > Scheduling), next 14 days: visits with ' + b('no caregiver') + ' yet. Say who will fill each one.',
          b('Visit Modification Reasons') + ' (Reports > Scheduling): call-offs and changed visits by reason. Who called off, how often, and was every visit covered?',
          b('Clock in/Clock out') + ' (Reports > Telephony): missed or late clock-ins and clock-outs. Fix them before payroll.',
          b('Incident Details') + ' (Reports > Incidents): every fall or injury. Was the family called the same day, and is the follow-up done?',
          b('Care Plan Signature') + ' (Reports > Client): caregivers who have not signed a client\'s current care plan.',
          b('Forms Report') + ' (Reports > Common): new families with the Home Visit, Client Care Agreement and Client Care Plan done, and any 90-Day Care Plan Review due.',
          b('Caregiver Credential Report') + ' (Reports > Caregiver): anything expiring in the next 30 days.',
          b('Care Analytics') + ': anything still To Do, and any flag marked Done with no Staff Note.' ],
        rules: [ 'Anything not fixed becomes a Task in AxisCare with a name and a due date.' ],
        done: 'You can say, for each report, what you found and what you did about it.' },
      { t: 'How to pull a report', when: 'Any report in AxisCare.', steps: [
          'In AxisCare, click ' + b('Reports') + ' and pick the report.',
          'Newer report screens have a saved ' + b('Weekly meeting') + ' setting: click ' + b('Bookmarks') + ' > ' + b('Weekly meeting') + ', then ' + b('RUN') + '. The Scheduled Visit Report, Incident Details and Forms Report have one.',
          'Older screens (Visit Modification Reasons, Clock in/Clock out, Care Plan Signature, Caregiver Credential): set the dates yourself each time, then run it.',
          'Keep it open on screen, or click ' + b('Export') + ' for Excel or PDF.',
          'To get it emailed to you every Monday: set the filters, then ' + b('Auto-run') + ' > ' + b('Create new') + ', give it a name, pick ' + b('Weekly') + ', tick ' + b('M') + ', and ' + b('Save') + '. Add your alert email in AxisCare first (My Profile > Alert Notifications > Email), or it cannot send to you.' ],
        rules: [ 'An Auto-run cannot be edited. To change one, delete it and make a new one.' ] },
      { t: 'Once a month, with Samantha', when: 'The first meeting of the month.', steps: [
          b('Key Performance Indicators') + ' (Reports > Scheduling): hours, visits and clients over time.',
          b('Client Start Dates') + ' (Reports > Client): new clients this month and how long from first call to first shift.',
          b('Lead Conversion Report') + ' (Reports > Marketing): how many leads became clients.',
          b('Caregiver Satisfaction') + ' (Reports > Caregiver): how caregivers are feeling, and who might leave.',
          b('Caregivers Mobile App') + ' (Reports > Mobile App): who is not using the app.' ] },
      { t: 'In the Hub', when: 'Leads and referrals.', steps: [
          go('reports', 'Leads: Reports') + ' shows how leads move from first call to client, and where referrals come from.',
          'Everything about visits, caregivers and billing is in AxisCare, not here.' ] },
    ],
  };

  /* ---- the published written procedures for a sub tab (read from the SOP Library; drafts stay with the owner) ---- */
  function procedures(view) {
    const want = MOMENTS[view] || [];
    if (!want.length) return [];
    const lib = (typeof DATA !== 'undefined' && DATA && Array.isArray(DATA.sop_library)) ? DATA.sop_library : [];
    return lib.filter((d) => d && d.status !== 'draft' && want.includes(d.moment) && d.title)
      .sort((x, y) => String(x.title).localeCompare(String(y.title)));
  }
  function openProcedure(id) {
    if (typeof switchTab === 'function') switchTab('sops');
    setTimeout(function () { try { if (typeof sopOpenDoc === 'function') sopOpenDoc(id); } catch (e) { console.error('how-to procedure:', e); } }, 60);
  }

  function cardHtml(c, open) {
    return '<details class="card ht-card" ' + (open ? 'open ' : '') + 'style="padding:12px 16px;margin:0 0 10px;">'
      + '<summary style="cursor:pointer;font-weight:800;color:var(--navy);font-size:15px;">' + esc(c.t) + '</summary>'
      + (c.when ? '<div class="field-note" style="margin:6px 0 0;font-size:12.5px;"><b>When:</b> ' + c.when + '</div>' : '')
      + '<ol style="margin:8px 0 0 18px;padding:0;font-size:13.5px;line-height:1.55;">' + c.steps.map((s) => '<li style="margin:3px 0;">' + s + '</li>').join('') + '</ol>'
      + (c.rules && c.rules.length ? '<div style="margin-top:8px;padding:8px 12px;border-radius:10px;background:#FFF8E6;font-size:13px;line-height:1.5;"><b>Our rules</b><ul style="margin:4px 0 0 18px;padding:0;">'
          + c.rules.map((r) => '<li style="margin:2px 0;">' + r + '</li>').join('') + '</ul></div>' : '')
      + (c.done ? '<div class="field-note" style="margin-top:8px;font-size:12.5px;"><b>Done when:</b> ' + c.done + '</div>' : '')
      + '</details>';
  }

  let view = 'day';
  try { const v = localStorage.getItem('cch_howto_view'); if (v && CARDS[v]) view = v; } catch (e) { /* first visit */ }

  function html() {
    const pills = VIEWS.map(([k, l]) => '<button type="button" class="ht-pill' + (k === view ? ' on' : '') + '" data-ht="' + k + '" onclick="HT.show(\'' + k + '\')" '
      + 'style="border:1.5px solid ' + (k === view ? 'var(--navy)' : '#D8DEE6') + ';background:' + (k === view ? 'var(--navy)' : '#fff') + ';color:' + (k === view ? '#fff' : 'var(--navy)')
      + ';border-radius:999px;padding:7px 14px;font-weight:700;font-size:13px;cursor:pointer;">' + esc(l) + '</button>').join('');
    const procs = procedures(view);
    const procHtml = (MOMENTS[view] || []).length
      ? '<div class="card" style="padding:12px 16px;margin:14px 0 0;"><div style="font-weight:800;color:var(--navy);font-size:14px;">Written procedures for this</div>'
        + (procs.length ? '<ul style="margin:6px 0 0 18px;padding:0;font-size:13.5px;line-height:1.6;">' + procs.map((d) => '<li><a href="javascript:void(0)" onclick="HT.openProcedure(\'' + esc(d.id) + '\')" style="font-weight:700;color:var(--teal);">' + esc(d.title) + '</a></li>').join('') + '</ul>'
                        : '<div class="field-note" style="margin-top:4px;font-size:12.5px;">None published yet. They will show here when an owner publishes them on ' + go('sops', 'SOPs: Procedures') + '.</div>')
        + '</div>' : '';
    return '<div class="card" style="padding:18px;margin-bottom:14px;">'
      + '<div style="font-size:19px;font-weight:800;color:var(--navy);">How-to for care coordinators</div>'
      + '<div class="field-note" style="font-size:13.5px;margin-top:3px;max-width:80ch;">What to do, step by step, with the names of the buttons you press. Pick a tab. Tap a card to open it.</div>'
      + '<div id="htPills" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">' + pills + '</div></div>'
      + '<div class="field-note" style="font-size:14px;margin:0 2px 12px;max-width:85ch;">' + LEAD[view] + '</div>'
      + '<div id="htCards">' + CARDS[view].map((c, i) => cardHtml(c, i === 0)).join('') + '</div>'
      + procHtml;
  }

  function render() {
    const el = document.getElementById('htWrap'); if (!el) return;
    el.innerHTML = html();
  }
  function show(k) {
    if (!CARDS[k]) return;
    view = k;
    try { localStorage.setItem('cch_howto_view', k); } catch (e) { /* private window */ }
    render();
  }

  /* ---- "How this page works": a short box at the top of the busiest pages (2026-12-11, her "Yes, start") ----
     One or two sentences each, in the office's own words, with a link to the matching How-to tab. Open the first time a
     person sees it; once they close it, it stays closed for them (this browser). Reads only. */
  const TAB_HELP = {
    mywork: { v: 'day', t: 'Work it top to bottom: ' + b('Care today') + ', then ' + b('Waiting on us') + ', then ' + b('Batches') + '. Each card has one button that says what to do; press ' + b('Done') + ' when it is finished. Shifts and open shifts are handled in AxisCare, not here. Every morning, also check the AxisCare lists (How-to: Reports).' },
    soc: { v: 'families', t: 'A new client before their first shift. Finish every step on the card. Put the shifts on the schedule in AxisCare, then send the family the caregiver\'s profile with ' + b('Introduce to a family') + ' on the caregiver\'s page.' },
    clientqueue: { v: 'families', t: 'New clients in their first week. Call the family 1 to 3 days after the first shift, and write down what they said.' },
    clientsboard: { v: 'clients', t: 'Every active client. Open a client to see their family, check-ins and history. Visits and the schedule are in AxisCare. When the caregiver changes, send the family the new caregiver\'s profile with ' + b('Introduce to a family') + ' on the caregiver\'s page.' },
    inbox: { v: 'day', t: 'Office texts and calls. Answer from here so it goes out from the office line. A new family: press ' + b('Make this a lead') + '. Press ' + b('Done') + ' when they have their answer.' },
    comms: { v: 'day', t: 'Send a text or email from the office line to a client, a family or a caregiver. Check who it is going to before you press send. Schedule changes are made in AxisCare, not here.' },
    cgdir: { v: 'caregivers', t: 'Every caregiver. Their profile for families, texts and history are here. Their schedule, availability, certifications, training, check-ins and write-ups are in AxisCare, and AxisCare is right when the two disagree.' },
  };
  function tabHelp(tab) {
    const h = TAB_HELP[tab]; if (!h) return;
    const panel = document.getElementById('tab-' + tab); if (!panel || panel.querySelector(':scope > .ht-tabhelp')) return;
    let closed = false; try { closed = localStorage.getItem('cch_tabhelp_' + tab) === 'closed'; } catch (e) { /* private window */ }
    const d = document.createElement('details');
    d.className = 'card ht-tabhelp'; if (!closed) d.open = true;
    d.style.cssText = 'padding:10px 14px;margin:0 0 12px;background:#F4F8FA;border:1px solid #DCE6EC;';
    d.innerHTML = '<summary style="cursor:pointer;font-weight:800;color:var(--navy);font-size:13.5px;">How this page works</summary>'
      + '<div style="font-size:13.5px;line-height:1.55;margin-top:6px;max-width:90ch;">' + h.t
      + ' <a href="javascript:void(0)" onclick="HT.show(\'' + h.v + '\');switchTab(\'howto\')" style="font-weight:700;color:var(--teal);white-space:nowrap;">Step by step in How-to</a></div>';
    d.addEventListener('toggle', function () { try { localStorage.setItem('cch_tabhelp_' + tab, d.open ? 'open' : 'closed'); } catch (e) { /* private window */ } });
    panel.prepend(d);
  }

  window.HT = { VIEWS, CARDS, MOMENTS, TAB_HELP, render, show, procedures, openProcedure, tabHelp, view: () => view };
})();
