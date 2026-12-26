// tests/verify.mjs — 自动化构建产物校验与核心业务逻辑单元测试
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const HTML_PATH = path.join(ROOT, 'index.html');

console.log('1) Checking single-file HTML integrity...');
assert.ok(fs.existsSync(HTML_PATH), 'index.html must exist');
const html = fs.readFileSync(HTML_PATH, 'utf8');
assert.ok(html.length > 50000, `index.html looks too small: ${html.length} bytes`);
assert.ok(!/<script[^>]+src=["']https?:\/\//i.test(html), 'Must not reference external <script src>');
assert.ok(!/<link[^>]+href=["']https?:\/\//i.test(html), 'Must not reference external <link href>');
assert.ok(!/<script[^>]+type=["']module["']/i.test(html), 'Must not use ES module script (file:// CORS)');
assert.ok(!html.includes('/*__CSS__*/') && !html.includes('/*__JS__*/'), 'Placeholders must be replaced');
assert.ok(html.includes('rel="icon" type="image/svg+xml" href="data:image/svg+xml'), 'Inline SVG favicon must exist');
assert.ok(html.includes('property="og:title"'), 'OG meta tags must exist');
assert.ok(html.includes('id="mobile-tabbar"'), 'Mobile bottom tabbar must exist');
assert.ok(html.includes('id="print-sheet"'), 'Print sheet container must exist');

console.log('2) Extracting inline script and validating syntax...');
const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
assert.equal(scriptMatches.length, 1, 'Expected exactly 1 inline <script> block');
const jsCode = scriptMatches[0][1];
new vm.Script(jsCode, { filename: 'index.html::inline' });

console.log('3) Executing core logic inside lightweight sandbox...');
const store = new Map();
const mockEl = () => ({
  innerHTML: '',
  textContent: '',
  hidden: false,
  value: '',
  style: {},
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  setAttribute() {},
  getAttribute: () => '',
  addEventListener() {},
  removeEventListener() {},
  querySelector: () => null,
  querySelectorAll: () => [],
  appendChild() {},
  remove() {}
});
const sandbox = {
  console,
  Math,
  Date,
  JSON,
  Set,
  Map,
  Array,
  Object,
  Number,
  String,
  Boolean,
  RegExp,
  Promise,
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  },
  document: {
    readyState: 'loading',
    documentElement: { setAttribute() {}, style: {} },
    getElementById: () => mockEl(),
    querySelector: () => mockEl(),
    querySelectorAll: () => [],
    createElement: () => mockEl(),
    addEventListener() {}
  },
  navigator: {},
  innerWidth: 1440,
  scrollTo() {}
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

vm.runInNewContext(jsCode, sandbox);
const Antu = sandbox.AntuGWY;
assert.ok(Antu && Antu.Knowledge && Antu.Utils && Antu.Storage && Antu.Modules, 'AntuGWY namespaces missing');

console.log('4) Testing knowledge base richness...');
assert.ok(Antu.Knowledge.IDIOMS.length >= 60, `Expected >=60 idioms, got ${Antu.Knowledge.IDIOMS.length}`);
assert.ok(Antu.Knowledge.NORMATIVE_WORDS.length >= 30, `Expected >=30 normative words`);
assert.ok(Antu.Knowledge.SHENLUN_QUOTES.length >= 24, `Expected >=24 quotes`);
assert.equal(Antu.Knowledge.DOC_TEMPLATES.length, 5, 'Expected 5 official doc templates');
assert.ok(Antu.Knowledge.POLITICS_CARDS.length >= 16, 'Expected >=16 politics cards');
assert.equal(Antu.Knowledge.SHENLUN_QUESTIONS.length, 3, 'Expected 3 built-in Shenlun questions');
assert.equal(Antu.Knowledge.BAIHUAFEN.length, 19, 'Expected 1/2 to 1/20 (19 items)');

console.log('5) Testing createDemoState() & JSON backup roundtrip...');
const demo = Antu.Utils.createDemoState();
assert.ok(Antu.Storage.validateState(demo), 'Demo state must pass validation');
assert.equal(demo.mockPapers.length, 6, 'Expected 6 progressive mock papers');
assert.equal(demo.mistakes.length, 8, 'Expected 8 mistakes across stages');
assert.equal(demo.dailyDrills.length, 14, 'Expected 14 daily drills');
const exported = await Antu.Storage.exportBackup(demo, false);
const restored = await Antu.Storage.importBackup(exported);
assert.equal(restored.mockPapers.length, 6, 'Backup roundtrip mockPapers mismatch');

console.log('6) Testing smart batch task parser & 3-step schedule wizard (rest-day skipping)...');
const parsed = Antu.Modules.dashboard.parseBatchTasks('资料分析2篇限时 30分钟 重要\n申论倡议书练笔 1小时', '2026-12-26');
assert.equal(parsed.length, 2);
assert.equal(parsed[0].module, '资料分析');
assert.equal(parsed[0].duration, 30);
assert.equal(parsed[0].priority, 'high');
assert.equal(parsed[1].module, '申论综应');
assert.equal(parsed[1].duration, 60);

// 2026-12-26 is Saturday; skip Sunday (0)
const scheduled = Antu.Modules.dashboard.generateScheduleItems({
  baseTitle: '高照资料分析',
  module: '资料分析',
  startDate: '2026-12-26',
  count: 5,
  restDays: [0],
  numbering: true
});
assert.equal(scheduled.length, 5);
assert.equal(scheduled[0].date, '2026-12-26');
assert.equal(scheduled[0].title, '高照资料分析（第1节）');
assert.equal(scheduled[1].date, '2026-12-28', 'Sunday 2026-12-27 must be skipped');
assert.equal(scheduled[4].title, '高照资料分析（第5节）');

console.log('7) Testing Ebbinghaus mistake advancement & mock summary...');
const ms = { reviewStage: 0, reviewCount: 0, dueDate: '2026-12-26' };
Antu.Modules.xingce.advanceMistakeReview(ms, '2026-12-26');
assert.equal(ms.reviewStage, 1);
assert.equal(ms.dueDate, '2026-12-27');
Antu.Modules.xingce.advanceMistakeReview(ms, '2026-12-27');
assert.equal(ms.reviewStage, 2);
assert.equal(ms.dueDate, '2026-12-30');
Antu.Modules.xingce.advanceMistakeReview(ms, '2026-12-30');
assert.equal(ms.reviewStage, 3);

const sum = Antu.Modules.xingce.summarizeMockPaper(demo.mockPapers[5]);
assert.equal(sum.totalQ, 135);
assert.equal(sum.totalRight, 103);

console.log('8) Testing speed math generator across all 3 modes...');
for (const mode of ['baihufen', 'div', 'growth']) {
  for (let i = 0; i < 15; i++) {
    const q = Antu.Modules.xingce.generateMathQuestion(mode);
    assert.equal(q.options.length, 4, `${mode} must produce 4 options`);
    assert.equal(new Set(q.options).size, 4, `${mode} options must be unique`);
    assert.ok(q.answerIndex >= 0 && q.answerIndex < 4, `${mode} invalid answerIndex`);
    assert.equal(q.options[q.answerIndex], q.correctLabel, `${mode} answerIndex mismatch`);
  }
}

console.log('9) Testing Shenlun grid counter & offline heuristic grader...');
const cnt = Antu.Modules.shenlun.countGridChars('一、盘活闲置资源，\n建设非遗工坊。');
assert.equal(cnt.paragraphs, 2);
assert.ok(cnt.totalGrid > 10);
const report = Antu.Modules.shenlun.runLocalDiagnostic(demo.shenlunPractices[0].content, Antu.Knowledge.SHENLUN_QUESTIONS[0]);
assert.ok(report.total >= 70, `Expected good demo Shenlun score >=70, got ${report.total}`);
assert.equal(report.matchedPts.length, 5, 'Demo Shenlun practice should hit all 5 scoring points');
const emptyReport = Antu.Modules.shenlun.runLocalDiagnostic('   ', Antu.Knowledge.SHENLUN_QUESTIONS[0]);
assert.equal(emptyReport.total, 0, 'Empty Shenlun draft must score 0');

console.log('10) Testing Route A upgrades (highlight, backup reminder, print HTML)...');
const hl = Antu.Modules.shenlun.highlightReferenceAnswer(
  '1. 盘活闲置资源 <script>x</script>，联合高校设计。',
  '盘活闲置农房，加强创新',
  [
    { id: 'p1', label: 'A', keywords: ['闲置', '工坊'] },
    { id: 'p2', label: 'B', keywords: ['高校', '设计'] }
  ]
);
assert.ok(hl.html.includes('<mark class="hl-hit"'), 'Expected green hit highlight');
assert.ok(hl.html.includes('<mark class="hl-miss"'), 'Expected red miss highlight');
assert.ok(!hl.html.includes('<script>'), 'XSS tag must be escaped in highlighted HTML');
assert.deepEqual([...hl.autoMatchedPointIds], ['p1']);

const oldMs = Date.now() - 10 * 86400000;
const staleRealState = Antu.Utils.createEmptyState();
staleRealState.meta.createdAt = new Date(oldMs).toISOString();
staleRealState.todos = [{ id: 't1' }, { id: 't2' }, { id: 't3' }];
assert.equal(Antu.needsBackupReminder(demo), false, 'Demo state must not trigger backup reminder');
assert.equal(Antu.needsBackupReminder(staleRealState), true, 'Stale real state >7d must trigger backup reminder');
staleRealState.meta.lastBackupAt = new Date().toISOString();
assert.equal(Antu.needsBackupReminder(staleRealState), false, 'Recently backed-up state must not trigger reminder');

const pmHtml = Antu.Modules.xingce.buildPrintableMistakesHtml([demo.mistakes[0]], {}, '测试错题本');
assert.ok(pmHtml.includes('print-mistake') && pmHtml.includes('岸途'), 'Printable mistake book HTML invalid');
const pgHtml = Antu.Modules.shenlun.buildPrintableGridHtml('测试方格纸', '你好世界', 500);
assert.ok(pgHtml.includes('print-grid-paper') && pgHtml.includes('你'), 'Printable grid paper HTML invalid');

console.log('\nALL TESTS PASSED! (0 errors)');
