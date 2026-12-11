# Partner registration guards


## Partner approval and duplicate registration follow-up (11 December 2026)

The merchant review screenshot exposed a second gate: the approval check only recognised the API's legacy licence column. It now accepts an intact portal licence through the private registration-document reader. Missing or changed originals still block publication.

The owner authorised automatic partner and offer publication after licence/TIN verification. `ravu:publish-verified-partners` runs each minute, reconciles server-owned portal VERIFIED outcomes with current business/branch numbers and expiry, matching TIN, exact source-document key/hash, bounded file integrity, no anomalies, no account hold, active merchant owner and consent. It never promotes a rejected/suspended/archived shop or partner. Authenticated manual shop approval also publishes the eligible linked partner without needing OCR success. Each transition is audited; system approval has a separate versioned publication receipt, with no fabricated staff approver.

Eligible submitted merchant offers publish with bilingual content, active plans, redemption limit, valid date window, code, discount and original vehicle targeting. Expired, withdrawn, declined, already proposed or paused offers are not reactivated. The existing website also publishes new offers for approved businesses. Staff-authored governed drafts keep their own content and eligibility requirements; no blanket approval of arbitrary drafts is introduced. A merchant business sent back to review is excluded from member listings and offer eligibility immediately.

TIN and licence comparison normalises separators and case across shops, partners and their branches. Only an explicit shop/partner link shares one identity; inherited branch registration is allowed. New API and website registrations/edits reject conflicts with field-level messages, including “TIN already in use”. Licence OCR/reviewer completion rechecks extracted numbers. The website and API use the same database guard row to serialise checks. Existing duplicate records are retained and flagged, not silently merged or deleted. No external government lookup is claimed: matching TIN means matching the current verified licence evidence.

The admin layout is preserved. Its legacy file row now directs staff to the actual partner uploads rather than incorrectly reporting “Not uploaded”. Private opening still requires permission, fresh authentication, purpose and an audit receipt.

Release gate remains: preserve/recover existing private files and configure persistent website-RW/API-Docker-RO document storage before any deployment. SSH access was not restored to the agent in the last checked connection. Do not merge or trigger auto-deploy until recovery and mount verification are complete. No migration or dependency change is required for these follow-up code changes.


### Follow-up local validation

- Full API suite: 584 tests, 17,369 assertions, seven conditional skips; final automatic-publication regressions: seven tests / 36 assertions. PostgreSQL validation of the frozen source: 15 tests / 142 assertions in a disposable local database, which was removed afterward.
- Full website suite: 158 tests / 1,741 assertions, one conditional skip. Tests ran from an isolated source snapshot with local dependencies and fictional data; no deployment credentials or document bytes were used.
- Admin: all 153 unit tests, lint (zero errors; existing TanStack warning), typecheck and production build pass. The existing bundle-size warning remains. A resource-contention timeout was resolved by using one test worker, without increasing timeouts or retries.
- Admin PHPStan and changed-file Pint pass. No new dependencies or migrations. API/admin source secret scans have no findings; the website scan has five unchanged findings in existing test fixtures and zero introduced findings.
- Website staging's newer navy-navigation commit is preserved. Existing Figma layout and notification centre are retained.
- Not merged or deployed. Private-file recovery, persistent website-write/API-read-only mounts and authenticated staging verification are outstanding release gates.
