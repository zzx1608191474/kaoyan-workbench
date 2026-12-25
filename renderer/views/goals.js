// 目标视图：目标院校/专业/分数 + 报考科目 + 学习节奏（保存即按它自动调整每天任务）
WB.views.goals = {
  render() {
    const p = WB.state.profile || {};
    const sub = p.subjects || {};
    const study = WB.engine.study;
    const settings = study.settings();
    const el = document.getElementById('view-goals');
    const phase = WB.engine.tasks.phaseFor(WB.today());
    const active = WB.engine.tasks.activeSubjects(phase);

    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">🎯 我的考研目标</div>
          <div class="page-date">改完点保存，明天的任务会自动按新目标调整</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">🏫 目标信息</div>
        <div class="grid-2">
          <div class="field"><label>称呼</label><input type="text" class="input" id="g-name" value="${WB.escape(p.name || '')}"></div>
          <div class="field"><label>目标分数（可选）</label><input type="number" class="input" id="g-score" value="${p.targetScore || ''}" min="0" max="500" placeholder="如：380"></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>目标院校</label><input type="text" class="input" id="g-school" value="${WB.escape(p.targetSchool || '')}" placeholder="如：某大学"></div>
          <div class="field"><label>目标专业</label><input type="text" class="input" id="g-major-name" value="${WB.escape(p.targetMajor || '')}" placeholder="如：计算机"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">📚 报考科目</div>
        <div class="grid-2">
          <div class="field"><label>数学</label>
            <select class="select" id="g-math">
              ${['数学一', '数学二', '数学三', '不考'].map(v => `<option value="${v}" ${sub.math === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select></div>
          <div class="field"><label>英语</label>
            <select class="select" id="g-english">
              ${['英语一', '英语二'].map(v => `<option value="${v}" ${sub.english === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select></div>
        </div>
        <div class="field"><label>专业课名称</label><input type="text" class="input" id="g-major" value="${WB.escape(sub.major || '')}" placeholder="如：408计算机 / 法学综合"></div>
        <div class="field"><label style="display:flex;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" id="g-politics" ${sub.politics !== false ? 'checked' : ''}> 考政治</label></div>
        <div class="hint">当前「${phase}阶段」会安排：${active.map(s => sub.major && s === '专业课' ? sub.major : s).join('、') || '（先填专业课）'}</div>
      </div>

      <div class="card">
        <div class="card-title">⏱️ 学习节奏</div>
        <div class="grid-2">
          <div class="field"><label>每天能学多久（分钟）</label><input type="number" class="input" id="g-minutes" value="${p.dailyMinutes || 180}" min="60" max="600" step="30"></div>
          <div class="field"><label>考研日期</label><input type="date" class="input" id="g-exam" value="${WB.escape(p.examDate || '')}"></div>
        </div>
        <div class="field"><label>每周休息日</label>
          <select class="select" id="g-restday">
            <option value="7" ${(p.restDay || 7) === 7 ? 'selected' : ''}>周日</option>
            <option value="1" ${p.restDay === 1 ? 'selected' : ''}>周一</option>
            <option value="2" ${p.restDay === 2 ? 'selected' : ''}>周二</option>
            <option value="3" ${p.restDay === 3 ? 'selected' : ''}>周三</option>
            <option value="4" ${p.restDay === 4 ? 'selected' : ''}>周四</option>
            <option value="5" ${p.restDay === 5 ? 'selected' : ''}>周五</option>
            <option value="6" ${p.restDay === 6 ? 'selected' : ''}>周六</option>
          </select></div>
        <div class="hint">每天约 ${p.dailyMinutes || 180} 分钟，按「科目 + 阶段」自动排任务，做完就休息。</div>
      </div>

      <div class="card">
        <div class="card-title">备考开始、教材与分科目标</div>
        <div class="grid-2">
          <div class="field"><label for="study-start">正式开始日期</label><input type="date" class="input" id="study-start" value="${WB.escape(settings.startDate || '2026-12-13')}"></div>
          <div class="field"><label for="study-light">开始前每日上限（分钟）</label><input type="number" class="input" id="study-light" min="15" max="600" value="${settings.lightMinutes || 160}"></div>
          <div class="field"><label for="study-day-end">时间表最晚结束</label><input type="time" class="input" id="study-day-end" value="${WB.escape(settings.dayEnd || '21:00')}"><div class="hint">排时间表时学习块不会超过这个时间</div></div>
          <div class="field"><label for="study-math-book">数学教材</label><input class="input" id="study-math-book" maxlength="100" value="${WB.escape(settings.mathBook || '武忠祥')}"></div>
          <div class="field"><label for="study-major-book">专业课教材</label><input class="input" id="study-major-book" maxlength="100" value="${WB.escape(settings.majorBook || '王道 408')}"></div>
          <div class="field"><label for="study-politics">政治开始日期</label><input type="date" class="input" id="study-politics" value="${WB.escape(settings.politicsStart || '2027-07-01')}"><div class="hint">留空则从强化阶段开始</div></div>
        </div>
        <div class="grid-2">
          <div class="field"><label for="study-lunch-start">午休开始</label><input type="time" class="input" id="study-lunch-start" value="${WB.escape(settings.lunchStart || '12:00')}"></div>
          <div class="field"><label for="study-lunch-end">午休结束</label><input type="time" class="input" id="study-lunch-end" value="${WB.escape(settings.lunchEnd || '13:30')}"></div>
          <div class="field"><label for="study-dinner-start">晚饭开始</label><input type="time" class="input" id="study-dinner-start" value="${WB.escape(settings.dinnerStart || '18:00')}"></div>
          <div class="field"><label for="study-dinner-end">晚饭结束</label><input type="time" class="input" id="study-dinner-end" value="${WB.escape(settings.dinnerEnd || '19:00')}"></div>
        </div>
        <div class="field">
          <label>各科时长权重（留空则按备考阶段默认比例分配）</label>
          <div class="grid-2">
            ${study.subjects.map(subject => `
              <div class="field" style="margin-bottom:6px"><label for="study-weight-${subject}">${subject}权重</label>
                <input type="number" class="input" id="study-weight-${subject}" min="1" max="100" step="1" placeholder="默认"
                  value="${WB.escape(settings.subjectWeights?.[subject] ?? '')}"></div>`).join('')}
          </div>
        </div>
        <div class="grid-2">
          ${study.subjects.map(subject => `
            <div class="field"><label for="study-target-${subject}">${subject}目标分</label>
              <input type="number" class="input" id="study-target-${subject}" min="0" max="${study.marks[subject]}"
                value="${WB.escape(settings.scoreTargets?.[subject] ?? '')}"></div>`).join('')}
        </div>
      </div>

      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="btn" id="g-replan">✨ 重新规划明日</button>
        <button class="btn btn-primary" id="g-save">保存</button>
      </div>
    `;

    document.getElementById('g-save').onclick = () => this._save();
    document.getElementById('g-replan').onclick = () => WB.engine.ai.planAndPreview(WB.addDays(WB.today(), 1));
  },

  _save() {
    const val = id => document.getElementById(id).value;
    const study = WB.engine.study;
    const numbers = ['study-light', ...study.subjects.map(subject => 'study-target-' + subject), ...study.subjects.map(subject => 'study-weight-' + subject)];
    if (numbers.some(id => !document.getElementById(id).reportValidity())) return;

    const p = WB.state.profile || (WB.state.profile = {});
    p.name = val('g-name').trim() || '同学';
    p.targetSchool = val('g-school').trim();
    p.targetMajor = val('g-major-name').trim();
    p.targetScore = parseInt(val('g-score'), 10) || 0;
    p.subjects = p.subjects || {};
    p.subjects.math = val('g-math');
    p.subjects.english = val('g-english');
    p.subjects.politics = document.getElementById('g-politics').checked;
    p.subjects.major = val('g-major').trim();
    p.dailyMinutes = parseInt(val('g-minutes'), 10) || 180;
    const exam = val('g-exam');
    p.examDate = exam || (new Date().getFullYear() + 2) + '-12-20';
    p.restDay = parseInt(val('g-restday'), 10) || 7;
    p.updatedAt = WB.now();
    const lunchStart = val('study-lunch-start') || '12:00';
    const lunchEnd = val('study-lunch-end') || '13:30';
    const dinnerStart = val('study-dinner-start') || '18:00';
    const dinnerEnd = val('study-dinner-end') || '19:00';
    if (lunchStart >= lunchEnd) return WB.toast('午休结束时间需晚于开始时间', true);
    if (dinnerStart >= dinnerEnd) return WB.toast('晚饭结束时间需晚于开始时间', true);
    study.data().settings = {
      startDate: val('study-start'), lightMinutes: Number(val('study-light')) || 60,
      dayEnd: val('study-day-end') || '21:00',
      lunchStart, lunchEnd, dinnerStart, dinnerEnd,
      mathBook: val('study-math-book').trim(), majorBook: val('study-major-book').trim(),
      politicsStart: val('study-politics'),
      subjectWeights: Object.fromEntries(study.subjects.map(subject => {
        const w = val('study-weight-' + subject);
        return [subject, w === '' ? '' : Number(w)];
      })),
      scoreTargets: Object.fromEntries(study.subjects.map(subject => {
        const score = val('study-target-' + subject);
        return [subject, score === '' ? '' : Number(score)];
      }))
    };
    WB.markSyncStamp('study');
    WB.updateBrandSub();
    WB.commit();
    WB.toast('已保存，明天的任务会按新目标调整');
  }
};
