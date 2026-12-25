// Stored rich text (the CMS editor's JSON document) as plain HTML elements, or a plain text field
// with its line breaks. Only text, paragraphs, headings, lists and line breaks are shown.
import type { ReactNode } from "react";
import { safeWorkshopLink } from "@/lib/workshop-rich-text";
import classes from "./RichText.module.css";

export type RichNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
  content?: RichNode[];
};

export type RichTextRules = {
  /** The href a link mark gets, or null to show its text without a link. */
  link: (href: unknown) => string | null;
  /** Nodes beyond the basic set; without it, or when it returns undefined, they are left out. */
  other?: (node: RichNode, key: string, children: ReactNode) => ReactNode;
};

const LOCAL_HTTP = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/;

// Links leave only for https, mailto or a local development server.
const SAFE_RULES: RichTextRules = {
  link: (value) => {
    const href = safeWorkshopLink(value);
    return href && (/^(https:|mailto:)/.test(href) || LOCAL_HTTP.test(href)) ? href : null;
  },
};

function marked(node: RichNode, key: string, rules: RichTextRules): ReactNode {
  let value: ReactNode = node.text || "";
  for (const mark of node.marks || []) {
    if (mark.type === "bold") value = <strong key={`${key}-bold`}>{value}</strong>;
    if (mark.type === "italic") value = <em key={`${key}-italic`}>{value}</em>;
    if (mark.type === "link") {
      const href = rules.link(mark.attrs?.href);
      if (!href) continue;
      const external = /^https?:/.test(href);
      value = (
        <a
          key={`${key}-link`}
          href={href}
          target={external ? "_blank" : undefined}
          rel={external ? "noreferrer" : undefined}
        >
          {value}
        </a>
      );
    }
  }
  return <span key={key}>{value}</span>;
}

function listStart(node: RichNode): number | undefined {
  const start = node.attrs?.start;
  return Number.isSafeInteger(start) && Number(start) >= 0 ? Number(start) : undefined;
}

/** One node and its children, as React elements; `rules` decide links and other nodes. */
export function renderRichNode(node: RichNode, key: string, rules: RichTextRules): ReactNode {
  const children = node.content?.map((child, index) =>
    renderRichNode(child, `${key}-${index}`, rules),
  );
  switch (node.type) {
    case "doc":
      return <>{children}</>;
    case "text":
      return marked(node, key, rules);
    case "paragraph":
      return <p key={key}>{children}</p>;
    case "heading": {
      const level = Number(node.attrs?.level || 2);
      if (level === 3) return <h3 key={key}>{children}</h3>;
      if (level === 4) return <h4 key={key}>{children}</h4>;
      return <h2 key={key}>{children}</h2>;
    }
    case "bulletList":
      return <ul key={key}>{children}</ul>;
    case "orderedList":
      return (
        <ol key={key} start={listStart(node)}>
          {children}
        </ol>
      );
    case "listItem":
      return <li key={key}>{children}</li>;
    case "hardBreak":
      return <br key={key} />;
    default:
      return rules.other?.(node, key, children) ?? null;
  }
}

export type RichTextProps = { document: RichNode } | { text: string };

export function RichText(props: RichTextProps) {
  return (
    <div className={classes.root}>
      {"document" in props ? (
        renderRichNode(props.document, "root", SAFE_RULES)
      ) : (
        <p>{props.text}</p>
      )}
    </div>
  );
}
