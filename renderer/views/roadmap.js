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
      </div>
      ${phases.map(p => this._phaseHTML(p, cur)).join('')}
      <div class="tip-bar">💡 <span>路线是「下限」不是「上限」：每个阶段把对应单元做扎实即可，不用追求一步到位。</span></div>
    `;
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
