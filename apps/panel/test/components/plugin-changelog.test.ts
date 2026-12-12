import { describe, expect, it } from "vitest";

import { renderPluginChangelog, repositoryUrl } from "@/lib/plugin-changelog";

// happy-dom's parser makes DOMPurify drop the first element of the output, so a sentinel goes first.
function render(source: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = renderPluginChangelog(`sentinel\n\n${source}`);
  return root;
}

describe("renderPluginChangelog", () => {
  it("renders headings, lists, emphasis and code", () => {
    const root = render("## 1.2.0\n\n- **Fixed** a `bug`\n- Added _things_\n");
    expect(root.querySelector("h2")?.textContent).toBe("1.2.0");
    expect(root.querySelectorAll("li")).toHaveLength(2);
    expect(root.querySelector("strong")?.textContent).toBe("Fixed");
    expect(root.querySelector("code")?.textContent).toBe("bug");
  });

  it("shows raw HTML as text instead of running it", () => {
    const root = render("<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>");
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector("script")).toBeNull();
    expect(root.textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("keeps a Markdown image as literal text and loads nothing", () => {
    const root = render("![logo](https://example.com/logo.png)");
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector("a")).toBeNull();
    expect(root.textContent).toContain("![logo](https://example.com/logo.png)");
  });

  it("opens http, https and mailto links in a new tab without an opener", () => {
    const root = render(
      "[a](https://example.com) [b](http://example.com) [c](mailto:a@example.com)",
    );
    const links = [...root.querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://example.com",
      "http://example.com",
      "mailto:a@example.com",
    ]);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });

  it("does not turn other schemes or relative paths into links", () => {
    const root = render(
      "[a](javascript:alert(1)) [b](ftp://example.com/x) [c](/etc/passwd) [d](data:text/html,x)",
    );
    expect(root.querySelector("a")).toBeNull();
    expect(root.textContent).toContain("[a](javascript:alert(1))");
  });

  it("returns nothing for an empty file", () => {
    expect(renderPluginChangelog("  \n")).toBe("");
  });
});

describe("repositoryUrl", () => {
  it("links an owner/repo slug to GitHub", () => {
    expect(repositoryUrl("abinest/hello")).toBe("https://github.com/abinest/hello");
  });

  it("returns null for anything else", () => {
    expect(repositoryUrl("https://evil.example/x")).toBeNull();
    expect(repositoryUrl("a/b/c")).toBeNull();
    expect(repositoryUrl("javascript:alert(1)")).toBeNull();
  });
});
