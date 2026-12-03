// SPEC-001 3.3: which links of the preview may be opened in the browser.

/** The full address when it is a web address (http or https), else null. */
export function webAddress(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const url = new URL(href);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname ? url.href : null;
  } catch {
    // Not an absolute address: a path, a fragment, plain text.
    return null;
  }
}
