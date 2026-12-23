/* 대출 갈아타기 계산기 — 화면 연결, SVG 차트, 복사·공유 */
(function () {
  'use strict';

  var LC = window.LoanCalc;
  var SITE_URL = 'https://carghdbs-ui.github.io/loan-refinance-calc/';
  var DEFAULTS = {
    balanceManwon: '30000', oldRate: '4.5', months: '360', method: 'annuity',
    feeRate: '0.7', newRate: '3.5', extraCostManwon: '50'
  };

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    balance: $('balance'), oldRate: $('oldRate'), months: $('months'), method: $('method'),
    feeRate: $('feeRate'), newRate: $('newRate'), extraCost: $('extraCost'),
    balanceWon: $('balance-won'), feeWon: $('fee-won'), extraWon: $('extra-won'),
    result: $('result'), toast: $('toast'), reset: $('resetBtn')
  };
  var lastResult = null;

  /* ---------- 숫자 포맷 ---------- */
  function toNum(v) { return Number(String(v == null ? '' : v).replace(/[,\s]/g, '')); }
  function roundWon(n) { return Math.round(n); }
  function fmtWon(n) { return roundWon(n).toLocaleString('ko-KR') + '원'; }
  function fmtSigned(n) {
    var v = roundWon(n);
    if (v === 0) return '0원';
    return (v > 0 ? '+' : '−') + Math.abs(v).toLocaleString('ko-KR') + '원';
  }
  function fmtPct(v) {
    return (Math.round(v * 100) / 100).toLocaleString('ko-KR') + '%';
  }
  function wonToKorean(won) {
    won = Math.round(won);
    if (won <= 0) return '0원';
    var eok = Math.floor(won / 1e8);
    var man = Math.floor((won % 1e8) / 1e4);
    var rest = won % 1e4;
    var parts = [];
    if (eok) parts.push(eok.toLocaleString('ko-KR') + '억');
    if (man) parts.push(man.toLocaleString('ko-KR') + '만');
    if (rest) parts.push(rest.toLocaleString('ko-KR'));
    var hasBig = eok || man;
    return parts.join(' ') + (hasBig ? ' 원' : '원');
  }
  function fmtShort(won) {
    if (won >= 1e8) {
      var e = won / 1e8;
      return (e >= 10 ? Math.round(e).toLocaleString('ko-KR') : (Math.round(e * 10) / 10).toLocaleString('ko-KR')) + '억';
    }
    if (won >= 1e4) return Math.round(won / 1e4).toLocaleString('ko-KR') + '만';
    return Math.round(won).toLocaleString('ko-KR') + '원';
  }
  function fmtMonths(m) {
    if (m >= 12) {
      var y = Math.floor(m / 12), r = m % 12;
      return y + '년' + (r ? ' ' + r + '개월' : '');
    }
    return m + '개월';
  }

  /* ---------- 폼 읽기 ---------- */
  function readForm() {
    return {
      balanceManwon: els.balance.value.trim(),
      oldRate: els.oldRate.value.trim(),
      months: els.months.value.trim(),
      method: els.method.value,
      feeRate: els.feeRate.value.trim(),
      newRate: els.newRate.value.trim(),
      extraCostManwon: els.extraCost.value.trim()
    };
  }

  // 오류 키(calc.js) → [입력 요소, 오류 메시지 id]
  var INPUTS = {
    balanceManwon: ['balance', 'balance'], oldRate: ['oldRate', 'oldRate'], months: ['months', 'months'],
    method: ['method', 'method'], feeRate: ['feeRate', 'feeRate'], newRate: ['newRate', 'newRate'],
    extraCostManwon: ['extraCost', 'extraCost']
  };

  function showErrors(errors) {
    Object.keys(INPUTS).forEach(function (k) {
      var input = els[INPUTS[k][0]];
      var msg = document.getElementById('err-' + INPUTS[k][1]);
      var row = input ? input.closest('.input-row') : null;
      if (errors && errors[k]) {
        if (msg) msg.textContent = errors[k];
        if (row) row.classList.add('has-error');
      } else {
        if (msg) msg.textContent = '';
        if (row) row.classList.remove('has-error');
      }
    });
  }

  function updateSideLines(raw) {
    var b = toNum(raw.balanceManwon);
    if (isFinite(b) && b > 0 && b <= LC.LIMITS.balanceManwon[1]) {
      els.balanceWon.textContent = '= ' + fmtWon(b * 10000) + ' (' + wonToKorean(b * 10000) + ')';
    } else { els.balanceWon.textContent = ''; }

    var f = toNum(raw.feeRate);
    if (isFinite(f) && f >= 0 && b > 0 && b <= LC.LIMITS.balanceManwon[1] && f <= LC.LIMITS.feeRate[1]) {
      els.feeWon.textContent = '중도상환수수료 ≈ ' + fmtWon(b * 10000 * f / 100);
    } else { els.feeWon.textContent = ''; }

    var c = toNum(raw.extraCostManwon);
    if (isFinite(c) && c >= 0 && c <= LC.LIMITS.extraCostManwon[1]) {
      els.extraWon.textContent = '= ' + fmtWon(c * 10000) + (c > 0 ? ' (' + wonToKorean(c * 10000) + ')' : '');
    } else { els.extraWon.textContent = ''; }
  }

  /* ---------- URL ---------- */
  function buildQuery(raw) {
    var p = new URLSearchParams();
    p.set('b', raw.balanceManwon);
    p.set('r1', raw.oldRate);
    p.set('n', raw.months);
    p.set('m', raw.method);
    p.set('f', raw.feeRate);
    p.set('r2', raw.newRate);
    p.set('c', raw.extraCostManwon);
    return p.toString();
  }
  function shareUrl() {
    return SITE_URL + '?' + buildQuery(readForm());
  }
  function syncUrl() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    try {
      history.replaceState(null, '', location.pathname + '?' + buildQuery(readForm()));
    } catch (e) { /* 무시 */ }
  }
  function applyQuery() {
    var p = new URLSearchParams(location.search);
    if (!p.has('b') && !p.has('r1') && !p.has('r2')) return false;
    var map = { b: 'balance', r1: 'oldRate', n: 'months', m: 'method', f: 'feeRate', r2: 'newRate', c: 'extraCost' };
    Object.keys(map).forEach(function (k) {
      if (p.has(k)) {
        var field = map[k], val = p.get(k);
        if (field === 'method') { if (LC.METHODS.hasOwnProperty(val)) els.method.value = val; }
        else els[field].value = val;
      }
    });
    return true;
  }

  /* ---------- 차트 ---------- */
  function niceStep(v) {
    if (!(v > 0)) return 1;
    var exp = Math.pow(10, Math.floor(Math.log10(v)));
    var f = v / exp;
    var nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nf * exp;
  }
  function pickMonthStep(n) {
    var candidates = [1, 2, 3, 6, 12, 24, 36, 60, 120, 240, 360, 600];
    for (var i = 0; i < candidates.length; i++) {
      if (n / candidates[i] <= 5) return candidates[i];
    }
    return 600;
  }

  function chartData(res) {
    var n = res.input.months;
    var oldCum = [0], newCum = [0];
    for (var i = 0; i < n; i++) {
      oldCum.push(oldCum[i] + res.old.schedule[i].interest);
      newCum.push(newCum[i] + res.new.schedule[i].interest);
    }
    return { n: n, oldCum: oldCum, newCum: newCum };
  }

  // width: 실제 컨테이너 폭(px). 좁은 화면(모바일)에서는 글자가 작아지지 않게 판형·여백을 줄인다.
  function buildChartSvg(res, width) {
    var compact = width < 520;
    var W = Math.max(280, Math.round(width || 660));
    var H = compact ? 252 : 330;
    var L = compact ? 46 : 58, R = compact ? 14 : 66, T = compact ? 24 : 20, B = compact ? 34 : 40;
    var fs = compact ? 12 : 12.5;
    var d = chartData(res), n = d.n;

    var maxVal = Math.max(d.oldCum[n], d.newCum[n], 1);
    var step = niceStep(maxVal / 4);
    var maxY = step * Math.ceil(maxVal / step * 1.000001);
    if (maxY < maxVal) maxY += step;
    var ticks = Math.round(maxY / step);

    var plotW = W - L - R, plotH = H - T - B;
    function px(m) { return L + plotW * (m / n); }
    function py(v) { return T + plotH * (1 - v / maxY); }
    var f1 = function (v) { return (Math.round(v * 10) / 10).toString(); };

    var s = [];
    s.push('<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-labelledby="chart-title chart-desc" preserveAspectRatio="xMidYMid meet">');
    s.push('<title id="chart-title">남은 기간 누적 이자 비교 차트</title>');
    s.push('<desc id="chart-desc">지금 대출의 누적 이자는 ' + fmtWon(d.oldCum[n]) + ', 갈아탈 대출은 ' + fmtWon(d.newCum[n]) + '입니다.</desc>');

    // 가로 격자 + y축 라벨
    for (var t = 0; t <= ticks; t++) {
      var v = t * step, y = py(v);
      s.push('<line x1="' + L + '" y1="' + f1(y) + '" x2="' + (W - R) + '" y2="' + f1(y) + '" stroke="' + (t === 0 ? '#b9ae96' : '#e6dfd0') + '" stroke-width="1"/>');
      s.push('<text x="' + (L - 7) + '" y="' + f1(y + 4) + '" text-anchor="end" font-size="' + fs + '" fill="#6a6353">' + fmtShort(v) + '</text>');
    }
    // x축 눈금
    var mStep = pickMonthStep(n);
    for (var m = 0; m <= n; m += mStep) {
      var xx = px(m);
      s.push('<line x1="' + f1(xx) + '" y1="' + (H - B) + '" x2="' + f1(xx) + '" y2="' + (H - B + 4) + '" stroke="#b9ae96" stroke-width="1"/>');
      var anchor = (m === 0) ? 'start' : (m + mStep > n && m !== n ? 'end' : (m === n ? 'end' : 'middle'));
      var tx = m === 0 ? xx - 2 : (anchor === 'end' ? xx + 2 : xx);
      s.push('<text x="' + f1(tx) + '" y="' + (H - B + 17) + '" text-anchor="' + anchor + '" font-size="' + fs + '" fill="#6a6353">' + (m === 0 ? '0' : fmtMonths(m).replace(/\s/g, '')) + '</text>');
    }
    if (!compact) {
      s.push('<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="11.5" fill="#8a8373">남은 기간</text>');
    }

    // 선 경로
    function pathOf(arr) {
      var out = 'M' + f1(px(0)) + ' ' + f1(py(arr[0]));
      for (var i = 1; i <= n; i++) out += ' L' + f1(px(i)) + ' ' + f1(py(arr[i]));
      return out;
    }
    var oldPath = pathOf(d.oldCum), newPath = pathOf(d.newCum);

    // 절감 면적(두 선 사이)
    if (d.newCum[n] < d.oldCum[n]) {
      var area = oldPath;
      for (var k = n; k >= 0; k--) area += ' L' + f1(px(k)) + ' ' + f1(py(d.newCum[k]));
      area += ' Z';
      s.push('<path d="' + area + '" fill="rgba(28,92,72,0.12)" stroke="none"/>');
    }

    // 손익분기 세로선
    if (res.breakEvenMonth) {
      var bx = px(res.breakEvenMonth);
      s.push('<line x1="' + f1(bx) + '" y1="' + T + '" x2="' + f1(bx) + '" y2="' + (H - B) + '" stroke="#a56a1f" stroke-width="1.4" stroke-dasharray="5 4"/>');
      var bAnchor = bx > W * 0.62 ? 'end' : 'start', btx = bx + (bAnchor === 'end' ? -6 : 6);
      s.push('<text x="' + f1(btx) + '" y="' + (T + 12) + '" text-anchor="' + bAnchor + '" font-size="' + (compact ? 12.5 : 12.5) + '" font-weight="700" fill="#8a5a17">손익분기 ' + res.breakEvenMonth + '개월</text>');
    }

    s.push('<path d="' + oldPath + '" fill="none" stroke="#1b2a4a" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>');
    s.push('<path d="' + newPath + '" fill="none" stroke="#1c5c48" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>');
    s.push('<circle cx="' + f1(px(n)) + '" cy="' + f1(py(d.oldCum[n])) + '" r="3.6" fill="#1b2a4a"/>');
    s.push('<circle cx="' + f1(px(n)) + '" cy="' + f1(py(d.newCum[n])) + '" r="3.6" fill="#1c5c48"/>');

    // 호버 안내선·점
    s.push('<line class="hover-line" x1="0" y1="' + T + '" x2="0" y2="' + (H - B) + '" stroke="#18223a" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>');
    s.push('<circle class="hover-dot-old" r="4.5" fill="#1b2a4a" stroke="#fffdf8" stroke-width="1.5" opacity="0"/>');
    s.push('<circle class="hover-dot-new" r="4.5" fill="#1c5c48" stroke="#fffdf8" stroke-width="1.5" opacity="0"/>');
    s.push('</svg>');

    return { svg: s.join(''), geom: { W: W, H: H, L: L, R: R, T: T, B: B, plotW: plotW, plotH: plotH, maxY: maxY }, data: d };
  }

  function readoutHtml(res, month, data) {
    var d = data || chartData(res);
    var m = month == null ? d.n : month;
    var save = d.oldCum[m] - d.newCum[m];
    var label = month == null ? '마지막 ' + m + '개월 차' : m + '개월 차';
    return label + ' · 지금 대출 누적 이자 <b>' + fmtWon(d.oldCum[m]) + '</b> → 갈아타면 <span class="r-new">' + fmtWon(d.newCum[m]) + '</span> · 누적 절감 <span class="r-save">' + fmtSigned(save) + '</span>';
  }

  function paintChart(res) {
    var wrap = els.result.querySelector('.chart-wrap');
    var readout = els.result.querySelector('.chart-readout');
    if (!wrap || !readout) return;
    var width = wrap.clientWidth || 600;
    var built = buildChartSvg(res, width);
    wrap.innerHTML = built.svg;
    readout.innerHTML = readoutHtml(res, null, built.data);

    var svg = wrap.querySelector('svg');
    var g = built.geom, d = built.data, n = d.n;
    var line = svg.querySelector('.hover-line');
    var dotOld = svg.querySelector('.hover-dot-old');
    var dotNew = svg.querySelector('.hover-dot-new');
    function px(m) { return g.L + g.plotW * (m / n); }
    function py(v) { return g.T + g.plotH * (1 - v / g.maxY); }

    function move(e) {
      var rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      var clientX = e.touches ? e.touches[0].clientX : e.clientX;
      var x = (clientX - rect.left) / rect.width * g.W;
      var ratio = (x - g.L) / g.plotW;
      var m = Math.max(1, Math.min(n, Math.round(ratio * n)));
      var cx = px(m);
      line.setAttribute('x1', cx); line.setAttribute('x2', cx); line.setAttribute('opacity', '1');
      dotOld.setAttribute('cx', cx); dotOld.setAttribute('cy', py(d.oldCum[m])); dotOld.setAttribute('opacity', '1');
      dotNew.setAttribute('cx', cx); dotNew.setAttribute('cy', py(d.newCum[m])); dotNew.setAttribute('opacity', '1');
      readout.innerHTML = readoutHtml(res, m, d);
    }
    function leave() {
      line.setAttribute('opacity', '0');
      dotOld.setAttribute('opacity', '0');
      dotNew.setAttribute('opacity', '0');
      readout.innerHTML = readoutHtml(res, null, d);
    }
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointerleave', leave);
    svg.addEventListener('pointercancel', leave);
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (!lastResult) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (lastResult) paintChart(lastResult); }, 120);
  });

  /* ---------- 결과 렌더 ---------- */
  var VERDICT_LABEL = { switch: '갈아타기 유리', uncertain: '애매함', maintain: '유지 유리' };

  function verdictText(res) {
    var be = res.breakEvenMonth;
    if (res.verdict === 'switch') {
      return '갈아타기 비용 ' + fmtWon(res.switchCost) + '을 <b>' + be + '개월</b> 만에 뽑고, 남은 ' + res.input.months + '개월 동안 이자를 <b>' + fmtWon(res.interestSaving) + '</b> 아낍니다.';
    }
    if (res.verdict === 'uncertain') {
      return '이자는 ' + fmtWon(res.interestSaving) + ' 아끼지만 비용을 회수하는 데 <b>' + be + '개월</b>이 걸려, 남은 기간의 1/3을 넘습니다. 금리 차가 더 벌어지거나 비용이 줄면 다시 계산해 보세요.';
    }
    if (res.interestSaving <= 0) {
      return '새 금리(연 ' + fmtPct(res.input.newRate) + ')가 지금 금리(연 ' + fmtPct(res.input.oldRate) + ')보다 낮지 않아 아끼는 이자가 없습니다. 지금 조건을 유지하는 편이 낫습니다.';
    }
    return '남은 기간 동안 아끼는 이자 ' + fmtWon(res.interestSaving) + '보다 갈아타는 비용 ' + fmtWon(res.switchCost) + '이 커서, 남은 기간 안에는 본전을 뽑지 못합니다.';
  }

  function renderResult(res) {
    if (!res || !res.ok) {
      lastResult = null;
      els.result.innerHTML = '<p class="result-empty">입력값을 확인하면 결과가 여기에 바로 표시됩니다.</p>';
      return;
    }
    lastResult = res;
    var i = res.input;
    var be = res.breakEvenMonth;
    var netClass = res.netBenefit > 0 ? '' : (res.netBenefit < 0 ? 'neg' : '');
    var pctBe = be ? Math.round(be / i.months * 100) : null;

    var paymentChangeClass = res.monthlyPaymentChange < 0 ? 'good' : (res.monthlyPaymentChange > 0 ? 'bad' : '');
    var savingClass = res.interestSaving > 0 ? 'good' : (res.interestSaving < 0 ? 'bad' : '');

    var methodWord = i.method === 'annuity' ? '매월 상환액' : (i.method === 'equalPrincipal' ? '첫 달 상환액' : '매월 이자');
    var tableCaption = i.method === 'bullet'
      ? '만기일시는 매월 이자만 내고 마지막 달에 원금 전액(' + fmtWon(i.balance) + ')을 갚습니다. 총 상환액에 원금이 포함되어 있습니다.'
      : (i.method === 'equalPrincipal' ? '원금균등은 매달 원금이 같아 상환액이 매달 조금씩 줄어듭니다. 월 상환액은 첫 달 기준입니다.' : '원리금균등은 매달 상환액이 같습니다.');

    function row(label, a, b, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td>' + label + '</td><td data-label="지금">' + a + '</td><td data-label="갈아탈">' + b + '</td></tr>';
    }

    var html = '';
    html += '<div class="result-card">';
    // 판정 배너
    html += '<div class="verdict ' + res.verdict + '">';
    html += '<span class="badge">' + VERDICT_LABEL[res.verdict] + '</span>';
    html += '<div class="verdict-text"><p>' + verdictText(res) + '</p></div>';
    html += '<div class="verdict-net"><small>갈아타기 비용까지 빼면</small><strong class="' + netClass + '">' + fmtSigned(res.netBenefit) + '</strong></div>';
    html += '</div>';

    // 핵심 수치 4개
    html += '<div class="stats">';
    html += '<div class="stat"><p class="stat-label">월 상환액 변화 (첫 달)</p><p class="stat-value ' + paymentChangeClass + '">' + fmtSigned(res.monthlyPaymentChange) + '</p><p class="stat-sub">지금 <b>' + fmtWon(res.old.firstPayment) + '</b> → 갈아타면 <b>' + fmtWon(res.new.firstPayment) + '</b></p></div>';
    html += '<div class="stat"><p class="stat-label">남은 기간 총 이자 절감</p><p class="stat-value ' + savingClass + '">' + fmtSigned(res.interestSaving) + '</p><p class="stat-sub">지금 <b>' + fmtWon(res.old.totalInterest) + '</b> → 갈아타면 <b>' + fmtWon(res.new.totalInterest) + '</b></p></div>';
    html += '<div class="stat"><p class="stat-label">갈아타기 비용</p><p class="stat-value">' + fmtWon(res.switchCost) + '</p><p class="stat-sub">중도상환수수료 <b>' + fmtWon(res.prepayFee) + '</b> + 부대비용 <b>' + fmtWon(res.extraCost) + '</b></p></div>';
    html += '<div class="stat"><p class="stat-label">손익분기 개월</p><p class="stat-value">' + (be ? be + '개월' : '회수 불가') + '</p><p class="stat-sub">' + (be ? '남은 기간의 <b>' + pctBe + '%</b> 지점 · 이 달부터 순이익' : '남은 기간 안에 비용을 다 뽑지 못합니다') + '</p></div>';
    html += '</div>';

    // 차트
    html += '<div class="chart-block">';
    html += '<div class="chart-head"><h3>남은 기간 누적 이자 비교</h3><div class="legend"><span class="old"><i></i>지금 대출</span><span class="new"><i></i>갈아탈 대출</span><span class="gap"><i></i>절감액</span></div></div>';
    html += '<div class="chart-wrap"></div>';
    html += '<p class="chart-readout" id="chart-readout">' + readoutHtml(res, null) + '</p>';
    html += '</div>';

    // 비교 표
    html += '<div class="table-block"><h3>나란히 비교</h3><div class="table-scroll"><table>';
    html += '<caption>' + tableCaption + '</caption>';
    html += '<thead><tr><th scope="col">항목</th><th scope="col" class="old-col">지금 대출</th><th scope="col" class="new-col">갈아탈 대출</th></tr></thead><tbody>';
    html += row('연 금리', '연 ' + fmtPct(i.oldRate), '연 ' + fmtPct(i.newRate));
    html += row(methodWord, fmtWon(res.old.firstPayment), fmtWon(res.new.firstPayment));
    html += row('첫 달 이자', fmtWon(res.old.schedule[0].interest), fmtWon(res.new.schedule[0].interest));
    html += row('남은 기간 총 이자 (' + i.months + '개월)', fmtWon(res.old.totalInterest), fmtWon(res.new.totalInterest));
    html += row('원금 합계', fmtWon(res.old.totalPrincipal), fmtWon(res.new.totalPrincipal));
    html += row('중도상환수수료·부대비용 포함 총 지출', fmtWon(res.old.totalPayment), fmtWon(res.new.totalPayment + res.switchCost), 'total');
    html += '</tbody></table></div></div>';

    // 버튼
    html += '<div class="actions">';
    html += '<button type="button" class="btn" data-action="copy-result">' + ICON_COPY + '결과 복사</button>';
    html += '<button type="button" class="btn secondary" data-action="copy-link">' + ICON_LINK + '링크 복사</button>';
    html += '<p class="actions-note">링크에는 입력한 숫자가 담겨, 받은 사람도 같은 조건으로 바로 계산해 볼 수 있습니다.</p>';
    html += '</div>';
    html += '</div>';

    els.result.innerHTML = html;
    paintChart(res);
  }

  var ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
  var ICON_LINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';

  /* ---------- 결과 텍스트 ---------- */
  function resultText(res) {
    var i = res.input;
    var lines = [];
    lines.push('🧮 대출 갈아타기 계산 결과 (2026)');
    lines.push('잔액 ' + wonToKorean(i.balance) + ' · ' + i.methodLabel + ' · 남은 기간 ' + i.months + '개월');
    lines.push('· 지금: 연 ' + fmtPct(i.oldRate) + ' → 월 ' + fmtWon(res.old.firstPayment) + ' · 총 이자 ' + fmtWon(res.old.totalInterest));
    lines.push('· 갈아타기: 연 ' + fmtPct(i.newRate) + ' → 월 ' + fmtWon(res.new.firstPayment) + ' · 총 이자 ' + fmtWon(res.new.totalInterest));
    lines.push('· 월 상환액: ' + fmtSigned(res.monthlyPaymentChange));
    lines.push('· 총 이자 절감: ' + fmtSigned(res.interestSaving));
    lines.push('· 갈아타기 비용: ' + fmtWon(res.switchCost) + ' (중도상환수수료 ' + fmtWon(res.prepayFee) + ' + 부대비용 ' + fmtWon(res.extraCost) + ')');
    lines.push('· 손익분기: ' + (res.breakEvenMonth ? res.breakEvenMonth + '개월' : '남은 기간 내 회수 불가') + ' · 순이익 ' + fmtSigned(res.netBenefit));
    lines.push('· 판정: ' + VERDICT_LABEL[res.verdict]);
    lines.push('직접 계산해 보기 → ' + shareUrl());
    lines.push('※ 참고용 추정치입니다. 실제 조건은 금융기관 약정을 확인하세요.');
    return lines.join('\n');
  }

  /* ---------- 복사 / 토스트 ---------- */
  var toastTimer = null;
  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 2400);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }
  function copyText(text, okMsg) {
    function done(ok) { toast(ok ? okMsg : '복사가 안 되었어요. 화면의 내용을 길게 눌러 복사해 주세요.'); }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
    } else {
      done(fallbackCopy(text));
    }
  }

  /* ---------- 상태 갱신 ---------- */
  function syncChips() {
    var cur = els.months.value.trim();
    var chips = document.querySelectorAll('.chip[data-months]');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', chips[i].getAttribute('data-months') === cur ? 'true' : 'false');
    }
  }

  function update() {
    var raw = readForm();
    updateSideLines(raw);
    syncChips();
    var res = LC.compare(raw);
    if (!res.ok) {
      showErrors(res.errors);
      renderResult(null);
      return;
    }
    showErrors(null);
    renderResult(res);
    syncUrl();
  }

  /* ---------- 이벤트 ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('#calcForm input, #calcForm select'), function (el) {
    el.addEventListener('input', update);
    el.addEventListener('change', update);
    if (el.tagName === 'INPUT') {
      // 숫자 입력칸은 포커스 시 전체 선택(모바일에서 지우기 편하게)
      el.addEventListener('focus', function () { setTimeout(function () { try { el.select(); } catch (e) {} }, 0); });
    }
  });

  document.querySelector('.chips').addEventListener('click', function (e) {
    var btn = e.target.closest('.chip[data-months]');
    if (!btn) return;
    els.months.value = btn.getAttribute('data-months');
    update();
  });

  els.reset.addEventListener('click', function () {
    els.balance.value = DEFAULTS.balanceManwon;
    els.oldRate.value = DEFAULTS.oldRate;
    els.months.value = DEFAULTS.months;
    els.method.value = DEFAULTS.method;
    els.feeRate.value = DEFAULTS.feeRate;
    els.newRate.value = DEFAULTS.newRate;
    els.extraCost.value = DEFAULTS.extraCostManwon;
    update();
    toast('예시 값으로 되돌렸어요');
  });

  els.result.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]');
    if (!btn || !lastResult) return;
    var action = btn.getAttribute('data-action');
    if (action === 'copy-result') copyText(resultText(lastResult), '계산 결과를 복사했어요');
    if (action === 'copy-link') copyText(shareUrl(), '계산 링크를 복사했어요');
  });

  /* ---------- 시작 ---------- */
  applyQuery();
  update();

  // 테스트·디버그용(화면에는 노출하지 않음)
  window.__loanCalcDebug = { resultText: function () { return lastResult ? resultText(lastResult) : null; }, shareUrl: shareUrl };
})();
