// Run with: npm test (or node_modules/electron/dist/electron.exe scripts/check-workbench.js)
// Comprehensive offline regression test using an isolated fixture (never touches data/store.json).
const { app, BrowserWindow, contextBridge } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

if (process.type === 'renderer') {
  const todayDate = new Date();
  const fmt = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const todayStr = fmt(todayDate);
  const dMinus1 = fmt(new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - 1));
  const dMinus2 = fmt(new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - 2));
  const restDay = [7, 1, 2].find(wd => wd !== (todayDate.getDay() || 7));

  const fixture = {
    profile: {
      id: '11111111-1111-4111-8111-111111111111',
      name: '测试同学',
      targetSchool: '测试大学',
      targetMajor: '计算机',
      targetScore: 360,
      subjects: { math: '数学一', english: '英语一', politics: true, major: '408' },
      dailyMinutes: 480,
      examDate: '2028-12-20',
      restDay,
      scores: {},
      weakPoints: [],
      updatedAt: Date.now()
    },
    settings: {
      supabase: { url: '', anonKey: '' },
      ai: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat', apiKey: 'mock' }
    },
    coreTasks: [],
    tasks: [
      { id: 't-stuck-1', date: dMinus2, title: '连续1', category: '数学', chapterId: 'continuity', chapterStage: 'learn', priority: 1, coreId: '数学', estMin: 60, done: false, dropped: false, updatedAt: Date.now() },
      { id: 't-stuck-2', date: dMinus1, title: '连续2', category: '数学', chapterId: 'continuity', chapterStage: 'learn', priority: 1, coreId: '数学', estMin: 60, done: false, dropped: false, updatedAt: Date.now() },
      { id: 't-today-ch', date: todayStr, title: '数学 · 函数连续（看课/教材）', category: '数学', chapterId: 'continuity', chapterStage: 'learn', priority: 1, coreId: '数学', estMin: 90, done: false, dropped: false, order: 100, updatedAt: Date.now() }
    ],
    dayLogs: [],
    events: [
      // Legacy events intentionally missing IDs & containing duplicates to verify normalizeIds()
      { date: dMinus1, start: '09:00', end: '10:00', title: '无ID事件1', type: 'task', done: false },
      { date: dMinus1, start: '10:00', end: '11:00', title: '无ID事件2', type: 'task', done: false },
      { id: 'dup-ev', date: dMinus2, start: '09:00', end: '10:00', title: '重复ID1', type: 'task', done: false },
      { id: 'dup-ev', date: dMinus2, start: '10:00', end: '11:00', title: '重复ID2', type: 'task', done: false }
    ],
    schedule: [],
    planningChat: [
      { role: 'user', date: dMinus1, content: '重复话术' },
      { role: 'user', date: dMinus1, content: '重复话术' },
      { role: 'user', date: dMinus1, content: '重复话术' }
    ],
    study: {
      settings: {
        startDate: '2026-01-01',
        lightMinutes: 160,
        mathBook: '武忠祥',
        majorBook: '王道 408',
        politicsStart: '2028-07-01',
        dayEnd: '22:30',
        lunchStart: '12:30', lunchEnd: '14:00',
        dinnerStart: '18:00', dinnerEnd: '19:00',
        subjectWeights: {},
        scoreTargets: {}
      },
      chapterChecks: {},
      chapterStages: {},
      weakByDate: {}
    },
    meta: { lastSyncAt: 0, seededAt: Date.now(), plannedDates: { [todayStr]: Date.now() } }
  };

  let lastAiMessages = null;
  contextBridge.exposeInMainWorld('api', {
    storeGet: () => fixture,
    storeSave: () => true,
    storeLastWarning: () => '',
    aiChat: async (_cfg, msgs, format) => {
      lastAiMessages = msgs;
      if (format === 'text') return 'ok';
      return JSON.stringify({
        budgetMinutes: 120,
        deletedTaskIds: [],
        coreTasks: [
          { category: '数学', chapterId: 'continuity', chapterStage: 'example', title: '数学连续例题', estMin: 70 },
          { category: '英语', chapterId: 'writing', chapterStage: 'finish', title: '英一单词+长难句', estMin: 50 }
        ],
        extraTasks: [{ title: '被跳过科目任务', category: '专业课', priority: 2, estMin: 30 }],
        events: [],
        rationale: '按约束生成'
      });
    },
    getLastAiMessages: () => lastAiMessages
  });
} else {
  app.disableHardwareAcceleration();
  app.whenReady().then(async () => {
    // 1. Storage backup + corrupt recovery test in temp dir (main process helpers)
    const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
    const match = src.match(/const DATA_DIR =[\s\S]*?return true;\n\}/);
    if (!match) throw new Error('Could not extract storage helpers from main.js');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kw-reg-'));
    const mod = new Function('require', '__dirname', 'path', 'fs', 'app',
      match[0].replace(/app\.setAppUserModelId\([^)]+\);/, '') + '\nreturn { readStore, writeStore, getWarn: () => _lastLoadWarning };'
    )(require, tmp, path, fs, { setAppUserModelId() {} });
    const dataDir = path.join(tmp, 'data');
    mod.writeStore({ profile: { name: 'V1' }, tasks: [{ id: '1' }] });
    mod.writeStore({ profile: { name: 'V2' }, tasks: [{ id: '2' }] });
    if (fs.readdirSync(path.join(dataDir, 'backups')).length !== 1) throw new Error('Daily backup missing');
    fs.writeFileSync(path.join(dataDir, 'store.json'), '{broken', 'utf8');
    const recovered = mod.readStore();
    if (!recovered.profile || recovered.profile.name !== 'V1') throw new Error('Failed to recover from backup');
    if (!mod.getWarn().includes('恢复')) throw new Error('Missing recovery warning');
    if (!fs.readdirSync(dataDir).some(n => n.startsWith('store.corrupt-'))) throw new Error('Corrupt file not quarantined');
    fs.rmSync(tmp, { recursive: true, force: true });

    // 2. Renderer end-to-end checks
    const win = new BrowserWindow({
      show: false,
      webPreferences: { preload: __filename, sandbox: false }
    });
    await win.loadFile(path.join(__dirname, '..', 'index.html'));
    await win.webContents.executeJavaScript(`(${(async function verify() {
      const assert = (ok, why) => { if (!ok) throw new Error(why); };
      const byId = id => document.getElementById(id);
      for (let i = 0; i < 100 && !byId('summary-input'); i++) await new Promise(r => setTimeout(r, 25));

      const today = WB.today();
      // ID normalization & dedup
      assert(WB.state.events.every(e => !!e.id && !!e.updatedAt), 'Event ID migration failed');
      assert(new Set(WB.state.events.map(e => e.id)).size === WB.state.events.length, 'Duplicate event IDs remain');

      // Draft preservation across re-render
      byId('summary-input').value = '草稿A';
      byId('summary-input').dispatchEvent(new Event('input'));
      document.querySelector('[data-toggle="t-today-ch"]').click();
      assert(byId('summary-input').value === '草稿A', 'Summary draft lost on toggle');
      // Stage hint banner appears after checking off non-finish chapter task
      assert(document.querySelector('.stage-next-banner'), 'Stage-next guidance banner did not appear');
      // Uncheck for timer test
      document.querySelector('[data-toggle="t-today-ch"]').click();

      // Task timer records actualMin
      document.querySelector('[data-timer="t-today-ch"]').click();
      assert(document.querySelector('.focus-timer-bar'), 'Focus timer bar missing');
      WB.views.today._timer.elapsedMs = 25 * 60 * 1000;
      byId('timer-finish').click();
      assert(WB.state.tasks.find(t => t.id === 't-today-ch').actualMin === 25, 'Timer did not record actualMin');
      assert(document.body.textContent.includes('实耗 25 分钟'), 'actualMin tag missing');

      // Quick weak point
      document.querySelector('[data-weak="t-today-ch"]').click();
      byId('quick-weak-input').value = '数学：介值定理';
      byId('quick-weak-form').requestSubmit();
      assert((WB.state.study.weakByDate[today] || []).includes('数学：介值定理'), 'Quick weak point failed');

      // Dynamic budget & custom weights + custom lunch/dinner
      const future = WB.isRestDay(WB.addDays(today, 3)) ? WB.addDays(today, 4) : WB.addDays(today, 3);
      const alloc = WB.engine.tasks.allocateMinutes(future);
      assert(Object.values(alloc).reduce((a, b) => a + b, 0) === 480, 'Budget allocation mismatch');
      WB.state.study.settings.subjectWeights = { 数学: 50, 专业课: 25, 英语: 25 };
      const weighted = WB.engine.tasks.allocateMinutes(future);
      assert(weighted['数学'] === 240 && weighted['专业课'] === 120 && weighted['英语'] === 120, 'Custom weights ignored: ' + JSON.stringify(weighted));
      WB.state.study.settings.subjectWeights = {};

      const core = WB.engine.tasks._buildTasksForDate(future);
      assert(!core.find(t => t.category === '英语').chapterId, 'English must be rolling');
      const sched = WB.engine.tasks._buildDayEvents(future, core);
      const taskEvs = sched.filter(e => e.type === 'task');
      assert(!taskEvs.some(e => e.start < '14:00' && '12:30' < e.end), 'Custom lunch 12:30-14:00 not respected');
      assert(!taskEvs.some(e => e.start < '19:00' && '18:00' < e.end), 'Dinner 18:00-19:00 not respected');
      assert(sched.some(e => e.type === 'break' && e.title === '休息'), 'Auto short break missing');

      // Multi-day stage progression
      const projected = [];
      const mathSeq = [];
      for (let i = 10; i < 18; i++) {
        const d = WB.addDays(today, i);
        if (WB.isRestDay(d)) continue;
        const p = WB.engine.tasks.rulePlan(d, { plannedTasks: projected, batch: true });
        projected.push(...p.tasks);
        const mt = p.tasks.find(t => t.category === '数学');
        if (mt) mathSeq.push(mt.chapterId + ':' + mt.chapterStage);
      }
      assert(new Set(mathSeq).size === mathSeq.length, 'Batch repeated stage: ' + mathSeq.join(','));
      assert(mathSeq.some(x => x.endsWith(':example')) && mathSeq.some(x => x.endsWith(':finish')), 'Batch did not step through stages');

      // Split-task completion sync
      const sd = '2099-02-01';
      const stask = { id: 't-sp', date: sd, title: '拆分', category: '数学', estMin: 90, done: false, dropped: false };
      const se1 = { id: 'se1', date: sd, start: '09:00', end: '09:45', title: '拆分', type: 'task', taskId: 't-sp', done: false };
      const se2 = { id: 'se2', date: sd, start: '10:00', end: '10:45', title: '拆分', type: 'task', taskId: 't-sp', done: false };
      WB.state.tasks.push(stask); WB.state.events.push(se1, se2);
      se1.done = true; WB.syncTaskEventDone('event', se1);
      assert(!stask.done, 'Split task done too early');
      se2.done = true; WB.syncTaskEventDone('event', se2);
      assert(stask.done, 'Split task did not complete');

      // AI context: stuck detection, pace, deduped chat, constraint bar & preview tweaks
      const ctx = WB.engine.ai._fullPlanContext(today);
      assert(ctx.includes('卡壳') && ctx.includes('目标倒推节奏'), 'AI context missing stuck/pace info');
      assert(WB.engine.ai._planningHistory(WB.state.planningChat).length === 1, 'Chat dedup failed');

      WB.engine.ai.planAndPreview(future);
      byId('plan-c-min').value = '120';
      byId('plan-c-focus').value = '补收尾';
      document.querySelector('[data-plan-skip="专业课"]').checked = true;
      byId('plan-chat-preview').click();
      for (let i = 0; i < 100 && !byId('plan-apply'); i++) await new Promise(r => setTimeout(r, 25));
      assert(window.api.getLastAiMessages().at(-1).content.includes('可用时长上限 120 分钟'), 'Constraints missing from prompt');
      assert(!byId('modal').textContent.includes('被跳过科目任务'), 'Skipped extra task leaked');
      assert(!byId('modal').textContent.includes('408 ·'), 'Skipped core subject leaked');
      // Quick preview tweaks (split while math task is 70m, then lighter & stronger)
      byId('plan-tweak-split').click();
      assert(byId('modal').textContent.includes('（上）') && byId('modal').textContent.includes('（下）'), 'Split tweak failed');
      byId('plan-tweak-lighter').click();
      assert(byId('modal').textContent.includes('已减 20% 时长'), 'Lighter tweak failed');
      byId('plan-tweak-stronger').click();
      assert(byId('modal').textContent.includes('已加强度 +20%'), 'Stronger tweak failed');
      WB.closeModal();

      // Timetable conflict warning & emergency save
      WB.state.events.push({ id: 'tt-ex', date: future, start: '09:00', end: '10:30', title: '占坑任务', type: 'task', done: false });
      WB.views.timetable._date = future;
      WB.renderView('timetable');
      byId('btn-add-emergency').click();
      byId('ev-title').value = '突发会议';
      byId('ev-start').value = '10:00';
      byId('ev-end').value = '11:00';
      byId('ev-start').dispatchEvent(new Event('input'));
      assert(!byId('ev-conflict').hidden, 'Timetable conflict warning missing');
      byId('ev-start').value = '15:00';
      byId('ev-end').value = '16:00';
      byId('ev-start').dispatchEvent(new Event('input'));
      byId('ev-save').click();
      assert(WB.getEvents(future).some(e => e.title === '突发会议' && e.type === 'emergency'), 'Emergency save failed');

      // Roadmap pace + Math1/2 & English1/2 switcher
      WB.renderView('roadmap');
      assert(document.querySelector('#view-roadmap .pace-grid'), 'Pace grid missing');
      const m1Count = WB.engine.study.chapterUnits('数学').length;
      const ms = document.querySelector('#view-roadmap [data-track-math]');
      ms.value = '数学二'; ms.dispatchEvent(new Event('change'));
      assert(WB.engine.study.chapterUnits('数学').length < m1Count, 'Math 2 switch failed');
      const es = document.querySelector('#view-roadmap [data-track-english]');
      es.value = '英语二'; es.dispatchEvent(new Event('change'));
      assert(WB.state.profile.subjects.english === '英语二', 'English 2 switch failed');

      // Goals save updates brand-sub + meal settings
      WB.renderView('goals');
      byId('g-school').value = '新目标大学';
      byId('study-lunch-start').value = '12:00';
      byId('study-lunch-end').value = '13:00';
      byId('g-save').click();
      assert(byId('brand-sub').textContent.includes('新目标大学'), 'Brand subtitle did not update');
      assert(WB.engine.study.settings().lunchEnd === '13:00', 'Lunch setting did not save');

      // Review shows actualMin & rest/empty trend bars
      WB.renderView('review');
      assert(document.querySelector('#view-review').textContent.includes('已记录实耗 25 分钟'), 'Review missing actual minutes');
      assert(document.querySelectorAll('#view-review .trend-col').length === 14, 'Expected 14 trend columns');

      // Photo view preserves manual OCR text & stops camera on leave
      WB.renderView('photo');
      byId('photo-text').value = 'OCR草稿';
      byId('photo-text').dispatchEvent(new Event('input'));
      WB.refresh();
      assert(byId('photo-text').value === 'OCR草稿', 'Photo text lost on refresh');
      let stopped = false;
      const origStop = WB.views.photo.stop;
      WB.views.photo.stop = () => { stopped = true; origStop(); };
      WB.renderView('today');
      assert(stopped, 'Camera not stopped on leave');

      // Sync fields include actual_min and chapter_stage
      const remoteTask = WB.engine.sync._merge({ tasks: [], events: [], day_logs: [], schedule: [], profiles: [], core_tasks: [], app_state: [] });
      assert(remoteTask.app_state.some(a => a.key === 'study'), 'Sync missing study app_state');

      // Tombstone sync regression: applyPlan must soft-delete replaced tasks & track removed events so sync never resurrects duplicates
      const rd = '2099-03-01';
      const oldTaskId = '11111111-1111-4111-8111-222222222221';
      const oldEvId = '11111111-1111-4111-8111-333333333331';
      WB.state.tasks.push({ id: oldTaskId, date: rd, title: '旧任务', category: '数学', estMin: 60, done: false, dropped: false, updatedAt: 100 });
      WB.state.events.push({ id: oldEvId, date: rd, start: '09:00', end: '10:00', title: '旧任务', type: 'task', done: false, updatedAt: 100 });
      WB.engine.tasks.applyPlan({
        date: rd,
        tasks: [{ id: '11111111-1111-4111-8111-222222222222', date: rd, title: '新任务', category: '数学', estMin: 90, done: false }],
        events: [{ id: '11111111-1111-4111-8111-333333333332', date: rd, start: '09:00', end: '10:30', title: '新任务', type: 'task', done: false }]
      }, false);
      const tombTask = WB.state.tasks.find(t => t.id === oldTaskId);
      assert(tombTask && tombTask.dropped === true && tombTask.updatedAt > 100, 'Replaced task was not kept as dropped tombstone');
      assert((WB.state.meta.deletedEventIds || []).includes(oldEvId), 'Removed event id was not tracked in deletedEventIds');
      const afterMerge = WB.engine.sync._merge({
        tasks: [{ id: oldTaskId, date: rd, title: '旧任务', category: '数学', priority: 1, est_min: 60, done: false, dropped: false, updated_at: 100 }],
        events: [{ id: oldEvId, date: rd, start: '09:00', end: '10:00', title: '旧任务', type: 'task', done: false, updated_at: 100 }],
        day_logs: [], schedule: [], profiles: [], core_tasks: [], app_state: []
      });
      assert(WB.getActiveTasks(rd).length === 1 && WB.getActiveTasks(rd)[0].title === '新任务', 'Sync resurrected replaced task');
      assert(!WB.getEvents(rd).some(e => e.id === oldEvId), 'Sync resurrected deleted event');
      assert(afterMerge.tasks.some(t => t.id === oldTaskId && t.dropped === true), 'Tombstone task not queued for push');

      assert(byId('error-banner').hidden, 'Unexpected error banner');
    }).toString()})()`);

    win.destroy();
    console.log('Workbench regression suite passed.');
    app.exit(0);
  }).catch(err => {
    console.error(err);
    app.exit(1);
  });
}
