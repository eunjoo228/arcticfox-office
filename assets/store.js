/* 아틱폭스 오피스 — 데이터 계층
   · 설정이 없으면 브라우저 localStorage 로 즉시 동작
   · Firebase 설정(RTDB 또는 Firestore)을 저장하면 실시간 동기화
   · 외부 AI(메타 뮤즈 등)와 주고받는 JSON 스키마: /office/reservations, /office/memos, /office/tasks (+ customers, settings) */
(function (global) {
  'use strict';

  var LOCAL_KEY = 'af.office.v1';
  var CONFIG_KEY = 'af.office.firebase.v1';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var COLLS = ['reservations', 'customers', 'memos', 'tasks'];

  var state = { reservations: {}, customers: {}, memos: {}, tasks: {}, settings: null };
  var status = {
    mode: 'local',
    connected: false,
    label: '이 브라우저에 저장',
    detail: '',
    error: null,
    lastSync: null,
    backend: null
  };
  var config = null;
  var subs = [];
  var fb = { app: null, mode: null, db: null, root: null, user: null };

  function emit() {
    subs.forEach(function (fn) {
      try { fn(state, status); } catch (e) { console.error(e); }
    });
  }
  function setStatus(patch) {
    Object.keys(patch).forEach(function (k) { status[k] = patch[k]; });
    emit();
  }
  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function nowISO() { return new Date().toISOString(); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ── localStorage ─────────────────────────────────────── */
  function readLocal() {
    var raw = null;
    try { raw = localStorage.getItem(LOCAL_KEY); } catch (e) { raw = null; }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  function writeLocal() {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({
        version: 1,
        updatedAt: nowISO(),
        reservations: state.reservations,
        customers: state.customers,
        memos: state.memos,
        tasks: state.tasks,
        settings: state.settings
      }));
    } catch (e) {
      setStatus({ error: '브라우저 저장 공간이 가득 찼습니다. 예전 데이터를 내보낸 뒤 정리해 주세요.' });
    }
  }
  function loadLocal() {
    var saved = readLocal();
    if (saved) {
      COLLS.forEach(function (c) { if (saved[c] && typeof saved[c] === 'object') state[c] = saved[c]; });
      if (saved.settings) state.settings = saved.settings;
    }
    setStatus({ mode: 'local', connected: true, label: '이 브라우저에 저장', detail: 'localStorage', backend: 'local', error: null });
  }

  /* ── Firebase ─────────────────────────────────────────── */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Firebase 스크립트를 불러오지 못했습니다.')); };
      document.head.appendChild(s);
    });
  }

  function firebaseErrorText(err) {
    var code = (err && (err.code || err.message)) || '';
    if (/permission|PERMISSION_DENIED|denied/i.test(code)) {
      return 'Firebase 권한이 없습니다. 데이터베이스 규칙을 확인하거나 아래에서 로그인해 주세요.';
    }
    if (/auth\/invalid|wrong-password|user-not-found|invalid-credential/i.test(code)) {
      return '로그인 정보가 맞지 않습니다. 이메일과 비밀번호를 확인해 주세요.';
    }
    if (/timeout/i.test(code)) {
      return 'Firebase 서버 응답이 없습니다. databaseURL, 보안 규칙, 네트워크를 확인해 주세요.';
    }
    if (/network|unavailable/i.test(code)) {
      return 'Firebase에 연결하지 못했습니다. databaseURL과 네트워크를 확인해 주세요.';
    }
    return 'Firebase 오류: ' + code;
  }

  async function initFirebase(cfg, creds) {
    var useRTDB = !!(cfg.databaseURL && /firebaseio\.com|firebasedatabase\.app/.test(cfg.databaseURL));
    await loadScript(SDK + 'firebase-app-compat.js');
    await loadScript(SDK + (useRTDB ? 'firebase-database-compat.js' : 'firebase-firestore-compat.js'));
    await loadScript(SDK + 'firebase-auth-compat.js');

    if (!global.firebase.apps.length) {
      fb.app = global.firebase.initializeApp(cfg);
    } else {
      fb.app = global.firebase.app();
    }
    fb.mode = useRTDB ? 'rtdb' : 'firestore';

    if (creds && creds.email && creds.password) {
      await global.firebase.auth().signInWithEmailAndPassword(creds.email, creds.password);
    }
    fb.user = global.firebase.auth().currentUser;

    if (useRTDB) fb.db = global.firebase.database();
    else fb.db = global.firebase.firestore();
    return fb;
  }

  function startFirebaseListeners() {
    var firstLoad = 0;
    var total = COLLS.length + 1;
    var settled = false;

    return new Promise(function (resolve, reject) {
      function ready() {
        firstLoad += 1;
        if (firstLoad >= total && !settled) {
          settled = true;
          setStatus({
            mode: 'firebase', connected: true, backend: fb.mode,
            label: fb.mode === 'rtdb' ? 'Firebase 실시간 동기화' : 'Firestore 실시간 동기화',
            detail: (config.projectId || '') + (fb.user ? ' · 로그인됨' : ''),
            error: null, lastSync: nowISO()
          });
          resolve();
        }
      }
      function fail(err) {
        if (settled) return;
        settled = true;
        setStatus({ mode: 'firebase', connected: false, error: firebaseErrorText(err), label: 'Firebase 연결 오류' });
        reject(err);
      }

      COLLS.forEach(function (coll) {
        if (fb.mode === 'rtdb') {
          fb.db.ref('office/' + coll).on('value', function (snap) {
            state[coll] = snap.val() || {};
            ready();
            emit();
          }, fail);
        } else {
          fb.db.collection('office_' + coll).onSnapshot(function (snap) {
            var out = {};
            snap.forEach(function (doc) { out[doc.id] = Object.assign({ id: doc.id }, doc.data()); });
            state[coll] = out;
            ready();
            emit();
          }, fail);
        }
      });

      if (fb.mode === 'rtdb') {
        fb.db.ref('office/settings').on('value', function (snap) {
          var v = snap.val();
          if (v && v.rules) state.settings = v;
          ready();
          emit();
        }, fail);
      } else {
        fb.db.collection('office_settings').doc('meta').onSnapshot(function (doc) {
          if (doc.exists && doc.data().rules) state.settings = doc.data();
          ready();
          emit();
        }, fail);
      }
    });
  }

  /* collections: Firestore 문서 1건 안에 들어갈 수 있는 형태로 정리 */
  function clean(obj) {
    var out = {};
    Object.keys(obj).forEach(function (k) {
      if (obj[k] !== undefined) out[k] = obj[k];
    });
    return out;
  }

  function writeDoc(coll, id, data) {
    return new Promise(function (resolve, reject) {
      if (fb.db) {
        if (fb.mode === 'rtdb') {
          fb.db.ref('office/' + coll + '/' + id).set(data).then(resolve, function (e) { reject(e); });
        } else {
          fb.db.collection('office_' + coll).doc(id).set(clean(data), { merge: false }).then(resolve, function (e) { reject(e); });
        }
      } else { resolve(); }
    });
  }
  function deleteDoc(coll, id) {
    return new Promise(function (resolve, reject) {
      if (fb.db) {
        if (fb.mode === 'rtdb') {
          fb.db.ref('office/' + coll + '/' + id).remove().then(resolve, function (e) { reject(e); });
        } else {
          fb.db.collection('office_' + coll).doc(id).delete().then(resolve, function (e) { reject(e); });
        }
      } else { resolve(); }
    });
  }
  function writeSettings(obj) {
    return new Promise(function (resolve, reject) {
      if (fb.db) {
        if (fb.mode === 'rtdb') {
          fb.db.ref('office/settings').set(obj).then(resolve, function (e) { reject(e); });
        } else {
          fb.db.collection('office_settings').doc('meta').set(clean(obj)).then(resolve, function (e) { reject(e); });
        }
      } else { resolve(); }
    });
  }

  function reportWriteError(err) {
    setStatus({ error: firebaseErrorText(err) });
  }

  /* ── 공개 API ─────────────────────────────────────────── */
  var Store = {
    on: function (fn) { subs.push(fn); fn(state, status); },
    getState: function () { return state; },
    getStatus: function () { return status; },
    getConfig: function () { return config; },
    getFirebaseUser: function () { return fb.user; },
    uid: uid,
    now: nowISO,

    start: function () {
      config = null;
      try { config = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null'); } catch (e) { config = null; }
      loadLocal();
      if (config && config.apiKey && config.projectId) {
        setStatus({ label: 'Firebase 연결 중…', detail: config.projectId });
        var savedConfig = config;
        initFirebase(config, null).then(function () {
          return new Promise(function (resolve, reject) {
            var timer = setTimeout(function () { reject(new Error('timeout')); }, 9000);
            startFirebaseListeners().then(function () { clearTimeout(timer); resolve(); }, function (e) { clearTimeout(timer); reject(e); });
          });
        }).catch(function (err) {
          console.warn(err);
          if (!err || !err.code) err = new Error('timeout');
          try { if (global.firebase && global.firebase.apps.length) global.firebase.app().delete(); } catch (e) {}
          fb = { app: null, mode: null, db: null, root: null, user: null };
          config = savedConfig;
          loadLocal();
          setStatus({ mode: 'local', connected: true, label: '이 브라우저에 저장', detail: 'localStorage', error: '저장된 Firebase 설정으로 연결하지 못해 이 브라우저 저장소로 표시 중입니다. (' + firebaseErrorText(err) + ')' });
        });
      }
      window.addEventListener('storage', function (e) {
        if (e.key !== LOCAL_KEY || status.mode !== 'local') return;
        var saved = readLocal();
        if (!saved) return;
        COLLS.forEach(function (c) { state[c] = saved[c] || {}; });
        state.settings = saved.settings || null;
        emit();
      });
      return this;
    },

    connect: async function (cfg, creds) {
      setStatus({ label: 'Firebase 연결 중…', detail: cfg.projectId || '', error: null });
      try {
        await initFirebase(cfg, creds);
        config = cfg;
        var listeners = startFirebaseListeners();
        var outcome = await new Promise(function (resolve) {
          var timer = setTimeout(function () { resolve('slow'); }, 9000);
          listeners.then(function () { clearTimeout(timer); resolve('ok'); },
            function () { clearTimeout(timer); resolve('fail'); });
        });
        try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch (e) {}
        if (outcome === 'fail') return false;
        if (outcome === 'slow') {
          setStatus({ mode: 'firebase', connected: false, label: 'Firebase 응답 없음', detail: cfg.projectId || '', error: 'Firebase 서버 응답이 없습니다. databaseURL, 보안 규칙, 네트워크를 확인해 주세요.' });
          return false;
        }
        return true;
      } catch (err) {
        console.warn(err);
        setStatus({ mode: 'local', connected: true, label: '이 브라우저에 저장', detail: 'localStorage', error: firebaseErrorText(err) });
        return false;
      }
    },

    signIn: async function (email, password) {
      if (!global.firebase || !global.firebase.auth) throw new Error('Firebase가 아직 연결되지 않았습니다.');
      try {
        var res = await global.firebase.auth().signInWithEmailAndPassword(email, password);
        fb.user = res.user;
        setStatus({ label: '로그인 확인 중…', error: null });
        startFirebaseListeners().catch(function () {});
        return res.user;
      } catch (err) {
        setStatus({ error: firebaseErrorText(err) });
        throw err;
      }
    },

    disconnect: function () {
      try { localStorage.removeItem(CONFIG_KEY); } catch (e) {}
      config = null;
      try { if (global.firebase && global.firebase.apps.length) global.firebase.app().delete(); } catch (e) {}
      fb = { app: null, mode: null, db: null, root: null, user: null };
      COLLS.forEach(function (c) { state[c] = {}; });
      state.settings = null;
      loadLocal();
      if (!readLocal()) emit();
      setStatus({ mode: 'local', connected: true, label: '이 브라우저에 저장', detail: 'localStorage', backend: 'local', error: null });
    },

    /* 저널: 모든 컬렉션 공통 쓰기 */
    put: function (coll, id, data) {
      var doc = Object.assign({}, data, { id: id, updatedAt: nowISO() });
      state[coll][id] = doc;
      if (!fb.db) writeLocal();
      emit();
      writeDoc(coll, id, doc).catch(reportWriteError);
      return doc;
    },
    remove: function (coll, id) {
      delete state[coll][id];
      if (!fb.db) writeLocal();
      emit();
      deleteDoc(coll, id).catch(reportWriteError);
    },
    bulkPut: function (coll, items) {
      items.forEach(function (item) {
        var id = item.id || uid(coll.slice(0, 3));
        var doc = Object.assign({}, item, { id: id, updatedAt: item.updatedAt || nowISO() });
        state[coll][id] = doc;
        writeDoc(coll, id, doc).catch(reportWriteError);
      });
      if (!fb.db) writeLocal();
      emit();
    },

    saveSettings: function (patch) {
      var next = Object.assign({}, state.settings || {}, patch, { updatedAt: nowISO() });
      state.settings = next;
      if (!fb.db) writeLocal();
      emit();
      writeSettings(next).catch(reportWriteError);
      return next;
    },

    /* 고객 upsert — 같은 이름의 고객이 있으면 이어 쓰고, 없으면 만든다 */
    findCustomerByName: function (name) {
      var key = String(name || '').trim();
      if (!key) return null;
      var found = null;
      Object.keys(state.customers).forEach(function (id) {
        var c = state.customers[id];
        if (!found && c.name && c.name.trim() === key) found = c;
      });
      return found;
    },
    ensureCustomer: function (name) {
      if (!String(name || '').trim()) return null;
      var existing = this.findCustomerByName(name);
      if (existing) return existing;
      var id = uid('cus');
      return this.put('customers', id, {
        name: String(name || '').trim(),
        phone: '',
        memo: '',
        history: [],
        lastServiceDate: '',
        lastService: '',
        retouchCheckedAt: '',
        createdAt: nowISO()
      });
    },
    recordService: function (customer, date, service, memo, reservationId) {
      if (!customer) return null;
      var history = Array.isArray(customer.history) ? customer.history.slice() : [];
      if (reservationId) {
        var dup = history.filter(function (h) { return h.reservationId === reservationId; })[0];
        if (dup) return customer;
      }
      history.push({
        id: uid('h'),
        date: date,
        service: service || '',
        memo: memo || '',
        reservationId: reservationId || ''
      });
      history.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var last = history[history.length - 1] || {};
      return this.put('customers', customer.id, Object.assign({}, customer, {
        history: history,
        lastServiceDate: last.date || customer.lastServiceDate || '',
        lastService: last.service || customer.lastService || ''
      }));
    },

    exportJSON: function () {
      return {
        app: 'arcticfox-office',
        schemaVersion: 1,
        exportedAt: nowISO(),
        office: {
          reservations: clone(state.reservations),
          customers: clone(state.customers),
          memos: clone(state.memos),
          tasks: clone(state.tasks)
        }
      };
    },
    importJSON: function (payload) {
      var data = (payload && payload.office) ? payload.office : payload;
      if (!data || typeof data !== 'object') throw new Error('JSON 형식이 아닙니다.');
      var counts = { reservations: 0, customers: 0, memos: 0, tasks: 0 };
      var self = this;
      COLLS.forEach(function (coll) {
        var src = data[coll];
        if (!src) return;
        var list = Array.isArray(src) ? src : Object.keys(src).map(function (k) { return Object.assign({ id: k }, src[k]); });
        list.forEach(function (item) {
          if (!item || !item.id) return;
          var doc = Object.assign({}, item, { updatedAt: item.updatedAt || nowISO() });
          state[coll][item.id] = doc;
          counts[coll] += 1;
          writeDoc(coll, item.id, doc).catch(reportWriteError);
        });
      });
      if (!fb.db) writeLocal();
      emit();
      return counts;
    },
    replaceLocalOnly: function () {
      if (!fb.db) writeLocal();
    }
  };

  global.AFStore = Store;
})(window);
