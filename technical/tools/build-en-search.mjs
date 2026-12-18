import fs from 'node:fs';
import path from 'node:path';
import { parseDocument, DomUtils } from 'htmlparser2';

const root = process.cwd();
const enDir = path.join(root, 'source', 'en');
const pagesDir = path.join(enDir, 'pages');
const searchFile = path.join(root, 'public', 'search.json');
const outputFile = path.join(root, 'public', 'search-en.json');
const ui = JSON.parse(fs.readFileSync(path.join(enDir, 'ui.json'), 'utf8')).ui || {};

if (!fs.existsSync(searchFile)) {
  console.error('build-en-search: public/search.json was not found. Run hexo generate first.');
  process.exit(1);
}

const CJK = /[\u3400-\u9fff]/;
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'textarea', 'svg', 'canvas', 'template', 'nav', 'footer', 'header']);
const RAW_TAGS = new Set(['code', 'pre', 'kbd', 'samp', 'math']);
const BLOCK_TAGS = new Set(['p', 'div', 'section', 'article', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'tr', 'table']);

const normalizePath = value => {
  let result = value || '/';
  try { result = decodeURI(result); } catch (_) {}
  try { result = encodeURI(result); } catch (_) {}
  result = result.replace(/\/index\.html?$/i, '/');
  if (!result.startsWith('/')) result = '/' + result;
  if (!result.endsWith('/')) result += '/';
  return result;
};

const hash = value => {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ('00000000' + (h >>> 0).toString(16)).slice(-8);
};

const escapeHTML = value => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const replaceTrimmed = (raw, translated) => {
  const trimmed = raw.trim();
  const start = raw.indexOf(trimmed);
  if (start < 0) return raw;
  return raw.slice(0, start) + translated + raw.slice(start + trimmed.length);
};

const findPostBody = node => {
  if (node.type === 'tag' && node.attribs && /\bpost-body\b/.test(node.attribs.class || '')) return node;
  for (const child of node.children || []) {
    const found = findPostBody(child);
    if (found) return found;
  }
  return null;
};

const collect = (node, out, map) => {
  if (node.type === 'text') {
    let text = node.data || '';
    if (text && CJK.test(text)) {
      const trimmed = text.trim();
      if (map[trimmed]) text = replaceTrimmed(text, map[trimmed]);
    }
    out.push(text);
    return;
  }
  if (node.type !== 'tag' && node.type !== 'root') return;
  const name = (node.name || '').toLowerCase();
  if (SKIP_TAGS.has(name)) return;
  if (RAW_TAGS.has(name)) {
    out.push(DomUtils.textContent(node));
    return;
  }
  if (name === 'br') {
    out.push('\n');
    return;
  }
  const block = BLOCK_TAGS.has(name);
  if (block) out.push('\n');
  (node.children || []).forEach(child => collect(child, out, map));
  if (block) out.push('\n');
};

const loadPageMap = url => {
  const key = normalizePath(url);
  const file = path.join(pagesDir, 'p_' + hash(key) + '.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.warn('build-en-search: cannot read', file, error.message);
    return null;
  }
};

const entries = JSON.parse(fs.readFileSync(searchFile, 'utf8'));
let translated = 0;
let missing = 0;

const output = entries.map(entry => {
  let title = ui[entry.title] || entry.title;
  const pageMap = loadPageMap(entry.url);
  if (!pageMap) {
    missing++;
    return { ...entry, title: escapeHTML(title) };
  }
  let urlPath = entry.url;
  try { urlPath = decodeURIComponent(urlPath); } catch (_) {}
  urlPath = urlPath.replace(/^\/+/, '').replace(/\/+$/, '');
  const htmlFile = path.join(root, 'public', ...urlPath.split('/'), 'index.html');
  if (!fs.existsSync(htmlFile)) {
    missing++;
    return { ...entry, title: escapeHTML(title) };
  }
  const document = parseDocument(fs.readFileSync(htmlFile, 'utf8'));
  const postBody = findPostBody(document);
  if (!postBody) {
    missing++;
    return { ...entry, title: escapeHTML(title) };
  }
  const parts = [];
  collect(postBody, parts, pageMap);
  let content = parts.join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!content) {
    missing++;
    return { ...entry, title: escapeHTML(title) };
  }
  translated++;
  return { title: escapeHTML(title), url: entry.url, content: escapeHTML(content) };
});

fs.writeFileSync(outputFile, JSON.stringify(output));
console.log(`build-en-search: wrote ${path.relative(root, outputFile)} for ${translated}/${entries.length} posts; ${missing} kept without an English body.`);
