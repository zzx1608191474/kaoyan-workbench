// Run with: node_modules/electron/dist/electron.exe scripts/check-planning-chat.js
const { app, BrowserWindow, contextBridge } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

if (process.type === 'renderer') {
  const state = {
    profile: {
      name: '测试', targetScore: 350, examDate: '2099-12-20', dailyMinutes: 180,
      subjects: { math: '数学一', english: '英语一', politics: true, major: '408计算机' }
    },
    settings: { ai: { apiKey: 'mock' }, supabase: {} },
    meta: {}, tasks: [], events: [], schedule: [], dayLogs: []
  };
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const weekday = tomorrow.getDay() || 7;
  const todayWeekday = new Date().getDay() || 7;
  state.profile.restDay = [7, 1, 2].find(day => day !== weekday && day !== todayWeekday);
  state.schedule.push({ weekday, start: '10:00', end: '11:00', name: '固定课程' });

  const storeFile = process.argv.find(arg => arg.startsWith('--workbench-store=')).slice('--workbench-store='.length);
  const calls = [];
  let saves = 0;
  contextBridge.exposeInMainWorld('api', {
    storeGet: () => fs.existsSync(storeFile) ? JSON.parse(fs.readFileSync(storeFile, 'utf8')) : state,
    storeSave: next => { fs.writeFileSync(storeFile, JSON.stringify(next)); saves++; return true; },
    aiChat: async (_config, messages, format) => {
      calls.push(messages);
      if (messages.at(-1).content.includes('严格按此 JSON 结构输出')) {
        if (format === 'text') throw new Error('Plan must request JSON');
        if (!messages.at(-1).content.includes('上一次输出未通过校验')) return '这是一条非结构化计划。';
        const coreTasks = [
          { category: '数学', title: '极限基础题', estMin: 30 },
          { category: '英语', title: '英一长难句', estMin: 20 },
          { category: '专业课', title: '408 链表错题', estMin: 60 }
        ];
        return JSON.stringify({
          coreTasks, deletedTaskIds: [], extraTasks: [], rationale: '优先复盘 408',
          events: coreTasks.map((t, i) => ({
            start: ['08:00', '08:30', '11:00'][i], end: ['08:30', '08:50', '12:00'][i],
            title: t.title, type: 'task'
          }))
        });
      }
      if (format !== 'text') throw new Error('Chat must request plain text');
      return '把 408 链表错题放在上午。';
    },
    mockUsage: () => ({ calls, saves })
  });
} else {
  app.whenReady().then(async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'workbench-chat-check-'));
    const storeFile = path.join(tempDir, 'store.json');
    const window = new BrowserWindow({
      show: false,
      webPreferences: { preload: __filename, sandbox: false, additionalArguments: ['--workbench-store=' + storeFile] }
    });
    await window.loadFile(path.join(__dirname, '..', 'index.html'));
    await window.webContents.executeJavaScript(`(${(async function check() {
      const byId = (id) => document.getElementById(id);
      const assert = (ok, why) => { if (!ok) throw new Error(why); };
      const waitFor = async (predicate) => {
        for (let i = 0; i < 100; i++) {
          if (predicate()) return;
          await new Promise(resolve => setTimeout(resolve, 25));
        }
        throw new Error('Timed out waiting for the planning UI');
      };
      await waitFor(() => byId('btn-plan-tomorrow'));
      const currentDate = WB.today();
      const initialTasks = WB.getActiveTasks(currentDate).length;
      assert(initialTasks > 0 && !byId('btn-add-extra-task'), 'Extra task unlocked too soon');
      for (const check of document.querySelectorAll('[data-toggle]')) check.click();
      byId('btn-add-extra-task').click();
      byId('extra-task-title').value = '重做三道链表错题';
      byId('extra-task-subject').value = '专业课';
      byId('extra-task-minutes').value = '0';
      byId('extra-task-form').requestSubmit();
      assert(WB.getActiveTasks(currentDate).length === initialTasks, 'Invalid duration was accepted');
      byId('extra-task-minutes').value = '25';
      byId('extra-task-form').requestSubmit();
      const extra = WB.getActiveTasks(currentDate).find(task => task.title === '重做三道链表错题');
      assert(extra?.estMin === 25 && extra.category === '专业课' && !extra.done, 'Added task was missing or incorrect');
      assert(!byId('btn-add-extra-task') && WB.completion(currentDate) < 100, 'Progress did not include the extra task');
      document.querySelector('[data-toggle="' + extra.id + '"]').click();
      assert(byId('btn-add-extra-task') && WB.completion(currentDate) === 100, 'Extra task could not be completed');
      const date = WB.addDays(WB.today(), 1);
      WB.state.events.push({ date, type: 'emergency', start: '13:00', end: '14:00', title: '固定约诊' });
      const saveCount = window.api.mockUsage().saves;
      byId('btn-plan-tomorrow').click();
      byId('plan-chat-input').value = '明天只有两小时，优先学 408';
      byId('plan-chat-send').click();
      await waitFor(() => byId('plan-chat-log').textContent.includes('放在上午'));
      byId('plan-chat-close').click();
      byId('btn-plan-tomorrow').click();
      assert(byId('plan-chat-log').textContent.includes('明天只有两小时'), 'Reopening lost earlier messages');
      byId('plan-chat-input').value = '具体做链表错题';
      byId('plan-chat-preview').click();
      await waitFor(() => byId('plan-apply'));
      const prompt = window.api.mockUsage().calls.at(-1);
      assert(prompt.at(-1).content.includes('请重新生成完整的 JSON 计划'), 'Invalid JSON did not trigger the plan retry');
      assert(prompt.some(m => m.content.includes('目标分数：350')), 'Missing saved study goal');
      assert(prompt.some(m => m.role === 'assistant' && m.content.includes('放在上午')), 'Missing earlier reply');
      assert(prompt.some(m => m.role === 'user' && m.content === '[规划日期 ' + date + ']\n具体做链表错题'), 'Missing latest request');
      assert(WB.getActiveTasks(date).length === 0, 'Preview applied tasks');
      byId('plan-cancel').click();
      assert(byId('plan-chat-log').textContent.includes('明天只有两小时'), 'Back lost the conversation');
      byId('plan-chat-preview').click();
      await waitFor(() => byId('plan-apply'));
      byId('plan-apply').click();
      assert(WB.getActiveTasks(date).some(t => t.coreId === '专业课' && t.title === '408 链表错题' && t.estMin === 60), 'Core task was not updated');
      assert(WB.getEvents(date).some(e => e.title === '固定课程') && WB.getEvents(date).some(e => e.title === '固定约诊'), 'Fixed blocks were lost');
      await waitFor(() => window.api.mockUsage().saves > saveCount);
      WB.renderView('settings');
      byId('btn-ai-planning-chat').click();
      assert(byId('plan-chat-form'), 'Settings did not open the chat');
      byId('plan-chat-close').click();
      WB.state.settings.ai.apiKey = '';
      WB.renderView('today');
      byId('btn-plan-tomorrow').click();
      assert(byId('plan-apply') && !byId('plan-chat-form'), 'Offline fallback did not open');
      WB.state.settings.ai.apiKey = 'mock';
      WB.closeModal();
      byId('btn-edit-today').click();
      assert(byId('plan-edit-form'), 'Today editor did not open');
      assert([...document.querySelectorAll('[data-title]')].every(input => input.disabled), 'Completed tasks were editable');
      byId('plan-edit-add').click();
      let row = byId('plan-edit-rows').lastElementChild;
      row.querySelector('[data-title]').value = '今天补做一道概率题';
      row.querySelector('[data-minutes]').value = '15';
      byId('plan-edit-form').requestSubmit();
      assert(WB.getActiveTasks(currentDate).some(t => t.title === '今天补做一道概率题'), 'Today edit was not saved');
      assert(WB.getActiveTasks(currentDate).filter(t => t.done).length === initialTasks + 1, 'Today editing reset completions');
      const taskCount = WB.getActiveTasks(currentDate).length;
      WB.engine.tasks.applyPlan({ date: currentDate, events: [] });
      assert(WB.getActiveTasks(currentDate).length === taskCount, 'Timetable-only change erased tasks');

      WB.state.study.settings.startDate = '2000-01-01';
      WB.state.study.settings.politicsStart = '2099-07-01';
      WB.renderView('plans');
      assert(document.querySelectorAll('.plan-days .plan-day').length === 7, 'Week overview missing days');
      const start = WB.addDays(currentDate, 8);
      const end = WB.addDays(start, 6);
      const beforeBatch = JSON.stringify(WB.state.tasks);
      byId('plans-generate').click();
      byId('batch-start').value = start;
      byId('batch-end').value = end;
      byId('batch-plan-form').requestSubmit();
      await waitFor(() => byId('batch-apply'));
      assert(document.querySelectorAll('.batch-plan-preview .plan-day').length === 7, 'Batch preview missing days');
      assert(JSON.stringify(WB.state.tasks) === beforeBatch, 'Batch preview changed saved tasks');
      byId('batch-preview-cancel').click();
      assert(JSON.stringify(WB.state.tasks) === beforeBatch, 'Cancel applied batch');
      await WB.views.plans._generate(start, end, 'missing', 'rule', '');
      byId('batch-apply').click();
      const batchTasks = WB.state.tasks.filter(t => t.date >= start && t.date <= end && !t.dropped);
      assert(batchTasks.length > 0 && batchTasks.every(t => !t.done), 'Batch task state invalid');
      const math = batchTasks.filter(t => t.category === '数学' && t.chapterId);
      assert(new Set(math.map(t => t.chapterId + ':' + (t.chapterStage || ''))).size === math.length, 'Batch repeated the same chapter stage');
      for (const day of WB.views.plans._dates(start, end)) {
        if (WB.isRestDay(day)) assert(!WB.getActiveTasks(day).length, 'Rest day received study tasks');
        const events = WB.getEvents(day);
        assert(events.every(e => e.id), 'Persisted event is missing an id');
        const scheduled = events.filter(e => e.type === 'task').reduce((sum, e) => sum + WB.toMin(e.end) - WB.toMin(e.start), 0);
        const expected = WB.getActiveTasks(day).reduce((sum, t) => sum + t.estMin, 0);
        assert(scheduled === expected, 'Time blocks do not match daily workload');
      }
      const savedBatch = JSON.stringify(WB.state.tasks);
      await WB.views.plans._generate(start, end, 'missing', 'rule', '');
      assert(JSON.stringify(WB.state.tasks) === savedBatch && !byId('batch-apply'), 'Fill-missing replaced existing days');
      const editDate = math[0].date;
      const doneTask = WB.getActiveTasks(editDate)[0];
      doneTask.done = true;
      WB.views.plans.editDay(editDate);
      row = [...byId('plan-edit-rows').children].find(r => r.dataset.taskId !== doneTask.id);
      const editedId = row.dataset.taskId;
      row.querySelector('[data-title]').value = '调整后的阅读任务';
      row.querySelector('[data-minutes]').value = '25';
      byId('plan-edit-form').requestSubmit();
      assert(WB.state.tasks.find(t => t.id === editedId)?.estMin === 25, 'Day editing failed');
      assert(WB.state.tasks.find(t => t.id === doneTask.id)?.done, 'Day editing reset a completed task');
      await WB.views.plans._generate(start, end, 'replace', 'rule', '');
      byId('batch-apply').click();
      assert(WB.state.tasks.find(t => t.id === doneTask.id)?.done, 'Batch replacement lost a completion');
      const emptyDay = WB.addDays(end, 2);
      WB.state.tasks.push({ id: WB.uid(), date: emptyDay, title: '待删除', done: false });
      WB.engine.tasks.applyPlan({ date: emptyDay, tasks: [], events: [] });
      assert(!WB.getActiveTasks(emptyDay).length, 'Could not clear the last unfinished task');
      const realToday = WB.today;
      WB.today = () => emptyDay;
      WB.engine.tasks.ensureToday();
      WB.today = realToday;
      assert(!WB.getActiveTasks(emptyDay).length, 'Daily initialization refilled an intentionally empty day');
      let aiDay = WB.addDays(end, 3);
      while (WB.isRestDay(aiDay)) aiDay = WB.addDays(aiDay, 1);
      const aiEnd = WB.addDays(aiDay, 1);
      const originalCall = WB.engine.ai._callFullPlan;
      const aiRequests = [];
      WB.engine.ai._callFullPlan = async (date, baseline, messages, earlier) => {
        aiRequests.push({ date, messages, earlier: earlier.length });
        if (aiRequests.length === 1) throw new Error('模拟网络中断');
        return baseline;
      };
      const beforeFallback = JSON.stringify(WB.state.tasks);
      await WB.views.plans._generate(aiDay, aiEnd, 'replace', 'ai', '这两天优先学习数学');
      assert(byId('modal').textContent.includes('模拟网络中断'), 'AI fallback was not disclosed');
      assert(aiRequests[0].messages.some(m => m.content === '这两天优先学习数学'), 'Batch instructions were omitted');
      assert(JSON.stringify(WB.state.tasks) === beforeFallback, 'AI batch preview applied changes');
      byId('batch-preview-cancel').click();
      let release;
      WB.engine.ai._callFullPlan = () => new Promise(resolve => { release = resolve; });
      const cancelled = WB.views.plans._generate(aiDay, aiDay, 'replace', 'ai', '');
      await waitFor(() => release);
      byId('batch-stop').click();
      release(WB.engine.tasks.rulePlan(aiDay));
      await cancelled;
      assert(!byId('batch-apply') && JSON.stringify(WB.state.tasks) === beforeFallback, 'Cancelled generation applied changes');
      WB.engine.ai._callFullPlan = originalCall;
      WB.renderView('plans');
      assert(byId('error-banner').hidden, 'Application reported a rendering error');
      await WB.save(true);
    }).toString()})()`);
    const stored = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    if (!stored.tasks.some(task => task.title === '重做三道链表错题' && task.done)) throw new Error('Extra task was not saved');
    if (!stored.planningChat.some(m => m.content === '具体做链表错题')) throw new Error('Chat was not saved to disk');
    await new Promise(resolve => {
      window.webContents.once('did-finish-load', resolve);
      window.webContents.reload();
    });
    await window.webContents.executeJavaScript(`(${(async function checkReload() {
      const byId = id => document.getElementById(id);
      for (let i = 0; i < 100 && !byId('btn-plan-tomorrow'); i++) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      const firstDate = WB.addDays(WB.today(), 1);
      WB.today = () => firstDate;
      const newDate = WB.addDays(WB.today(), 1);
      byId('btn-plan-tomorrow').click();
      if (!byId('modal').textContent.includes('规划 ' + newDate)) throw new Error('Planning date did not roll over');
      if (!byId('plan-chat-log').textContent.includes('具体做链表错题')) throw new Error('Reload lost the saved history');
      byId('plan-chat-input').value = '接着排下一天';
      byId('plan-chat-send').click();
      for (let i = 0; i < 100 && byId('plan-chat-send').disabled; i++) {
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      const sent = window.api.mockUsage().calls.at(-1);
      if (!sent?.some(m => m.content === '[规划日期 ' + firstDate + ']\n具体做链表错题')
        || !sent.some(m => m.content === '[规划日期 ' + newDate + ']\n接着排下一天')) {
        throw new Error('Chat did not send dated history with the next request');
      }
    }).toString()})()`);
    window.destroy();
    fs.unlinkSync(storeFile);
    fs.rmdirSync(tempDir);
    console.log('Planning chat smoke test passed.');
    app.exit(0);
  }).catch(error => {
    console.error(error);
    app.exit(1);
  });
}
