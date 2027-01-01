import { describe, expect, it } from "vitest";
import { MAX_HTML_DEPTH, MAX_HTML_ELEMENTS, UnreasonableHtmlError, loadHtml } from "@/lib/load-html";
import { extractFromHtml } from "@/lib/recipe-extract";
import { captionFromHtml } from "@/lib/reel-import";

const nested = (depth: number) => `<html><body>${"<div>".repeat(depth)}Kage`;

describe("loadHtml", () => {
  it("reads an ordinary page as cheerio does", () => {
    const $ = loadHtml("<ul><li>Mel<li>Æg</ul><p>Bag<p>Spis");
    expect($("li").length).toBe(2);
    expect($("p").last().text()).toBe("Spis");
  });

  it("reads a long flat page, however many tags are left unclosed", () => {
    expect(loadHtml("<p>hej<br>".repeat(20_000))("p").length).toBe(20_000);
  });

  // 300,000 nested <div> ran for over a minute before there was a limit.
  it("refuses a page nested past the limit, before it has read all of it", () => {
    expect(() => loadHtml(nested(300_000))).toThrow(UnreasonableHtmlError);
    expect(() => loadHtml(nested(MAX_HTML_DEPTH - 10))).not.toThrow();
  });

  it("is not fooled by end tags that close nothing", () => {
    expect(() => loadHtml("<div><table><td></div>".repeat(5_000))).toThrow(UnreasonableHtmlError);
  });

  it("refuses more elements than any page has", () => {
    expect(() => loadHtml("<b></b>".repeat(MAX_HTML_ELEMENTS + 1))).toThrow(UnreasonableHtmlError);
  });

  it("is what the importers read with", () => {
    expect(() => extractFromHtml(nested(5_000), "https://example.com/")).toThrow(UnreasonableHtmlError);
    expect(captionFromHtml(nested(5_000))).toBeNull();
  });
});
