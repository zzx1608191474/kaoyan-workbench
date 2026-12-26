// 应用入口：初始化、首次引导（注册时按用户情况定制）、导航、同步调度
(function () {
  // 全局错误可视化：任何报错都显示在顶部红色横幅，支持手动关闭
  function showError(msg) {
    const el = document.getElementById('error-banner');
    if (!el) return;
    el.innerHTML = '';
    const txt = document.createElement('span');
    txt.textContent = '⚠️ ' + msg;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'error-banner-close';
    close.textContent = '×';
    close.title = '关闭提示';
    close.onclick = () => { el.hidden = true; };
    el.appendChild(txt);
    el.appendChild(close);
    el.hidden = false;
  }
  window.addEventListener('error', (e) => {
    console.error('[window error]', e.message, '@', e.filename, e.lineno);
    showError((e.message || '未知错误') + (e.lineno ? '（行 ' + e.lineno + '）' : ''));
  });
  window.addEventListener('unhandledrejection', (e) => {
    console.error('[unhandled rejection]', e.reason);
    showError('异步错误：' + ((e.reason && e.reason.message) || e.reason || '未知'));
  });

  async function init() {
    WB._syncState = 'offline';
    await WB.load();
    const loadWarning = window.api.storeLastWarning ? await window.api.storeLastWarning() : '';
    if (loadWarning) showError(loadWarning);
    if (!WB.state.profile) await showOnboarding();

    WB.engine.tasks.ensureSeeded();
    WB.engine.tasks.ensureToday();

    WB.save(true);
    WB.renderView(WB._openSettingsAfterInit ? 'settings' : 'today');
    console.log('[考研工作台] 初始化完成');

    WB.updateBrandSub();

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => WB.renderView(btn.dataset.view));
    });
    document.getElementById('btn-sync-now').addEventListener('click', () => WB.engine.sync.syncNow());

    if (WB.engine.sync.isConfigured()) {
      setTimeout(() => WB.engine.sync.syncNow(), 800);
      setInterval(() => WB.engine.sync.syncNow(), 60 * 1000);
      // 平板切回前台或恢复联网时立刻同步一次，不必干等 60 秒
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && WB.engine.sync.isConfigured()) {
          WB.engine.sync.syncNow();
        }
      });
      window.addEventListener('online', () => {
        if (WB.engine.sync.isConfigured()) WB.engine.sync.syncNow();
      });
    }
    window.addEventListener('beforeunload', () => WB.save(true));

    // Web / Android PWA 模式下注册 Service Worker，支持离线打开并自动检查新版
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
        // 每次切回前台检查是否有新版前端
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          refreshing = true;
          window.location.reload();
        });
      }).catch((err) => {
        console.warn('[sw] register failed:', err && err.message);
      });
    }
  }

  init().catch(err => {
    console.error('[init error]', err);
    showError('初始化失败：' + (err && err.message ? err.message : err));
  });

  // 计算默认考研日期（大二学生通常考大四那年的 12 月，默认「两年后的 12 月 20 日」）
  function defaultExamDate() {
    const y = new Date().getFullYear() + 2;
    return y + '-12-20';
  }

  // 从引导表单读取并构建 profile（纯函数，便于校验）
  function buildProfile() {
    const val = id => {
      const el = document.getElementById(id);
      if (!el) throw new Error('表单缺失字段 ' + id);
      return el.value;
    };
    const politics = document.getElementById('ob-politics');
    return {
      id: WB.uid(),
      name: val('ob-name').trim() || '同学',
      targetSchool: val('ob-school').trim(),
      targetMajor: val('ob-major-name').trim(),
      targetScore: parseInt(val('ob-score'), 10) || 0,
      subjects: {
        math: val('ob-math'),
        english: val('ob-english'),
        politics: politics ? politics.checked : true,
        major: val('ob-subject').trim()
      },
      dailyMinutes: parseInt(val('ob-minutes'), 10) || 180,
      examDate: val('ob-exam') || defaultExamDate(),
      restDay: parseInt(val('ob-restday'), 10) || 7,
      updatedAt: WB.now()
    };
  }

  function showOnboarding() {
    return new Promise((resolve) => {
      WB.openModal(`
        <h2>🎓 欢迎使用考研工作台</h2>
        <div class="sub">花 1 分钟填好，之后每天打开就能看到当天的任务。也可以直接点底部按钮用默认设置开始。</div>

        <div class="wizard-step">
          <h3>① 你的目标</h3>
          <div class="field"><label>称呼</label><input type="text" class="input" id="ob-name" value="同学"></div>
          <div class="grid-2">
            <div class="field"><label>目标院校</label><input type="text" class="input" id="ob-school" placeholder="如：某大学"></div>
            <div class="field"><label>目标专业</label><input type="text" class="input" id="ob-major-name" placeholder="如：计算机"></div>
          </div>
          <div class="field"><label>目标分数（可选）</label><input type="number" class="input" id="ob-score" placeholder="如：380" min="0" max="500"></div>
        </div>

        <div class="wizard-step">
          <h3>② 你要考的科目</h3>
          <div class="grid-2">
            <div class="field"><label>数学</label>
              <select class="select" id="ob-math">
                <option value="数学一" selected>数学一</option>
                <option value="数学二">数学二</option>
                <option value="数学三">数学三</option>
                <option value="不考">不考数学</option>
              </select></div>
            <div class="field"><label>英语</label>
              <select class="select" id="ob-english">
                <option value="英语一" selected>英语一</option>
                <option value="英语二">英语二</option>
              </select></div>
          </div>
          <div class="field"><label>专业课名称</label><input type="text" class="input" id="ob-subject" placeholder="如：408计算机 / 法学综合"></div>
          <div class="field"><label style="display:flex;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" id="ob-politics" checked> 考政治（大部分专业都要考）</label></div>
        </div>

        <div class="wizard-step">
          <h3>③ 学习节奏</h3>
          <div class="grid-2">
            <div class="field"><label>每天能学多久（分钟）</label><input type="number" class="input" id="ob-minutes" value="180" min="60" max="600" step="30"></div>
            <div class="field"><label>考研日期</label><input type="date" class="input" id="ob-exam" value="${defaultExamDate()}"></div>
          </div>
          <div class="field"><label>每周休息日</label>
            <select class="select" id="ob-restday">
              <option value="7" selected>周日</option>
              <option value="1">周一</option><option value="2">周二</option><option value="3">周三</option>
              <option value="4">周四</option><option value="5">周五</option><option value="6">周六</option>
            </select></div>
          <div class="hint">默认每天约 3 小时、按「科目 + 备考阶段」自动排任务，做完就休息。</div>
        </div>

        <div class="wizard-step">
          <h3>④ 云同步 & AI（可跳过）</h3>
          <div class="hint">现在可以先不配，离线也能完整使用。想开启多设备同步和 AI 智能规划时，去「⚙️ 设置」页照着步骤配置即可。</div>
        </div>

        <div class="modal-actions">
          <button class="btn" id="ob-settings">去设置页配置</button>
          <button class="btn btn-primary" id="ob-start">🚀 开始使用</button>
        </div>
      `);

      document.getElementById('ob-start').onclick = () => {
        try {
          WB.state.profile = buildProfile();
          WB.closeModal();
          resolve();
        } catch (err) {
          showError('保存失败：' + (err && err.message ? err.message : err));
        }
      };
      document.getElementById('ob-settings').onclick = () => {
        try {
          WB.state.profile = buildProfile();
          WB.closeModal();
          WB._openSettingsAfterInit = true;
          resolve();
        } catch (err) {
          showError('保存失败：' + (err && err.message ? err.message : err));
        }
      };
    });
  }
})();
