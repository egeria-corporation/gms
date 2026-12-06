// SPDX-License-Identifier: AGPL-3.0-only
// `/templates` — the public template gallery: application forms, rubrics, report forms, email
// templates and program kits any funder can copy into its own workspace. No sign-in to browse.
// Filters by kind and tag, and a search over titles, summaries and tags, kept in the address so a
// filtered view can be shared.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { LayoutTemplate, Search, ShieldCheck, Users } from "lucide-react";
import { GALLERY_KINDS, KIND_PLURAL, LICENCE, type GalleryKind, type GalleryList } from "../../api/gallery.ts";
import { useGalleryApi, useGalleryQuery } from "../../api/galleryHooks.ts";
import { useServices } from "../../app/services.tsx";
import { EmptyState, ErrorBanner, Loading } from "../../components/ui.tsx";
import { AuthorLine, GalleryFrame, KindBadge, TagList, tagLabel } from "./galleryParts.tsx";

import { translator } from "../../i18n/index.tsx";

const tr = translator("public");
const isKind = (v: string | null): v is GalleryKind => !!v && (GALLERY_KINDS as string[]).includes(v);

function ModeratorLink() {
  const { sessionState } = useServices();
  const api = useGalleryApi();
  const [moderator, setModerator] = useState(false);
  useEffect(() => {
    if (sessionState.status !== "signedIn") return;
    let live = true;
    api.isModerator().then(
      (m) => live && setModerator(m),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [api, sessionState.status]);
  if (!moderator) return null;
  return (
    <Link to="/gallery/moderation" className="btn btn-secondary btn-sm u-align-self-flex-start">
      <ShieldCheck className="ic" aria-hidden="true" />
      {tr("gallery.reviewSharedTemplates")}
    </Link>
  );
}

export default function Gallery() {
  const [params, setParams] = useSearchParams();
  const kindParam = params.get("kind");
  const kind = isKind(kindParam) ? kindParam : undefined;
  const tag = params.get("tag") ?? "";
  const q = params.get("q") ?? "";
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const list = useGalleryQuery<GalleryList>((api) => api.list({ ...(kind ? { kind } : {}), ...(tag ? { tag } : {}), ...(q ? { q } : {}) }), [kind, tag, q]);

  const update = (key: "kind" | "tag" | "q", value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const vocabulary = list.data?.tags;

  return (
    <>
      <title>{tr("gallery.templateGalleryOpengrantsGms")}</title>
      <meta name="description" content={tr("gallery.freeReadyToUseGrant")} />
      <GalleryFrame>
        <section className="u-bg-hero u-padding-top-sp-10 u-padding-bottom-sp-8">
          <div className="wrap-c u-display-flex u-flex-direction-column u-gap-14px">
            <span className="og-eyebrow u-color-og-teal-dark">
              <LayoutTemplate className="ic" aria-hidden="true" />
              {tr("gallery.templateGallery")}
            </span>
            <h1 className="fs-4xl u-max-width-760px u-color-og-navy-dark">{tr("gallery.readyToUseTemplatesFor")}</h1>
            <p className="fs-xl u-max-width-720px u-line-height-1-6">
              {tr("gallery.applicationFormsScoringRubricsReport", { name: LICENCE.name })}
            </p>
            <ModeratorLink />
          </div>
        </section>

        <div className="wrap-c u-display-flex u-flex-direction-column u-gap-18px u-padding-top-sp-6 u-padding-bottom-sp-12">
          <form
            role="search"
            aria-label={tr("gallery.findATemplate")}
            className="filterbar"
            onSubmit={(e) => {
              e.preventDefault();
              update("q", text.trim() || undefined);
            }}
          >
            <label className="sr" htmlFor="gallery-q">
              {tr("gallery.searchTemplates")}
            </label>
            <span className="search u-flex-1-1-280px u-max-width-420px">
              <Search className="ic" aria-hidden="true" />
              <input id="gallery-q" type="search" placeholder={tr("gallery.searchTemplates")} value={text} onChange={(e) => setText(e.target.value)} />
            </span>
            <button type="submit" className="btn btn-secondary">
              {tr("gallery.search")}
            </button>
            <label className="sr" htmlFor="gallery-tag">
              {tr("gallery.tag")}
            </label>
            <select id="gallery-tag" className="sel u-width-auto" value={tag} onChange={(e) => update("tag", e.target.value || undefined)}>
              <option value="">{tr("gallery.anyTag")}</option>
              {vocabulary && (
                <>
                  <optgroup label={tr("gallery.fieldOfWork")}>
                    {vocabulary.fieldOfWork.map((t) => (
                      <option key={t} value={t}>
                        {tagLabel(t)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={tr("gallery.grantSize")}>
                    {vocabulary.grantSize.map((t) => (
                      <option key={t} value={t}>
                        {tagLabel(t)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={tr("gallery.audience")}>
                    {vocabulary.audience.map((t) => (
                      <option key={t} value={t}>
                        {tagLabel(t)}
                      </option>
                    ))}
                  </optgroup>
                </>
              )}
            </select>
          </form>
          <div className="filterbar" role="group" aria-label={tr("gallery.kindOfTemplate")}>
            <button type="button" className={kind ? "fchip" : "fchip on"} aria-pressed={!kind} onClick={() => update("kind", undefined)}>
              {tr("gallery.all")}
            </button>
            {GALLERY_KINDS.map((k) => (
              <button key={k} type="button" className={kind === k ? "fchip on" : "fchip"} aria-pressed={kind === k} onClick={() => update("kind", kind === k ? undefined : k)}>
                {KIND_PLURAL[k]}
              </button>
            ))}
          </div>

          {list.status === "loading" && <Loading label={tr("gallery.loadingTemplates")} />}
          {list.status === "error" && <ErrorBanner error={list.error} onRetry={list.reload} title={tr("gallery.theGalleryCouldNotBe")} />}
          {list.status === "ready" && (
            <>
              <p className="small muted" role="status">
                {tr("gallery.templateCount", { count: list.data.total })}
              </p>
              {list.data.items.length === 0 ? (
                <EmptyState icon={LayoutTemplate} title={tr("gallery.noTemplatesMatch")}>
                  {tr("gallery.tryFewerWordsOrAnother")}
                </EmptyState>
              ) : (
                <ul className="u-list-style-none u-padding-0 u-margin-0 u-display-grid u-grid-template-columns-8a983299 u-gap-sp-4" aria-label={tr("gallery.templates2")}>
                  {list.data.items.map((item) => (
                    <li key={item.slug} className="card u-display-flex u-flex-direction-column">
                      <div className="card-b u-display-flex u-flex-direction-column u-gap-10px u-flex-1">
                        <KindBadge kind={item.kind} />
                        <h2 className="fs-xl u-margin-0">
                          <Link to={`/templates/${item.slug}`}>{item.title}</Link>
                        </h2>
                        <p className="small u-line-height-1-55 u-margin-0">
                          {item.summary}
                        </p>
                        <TagList tags={item.tags} />
                      </div>
                      <div className="card-f u-justify-content-space-between u-flex-wrap-wrap">
                        <AuthorLine author={item.author} />
                        <span className="row small muted u-gap-sp-1">
                          <Users className="ic ic-sm" aria-hidden="true" />
                          {tr("gallery.used", { count: item.usesCount })}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </GalleryFrame>
    </>
  );
}
