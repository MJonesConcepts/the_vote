import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const filePath = path.join(process.cwd(), 'public', 'downloads', 'iswi-linc-setup.exe');

function headers(size?: number) {
  const base: Record<string, string> = {
    'Content-Type': 'application/vnd.microsoft.portable-executable',
    'Content-Disposition': 'attachment; filename="iswi-linc-setup.exe"',
    'Cache-Control': 'public, max-age=14400',
  };
  if (typeof size === 'number') base['Content-Length'] = String(size);
  return base;
}

export async function HEAD() {
  try {
    const stat = fs.statSync(filePath);
    return new Response(null, { status: 200, headers: headers(stat.size) });
  } catch {
    return new Response(null, { status: 404 });
  }
}

export async function GET() {
  try {
    const stat = fs.statSync(filePath);
    const stream = Readable.toWeb(fs.createReadStream(filePath));
    return new Response(stream as ReadableStream, { status: 200, headers: headers(stat.size) });
  } catch {
    return new Response('Installer not found', { status: 404 });
  }
}
