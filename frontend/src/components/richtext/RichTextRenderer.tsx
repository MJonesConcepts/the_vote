'use client';

import React, { useEffect, useMemo, useState } from 'react';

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
  liftColorsInDark?: boolean;
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const parseColorToRgb = (color: string): { r: number; g: number; b: number } | null => {
  const value = color.trim().toLowerCase();
  if (!value) return null;

  const named: Record<string, string> = {
    black: '#000000',
    white: '#ffffff',
    red: '#ff0000',
    green: '#008000',
    blue: '#0000ff',
    yellow: '#ffff00',
    cyan: '#00ffff',
    magenta: '#ff00ff',
    orange: '#ffa500',
    purple: '#800080',
    gray: '#808080',
    grey: '#808080',
    brown: '#8b4513',
  };

  const hex = named[value] ?? value;

  if (/^#[0-9a-f]{3}$/i.test(hex)) {
    const r = parseInt(hex[1] + hex[1], 16);
    const g = parseInt(hex[2] + hex[2], 16);
    const b = parseInt(hex[3] + hex[3], 16);
    return { r, g, b };
  }

  if (/^#[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return { r, g, b };
  }

  const rgbMatch = hex.match(/^rgba?\(([^)]+)\)$/i);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(',').map((p) => p.trim());
    if (parts.length >= 3) {
      const r = clamp(Number(parts[0]), 0, 255);
      const g = clamp(Number(parts[1]), 0, 255);
      const b = clamp(Number(parts[2]), 0, 255);
      return { r, g, b };
    }
  }

  return null;
};

const rgbToHsl = (r: number, g: number, b: number): { h: number; s: number; l: number } => {
  const nr = r / 255;
  const ng = g / 255;
  const nb = b / 255;
  const max = Math.max(nr, ng, nb);
  const min = Math.min(nr, ng, nb);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === nr) h = ((ng - nb) / delta) % 6;
    else if (max === ng) h = (nb - nr) / delta + 2;
    else h = (nr - ng) / delta + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return { h, s, l };
};

const hslToRgb = (h: number, s: number, l: number): { r: number; g: number; b: number } => {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
};

const toHex = (n: number) => n.toString(16).padStart(2, '0');

const liftColorForDarkMode = (raw: string): string => {
  const rgb = parseColorToRgb(raw);
  if (!rgb) return raw;

  const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);

  // Very dark colors (including black) become white in dark mode.
  if (l <= 0.12) return '#ffffff';

  // Lift saturation/lightness so selected colors remain readable on dark backgrounds.
  const liftedS = clamp(Math.max(s, 0.65), 0, 1);
  const liftedL = clamp(Math.max(l, 0.78), 0, 1);
  const next = hslToRgb(h, liftedS, liftedL);
  return `#${toHex(next.r)}${toHex(next.g)}${toHex(next.b)}`;
};

export default function RichTextRenderer({ content, className, liftColorsInDark = false }: Props) {
  const rich = parseRich(content);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      const rootClassesDark = root.classList.contains('dark') || root.classList.contains('app-dark');
      const body = document.body;
      const bodyClassesDark = !!body && (body.classList.contains('dark') || body.classList.contains('app-dark'));
      const rootAttrDark = root.getAttribute('data-theme') === 'dark';
      const bodyAttrDark = !!body && body.getAttribute('data-theme') === 'dark';
      const mediaDark = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : false;
      setIsDark(rootClassesDark || bodyClassesDark || rootAttrDark || bodyAttrDark || mediaDark);
    };
    update();
    const obs = new MutationObserver(update);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    if (document.body) {
      obs.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    }
    const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const onMedia = () => update();
    mql?.addEventListener?.('change', onMedia);
    return () => {
      obs.disconnect();
      mql?.removeEventListener?.('change', onMedia);
    };
  }, []);

  const renderedHtml = useMemo(() => {
    if (!rich?.html) return '';

    // Light mode: strip all inline colours so CSS text-foreground takes effect
    if (!isDark) {
      const container = document.createElement('div');
      container.innerHTML = rich.html;
      container.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
        el.style.removeProperty('color');
      });
      container.querySelectorAll<HTMLElement>('font[color]').forEach((el) => {
        el.removeAttribute('color');
      });
      return container.innerHTML;
    }

    if (!liftColorsInDark) return rich.html;

    const container = document.createElement('div');
    container.innerHTML = rich.html;

    container.querySelectorAll<HTMLElement>('[style]').forEach((el) => {
      const raw = el.style.getPropertyValue('color');
      if (!raw) return;
      const next = liftColorForDarkMode(raw);
      if (next) {
        // Force override legacy inline colors that may have been saved with !important.
        el.style.setProperty('color', next, 'important');
      }
    });

    container.querySelectorAll<HTMLElement>('font[color]').forEach((el) => {
      const color = el.getAttribute('color');
      if (!color) return;
      el.setAttribute('color', liftColorForDarkMode(color));
    });

    // Some editor payloads store colors as classes instead of inline styles.
    // Mount offscreen so we can resolve computed color values, then inline-lift.
    const probe = document.createElement('div');
    probe.style.position = 'fixed';
    probe.style.left = '-99999px';
    probe.style.top = '0';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.className = 'richtext-body';
    probe.innerHTML = container.innerHTML;
    document.body.appendChild(probe);

    try {
      probe.querySelectorAll<HTMLElement>('*').forEach((el) => {
        const styleAttr = el.getAttribute('style') || '';
        const classHint = Array.from(el.classList).some((c) => /(^|-)color-|^text-/.test(c));
        const hasExplicitColorHint =
          el.hasAttribute('color') ||
          /\bcolor\s*:/.test(styleAttr) ||
          classHint;
        if (!hasExplicitColorHint) return;

        const computed = window.getComputedStyle(el).color;
        if (!computed) return;
        const next = liftColorForDarkMode(computed);
        el.style.setProperty('color', next, 'important');
      });

      container.innerHTML = probe.innerHTML;
    } finally {
      probe.remove();
    }

    return container.innerHTML;
  }, [rich?.html, liftColorsInDark, isDark]);

  if (!rich) {
    return <p className={className ?? 'whitespace-pre-wrap'}>{content}</p>;
  }
  return (
    <div
      className={className ?? 'richtext-body'}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
}
