/* 소비 참견 위원회 — 심의 엔진 (DOM 없이 동작, window.SpendCourtEngine / module.exports) */
(function (global) {
  'use strict';

  var MONTHLY_HOURS = 209;      // 주 40시간 + 주휴 포함 월 소정근로시간
  var CHICKEN = 23000;          // 치킨 1마리 기준값
  var COFFEE = 4500;            // 커피 1잔 기준값

  var REASONS = [
    { id: 'need',    label: '없으면 불편해서',       need: 18,  regret: -10, value: 0 },
    { id: 'durable', label: '오래 쓸 물건이라서',    need: 12,  regret: -8,  value: 6 },
    { id: 'gift',    label: '선물·경조사용',         need: 8,   regret: -4,  value: 0 },
    { id: 'hobby',   label: '취미·덕질',             need: 4,   regret: 5,   value: 0 },
    { id: 'want',    label: '그냥 갖고 싶어서',      need: -10, regret: 14,  value: 0 },
    { id: 'trend',   label: '유행·남들 다 있어서',   need: -12, regret: 14,  value: -6 },
    { id: 'stress',  label: '스트레스 해소',         need: -14, regret: 18,  value: 0 },
    { id: 'sale',    label: '세일·마감 임박',        need: -8,  regret: 12,  value: 0 }
  ];

  var FREQ = [
    { id: 'daily',   label: '거의 매일',        uses: 300, need: 14,  regret: -10 },
    { id: 'weekly',  label: '주 1~2번',         uses: 75,  need: 6,   regret: 0 },
    { id: 'monthly', label: '월 1~2번',         uses: 18,  need: -8,  regret: 8 },
    { id: 'rare',    label: '방치할 듯',        uses: 4,   need: -18, regret: 16 }
  ];

  var ALT = [
    { id: 'none',        label: '비슷한 게 없다',     need: 12,  regret: -10 },
    { id: 'alternative', label: '대체할 게 있다',     need: -10, regret: 8 },
    { id: 'have',        label: '이미 갖고 있다',     need: -22, regret: 16 }
  ];

  function find(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function round(v) { return Math.round(v); }

  function valueScore(costPerUse) {
    if (costPerUse <= 500) return 95;
    if (costPerUse <= 1000) return 92;
    if (costPerUse <= 3000) return 82;
    if (costPerUse <= 7000) return 70;
    if (costPerUse <= 15000) return 56;
    if (costPerUse <= 30000) return 41;
    if (costPerUse <= 60000) return 28;
    if (costPerUse <= 150000) return 16;
    return 8;
  }

  function budgetScore(ratio) {
    if (ratio <= 0.03) return 96;
    if (ratio <= 0.05) return 92;
    if (ratio <= 0.1) return 86;
    if (ratio <= 0.2) return 76;
    if (ratio <= 0.35) return 63;
    if (ratio <= 0.5) return 50;
    if (ratio <= 0.8) return 36;
    if (ratio <= 1.2) return 22;
    if (ratio <= 2) return 12;
    return 4;
  }

  /* 시급·치킨·커피 환산 */
  function convert(price, income) {
    var hourly = income > 0 ? income / MONTHLY_HOURS : 0;
    var minutes = hourly > 0 ? (price / hourly) * 60 : 0;
    var h = Math.floor(minutes / 60);
    var m = Math.round(minutes % 60);
    if (m === 60) { h += 1; m = 0; }
    return {
      hourly: hourly,
      hours: minutes / 60,
      hoursText: hourly > 0 ? (h > 0 ? h + '시간' + (m > 0 ? ' ' + m + '분' : '') : m + '분') : '—',
      chicken: price / CHICKEN,
      chickenText: (price / CHICKEN).toFixed(1),
      coffee: Math.round(price / COFFEE)
    };
  }

  function won(n) { return Math.round(n).toLocaleString('ko-KR'); }

  /* 심의 본체 */
  function judge(input) {
    var name = String(input.name || '').trim().slice(0, 40);
    var price = Math.max(0, Number(input.price) || 0);
    var income = Math.max(0, Number(input.income) || 0);
    var reasonIds = Array.isArray(input.reasons) ? input.reasons : [];
    var freq = find(FREQ, input.freq) || FREQ[1];
    var alt = find(ALT, input.alt) || ALT[0];

    var reasons = [];
    var rNeed = 0, rRegret = 0, rValue = 0;
    for (var i = 0; i < reasonIds.length; i++) {
      var r = find(REASONS, reasonIds[i]);
      if (!r) continue;
      reasons.push(r);
      rNeed += r.need; rRegret += r.regret; rValue += r.value;
    }
    // 이유를 많이 고를수록 효과가 흐려지지 않게 상한을 둔다
    rNeed = clamp(rNeed, -30, 30);

    var ratio = income > 0 ? price / income : 1;
    var costPerUse = price / freq.uses;
    var need = clamp(50 + rNeed + freq.need + alt.need, 5, 98);
    var value = clamp(valueScore(costPerUse) + rValue + (freq.id === 'rare' ? -8 : 0), 5, 98);
    var budget = income > 0 ? budgetScore(ratio) : 50;
    var regret = clamp(30 + rRegret + freq.regret + alt.regret +
      (ratio > 1 ? 10 : ratio > 0.5 ? 8 : ratio > 0.3 ? 4 : 0), 5, 95);

    var score = round(need * 0.30 + value * 0.30 + budget * 0.22 + (100 - regret) * 0.18);

    var verdict = score >= 66 ? 'approve' : score >= 42 ? 'hold' : 'reject';
    if (ratio >= 3) verdict = 'reject';
    else if (ratio >= 1.2 && verdict === 'approve') verdict = 'hold';
    if (regret >= 80) verdict = 'reject';

    var conv = convert(price, income);
    var pct = Math.round(ratio * 100);

    var VERDICTS = {
      approve: { id: 'approve', label: '구매 승인', short: '승인', tone: 'ok' },
      hold:    { id: 'hold',    label: '24시간 보류', short: '보류', tone: 'warn' },
      reject:  { id: 'reject',  label: '즉시 기각',  short: '기각', tone: 'bad' }
    };

    var head = {
      approve: '위원회는 구매를 승인합니다.',
      hold: '위원회는 결정을 24시간 미룹니다.',
      reject: '위원회는 이번 지출을 기각합니다.'
    }[verdict];

    var condition = {
      approve: '결제는 하되, 30일 동안 손이 안 가면 중고로 회수하는 규칙을 스스로에게 걸어 두세요.',
      hold: '내일 이 시각에 같은 마음이면 다시 소집하세요. 그때도 이 가격이면 사도 됩니다.',
      reject: '같은 돈이면 치킨 ' + conv.chickenText + '마리. 30일 뒤에도 간절하면 그때 다시 심의합니다.'
    }[verdict];

    /* 위원 한줄평 */
    var pro = [];
    if (freq.id === 'daily') pro.push('매일 쓰는 물건이면 1회당 ' + won(costPerUse) + '원 — 생각보다 남는 장사입니다.');
    if (alt.id === 'none') pro.push('대체할 게 없다면 이 지출은 소비가 아니라 장비입니다.');
    if (reasons.some(function (x) { return x.id === 'durable'; })) pro.push('오래 쓸 물건은 한 번 제대로 사는 쪽이 결국 쌉니다.');
    if (reasons.some(function (x) { return x.id === 'gift'; })) pro.push('선물은 내 만족이 아니라 상대의 기억으로 남습니다.');
    if (reasons.some(function (x) { return x.id === 'sale'; })) pro.push('세일 마감은 위원회도 인정하는 유혹입니다. 문제는 그 세일이 다음에도 있다는 것뿐.');
    if (pct <= 10) pro.push('월 수입의 ' + pct + '%뿐입니다. 통장이 비명을 지를 금액은 아닙니다.');
    pro.push('고민만 하다 놓친 걸 더 아쉬워하는 경우도 많습니다.');
    if (pct <= 15) pro.push('이 정도 금액이면 다음 달에 한 번 덜 시키면 복구됩니다.');
    else pro.push('큰 지출이지만 한 번 제대로 사서 오래 쓰면 결국 1회당 값은 내려갑니다.');

    var con = [];
    if (reasons.some(function (x) { return x.id === 'stress'; })) con.push('스트레스는 물건이 아니라 시간이 풀어 줍니다. ' + conv.hoursText + ' 일해서 산 해소는 오래 못 갑니다.');
    if (reasons.some(function (x) { return x.id === 'want'; })) con.push('갖고 싶은 마음은 결제 사흘 뒤 절반이 됩니다. 지금은 그 절반이 아직 남아 있는 상태입니다.');
    if (reasons.some(function (x) { return x.id === 'trend'; })) con.push('유행은 내 취향이 아니라 남의 시간표를 따라가는 소비입니다.');
    if (alt.id === 'have') con.push('이미 갖고 있는데 또 사는 건 필요가 아니라 수집입니다.');
    if (freq.id === 'rare') con.push('1회 사용당 ' + won(costPerUse) + '원. 창고에 들어갈 물건이라면 가격표에는 안 쓰는 공간까지 적혀 있습니다.');
    if (regret >= 60) con.push('후회 확률 ' + regret + '%. 위원회가 반대하는 이유는 가격이 아니라 이 숫자입니다.');
    if (ratio >= 0.5) con.push('월 수입의 ' + pct + '%를 한 번에 씁니다. 다음 달 카드값이 이 판결을 다시 심의할 겁니다.');
    con.push('결제 버튼은 1초, 후회는 한 달입니다. 24시간만 버텨 보세요.');
    con.push('이 물건을 오늘 안 사도 내일 아침 일어나는 데는 문제가 없습니다.');

    // 같은 입력에는 같은 위원이 나오도록 가격·이름으로 고정
    var seed = 0;
    var key = name + '|' + price + '|' + reasonIds.join(',') + '|' + freq.id + '|' + alt.id;
    for (var k = 0; k < key.length; k++) seed = (seed * 31 + key.charCodeAt(k)) % 100000;
    var proLine = pro[seed % pro.length];
    var conLine = con[(seed + 7) % con.length];

    var notes = [];
    if (freq.id === 'daily') notes.push('사용 빈도가 높아 1회당 ' + won(costPerUse) + '원으로 계산됩니다(연 300회 기준).');
    else if (freq.id === 'rare') notes.push('몇 번 쓰고 방치하는 물건은 1회당 ' + won(costPerUse) + '원이 됩니다.');
    else notes.push('1회 사용당 ' + won(costPerUse) + '원 — ' +
      (costPerUse < COFFEE ? '커피 한 잔보다 쌉니다.' : '커피 ' + (costPerUse / COFFEE).toFixed(1) + '잔 값입니다.'));
    if (income > 0) notes.push('가격은 월 수입의 ' + pct + '% · 내 시급 기준 ' + conv.hoursText + '치입니다.');
    if (alt.id === 'have') notes.push('이미 갖고 있다면 필요도는 낮게, 후회 확률은 높게 봅니다.');
    else if (alt.id === 'none') notes.push('대체할 물건이 없다는 점을 필요도에 반영했습니다.');
    if (regret >= 60) notes.push('후회 확률 ' + regret + '% — 충동·유행·방치 신호가 겹쳤습니다.');

    return {
      name: name,
      price: price,
      income: income,
      priceText: won(price) + '원',
      incomeText: won(income) + '원',
      reasons: reasons.map(function (x) { return x.id; }),
      reasonLabels: reasons.map(function (x) { return x.label; }),
      freq: freq.id,
      freqLabel: freq.label,
      alt: alt.id,
      altLabel: alt.label,
      axes: [
        { key: 'need',    label: '필요도',    value: round(need) },
        { key: 'value',   label: '가성비',    value: round(value) },
        { key: 'budget',  label: '예산 여력', value: round(budget) },
        { key: 'regret',  label: '후회 확률', value: round(regret) }
      ],
      score: score,
      verdict: verdict,
      verdictLabel: VERDICTS[verdict].label,
      verdictShort: VERDICTS[verdict].short,
      tone: VERDICTS[verdict].tone,
      head: head,
      condition: condition,
      proLine: proLine,
      conLine: conLine,
      notes: notes.slice(0, 3),
      conv: conv,
      ratioPct: pct,
      costPerUse: costPerUse,
      costPerUseText: won(costPerUse) + '원'
    };
  }

  function copyText(r) {
    return [
      '[소비 참견 위원회 판결문]',
      '물건: ' + (r.name || '(이름 없음)'),
      '가격: ' + r.priceText + ' / 월 수입: ' + r.incomeText,
      '판결: ' + r.verdictLabel + ' (총점 ' + r.score + '/100)',
      '필요도 ' + r.axes[0].value + ' · 가성비 ' + r.axes[1].value + ' · 예산 여력 ' + r.axes[2].value + ' · 후회 확률 ' + r.axes[3].value + '%',
      '▶ 찬성 위원: ' + r.proLine,
      '▶ 반대 위원: ' + r.conLine,
      '· 1회 사용당 ' + r.costPerUseText + ' · 시급 환산 ' + r.conv.hoursText + ' · 치킨 ' + r.conv.chickenText + '마리',
      'spend-court.pages.dev'
    ].join('\n');
  }

  var API = {
    judge: judge,
    copyText: copyText,
    won: won,
    convert: convert,
    REASONS: REASONS,
    FREQ: FREQ,
    ALT: ALT,
    CHICKEN: CHICKEN,
    COFFEE: COFFEE,
    MONTHLY_HOURS: MONTHLY_HOURS
  };

  global.SpendCourtEngine = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
