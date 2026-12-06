// SPEC-044 3.7, SPEC-045: what the thing under the mouse does, readable over any text. The
// text area is tinted in the mode colour and a box in its middle gives the name, what
// happens and how to run it. One sentence to a line; the box is as wide as the longest.

export interface HelpText {
  title: string;
  /** What happens: one sentence each. */
  lines: string[];
  /** How to run it: one sentence each. A key is written between backticks. */
  how: string[];
}

export interface HelpCard {
  /** `tint` false: the box alone, the text area keeps its look (SPEC-039: nothing will happen). */
  show(text: HelpText, tint?: boolean): void;
  hide(): void;
}

/** One card for the window: the radial bar and the buttons share it. */
export function createHelpCard(host: HTMLElement): HelpCard {
  let tint: HTMLElement | undefined;
  let card: HTMLElement | undefined;

  const line = (sentence: string) => {
    const node = document.createElement("div");
    // `Ctrl` becomes a key cap.
    sentence.split("`").forEach((part, index) => {
      if (index % 2 === 0) {
        node.append(part);
      } else {
        const key = document.createElement("b");
        key.textContent = part;
        node.append(key);
      }
    });
    return node;
  };

  return {
    show(text, tinted = true) {
      if (!tint || !card) {
        tint = document.createElement("div");
        tint.className = "help-tint";
        card = document.createElement("div");
        card.className = "help-card";
        card.innerHTML =
          '<div class="help-card-title"></div><div class="help-card-detail"></div><div class="help-card-how"></div>';
        for (const node of [tint, card]) {
          node.setAttribute("aria-hidden", "true");
          document.body.append(node);
        }
        // Styled once before the class goes on, so that the first appearance fades in too.
        void card.offsetWidth;
      }
      const area = host.getBoundingClientRect();
      tint.style.left = `${area.left}px`;
      tint.style.top = `${area.top}px`;
      tint.style.width = `${area.width}px`;
      tint.style.height = `${area.height}px`;
      card.children[0].textContent = text.title;
      card.children[1].replaceChildren(...text.lines.map(line));
      card.children[2].replaceChildren(...text.how.map(line));
      // Always the middle of the text area, over whatever is there.
      card.style.left = `${Math.round(area.left + area.width / 2)}px`;
      card.style.top = `${Math.round(area.top + area.height / 2)}px`;
      tint.classList.toggle("help-on", tinted);
      card.classList.add("help-on");
    },
    hide() {
      tint?.classList.remove("help-on");
      card?.classList.remove("help-on");
    },
  };
}
