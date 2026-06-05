'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle, FileText, Lock, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui';
import { privacyPolicyMarkdown } from './privacy-policy-content';

type PolicyTab = 'terms' | 'privacy' | 'deletion';

const tabs: { id: PolicyTab; label: string }[] = [
  { id: 'terms', label: 'T&C' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'deletion', label: 'Account and Data Deletion' },
];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <div className="space-y-3 text-sm leading-6 text-muted-foreground">{children}</div>
    </section>
  );
}

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }

    return part;
  });
}

function MarkdownTable({ lines }: { lines: string[] }) {
  const rows = lines
    .filter((line) => !/^\|\s*-/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));

  const [headings, ...bodyRows] = rows;

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="min-w-full divide-y divide-border text-left text-sm">
        <thead className="bg-muted/50">
          <tr>
            {headings.map((heading) => (
              <th key={heading} className="px-3 py-2 font-semibold text-foreground">
                {renderInlineMarkdown(heading)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {bodyRows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={`${rowIndex}-${cellIndex}`} className="px-3 py-2 align-top">
                  {renderInlineMarkdown(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MarkdownPolicy({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const nodes: React.ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();

    if (!line || line === '---') {
      index += 1;
      continue;
    }

    if (line.startsWith('|')) {
      const tableLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        tableLines.push(lines[index].trim());
        index += 1;
      }
      nodes.push(<MarkdownTable key={nodes.length} lines={tableLines} />);
      continue;
    }

    if (line.startsWith('# ')) {
      nodes.push(
        <h2 key={nodes.length} className="text-xl font-semibold text-foreground">
          {renderInlineMarkdown(line.slice(2))}
        </h2>
      );
      index += 1;
      continue;
    }

    if (line.startsWith('## ')) {
      nodes.push(
        <h3 key={nodes.length} className="pt-3 text-lg font-semibold text-foreground">
          {renderInlineMarkdown(line.slice(3))}
        </h3>
      );
      index += 1;
      continue;
    }

    if (line.startsWith('### ')) {
      nodes.push(
        <h4 key={nodes.length} className="pt-2 text-base font-semibold text-foreground">
          {renderInlineMarkdown(line.slice(4))}
        </h4>
      );
      index += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith('> ')) {
        quoteLines.push(lines[index].trim().slice(2));
        index += 1;
      }
      nodes.push(
        <blockquote key={nodes.length} className="rounded-lg border-l-4 border-primary bg-muted/40 px-4 py-3 italic">
          {quoteLines.map((quote, quoteIndex) => (
            <p key={quoteIndex}>{renderInlineMarkdown(quote)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+\.\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\d+\.\s+/, ''));
        index += 1;
      }
      nodes.push(
        <ol key={nodes.length} className="list-decimal space-y-2 pl-5">
          {items.map((item) => (
            <li key={item}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    if (line.startsWith('- ')) {
      const items: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith('- ')) {
        items.push(lines[index].trim().slice(2));
        index += 1;
      }
      nodes.push(
        <ul key={nodes.length} className="list-disc space-y-2 pl-5">
          {items.map((item) => (
            <li key={item}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    const paragraphLines: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      lines[index].trim() !== '---' &&
      !lines[index].trim().startsWith('#') &&
      !lines[index].trim().startsWith('> ') &&
      !lines[index].trim().startsWith('|') &&
      !lines[index].trim().startsWith('- ') &&
      !/^\d+\.\s+/.test(lines[index].trim())
    ) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }

    nodes.push(
      <p key={nodes.length}>
        {renderInlineMarkdown(paragraphLines.join(' '))}
      </p>
    );
  }

  return <div className="space-y-5 text-sm leading-6 text-muted-foreground">{nodes}</div>;
}

export default function CurrentPoliciesPage() {
  const [activeTab, setActiveTab] = useState<PolicyTab>('terms');

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-4 pb-10">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-medium text-primary">Transparency</p>
              <h1 className="mt-1 text-2xl font-display font-bold text-foreground">
                Current Policies
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                These are the current public policies for Iswi alpha users. The platform is still
                in active development, so policy language may be updated as features mature.
              </p>
            </div>
            <Link
              href="/iswi-linc"
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
            >
              View Iswi-Linc
            </Link>
          </div>
        </Card>

        <Card className="p-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5 sm:p-7">
          {activeTab === 'terms' && (
            <div className="space-y-7">
              <div className="flex items-center gap-3">
                <FileText className="h-6 w-6 text-primary" />
                <div>
                  <h2 className="text-xl font-semibold text-foreground">Terms and Conditions</h2>
                  <p className="text-sm text-muted-foreground">Current alpha participation terms.</p>
                </div>
              </div>

              <Section title="Alpha Status">
                <p>
                  Iswi is currently an alpha platform. Features may break, change, or be removed.
                  Profiles, posts, votes, blockchain records, and other platform data may be reset
                  during alpha if structural changes require it.
                </p>
              </Section>

              <Section title="Use in Good Faith">
                <p>
                  You agree not to impersonate others, manipulate votes, coordinate fake activity,
                  abuse the platform, or use Iswi to harass, threaten, defraud, or mislead others.
                </p>
              </Section>

              <Section title="Public Civic Record">
                <p>
                  Iswi is designed around transparent civic participation. Posts, votes, yays, nays,
                  comments, and related civic actions may be recorded to Iswi-Linc, the public
                  append-only ledger.
                </p>
              </Section>

              <Section title="Content Ownership">
                <p>
                  You keep ownership of content you create. By submitting content to Iswi, you grant
                  Iswi permission to display, archive, moderate, and operate that content as part of
                  the platform.
                </p>
              </Section>

              <Section title="No Guarantee of Permanence During Alpha">
                <p>
                  Alpha data is not guaranteed to remain available. Do not treat alpha records as
                  official legal, financial, or civic determinations.
                </p>
              </Section>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-7">
              <div className="flex items-center gap-3">
                <Lock className="h-6 w-6 text-primary" />
                <div>
                  <h2 className="text-xl font-semibold text-foreground">Privacy Policy</h2>
                  <p className="text-sm text-muted-foreground">How Iswi handles account and platform data.</p>
                </div>
              </div>

              <MarkdownPolicy markdown={privacyPolicyMarkdown} />
            </div>
          )}

          {activeTab === 'deletion' && (
            <div className="space-y-7">
              <div className="flex items-center gap-3">
                <Trash2 className="h-6 w-6 text-primary" />
                <div>
                  <h2 className="text-xl font-semibold text-foreground">Account and Data Deletion</h2>
                  <p className="text-sm text-muted-foreground">How to delete your Iswi account from Settings.</p>
                </div>
              </div>

              <Section title="How to Delete Your Account">
                <ol className="list-decimal space-y-2 pl-5">
                  <li>Sign in to your Iswi account.</li>
                  <li>Open <span className="font-medium text-foreground">Settings</span>.</li>
                  <li>Go to the <span className="font-medium text-foreground">Account</span> tab.</li>
                  <li>Find <span className="font-medium text-foreground">Danger Zone</span>.</li>
                  <li>Tap <span className="font-medium text-foreground">Delete Account</span>.</li>
                  <li>Confirm with <span className="font-medium text-foreground">Yes, delete my account</span>.</li>
                </ol>
              </Section>

              <Section title="What Is Removed">
                <ul className="space-y-2">
                  {[
                    'Your login session and account access.',
                    'Personal profile details connected to the account.',
                    'Private authentication records and recoverable account identifiers where possible.',
                  ].map((item) => (
                    <li key={item} className="flex gap-2">
                      <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </Section>

              <Section title="What May Remain">
                <p>
                  Posts, votes, comments, yays, nays, blockchain entries, and other civic records may
                  remain in public or pseudonymous form. This protects the historical integrity of
                  Iswi-Linc and the public decision record.
                </p>
              </Section>

              <Section title="Need Help?">
                <p>
                  If you cannot access your account, contact Iswi support from the email address tied
                  to the account and request account deletion assistance.
                </p>
              </Section>

              <Link
                href="/settings"
                className="inline-flex rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Open Settings
              </Link>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
