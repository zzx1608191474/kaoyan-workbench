// 长期路线视图：基础 → 强化 → 冲刺 三阶段，各科轨道点开看
WB.views.roadmap = {
  render() {
    const el = document.getElementById('view-roadmap');
    const phases = WB.engine.roadmap || [];
    const cur = WB.engine.tasks.phaseFor(WB.today());
    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">📅 长期备考路线</div>
          <div class="page-date">你现在处于「${cur}阶段」，按下面路线一步步推进，别跳步、别焦虑</div>
        </div>
        ${WB.examTrackBarHTML()}
      </div>
      ${this._chaptersHTML()}
      ${phases.map(p => this._phaseHTML(p, cur)).join('')}
      <div class="tip-bar">💡 <span>路线是「下限」不是「上限」：每个阶段把对应单元做扎实即可，不用追求一步到位。</span></div>
    `;
    WB.bindExamTrackBar(el, () => this.render());
    el.querySelectorAll('[data-chapter-check]').forEach(check => {
      check.onchange = () => {
        const data = WB.engine.study.data();
        const checks = data.chapterChecks || (data.chapterChecks = {});
        checks[check.dataset.chapterCheck] = { done: check.checked, date: WB.today(), updatedAt: WB.now() };
        WB.markSyncStamp('study');
        WB.save(true);
        const section = check.closest('details');
        const open = section.open;
        const subject = section.dataset.chapterSubject;
        this.render();
        el.querySelector('[data-chapter-subject="' + subject + '"]').open = open;
      };
    });
  },

  _chaptersHTML() {
    const study = WB.engine.study;
    const phase = WB.engine.tasks.phaseFor(WB.today());
    const rows = study.subjects.filter(s => s !== '英语').map(subject => ({ subject, units: study.progress(subject) })).filter(row => row.units.length);
    const engName = (WB.state.profile?.subjects?.english) || '英语一';
    const engFocus = phase === '基础' ? '每日背单词 + 长难句拆解（不硬排完整作文）'
      : phase === '强化' ? '每日背单词 + 真题阅读精读 + 翻译/新题型'
      : '限时套卷/阅读 + 作文模板默写 + 词汇维持';
    const paceList = study.paceFor(WB.today());
    const paceHTML = paceList.length
      ? `<div class="pace-grid">${paceList.map(p => {
          const cls = p.status === '已完成' ? 'ok' : p.status === '节奏正常' ? 'ok' : 'no';
          return `<div class="pace-item">
            <div class="pace-top"><strong>${WB.escape(p.subject)}</strong><span class="badge ${cls}">${WB.escape(p.status)}</span></div>
            <div class="hint">${p.done}/${p.total} 单元 · 剩 ${p.remaining}</div>
            <div class="hint">建议 ${p.perWeek}/周 · 近期 ${p.recentPace}/周</div>
          </div>`;
        }).join('')}</div>`
      : '';
    return `<div class="card">
      <div class="card-title">章节进度</div>
      <p class="hint">章节按「看课/教材 → 例题/手推 → 刷题/课后题 → 错题/收尾」推进，仅完成收尾步骤或手动勾选才会标记本单元已完成。</p>
      ${paceHTML}
      <div class="rolling-track-box">
        <strong>${WB.escape(engName)} · 持续滚动科目</strong>
        <span class="hint">当前${phase}阶段：${engFocus}</span>
      </div>
      ${rows.map(({ subject, units }) => {
        const done = units.filter(unit => unit.doneOn).length;
        const next = units.find(unit => !unit.doneOn);
        const content = subject === '数学' ? this._mathGroupsHTML(units) : this._chapterUnitsHTML(units);
        return `<details class="cur-unit" data-chapter-subject="${subject}">
          <summary><span class="u-name">${subject} · ${done}/${units.length} · ${next ? '下一单元：' + WB.escape(next.title) + '（' + WB.escape(study.stageLabels[next.stage] || '') + '）' : '本轮完成'}</span></summary>
          <div class="u-body">${content}</div>
        </details>`;
      }).join('')}
    </div>`;
  },

  _chapterUnitsHTML(units) {
    const stageLabels = WB.engine.study.stageLabels;
    return units.map(unit => `
            <label class="chapter-check">
              <input type="checkbox" data-chapter-check="${unit.id}" ${unit.doneOn ? 'checked' : ''}>
              <span class="chapter-detail">
                <strong>${WB.escape(unit.title)}</strong>
                ${unit.doneOn ? `<span class="hint">${unit.doneOn}</span>` : `<span class="tag">${WB.escape(stageLabels[unit.stage] || '看课/教材')}</span>`}
                ${unit.stageNote ? `<span class="hint">备注：${WB.escape(unit.stageNote)}</span>` : ''}
                <span class="chapter-scope">考纲范围：${WB.escape(unit.scope)}</span>
                <span class="chapter-practice">达标练习：${WB.escape(unit.practice)}</span>
              </span>
            </label>`).join('');
  },

  _mathGroupsHTML(units) {
    const groupIds = {
      '高等数学': new Set(['limits-1', 'limits-2', 'continuity', 'derivative', 'derivative-app', 'integral',
        'definite-integral', 'geometry', 'multiple', 'multiple-geometry', 'double-integral', 'triple-integral',
        'field', 'series', 'ode', 'difference-equations']),
      '线性代数': new Set(['determinants', 'linear', 'vectors', 'linear-equations', 'eigenvalues', 'quadratic-forms']),
      '概率论与数理统计': new Set(['probability', 'joint-random-variables', 'probability-moments',
        'probability-limit-theorems', 'sampling-distributions', 'statistics', 'hypothesis-testing'])
    };

    return Object.entries(groupIds).map(([title, ids]) => {
      const group = units.filter(unit => ids.has(unit.id));
      if (!group.length) return '';
      const done = group.filter(unit => unit.doneOn).length;
      return `<section class="chapter-group">
        <h4 class="chapter-group-title">${title} · ${done}/${group.length}</h4>
        ${this._chapterUnitsHTML(group)}
      </section>`;
    }).join('');
  },

  _phaseHTML(phase, current) {
    const isCurrent = phase.id === current;
    return `
      <div class="cur-phase cur-${WB.escape(phase.color)}">
        <div class="cur-phase-head">
          <span>${WB.escape(phase.title)}${isCurrent ? ' · 当前' : ''}</span>
          <span class="cur-phase-time">${WB.escape(phase.timeRange)}</span>
        </div>
        <div class="cur-phase-desc">${WB.escape(phase.desc)}</div>
        <div class="cur-track">
          <div class="cur-track-title" style="margin-bottom:8px">🎯 阶段目标：<span class="cur-track-min">${WB.escape(phase.goal)}</span></div>
          <div class="cur-units">
            ${(phase.tracks || []).map(tr => `
              <div style="margin-top:6px">
                <div class="cur-track-title">${WB.escape(tr.subject)}</div>
                <div class="cur-units" style="margin-top:6px">
                  ${(tr.units || []).map(u => `
                    <details class="cur-unit">
                      <summary><span class="u-name">${WB.escape(u.title)}</span></summary>
                      <div class="u-body"><div class="u-pass">✅ ${WB.escape(u.detail)}</div></div>
                    </details>`).join('')}
                </div>
              </div>`).join('')}
          </div>
        </div>
      </div>`;
  }
};
