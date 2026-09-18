#!/usr/bin/env node
/**
 * CDN cache invalidation via Compute REST API.
 * Bypasses gcloud - uses access token directly (avoids GlobalOperationsService.Get 401).
 *
 * Usage: node scripts/invalidate-cdn.js [--project PROJECT_ID]
 * Prereq: gcloud auth login (and optionally gcloud auth application-default login)
 */

import { execSync } from 'child_process';

const args = process.argv.slice(2);
const projectIdx = args.indexOf('--project');
const project = projectIdx >= 0 ? args[projectIdx + 1] : null;

const urlMap = 'http-lb';
const paths = ['/rank', '/rank2.html', '/rank2', '/rank_fs', '/rank_fs.html', '/prices2.html', '/games2.html', '/planner', '/planner2.html', '/maqam.html', '/basma', '/basma.html', '/maqam-logo.jpg', '/Pitch.svg', '/spl', '/spl.html'];

async function main() {
  const proj = project || execSync('gcloud config get-value project', { encoding: 'utf8' }).trim().replace(/\s*\(unset\).*/, '');
  if (!proj) {
    console.error('Set project: gcloud config set project YOUR_PROJECT_ID');
    process.exit(1);
  }

  const token = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
  const url = `https://compute.googleapis.com/compute/v1/projects/${proj}/global/urlMaps/${urlMap}/invalidateCache`;

  console.log(`Invalidating CDN cache (project: ${proj}, urlMap: ${urlMap})...`);
  for (const path of paths) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ path }),
    });
    if (!res.ok) {
      const err = await res.text();
      console.error(`Failed for ${path}:`, res.status, err);
      process.exit(1);
    }
    console.log(`  OK ${path}`);
  }
  console.log('CDN invalidation submitted.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
