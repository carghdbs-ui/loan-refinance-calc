/*!
 * LoanCalc — 대출 갈아타기 이자 절감·중도상환 계산 엔진
 * 순수 함수만 두어 브라우저(window.LoanCalc)와 테스트에서 함께 쓴다.
 * 단위: 금액은 원(₩), 금리는 연 %(소수), 기간은 개월, 월 이자율 r = 연%/100/12.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LoanCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var METHODS = {
    annuity: '원리금균등',
    equalPrincipal: '원금균등',
    bullet: '만기일시'
  };

  var LIMITS = {
    balanceManwon: [1, 1000000],   // 1만원 ~ 100억원
    rate: [0, 30],                 // 연 0% ~ 30%
    months: [1, 600],              // 1개월 ~ 50년
    feeRate: [0, 5],               // 중도상환수수료율 0% ~ 5%
    extraCostManwon: [0, 100000]   // 부대비용 0 ~ 10억원
  };

  function monthlyRate(annualRatePct) { return annualRatePct / 100 / 12; }

  // 원리금균등 매월 상환액 A = P·r / (1 − (1+r)^−n)
  function annuityPayment(principal, r, n) {
    if (r === 0) return principal / n;
    return principal * r / (1 - Math.pow(1 + r, -n));
  }

  // 월별 상환 스케줄(원 단위, 반올림 없이 계산하고 마지막 회차에서 잔액을 정리)
  function schedule(loan) {
    var P = loan.principal, r = monthlyRate(loan.annualRate), n = loan.months, method = loan.method;
    var rows = [];
    var balance = P;
    var A = method === 'annuity' ? annuityPayment(P, r, n) : 0;
    var fixedPrincipal = method === 'equalPrincipal' ? P / n : 0;

    for (var m = 1; m <= n; m++) {
      var interest = balance * r;
      var principalPaid, payment;

      if (method === 'annuity') {
        if (m === n) {
          principalPaid = balance;
          payment = principalPaid + interest;
        } else {
          principalPaid = A - interest;
          payment = A;
        }
      } else if (method === 'equalPrincipal') {
        principalPaid = m === n ? balance : fixedPrincipal;
        payment = principalPaid + interest;
      } else { // 만기일시: 매월 이자만, 마지막 달에 원금 전액
        principalPaid = m === n ? balance : 0;
        payment = principalPaid + interest;
      }

      balance = m === n ? 0 : balance - principalPaid;
      rows.push({
        month: m,
        payment: payment,
        interest: interest,
        principalPaid: principalPaid,
        balance: balance
      });
    }
    return rows;
  }

  function summarize(loan) {
    var rows = schedule(loan);
    var totalPayment = 0, totalInterest = 0, totalPrincipal = 0, maxPayment = 0, minPayment = Infinity;
    for (var i = 0; i < rows.length; i++) {
      totalPayment += rows[i].payment;
      totalInterest += rows[i].interest;
      totalPrincipal += rows[i].principalPaid;
      if (rows[i].payment > maxPayment) maxPayment = rows[i].payment;
      if (rows[i].payment < minPayment) minPayment = rows[i].payment;
    }
    return {
      method: loan.method,
      months: loan.months,
      annualRate: loan.annualRate,
      principal: loan.principal,
      firstPayment: rows[0].payment,
      lastPayment: rows[rows.length - 1].payment,
      maxPayment: maxPayment,
      minPayment: minPayment,
      totalPayment: totalPayment,
      totalInterest: totalInterest,
      totalPrincipal: totalPrincipal,
      schedule: rows
    };
  }

  // 입력 검증: raw 는 화면 입력값(만원·%·개월) 그대로
  function validate(raw) {
    var errors = {};
    function num(v) { return typeof v === 'number' ? v : Number(String(v).replace(/[,\s]/g, '')); }

    var b = num(raw.balanceManwon), r1 = num(raw.oldRate), n = num(raw.months),
        f = num(raw.feeRate), r2 = num(raw.newRate), c = num(raw.extraCostManwon);

    if (!isFinite(b) || String(raw.balanceManwon).trim() === '') errors.balanceManwon = '대출 잔액을 입력해 주세요.';
    else if (b < LIMITS.balanceManwon[0] || b > LIMITS.balanceManwon[1]) errors.balanceManwon = '잔액은 1만원 ~ 100억원 사이로 입력해 주세요.';

    if (!isFinite(r1) || String(raw.oldRate).trim() === '') errors.oldRate = '지금 대출 금리를 입력해 주세요.';
    else if (r1 < LIMITS.rate[0] || r1 > LIMITS.rate[1]) errors.oldRate = '금리는 0 ~ 30% 사이로 입력해 주세요.';

    if (!isFinite(r2) || String(raw.newRate).trim() === '') errors.newRate = '갈아탈 대출 금리를 입력해 주세요.';
    else if (r2 < LIMITS.rate[0] || r2 > LIMITS.rate[1]) errors.newRate = '금리는 0 ~ 30% 사이로 입력해 주세요.';

    if (!isFinite(n) || String(raw.months).trim() === '') errors.months = '남은 기간을 입력해 주세요.';
    else if (Math.floor(n) !== n) errors.months = '남은 기간은 개월 단위 정수로 입력해 주세요.';
    else if (n < LIMITS.months[0] || n > LIMITS.months[1]) errors.months = '남은 기간은 1 ~ 600개월 사이로 입력해 주세요.';

    if (!METHODS.hasOwnProperty(raw.method)) errors.method = '상환 방식을 선택해 주세요.';

    if (!isFinite(f) || String(raw.feeRate).trim() === '') errors.feeRate = '중도상환수수료율을 입력해 주세요. (없으면 0)';
    else if (f < LIMITS.feeRate[0] || f > LIMITS.feeRate[1]) errors.feeRate = '수수료율은 0 ~ 5% 사이로 입력해 주세요.';

    if (!isFinite(c) || String(raw.extraCostManwon).trim() === '') errors.extraCostManwon = '부대비용을 입력해 주세요. (없으면 0)';
    else if (c < LIMITS.extraCostManwon[0] || c > LIMITS.extraCostManwon[1]) errors.extraCostManwon = '부대비용은 0 ~ 10억원 사이로 입력해 주세요.';

    return { ok: Object.keys(errors).length === 0, errors: errors };
  }

  /**
   * 갈아타기 비교 계산
   * input: { balanceManwon, oldRate, months, method, feeRate, newRate, extraCostManwon }
   */
  function compare(raw) {
    var v = validate(raw);
    if (!v.ok) return { ok: false, errors: v.errors };

    var balance = Number(String(raw.balanceManwon).replace(/[,\s]/g, '')) * 10000;
    var oldRate = Number(raw.oldRate);
    var newRate = Number(raw.newRate);
    var months = Number(raw.months);
    var feeRate = Number(raw.feeRate);
    var extraCost = Number(String(raw.extraCostManwon).replace(/[,\s]/g, '')) * 10000;
    var method = raw.method;

    var oldS = summarize({ principal: balance, annualRate: oldRate, months: months, method: method });
    var newS = summarize({ principal: balance, annualRate: newRate, months: months, method: method });

    var prepayFee = balance * feeRate / 100;
    var switchCost = prepayFee + extraCost;

    var interestSaving = oldS.totalInterest - newS.totalInterest; // 비용 차감 전 이자 절감액
    var netBenefit = interestSaving - switchCost;                  // 비용까지 뺀 순이익

    // 월별 누적 이자 절감액과 손익분기 개월
    var cum = 0, breakEvenMonth = null;
    var cumSavings = new Array(months);
    for (var i = 0; i < months; i++) {
      cum += oldS.schedule[i].interest - newS.schedule[i].interest;
      cumSavings[i] = cum;
      if (breakEvenMonth === null && cum > 0 && cum >= switchCost - 1e-6) breakEvenMonth = i + 1;
    }

    // 판정: 순이익이 있고, 손익분기를 남은 기간의 1/3 안에 넘기면 '갈아타기 유리'
    var verdict;
    if (netBenefit <= 0 || breakEvenMonth === null) verdict = 'maintain';
    else if (breakEvenMonth * 3 <= months) verdict = 'switch';
    else verdict = 'uncertain';

    return {
      ok: true,
      input: {
        balanceManwon: balance / 10000,
        balance: balance,
        oldRate: oldRate,
        newRate: newRate,
        months: months,
        method: method,
        methodLabel: METHODS[method],
        feeRate: feeRate,
        extraCostManwon: extraCost / 10000,
        extraCost: extraCost
      },
      old: oldS,
      new: newS,
      prepayFee: prepayFee,
      extraCost: extraCost,
      switchCost: switchCost,
      interestSaving: interestSaving,
      netBenefit: netBenefit,
      breakEvenMonth: breakEvenMonth,
      cumSavings: cumSavings,
      monthlyPaymentChange: newS.firstPayment - oldS.firstPayment,
      monthlyInterestChange: newS.schedule[0].interest - oldS.schedule[0].interest,
      rateGapPct: oldRate - newRate,
      verdict: verdict
    };
  }

  return {
    METHODS: METHODS,
    LIMITS: LIMITS,
    monthlyRate: monthlyRate,
    annuityPayment: annuityPayment,
    schedule: schedule,
    summarize: summarize,
    validate: validate,
    compare: compare
  };
});
