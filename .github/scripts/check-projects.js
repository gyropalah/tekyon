// Checks projects.json before a new project is added to the hub.
// Run it on your own computer with:  node .github/scripts/check-projects.js
// Every problem it finds is printed with the project it belongs to. It ends with an error if there is any problem.
'use strict';
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'projects.json');
const FOUNDER = 'gyropalah';
const STATUSES = ['idea', 'in-progress', 'live'];
const KEYS = ['id', 'title', 'author', 'summary', 'status', 'tags', 'url', 'repo', 'sources', 'added', 'sketch'];
const SOURCE_KEYS = ['title', 'url'];

const problems = [];
const report = (where, msg) => problems.push(where + ': ' + msg);

const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isHttps = (v) => {
  if (typeof v !== 'string') return false;
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch (e) { return false; }
};

let data;
try {
  data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch (e) {
  console.log('::error file=projects.json::projects.json is not valid JSON: ' + e.message);
  console.log('Tip: check for a missing comma between entries, or a comma after the last one.');
  process.exit(1);
}

if (data.founder !== FOUNDER) report('projects.json', '"founder" must stay "' + FOUNDER + '"');
if (!Array.isArray(data.projects)) report('projects.json', '"projects" must be a list [ ... ]');

const ids = new Set();
(data.projects || []).forEach((p, i) => {
  const where = 'entry ' + (i + 1) + (p && p.id ? ' (' + p.id + ')' : '');
  if (!p || typeof p !== 'object' || Array.isArray(p)) { report(where, 'must be an object { ... }'); return; }
  for (const k of Object.keys(p)) if (!KEYS.includes(k)) report(where, 'unknown field "' + k + '"');

  if (typeof p.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id) || p.id.length > 60) report(where, '"id" must be lowercase words joined by dashes, like "lambert-solver"');
  else if (ids.has(p.id)) report(where, '"id" is already used by another entry');
  else ids.add(p.id);

  if (!isText(p.title, 70)) report(where, '"title" is needed (70 characters at most)');
  if (typeof p.author !== 'string' || !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(p.author)) report(where, '"author" must be a GitHub username');
  if (!isText(p.summary, 280)) report(where, '"summary" is needed (280 characters at most)');
  if (!STATUSES.includes(p.status)) report(where, '"status" must be one of: ' + STATUSES.join(', '));

  if (!Array.isArray(p.tags) || p.tags.length < 1 || p.tags.length > 6) report(where, '"tags" needs 1 to 6 tags');
  else p.tags.forEach((t) => { if (typeof t !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t) || t.length > 24) report(where, 'tag "' + t + '" must be lowercase words joined by dashes'); });

  const community = p.author !== FOUNDER;
  if (p.url !== undefined && !isHttps(p.url)) report(where, '"url" must be a full https:// link');
  if (community && p.url === undefined) report(where, '"url" is needed: the link to your project, for example your GitHub Pages site');
  if (p.repo !== undefined && !(isHttps(p.repo) && new URL(p.repo).hostname === 'github.com')) report(where, '"repo" must be a https://github.com/... link');

  // sources are required for every entry
  if (!Array.isArray(p.sources) || p.sources.length === 0) report(where, '"sources" is required: list at least one paper, book, dataset or code you built on');
  else p.sources.forEach((src, j) => {
    const sw = where + ', source ' + (j + 1);
    if (!src || typeof src !== 'object' || Array.isArray(src)) { report(sw, 'must be { "title": ..., "url": ... }'); return; }
    for (const k of Object.keys(src)) if (!SOURCE_KEYS.includes(k)) report(sw, 'unknown field "' + k + '"');
    if (!isText(src.title, 200)) report(sw, '"title" is needed: what the source is and who made it');
    if (src.url !== undefined && !isHttps(src.url)) report(sw, '"url" must be a full https:// link');
  });

  if (typeof p.added !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.added) || isNaN(Date.parse(p.added))) report(where, '"added" must be a date like 2027-01-15');
  if (p.sketch !== undefined && (community || !Number.isInteger(p.sketch) || p.sketch < 0 || p.sketch > 4)) report(where, '"sketch" is only for the founder\'s projects');
});

if (problems.length) {
  for (const m of problems) console.log('::error file=projects.json::' + m);
  console.log('\n' + problems.length + ' problem(s) found. Fix them in projects.json and the check runs again by itself.');
  process.exit(1);
}
console.log('projects.json looks good: ' + data.projects.length + ' projects, every one with sources.');
