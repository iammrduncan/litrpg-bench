// Tiny strict XML well-formedness parser -> light DOM (zero dependencies).
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeEntities(s, where = '') {
  return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);?/g, (m, e) => {
    if (!m.endsWith(';')) throw new Error(`bare ampersand ${where}`);
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    if (!(e in ENT)) throw new Error(`unknown entity &${e}; ${where}`);
    return ENT[e];
  });
}

export function parseXML(src) {
  let i = 0;
  const root = { name: '#document', attrs: {}, children: [], parent: null };
  let cur = root;
  let line = 1;
  const err = (msg) => { throw new Error(`XML error near line ${src.slice(0, i).split('\n').length}: ${msg}`); };
  let rootCount = 0;
  while (i < src.length) {
    if (src.startsWith('<?', i)) { const j = src.indexOf('?>', i); if (j < 0) err('unterminated PI'); i = j + 2; continue; }
    if (src.startsWith('<!--', i)) { const j = src.indexOf('-->', i); if (j < 0) err('unterminated comment'); i = j + 3; continue; }
    if (src.startsWith('<![CDATA[', i)) { const j = src.indexOf(']]>', i); if (j < 0) err('unterminated CDATA'); cur.children.push({ text: src.slice(i + 9, j) }); i = j + 3; continue; }
    if (src.startsWith('<!DOCTYPE', i)) { const j = src.indexOf('>', i); i = j + 1; continue; }
    if (src.startsWith('</', i)) {
      const j = src.indexOf('>', i);
      const name = src.slice(i + 2, j).trim();
      if (name !== cur.name) err(`mismatched </${name}> (open <${cur.name}>)`);
      cur = cur.parent; i = j + 1; continue;
    }
    if (src[i] === '<') {
      const m = /^<([A-Za-z_][\w:.-]*)/.exec(src.slice(i, i + 200));
      if (!m) err('bad tag start');
      const el = { name: m[1], attrs: {}, children: [], parent: cur };
      i += m[0].length;
      for (;;) {
        while (/\s/.test(src[i])) i++;
        if (src.startsWith('/>', i)) { i += 2; cur.children.push(el); break; }
        if (src[i] === '>') { i++; cur.children.push(el); cur = el; break; }
        const a = /^([A-Za-z_][\w:.-]*)\s*=\s*("([^"<]*)"|'([^'<]*)')/.exec(src.slice(i, i + 20000));
        if (!a) err(`bad attribute in <${el.name}>`);
        if (a[1] in el.attrs) err(`duplicate attribute ${a[1]} in <${el.name}>`);
        el.attrs[a[1]] = decodeEntities(a[3] ?? a[4], `in attribute ${a[1]}`);
        i += a[0].length;
      }
      if (el.parent === root) rootCount++;
      continue;
    }
    const j = src.indexOf('<', i);
    const end = j < 0 ? src.length : j;
    const raw = src.slice(i, end);
    if (cur === root && raw.trim()) err('text outside root');
    if (raw.includes('>') && false) err('stray >');
    cur.children.push({ text: decodeEntities(raw, 'in text') });
    i = end;
  }
  if (cur !== root) err(`unclosed <${cur.name}>`);
  if (rootCount !== 1) err(`expected one root element, got ${rootCount}`);
  return root;
}

export function* walk(node) {
  for (const c of node.children || []) {
    if (c.name) { yield c; yield* walk(c); }
  }
}

export function textOf(node) {
  let s = '';
  for (const c of node.children || []) s += c.text !== undefined ? c.text : textOf(c);
  return s;
}
