// 回顾视图：历史总结 + 完成率趋势
WB.views.review = {
  render() {
    const el = document.getElementById('view-review');
    const logs = (WB.state.dayLogs || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const days = this._lastDays(14);

    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">回顾</div>
          <div class="page-date">看看这段时间的努力与进步</div>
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
      return `
        <div class="trend-col">
          <span class="trend-val">${has ? r + '%' : ''}</span>
          <div class="trend-bar" style="height:${Math.max(3, r)}%"></div>
          <span class="trend-label">${label}</span>
        </div>`;
    }).join('');
    return `<div class="trend">${cols}</div>`;
  }
};
