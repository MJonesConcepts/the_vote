import fs from 'fs';
import path from 'path';
import { Download, FileWarning, ShieldCheck, Smartphone } from 'lucide-react';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const apkCandidates = [
  {
    label: 'Release APK',
    fileName: 'iswi-release.apk',
    description: 'Staging release install',
  },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
function formatPacificTimestamp(date: Date) {
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'America/Los_Angeles',
    timeZoneName: 'short',
  });
}

export default function AndroidDownloadPage() {
  const apk = apkCandidates.find((candidate) =>
    fs.existsSync(path.join(process.cwd(), 'private', 'downloads', candidate.fileName))
  );
  const apkPath = apk ? path.join(process.cwd(), 'private', 'downloads', apk.fileName) : null;
  const apkHref = apk ? `/android-download/${apk.fileName}` : null;
  const exists = Boolean(apkPath);
  const stat = apkPath ? fs.statSync(apkPath) : null;
  const updated = stat ? formatPacificTimestamp(stat.mtime) : null;
  const appUrl = process.env.CAPACITOR_SERVER_URL || 'https://staging.iswi.co.za';

  return (
    <main className="min-h-screen bg-[#0b0f0d] px-5 py-8 text-slate-100">
      <section className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-md bg-emerald-400 text-slate-950">
            <Smartphone className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold">Iswi-Linc Android</h1>
            <p className="text-sm text-slate-300">{apk?.description || 'APK install'}</p>
          </div>
        </div>

        <div className="rounded-md border border-slate-700 bg-slate-900 p-5">
          {exists ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-start gap-3 text-emerald-200">
                <ShieldCheck className="mt-0.5 h-5 w-5" aria-hidden="true" />
                <div>
                  <p className="font-medium">{apk?.label} ready</p>
                  <p className="mt-1 text-sm text-slate-300">
                    {formatBytes(stat?.size || 0)} - updated {updated}
                  </p>
                </div>
              </div>
              <a
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-emerald-400 px-4 py-3 font-semibold text-slate-950"
                href={apkHref || '#'}
                download
              >
                <Download className="h-5 w-5" aria-hidden="true" />
                Download APK
              </a>
            </div>
          ) : (
            <div className="flex items-start gap-3 text-amber-200">
              <FileWarning className="mt-0.5 h-5 w-5" aria-hidden="true" />
              <div>
                <p className="font-medium">APK not found</p>
                <p className="mt-1 text-sm text-slate-300">
                  Place the APK at frontend/private/downloads/iswi-release.apk.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-md border border-slate-700 bg-slate-900 p-5">
          <p className="text-sm font-medium text-slate-200">App URL baked into this APK</p>
          <p className="mt-2 break-all rounded bg-slate-950 px-3 py-2 font-mono text-sm text-emerald-200">
            {appUrl}
          </p>
        </div>
      </section>
    </main>
  );
}
