# Moderation policy

Status: draft. **[LAWYER REVIEW]** before launch. Operator: [OPERATOR NAME — NOT SET].

## Goals
Keep a stranger-chat service safe without recording conversations.

## Automatic measures
- Rule filters: links, email addresses and phone numbers; abusive words (starter list plus admin-managed terms); spam and repeated messages; requests for money (warning to the other person).
- Under-18 signals: message is not delivered, chat ends, automatic report created, safety record kept.
- Rate limits; 10 automatic strikes in an hour suspend the session.
These can be wrong. Humans decide on suspensions from reports; rules alone only warn, block a message or end a chat (except the strike limit).

## Reports
Categories: harassment, spam, threats, scam, inappropriate behaviour, suspected underage user, privacy violation, other. Reporting also blocks. Limit: 5 reports per hour per session. The reported person is never told who reported them.

## Evidence
Optional. The reporter selects specific recent messages and confirms. Stored in `report_evidence`, 30 days, visible to moderators and administrators after login. No silent recording.

## Review workflow
1. Open reports appear first. Underage reports are flagged.
2. A moderator reads the details and any evidence.
3. Outcome: **dismiss**, or **suspend** (session suspended, device and IP-hash banned 24 h).
4. Status moves open → actioned or dismissed. Actions are written to the audit log.

## Suspected underage process
Report or automatic signal → moderator review → suspend and ban if credible → appeal possible. No identity documents are requested. Child-sexual-exploitation material or grooming is escalated for legal review and possible reporting to authorities **[LAWYER REVIEW: duties depend on country]**.

## Appeals
The suspended person submits text; one open appeal per device; a moderator accepts (lifts the ban) or rejects. Actions are audited.

## Ratings
Never a substitute for moderation. Low aggregate ratings only slightly lower matching priority.

## Targets (operational, not promises)
Review reports within [OPERATOR TO SET] hours; check appeals within [OPERATOR TO SET] days. Staff access is role-based: viewer, moderator, admin.

## Transparency
Statistics on reports and actions are available in the dashboard. Whether the Digital Services Act or similar laws require public reports or a point of contact depends on the operator's situation **[LAWYER REVIEW]**.
