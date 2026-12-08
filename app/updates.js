// Checks GitHub for a newer Ascend release (github.com/hamkobarezz/ascend/releases). Publishing a
// release with a higher version tag (v0.6.0, ...) is all it takes for every running Ascend to offer it.
// Returns { version, url, page, notes } for this platform's installer, or null when up to date.

const { net } = require('electron');

const REPO = 'hamkobarezz/ascend';

function parse(v) {
  return String(v || '')
    .replace(/^v/i, '')
    .split(/[.-]/)
    .slice(0, 3)
    .map((n) => parseInt(n, 10) || 0);
}

function newer(latest, current) {
  const a = parse(latest), b = parse(current);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

async function checkForUpdate(currentVersion) {
  const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Ascend-app' },
  });
  if (!res.ok) return null;
  const rel = await res.json();
  if (!rel || rel.draft || rel.prerelease || !newer(rel.tag_name, currentVersion)) return null;
  const want = process.platform === 'darwin' ? /\.dmg$/i : process.platform === 'win32' ? /\.exe$/i : null;
  const asset = want && (rel.assets || []).find((a) => want.test(a.name));
  return {
    version: String(rel.tag_name).replace(/^v/i, ''),
    url: asset ? asset.browser_download_url : rel.html_url, // the installer itself when there is one
    page: rel.html_url,
    notes: String(rel.body || '').slice(0, 2000),
  };
}

module.exports = { checkForUpdate, newer, REPO };
