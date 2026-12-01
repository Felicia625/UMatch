// Runs after `expo export -p web`: adds icons + Open Graph tags to dist/index.html.
// Works on whatever HTML Expo generated, so it does not depend on Expo's template.
const fs = require('fs');
const path = require('path');

const SITE = process.env.SITE_URL || 'https://umatch-theta.vercel.app';
const file = path.join(__dirname, '..', 'dist', 'index.html');
let html = fs.readFileSync(file, 'utf8');

if (!html.includes('</head>')) {
  console.error('inject-meta: </head> not found in dist/index.html');
  process.exit(1);
}

// remove tags we are about to (re)add, so running twice is harmless
html = html
  .replace(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]*>/gi, '')
  .replace(/<link[^>]+rel=["']apple-touch-icon["'][^>]*>/gi, '')
  .replace(/<meta[^>]+(?:property=["']og:[^"']+["']|name=["'](?:twitter:[^"']+|description|theme-color)["'])[^>]*>/gi, '');

const title = 'UMatch';
const desc = 'UMatch - connect, campus, community. Find friends and matches at Universitas Multimedia Nusantara.';
const tags = `
    <meta name="description" content="${desc}" />
    <meta name="theme-color" content="#0661C6" />
    <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${title}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:url" content="${SITE}/" />
    <meta property="og:image" content="${SITE}/og-image.png" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${SITE}/og-image.png" />
  `;
html = html.replace('</head>', tags + '</head>');
fs.writeFileSync(file, html);
console.log('inject-meta: updated dist/index.html');
