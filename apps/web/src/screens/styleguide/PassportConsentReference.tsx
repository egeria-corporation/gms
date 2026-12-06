// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from "react-router";
import { ArrowRight, BadgeCheck, Banknote, Building, Check, Clock, Pencil, ShieldCheck, X } from "lucide-react";

export default function PassportConsentReference() {
  return (
    <>
      <title>{"Passport consent — OpenGrants GMS"}</title>
      <div
        className="gms gms-applicant u-display-flex u-flex-direction-column u-min-height-100vh u-bg-hero"

      >
        <header className="u-height-sp-16 u-display-flex u-align-items-center u-justify-content-space-between u-padding-0-sp-10 u-border-bottom-1px-solid-line u-bg-surface"
        >
          <div className="row u-gap-10px">
            <img className="u-width-sp-7 u-height-sp-7" src="/brand/opengrants-icon-color.png" alt="" />
            <span className="u-font-family-font-display u-fw-700 fs-xl text-ink-900">
              OpenGrants <span className="u-c-teal u-font-weight-500">Passport</span>
            </span>
          </div>
          <div className="row u-gap-10px">
            <span className="small muted">Signed in as Maria Santos</span>
            <span className="av av-t">MS</span>
          </div>
        </header>
        <main className="u-flex-1-1-auto u-display-flex u-justify-content-center u-padding-sp-12-sp-10-sp-16">
          <div className="u-display-grid u-grid-template-columns-620px-320px u-gap-sp-7 u-align-items-start u-max-width-1120px">
            <section className="card u-box-shadow-shadow-card-hover">
              <div className="card-b u-padding-sp-8 u-display-flex u-flex-direction-column u-gap-22px">
                <div className="row u-gap-sp-4">
                  <div className="u-display-flex u-align-items-center u-gap-10px">
                    <span className="u-width-sp-12 u-height-sp-12 u-r-md u-bg-surface u-border-1px-solid-line u-display-inline-flex u-align-items-center u-justify-content-center"
                    >
                      <img className="u-width-sp-7 u-height-sp-7" src="/brand/opengrants-icon-color.png" alt="" />
                    </span>
                    <ArrowRight className="ic ic-md text-ink-500" aria-hidden="true" />
                    <span className="av av-xl av-t u-r-md">
                      AC
                    </span>
                  </div>
                  <div>
                    <h1 className="fs-2xl">OpenGrants GMS wants access to Alder Creek Family Services</h1>
                    <p className="small muted u-margin-top-sp-1">
                      You are signed in to Passport as Maria Santos, Executive Director. You can allow this for your organization.
                    </p>
                  </div>
                </div>
                <div className="u-display-flex u-flex-direction-column u-gap-sp-3">
                  <span className="eyebrow">This will let OpenGrants GMS</span>
                  <div className="u-display-flex u-flex-direction-column u-border-1px-solid-line u-r-md u-overflow-hidden"
                  >
                    <div className="u-display-grid u-grid-template-columns-24px-minmax-0-1fr u-gap-14px u-padding-14px-sp-4 u-border-bottom-1px-solid-surface-sunk"
                    >
                      <Building className="ic ic-md u-c-teal" aria-hidden="true" />
                      <div>
                        <div className="b">Read your organization profile and documents</div>
                        <div className="small muted u-margin-top-2px">
                          Legal name, tax status, address, representatives, and the files in your locker.
                        </div>
                        <span className="mono muted u-display-inline-block u-margin-top-6px">
                          org:read
                        </span>
                      </div>
                    </div>
                    <div className="u-display-grid u-grid-template-columns-24px-minmax-0-1fr u-gap-14px u-padding-14px-sp-4 u-border-bottom-1px-solid-surface-sunk"
                    >
                      <Pencil className="ic ic-md u-c-teal" aria-hidden="true" />
                      <div>
                        <div className="b">See change requests from funders and propose changes you approve</div>
                        <div className="small muted u-margin-top-2px">
                          A funder can suggest a correction (for example a new contact). Nothing changes in Passport until you accept it.
                        </div>
                        <span className="mono muted u-display-inline-block u-margin-top-6px">
                          org.changes:read · org.changes:write
                        </span>
                      </div>
                    </div>
                    <div className="u-display-grid u-grid-template-columns-24px-minmax-0-1fr u-gap-14px u-padding-14px-sp-4">
                      <Banknote className="ic ic-md u-c-teal" aria-hidden="true" />
                      <div>
                        <div className="b">See payee status (bank name and last 4 digits only — never full account details)</div>
                        <div className="small muted u-margin-top-2px">
                          So funders can tell whether a payment is ready to release. The GMS cannot add, edit or remove a destination.
                        </div>
                        <span className="mono muted u-display-inline-block u-margin-top-6px">
                          payee:status
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-sp-4">
                  <div className="u-display-flex u-flex-direction-column u-gap-6px">
                    <span className="eyebrow">Who is asking</span>
                    <div className="row u-gap-sp-2">
                      <span className="b">OpenGrants GMS</span>
                      <span className="bdg bdg-ok">
                        <BadgeCheck className="ic" aria-hidden="true" />
                        Verified publisher
                      </span>
                    </div>
                    <span className="small muted">gms.opengrants.io · operated by OpenGrants</span>
                  </div>
                  <div className="u-display-flex u-flex-direction-column u-gap-6px">
                    <span className="eyebrow">Not shared</span>
                    <ul className="small u-display-flex u-flex-direction-column u-gap-sp-1 text-ink-700">
                      <li className="row u-gap-6px">
                        <X className="ic ic-sm text-dng" aria-hidden="true" />
                        Full account or routing details
                      </li>
                      <li className="row u-gap-6px">
                        <X className="ic ic-sm text-dng" aria-hidden="true" />
                        Representatives’ personal identity documents
                      </li>
                      <li className="row u-gap-6px">
                        <X className="ic ic-sm text-dng" aria-hidden="true" />
                        Your other funders’ private records
                      </li>
                    </ul>
                  </div>
                </div>
                <div
                  className="row u-justify-content-space-between u-gap-sp-3 u-flex-wrap-wrap u-padding-top-6px u-border-top-1px-solid-surface-sunk"

                >
                  <span className="small muted row u-gap-6px">
                    <Clock className="ic ic-sm" aria-hidden="true" />
                    Access lasts until you revoke it. You can revoke it any time in Passport.
                  </span>
                  <div className="row u-gap-10px">
                    <button className="btn btn-secondary btn-lg">Deny</button>
                    <Link to="/onboarding/applicant" className="btn btn-primary btn-lg">
                      Allow
                    </Link>
                  </div>
                </div>
              </div>
            </section>
            <aside className="u-display-flex u-flex-direction-column u-gap-sp-4">
              <div className="card u-padding-sp-5 u-display-flex u-flex-direction-column u-gap-sp-3">
                <div className="row u-gap-sp-2">
                  <ShieldCheck className="ic u-c-teal" aria-hidden="true" />
                  <h3>Why this is safe</h3>
                </div>
                <ul className="u-display-flex u-flex-direction-column u-gap-10px fs-md text-ink-700">
                  <li className="u-display-flex u-gap-sp-2">
                    <Check className="ic text-ok u-margin-top-2px" aria-hidden="true" />
                    <span>Your record stays in Passport. The GMS reads it; it does not keep a separate copy you have to maintain.</span>
                  </li>
                  <li className="u-display-flex u-gap-sp-2">
                    <Check className="ic text-ok u-margin-top-2px" aria-hidden="true" />
                    <span>Every value the GMS shows carries a “From Passport” mark, so you always know where it came from.</span>
                  </li>
                  <li className="u-display-flex u-gap-sp-2">
                    <Check className="ic text-ok u-margin-top-2px" aria-hidden="true" />
                    <span>
                      Each funder on the GMS asks for its own consent before reading your profile. Allowing the GMS does not grant any
                      funder.
                    </span>
                  </li>
                  <li className="u-display-flex u-gap-sp-2">
                    <Check className="ic text-ok u-margin-top-2px" aria-hidden="true" />
                    <span>Bank destination changes happen only in Passport, with a cooling-off period and a notice to you.</span>
                  </li>
                </ul>
              </div>
              <div
                className="card u-padding-sp-5 u-display-flex u-flex-direction-column u-gap-sp-2 u-bg-hover"

              >
                <span className="eyebrow">Later</span>
                <p className="fs-md">See every app and funder with access, what they can read, and revoke any of them.</p>
                <Link to="/w/alder-creek/team" className="small b row u-gap-6px">
                  Manage access later in Passport
                  <ArrowRight className="ic ic-sm" aria-hidden="true" />
                </Link>
              </div>
              <p className="small muted u-padding-0-sp-1">
                Problem with this request? <Link to="/">Report it to OpenGrants</Link>.
              </p>
            </aside>
          </div>
        </main>
      </div>
    </>
  );
}
