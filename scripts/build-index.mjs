import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const documents = resolve(process.argv[2] ?? join(root, 'documents'));
const topics = new Set([
  'Metacognition', 'Learning Science', 'Neuroscience', 'Nervous System',
  'Psychology', 'Memory', 'Sociology', 'Research Methods', 'Statistics',
  'Philosophy', 'Consciousness', 'Motivation', 'Addiction',
]);
const entryKinds = new Set(['topic', 'theory', 'comparison', 'contributors', 'practice', 'guide']);
const documentHTML = new Map();
const listFields = ['theorists', 'related_concepts', 'tags'];
const metadataPattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const collator = new Intl.Collator('en', { sensitivity: 'base' });

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) paths.push(...await collect(path));
    else if (entry.isFile() && /\.html$/i.test(entry.name)) paths.push(path);
  }
  return paths;
}

const nonempty = (value) => typeof value === 'string' && value.length > 0 && value === value.trim();

async function readEntry(file) {
  const location = relative(documents, file).split(sep).map(encodeURIComponent).join('/');
  const html = await readFile(file, 'utf8');
  documentHTML.set('documents/' + location, html);
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1] ?? '';
  const blocks = [...head.matchAll(metadataPattern)].filter(([, attrs]) =>
    /\sid\s*=\s*(["'])knowledge-index-metadata\1/i.test(attrs) &&
    /\stype\s*=\s*(["'])application\/json\1/i.test(attrs));
  if (blocks.length !== 1) throw new Error(location + ' must have one Knowledge Index metadata block in the head.');

  try {
    const { title, description, primary_topic, ...rest } = JSON.parse(blocks[0][2]);
    if (!nonempty(title) || !nonempty(description) || (primary_topic !== null && !topics.has(primary_topic))) {
      throw new Error('Invalid title, description, or primary topic.');
    }
    const lists = {};
    for (const field of listFields) {
      const values = rest[field];
      if (!Array.isArray(values) || !values.every(nonempty) || new Set(values).size !== values.length) {
        throw new Error('Invalid ' + field + ' list.');
      }
      lists[field] = values;
    }
    const { parent, order, aliases, connections } = rest;
    const entry = { title, description, primary_topic, ...lists, path: 'documents/' + location };
    if (parent !== undefined || order !== undefined) {
      if (typeof parent !== 'string' || !Number.isSafeInteger(order) || order < 1) {
        throw new Error('A guide requires a parent path and a positive integer order.');
      }
      entry.parent = parent;
      entry.order = order;
    }
    const inferredKind = !parent ? 'topic' : location.includes('/theories/') ? 'theory'
      : location.endsWith('/major_theories.html') ? 'comparison'
      : location.endsWith('/key_contributors.html') ? 'contributors'
      : location.endsWith('/practical_approaches.html') ? 'practice' : 'guide';
    entry.kind = rest.kind ?? inferredKind;
    if (!entryKinds.has(entry.kind) || (entry.kind === 'topic') !== !parent) throw new Error('Invalid entry kind for this parent.');
    for (const [key, values] of Object.entries({ aliases, connections })) {
      if (values === undefined) continue;
      if (!Array.isArray(values) || !values.every(nonempty) || new Set(values).size !== values.length) {
        throw new Error('Invalid ' + key + ' list.');
      }
      entry[key] = values;
    }
    return entry;
  } catch (error) {
    throw new Error(location + ' has invalid metadata. ' + error.message);
  }
}

const entries = await Promise.all((await collect(documents)).sort().map(readEntry));
const byPath = new Map(entries.map(entry => [entry.path, entry]));
const orders = new Map();
const topicKeys = new Set(entries.filter(e => !e.parent).map(e => e.path.slice('documents/'.length, -'.html'.length)));
const pageIds = new Map(entries.map(e => [e.path, new Set([...documentHTML.get(e.path).matchAll(/\sid=["']([^"']+)["']/g)].map(m => m[1]))]));
for (const entry of entries) {
  for (const connection of entry.connections ?? []) {
    if (connection === entry.path || !byPath.has(connection)) throw new Error(entry.path + ' has an invalid connection to ' + connection);
  }
  const origin = 'https://knowledge-index.invalid';
  for (const [, href] of documentHTML.get(entry.path).matchAll(/\bhref=["']([^"']+)["']/g)) {
    if (!href || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
    const target = new URL(href.replaceAll('&amp;', '&'), origin + '/' + entry.path);
    const targetPath = target.pathname.slice(1);
    if (targetPath === 'index.html') {
      const topic = target.searchParams.get('topic');
      if (topic === null || topicKeys.has(topic)) continue;
    } else if (byPath.has(targetPath) && (!target.hash || pageIds.get(targetPath).has(decodeURIComponent(target.hash.slice(1))))) continue;
    throw new Error(entry.path + ' has a broken internal link: ' + href);
  }
}
for (const entry of entries) {
  if (!entry.parent) continue;
  const parent = byPath.get(entry.parent);
  if (!parent || parent === entry || parent.parent || parent.primary_topic !== entry.primary_topic) {
    throw new Error(entry.path + ' must reference a top-level parent in the same topic.');
  }
  if (!orders.has(entry.parent)) orders.set(entry.parent, new Set());
  const used = orders.get(entry.parent);
  if (used.has(entry.order)) throw new Error(entry.path + ' repeats a guide order under ' + entry.parent + '.');
  used.add(entry.order);
}
entries.sort((left, right) => collator.compare(left.title, right.title) || collator.compare(left.path, right.path));
const data = JSON.stringify(entries, null, 2);
await writeFile(join(root, 'index-data.js'), 'window.knowledgeIndex = ' + data + ';\n');
await writeFile(join(root, 'index.json'), JSON.stringify({ documents: entries }, null, 2) + '\n');
console.log('Indexed ' + entries.length + ' guides.');
