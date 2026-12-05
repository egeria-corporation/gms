// SPDX-License-Identifier: AGPL-3.0-only
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { App } from "../src/app/App.tsx";
import { createMockServices } from "../src/app/services.tsx";
import { translator } from "../src/i18n/index.tsx";
import { messagePreview, renderedMessageHtml } from "../src/lib/messagePreview.ts";

describe("message preview", () => {
  it("renders markdown and sample fields, and keeps headings as h3", () => {
    const preview = messagePreview("Hello {{recipient.name}}", "# Award\n\n**{{award.amount}}** for [the award]({{links.award}})\n\n<script>alert(1)</script>");
    expect(preview.subject).toBe("Hello Harbor Light Shelter");
    expect(preview.html).toContain("<h3>Award</h3>");
    expect(preview.html).toContain("<strong>$120,000</strong>");
    expect(preview.html).toContain('href="https://gms.example/award"');
    expect(preview.html).not.toContain("**");
    expect(preview.html).not.toContain("<script");
    expect(preview.html).not.toContain("{{");
  });

  it("shows the gallery kit as a message, with the merge-field example in braces", async () => {
    render(
      <MemoryRouter initialEntries={["/templates/small-grants-program-kit"]}>
        <App services={createMockServices()} />
      </MemoryRouter>,
    );
    await screen.findByRole("heading", { name: /Small grants/i });
    const previews = [...document.querySelectorAll(".message-preview")];
    expect(previews.length).toBeGreaterThan(0);
    for (const el of previews) expect(el.innerHTML).not.toMatch(/\*\*|\]\(|\{'/);
    expect(previews.some((el) => el.textContent?.includes("$120,000"))).toBe(true);
    expect(screen.getAllByText(/\{\{recipient\.name\}\}/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("{'{");
    expect(translator("public")("galleryParts.wordsInDoubleBracesSuch")).toContain("{{recipient.name}}");
    expect(renderedMessageHtml("**bold**")).toBe("<p><strong>bold</strong></p>");
  });
});
