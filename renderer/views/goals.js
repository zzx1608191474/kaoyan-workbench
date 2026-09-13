// 目标视图：目标院校/专业/分数 + 报考科目 + 学习节奏（保存即按它自动调整每天任务）
WB.views.goals = {
  render() {
    const p = WB.state.profile || {};
    const sub = p.subjects || {};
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
    WB.commit();
    WB.toast('已保存，明天的任务会按新目标调整');
  }
};
