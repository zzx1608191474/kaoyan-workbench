// 设置视图：云同步（Supabase）、AI（DeepSeek）配置引导 + 数据备份
WB.views.settings = {
  // 建表 SQL（与 supabase/schema.sql 保持一致，供「复制」按钮使用）
  SCHEMA_SQL: `-- 学习工作台 · Supabase 建表脚本
-- 使用方法：登录 Supabase 控制台 → 你的项目 → SQL Editor → 粘贴本文件全部内容 → Run

create table if not exists profiles (
  id uuid primary key,
  name text,
  target_school text,
  target_major text,
  target_score int default 0,
  subjects jsonb,
  scores jsonb,
  weak_points jsonb,
  daily_minutes int default 180,
  exam_date text,
  rest_day int default 7,
  updated_at bigint default 0
);

create table if not exists core_tasks (
  id uuid primary key,
  profile_id uuid,
  title text,
  category text,
  est_min int default 60,
  priority int default 1,
  updated_at bigint default 0
);

create table if not exists tasks (
  id uuid primary key,
  profile_id uuid,
  date text,
  title text,
  category text,
  priority int default 1,
  core_id text,
  chapter_id text,
  chapter_stage text,
  q_type text,
  difficulty text,
  est_min int default 60,
  actual_min int default 0,
  done boolean default false,
  dropped boolean default false,
  "order" int default 0,
  updated_at bigint default 0
);

create table if not exists day_logs (
  id uuid primary key,
  profile_id uuid,
  date text,
  summary text,
  rating int default 0,
  stats jsonb,
  updated_at bigint default 0
);

create table if not exists events (
  id uuid primary key,
  profile_id uuid,
  date text,
  start text,
  "end" text,
  title text,
  type text,
  task_id uuid,
  color text,
  done boolean default false,
  updated_at bigint default 0
);

create table if not exists schedule (
  id uuid primary key,
  profile_id uuid,
  weekday int,
  start text,
  "end" text,
  name text,
  updated_at bigint default 0
);

create table if not exists app_state (
  key text primary key,
  profile_id uuid,
  value jsonb,
  updated_at bigint default 0
);

alter table profiles add column if not exists scores jsonb;
alter table profiles add column if not exists weak_points jsonb;
alter table tasks alter column core_id type text using core_id::text;
alter table tasks add column if not exists chapter_id text;
alter table tasks add column if not exists chapter_stage text;
alter table tasks add column if not exists q_type text;
alter table tasks add column if not exists difficulty text;
alter table tasks add column if not exists actual_min int default 0;
alter table events add column if not exists task_id uuid;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table
  profiles, core_tasks, tasks, day_logs, events, schedule, app_state
to anon, authenticated;

alter table profiles enable row level security;
alter table core_tasks enable row level security;
alter table tasks enable row level security;
alter table day_logs enable row level security;
alter table events enable row level security;
alter table schedule enable row level security;
alter table app_state enable row level security;

drop policy if exists "anon_all_profiles" on profiles;
drop policy if exists "anon_all_core_tasks" on core_tasks;
drop policy if exists "anon_all_tasks" on tasks;
drop policy if exists "anon_all_day_logs" on day_logs;
drop policy if exists "anon_all_events" on events;
drop policy if exists "anon_all_schedule" on schedule;
drop policy if exists "anon_all_app_state" on app_state;

create policy "anon_all_profiles" on profiles for all using (true) with check (true);
create policy "anon_all_core_tasks" on core_tasks for all using (true) with check (true);
create policy "anon_all_tasks" on tasks for all using (true) with check (true);
create policy "anon_all_day_logs" on day_logs for all using (true) with check (true);
create policy "anon_all_events" on events for all using (true) with check (true);
create policy "anon_all_schedule" on schedule for all using (true) with check (true);
create policy "anon_all_app_state" on app_state for all using (true) with check (true);`,

  render() {
    const s = WB.state.settings;
    const sup = s.supabase || {};
    const ai = s.ai || {};
    const supOK = !!(sup.url && sup.anonKey);
    const aiOK = !!ai.apiKey;

    const el = document.getElementById('view-settings');
    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">设置</div>
          <div class="page-date">离线也能完整使用；想开启云同步和 AI，照着下面的步骤配置即可</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">☁️ 多设备云同步（Supabase） <span class="badge ${supOK ? 'ok' : 'no'}">${supOK ? '已配置' : '未配置'}</span></div>
        <div class="setup-step"><span class="n">1</span><span class="s">到 <a href="https://supabase.com" target="_blank" rel="noopener noreferrer">supabase.com</a> 免费注册并新建一个项目（约 1 分钟）。</span></div>
        <div class="setup-step"><span class="n">2</span><span class="s">在项目里打开 <b>SQL Editor</b>，点下方「复制建表 SQL」，粘贴进去点 <b>Run</b> 建表。</span></div>
        <div class="setup-step"><span class="n">3</span><span class="s">在 <b>Settings → API</b> 复制 <b>Project URL</b> 和 <b>anon public key</b>，填到下面，点「测试同步」。</span></div>
        <details style="margin:8px 0 14px">
          <summary style="cursor:pointer;color:var(--accent);font-size:13px">查看 / 复制建表 SQL</summary>
          <div style="margin-top:8px;position:relative">
            <textarea class="copy-sql" id="sql-box" readonly>${WB.escape(this.SCHEMA_SQL)}</textarea>
            <button class="btn btn-sm" id="btn-copy-sql" style="position:absolute;top:8px;right:8px">📋 复制 SQL</button>
          </div>
        </details>
        <div class="field"><label>Project URL</label><input type="text" class="input" id="sup-url" value="${WB.escape(sup.url)}" placeholder="https://xxxx.supabase.co"></div>
        <div class="field"><label>Publishable key / anon key</label><input type="password" class="input" id="sup-key" value="${WB.escape(sup.anonKey)}" placeholder="sb_publishable_... 或 eyJ..."></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="btn-save-sup">保存</button>
          <button class="btn" id="btn-test-sup">测试同步</button>
        </div>
        <div class="hint" style="margin-top:10px">两台设备填同一个 Supabase 项目即可自动同步；不配置也能离线用。</div>
      </div>

      <div class="card">
        <div class="card-title">🤖 AI 智能规划（DeepSeek） <span class="badge ${aiOK ? 'ok' : 'no'}">${aiOK ? '已配置' : '未配置'}</span></div>
        <div class="setup-step"><span class="n">1</span><span class="s">到 <a href="https://platform.deepseek.com" target="_blank" rel="noopener noreferrer">platform.deepseek.com</a> 注册，创建一个 API Key。</span></div>
        <div class="setup-step"><span class="n">2</span><span class="s">把 API Key 填到下面，点「测试 AI」确认能连上。</span></div>
        <div class="setup-step"><span class="n">3</span><span class="s">保存后，可以在这里或「今日 → 重新规划明日」打开对话，聊完再生成计划。</span></div>
        <div class="field"><label>接口地址（baseUrl）</label><input type="text" class="input" id="ai-base" value="${WB.escape(ai.baseUrl || 'https://api.deepseek.com')}"></div>
        <div class="field"><label>模型</label><input type="text" class="input" id="ai-model" value="${WB.escape(ai.model || 'deepseek-chat')}"></div>
        <div class="field"><label>API Key</label><input type="password" class="input" id="ai-key" value="${WB.escape(ai.apiKey)}" placeholder="sk-..."></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="btn-save-ai">保存</button>
          <button class="btn" id="btn-test-ai">测试 AI</button>
          <button class="btn" id="btn-ai-planning-chat" ${aiOK ? '' : 'disabled'}>打开 AI 规划对话</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">💾 数据</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="btn" id="btn-export">导出数据（JSON）</button>
          <button class="btn" id="btn-import">导入数据</button>
          <input type="file" id="import-file" accept=".json,application/json" hidden>
        </div>
        <div class="hint" style="margin-top:12px">数据保存在应用目录下的 data/store.json（不会随代码提交），可随时备份。</div>
      </div>
    `;

    this._bind();
  },

  _bind() {
    document.getElementById('btn-copy-sql').onclick = () => {
      window.api.clipboardWrite(this.SCHEMA_SQL).then(() => WB.toast('建表 SQL 已复制到剪贴板'));
    };

    document.getElementById('btn-save-sup').onclick = () => {
      WB.state.settings.supabase.url = document.getElementById('sup-url').value.trim();
      WB.state.settings.supabase.anonKey = document.getElementById('sup-key').value.trim();
      WB.commit();
      WB.toast('云同步配置已保存');
    };

    document.getElementById('btn-test-sup').onclick = async () => {
      WB.state.settings.supabase.url = document.getElementById('sup-url').value.trim();
      WB.state.settings.supabase.anonKey = document.getElementById('sup-key').value.trim();
      WB.commit();
      if (!WB.engine.sync.isConfigured()) { WB.toast('请先填写 Project URL 和 anon key', true); return; }
      await WB.engine.sync.syncNow();
      const ok = WB._syncState === 'online';
      WB.toast(ok ? '同步成功 ✅' : ('同步失败：' + (WB._lastSyncError || '请检查 URL / key 和网络')), !ok);
    };

    document.getElementById('btn-save-ai').onclick = () => {
      WB.state.settings.ai.baseUrl = document.getElementById('ai-base').value.trim() || 'https://api.deepseek.com';
      WB.state.settings.ai.model = document.getElementById('ai-model').value.trim() || 'deepseek-chat';
      WB.state.settings.ai.apiKey = document.getElementById('ai-key').value.trim();
      WB.commit();
      WB.toast('AI 配置已保存');
    };

    document.getElementById('btn-ai-planning-chat').onclick = () => {
      WB.engine.ai.planAndPreview(WB.addDays(WB.today(), 1));
    };

    document.getElementById('btn-test-ai').onclick = async () => {
      WB.state.settings.ai.baseUrl = document.getElementById('ai-base').value.trim() || 'https://api.deepseek.com';
      WB.state.settings.ai.model = document.getElementById('ai-model').value.trim() || 'deepseek-chat';
      WB.state.settings.ai.apiKey = document.getElementById('ai-key').value.trim();
      WB.commit();
      if (!WB.state.settings.ai.apiKey) { WB.toast('请先填写 API Key', true); return; }
      WB.toast('正在测试 AI 连接…');
      try {
        await window.api.aiChat(WB.state.settings.ai, [{ role: 'user', content: '请只回复一个 JSON：{"ok":true}' }]);
        WB.toast('AI 连接成功 ✅');
      } catch (err) {
        WB.toast('AI 测试失败：' + err.message, true);
      }
    };

    document.getElementById('btn-export').onclick = () => {
      const blob = new Blob([JSON.stringify(WB.state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '考研工作台备份-' + WB.today() + '.json';
      a.click();
      URL.revokeObjectURL(url);
    };

    document.getElementById('btn-import').onclick = () => document.getElementById('import-file').click();

    document.getElementById('import-file').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          if (!data || !Array.isArray(data.tasks)) throw new Error('格式不正确');
          const prevSettings = WB.state.settings;
          const prevMeta = WB.state.meta;
          WB.state = data;
          WB.state.settings = data.settings || prevSettings;
          WB.state.meta = { ...(prevMeta || {}), ...(data.meta || {}) };
          WB.state.meta.plannedDates = WB.state.meta.plannedDates || {};
          WB.state.tasks = data.tasks || [];
          WB.state.dayLogs = data.dayLogs || [];
          WB.state.events = data.events || [];
          WB.state.coreTasks = data.coreTasks || [];
          WB.state.schedule = data.schedule || [];
          WB.state.planningChat = Array.isArray(data.planningChat) ? data.planningChat : [];
          WB.state.study = data.study && typeof data.study === 'object' ? data.study : {};
          WB.engine.study.ensureDefaults();
          WB.normalizeIds();
          WB.markSyncStamp('study');
          WB.markSyncStamp('planningChat');
          WB.markSyncStamp('plannedDates');
          WB.save(true);
          WB.updateBrandSub();
          WB.commit();
          WB.toast('数据导入成功');
        } catch (err) {
          WB.toast('导入失败：' + err.message, true);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    };
  }
};
