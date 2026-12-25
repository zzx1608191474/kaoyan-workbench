// 个人资料：随时改当前分数 / 薄弱项，并让 AI 重新调整每日任务
WB.views.profile = {
  _subjectRows() {
    const sub = (WB.state.profile && WB.state.profile.subjects) || {};
    const rows = [];
    if (sub.math && sub.math !== '不考') rows.push({ key: '数学', label: '数学（' + sub.math + '）' });
    rows.push({ key: '英语', label: '英语（' + (sub.english || '英语一') + '）' });
    if (sub.politics) rows.push({ key: '政治', label: '政治' });
    if (sub.major) rows.push({ key: '专业课', label: '专业课（' + sub.major + '）' });
    if (!rows.length) rows.push({ key: '数学', label: '数学' }, { key: '英语', label: '英语' });
    return rows;
  },

  render() {
    const p = WB.state.profile || {};
    const scores = p.scores || {};
    const weak = p.weakPoints || [];
    const rows = this._subjectRows();

    const el = document.getElementById('view-profile');
    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">👤 个人资料</div>
          <div class="page-date">随时更新最近一次自测/模拟考的分数，让 AI 据此调整每天的安排</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <span>🎯 当前目标</span>
          ${WB.examTrackBarHTML()}
        </div>
        <div class="profile-goal">
          <div><span class="hint">目标院校</span><div>${WB.escape(p.targetSchool || '未填')}</div></div>
          <div><span class="hint">目标专业</span><div>${WB.escape(p.targetMajor || '未填')}</div></div>
          <div><span class="hint">目标分数</span><div>${p.targetScore || '未填'}</div></div>
          <div><span class="hint">考研日期</span><div>${WB.escape(p.examDate || '未填')}</div></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">📊 最近各科分数 <span class="hint">自测或模拟考都行，填最近的即可</span></div>
        <div class="grid-2">
          ${rows.map(r => `
            <div class="field"><label>${WB.escape(r.label)}</label>
              <input type="number" class="input" id="score-${r.key}" min="0" max="150" step="0.5"
                value="${scores[r.key] != null && scores[r.key] !== '' ? scores[r.key] : ''}" placeholder="如：110">
            </div>`).join('')}
        </div>
        <div class="hint" style="margin-top:4px">政治/英语满分通常 100，数学/专业课 150。填你最近的分数即可，AI 会优先给薄弱科多排时间。</div>
      </div>

      <div class="card">
        <div class="card-title">⚠️ 我的薄弱项 <span class="hint">每行一条，如：极限计算、英语长难句</span></div>
        <textarea class="textarea" id="weak-input" rows="4" placeholder="每行写一个薄弱项，例如：&#10;导数应用不熟&#10;阅读理解定位慢">${WB.escape(weak.join('\n'))}</textarea>
      </div>

      <div class="modal-actions" style="justify-content:flex-end">
        <button class="btn btn-primary" id="profile-save">💾 保存资料</button>
        <button class="btn" id="profile-replan">🤖 AI 重新调整每日任务</button>
      </div>
    `;

    WB.bindExamTrackBar(el, () => this.render());
    document.getElementById('profile-save').onclick = () => this._save();
    document.getElementById('profile-replan').onclick = () => {
      this._save(false);
      const tomorrow = WB.addDays(WB.today(), 1);
      WB.engine.ai.planAndPreview(tomorrow);
    };
  },

  _save(showToast) {
    const p = WB.state.profile || (WB.state.profile = {});
    p.scores = p.scores || {};
    const rows = this._subjectRows();
    rows.forEach(r => {
      const v = document.getElementById('score-' + r.key).value.trim();
      if (v === '') { delete p.scores[r.key]; }
      else { p.scores[r.key] = parseFloat(v); }
    });
    p.weakPoints = document.getElementById('weak-input').value
      .split('\n').map(s => s.trim()).filter(Boolean);
    p.updatedAt = WB.now();
    WB.commit();
    if (showToast !== false) WB.toast('资料已保存');
  }
};
