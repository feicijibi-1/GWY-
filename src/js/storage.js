/* =====================================================================
 * storage.js — 离线双引擎存储（localStorage + IndexedDB 图片库）
 * 含 Canvas 客户端压缩、JSON 导入导出与严格 schema 校验
 * ===================================================================== */
(function (global) {
  const Antu = (global.AntuGWY = global.AntuGWY || {});
  const STATE_KEY = 'antugwy_state_v1';
  const IDB_NAME = 'antugwy_media_v1';
  const IDB_STORE = 'images';

  // 内存兜底（当极端 file:// 环境禁用 IndexedDB 时）
  const memImages = new Map();
  let dbPromise = null;

  function openMediaDB() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function saveImage(id, dataUrl) {
    memImages.set(id, dataUrl);
    const db = await openMediaDB();
    if (!db) {
      try {
        if (dataUrl.length < 350000) {
          localStorage.setItem('antugwy_img_' + id, dataUrl);
        }
      } catch (_) {}
      return id;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(dataUrl, id);
        tx.oncomplete = () => resolve(id);
        tx.onerror = () => resolve(id);
      } catch (_) {
        resolve(id);
      }
    });
  }

  async function getImage(id) {
    if (!id) return null;
    if (memImages.has(id)) return memImages.get(id);
    const db = await openMediaDB();
    if (!db) {
      try {
        return localStorage.getItem('antugwy_img_' + id);
      } catch (_) {
        return null;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(id);
        req.onsuccess = () => {
          if (req.result) memImages.set(id, req.result);
          resolve(req.result || null);
        };
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function deleteImage(id) {
    if (!id) return;
    memImages.delete(id);
    const db = await openMediaDB();
    if (!db) {
      try { localStorage.removeItem('antugwy_img_' + id); } catch (_) {}
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async function getAllImages() {
    const out = {};
    const db = await openMediaDB();
    if (!db) {
      memImages.forEach((v, k) => { out[k] = v; });
      return out;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            out[cursor.key] = cursor.value;
            cursor.continue();
          } else {
            resolve(out);
          }
        };
        req.onerror = () => resolve(out);
      } catch (_) {
        resolve(out);
      }
    });
  }

  async function clearAllImages() {
    memImages.clear();
    const db = await openMediaDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  function compressImageFile(file, maxWidth = 1200, quality = 0.78) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('解析图片失败'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxWidth) {
            h = Math.round((h * maxWidth) / w);
            w = maxWidth;
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return validateState(parsed) ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function saveState(state) {
    try {
      state.meta = state.meta || {};
      state.meta.updatedAt = new Date().toISOString();
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      if (Antu.toast) Antu.toast('本地存储空间不足，请先导出备份并清理冗余数据', 'error');
      return false;
    }
  }

  function validateState(obj) {
    if (!obj || typeof obj !== 'object') return false;
    const reqArrays = ['todos', 'exams', 'studyLogs', 'courses', 'mockPapers', 'dailyDrills', 'mistakes', 'shenlunPractices'];
    for (const k of reqArrays) {
      if (!Array.isArray(obj[k])) return false;
    }
    return true;
  }

  async function exportBackup(state, includeImages) {
    const payload = {
      app: 'AntuGWY',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      state,
      images: includeImages ? await getAllImages() : undefined
    };
    return JSON.stringify(payload, null, 2);
  }

  async function importBackup(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (_) {
      throw new Error('备份文件不是有效的 JSON 格式');
    }
    const candidateState = parsed && parsed.state ? parsed.state : parsed;
    if (!validateState(candidateState)) {
      throw new Error('备份数据结构校验未通过，请确认这是岸途导出的 JSON 备份');
    }
    if (parsed && parsed.images && typeof parsed.images === 'object') {
      const entries = Object.entries(parsed.images);
      for (const [id, dataUrl] of entries) {
        if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
          await saveImage(id, dataUrl);
        }
      }
    }
    saveState(candidateState);
    return candidateState;
  }

  function downloadFile(filename, content, mime = 'application/json;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  Antu.Storage = {
    STATE_KEY,
    saveImage,
    getImage,
    deleteImage,
    getAllImages,
    clearAllImages,
    compressImageFile,
    loadState,
    saveState,
    validateState,
    exportBackup,
    importBackup,
    downloadFile
  };
})(window);
