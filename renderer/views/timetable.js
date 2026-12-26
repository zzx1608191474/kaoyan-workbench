// 时间表视图：编辑时间块、添加突发事件、触发重排 + 每周课表编辑
WB.views.timetable = {
  _date: null,

  render() {
    if (!this._date) this._date = WB.today();
    const date = this._date;
    const events = WB.getEvents(date).slice().sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    const typeLabel = { task: '学习', break: '休息', emergency: '突发', class: '课程', other: '其他' };

    const listHTML = events.length
      ? events.map(e => `
        <div class="tl-row type-${WB.escape(e.type || 'task')} ${e.done ? 'done' : ''}">
          <div class="task-check ${e.done ? 'checked' : ''}" data-done="${e.id}" title="标记完成"></div>
          <span class="tl-time">${WB.escape(e.start)} - ${WB.escape(e.end)}</span>
          <span class="tl-title">${WB.escape(e.title)}</span>
          <span class="tag">${typeLabel[e.type] || '其他'}</span>
          <button class="tl-del" data-edit="${e.id}" title="编辑">✎</button>
          <button class="tl-del" data-del="${e.id}" title="删除">✕</button>
        </div>`).join('')
      : '<div class="empty"><div class="big">⏱️</div>这一天还没有时间表<br>点击「＋ 时间块」或「🔄 重排时间表」生成</div>';

    const el = document.getElementById('view-timetable');
    el.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">时间表</div>
          <div class="page-date">安排好每一天；加入突发事件后，可让 AI 重新安排其余时间</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input type="date" class="input" id="tt-date" value="${date}" style="width:150px">
          <button class="btn" id="btn-add-event">＋ 时间块</button>
          <button class="btn" id="btn-add-emergency" style="color:var(--red);border-color:#fecaca">⚡ 突发事件</button>
          <button class="btn btn-primary" id="btn-replan">🔄 重排时间表</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">${date} ${WB.weekdayCN(date)} · 共 ${events.length} 个时间块</div>
        <div class="tl">${listHTML}</div>
      </div>

      <div class="card">
        <div class="card-title">📅 每周固定课程 <span class="hint">时间表会自动避开这些上课时间</span></div>
        ${this._scheduleHTML()}
      </div>
    `;

    this._bind(date);
  },

  _scheduleHTML() {
    const days = [
      { wd: 1, name: '周一' }, { wd: 2, name: '周二' }, { wd: 3, name: '周三' },
      { wd: 4, name: '周四' }, { wd: 5, name: '周五' }, { wd: 6, name: '周六' }, { wd: 7, name: '周日' }
    ];
    return days.map(d => {
      const classes = (WB.state.schedule || []).filter(c => c.weekday === d.wd).sort((a, b) => a.start.localeCompare(b.start));
      const chips = classes.map(c => `
        <div class="class-chip">
          <span class="class-time">${WB.escape(c.start)}-${WB.escape(c.end)}</span>
          <span>${WB.escape(c.name)}</span>
          <button class="task-del" data-cls-del="${c.id}" title="删除" style="color:#c4b5fd">✕</button>
        </div>`).join('');
      return `
        <div class="weekday-row">
          <div class="weekday-label">${d.name}</div>
          <div class="class-list">${chips || '<span class="hint">无课</span>'}</div>
          <button class="btn btn-ghost btn-sm" data-cls-add="${d.wd}">＋</button>
        </div>`;
    }).join('');
  },

  _bind(date) {
    const el = document.getElementById('view-timetable');

    const dateInput = document.getElementById('tt-date');
    if (dateInput) dateInput.onchange = () => { this._date = dateInput.value; this.render(); };

    document.getElementById('btn-add-event').onclick = () => this._eventForm(date, null);
    document.getElementById('btn-add-emergency').onclick = () => this._eventForm(date, { type: 'emergency' });
    document.getElementById('btn-replan').onclick = () => WB.engine.ai.planTimetableAndPreview(date);

    el.querySelectorAll('[data-done]').forEach(chk => {
      chk.onclick = () => {
        const e = WB.state.events.find(x => x.id === chk.dataset.done);
        if (!e) return;
        e.done = !e.done;
        e.updatedAt = WB.now();
        WB.syncTaskEventDone('event', e);
        WB.commit();
      };
    });

    el.querySelectorAll('[data-edit]').forEach(btn => {
      btn.onclick = () => {
        const e = WB.state.events.find(x => x.id === btn.dataset.edit);
        if (e) this._eventForm(date, e);
      };
    });

    el.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        WB.trackDeletedEvent(btn.dataset.del);
        WB.state.events = WB.state.events.filter(x => x.id !== btn.dataset.del);
        WB.commit();
      };
    });

    el.querySelectorAll('[data-cls-del]').forEach(btn => {
      btn.onclick = () => {
        WB.trackDeletedSchedule(btn.dataset.clsDel);
        WB.state.schedule = WB.state.schedule.filter(c => c.id !== btn.dataset.clsDel);
        WB.commit();
      };
    });
    el.querySelectorAll('[data-cls-add]').forEach(btn => {
      btn.onclick = () => this._classForm(parseInt(btn.dataset.clsAdd, 10));
    });
  },

  _eventForm(date, existing) {
    const isEdit = !!(existing && existing.id);
    const e = existing || { start: '09:00', end: '10:00', title: '', type: 'task' };
    WB.openModal(`
      <h2>${isEdit ? '编辑' : '添加'}时间块 · ${date}</h2>
      <div class="sub">${e.type === 'emergency' ? '突发事件会优先保留，可触发 AI 重排其余安排' : '填写时间块信息'}</div>
      <div class="grid-2">
        <div class="field"><label>开始时间</label><input type="time" class="input" id="ev-start" value="${WB.escape(e.start || '09:00')}"></div>
        <div class="field"><label>结束时间</label><input type="time" class="input" id="ev-end" value="${WB.escape(e.end || '10:00')}"></div>
      </div>
      <div class="hint conflict-warn" id="ev-conflict" hidden></div>
      <div class="field"><label>标题</label><input type="text" class="input" id="ev-title" value="${WB.escape(e.title || '')}" placeholder="例如：数学基础课"></div>
      <div class="field"><label>类型</label>
        <select class="select" id="ev-type">
          ${['task', 'break', 'emergency', 'other'].map(t => `<option value="${t}" ${e.type === t ? 'selected' : ''}>${{ task: '学习', break: '休息', emergency: '突发事件', other: '其他' }[t]}</option>`).join('')}
        </select>
      </div>
      <div class="modal-actions">
        <button class="btn" id="ev-cancel">取消</button>
        <button class="btn btn-primary" id="ev-save">保存</button>
      </div>
    `);

    const findConflicts = (start, end) => {
      if (!start || !end || start >= end) return [];
      const dayEvents = WB.getEvents(date).filter(ev => !isEdit || ev.id !== existing.id);
      const list = dayEvents.filter(ev => start < ev.end && ev.start < end)
        .map(ev => `${ev.start}-${ev.end} ${ev.title}`);
      for (const c of WB.classesFor(date)) {
        if (start < c.end && c.start < end && !dayEvents.some(ev => ev.start === c.start && ev.end === c.end)) {
          list.push(`${c.start}-${c.end} ${c.name || '课程'}`);
        }
      }
      return list;
    };
    const updateConflict = () => {
      const box = document.getElementById('ev-conflict');
      const conflicts = findConflicts(document.getElementById('ev-start').value, document.getElementById('ev-end').value);
      if (conflicts.length) {
        box.textContent = '⚠️ 与现有安排时间重叠：' + conflicts.slice(0, 3).join('、') + (conflicts.length > 3 ? ` 等 ${conflicts.length} 项` : '');
        box.hidden = false;
      } else {
        box.hidden = true;
      }
      return conflicts;
    };
    document.getElementById('ev-start').oninput = updateConflict;
    document.getElementById('ev-end').oninput = updateConflict;
    updateConflict();

    document.getElementById('ev-cancel').onclick = WB.closeModal;
    document.getElementById('ev-save').onclick = () => {
      const start = document.getElementById('ev-start').value;
      const end = document.getElementById('ev-end').value;
      const title = document.getElementById('ev-title').value.trim();
      const type = document.getElementById('ev-type').value;
      if (!title) { WB.toast('请填写标题', true); return; }
      if (!start || !end) { WB.toast('请填写时间', true); return; }
      if (start >= end) { WB.toast('结束时间需晚于开始时间', true); return; }
      const conflicts = findConflicts(start, end);
      if (conflicts.length && !confirm(`与以下安排时间重叠：\n${conflicts.join('\n')}\n\n仍要保存吗？`)) {
        return;
      }

      const now = WB.now();
      if (isEdit) {
        Object.assign(existing, { start, end, title, type, updatedAt: now });
      } else {
        WB.state.events.push({ id: WB.uid(), date, start, end, title, type, color: null, done: false, updatedAt: now });
      }
      WB.commit();
      WB.closeModal();
      if (type === 'emergency') WB.toast('已添加突发事件，可点击「重排时间表」让 AI 重新安排');
    };
  },

  _classForm(weekday) {
    const names = { 1: '周一', 2: '周二', 3: '周三', 4: '周四', 5: '周五', 6: '周六', 7: '周日' };
    WB.openModal(`
      <h2>添加课程 · ${names[weekday]}</h2>
      <div class="sub">时间表会自动避开上课时间</div>
      <div class="field"><label>课程名称</label><input type="text" class="input" id="cls-name" placeholder="例如：高等数学"></div>
      <div class="grid-2">
        <div class="field"><label>开始时间</label><input type="time" class="input" id="cls-start" value="08:00"></div>
        <div class="field"><label>结束时间</label><input type="time" class="input" id="cls-end" value="09:40"></div>
      </div>
      <div class="modal-actions">
        <button class="btn" id="cls-cancel">取消</button>
        <button class="btn btn-primary" id="cls-save">添加</button>
      </div>
    `);
    document.getElementById('cls-cancel').onclick = WB.closeModal;
    document.getElementById('cls-save').onclick = () => {
      const name = document.getElementById('cls-name').value.trim();
      const start = document.getElementById('cls-start').value;
      const end = document.getElementById('cls-end').value;
      if (!name) { WB.toast('请填写课程名称', true); return; }
      if (start >= end) { WB.toast('结束时间需晚于开始时间', true); return; }
      WB.state.schedule.push({ id: WB.uid(), weekday, start, end, name, updatedAt: WB.now() });
      WB.commit();
      WB.closeModal();
      WB.toast('已添加课程，时间表会自动避开');
    };
  }
};
