// Live gradients for After Effects. Scripts can't set gradient colors (the property has no
// scriptable value), so Ascend writes them into a copy of a small project, gradient-template.aepx,
// which After Effects then imports. The template holds one shape layer ("Ascend Gradient") whose
// group has a Rectangle, a Gradient Stroke and a Gradient Fill; host/ae.jsx copies that layer into
// the comp and swaps in the real geometry.
//
// In an .aepx, each gradient is an escaped XML block inside <GCky><string>...</string></GCky>,
// stroke first, then fill (the order they sit in the template's group). Stops are stored as
//   color:   [position, midpoint, r, g, b, 1]   (all 0..1)
//   opacity: [position, midpoint, alpha]
// and color and opacity stops are separate lists (they can differ in count).
const fs = require('fs');
const path = require('path');

const TEMPLATE = path.join(__dirname, 'host', 'gradient-template.aepx');

function num(v) {
  const n = Math.max(0, Math.min(1, Number(v) || 0));
  return String(Number(n.toPrecision(8)));
}

function stopList(kind, stops) {
  const key = kind === 'alpha' ? 'Stops Alpha' : 'Stops Color';
  const items = stops
    .map((s, i) => {
      const vals = kind === 'alpha' ? [s.pos, s.mid, s.a] : [s.pos, s.mid, s.r, s.g, s.b, 1];
      return `<prop.pair>\n<key>Stop-${i}</key>\n<prop.list>\n<prop.pair>\n<key>${key}</key>\n<array>\n<array.type><float/></array.type>\n${vals
        .map((v) => `<float>${num(v)}</float>`)
        .join('\n')}\n</array>\n</prop.pair>\n</prop.list>\n</prop.pair>`;
    })
    .join('\n');
  return `<prop.pair>\n<key>${kind === 'alpha' ? 'Alpha Stops' : 'Color Stops'}</key>\n<prop.list>\n<prop.pair>\n<key>Stops List</key>\n<prop.list>\n${items}\n</prop.list>\n</prop.pair>\n<prop.pair>\n<key>Stops Size</key>\n<int type='unsigned' size='32'>${stops.length}</int>\n</prop.pair>\n</prop.list>\n</prop.pair>`;
}

// g: { stops: [{ pos, r, g, b, a?, mid? }], alphas?: [{ pos, a, mid? }] } (all 0..1), or a plain
// stops array. Without `alphas`, each color stop gets an opacity stop of its own (from its `a`).
function gradientXML(g) {
  const stops = Array.isArray(g) ? g : (g && g.stops) || [];
  const byPos = (p, q) => p.pos - q.pos;
  let colors = stops.slice().sort(byPos);
  if (!colors.length) colors = [{ pos: 0, r: 1, g: 1, b: 1 }, { pos: 1, r: 0, g: 0, b: 0 }];
  let alphas =
    !Array.isArray(g) && g.alphas && g.alphas.length
      ? g.alphas.slice().sort(byPos)
      : colors.map((s) => ({ pos: s.pos, a: s.a === undefined ? 1 : s.a }));
  colors = colors.map((s) => Object.assign({ mid: 0.5 }, s));
  alphas = alphas.map((s) => Object.assign({ mid: 0.5 }, s));
  return `<?xml version='1.0'?>\n<prop.map version='4'>\n<prop.list>\n<prop.pair>\n<key>Gradient Color Data</key>\n<prop.list>\n${stopList(
    'alpha',
    alphas
  )}\n${stopList('color', colors)}\n</prop.list>\n</prop.pair>\n<prop.pair>\n<key>Gradient Colors</key>\n<string>1.0</string>\n</prop.pair>\n</prop.list>\n</prop.map>\n`;
}

// Same escaping After Effects uses inside .aepx strings.
function escapeAepx(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '&#xA;');
}

// Writes a copy of the template with the given stroke / fill gradients (either may be null to keep
// the template's) and returns its path.
function writeGradientProject(file, strokeGradient, fillGradient) {
  let xml = fs.readFileSync(TEMPLATE, 'utf8');
  let i = 0;
  xml = xml.replace(/(<GCky>\s*<string>)([\s\S]*?)(<\/string>)/g, (all, open, body, close) => {
    const g = i === 0 ? strokeGradient : i === 1 ? fillGradient : null;
    i++;
    return g ? open + escapeAepx(gradientXML(g)) + close : all;
  });
  if (i < 2) throw new Error('Gradient template is missing its gradient data.');
  fs.writeFileSync(file, xml, 'utf8');
  return file;
}

module.exports = { gradientXML, writeGradientProject, TEMPLATE };
