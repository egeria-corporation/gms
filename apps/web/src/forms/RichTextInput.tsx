// SPDX-License-Identifier: AGPL-3.0-only
// A small rich-text field for the form renderer. It reads and writes the same HTML string the
// read-only view shows, and every change is passed through sanitizeRichText before it is stored.
// The toolbar is bold, italic, lists and links: the tags the sanitizer allows, and nothing more.
import { useLayoutEffect, useRef, useState } from "react";
import { Bold, Italic, Link2, List, ListOrdered } from "lucide-react";
import { sanitizeRichText, stripTags } from "@gms/forms";
import { t } from "../screens/applicant/i18n.ts";

const SAFE_HREF = /^(https?:\/\/|mailto:)/i;

/** Browsers wrap new lines in divs. Those become paragraphs before the sanitizer sees them. */
export function normalizeEditableHtml(html: string): string {
  return html.replace(/<div\b[^>]*>/gi, "<p>").replace(/<\/div>/gi, "</p>").replace(/<span\b[^>]*>/gi, "").replace(/<\/span>/gi, "");
}

const empty = (html: string) => stripTags(html).replace(/\u00a0/g, " ").trim() === "";

interface Props {
  id: string;
  labelId: string;
  value: string;
  disabled: boolean;
  invalid: boolean;
  required: boolean;
  describedBy?: string;
  placeholder?: string;
  onChange: (value: string | undefined) => void;
  onBlur: () => void;
}

export function RichTextInput({ id, labelId, value, disabled, invalid, required, describedBy, placeholder, onChange, onBlur }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  const emitted = useRef(value);
  const savedRange = useRef<Range | null>(null);
  const [pressed, setPressed] = useState({ bold: false, italic: false, ul: false, ol: false });
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const linkErrorId = `${id}-link-err`;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (focused.current && value === emitted.current) return;
    const next = value ? sanitizeRichText(value).html : "";
    if (el.innerHTML !== next) el.innerHTML = next;
    emitted.current = value;
  }, [value]);

  function publish(rewrite: boolean) {
    const el = ref.current;
    if (!el) return;
    const { html, removed } = sanitizeRichText(normalizeEditableHtml(el.innerHTML));
    const next = empty(html) ? "" : html;
    if (rewrite || removed.length > 0) {
      if (el.innerHTML !== next) el.innerHTML = next;
    }
    if (next === emitted.current) return;
    emitted.current = next;
    onChange(next === "" ? undefined : next);
  }

  function syncPressed() {
    const node = document.getSelection()?.anchorNode;
    const inside = !!node && !!ref.current?.contains(node);
    const state = (command: string) => inside && typeof document.queryCommandState === "function" && document.queryCommandState(command);
    setPressed({ bold: state("bold"), italic: state("italic"), ul: state("insertUnorderedList"), ol: state("insertOrderedList") });
  }

  function command(name: string, argument?: string) {
    ref.current?.focus();
    if (typeof document.execCommand === "function") document.execCommand(name, false, argument);
    publish(false);
    syncPressed();
  }

  function rememberRange() {
    const sel = document.getSelection();
    const node = sel?.anchorNode;
    savedRange.current = sel && sel.rangeCount > 0 && node && ref.current?.contains(node) ? sel.getRangeAt(0).cloneRange() : savedRange.current;
  }

  function addLink() {
    const url = linkUrl.trim();
    if (!SAFE_HREF.test(url)) {
      setLinkError(t("form.richText.linkRejected"));
      return;
    }
    setLinkError(null);
    ref.current?.focus();
    const sel = document.getSelection();
    if (savedRange.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
    if (typeof document.execCommand === "function") document.execCommand("createLink", false, url);
    publish(true);
    setLinkOpen(false);
    setLinkUrl("");
  }

  const described = [describedBy, linkError ? linkErrorId : ""].filter(Boolean).join(" ") || undefined;

  return (
    <div className="rte">
      <div className="rte-bar" role="toolbar" aria-label={t("form.richText.toolbar")} onMouseDown={(e) => e.preventDefault()} onKeyUp={syncPressed} onMouseUp={syncPressed}>
        <button type="button" aria-pressed={pressed.bold} disabled={disabled} onClick={() => command("bold")}>
          <Bold className="ic ic-sm" aria-hidden="true" />
          <span className="sr">{t("form.richText.bold")}</span>
        </button>
        <button type="button" aria-pressed={pressed.italic} disabled={disabled} onClick={() => command("italic")}>
          <Italic className="ic ic-sm" aria-hidden="true" />
          <span className="sr">{t("form.richText.italic")}</span>
        </button>
        <button type="button" aria-pressed={pressed.ul} disabled={disabled} onClick={() => command("insertUnorderedList")}>
          <List className="ic ic-sm" aria-hidden="true" />
          <span className="sr">{t("form.richText.bulletList")}</span>
        </button>
        <button type="button" aria-pressed={pressed.ol} disabled={disabled} onClick={() => command("insertOrderedList")}>
          <ListOrdered className="ic ic-sm" aria-hidden="true" />
          <span className="sr">{t("form.richText.numberedList")}</span>
        </button>
        <button
          type="button"
          aria-pressed={linkOpen}
          aria-expanded={linkOpen}
          aria-controls={`${id}-link`}
          disabled={disabled}
          onMouseDown={rememberRange}
          onClick={() => setLinkOpen((open) => !open)}
        >
          <Link2 className="ic ic-sm" aria-hidden="true" />
          <span className="sr">{t("form.richText.link")}</span>
        </button>
      </div>
      {linkOpen && (
        <div className="rte-link" id={`${id}-link`}>
          <label className="sr" htmlFor={`${id}-url`}>
            {t("form.richText.linkUrl")}
          </label>
          <input
            id={`${id}-url`}
            className="inp"
            inputMode="url"
            value={linkUrl}
            aria-invalid={linkError ? true : undefined}
            aria-describedby={linkError ? linkErrorId : undefined}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addLink();
              }
            }}
          />
          <button type="button" className="btn btn-secondary" onClick={addLink}>
            {t("form.richText.addLink")}
          </button>
          {linkError && (
            <span className="err-msg" role="alert" id={linkErrorId}>
              {linkError}
            </span>
          )}
        </div>
      )}
      <div
        id={id}
        ref={ref}
        className={invalid ? "ta rte-body err" : "ta rte-body"}
        role="textbox"
        aria-multiline="true"
        aria-labelledby={labelId}
        aria-describedby={described}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        aria-disabled={disabled || undefined}
        contentEditable={disabled ? "false" : "true"}
        data-placeholder={placeholder || undefined}
        suppressContentEditableWarning
        onFocus={() => {
          focused.current = true;
        }}
        onBlur={() => {
          focused.current = false;
          publish(true);
          onBlur();
        }}
        onInput={() => publish(false)}
        onKeyUp={syncPressed}
        onMouseUp={syncPressed}
      />
    </div>
  );
}
