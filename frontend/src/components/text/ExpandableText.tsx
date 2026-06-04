"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";

type ExpandableTextProps = {
  text?: string | null;
  limit?: number;
  className?: string;
};

function decodeBasicEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function getPlainText(value?: string | null) {
  if (!value) return "";

  let text = value;
  try {
    const parsed = JSON.parse(value);
    if (parsed?.type === "richtext") {
      text = typeof parsed.text === "string" ? parsed.text : String(parsed.html || "");
    }
  } catch {
    // Plain text or HTML-like content.
  }

  return decodeBasicEntities(text.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export default function ExpandableText({ text, limit = 80, className }: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);
  const plainText = useMemo(() => getPlainText(text), [text]);

  if (!plainText) return null;

  const shouldTruncate = plainText.length > limit;
  const visibleText = shouldTruncate && !expanded ? `${plainText.slice(0, limit).trimEnd()}...` : plainText;

  return (
    <span className={clsx("whitespace-pre-wrap", className)}>
      {visibleText}
      {shouldTruncate ? (
        <>
          {" "}
          <button
            type="button"
            className="font-medium text-primary hover:text-primary/80"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setExpanded((value) => !value);
            }}
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        </>
      ) : null}
    </span>
  );
}
