// 安全桥接：把主进程能力暴露给渲染层
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  clipboardWrite: (text) => ipcRenderer.invoke('clipboard:write', text),
  storeGet: () => ipcRenderer.invoke('store:get'),
  storeSave: (store) => ipcRenderer.invoke('store:save', store),
  storeLastWarning: () => ipcRenderer.invoke('store:lastWarning'),
  aiChat: (config, messages, format) => ipcRenderer.invoke('ai:chat', { config, messages, format }),
  supabasePull: (config) => ipcRenderer.invoke('supabase:pull', config),
  supabasePush: (config, rows) => ipcRenderer.invoke('supabase:push', { config, rows }),
  supabaseDelete: (config, table, ids) => ipcRenderer.invoke('supabase:delete', { config, table, ids }),
  notify: (title, body) => ipcRenderer.send('notify', { title, body }),
  // OCR：识别图片文字，onProgress 收到 { status, progress }
  ocrRecognize: (imageDataUrl, onProgress) => {
    const handler = (_e, p) => { if (onProgress) onProgress(p); };
    ipcRenderer.removeAllListeners('ocr:progress');
    ipcRenderer.on('ocr:progress', handler);
    return ipcRenderer.invoke('ocr:recognize', imageDataUrl)
      .finally(() => ipcRenderer.removeListener('ocr:progress', handler));
  }
});
