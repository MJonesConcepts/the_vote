'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight, Image as ImageIcon } from 'lucide-react';
import { clsx } from 'clsx';

type Payload = {
  type: 'richtext';
  html: string;
  text: string;
};

type Props = {
  value?: string;
  onChange: (payload: Payload) => void;
  placeholder?: string;
  className?: string;
  onImageUpload?: (file: File) => Promise<string | null>;
};

const parseRich = (value?: string): Payload | null => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (parsed?.type === 'richtext' && typeof parsed.html === 'string') return parsed as Payload;
  } catch {
    // ignore
  }
  return null;
};

export default function RichTextEditor({ value, onChange, placeholder, className, onImageUpload }: Props) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const lastAppliedRef = useRef<string | null>(null);

  const initial = useMemo(() => parseRich(value), [value]);

  // Strip inline color styles so stored dark-mode colours don't render invisible in light mode
  function stripColors(html: string): string {
    if (!html || typeof document === 'undefined') return html;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
      el.style.removeProperty('color');
    });
    doc.querySelectorAll('font[color]').forEach((el) => el.removeAttribute('color'));
    return doc.body.innerHTML;
  }

  useEffect(() => {
    if (!editorRef.current) return;
    if (isFocused) return;

    const nextHtml = initial?.html ?? null;
    const nextText = !nextHtml && value ? value : null;

    const currentHtml = editorRef.current.innerHTML;
    const desired = nextHtml ?? (nextText ? nextText : '');

    if (lastAppliedRef.current === desired) return;
    if (desired === currentHtml) {
      lastAppliedRef.current = desired;
      return;
    }

    if (nextHtml) {
      editorRef.current.innerHTML = stripColors(nextHtml);
    } else if (nextText) {
      editorRef.current.innerText = nextText;
    } else {
      editorRef.current.innerHTML = '';
    }

    lastAppliedRef.current = desired;
  }, [initial, value, isFocused]);

  const emitChange = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const text = editorRef.current.innerText;
    lastAppliedRef.current = html;
    onChange({ type: 'richtext', html, text });
  };

  const exec = (command: string, valueArg?: string) => {
    document.execCommand(command, false, valueArg);
    emitChange();
  };

  const insertImage = (src: string) => {
    if (!src) return;
    exec('insertImage', src);
  };

  const handleImageFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (onImageUpload) {
      try {
        const url = await onImageUpload(file);
        if (url) insertImage(url);
      } catch (err) {
        console.error('Image upload failed:', err);
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      insertImage(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className={clsx('rounded-xl border border-border bg-card', className)}>
      <div className="flex flex-wrap gap-2 p-2 border-b border-border bg-muted/40">
        <button type="button" onClick={() => exec('bold')} className="p-2 rounded-lg hover:bg-muted">
          <Bold className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('italic')} className="p-2 rounded-lg hover:bg-muted">
          <Italic className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('underline')} className="p-2 rounded-lg hover:bg-muted">
          <Underline className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('strikeThrough')} className="p-2 rounded-lg hover:bg-muted">
          <Strikethrough className="w-4 h-4" />
        </button>
        <div className="w-px h-6 bg-border self-center" />
        <button type="button" onClick={() => exec('justifyLeft')} className="p-2 rounded-lg hover:bg-muted">
          <AlignLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('justifyCenter')} className="p-2 rounded-lg hover:bg-muted">
          <AlignCenter className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => exec('justifyRight')} className="p-2 rounded-lg hover:bg-muted">
          <AlignRight className="w-4 h-4" />
        </button>
        <div className="w-px h-6 bg-border self-center" />
        <select
          className="rounded-lg bg-card border border-border px-2 py-1 text-sm"
          onChange={(e) => exec('fontName', e.target.value)}
          defaultValue="Arial"
        >
          <option value="Arial">Arial</option>
          <option value="Georgia">Georgia</option>
          <option value="Times New Roman">Times</option>
          <option value="Courier New">Courier</option>
          <option value="Verdana">Verdana</option>
        </select>
        <select
          className="rounded-lg bg-card border border-border px-2 py-1 text-sm"
          onChange={(e) => exec('fontSize', e.target.value)}
          defaultValue="3"
        >
          <option value="1">Small</option>
          <option value="2">Normal</option>
          <option value="3">Medium</option>
          <option value="4">Large</option>
          <option value="5">XL</option>
          <option value="6">XXL</option>
        </select>
        <input
          type="color"
          onChange={(e) => exec('foreColor', e.target.value)}
          className="h-9 w-9 rounded-lg border border-border p-1"
          title="Text color"
        />
        <button
          type="button"
          onClick={() => {
            const url = prompt('Image URL');
            if (url) insertImage(url);
          }}
          className="p-2 rounded-lg hover:bg-muted"
        >
          <ImageIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-2 py-1 text-xs rounded-lg border border-border bg-card"
        >
          Upload Image
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleImageFile(e.target.files)}
        />
      </div>

      <div
        ref={editorRef}
        contentEditable
        onInput={emitChange}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        className={clsx(
          'min-h-[160px] p-4 outline-none text-foreground text-left',
          !isFocused && !editorRef.current?.innerText && 'text-muted-foreground'
        )}
        dir="ltr"
        style={{ direction: 'ltr', unicodeBidi: 'plaintext' }}
        data-placeholder={placeholder ?? 'Write here...'}
        suppressContentEditableWarning
      />
    </div>
  );
}
