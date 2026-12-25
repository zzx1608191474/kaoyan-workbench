// 周回顾 + 历史总结 + 近 14 天完成率
WB.views.review = {
  render() {
    const el = document.getElementById('view-review');
    const logs = (WB.state.dayLogs || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const days = this._lastDays(14);
    const currentWeek = WB.engine.study.weekStart(WB.today());
    const week = WB.engine.study.weekly(currentWeek);
    const scheduledMinutes = week.done.reduce((sum, task) => sum + (task.estMin || 0), 0);
    const actualMinutes = week.tasks.reduce((sum, task) => sum + (task.actualMin || 0), 0);

    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">📈 回顾</div>
          <div class="page-date">查看本周任务、卡点和下一周学习时长</div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">${week.start} 至 ${week.through} · 本周回顾</div>
        ${week.rate === null ? '<div class="empty">本周还没有安排任务。</div>' : `
          <div class="grid-2">
            <div><span class="hint">完成任务</span><p>${week.done.length} / ${week.tasks.length} · ${week.rate}%</p></div>
            <div><span class="hint">已完成任务的预计时长</span><p>${scheduledMinutes} 分钟${actualMinutes > 0 ? `（已记录实耗 ${actualMinutes} 分钟）` : ''}</p></div>
            <div><span class="hint">卡点最多的知识</span><p>${week.weak.slice(0, 3).map(point => WB.escape(point.topic) + ' · ' + point.count + ' 天').join('、') || '尚无记录'}</p></div>
            <div><span class="hint">完成章节</span><p>${WB.engine.study.subjects.map(subject => ({subject, count: WB.engine.study.progress(subject, week.through).filter(unit => unit.doneOn >= week.start).length})).filter(item => item.count).map(item => item.subject + ' ' + item.count).join('、') || '本周尚无新完成章节'}</p></div>
          </div>`}
        <div class="form-row">
          <label for="review-next-minutes">下周每日学习时间</label>
          <input type="number" class="input" id="review-next-minutes" min="60" max="600" step="15" value="${week.minutes}">
          <button class="btn btn-primary" id="review-save-week">保存安排</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">📈 近 14 天完成率</div>
        ${this._trendChart(days)}
      </div>

      <div class="card">
        <div class="card-title">📒 每日总结 <span class="hint">共 ${logs.length} 条</span></div>
        ${logs.length ? logs.map(l => `
          <div class="log-item">
            <div class="log-head">
              <span>${l.date} ${WB.weekdayCN(l.date)}</span>
              <span class="log-stars">${l.rating ? '★'.repeat(l.rating) : '—'} · 完成率 ${l.stats && l.stats.rate != null ? l.stats.rate : (l.stats && l.stats.total ? Math.round(l.stats.done / l.stats.total * 100) : 0)}%</span>
            </div>
            <div class="log-summary">${WB.escape(l.summary || '（未写总结）')}</div>
          </div>`).join('')
        : '<div class="empty"><div class="big">📒</div>还没有总结<br>每天在「今日」页写几句复盘吧</div>'}
      </div>
    `;

    const save = document.getElementById('review-save-week');
    if (save) save.onclick = () => {
      const input = document.getElementById('review-next-minutes');
      if (!input.reportValidity()) return;
      const study = WB.engine.study.data();
      const budgets = study.weekBudgets || (study.weekBudgets = {});
      budgets[week.next] = input.valueAsNumber;
      WB.markSyncStamp('study');
      WB.commit();
      WB.toast('已保存下周每日学习时长');
    };
  },

  _lastDays(n) {
    const arr = [];
    for (let i = n - 1; i >= 0; i--) arr.push(WB.addDays(WB.today(), -i));
    return arr;
  },

  _trendChart(days) {
    const cols = days.map(d => {
      const r = WB.completion(d);
      const label = d.slice(5);
      const has = WB.getActiveTasks(d).length > 0;
      const rest = WB.isRestDay(d);
      const barCls = !has ? (rest ? 'rest' : 'empty') : '';
      const valText = has ? r + '%' : (rest ? '休' : '—');
      return `
        <div class="trend-col" title="${d} ${WB.weekdayCN(d)}${has ? ' · 完成率 ' + r + '%' : (rest ? ' · 休息日' : ' · 无任务')}">
          <span class="trend-val">${valText}</span>
          <div class="trend-bar ${barCls}" style="height:${has ? Math.max(4, r) : 6}%"></div>
          <span class="trend-label">${label}</span>
        </div>`;
    }).join('');
    return `<div class="trend">${cols}</div>`;
  }
};
