// 拍照识别：教材页 → AI 出题加入今日任务；试卷 → 分析薄弱项 + 后续路线
WB.views.photo = (function () {
  // 模块级临时状态（切换视图/重新渲染后不丢失已拍内容）
  const S = {
    mode: 'questions',      // 'questions' 教材页出题 | 'exam' 试卷分析
    image: null,            // 图片 dataURL
    text: '',               // OCR 结果（可编辑）
    subject: '数学',
    result: null,           // 最近一次推荐/分析结果
    ocrBusy: false,
    ocrStatus: '',
    ocrProgress: 0
  };
  let _stream = null;

  function subjectList() {
    const sub = (WB.state.profile && WB.state.profile.subjects) || {};
    const list = [];
    if (sub.math && sub.math !== '不考') list.push({ v: '数学', label: '数学' });
    list.push({ v: '英语', label: '英语' });
    if (sub.politics) list.push({ v: '政治', label: '政治' });
    if (sub.major) list.push({ v: '专业课', label: '专业课（' + sub.major + '）' });
    if (!list.length) list.push({ v: '数学', label: '数学' }, { v: '英语', label: '英语' });
    return list;
  }

  function stopCamera() {
    if (_stream) { _stream.getTracks().forEach(t => t.stop()); _stream = null; }
  }

  async function startCamera() {
    stopCamera();
    try {
      _stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      const video = document.getElementById('photo-video');
      video.srcObject = _stream;
      await video.play();
      video.hidden = false;
      document.getElementById('photo-capture').hidden = false;
      document.getElementById('photo-img').hidden = true;
      document.getElementById('photo-empty').hidden = true;
    } catch (err) {
      WB.toast('无法打开摄像头（' + (err && err.message || '无设备或未授权') + '），可用下方「上传图片」代替', true);
    }
  }

  function capture() {
    const video = document.getElementById('photo-video');
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    setImage(canvas.toDataURL('image/jpeg', 0.9));
    stopCamera();
    video.hidden = true;
    video.srcObject = null;
  }

  function shrinkImage(dataUrl, maxEdge = 1800) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h || Math.max(w, h) <= maxEdge) { resolve(dataUrl); return; }
        const ratio = maxEdge / Math.max(w, h);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  async function setImage(dataUrl) {
    const processed = await shrinkImage(dataUrl);
    S.image = processed;
    const img = document.getElementById('photo-img');
    if (img) { img.src = processed; img.hidden = false; }
    const empty = document.getElementById('photo-empty');
    if (empty) empty.hidden = true;
    const cap = document.getElementById('photo-capture');
    if (cap) cap.hidden = true;
    const v = document.getElementById('photo-video');
    if (v) v.hidden = true;
  }

  function onFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { stopCamera(); setImage(reader.result); };
    reader.readAsDataURL(file);
  }

  async function runOCR() {
    if (!S.image) { WB.toast('请先拍照或上传图片', true); return; }
    if (S.ocrBusy) return;
    S.ocrBusy = true;
    S.ocrStatus = '准备识别…';
    S.ocrProgress = 0;
    paintProgress();
    try {
      S.text = await window.api.ocrRecognize(S.image, (p) => {
        S.ocrStatus = p.status || S.ocrStatus;
        S.ocrProgress = Math.round((p.progress || 0) * 100);
        paintProgress();
      });
      S.ocrStatus = S.text ? '识别完成' : '未识别到文字，可手动输入';
      S.ocrProgress = S.text ? 100 : 0;
      document.getElementById('photo-text').value = S.text;
    } catch (err) {
      WB.toast('识别失败：' + (err && err.message || err), true);
      S.ocrStatus = '识别失败';
      S.ocrProgress = 0;
    }
    S.ocrBusy = false;
    paintProgress();
  }

  function paintProgress() {
    const bar = document.getElementById('photo-ocr-progress');
    const label = document.getElementById('photo-ocr-label');
    if (bar) {
      bar.hidden = !S.ocrBusy && !S.ocrStatus;
      const fill = document.getElementById('photo-ocr-fill');
      if (fill) fill.style.width = (S.ocrProgress || 0) + '%';
    }
    if (label) label.textContent = S.ocrStatus;
  }

  async function recommend() {
    const text = document.getElementById('photo-text').value.trim();
    const subject = document.getElementById('photo-subject').value;
    if (!text) { WB.toast('请先识别或输入这一页的文字', true); return; }
    const btn = document.getElementById('photo-run');
    btn.disabled = true;
    btn.textContent = 'AI 思考中…';
    try {
      S.result = await WB.engine.ai.recommendQuestions(text, subject);
    } catch (err) {
      WB.toast('AI 出题失败：' + (err && err.message || err), true);
      S.result = null;
    }
    btn.disabled = false;
    btn.textContent = '🤖 AI 出题';
    WB.refresh();
  }

  async function analyze() {
    const text = document.getElementById('photo-text').value.trim();
    const subject = document.getElementById('photo-subject').value;
    if (!text) { WB.toast('请先识别或输入试卷文字', true); return; }
    const btn = document.getElementById('photo-run');
    btn.disabled = true;
    btn.textContent = 'AI 分析中…';
    try {
      S.result = await WB.engine.ai.analyzeExam(text, subject);
    } catch (err) {
      WB.toast('AI 分析失败：' + (err && err.message || err), true);
      S.result = null;
    }
    btn.disabled = false;
    btn.textContent = '🧠 AI 分析';
    WB.refresh();
  }

  function addToToday() {
    const r = S.result;
    if (!r || !r.questions || !r.questions.length) return;
    const today = WB.today();
    const st = WB.state;
    const added = r.questions.map(q => ({
      id: WB.uid(), date: today, title: q.title, category: q.category || r.subject || '其他',
      priority: 2, coreId: null, estMin: q.estMin || 15, qType: q.qType || '练习题',
      difficulty: 'easy', done: false, dropped: false, order: 600, updatedAt: WB.now()
    }));
    st.tasks = st.tasks.concat(added);
    WB.commit();
    WB.toast('已把 ' + added.length + ' 道题加入今日任务 🎉');
    S.result = null;   // 清空结果，方便继续拍下一页
    WB.refresh();
  }

  function saveWeakPoints() {
    const r = S.result;
    if (!r || !r.weakPoints || !r.weakPoints.length) return;
    const p = WB.state.profile || (WB.state.profile = {});
    const cur = p.weakPoints || [];
    p.weakPoints = [...new Set(cur.concat(r.weakPoints))];
    p.updatedAt = WB.now();
    const syncToday = document.getElementById('photo-weak-today');
    const alsoWeak = syncToday ? syncToday.checked : true;
    if (alsoWeak) {
      const today = WB.today();
      const study = WB.engine.study.data();
      const weakByDate = study.weakByDate || (study.weakByDate = {});
      const prefix = WB.engine.study.subjects.includes(r.subject) ? r.subject + '：' : '';
      const tagged = r.weakPoints.map(w => /^(数学|英语|政治|专业课)：/.test(w) ? w : prefix + w);
      weakByDate[today] = [...new Set((weakByDate[today] || []).concat(tagged))];
      WB.markSyncStamp('study');
    }
    WB.commit();
    WB.toast(alsoWeak ? '已保存到「资料」并记入今日卡点' : '薄弱项已保存到「👤 资料」');
    WB.refresh();
  }

  function resultHTML() {
    const r = S.result;
    if (!r) return '';
    const srcTag = r.source === 'ai' ? '<span class="tag qtype">🤖 AI</span>' : '<span class="tag">规则</span>';
    if (r.questions) {
      const rows = r.questions.map((q, i) => `
        <div class="diff-row add"><span class="op">${i + 1}</span>
          <span><b>${WB.escape(q.title)}</b>
            <span style="display:block;font-size:12px;color:var(--muted)">📝 ${WB.escape(q.qType || '练习题')} · ${q.estMin || 15} 分钟 · ${WB.escape(q.category || '')}</span>
          </span>
        </div>`).join('');
      return `
        <div class="card">
          <div class="card-title">📋 推荐题目 ${srcTag} <span class="hint">${WB.escape(r.rationale || '')}</span></div>
          <div class="diff-list">${rows}</div>
          <div style="margin-top:12px"><button class="btn btn-primary" id="photo-add">➕ 加入当日任务</button>
            <span class="hint" style="margin-left:10px">可继续拍下一页，反复累加</span></div>
        </div>`;
    }
    if (r.weakPoints) {
      const weak = r.weakPoints.map(w => `<div class="diff-row del"><span class="op">薄弱</span><span>${WB.escape(w)}</span></div>`).join('');
      const roadmap = (r.roadmap || []).map((x, i) => `<li>${WB.escape(x)}</li>`).join('');
      return `
        <div class="card">
          <div class="card-title">🔍 薄弱项 ${srcTag}</div>
          <div class="diff-list">${weak}</div>
        </div>
        <div class="card">
          <div class="card-title">🧠 试卷分析</div>
          <div class="u-expect">${WB.escape(r.analysis || '')}</div>
        </div>
        <div class="card">
          <div class="card-title">🗺️ 后续复习路线</div>
          <ol class="step-list">${roadmap}</ol>
          <label class="photo-sync-weak"><input type="checkbox" id="photo-weak-today" checked> 同时记入今日卡点（参与周复盘与加练推荐）</label>
          <div style="margin-top:10px"><button class="btn btn-primary" id="photo-save-weak">💾 保存薄弱项到资料</button></div>
        </div>`;
    }
    return '';
  }

  function render() {
    const subjects = subjectList();
    const img = document.getElementById('view-photo');
    img.innerHTML = `
      <div class="page-head">
        <div>
          <div class="page-title">📷 拍照识别</div>
          <div class="page-date">拍教材某页让 AI 出题、拍试卷让 AI 分析薄弱项，把题直接累加进今日任务</div>
        </div>
      </div>

      <div class="card">
        <div class="mode-switch" style="display:flex;gap:8px;margin-bottom:12px">
          <button class="btn ${S.mode === 'questions' ? 'btn-primary' : ''}" data-mode="questions">📖 教材页出题</button>
          <button class="btn ${S.mode === 'exam' ? 'btn-primary' : ''}" data-mode="exam">📝 试卷分析</button>
        </div>

        <div class="photo-box" id="photo-box">
          <div class="empty" id="photo-empty">
            <div class="big">📸</div>
            <div>拍下教材某一页，或上传图片</div>
          </div>
          <video id="photo-video" autoplay playsinline muted hidden></video>
          <img id="photo-img" alt="已拍图片" hidden />
        </div>
        <div class="modal-actions" style="justify-content:flex-start">
          <button class="btn" id="photo-open-cam">📷 打开摄像头</button>
          <button class="btn" id="photo-capture" hidden>🔘 拍照</button>
          <label class="btn" style="cursor:pointer">📁 上传图片<input type="file" id="photo-file" accept="image/*" hidden></label>
        </div>
      </div>

      <div class="card">
        <div class="card-title">📄 识别出的文字 <span class="hint">可手动修改，识别错字不影响出题</span></div>
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">
          <span style="color:var(--muted);font-size:12px">科目：</span>
          <select class="select" id="photo-subject" style="width:180px">
            ${subjects.map(s => `<option value="${s.v}" ${s.v === S.subject ? 'selected' : ''}>${WB.escape(s.label)}</option>`).join('')}
          </select>
          <button class="btn" id="photo-ocr">🔎 识别文字</button>
          <span class="hint" id="photo-ocr-label"></span>
        </div>
        <div class="progress-wrap" id="photo-ocr-progress" hidden>
          <div class="progress-bar"><div class="progress-fill" id="photo-ocr-fill" style="width:0%"></div></div>
        </div>
        <textarea class="textarea" id="photo-text" rows="5" placeholder="识别结果会显示在这里，也可以直接粘贴这一页的文字">${WB.escape(S.text)}</textarea>
        <div style="display:flex;justify-content:flex-end;margin-top:12px">
          <button class="btn btn-primary" id="photo-run">${S.mode === 'questions' ? '🤖 AI 出题' : '🧠 AI 分析'}</button>
        </div>
      </div>

      ${resultHTML()}
    `;

    document.getElementById('photo-subject').value = S.subject;
    if (S.image) { const im = document.getElementById('photo-img'); im.src = S.image; im.hidden = false; document.getElementById('photo-empty').hidden = true; }
    document.getElementById('photo-open-cam').onclick = startCamera;
    document.getElementById('photo-capture').onclick = capture;
    document.getElementById('photo-file').onchange = onFile;
    document.getElementById('photo-ocr').onclick = runOCR;
    document.getElementById('photo-text').oninput = (e) => { S.text = e.target.value; };
    document.getElementById('photo-subject').onchange = (e) => { S.subject = e.target.value; };
    document.getElementById('photo-run').onclick = S.mode === 'questions' ? recommend : analyze;
    img.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { S.mode = b.dataset.mode; WB.refresh(); });
    const addBtn = document.getElementById('photo-add');
    if (addBtn) addBtn.onclick = addToToday;
    const saveBtn = document.getElementById('photo-save-weak');
    if (saveBtn) saveBtn.onclick = saveWeakPoints;
    paintProgress();
  }

  return { render, stop: stopCamera };
})();
