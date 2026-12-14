# Applicant collaboration

An applicant workspace can invite another organization onto one application, name the partners, ask a fiscal sponsor to approve, and send one report to more than one funder.

The invitation is a row in `shares` that this workspace owns, with role `editor` or `commenter`. It is not membership. An editor can change answers. A commenter can read. Only the owning applicant workspace can submit or withdraw. The funder does not see these collaborators. A change records the field path and the editor's workspace in `application_edits`, and the form response marks the field `collaborator:<user>`.

A partner is a row in `application_partners`: a partner workspace, or a typed name and email, with role `co_lead`, `partner`, or `subrecipient`, and an optional budget share in minor units. Until the partner confirms, the status is pending. The award still goes to the lead. There is no partner award, schedule, or tranche. Named partners are `customFields.gms.partners` on the CommonGrants application, checked with `@common-grants/sdk` before the projection is returned. `verified` is true only when that partner workspace has a linked Passport organization.

A fiscal sponsor is a `sponsored_projects` row: the project (name, description, contact) and the sponsor workspace. The sponsor is invited as an editor. Submit is refused until the sponsor approves. That check is a guard on the application machine's submit transition. The award recipient is the sponsor's workspace, and that workspace's Passport record is the one on the award. Eligibility uses the sponsor's tax status (`profile.commonApp.irs`) and the project's other facts. The screen says "Sponsored project of {sponsor}".

One accepted report can be sent to several funders. Each copy is bound to that funder's requirement, carries that funder's addendum only, and records a `shared_submission` consent naming that funder. Each requirement then moves through its own workflow, and that funder can accept the copy. A reference copy with no requirement, from the earlier share, still cannot be accepted.

An answer or a document can be shared as a viewer. The receiving workspace can copy it into their own library. The copy is a new row. The original stays.

The screen is `/w/:ws/applications/:id/coalition`. Submit stays a person's action. Approving as the sponsor is a signed-in person only: an agent cannot file it.
