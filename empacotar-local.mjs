import fs from 'node:fs';
import path from 'node:path';

const dist = 'dist';
let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const mime = (ext) => ({
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}[ext] || 'application/octet-stream');

const toDataUri = (rel) => {
  const clean = rel.replace(/^\.?\//, '');
  const full = path.join(dist, clean);
  const buf = fs.readFileSync(full);
  const ext = path.extname(full);
  return `data:${mime(ext)};base64,${buf.toString('base64')}`;
};

// 1. Inline CSS (with fonts embedded as data URIs)
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => {
  const clean = href.replace(/^\.?\//, '');
  let css = fs.readFileSync(path.join(dist, clean), 'utf8');
  css = css.replace(/url\((['"]?)(\.?\/?assets\/[^)'"]+|[^)'"]+\.woff2)\1\)/g, (m, q, url) => {
    const file = url.startsWith('assets/') || url.startsWith('./assets/') ? url : `assets/${path.basename(url)}`;
    return `url("${toDataUri(file)}")`;
  });
  return `<style>${css}</style>`;
});

// 2. Inline favicon & images as data URIs so file:// works anywhere
html = html.replace(/href="(\.?\/?marca\.svg)"/g, (_, u) => `href="${toDataUri(u)}"`);
html = html.replace(/src="(\.?\/?img\/[^"]+)"/g, (_, u) => `src="${toDataUri(u)}"`);

// 3. Inline JS bundle at the end of body
let jsContent = '';
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  const clean = src.replace(/^\.?\//, '');
  jsContent = fs.readFileSync(path.join(dist, clean), 'utf8');
  return '';
});

html = html.replace('</body>', () => `<script type="module">\n${jsContent}\n</script>\n</body>`);

fs.writeFileSync('guara-conteiner-local.html', html, 'utf8');
fs.writeFileSync(path.join(dist, 'guara-conteiner-local.html'), html, 'utf8');
console.log('Generated guara-conteiner-local.html (' + (Buffer.byteLength(html) / 1024).toFixed(1) + ' KB)');
