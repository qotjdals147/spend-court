/* 소비 참견 위원회 — 화면 동작 */
(function () {
  'use strict';
  var E = window.SpendCourtEngine;
  var KEY_DRAFT = 'ap_spendcourt_draft_v1';
  var KEY_HISTORY = 'ap_spendcourt_history_v1';
  var HISTORY_MAX = 30;

  var $ = function (id) { return document.getElementById(id); };
  var state = { reasons: [], freq: 'weekly', alt: 'none', current: null };

  /* ---------- 저장 ---------- */
  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  /* ---------- 숫자 입력 ---------- */
  function onlyDigits(s) { return String(s).replace(/[^\d]/g, ''); }
  function comma(s) {
    var d = onlyDigits(s);
    if (!d) return '';
    return Number(d).toLocaleString('ko-KR');
  }
  function bindMoney(input) {
    input.addEventListener('input', function () {
      var pos = input.value.length - input.selectionStart;
      var before = input.value;
      input.value = comma(input.value);
      var diff = input.value.length - before.length;
      var caret = Math.max(0, input.selectionStart + diff);
      try { input.setSelectionRange(caret, caret); } catch (e) {}
      saveDraft();
      void pos;
    });
    input.addEventListener('blur', function () { saveDraft(); });
  }

  /* ---------- 이유 칩 ---------- */
  function buildChips() {
    var box = $('reasonChips');
    box.innerHTML = '';
    E.REASONS.forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.reason = r.id;
      b.textContent = r.label;
      b.addEventListener('click', function () {
        var i = state.reasons.indexOf(r.id);
        if (i >= 0) { state.reasons.splice(i, 1); b.classList.remove('on'); }
        else { state.reasons.push(r.id); b.classList.add('on'); }
        saveDraft();
      });
      box.appendChild(b);
    });
  }

  function buildSeg(segId, key, options) {
    var seg = $(segId);
    seg.innerHTML = '';
    options.forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset[key] = o.id;
      b.textContent = o.label;
      b.addEventListener('click', function () {
        state[key] = o.id;
        markSeg(seg, key, o.id);
        saveDraft();
      });
      seg.appendChild(b);
    });
  }
  function markSeg(seg, key, value) {
    Array.prototype.forEach.call(seg.children, function (b) {
      b.classList.toggle('on', b.dataset[key] === value);
    });
  }

  /* ---------- 초안 ---------- */
  function saveDraft() {
    writeJSON(KEY_DRAFT, {
      name: $('itemName').value,
      price: onlyDigits($('price').value),
      income: onlyDigits($('income').value),
      reasons: state.reasons,
      freq: state.freq,
      alt: state.alt
    });
  }
  function loadDraft() {
    var d = readJSON(KEY_DRAFT, null);
    if (!d) { markSeg($('freqSeg'), 'freq', state.freq); markSeg($('altSeg'), 'alt', state.alt); return; }
    $('itemName').value = d.name || '';
    $('price').value = d.price ? Number(d.price).toLocaleString('ko-KR') : '';
    $('income').value = d.income ? Number(d.income).toLocaleString('ko-KR') : '';
    state.reasons = Array.isArray(d.reasons) ? d.reasons.slice(0, 8) : [];
    state.freq = d.freq || 'weekly';
    state.alt = d.alt || 'none';
    Array.prototype.forEach.call($('reasonChips').children, function (b) {
      b.classList.toggle('on', state.reasons.indexOf(b.dataset.reason) >= 0);
    });
    markSeg($('freqSeg'), 'freq', state.freq);
    markSeg($('altSeg'), 'alt', state.alt);
  }

  /* ---------- 판결 ---------- */
  function collect() {
    return {
      name: $('itemName').value.trim(),
      price: Number(onlyDigits($('price').value)) || 0,
      income: Number(onlyDigits($('income').value)) || 0,
      reasons: state.reasons.slice(),
      freq: state.freq,
      alt: state.alt
    };
  }

  function judgeNow() {
    var input = collect();
    var err = $('formError');
    if (!input.name) { err.textContent = '물건 이름을 먼저 적어 주세요. (예: 무선 이어폰)'; err.hidden = false; $('itemName').focus(); return; }
    if (!input.price) { err.textContent = '가격을 숫자로 넣어 주세요.'; err.hidden = false; $('price').focus(); return; }
    if (input.price > 100000000) { err.textContent = '가격이 너무 큽니다. 1억 원 이하로 넣어 주세요.'; err.hidden = false; return; }
    err.hidden = true;

    var r = E.judge(input);
    r.ts = Date.now();
    state.current = r;
    render(r);
    pushHistory(input);
    $('formScreen').hidden = true;
    $('verdictScreen').hidden = false;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function lvClass(value, isRegret) {
    if (isRegret) return value >= 60 ? 'lv-high' : value >= 35 ? 'lv-mid' : 'lv-low';
    return value >= 65 ? 'lv-high' : value >= 40 ? 'lv-mid' : 'lv-low';
  }

  function timeText(ts) {
    var d = new Date(ts);
    var hh = ('0' + d.getHours()).slice(-2);
    var mm = ('0' + d.getMinutes()).slice(-2);
    return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '. ' + hh + ':' + mm;
  }
  function shortTime(ts) {
    var d = new Date(ts);
    var hh = ('0' + d.getHours()).slice(-2);
    var mm = ('0' + d.getMinutes()).slice(-2);
    return (d.getMonth() + 1) + '.' + d.getDate() + ' ' + hh + ':' + mm;
  }

  function render(r) {
    var box = $('verdictBox');
    box.className = 'verdict tone-' + r.tone;

    $('stampText').textContent = r.verdictLabel;
    $('verdictHead').textContent = r.head;
    $('scoreValue').textContent = r.score;
    var fill = $('scoreFill');
    fill.style.width = '0%';
    setTimeout(function () { fill.style.width = Math.max(3, r.score) + '%'; }, 60);
    $('conditionText').textContent = r.condition;

    var base = r.ts || Date.now();
    if (r.verdict === 'hold') {
      var next = new Date(base + 24 * 3600 * 1000);
      $('verdictTime').textContent = '보류 결정 ' + shortTime(base) + ' · 다시 볼 시각 ' + shortTime(next.getTime());
    } else {
      $('verdictTime').textContent = '심의 시각 ' + timeText(base);
    }

    var list = $('axisList');
    list.innerHTML = '';
    r.axes.forEach(function (a) {
      var isRegret = a.key === 'regret';
      var row = document.createElement('div');
      row.className = 'axis';
      var name = document.createElement('span');
      name.className = 'axis-name';
      name.textContent = a.label;
      var track = document.createElement('span');
      track.className = 'axis-track';
      var f = document.createElement('span');
      f.className = 'axis-fill ' + lvClass(a.value, isRegret) + (isRegret ? ' regret' : '');
      f.style.width = '0%';
      track.appendChild(f);
      var val = document.createElement('span');
      val.className = 'axis-value';
      val.textContent = isRegret ? a.value + '%' : a.value;
      row.appendChild(name); row.appendChild(track); row.appendChild(val);
      list.appendChild(row);
      setTimeout(function () { f.style.width = Math.max(2, a.value) + '%'; }, 60);
    });

    var notes = $('notesList');
    notes.innerHTML = '';
    r.notes.forEach(function (n) {
      var li = document.createElement('li');
      li.textContent = n;
      notes.appendChild(li);
    });

    $('proLine').textContent = r.proLine;
    $('conLine').textContent = r.conLine;

    $('convHours').textContent = r.conv.hours > 0 ? r.conv.hoursText : '—';
    $('convHourly').textContent = r.conv.hourly > 0
      ? '내 시급 ' + E.won(r.conv.hourly) + '원'
      : '한 달 수입을 넣으면 계산됩니다';
    $('convChicken').textContent = r.conv.chickenText + '마리';
    $('convUse').textContent = r.costPerUseText;
    $('convUseSub').textContent = r.freqLabel + ' 기준 · 연 ' + (r.freq === 'daily' ? 300 : r.freq === 'weekly' ? 75 : r.freq === 'monthly' ? 18 : 4) + '회';
    $('convCoffee').textContent = r.conv.coffee + '잔';
  }

  /* ---------- 기록 ---------- */
  function pushHistory(input) {
    var list = readJSON(KEY_HISTORY, []);
    if (!Array.isArray(list)) list = [];
    // 같은 물건을 5분 안에 다시 심의하면 중복 저장하지 않는다
    var head = list[0];
    var dup = head && head.input && head.input.name === input.name &&
      head.input.price === input.price && Math.abs(Date.now() - head.ts) < 5 * 60 * 1000;
    if (!dup) {
      list.unshift({ ts: Date.now(), input: input });
      if (list.length > HISTORY_MAX) list = list.slice(0, HISTORY_MAX);
      writeJSON(KEY_HISTORY, list);
    }
    renderHistory();
  }

  function renderHistory() {
    var list = readJSON(KEY_HISTORY, []);
    if (!Array.isArray(list)) list = [];
    var ul = $('historyList');
    ul.innerHTML = '';
    $('historyEmpty').hidden = list.length > 0;
    $('historyCount').textContent = list.length;
    $('clearHistoryBtn').hidden = list.length === 0;
    list.forEach(function (item, idx) {
      var r;
      try { r = E.judge(item.input); } catch (e) { return; }
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'hitem';
      b.dataset.idx = idx;
      var badge = document.createElement('span');
      badge.className = 'hbadge ' + (r.tone === 'ok' ? 'ok' : r.tone === 'warn' ? 'warn' : 'bad');
      badge.textContent = r.verdictShort;
      var body = document.createElement('span');
      body.className = 'hbody';
      var nm = document.createElement('span');
      nm.className = 'hname';
      nm.textContent = item.input.name || '(이름 없음)';
      var meta = document.createElement('span');
      meta.className = 'hmeta';
      meta.textContent = E.won(item.input.price) + '원 · ' + timeText(item.ts);
      body.appendChild(nm); body.appendChild(meta);
      var sc = document.createElement('span');
      sc.className = 'hscore';
      sc.textContent = r.score;
      b.appendChild(badge); b.appendChild(body); b.appendChild(sc);
      b.addEventListener('click', function () {
        var saved = readJSON(KEY_HISTORY, [])[idx];
        if (!saved) return;
        var rr = E.judge(saved.input);
        rr.ts = saved.ts;
        state.current = rr;
        render(rr);
        $('formScreen').hidden = true;
        $('verdictScreen').hidden = false;
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  /* ---------- 토스트 ---------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  /* ---------- 이미지 ---------- */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrap(ctx, text, maxWidth, maxLines) {
    var chars = String(text).split('');
    var lines = [];
    var cur = '';
    for (var i = 0; i < chars.length; i++) {
      var test = cur + chars[i];
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = chars[i];
        if (lines.length === maxLines) { cur = ''; break; }
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) lines = lines.slice(0, maxLines);
    if (lines.length === maxLines) {
      var last = lines[maxLines - 1];
      if (ctx.measureText(last).width > maxWidth - 24) {
        while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
        lines[maxLines - 1] = last + '…';
      }
    }
    return lines;
  }

  function paintBackground(ctx, W, H) {
    // 종이 배경
    ctx.fillStyle = '#f6f2e8';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e2dac6';
    ctx.lineWidth = 2;
    for (var gy = 40; gy < H; gy += 44) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }
    // 프레임
    ctx.strokeStyle = '#1b2a4a';
    ctx.lineWidth = 6;
    roundRect(ctx, 40, 40, W - 80, H - 80, 28);
    ctx.stroke();
  }

  function drawCard(r) {
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    paintBackground(ctx, W, H);

    // 내용이 길면(긴 물건 이름·여러 줄 한줄평) 판결문이 프레임을 넘지 않도록 통째로 비율 축소한다
    var probe = document.createElement('canvas');
    probe.width = W; probe.height = H;
    var bottom = paintContent(probe.getContext('2d'), r, W, H);
    var S = Math.min(1, (H - 96) / Math.max(bottom, 1));
    if (S < 0.72) S = 0.72;
    ctx.save();
    ctx.translate(W / 2, 0);
    ctx.scale(S, S);
    ctx.translate(-W / 2, 0);
    paintContent(ctx, r, W, H);
    ctx.restore();
    cv.__bottom = bottom;
    cv.__scale = S;
    return cv;
  }

  function paintContent(ctx, r, W, H) {
    var FAM = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",-apple-system,sans-serif';
    var tone = r.tone === 'ok' ? '#0f7a4f' : r.tone === 'warn' ? '#9a5b06' : '#b91c1c';
    var toneSoft = r.tone === 'ok' ? '#e4f5ed' : r.tone === 'warn' ? '#fff3dd' : '#fdeaea';

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    // 헤더
    ctx.fillStyle = '#9a7420';
    ctx.font = '700 30px ' + FAM;
    ctx.fillText('소 비   참 견   위 원 회', 84, 86);
    ctx.fillStyle = '#1b2a4a';
    ctx.font = '900 62px ' + FAM;
    ctx.fillText('심의 판결문', 82, 132);
    ctx.fillStyle = '#69748a';
    ctx.font = '500 26px ' + FAM;
    ctx.fillText(timeText(r.ts || Date.now()) + ' 심의', 84, 214);

    // 판결 스탬프 (오른쪽 위, 회전)
    ctx.save();
    ctx.translate(W - 210, 150);
    ctx.rotate(-7 * Math.PI / 180);
    ctx.strokeStyle = tone;
    ctx.lineWidth = 7;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    var sw = 300, sh = 108;
    roundRect(ctx, -sw / 2, -sh / 2, sw, sh, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tone;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px ' + FAM;
    ctx.fillText(r.verdictLabel, 0, 4);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#cfc6b0';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(84, 276); ctx.lineTo(W - 84, 276); ctx.stroke();
    ctx.setLineDash([]);

    // 물건 + 가격
    ctx.fillStyle = '#111827';
    ctx.font = '900 50px ' + FAM;
    var nameLines = wrap(ctx, r.name || '(이름 없음)', W - 200, 2);
    var ny = 310;
    nameLines.forEach(function (line) {
      ctx.fillText(line, 84, ny);
      ny += 62;
    });
    ctx.fillStyle = '#1b2a4a';
    ctx.font = '900 76px ' + FAM;
    ctx.fillText(r.priceText, 84, ny + 6);
    var priceW = ctx.measureText(r.priceText).width;
    ctx.fillStyle = '#69748a';
    ctx.font = '600 26px ' + FAM;
    ctx.fillText('월 수입의 ' + r.ratioPct + '%', 84 + priceW + 20, ny + 52);
    var y = ny + 116;

    // 4축
    var barX = 300, barW = 560, barH = 18;
    r.axes.forEach(function (a) {
      var isRegret = a.key === 'regret';
      ctx.fillStyle = '#3f4a5a';
      ctx.font = '800 28px ' + FAM;
      ctx.textBaseline = 'middle';
      ctx.fillText(a.label, 84, y + barH / 2);
      ctx.fillStyle = '#e4ddcc';
      roundRect(ctx, barX, y, barW, barH, 9);
      ctx.fill();
      var c = isRegret
        ? (a.value >= 60 ? '#b91c1c' : a.value >= 35 ? '#9a5b06' : '#0f7a4f')
        : (a.value >= 65 ? '#0f7a4f' : a.value >= 40 ? '#9a5b06' : '#b91c1c');
      ctx.fillStyle = c;
      roundRect(ctx, barX, y, Math.max(14, barW * a.value / 100), barH, 9);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = '900 28px ' + FAM;
      ctx.textAlign = 'right';
      ctx.fillText(isRegret ? a.value + '%' : String(a.value), W - 90, y + barH / 2);
      ctx.textAlign = 'left';
      y += 52;
    });

    y += 6;
    // 총점
    ctx.fillStyle = toneSoft;
    roundRect(ctx, 84, y, W - 168, 92, 16);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = '800 30px ' + FAM;
    ctx.textBaseline = 'middle';
    ctx.fillText('위원회 총점', 116, y + 46);
    ctx.textAlign = 'right';
    ctx.fillStyle = tone;
    ctx.font = '900 52px ' + FAM;
    ctx.fillText(r.score + ' / 100', W - 116, y + 46);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    y += 118;

    // 위원 한줄평
    function memberBlock(title, text, color, bg) {
      ctx.fillStyle = bg;
      var lines = (function () {
        ctx.font = '700 30px ' + FAM;
        return wrap(ctx, text, W - 240, 3);
      })();
      var h = 58 + lines.length * 42 + 16;
      roundRect(ctx, 84, y, W - 168, h, 16);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.font = '900 24px ' + FAM;
      ctx.fillText(title, 112, y + 18);
      ctx.fillStyle = '#1d2534';
      ctx.font = '700 30px ' + FAM;
      var ty = y + 54;
      lines.forEach(function (line) {
        ctx.fillText(line, 112, ty);
        ty += 42;
      });
      y += h + 16;
    }
    memberBlock('찬성 위원 · 오늘의 행복 담당', r.proLine, '#0f7a4f', '#eaf6f0');
    memberBlock('반대 위원 · 통장 수호 담당', r.conLine, '#b91c1c', '#fdeeee');

    // 환산
    y += 2;
    var boxW = (W - 168 - 20) / 2;
    function convBox(x, label, value, sub) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e2dac6';
      ctx.lineWidth = 2;
      roundRect(ctx, x, y, boxW, 118, 14);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#69748a';
      ctx.font = '800 22px ' + FAM;
      ctx.fillText(label, x + 24, y + 18);
      ctx.fillStyle = '#111827';
      ctx.font = '900 38px ' + FAM;
      ctx.fillText(value, x + 24, y + 50);
      ctx.fillStyle = '#69748a';
      ctx.font = '600 20px ' + FAM;
      ctx.fillText(sub, x + 24, y + 94);
    }
    convBox(84, '내 시급 기준', r.conv.hours > 0 ? r.conv.hoursText : '—', r.conv.hourly > 0 ? '시급 ' + E.won(r.conv.hourly) + '원' : '수입 미입력');
    convBox(84 + boxW + 20, '치킨으로 치면', r.conv.chickenText + '마리', '1마리 23,000원 기준');
    y += 138;

    // 바닥글
    ctx.strokeStyle = '#cfc6b0';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(84, y + 6); ctx.lineTo(W - 84, y + 6); ctx.stroke();
    ctx.fillStyle = '#1b2a4a';
    ctx.font = '900 30px ' + FAM;
    ctx.fillText('spend-court.pages.dev', 84, y + 26);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#69748a';
    ctx.font = '700 26px ' + FAM;
    ctx.fillText('앱팩 · 소비 참견 위원회', W - 84, y + 28);
    ctx.textAlign = 'left';

    return y + 74;
  }

  function fileName() {
    var d = new Date();
    var p = function (n) { return ('0' + n).slice(-2); };
    return 'spend-court-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.png';
  }

  function saveImage() {
    if (!state.current) return;
    try {
      var cv = drawCard(state.current);
      cv.toBlob(function (blob) {
        if (!blob) { toast('이미지를 만들지 못했습니다.'); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = fileName();
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        toast('판결문 이미지를 저장했습니다.');
      }, 'image/png');
    } catch (e) {
      toast('이미지를 만들지 못했습니다.');
    }
  }

  function canvasBlob(cb) {
    try { drawCard(state.current).toBlob(cb, 'image/png'); } catch (e) { cb(null); }
  }

  function share() {
    if (!state.current) return;
    var text = E.copyText(state.current);
    canvasBlob(function (blob) {
      var nav = navigator;
      if (blob && nav.canShare && nav.canShare({ files: [new File([blob], fileName(), { type: 'image/png' })] })) {
        nav.share({
          files: [new File([blob], fileName(), { type: 'image/png' })],
          text: text
        }).catch(function () { copy(text); });
      } else {
        copy(text);
      }
    });
  }

  function copy(text) {
    var done = function () { toast('판결문을 복사했습니다. 붙여넣기 하세요.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text, done); });
    } else {
      legacyCopy(text, done);
    }
  }
  function legacyCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch (e) { toast('복사에 실패했습니다. 길게 눌러 직접 복사해 주세요.'); }
  }

  /* ---------- 광고 빈칸 접기 ---------- */
  function collapseAds(final) {
    var noScript = typeof window.adsbygoogle === 'undefined';
    var ads = document.querySelectorAll('.ad');
    Array.prototype.forEach.call(ads, function (ad) {
      var ins = ad.querySelector('ins.adsbygoogle');
      if (!ins) { ad.classList.add('unfilled'); return; }
      var status = ins.getAttribute('data-ad-status');
      var h = ins.getBoundingClientRect().height;
      if (status === 'filled' && h >= 8) { ad.classList.remove('unfilled'); return; }
      if (status === 'unfilled') { ad.classList.add('unfilled'); return; }
      // 상태가 끝내 없으면 스크립트가 막혔거나 응답이 없는 것 — 빈 박스를 남기지 않는다
      if (!status && (final || noScript)) ad.classList.add('unfilled');
    });
  }

  /* ---------- 초기화 ---------- */
  function init() {
    buildChips();
    buildSeg('freqSeg', 'freq', E.FREQ);
    buildSeg('altSeg', 'alt', E.ALT);
    loadDraft();
    bindMoney($('price'));
    bindMoney($('income'));
    $('itemName').addEventListener('input', saveDraft);
    $('startBtn').addEventListener('click', judgeNow);
    $('saveImgBtn').addEventListener('click', saveImage);
    $('shareBtn').addEventListener('click', share);
    $('copyBtn').addEventListener('click', function () {
      if (state.current) copy(E.copyText(state.current));
    });
    $('againBtn').addEventListener('click', function () {
      $('verdictScreen').hidden = true;
      $('formScreen').hidden = false;
      window.scrollTo({ top: 0, behavior: 'auto' });
      $('itemName').focus();
    });
    $('clearHistoryBtn').addEventListener('click', function () {
      if (!window.confirm('심의 기록을 모두 지울까요?')) return;
      writeJSON(KEY_HISTORY, []);
      renderHistory();
      toast('기록을 지웠습니다.');
    });
    $('judgeForm').addEventListener('submit', function (e) { e.preventDefault(); judgeNow(); });
    renderHistory();

    setTimeout(collapseAds, 2500);
    setTimeout(function () { collapseAds(true); }, 6000);
    var mo = new MutationObserver(collapseAds);
    Array.prototype.forEach.call(document.querySelectorAll('ins.adsbygoogle'), function (ins) {
      mo.observe(ins, { attributes: true, attributeFilter: ['data-ad-status', 'style'] });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.SpendCourtApp = { drawCard: drawCard, judgeNow: judgeNow, state: state };
})();
