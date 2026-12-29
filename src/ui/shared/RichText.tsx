// Stored rich text (the CMS editor's JSON document) as plain HTML elements, or a plain text field
// with its line breaks. Only text, paragraphs, headings, lists and line breaks are shown, and quotes
// and pictures where `media` allows them.
import type { ReactNode } from "react";
import { safeRichImage, safeRichLink } from "@/lib/rich-text";
import { FallbackImage } from "./FallbackImage";
import quote from "./Quote.module.css";
import classes from "./RichText.module.css";

export type RichNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
  content?: RichNode[];
};

function marked(node: RichNode, key: string): ReactNode {
  let value: ReactNode = node.text || "";
  for (const mark of node.marks || []) {
    if (mark.type === "bold") value = <strong key={`${key}-bold`}>{value}</strong>;
    if (mark.type === "italic") value = <em key={`${key}-italic`}>{value}</em>;
    if (mark.type === "link") {
      const href = safeRichLink(mark.attrs?.href);
      // Any other link shows its text.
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

function Picture({ src, alt }: { src: unknown; alt: unknown }) {
  return (
    <FallbackImage
      className={classes.picture}
      src={safeRichImage(src) ?? undefined}
      alt={typeof alt === "string" ? alt : ""}
      loading="lazy"
    />
  );
}

/** One node and its children, as React elements; quotes and pictures only with `media`. */
function renderRichNode(node: RichNode, key: string, media: boolean): ReactNode {
  const children = node.content?.map((child, index) =>
    renderRichNode(child, `${key}-${index}`, media),
  );
  switch (node.type) {
    case "doc":
      return <>{children}</>;
    case "text":
      return marked(node, key);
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
    case "blockquote":
      return media ? (
        <blockquote key={key} className={quote.quote}>
          {children}
        </blockquote>
      ) : null;
    case "image":
      return media ? <Picture key={key} src={node.attrs?.src} alt={node.attrs?.alt} /> : null;
    default:
      return null;
  }
}

export type RichTextProps = ({ document: RichNode } | { text: string }) & {
  /** Also shows the document's quotes and pictures. */
  media?: boolean;
};

export function RichText({ media = false, ...props }: RichTextProps) {
  return (
    <div className={classes.root}>
      {"document" in props ? renderRichNode(props.document, "root", media) : <p>{props.text}</p>}
    </div>
  );
}
