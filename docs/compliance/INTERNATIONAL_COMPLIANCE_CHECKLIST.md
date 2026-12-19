# International compliance checklist

**This document does not make TumTum compliant anywhere.** Which laws apply depends on where the operator is established and which countries the service targets. Neither is known yet: operator [OPERATOR NAME — NOT SET], country [COUNTRY — NOT SET], target markets [NOT DECIDED]. Not every law applies to every service. Everything marked **[LAWYER REVIEW]** needs a qualified lawyer.

Legend: **R** = likely a legal requirement if the law applies; **B** = recommended best practice; **L** = needs legal review.

## European Union
| Law | Item | Type | Status in the product |
|---|---|---|---|
| GDPR | Privacy notice (what, why, retention, rights, contact) | R | Draft written; fill operator details; **L** |
| GDPR | Legal basis for each processing purpose | R | Not decided; **L** |
| GDPR | Data subject requests (access, deletion, etc.) | R | Contact form, Delete all my data, admin queue |
| GDPR | Data minimisation, storage limits | R/B | Short TTLs, hashes, no message storage |
| GDPR | Transfers outside the EU, processor agreements | R | Providers not chosen; **L** |
| GDPR | Breach notification (72 h) | R | Incident plan; **L** |
| GDPR | DPIA, representative, DPO need | R? | Not assessed; **L** |
| ePrivacy | Cookie consent | R | Only essential cookies; no banner needed on that basis; **L** |
| DSA | Contact point, notice-and-action, statement of reasons, transparency reporting | R if in scope | Report and appeal flows exist; scope not assessed; **L** |

## United Kingdom
| Law | Item | Type | Status |
|---|---|---|---|
| UK GDPR / Data Protection Act 2018 | As GDPR; UK representative if no UK presence | R? | **L** |
| Online Safety Act | Risk assessments, illegal-content duties, reporting and complaints, age assurance for some services | R if in scope | Not assessed; **L**. Strangers-chat features raise risk |
| Children's Code (age-appropriate design) | Children's data and design | B/R? | Adults only; age checkbox is weak; **L** |

## United States
| Law | Item | Type | Status |
|---|---|---|---|
| COPPA | No collection from under-13s with actual knowledge; parental consent | R if child-directed or actual knowledge | Adults only; suspected-underage process; **L** |
| State privacy laws (for example California, Virginia, Colorado, others) | Notices, rights, opt-outs, thresholds | R if thresholds met | Not assessed; **L** |
| CAN-SPAM, FTC Act | Honest statements | R | Policies avoid false claims |
| Section 230, reporting of child sexual abuse material to NCMEC | Duties on providers | R if applicable | **L** |
| Age-verification or app-store laws in some states | Age assurance | R? | Not assessed; **L** |

## Canada
PIPEDA and provincial laws (Quebec Law 25, Alberta, British Columbia): meaningful consent, purpose limitation, access requests, breach records, privacy officer, Quebec transfer assessment. R if they apply; **L**.

## Other countries — check before expanding
Before opening to a market: data protection and localisation rules (for example India DPDP Act, Brazil LGPD, Australia Privacy Act and Online Safety Act, Japan APPI, South Korea PIPA, China PIPL), online-safety and age rules, rules on chat and anonymity services and content blocking, consumer protection, and any licensing for dating-style services. Bangladesh and other South Asian laws on digital services and data should be checked by local counsel. Mark each country: allowed / blocked / needs counsel.

## Best practices already followed (B)
Adults-only, no ID collection, no message storage, optional evidence, short retention, no analytics, deletion button, appeal route, audit log, role-based admin.

## Open items
Operator identity, hosting regions, processors and contracts, legal bases, governing law, child-safety reporting duties, DSA/OSA scope, backup retention, log retention, and age-assurance decision.
