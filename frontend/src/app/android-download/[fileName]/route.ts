import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const allowedFiles = new Set(['iswi-release.apk']);

function getApkPath(fileName: string) {
  return path.join(process.cwd(), 'private', 'downloads', fileName);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { fileName: string } }
) {
  const fileName = params.fileName;
  if (!allowedFiles.has(fileName)) {
    return new Response('Not found', { status: 404 });
  }

  const apkPath = getApkPath(fileName);
  if (!fs.existsSync(apkPath)) {
    return new Response('APK not found', { status: 404 });
  }

  const stat = fs.statSync(apkPath);
  const stream = fs.createReadStream(apkPath);

  return new Response(stream as unknown as BodyInit, {
    headers: {
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(stat.size),
      'Content-Type': 'application/vnd.android.package-archive',
      'Cache-Control': 'private, no-cache, no-store, max-age=0, must-revalidate',
    },
  });
}
