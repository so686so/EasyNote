// SPEC-001 3.3: markdown text to the HTML of the preview window.
import MarkdownIt from "markdown-it";
import type { Options } from "markdown-it";
import type Renderer from "markdown-it/lib/renderer.mjs";
import type StateCore from "markdown-it/lib/rules_core/state_core.mjs";
import type Token from "markdown-it/lib/token.mjs";

/** Blocks that carry their source lines (`data-line`, `data-end`) for the scroll sync. */
const LINE_BLOCKS = new Set([
  "paragraph_open",
  "heading_open",
  "blockquote_open",
  "list_item_open",
  "tr_open",
  "fence",
  "code_block",
  "hr",
]);

/** Source lines (0-based, end exclusive) on every block the scroll sync can aim at. */
function sourceLines(state: StateCore): void {
  for (const token of state.tokens) {
    if (token.map && LINE_BLOCKS.has(token.type)) {
      token.attrSet("data-line", String(token.map[0]));
      token.attrSet("data-end", String(token.map[1]));
    }
  }
}

const TASK = /^\[([ xX])\][ \t]/;

/** GitHub task lists: `- [ ] text` gets a checkbox in place of the brackets. */
function taskLists(state: StateCore): void {
  const tokens = state.tokens;
  for (let i = 2; i < tokens.length; i++) {
    const inline = tokens[i];
    if (inline.type !== "inline" || tokens[i - 1].type !== "paragraph_open" || tokens[i - 2].type !== "list_item_open") {
      continue;
    }
    const first = inline.children?.[0];
    const match = first?.type === "text" ? TASK.exec(first.content) : null;
    if (!first || !match) continue;
    first.content = first.content.slice(match[0].length);
    inline.content = inline.content.slice(match[0].length);
    const box = new state.Token("task_box", "input", 0);
    box.meta = { checked: match[1] !== " ", line: inline.map ? inline.map[0] : -1 };
    inline.children!.unshift(box);
    tokens[i - 2].attrJoin("class", "task-item");
  }
}

function taskBox(tokens: Token[], index: number): string {
  const { checked, line } = tokens[index].meta as { checked: boolean; line: number };
  return `<input type="checkbox" class="task-box" data-task-line="${line}"${checked ? " checked" : ""}>`;
}

/** SPEC-001 3.5: only web addresses are loaded; anything else is shown as its text. */
export function missingImage(alt: string, escape: (text: string) => string): string {
  return `<span class="image-missing">[이미지: ${escape(alt)}]</span>`;
}

export function createRenderer(): (text: string) => string {
  const md = new MarkdownIt({
    // Tags in the text are shown as text: nothing in a note can run or load by itself.
    html: false,
    linkify: true,
    breaks: false,
  });
  const escape = md.utils.escapeHtml;

  md.core.ruler.push("source_lines", sourceLines);
  md.core.ruler.push("task_lists", taskLists);
  md.renderer.rules.task_box = taskBox;

  md.renderer.rules.image = (tokens, index, _options: Options, _env: unknown, self: Renderer) => {
    const token = tokens[index];
    const alt = self.renderInlineAsText(token.children ?? [], _options, _env);
    const src = token.attrGet("src") ?? "";
    if (!/^https?:\/\//i.test(src)) return missingImage(alt, escape);
    return `<img src="${escape(src)}" alt="${escape(alt)}">`;
  };

  // The address shows on hover; clicking is stopped by the page.
  const linkOpen = md.renderer.rules.link_open;
  md.renderer.rules.link_open = (tokens, index, options, env, self) => {
    const token = tokens[index];
    const href = token.attrGet("href");
    if (href && !token.attrGet("title")) token.attrSet("title", href);
    return linkOpen ? linkOpen(tokens, index, options, env, self) : self.renderToken(tokens, index, options);
  };

  return (text) => md.render(text);
}
