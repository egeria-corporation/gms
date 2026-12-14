# Sharing a record with another funder

One funder can share one record with another funder. The other funder stays in their own workspace.
A share is not membership, and it never grants a status change, a decision, an award, a payment, an
invitation, or the right to create another share.

## What can be shared

`program`, `competition`, `application`, `award`, `submission`, or `docket`. A docket is a
competition: the receiving funder sees titles and statuses, not answers.

Roles accumulate. A commenter can do what a viewer can. A reviewer can do what a commenter can, and
only on a competition. An editor can do what a reviewer can. None of them can change the record's
status, decide it, award it, pay it, invite someone, or share it onward.

Sharing a setup, a rubric, or a docket needs no consent. Sharing an application, its answers, a
report, or the applicant's documents needs a live consent with basis `funder_share` that names that
applicant and the **receiving** funder. Until then the share is listed as waiting and grants
nothing. Revoking the consent removes access at once.

## The flows on this one service

- **Borrow a reviewer.** The receiving funder's person is assigned to one submitted application.
  They are not a member here. They can score that assignment after the applicant consents. They
  cannot open an application they were not assigned, and they cannot change a status or record a
  decision. The owner's conflict check still applies.
- **A second opinion.** A commenter share. Comments sit on a thread with visibility `funders`.
  Applicants never see that thread.
- **A referral.** An application share. The receiving funder sees nothing of it until the applicant
  grants consent.
- **A shared grantee.** Linking two awards writes a viewer share each way. Either funder can leave.
  Payments stay in Passport: the link writes no schedule, tranche, or destination.
- **Copy a setup.** Forms, the rubric, eligibility rules, and letter templates are copied into the
  receiving workspace as new drafts. Applications are not copied.
- **A shared docket.** Titles and statuses only.

An email share works like an invitation. The person signs in with that address, picks a funder
workspace where they are an admin, and the share binds to it. The address is cleared from the row.
The ledger keeps it masked.

## Where it shows

`/w/{handle}/sharing` lists Shared by us and Shared with us, with Revoke and Leave. It is not in
the rail.

Expired and revoked shares grant nothing on the API, in MCP, and in the web app.
