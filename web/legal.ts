// Public legal pages. DRAFTS: a qualified lawyer must review every page before launch.
// Tokens replaced at build time: {{OPERATOR}} {{COUNTRY}} {{EMAIL}} {{PRIVACY_EMAIL}} {{VERSION}}
export const LEGAL: Record<string, { title: string; sections: [string, string[]][] }> = {
  "privacy-policy": {
    title: "Privacy Policy",
    sections: [
      ["What this service is", [
        "TumTum is made just for fun. It is a free, non-commercial project: no ads, no payments and no selling of data. We do not store your chat messages or build a profile of you. To keep people safe we keep only a small amount of temporary technical data, explained in the Privacy Policy.",
        "TumTum is a text-only chat service that connects adults with random strangers. There is no voice, video or group chat. You do not need an account or an email address.",
      ]],
      ["What we process and why", [
        "Temporary session: when you start, we create a session that lasts 24 hours. It holds a default name, a random avatar seed, a hashed session token, the policy version you accepted and when you accepted it. We use it to run the chat and to apply bans and limits.",
        "Device identifier: a random value is saved in a cookie on your device (30 days). We store only its hash. It lets us keep blocks, bans, your friends list and quality signals working after a session ends.",
        "IP address: we use your IP address in memory to limit abuse, such as too many new sessions. We store it only as a keyed hash, not as the address itself. The hash is kept with your session (24 hours) and, if you are reported, with the report for 14 days. Your hosting provider or proxy may keep ordinary access logs that contain IP addresses; see the operator's retention notes [OPERATOR TO COMPLETE: log retention].",
        "Matching preferences: topics, country, mood and speed-chat choices, and the optional pseudonym you type, are used to find a partner and to show your name. They are held in Redis for at most 2 hours; the pseudonym is never saved on your device and disappears when you refresh.",
        "Message filter: abusive words, links, email addresses and phone numbers in a message are automatically replaced with *** before delivery, for both people. No copy of the original is kept. Mission cards, kind words and mystery reveal: these are passed live between you and your chat partner and are not stored. A kind word is one of five preset phrases; for 10 minutes after a chat we keep only a temporary link to who you just chatted with, so the word can be delivered, and it is deleted after that. Mystery reveal shares only the country and interests you chose yourself, and only if both of you agree.",
        "City and country (optional): only if you tick Show my city and country to my chat partner. We guess it from your internet connection (IP address) when you connect, and show only \"City, Country\" to the person you are chatting with. Nothing else about your location is shown. It is kept only with your temporary matching choices and is deleted when the chat ends (at the latest after two hours); it is never written to the database.",
        "Approximate location (optional): only if you turn on Find people near me and allow your browser to share your location. The server rounds it to about 2 km and uses it only to match you. The search area widens over time: 5 km, 25 km, 100 km, same country (if both people chose a country), then anywhere. Other users never see your location or any distance. The rounded location is removed as soon as you are matched, you cancel the search, or you close the page. You can switch it off at any time and revoke permission in your browser settings.",
        "Friends (optional): if both people in a chat choose Add friend, we create a random code and store, for 30 days after last use, the friend's name at that time (a default name unless they typed a pseudonym), the date added and the hash of their device identifier. Either person can remove the friendship at any time, which removes it for both. No real identity is shared.",
        "Chat ratings (optional): after a chat you may give a thumbs up or down. We keep simple counters against your device hash for 30 days. They are never shown to anyone. Their only effect is that a person with at least 5 ratings in the last 30 days that are mostly negative is placed slightly lower in matching priority. They are never excluded for this reason, and ratings do not replace moderation.",
        "Safety records: reports, blocks, appeals and moderation events (the type of rule triggered, never message text). See Retention below.",
        "Privacy requests: if you send a request through the contact page, we process what you write and the reply email address you choose to give.",
      ]],
      ["Are messages stored?", [
        "Messages are not written to our database and are not recorded in our logs. A message passes through the server's memory and our Redis messaging channel while it is delivered, and is then displayed in the other person's browser. It is not kept after delivery.",
        "Exception 1: if you report someone, you may choose specific recent messages to attach as evidence. You see what will be sent and must confirm. Only those messages are stored, separately from the report, for 30 days.",
        "Exception 2: if the operator enables database or server backups, they may contain data that exists at that time until the backups expire [OPERATOR TO COMPLETE: backup schedule and expiry].",
        "Anything you type is visible to the person you are talking to, who could copy or screenshot it. We cannot prevent that.",
      ]],
      ["Where data is stored", [
        "PostgreSQL database (intended host: Neon): sessions, rooms, blocks, reports, report evidence, moderation events, appeals, privacy requests, administrator accounts and audit logs.",
        "Redis (managed service): short-lived data such as matching queues and preferences, active room state, presence, rate-limit counters, friends lists, rating counters, block lists and ban keys. Everything in Redis has an expiry.",
        "Data may be processed in countries other than yours depending on where the operator's providers run [OPERATOR TO COMPLETE: hosting regions and transfer safeguards; lawyer review].",
      ]],
      ["Retention", [
        "Sessions: deleted after they expire (24 hours). Their blocks and room links go with them.",
        "Rooms (end time and reason only): 7 days.",
        "Reports: 90 days. The IP hash on a report is removed after 14 days.",
        "Report evidence: 30 days.",
        "Moderation events: 30 days. Appeals: 90 days. Administrator audit log: 365 days.",
        "Privacy requests: deleted 30 days after the request is closed.",
        "Redis data: expires automatically, from seconds (rate limits) to 30 days (blocks, friends, rating counters, device-hash entries).",
        "The operator may change retention periods in the administration settings; the current values are shown here at build time. [LAWYER REVIEW: confirm periods against the operator's legal duties.]",
      ]],
      ["Cookies and analytics", [
        "We use only essential cookies and do not use analytics, advertising or tracking cookies, third-party scripts or fingerprinting. See the Cookie Policy.",
        "Installable app: TumTum can be added to your home screen. This uses a small service worker that stores nothing and never touches your chats. When you install or first open the app, your browser sends one anonymous request that adds 1 to an install counter; no identifier, IP address or device detail is stored with it.",
      ]],
      ["Third parties", [
        "Hosting and infrastructure providers run our servers, database and Redis [OPERATOR TO COMPLETE: provider names].",
        "We do not sell personal data and do not share it for advertising.",
      ]],
      ["Your rights", [
        "Depending on where you live, you may have rights to know what we hold about you, to have it deleted or corrected, to object to or restrict processing, and to complain to a data protection authority. Because we hold very little that identifies you, we may not be able to find your data unless you are using the same device and browser.",
        "Delete all my data: the button on the chat page deletes your session, preferences, friends list, rating counters and your own block list, and clears your cookies (unless your device is currently suspended, in which case the device cookie stays so the suspension keeps working). Reports about you, moderation events and other people's hashed block-list entries about you remain until their retention periods end, because they protect other users.",
        "To make any other request, use the form on the Contact page or write to {{PRIVACY_EMAIL}}. We aim to reply within the time that applicable law requires [OPERATOR TO SET; 30 days is a common benchmark; LAWYER REVIEW].",
      ]],
      ["Legal bases and your region", [
        "[LAWYER REVIEW REQUIRED] The legal bases for processing (for example legitimate interests in safety and abuse prevention, consent for optional location, and legal obligation) and any region-specific notices depend on where the operator is established and where users are. They have not been decided.",
      ]],
      ["Children", [
        "The service is for adults aged 18 and over. We do not knowingly allow children to use it. See Age and Child Safety.",
      ]],
      ["Changes", [
        "If we change this policy we will update the version date above. For important changes we will show a notice before you start a new chat. Operator: {{OPERATOR}}, {{COUNTRY}}.",
      ]],
    ],
  },

  terms: {
    title: "Terms of Service",
    sections: [
      ["Purpose of this service", [
        "TumTum is made just for fun. It is a free, non-commercial project: no ads, no payments and no selling of data. We do not store your chat messages or build a profile of you. To keep people safe we keep only a small amount of temporary technical data, explained in the Privacy Policy. It is provided as is, without any promise that it will always be available.",
      ]],
      ["1. Who we are and acceptance", [
        "TumTum is operated by {{OPERATOR}}, established in {{COUNTRY}} (the operator, we, us). By starting a chat you confirm that you have read and accept these Terms, the Privacy Policy, the Community Guidelines and the Age and Child Safety page. If you do not accept them, do not use the service. We record the policy version and time you accepted it with your temporary session.",
      ]],
      ["2. Eligibility", [
        "You must be at least 18 years old and allowed by the law where you live to use this kind of service. Confirming your age with a checkbox is not a guarantee, and we may restrict access if we have reason to believe you are under 18. Do not use the service to find, contact or approach anyone under 18.",
      ]],
      ["3. Anonymous use", [
        "You can use the service without an account. Your name (a default one unless you type a pseudonym) is temporary. Anonymity does not mean you are free of responsibility for what you write. Do not try to identify other users, and do not collect or publish what they tell you.",
      ]],
      ["4. Acceptable use", [
        "You agree to follow the Community Guidelines. In particular you must not:",
        "harass, bully, threaten or blackmail anyone; send hateful or sexually explicit content to someone who has not agreed to it; share anyone's private information without their permission; impersonate another person or organisation; send spam, advertising, scams or phishing links; ask for or send money, gift cards or other payments; share or ask for sexual content involving a minor, or exploit or endanger a child; discuss or arrange illegal activity; attempt to avoid blocks, bans, rate limits, age restrictions or other safeguards, including by creating new sessions or clearing cookies after a suspension; use automation or bots, scrape the service or try to locate users; or interfere with the service or probe it for weaknesses without our written permission.",
      ]],
      ["5. Other users and content", [
        "Strangers are not screened or verified, and we do not endorse anything they say. We do not monitor conversations. Automatic rules check messages for some risks, such as links, abusive words, spam and signs that someone may be under 18, and they can be wrong. Be careful with what you share, never send money to someone you meet here, and leave any chat that makes you uncomfortable. You are responsible for what you write.",
        "You keep any rights you have in your own words. You give us only the limited permission needed to deliver your messages to your chat partner and, if you submit it with a report, to review evidence.",
      ]],
      ["6. Moderation and enforcement", [
        "We may take any reasonable step to keep the service safe, including blocking a message, ending a chat, suspending a session, blocking a device or network identifier for a period (currently 24 hours for suspensions), and removing report evidence. We may do this with or without notice where it is needed for safety or legal reasons. If you think a suspension was a mistake, you can submit an appeal from the suspension screen; a person reviews it. We do not promise to reverse any decision.",
      ]],
      ["7. Reporting and blocking", [
        "You can report or block a chat partner at any time. Reports are reviewed by moderators. We do not tell the reported person who reported them. Reporting in bad faith, or repeatedly and without reason, may lead to limits on your use.",
      ]],
      ["8. Service availability", [
        "The service is provided free of charge and may be changed, interrupted or ended at any time, for example for maintenance, safety or legal reasons. We do not promise that it will always be available, that you will find a partner, or that matching will suit you.",
      ]],
      ["9. Our intellectual property", [
        "The software, design, name and branding of the service belong to the operator or its licensors. You may not copy or reuse them except as the law allows. Complaints about copyright are handled under the Copyright Policy.",
      ]],
      ["10. Disclaimers and limitation of liability", [
        "The service is provided as it is and as available. We do not control what users say or do and are not a party to your conversations. To the extent permitted by law, we are not liable for what other users write or do, for losses that follow from your decision to trust or meet someone, or for indirect or consequential loss.",
        "Nothing in these Terms limits liability that cannot be limited by law, including liability for death or personal injury caused by negligence, for fraud, or any consumer rights you have that cannot be waived.",
        "[LAWYER REVIEW REQUIRED: whether this wording is enforceable and appropriate for the operator's country and for each country where users live.]",
      ]],
      ["11. Governing law and disputes", [
        "[LAWYER REVIEW REQUIRED] Governing law and the court or dispute process have not been chosen. The operator must decide this with a lawyer. This section must not remove rights that consumers have by law. Until it is completed, the mandatory rules of your country of residence continue to apply to you.",
        "Before starting any formal proceedings, please contact us at {{EMAIL}} so we can try to resolve the matter.",
      ]],
      ["12. Changes", [
        "We may change these Terms. The version date above shows the latest version. If a change is important we will show a notice and ask you to accept again before you start a new chat. Continued use after that means you accept the change.",
      ]],
      ["13. Contact", [
        "{{OPERATOR}}, {{COUNTRY}}. {{EMAIL}}. See the Contact page.",
      ]],
    ],
  },

  "community-guidelines": {
    title: "Community Guidelines",
    sections: [
      ["What is not allowed", [
        "Harassment and bullying: repeated unwanted contact, insults, humiliation, or encouraging others to do the same.",
        "Threats and blackmail: threats of harm, threats to share information or images, or demanding something in return for silence.",
        "Hate speech: attacking people because of race, ethnicity, nationality, religion, caste, sex, gender identity, sexual orientation, disability or similar traits.",
        "Sexual exploitation and unwanted sexual content: sexual messages to someone who has not clearly agreed, or pressure of any kind.",
        "Child exploitation: any sexual content involving a minor, any attempt to contact or groom a minor, and any sign that someone is under 18 being treated as a target. This is reported and may be passed to authorities where the law requires.",
        "Scams, phishing and requests for money: fake offers, gift cards, wallet or mobile payment requests, investment or romance scams.",
        "Sharing personal information without consent: someone else's name, address, phone number, photos or accounts.",
        "Impersonation: pretending to be another person, a moderator or the service.",
        "Spam and advertising: repeated messages, promotions, and sending links or contact details to move people elsewhere.",
        "Illegal activity: offering or arranging anything illegal.",
        "Malicious links and files.",
        "Trying to get around our safeguards: new sessions after a suspension, clearing cookies to avoid a ban or block, bots, or tricks to defeat filters.",
      ]],
      ["What happens if you break the rules", [
        "Depending on how serious or repeated it is: a message may be blocked with a warning; the chat may be ended; your session may be suspended and your device or network identifier blocked for a period (currently 24 hours); and serious matters may be reported to the authorities where the law allows or requires. Repeated automatic violations (10 in an hour) suspend a session automatically. You can appeal a suspension, and a moderator will look at it.",
      ]],
      ["How to report", [
        "In a chat, press Report, choose a reason (harassment, spam, threats, scam, inappropriate behaviour, suspected underage user, privacy violation or other), and add details if you like. You can also tick specific recent messages to attach as evidence. Nothing is attached unless you choose it and confirm. Reporting also blocks that person and ends the chat.",
        "Press Block to stop being matched with someone. A block is immediate and lasts 30 days on your device. To leave at once, press Skip or End Chat.",
        "If someone is in immediate danger, contact your local emergency services. The Help button in a chat shows safety information from the operator.",
      ]],
    ],
  },

  "age-safety": {
    title: "Age and Child Safety",
    sections: [
      ["Adults only", [
        "TumTum is only for people aged 18 and over. Before you start you must confirm that you are 18 or older. Adults and minors are never intentionally matched, because minors are not allowed.",
      ]],
      ["What the age confirmation can and cannot do", [
        "The confirmation is a checkbox. It is not reliable age verification, and we do not claim that it is. A child can tick it. We do not collect identity documents, and we do not plan to unless the law requires stronger checks and appropriate safeguards can be put in place [LAWYER REVIEW: whether any country where the service is offered requires age assurance].",
      ]],
      ["Other safeguards", [
        "Automatic rules look for messages that suggest the sender is under 18. When one is found, the message is not delivered, the chat ends, an automatic report is created for a moderator to review, and a safety record is kept. These rules can be wrong in both directions.",
        "Anyone can report a suspected underage user in a chat by choosing that reason.",
        "A moderator reviews each report. If there is a credible concern, the session is suspended and the device and network identifier are blocked for a period (currently 24 hours). The person can appeal.",
      ]],
      ["If you are under 18", [
        "Please do not use this service. If you have used it, leave now. If someone you talked to made you uncomfortable, tell a trusted adult or a local child protection or helpline service.",
      ]],
      ["If you are a parent or carer", [
        "Contact {{EMAIL}} if you believe a child is using the service or has been contacted. We will review the case and take safety action. We cannot identify a child from a chat because we do not hold real identities, so details such as the approximate time and the nickname help.",
      ]],
      ["Child safety reports", [
        "Material or conduct that sexually exploits or endangers a child is reported to the competent authorities where the law requires or allows. [LAWYER REVIEW REQUIRED: reporting duties depend on the operator's country.]",
      ]],
    ],
  },

  "cookie-policy": {
    title: "Cookie Policy",
    sections: [
      ["Summary", [
        "We use only essential cookies. We do not use analytics, advertising or tracking cookies, we do not load third-party scripts, and we do not fingerprint your browser. Because of this, there is no consent banner: there is nothing optional to switch on or off. If we ever add anything non-essential, we will ask for your consent first and update this page.",
      ]],
      ["Cookies we set", [
        "sc_session: keeps you signed in to your temporary session. HttpOnly, SameSite=Strict, lasts 24 hours. Essential.",
        "sc_device: a random value, stored by us only as a hash, that keeps your blocks, bans, friends list and quality signals working across sessions. HttpOnly, SameSite=Strict, lasts 30 days. Essential for safety.",
        "sc_admin: used only by administrators after they sign in. HttpOnly, SameSite=Strict, lasts 8 hours. Not set for ordinary visitors.",
      ]],
      ["Browser storage", [
        "sc_prefs: your matching choices, saved in your browser (localStorage). It is sent to us only when you start a search, and it never contains your location.",
      ]],
      ["Your choices", [
        "You can delete cookies and site data in your browser settings at any time. If you do, you leave your session, and your friends list and block list on this device stop working. The Delete all my data button on the chat page also deletes your session, preferences, friends list, rating counters and block list and clears these cookies (except while a suspension is active). If you block cookies entirely, the chat cannot work.",
      ]],
    ],
  },

  "copyright-policy": {
    title: "Copyright Policy",
    sections: [
      ["What the service holds", [
        "TumTum is text chat only. Users cannot upload files, images or videos. Chat messages are not stored after delivery, so most complaints will concern text that no longer exists on our systems. Copies may exist only as report evidence a user chose to submit.",
      ]],
      ["How to send a complaint", [
        "Email {{EMAIL}} with the subject Copyright complaint. Please include: your name and contact details; the work you say is protected and where it can be seen; what was copied and when it happened (date, approximate time and nickname, if you have them); a statement that you are the owner or authorised to act for the owner; a statement that you believe the use was not authorised; and your signature, which may be typed.",
      ]],
      ["How we review it", [
        "We read each complaint, check whether it is complete, and decide what can be done. We may ask for more information. We reply to the sender when we have reviewed it.",
      ]],
      ["What we can do", [
        "If the material exists only in a report-evidence copy, we can delete it. If a session has been used to copy or send protected material, we can end chats, suspend the session and block the device for a period. Where the complaint concerns text that is no longer stored, we will tell you that there is nothing to remove.",
      ]],
      ["Repeat infringement", [
        "Sessions and devices that repeatedly send infringing material can be suspended and blocked. Because we hold no real identities, we can only act on the session and device identifiers we hold.",
      ]],
      ["Misuse of complaints", [
        "Do not submit a complaint you know to be false. If a complaint is not complete or is not about material we can act on, we may say so and take no action.",
      ]],
    ],
  },

  contact: {
    title: "Contact",
    sections: [
      ["Operator", [
        "This service is operated by {{OPERATOR}}, established in {{COUNTRY}}.",
      ]],
      ["General contact", [
        "For questions, feedback and complaints about the service: {{EMAIL}}.",
      ]],
      ["Privacy requests", [
        "To ask what we hold about you, to ask us to delete data, or to make any other privacy request, use the form on this page or write to {{PRIVACY_EMAIL}}. Because we do not hold real identities, it helps to say when you used the service and which nickname you had. For a quick deletion on your own device, use Delete all my data on the chat page.",
        "Anything you type in the form is read by our staff. Give only what is needed, and add a reply email address only if you want an answer; it is optional, and it is removed from our records when your request is closed (the request itself is deleted 30 days after that). Without an address, we cannot reply to you.",
      ]],
      ["Copyright complaints", [
        "Email {{EMAIL}} with the subject Copyright complaint. See the Copyright Policy for what to include.",
      ]],
      ["Law-enforcement requests", [
        "Official requests from authorities must be sent to {{EMAIL}} from an official address, with the legal basis, the authority's details and the identifiers they are asking about. We review each request and answer only as the law requires, and we cannot give what we do not hold. For emergencies involving a risk to life, say so in the subject line. We keep a record of requests and disclosures.",
      ]],
      ["Security reports", [
        "If you find a security problem, email {{EMAIL}} with the subject Security. Please give us time to fix it before telling others, and do not access other people's data.",
      ]],
      ["Reporting a user", [
        "To report someone you met in a chat, use Report inside the chat. Reports sent by email cannot be matched to a chat, because we do not store chats.",
      ]],
    ],
  },
};

export const SLUGS = Object.keys(LEGAL);
