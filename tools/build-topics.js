/* Rebuilds dashboard-topics.js: topic names and question text that some quests keep
   only in their own page, so parent-dashboard.html can show them.
   Run from the repo root after changing questions in a quest listed below:
     node tools/build-topics.js        (needs Playwright with Chromium)
   A new quest does not need an entry if its mistakes carry { topic, q }. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');

/* The science and Hindi quests keep everything inside one function, so a probe is added there. */
const PROBE = [/function shortQ\(id\)\{/, `window.__probe=function(){var q={},t={};CH.forEach(function(c){t[c.id]=c.name;});
Object.keys(TPL).forEach(function(id){q[id]=[TPL[id].ch,shortQ(id)];});return {t:t,q:q};};
function shortQ(id){`];
const sessions = () => { const t = {}; SESSIONS.forEach(s => { t[s.id] = s.title; }); return { t }; };

const JOBS = [
  { key: 'diksha_science_midterm_v1', page: 'science-midterm.html', probe: true },
  { key: 'diksha_science_wt3_v1', page: 'science-wt3.html', probe: true },
  { key: 'diksha_hindi_wt3_v1', page: 'hindi-wt3.html', probe: true },
  { key: 'diksha_eng_midterm_v1', page: 'english-midterm.html', get: sessions },
  { key: 'sstMidQuest_v1', page: 'sst-midterm.html', get: sessions },
  { key: 'diksha_maths_midterm_v1', page: 'maths-midterm.html', get: sessions },
  { key: 'diksha_english_wt3_v1', page: 'english-wt3.html', get: () => {
    const t = {}, q = {};
    Object.keys(BANK).forEach(k => { t[k] = BANK[k].name; BANK[k].qs.forEach(i => { q[qid(i)] = [k, i.q === 'Pick the correct spelling.' ? 'Spelling' : i.q, i.o[i.a]]; }); });
    return { t, q };
  } },
  { key: 'diksha_sst_wt3_v1', page: 'sst-wt3.html', get: () => {
    const q = {}; let list = null;
    [() => QUESTIONS, () => QUIZ_QUESTIONS, () => QUESTION_BANK, () => QUIZ_BANK].forEach(f => { try { list = list || f(); } catch (e) {} });
    list.forEach(i => { q[i.id] = [i.chapter, i.q, Array.isArray(i.answer) ? i.answer[0] : i.answer]; });
    return { t: { ch7: 'Water', ch8: 'Minerals', ch9: 'Ch 9 (bonus)' }, q };
  } },
  { key: 'diksha_cs_midterm_v1', page: 'computer-science-midterm.html', get: () => {
    const t = {}, q = {};
    Object.keys(CH).forEach(k => { t[k] = CH[k].name; });
    Q.forEach((i, n) => { q[n] = [i.ch, i.q, i.o && typeof i.a === 'number' ? i.o[i.a] : i.a]; });
    return { t, q };
  } },
  { key: 'diksha_eng_v1', page: 'englishquest.html', get: () => {
    const q = {}, banks = { adj: ADJ, degf: DEG, degs: DEG, neg: NEG, zoo: ZOO, comp: COMP };
    Object.keys(banks).forEach(k => banks[k].forEach((x, n) => {
      const b = buildById(k + ':' + n) || {};
      q[k + ':' + n] = [k.slice(0, 3) === 'deg' ? 'deg' : k, k.slice(0, 3) === 'deg' ? 'Forms of "' + x[0] + '"' : String(b.prompt || b.q || b.text || x[0]).replace(/%\w+%/g, '____')];
    }));
    return { t: { adj: 'Adjectives', deg: 'Degrees of comparison', neg: 'Negative sentences', zoo: 'L-4 Zoo', comp: 'Comprehension' }, q };
  } },
  { key: 'diksha_maths_daily_v1', page: 'maths-daily.html', get: () => {
    const c = {}, t = {};
    CHAPTERS.forEach(x => { c[x.id] = x.name; });
    SKILLS.forEach(s => { t[s.id] = [s.name, s.ch]; });
    return { c, t };
  } },
  { key: 'diksha_daily_all_v1', page: 'daily-study-hub.html', get: () => {
    const t = {}, q = {}, tip = {};
    SKILLS.forEach(s => { t[s.id] = [s.name, s.sub]; });
    Object.keys(CONCEPT_META).forEach(k => { tip[k] = CONCEPT_META[k].dinnerTip; });
    BANK.forEach(i => { q[i.id] = [i.skill, i.concept || '']; });
    return { t, q, tip };
  } }
];

(async () => {
  const b = await chromium.launch(), out = {};
  await Promise.all(JOBS.map(async j => {
    const p = await b.newPage();
    await p.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.pathname !== '/' + j.page) return r.abort();
      let html = fs.readFileSync(path.join(ROOT, j.page), 'utf8');
      if (j.probe) { if (!PROBE[0].test(html)) throw new Error('no shortQ in ' + j.page); html = html.replace(PROBE[0], () => PROBE[1]); }
      return r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
    });
    await p.goto('http://build.local/' + j.page, { waitUntil: 'domcontentloaded' });
    out[j.key] = j.probe ? await p.evaluate(() => window.__probe()) : await p.evaluate(j.get);
  }));
  await b.close();
  const strip = v => typeof v === 'string'
    ? v.replace(/<[^>]*>/g, ' ').replace(/&(\w+|#\d+);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', times: '\u00d7', divide: '\u00f7', nbsp: ' ', ndash: '-', middot: '\u00b7' }[e] || m)).replace(/\s+/g, ' ').trim()
    : Array.isArray(v) ? v.map(strip) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strip(x)])) : v;
  const lines = JOBS.map(j => JSON.stringify(j.key) + ':' + JSON.stringify(strip(out[j.key])));
  fs.writeFileSync(path.join(ROOT, 'dashboard-topics.js'), '/* Generated by tools/build-topics.js. Do not edit by hand. */\nwindow.DASH_TOPICS = {\n' + lines.join(',\n') + '\n};\n');
  JOBS.forEach(j => console.log(j.page, Object.keys(out[j.key].t).length, 'topics', Object.keys(out[j.key].q || {}).length, 'questions'));
})().catch(e => { console.error(e); process.exit(1); });
