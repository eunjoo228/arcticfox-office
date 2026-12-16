/* 아틱폭스 오피스 — 화면 */
(function () {
  'use strict';

  var C = window.AF_CONTENT;
  var S = window.AFStore;
  var state = null;

  var ui = { view: 'board', date: todayStr(), search: '' };
  var toastTimer = null;

  /* ── 작은 도구들 ───────────────────────────────────────── */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseDay(s) {
    if (!s) return new Date();
    var p = String(s).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  }
  function addDays(s, n) {
    var d = parseDay(s);
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function diffDays(from, to) {
    return Math.round((parseDay(to) - parseDay(from)) / 86400000);
  }
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function weekday(s) { return WD[parseDay(s).getDay()]; }
  function kDate(s) {
    var d = parseDay(s);
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  function shortDate(s) { var d = parseDay(s); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) {
    var v = Number(n || 0);
    if (!v) return '';
    return v.toLocaleString('ko-KR') + '원';
  }
  function endTime(time, duration) {
    if (!time) return '';
    var p = time.split(':');
    var m = Number(p[0]) * 60 + Number(p[1]) + Number(duration || 0);
    var hh = Math.floor((m % 1440) / 60), mm = m % 60;
    return pad(hh) + ':' + pad(mm);
  }
  function statusOf(id) {
    return C.statuses.filter(function (s) { return s.id === id; })[0] || C.statuses[0];
  }
  function channelOf(id) {
    return C.channels.filter(function (c) { return c.id === id; })[0] || C.channels[0];
  }
  function list(obj) { return obj ? Object.keys(obj).map(function (k) { return obj[k]; }) : []; }

  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2400);
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다.'); }, function () { fallback(); toast(okMsg || '복사했습니다.'); });
    } else {
      fallback();
      toast(okMsg || '복사했습니다.');
    }
  }

  /* ── 마스트헤드 ───────────────────────────────────────── */
  function renderMasthead() {
    var d = new Date();
    document.getElementById('masthead-date').innerHTML =
      kDate(todayStr()) + ' <span>' + weekday(todayStr()) + '요일 · ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</span>';

    var st = S.getStatus();
    var pill = document.getElementById('sync-pill');
    pill.className = 'sync-pill' + (st.mode === 'firebase' && st.connected ? ' is-live' : (st.error ? ' is-error' : ''));
    pill.querySelector('.sync-pill__label').textContent = st.label;
    pill.title = [st.detail, st.error].filter(Boolean).join(' · ');
  }

  /* ── 보드 ─────────────────────────────────────────────── */
  function reservationsOn(date) {
    return list(state.reservations).filter(function (r) { return r.date === date; });
  }

  function resCard(r) {
    var st = statusOf(r.status);
    var ch = channelOf(r.channel);
    return (
      '<article class="res" data-status="' + esc(r.status) + '" data-id="' + esc(r.id) + '" data-accent="' + ch.accent + '">' +
        '<div class="res__top">' +
          '<span class="res__time">' + esc(r.time || '--:--') +
            (r.time ? '<small>' + esc(endTime(r.time, r.duration || 120)) + ' 종료</small>' : '') +
          '</span>' +
          '<button class="chip chip--' + st.tone + '" data-action="cycle-status" data-id="' + esc(r.id) + '" title="누르면 상태가 바뀝니다">' + esc(st.label) + '</button>' +
        '</div>' +
        '<div class="res__customer">' + esc(r.customer || '고객명 없음') + '</div>' +
        '<div class="res__service">' + esc(r.service || '시술 미정') + (r.phone ? ' · ' + esc(r.phone) : '') + '</div>' +
        (r.memo ? '<div class="res__memo">' + esc(r.memo) + '</div>' : '') +
        '<div class="res__foot">' +
          '<button class="btn btn--sm btn--ghost" data-action="edit-res" data-id="' + esc(r.id) + '">수정</button>' +
          (r.status === 'booked' ? '<button class="btn btn--sm btn--ghost" data-action="set-status" data-id="' + esc(r.id) + '" data-status="inprogress">시작</button>' : '') +
          (r.status === 'inprogress' ? '<button class="btn btn--sm btn--ghost" data-action="set-status" data-id="' + esc(r.id) + '" data-status="done">완료</button>' : '') +
          '<span class="res__price">' + money(r.price) + '</span>' +
        '</div>' +
      '</article>'
    );
  }

  function renderBoard() {
    var date = ui.date;
    var input = document.getElementById('board-date');
    if (input && input.value !== date) input.value = date;

    var label = document.getElementById('board-date-label');
    if (label) {
      var isToday = date === todayStr();
      label.innerHTML = kDate(date) + ' ' + weekday(date) + '요일' + (isToday ? ' <em style="font-style:normal;color:var(--wood)">· 오늘</em>' : '');
    }

    var rows = reservationsOn(date);
    var counts = { booked: 0, inprogress: 0, done: 0, noshow: 0, cancelled: 0 };
    var revenue = 0;
    rows.forEach(function (r) {
      counts[r.status] = (counts[r.status] || 0) + 1;
      if (r.status !== 'cancelled' && r.status !== 'noshow') revenue += Number(r.price || 0);
    });

    document.getElementById('board-stats').innerHTML =
      stat('전체 예약', rows.length, '건') +
      stat('남은 예약', counts.booked || 0, '건') +
      stat('시술중', counts.inprogress || 0, '건') +
      stat('예상 매출', revenue ? revenue.toLocaleString('ko-KR') : 0, '원');

    var wrap = document.getElementById('board-columns');
    wrap.innerHTML = C.channels.map(function (ch) {
      var items = rows.filter(function (r) { return r.channel === ch.id; })
        .sort(function (a, b) { return String(a.time).localeCompare(String(b.time)); });
      return (
        '<section class="channel" data-accent="' + ch.accent + '">' +
          '<header class="channel__head">' +
            '<div class="channel__title"><span class="channel__bar"></span>' + esc(ch.label) + ' 창</div>' +
            '<span class="channel__count">' + items.length + '건</span>' +
          '</header>' +
          '<div class="channel__body">' +
            (items.length ? items.map(resCard).join('') :
              '<div class="channel__empty">' + esc(ch.label) + ' 창에<br>예약이 없습니다.</div>') +
          '</div>' +
          '<div class="channel__foot">' +
            '<button class="btn btn--sm btn--ghost" style="width:100%" data-action="add-res" data-channel="' + ch.id + '">+ ' + esc(ch.label) + ' 예약 추가</button>' +
          '</div>' +
        '</section>'
      );
    }).join('');

    renderTasks();
    renderMemos();
  }

  function stat(label, value, unit) {
    return '<div class="stat"><div class="stat__label">' + label + '</div>' +
      '<div class="stat__value">' + value + '<small>' + unit + '</small></div></div>';
  }

  function renderTasks() {
    var today = todayStr();
    var items = list(state.tasks).filter(function (t) { return !t.done; })
      .sort(function (a, b) { return String(a.due || '').localeCompare(String(b.due || '')); })
      .slice(0, 8);
    var done = list(state.tasks).filter(function (t) { return t.done; }).length;

    var html = items.length ? items.map(function (t) {
      var late = t.due && diffDays(t.due, today) > 0;
      return '<li class="task">' +
        '<input type="checkbox" data-action="toggle-task" data-id="' + esc(t.id) + '" aria-label="완료">' +
        '<div class="task__body">' +
          '<div class="task__title">' + esc(t.title) + '</div>' +
          '<div class="task__meta' + (late ? ' is-late' : '') + '">' +
            (t.due ? (late ? '지남 · ' + shortDate(t.due) : shortDate(t.due)) : '날짜 없음') +
            (t.customerName ? ' · ' + esc(t.customerName) : '') +
            (t.kind === 'retouch' ? ' · 리터치' : '') +
          '</div>' +
        '</div>' +
        '<button class="icon-btn" data-action="delete-task" data-id="' + esc(t.id) + '" title="삭제">✕</button>' +
      '</li>';
    }).join('') : '<li class="task" style="border:0;color:var(--muted);font-size:12.5px">오늘 챙길 일이 없습니다.</li>';

    document.getElementById('rail-tasks').innerHTML = html;
    document.getElementById('task-note').textContent = done ? '완료 ' + done + '건' : '';
  }

  function renderMemos() {
    var memos = list(state.memos).filter(function (m) { return m.date === ui.date; })
      .sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    var html = memos.length ? memos.map(function (m) {
      return '<li class="memo">' +
        '<div class="memo__text">' + esc(m.text) + '<div class="memo__date">' + esc(m.time || '') + '</div></div>' +
        '<button class="icon-btn" data-action="delete-memo" data-id="' + esc(m.id) + '" title="삭제">✕</button>' +
      '</li>';
    }).join('') : '<li class="memo" style="border:0;color:var(--muted);font-size:12.5px">이 날짜에 적어 둔 메모가 없습니다.</li>';
    document.getElementById('rail-memos').innerHTML = html;
  }

  /* ── 고객·리터치 ──────────────────────────────────────── */
  function retouchInfo(c) {
    if (!c.lastServiceDate) return { state: 'none', text: '시술 기록 없음' };
    var days = diffDays(c.lastServiceDate, todayStr());
    if (days < 0) return { state: 'none', text: '예정된 시술 ' + shortDate(c.lastServiceDate) };
    if (c.retouchCheckedAt && diffDays(c.lastServiceDate, String(c.retouchCheckedAt).slice(0, 10)) >= 0) {
      return { state: 'checked', days: days, text: '안내 완료 · ' + shortDate(String(c.retouchCheckedAt).slice(0, 10)), pct: Math.min(100, Math.round(days / 28 * 100)) };
    }
    if (days > 21) return { state: 'over', days: days, text: '리터치 기간 지남 (+' + (days - 21) + '일)', pct: 100 };
    if (days >= 14) return { state: 'soon', days: days, text: '리터치 시즌 · D-' + (21 - days), pct: Math.round(days / 28 * 100) };
    return { state: 'early', days: days, text: 'D+' + days + ' · ' + (14 - days) + '일 뒤 리터치 시즌', pct: Math.round(days / 28 * 100) };
  }

  function renderCustomers() {
    var q = ui.search.trim().toLowerCase();
    var items = list(state.customers).filter(function (c) {
      if (!q) return true;
      return String(c.name || '').toLowerCase().indexOf(q) >= 0 || String(c.phone || '').indexOf(q) >= 0;
    }).map(function (c) { return { c: c, r: retouchInfo(c) }; });

    var order = { soon: 0, over: 1, checked: 2, early: 3, none: 4 };
    items.sort(function (a, b) {
      var oa = order[a.r.state], ob = order[b.r.state];
      if (oa !== ob) return oa - ob;
      return String(a.c.name).localeCompare(String(b.c.name), 'ko');
    });

    var soonCount = items.filter(function (it) { return it.r.state === 'soon'; }).length;
    var summary = document.getElementById('customer-summary');
    if (summary) {
      summary.textContent = '고객 ' + items.length + '명' + (soonCount ? ' · 리터치 시즌 ' + soonCount + '명' : '');
    }

    var box = document.getElementById('customer-list');
    if (!items.length) {
      box.innerHTML = '<div class="empty"><strong>' + (q ? '검색 결과가 없습니다' : '아직 등록된 고객이 없습니다') + '</strong>' +
        (q ? '다른 이름이나 번호로 찾아보세요.' : '예약을 완료 처리하면 고객과 시술 이력이 자동으로 쌓입니다.<br>오른쪽 위 <b>+ 고객 추가</b>로 직접 등록할 수도 있어요.') + '</div>';
      return;
    }

    box.innerHTML = items.map(function (it) {
      var c = it.c, r = it.r;
      var fillCls = r.state === 'soon' ? ' is-urgent' : (r.state === 'over' ? ' is-over' : '');
      var badgeCls = r.state === 'checked' ? ' is-checked' : (r.state === 'soon' ? ' is-soon' : (r.state === 'over' ? ' is-over' : ''));
      return (
        '<div class="cust" data-id="' + esc(c.id) + '">' +
          '<div>' +
            '<div class="cust__name">' + esc(c.name) + '</div>' +
            (c.phone ? '<div class="cust__phone">' + esc(c.phone) + '</div>' : '') +
          '</div>' +
          '<div class="cust__service">' +
            (c.lastServiceDate ? '<b>' + esc(c.lastService || '시술') + '</b><small>마지막 시술 ' + shortDate(c.lastServiceDate) + ' (' + weekday(c.lastServiceDate) + ')</small>'
              : '<span style="color:var(--muted)">시술 기록 없음</span>') +
          '</div>' +
          '<div class="retouch">' +
            '<div class="retouch__line">' +
              '<span class="day-badge' + badgeCls + '">' + esc(r.text) + '</span>' +
              (r.state === 'soon' || r.state === 'over' ?
                '<button class="btn btn--sm btn--ghost" data-action="retouch-check" data-id="' + esc(c.id) + '">안내 완료</button>' : '') +
            '</div>' +
            (r.pct != null ? '<div class="retouch__bar"><div class="retouch__fill' + fillCls + '" style="width:' + r.pct + '%"></div></div>' : '') +
            (c.retouchNote ? '<div class="retouch__note">' + esc(c.retouchNote) + '</div>' : '') +
          '</div>' +
          '<div class="cust__actions">' +
            '<button class="btn btn--sm btn--ghost" data-action="add-task" data-kind="retouch" data-id="' + esc(c.id) + '">리터치 연락</button>' +
            '<button class="btn btn--sm btn--ghost" data-action="edit-customer" data-id="' + esc(c.id) + '">열기</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  /* ── 규정·공지 ────────────────────────────────────────── */
  function ruleSets() {
    var settings = state.settings || {};
    var rules = Array.isArray(settings.rules) ? settings.rules : C.rules;
    var notices = Array.isArray(settings.notices) ? settings.notices : C.notices;
    return { rules: rules, notices: notices };
  }

  function ruleCard(item, kind) {
    return '<article class="rule" data-kind="' + kind + '" data-id="' + esc(item.id) + '">' +
      '<h4 class="rule__title">' + esc(item.title) + '</h4>' +
      '<div class="rule__body">' + esc(item.body) + '</div>' +
      '<div class="rule__foot">' +
        '<span class="copied" data-copied="' + esc(item.id) + '"></span>' +
        '<button class="btn btn--sm btn--ghost" data-action="copy-rule" data-kind="' + kind + '" data-id="' + esc(item.id) + '">복사</button>' +
        '<button class="btn btn--sm btn--ghost" data-action="edit-rule" data-kind="' + kind + '" data-id="' + esc(item.id) + '">편집</button>' +
      '</div>' +
    '</article>';
  }

  function renderRules() {
    var sets = ruleSets();
    document.getElementById('rules-rules').innerHTML = sets.rules.map(function (r) { return ruleCard(r, 'rules'); }).join('');
    document.getElementById('rules-notices').innerHTML = sets.notices.map(function (r) { return ruleCard(r, 'notices'); }).join('');
  }

  /* ── 연동 설정 ────────────────────────────────────────── */
  function renderSettings() {
    var st = S.getStatus();
    var cfg = S.getConfig() || {};
    var box = document.getElementById('connection-status');
    var cls = st.error ? 'status-box is-error' : (st.mode === 'firebase' && st.connected ? 'status-box is-live' : 'status-box');
    box.className = cls;
    box.innerHTML =
      '<div><strong>' + esc(st.label) + '</strong>' + (st.detail ? ' · ' + esc(st.detail) : '') + '</div>' +
      (st.error ? '<div style="margin-top:6px">' + esc(st.error) + '</div>' : '') +
      '<div style="margin-top:6px;color:var(--muted)">' +
        (st.mode === 'firebase'
          ? 'Firebase에 저장 중입니다. 다른 기기에서도 같은 설정을 넣으면 같은 데이터가 보입니다.'
          : '인터넷 없이도 이 브라우저에 바로 저장됩니다. Firebase를 연결하면 기기 간 실시간 동기화로 바뀝니다.') +
      '</div>';

    var f = document.getElementById('cfg-form');
    ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'].forEach(function (k) {
      var input = f.querySelector('[name="' + k + '"]');
      if (input && document.activeElement !== input) input.value = cfg[k] || '';
    });

    document.getElementById('fb-user-row').hidden = st.mode !== 'firebase';
  }

  /* ── 모달 ─────────────────────────────────────────────── */
  var dlg = null;
  function openModal(opts) {
    dlg = document.getElementById('modal');
    dlg.querySelector('.modal__eyebrow').textContent = opts.eyebrow || '';
    dlg.querySelector('.modal__title').textContent = opts.title || '';
    dlg.querySelector('.modal__inner > .modal__body').innerHTML = opts.body || '';
    dlg.querySelector('.modal__inner > .modal__foot').innerHTML = opts.foot !== undefined ? opts.foot : '<button type="button" class="btn btn--ghost" data-action="close-modal">닫기</button>';
    if (opts.wide) dlg.style.width = 'min(720px, calc(100vw - 32px))';
    else dlg.style.width = 'min(560px, calc(100vw - 32px))';
    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    }
    var form = dlg.querySelector('form');
    if (form && opts.onSubmit) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        opts.onSubmit(new FormData(form), form);
      });
    }
    var first = dlg.querySelector('.modal__body input, .modal__body textarea, .modal__body select');
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 40);
  }
  function closeModal() { if (dlg && dlg.open) { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); } }

  var customerOptions = function () {
    return list(state.customers).map(function (c) { return '<option value="' + esc(c.name) + '"></option>'; }).join('');
  };

  function resForm(r, opts) {
    r = r || {};
    var isEdit = !!(r.id);
    var channel = r.channel || (opts && opts.channel) || 'owner';
    return '<form>' +
      '<div class="form-grid">' +
        '<div class="field-group"><label>날짜</label><input class="field" type="date" name="date" value="' + esc(r.date || ui.date) + '" required></div>' +
        '<div class="field-group"><label>시작 시간</label><input class="field" type="time" name="time" value="' + esc(r.time || '11:00') + '" required></div>' +
        '<div class="field-group"><label>고객명</label><input class="field" type="text" name="customer" list="customer-names" value="' + esc(r.customer || '') + '" placeholder="예: 김나현" required>' +
          '<datalist id="customer-names">' + customerOptions() + '</datalist></div>' +
        '<div class="field-group"><label>연락처 (선택)</label><input class="field" type="tel" name="phone" value="' + esc(r.phone || '') + '" placeholder="010-0000-0000"></div>' +
        '<div class="field-group"><label>시술</label><select class="field" name="service">' +
          C.services.map(function (s) { return '<option' + (r.service === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field-group"><label>금액 (선택)</label><input class="field" type="number" name="price" min="0" step="1000" value="' + (r.price || '') + '" placeholder="예: 80000"></div>' +
        '<div class="field-group"><label>시술 시간</label><select class="field" name="duration">' +
          [60, 90, 120, 150, 180, 210, 240].map(function (m) { return '<option value="' + m + '"' + ((r.duration || 120) === m ? ' selected' : '') + '>' + m + '분</option>'; }).join('') +
        '</select></div>' +
        '<div class="field-group"><label>상태</label><select class="field" name="status">' +
          C.statuses.map(function (s) { return '<option value="' + s.id + '"' + ((r.status || 'booked') === s.id ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="field-group full"><label>예약 창</label><div class="seg">' +
          C.channels.map(function (ch) {
            var id = 'ch-' + ch.id + '-' + Math.random().toString(36).slice(2, 6);
            return '<label for="' + id + '"><input type="radio" id="' + id + '" name="channel" value="' + ch.id + '"' + (channel === ch.id ? ' checked' : '') + '><span>' + esc(ch.label) + '</span></label>';
          }).join('') +
        '</div></div>' +
        '<div class="field-group full"><label>메모</label><textarea class="field" name="memo" placeholder="시술 내용, 요청 사항, 준비물 등">' + esc(r.memo || '') + '</textarea></div>' +
      '</div>' +
      '<div class="modal__actions" style="padding:18px 0 0;border:0;background:transparent">' +
        (isEdit ? '<div class="left"><button type="button" class="btn btn--sm btn--danger" data-action="delete-res" data-id="' + esc(r.id) + '">삭제</button></div>' : '<span></span>') +
        '<button type="button" class="btn btn--ghost" data-action="close-modal">취소</button>' +
        '<button type="submit" class="btn btn--primary">' + (isEdit ? '저장' : '예약 추가') + '</button>' +
      '</div>' +
    '</form>';
  }

  function saveReservation(id, data) {
    var doc = {
      date: data.date,
      time: data.time,
      duration: Number(data.duration || 120),
      customer: String(data.customer || '').trim(),
      phone: String(data.phone || '').trim(),
      service: data.service || '',
      channel: data.channel || 'owner',
      status: data.status || 'booked',
      memo: String(data.memo || '').trim(),
      price: Number(data.price || 0)
    };
    var wasDone = false;
    if (id && state.reservations[id]) wasDone = state.reservations[id].status === 'done';
    var targetId = id || S.uid('res');
    var saved = S.put('reservations', targetId, Object.assign({}, (id && state.reservations[id]) || {}, doc, {
      createdAt: (id && state.reservations[id] && state.reservations[id].createdAt) || S.now()
    }));

    var cust = S.ensureCustomer(doc.customer);
    if (cust) {
      if (doc.phone && !cust.phone) S.put('customers', cust.id, Object.assign({}, cust, { phone: doc.phone }));
      if (doc.status === 'done' && !wasDone) {
        S.recordService(cust, doc.date, doc.service, doc.memo, targetId);
      }
    }
    return saved;
  }

  /* ── 이벤트 ───────────────────────────────────────────── */
  function setView(view) {
    ui.view = view;
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('is-active', t.dataset.view === view);
    });
    document.querySelectorAll('.view').forEach(function (v) {
      v.classList.toggle('is-active', v.id === 'view-' + view);
    });
    if (view === 'settings') renderSettings();
    if (view === 'rules') renderRules();
    if (view === 'customers') renderCustomers();
    if (view === 'board') renderBoard();
    try { localStorage.setItem('af.office.tab', view); } catch (e) {}
  }

  function handleAction(action, el) {
    var id = el.dataset.id;
    switch (action) {
      case 'tab': setView(el.dataset.view); break;
      case 'close-modal': closeModal(); break;
      case 'day': ui.date = addDays(ui.date, Number(el.dataset.n)); renderBoard(); break;
      case 'today': ui.date = todayStr(); renderBoard(); break;

      case 'add-res':
        openModal({
          eyebrow: 'New reservation', title: '예약 추가',
          body: resForm({ channel: el.dataset.channel || 'owner', date: ui.date }),
          foot: '',
          onSubmit: function (fd) {
            var data = Object.fromEntries(fd.entries());
            if (!data.customer || !data.time) { toast('고객명과 시간을 채워 주세요.'); return; }
            saveReservation(null, data);
            closeModal();
            toast(data.customer + '님 예약을 추가했습니다.');
          }
        });
        break;

      case 'edit-res':
        var r = state.reservations[id];
        if (!r) return;
        openModal({
          eyebrow: 'Reservation', title: '예약 수정',
          body: resForm(r),
          foot: '',
          onSubmit: function (fd) {
            var data = Object.fromEntries(fd.entries());
            saveReservation(id, data);
            closeModal();
            toast('저장했습니다.');
          }
        });
        break;

      case 'delete-res':
        if (!confirm('이 예약을 삭제할까요?')) return;
        S.remove('reservations', id);
        closeModal();
        toast('삭제했습니다.');
        break;

      case 'delete-customer':
        if (!confirm('이 고객과 시술 이력을 삭제할까요?')) return;
        S.remove('customers', id);
        closeModal();
        toast('고객을 삭제했습니다.');
        break;

      case 'delete-rule':
        if (!confirm('이 문구를 삭제할까요?')) return;
        var kindNow = el.dataset.kind;
        var sets0 = ruleSets();
        var patch0 = {};
        patch0.rules = sets0.rules;
        patch0.notices = sets0.notices;
        patch0[kindNow] = (sets0[kindNow] || []).filter(function (x) { return x.id !== id; });
        S.saveSettings(patch0);
        closeModal();
        renderRules();
        toast('삭제했습니다.');
        break;

      case 'set-status':
        changeStatus(id, el.dataset.status);
        break;

      case 'cycle-status':
        var cur = state.reservations[id];
        if (!cur) return;
        var next = { booked: 'inprogress', inprogress: 'done', done: 'booked', noshow: 'booked', cancelled: 'booked' }[cur.status] || 'booked';
        changeStatus(id, next);
        break;

      case 'retouch-check':
        var c1 = state.customers[id];
        if (!c1) return;
        S.put('customers', id, Object.assign({}, c1, { retouchCheckedAt: S.now() }));
        toast('리터치 안내 완료로 표시했습니다.');
        break;

      case 'add-task':
        if (el.dataset.kind === 'retouch' && id) {
          var c2 = state.customers[id];
          if (!c2) return;
          S.put('tasks', S.uid('tsk'), {
            title: (c2.name || '고객') + '님 리터치 안내',
            due: todayStr(),
            kind: 'retouch',
            customerName: c2.name || '',
            customerId: id,
            done: false,
            createdAt: S.now()
          });
          toast('오늘 할 일에 리터치 연락을 넣었습니다.');
        }
        break;

      case 'toggle-task':
        var t1 = state.tasks[id];
        if (!t1) return;
        S.put('tasks', id, Object.assign({}, t1, { done: !t1.done, doneAt: !t1.done ? S.now() : '' }));
        break;

      case 'delete-task':
        S.remove('tasks', id);
        break;

      case 'delete-memo':
        S.remove('memos', id);
        break;

      case 'add-customer':
        openCustomer(null);
        break;

      case 'edit-customer':
        openCustomer(state.customers[id]);
        break;

      case 'copy-rule':
        var set = ruleSets()[el.dataset.kind] || [];
        var item = set.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (!item) return;
        copyText(item.body, '문구를 복사했습니다.');
        var mark = el.parentNode.querySelector('[data-copied="' + item.id + '"]');
        if (mark) { mark.textContent = '복사됨'; setTimeout(function () { mark.textContent = ''; }, 1800); }
        break;

      case 'edit-rule':
        openRuleEditor(el.dataset.kind, el.dataset.id);
        break;

      case 'add-rule':
        openRuleEditor(el.dataset.kind, null);
        break;

      case 'copy-day':
        copyText(dayText(ui.date), '오늘 일정을 복사했습니다.');
        break;

      case 'copy-json':
        copyText(JSON.stringify(S.exportJSON(), null, 2), 'JSON을 복사했습니다.');
        break;

      case 'download-json':
        downloadJSON();
        break;

      case 'import-json':
        openImport();
        break;

      case 'seed-demo':
        seedDemo();
        break;

      case 'clear-demo':
        clearDemo();
        break;

      case 'disconnect':
        if (!confirm('Firebase 연결을 해제하고 이 브라우저 저장소로 돌아갈까요?\n(서버에 저장된 데이터는 지워지지 않습니다.)')) return;
        S.disconnect();
        renderSettings();
        toast('연결을 해제했습니다.');
        break;

      case 'signin':
        var email = document.querySelector('#signin-form [name="email"]').value.trim();
        var pw = document.querySelector('#signin-form [name="password"]').value;
        if (!email || !pw) { toast('이메일과 비밀번호를 입력해 주세요.'); return; }
        S.signIn(email, pw).then(function () { toast('로그인했습니다.'); renderSettings(); })
          .catch(function () { renderSettings(); });
        break;
    }
  }

  function changeStatus(id, status) {
    var r = state.reservations[id];
    if (!r) return;
    var wasDone = r.status === 'done';
    S.put('reservations', id, Object.assign({}, r, { status: status }));
    if (status === 'done' && !wasDone) {
      var cust = S.ensureCustomer(r.customer);
      if (cust) S.recordService(cust, r.date, r.service, r.memo, id);
      toast(r.customer + '님 시술 완료 — 고객 이력에 기록했습니다.');
    }
  }

  function dayText(date) {
    var rows = reservationsOn(date).sort(function (a, b) {
      return String(a.time).localeCompare(String(b.time));
    });
    var head = shortDate(date) + '(' + weekday(date) + ') 아틱폭스 일정';
    if (!rows.length) return head + '\n예약 없음';
    return head + '\n' + rows.map(function (r) {
      return r.time + ' ' + (r.channel === 'owner' ? '정은주' : channelOf(r.channel).label) + ' · ' + r.customer +
        ' · ' + (r.service || '') + (r.status !== 'booked' ? ' [' + statusOf(r.status).label + ']' : '');
    }).join('\n');
  }

  function downloadJSON() {
    var blob = new Blob([JSON.stringify(S.exportJSON(), null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'arcticfox-office-' + todayStr() + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('JSON 파일로 내보냈습니다.');
  }

  function openImport() {
    openModal({
      eyebrow: 'Import', title: 'JSON 가져오기', wide: true,
      foot: '',
      body: '<p class="hint" style="margin-bottom:10px">뮤즈 같은 AI가 정리해 준 JSON, 또는 내보낸 파일 내용을 그대로 붙여넣으세요. 같은 id는 덮어쓰고, 새 항목은 추가합니다.</p>' +
        '<form><div class="field-group full"><textarea class="field" name="json" style="min-height:260px;font-family:ui-monospace,Menlo,monospace;font-size:12px" placeholder=\'{"office":{"reservations":{...}}}\'></textarea></div>' +
        '<div class="modal__actions" style="padding:18px 0 0;border:0"><span></span><button type="button" class="btn btn--ghost" data-action="close-modal">취소</button><button type="submit" class="btn btn--primary">가져오기</button></div></form>',
      onSubmit: function (fd) {
        try {
          var payload = JSON.parse(fd.get('json'));
          var counts = S.importJSON(payload);
          closeModal();
          toast('가져왔습니다 · 예약 ' + counts.reservations + ' · 고객 ' + counts.customers + ' · 메모 ' + counts.memos + ' · 할 일 ' + counts.tasks);
        } catch (e) {
          toast('JSON을 읽지 못했습니다: ' + e.message);
        }
      }
    });
  }

  /* ── 고객 모달 ────────────────────────────────────────── */
  function openCustomer(c) {
    var isEdit = !!c;
    c = c || { name: '', phone: '', lastService: '', lastServiceDate: '', retouchNote: '', memo: '', history: [] };
    var hist = (c.history || []).slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var body =
      '<form>' +
        '<div class="form-grid">' +
          '<div class="field-group"><label>이름</label><input class="field" name="name" value="' + esc(c.name) + '" required></div>' +
          '<div class="field-group"><label>연락처 (선택)</label><input class="field" type="tel" name="phone" value="' + esc(c.phone || '') + '"></div>' +
          '<div class="field-group"><label>마지막 시술일</label><input class="field" type="date" name="lastServiceDate" value="' + esc(c.lastServiceDate || '') + '"></div>' +
          '<div class="field-group"><label>마지막 시술</label><input class="field" name="lastService" value="' + esc(c.lastService || '') + '" placeholder="예: LED 연장"></div>' +
          '<div class="field-group full"><label>리터치 메모</label><input class="field" name="retouchNote" value="' + esc(c.retouchNote || '') + '" placeholder="예: 오른쪽 눈 보완 원함"></div>' +
          '<div class="field-group full"><label>고객 메모</label><textarea class="field" name="memo">' + esc(c.memo || '') + '</textarea></div>' +
        '</div>' +
        '<h4>시술 이력</h4>' +
        (hist.length ? '<ul class="history-list">' + hist.map(function (h) {
          return '<li><span class="d">' + esc(h.date) + '</span><span class="s">' + esc(h.service || '') + (h.memo ? ' — ' + esc(h.memo) : '') + '</span></li>';
        }).join('') + '</ul>' : '<p class="hint">아직 이력이 없습니다. 예약을 완료 처리하면 자동으로 쌓입니다.</p>') +
        '<div class="form-grid" style="margin-top:14px">' +
          '<div class="field-group"><label>이력 날짜</label><input class="field" type="date" name="hdate" value="' + esc(todayStr()) + '"></div>' +
          '<div class="field-group"><label>이력 시술</label><input class="field" name="hservice" placeholder="예: 리터치"></div>' +
          '<div class="field-group full"><label>이력 메모</label><input class="field" name="hmemo"></div>' +
        '</div>' +
        '<div class="modal__actions" style="padding:18px 0 0;border:0;background:transparent">' +
          (isEdit ? '<div class="left"><button type="button" class="btn btn--sm btn--danger" data-action="delete-customer" data-id="' + esc(c.id) + '">고객 삭제</button></div>' : '<span></span>') +
          '<button type="button" class="btn btn--ghost" data-action="close-modal">취소</button>' +
          '<button type="submit" class="btn btn--primary">저장</button>' +
        '</div>' +
      '</form>';

    openModal({
      eyebrow: isEdit ? 'Customer' : 'New customer', title: isEdit ? c.name : '고객 추가',
      body: body,
      foot: '',
      onSubmit: function (fd) {
        var data = Object.fromEntries(fd.entries());
        var id = isEdit ? c.id : S.uid('cus');
        var prev = (isEdit && state.customers[id]) || {};
        var history = (prev.history || []).slice();
        if (data.hservice || data.hmemo) {
          history.push({ id: S.uid('h'), date: data.hdate || todayStr(), service: data.hservice || '', memo: data.hmemo || '', reservationId: '' });
        }
        var lastDate = data.lastServiceDate;
        var lastService = data.lastService;
        if (history.length) {
          var max = history.reduce(function (a, b) { return String(a.date) > String(b.date) ? a : b; });
          if (!lastDate || String(max.date) > String(lastDate)) { lastDate = max.date; lastService = max.service || lastService; }
        }
        S.put('customers', id, Object.assign({}, prev, {
          name: String(data.name || '').trim(),
          phone: String(data.phone || '').trim(),
          lastServiceDate: lastDate || '',
          lastService: lastService || '',
          retouchNote: String(data.retouchNote || '').trim(),
          memo: String(data.memo || '').trim(),
          history: history,
          createdAt: prev.createdAt || S.now()
        }));
        closeModal();
        toast('저장했습니다.');
      }
    });
  }

  function openRuleEditor(kind, id) {
    var sets = ruleSets();
    var arr = sets[kind] || [];
    var item = id ? arr.filter(function (x) { return x.id === id; })[0] : { id: '', title: '', body: '' };
    if (!item) item = { id: '', title: '', body: '' };
    openModal({
      eyebrow: kind === 'rules' ? 'Store policy' : 'Notice template', title: id ? '문구 편집' : '문구 추가', wide: true,
      foot: '',
      body: '<form><div class="field-group"><label>제목</label><input class="field" name="title" value="' + esc(item.title) + '" required></div>' +
        '<div class="field-group" style="margin-top:10px"><label>내용</label><textarea class="field" name="body" style="min-height:200px" required>' + esc(item.body) + '</textarea></div>' +
        (id ? '' : '<div class="field-group" style="margin-top:10px"><label>종류</label><select class="field" name="kind"><option value="rules"' + (kind === 'rules' ? ' selected' : '') + '>운영 규정</option><option value="notices"' + (kind === 'notices' ? ' selected' : '') + '>공지·문자</option></select></div>') +
        '<p class="hint" style="margin-top:10px">문구 수정은 설정에 저장되어 Firebase 연결 시 기기 간에도 함께 동기화됩니다.</p>' +
        '<div class="modal__actions" style="padding:18px 0 0;border:0;background:transparent"><span></span>' +
        (id ? '<button type="button" class="btn btn--sm btn--danger" data-action="delete-rule" data-kind="' + kind + '" data-id="' + esc(id) + '">삭제</button>' : '') +
        '<button type="button" class="btn btn--ghost" data-action="close-modal">취소</button><button type="submit" class="btn btn--primary">저장</button></div></form>',
      onSubmit: function (fd) {
        var data = Object.fromEntries(fd.entries());
        var targetKind = id ? kind : (data.kind || kind);
        var cur = ruleSets();
        var list0 = (cur[targetKind] || []).slice();
        if (id) {
          list0 = list0.map(function (x) { return x.id === id ? Object.assign({}, x, { title: data.title, body: data.body }) : x; });
        } else {
          list0.push({ id: S.uid('txt'), title: data.title, body: data.body });
        }
        var patch = {};
        patch[targetKind] = list0;
        if (!state.settings || !state.settings.rules) {
          patch.rules = cur.rules;
          patch.notices = cur.notices;
          patch[targetKind] = list0;
        }
        S.saveSettings(patch);
        closeModal();
        renderRules();
        toast('저장했습니다.');
      }
    });
  }

  /* ── 예시 데이터 ──────────────────────────────────────── */
  function seedDemo() {
    if (S.getStatus().mode === 'firebase') { toast('Firebase 연결 중에는 예시 데이터를 넣지 않습니다.'); return; }
    var d = ui.date;
    var rows = [
      { time: '10:00', customer: '샘플 고객A', service: 'LED 연장', channel: 'owner', status: 'booked', price: 80000, memo: '자연스러운 느낌 희망', duration: 120 },
      { time: '13:00', customer: '샘플 고객B', service: '리터치', channel: 'owner', status: 'inprogress', price: 40000, memo: '', duration: 60 },
      { time: '15:30', customer: '샘플 고객C', service: 'LED 80%', channel: 'membership', status: 'booked', price: 39000, memo: '두 번째 방문', duration: 90 },
      { time: '18:00', customer: '샘플 고객D', service: '반영구', channel: 'semi', status: 'booked', price: 120000, memo: '', duration: 180 }
    ];
    rows.forEach(function (r) {
      S.put('reservations', S.uid('res'), Object.assign({
        date: d, phone: '', createdAt: S.now(), demo: true
      }, r));
      var cust = S.ensureCustomer(r.customer);
      if (cust) S.put('customers', cust.id, Object.assign({}, cust, { demo: true, lastServiceDate: addDays(d, -16), lastService: 'LED 연장' }));
    });
    S.put('tasks', S.uid('tsk'), { title: '샘플 고객A 리터치 안내', due: d, kind: 'retouch', customerName: '샘플 고객A', done: false, demo: true, createdAt: S.now() });
    S.put('memos', S.uid('memo'), { date: d, text: '예시 메모입니다. 지우개 버튼으로 지울 수 있어요.', time: '09:00', demo: true, createdAt: S.now() });
    toast('예시 데이터를 넣었습니다. 아래에서 지울 수 있어요.');
  }

  function clearDemo() {
    var removed = 0;
    ['reservations', 'customers', 'memos', 'tasks'].forEach(function (coll) {
      list(state[coll]).forEach(function (item) {
        if (item.demo) { S.remove(coll, item.id); removed += 1; }
      });
    });
    toast(removed ? '예시 데이터를 지웠습니다.' : '예시 데이터가 없습니다.');
  }

  /* ── 시작 ─────────────────────────────────────────────── */
  function bind() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-action]');
      if (!el) return;
      e.preventDefault();
      handleAction(el.dataset.action, el);
    });

    var taskForm = document.getElementById('task-form');
    if (taskForm) {
      taskForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = taskForm.querySelector('input[name="title"]');
        var v = input.value.trim();
        if (!v) return;
        S.put('tasks', S.uid('tsk'), { title: v, due: ui.date, kind: 'etc', done: false, createdAt: S.now() });
        input.value = '';
      });
    }

    var memoForm = document.getElementById('memo-form');
    if (memoForm) {
      memoForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = memoForm.querySelector('input[name="text"]');
        var v = input.value.trim();
        if (!v) return;
        var now = new Date();
        S.put('memos', S.uid('memo'), { date: ui.date, text: v, time: pad(now.getHours()) + ':' + pad(now.getMinutes()), createdAt: S.now() });
        input.value = '';
      });
    }

    var search = document.getElementById('customer-search');
    if (search) {
      search.addEventListener('input', function () { ui.search = search.value; renderCustomers(); });
    }

    var dateInput = document.getElementById('board-date');
    if (dateInput) {
      dateInput.addEventListener('change', function () { ui.date = dateInput.value || todayStr(); renderBoard(); });
    }

    var cfgForm = document.getElementById('cfg-form');
    if (cfgForm) {
      cfgForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var data = new FormData(cfgForm);
        var cfg = {};
        ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'].forEach(function (k) {
          var v = String(data.get(k) || '').trim();
          if (v) cfg[k] = v;
        });
        if (!cfg.apiKey || !cfg.projectId) { toast('apiKey와 projectId는 꼭 필요합니다.'); return; }
        if (!cfg.databaseURL) cfg.authDomain = cfg.authDomain || cfg.projectId + '.firebaseapp.com';
        var local = JSON.parse(JSON.stringify(state));
        S.connect(cfg, null).then(function (ok) {
          renderSettings();
          if (!ok) { toast('연결하지 못했습니다. 설정을 확인해 주세요.'); return; }
          var n = 0;
          ['reservations', 'customers', 'memos', 'tasks'].forEach(function (c) { n += Object.keys(local[c] || {}).length; });
          if (n && confirm('이 브라우저에 있던 ' + n + '건을 Firebase에도 올릴까요?\n같은 id의 데이터가 서버에 있으면 덮어씁니다.')) {
            ['reservations', 'customers', 'memos', 'tasks'].forEach(function (c) {
              var arr = Object.keys(local[c] || {}).map(function (k) { return local[c][k]; });
              if (arr.length) S.bulkPut(c, arr);
            });
            toast(n + '건을 Firebase에 올렸습니다.');
          } else {
            toast('Firebase에 연결했습니다.');
          }
        });
      });

      cfgForm.querySelector('[name="paste"]') && cfgForm.querySelector('[name="paste"]').addEventListener('paste', function (e) {
        var text = (e.clipboardData || window.clipboardData).getData('text');
        var parsed = parseFirebaseConfig(text);
        if (!parsed) return;
        e.preventDefault();
        Object.keys(parsed).forEach(function (k) {
          var input = cfgForm.querySelector('[name="' + k + '"]');
          if (input) input.value = parsed[k];
        });
        toast('설정값을 채웠습니다. 저장을 눌러 주세요.');
      });
    }
  }

  function parseFirebaseConfig(text) {
    var out = {};
    ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'].forEach(function (k) {
      var m = text.match(new RegExp(k + '\\s*:\\s*["\']([^"\']+)["\']'));
      if (m) out[k] = m[1];
    });
    return Object.keys(out).length ? out : null;
  }

  function render() {
    renderMasthead();
    if (ui.view === 'board') renderBoard();
    else if (ui.view === 'customers') renderCustomers();
    else if (ui.view === 'rules') renderRules();
    else if (ui.view === 'settings') renderSettings();
  }

  document.addEventListener('DOMContentLoaded', function () {
    S.start();
    S.on(function (st) { state = st; render(); });
    bind();
    try {
      var saved = localStorage.getItem('af.office.tab');
      if (saved) setView(saved);
    } catch (e) {}
  });
})();
