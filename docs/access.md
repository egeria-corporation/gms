# Private access

Who can see a call, and who can start an application. One module, `apps/api/src/services/access.ts`,
answers both. Public pages, CommonGrants reads, search, feeds, the sitemap, the OpenGrants index,
the embed, digests, and apply all use it.

## Visibility

`programs.visibility` and `opportunities.visibility` are `public`, `unlisted`, or `private`. New
rows are `public`.

| | Lists, feeds, sitemap, index, digests | Slug page and embed | CommonGrants by id |
|---|---|---|---|
| Public | Yes | Yes | Yes |
| Unlisted | No | Yes, for anyone with the link | Yes |
| Private | No | 404 | 404 |

Staff of the owning workspace can read a private call, including by its CommonGrants id. A fund
advisor sees it only when the call's program is in their funds. Everyone else gets 404, so a
private call does not confirm that it exists.

`publish.publicPage` stays for one release. It is derived: `public` is true, `unlisted` and
`private` are false. A row saved before this change with `publicPage` false and no visibility is
treated as unlisted, so it stays out of lists and still returns by CommonGrants id. The slug page
now opens for that row. That change is recorded in `docs/decisions.md` (2026-12-13).

A call cannot be more visible than its program (`422 exceeds_program_visibility`). Saving a
program as less visible lowers its calls in the same request, and each change is written to the
ledger as `opportunity.visibility_lowered`. A private program also turns `awards_confidential` on
for awards created after the change. Awards that already exist stay as they are.

## Who can apply

`opportunities.apply_access` is `open` or `invited`. A private call cannot be open
(`422 private_needs_invited`). A public call can be invited.

An invitation is a row in `competition_invitations`: an email or an applicant workspace, a token
stored only as its SHA-256, and a status of sent, accepted, revoked, or expired. The tables are
service role only. Anonymous and signed-in users cannot read them.

Accepting binds the invitation to an applicant workspace where the signed-in person is an admin.
An email invitation also requires that the signed-in address is the one invited. Until then, an
invited call answers `403 not_invited` to someone who can see it, and a private call answers 404.
Revoking before submit removes access. After the organization submits, revoke answers
`409 invitation_used`.

Sending uses the same daily limits as a direct-award invitation, counted in
`competition_invitation_sends` so the two quotas do not mix. The note on an invitation cannot
contain a link. An agent that invites waits for a person's approval (`invite_to_competition`).

## How many applications

`opportunities.application_limit`:

| Value | What happens |
|---|---|
| `per_competition` | Starting again returns the application already in progress. This is the default, and it is the check apply already had. |
| `none` | The same organization can start another application to the same competition. |
| `per_opportunity` | `409 application_limit_reached`, naming the application already on file for this call. |
| `per_program_per_fiscal_year` | The same, across the program's calls in the program's fiscal year (or the current UTC year when the program has none). |

The organization is the Passport `orgId` when the workspace is linked, and the applicant workspace
otherwise.

## Routes

| Method | Path | Who |
|---|---|---|
| `GET` | `/gms/competitions/{id}/invitations` | Funder staff. A fund advisor sees only their funds. |
| `POST` | `/gms/competitions/{id}/invitations` | A person with `competitions:write`. An agent waits for approval. |
| `POST` | `/gms/competition-invitations/{id}/resend` | The same gate as invite. Once. |
| `POST` | `/gms/competition-invitations/{id}/revoke` | Funder staff, before submit. |
| `GET` | `/gms/my/invitations` | The applicant workspace. The home hides this when it is empty. |
| `POST` | `/gms/my/invitations/lookup` | The signed-in person, with the token. |
| `POST` | `/gms/my/invitations/accept` | An admin of the applicant workspace. |

The public page is `/f/{handle}/o/{slug}`. The invitation link is
`/invitations/competition?token=`.
