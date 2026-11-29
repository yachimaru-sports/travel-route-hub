import fs from 'node:fs';

const CHANGELOG_PATH = 'src/data/changelog.json';

export function nowJstParts(now = new Date()) {
  const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const date = jst.toISOString().slice(0, 10);
  const timeJst = jst.toISOString().slice(11, 16);
  const isoJst = `${date}T${jst.toISOString().slice(11, 19)}+09:00`;
  const displayJst = `${date} ${timeJst} JST`;
  return { date, timeJst, isoJst, displayJst };
}

export function appendChangelog(entries) {
  if (!entries || entries.length === 0) return;
  let current = [];
  try {
    current = JSON.parse(fs.readFileSync(CHANGELOG_PATH, 'utf-8'));
  } catch {
    current = [];
  }
  const merged = [...entries, ...current].slice(0, 100);
  fs.writeFileSync(CHANGELOG_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf-8');
}
