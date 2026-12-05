// SPDX-License-Identifier: AGPL-3.0-only
// Turns a template's markdown into the HTML a person sees. Merge fields are filled with obvious
// sample values, then the same renderer the mailer uses, then the rich-text sanitizer. Headings
// become h3 so the sanitizer keeps them.
import { sanitizeRichText } from "@gms/forms";
import { escapeHtml, markdownToHtml, renderTemplate, templateFields, type MergeFields } from "@gms/notify/render";

const SAMPLE: Record<string, string> = {
  "recipient.name": "Harbor Light Shelter",
  "application.title": "Shelter Health Liaison",
  "opportunity.title": "Community Health 2027",
  "funder.name": "Riverbend Community Foundation",
  "award.title": "Shelter Health Liaison",
  "award.amount": "$120,000",
  "decision.message": "After review, this application was not selected.",
  "links.award": "https://gms.example/award",
  "links.application": "https://gms.example/application",
  "links.status": "https://gms.example/status",
};

function nest(path: string, value: string, into: MergeFields): void {
  const parts = path.split(".");
  let cur: MergeFields = into;
  for (const part of parts.slice(0, -1)) {
    const next = cur[part];
    if (typeof next !== "object" || next === null) cur[part] = {};
    cur = cur[part] as MergeFields;
  }
  cur[parts[parts.length - 1]!] = value;
}

/** A value for every field the template names, so the preview never throws on a blank. */
export function sampleFields(template: string): MergeFields {
  const fields: MergeFields = {};
  for (const path of templateFields(template)) nest(path, SAMPLE[path] ?? `Sample ${path.split(".").pop()}`, fields);
  return fields;
}

/** Maps h1 and h2 to h3. The sanitizer keeps h3 and drops the others. */
export function headingsToH3(html: string): string {
  return html.replace(/<(\/?)h[12]\b([^>]*)>/gi, "<$1h3>");
}

/** Markdown (fields already filled) to sanitized HTML. */
export function renderedMessageHtml(markdown: string): string {
  return sanitizeRichText(headingsToH3(markdownToHtml(escapeHtml(markdown)))).html;
}

/** A template body, with sample values in place of {{fields}}, as sanitized HTML. */
export function messagePreview(subject: string, body: string): { subject: string; html: string } {
  const rendered = renderTemplate({ subject, body }, sampleFields(`${subject}\n${body}`));
  return { subject: rendered.subject, html: sanitizeRichText(headingsToH3(rendered.html)).html };
}
