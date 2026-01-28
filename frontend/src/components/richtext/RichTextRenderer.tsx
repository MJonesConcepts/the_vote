'use client';

import React from 'react';

type RichPayload = {
  type: 'richtext';
  html: string;
  text?: string;
};

const parseRich = (content?: string | null): RichPayload | null => {
  if (!content) return null;
  try {
    const parsed = JSON.parse(content);
    if (parsed?.type === 'richtext' && typeof parsed.html === 'string') {
      return parsed as RichPayload;
    }
  } catch {
    // ignore
  }
  return null;
};

type Props = {
  content?: string | null;
  className?: string;
};

export default function RichTextRenderer({ content, className }: Props) {
  const rich = parseRich(content);
  if (!rich) {
    return <p className={className ?? 'whitespace-pre-wrap'}>{content}</p>;
  }
  return (
    <div
      className={className ?? 'richtext-body'}
      dangerouslySetInnerHTML={{ __html: rich.html }}
    />
  );
}
