import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : '';
if (supabaseOrigin && !/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(supabaseOrigin)) {
  throw new Error('Configure an HTTPS Supabase origin for the production build.');
}
// Vercel's Next.js builder uses the prerendered App Router HTML for some routes.
const outputs = ['../out/', '../.next/server/app/'].map(path => new URL(path, import.meta.url));
const pages = [];
for (const output of outputs) {
  const entries = await readdir(output, { recursive: true });
  pages.push(...entries.filter(entry => entry.endsWith('.html')).map(entry => new URL(entry, output)));
}
if (!pages.length) throw new Error('The static site export contains no HTML pages.');

for (const file of pages) {
  const html = await readFile(file, 'utf8');
  if (!/<head>/i.test(html)) throw new Error(`Missing document head in ${file.pathname}.`);

  const hashes = new Set();
  // Next's static HTML contains inline hydration scripts that must run without allowing arbitrary scripts.
  for (const [, attributes, content] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(attributes) || !content) continue;
    const digest = createHash('sha256').update(content.replace(/\r\n?/g, '\n')).digest('base64');
    hashes.add(`'sha256-${digest}'`);
  }
  const policy = [
    "default-src 'self'",
    ["script-src 'self' https://checkout.razorpay.com", ...hashes].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://*.razorpay.com https://*.razorpay.in",
    "font-src 'self'",
    ["connect-src 'self'", supabaseOrigin, 'https://*.razorpay.com https://*.razorpay.in https://*.rzp.io'].filter(Boolean).join(' '),
    'frame-src https://www.openstreetmap.org https://*.razorpay.com https://*.razorpay.in https://*.rzp.io',
    "form-action 'self' https://*.razorpay.com https://*.razorpay.in https://*.rzp.io",
    "object-src 'none'",
    "base-uri 'none'",
  ].join('; ');
  const csp = `<meta id="kayalsbowl-csp" http-equiv="Content-Security-Policy" content="${policy}">`;
  const withoutPreviousPolicy = html.replace(/<meta id="kayalsbowl-csp"[^>]*>/i, '');
  await writeFile(file, withoutPreviousPolicy.replace(/<head>/i, head => head + csp));
}
