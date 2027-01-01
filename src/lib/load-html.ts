import * as cheerio from "cheerio";
import { adapter } from "parse5-htmlparser2-tree-adapter";

/**
 * How deep a page's elements may sit inside one another. Real pages reach a few dozen; the
 * HTML parser walks its whole stack of open elements for every tag, so 100 kB of nested
 * `<div>` held a server for six seconds and 300 kB for over a minute, and reading text out
 * of the result overflowed the call stack.
 */
export const MAX_HTML_DEPTH = 500;

/** How many elements a page may open in all. A long page with its comments is some thousands. */
export const MAX_HTML_ELEMENTS = 300_000;

/** Thrown for a page too deep or too crowded to be worth parsing. */
export class UnreasonableHtmlError extends Error {
  constructor(what: string) {
    super(`Refusing to parse HTML: ${what}`);
    this.name = "UnreasonableHtmlError";
  }
}

/**
 * `cheerio.load` for a page somebody else wrote: parsing stops, with an
 * `UnreasonableHtmlError`, the moment the page passes either limit.
 *
 * Counted by the parser itself as it opens and closes elements, never by reading the tags
 * beforehand: which `</div>` closes what is the parser's to know. A time limit would not
 * do, because parsing never lets go of the thread for a timer to fire.
 */
export function loadHtml(html: string): cheerio.CheerioAPI {
  let depth = 0;
  let elements = 0;
  const treeAdapter: typeof adapter = {
    ...adapter,
    onItemPush() {
      if (++depth > MAX_HTML_DEPTH) throw new UnreasonableHtmlError(`nested past ${MAX_HTML_DEPTH}`);
      if (++elements > MAX_HTML_ELEMENTS) throw new UnreasonableHtmlError(`over ${MAX_HTML_ELEMENTS} elements`);
    },
    onItemPop() {
      depth--;
    },
  };
  return cheerio.load(html, { treeAdapter });
}
