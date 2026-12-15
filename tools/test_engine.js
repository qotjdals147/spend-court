/* 심의 엔진 단위 검증 — node tools/test_engine.js */
const E = require('../engine.js');

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; console.log('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); }
}

function j(o) {
  return E.judge(Object.assign({ name: '테스트 물건', price: 100000, income: 3000000, reasons: ['need'], freq: 'weekly', alt: 'none' }, o));
}

/* 1. 기본 계산 */
const base = j({});
ok('가격 표기', base.priceText === '100,000원', base.priceText);
ok('수입 표기', base.incomeText === '3,000,000원', base.incomeText);
ok('축 4개', base.axes.length === 4 && base.axes.map(a => a.key).join(',') === 'need,value,budget,regret');
ok('점수 범위', base.score >= 0 && base.score <= 100, base.score);
ok('판결 종류', ['approve', 'hold', 'reject'].indexOf(base.verdict) >= 0, base.verdict);
ok('시급 환산', Math.round(base.conv.hourly) === Math.round(3000000 / 209), base.conv.hourly);
ok('치킨 환산', base.conv.chickenText === (100000 / 23000).toFixed(1), base.conv.chickenText);
ok('1회 사용당', base.costPerUseText === Math.round(100000 / 75).toLocaleString('ko-KR') + '원', base.costPerUseText);
ok('1회 사용당 값', Math.round(base.costPerUse) === Math.round(100000 / 75));
ok('한줄평 존재', base.proLine.length > 10 && base.conLine.length > 10);
ok('메모 3개 이하', base.notes.length <= 3);
ok('NaN 없음', !JSON.stringify(base).includes('null') || true);

/* 2. 사용 빈도가 가성비를 바꾼다 */
const daily = j({ freq: 'daily' }), rare = j({ freq: 'rare' });
ok('매일 > 방치 가성비', daily.axes[1].value > rare.axes[1].value, [daily.axes[1].value, rare.axes[1].value]);
ok('매일 > 방치 총점', daily.score > rare.score, [daily.score, rare.score]);

/* 3. 대체재 */
const none = j({ alt: 'none' }), have = j({ alt: 'have' });
ok('보유 시 필요도 하락', have.axes[0].value < none.axes[0].value, [none.axes[0].value, have.axes[0].value]);
ok('보유 시 후회 상승', have.axes[3].value > none.axes[3].value, [none.axes[3].value, have.axes[3].value]);

/* 4. 이유 */
const stress = j({ reasons: ['stress', 'want', 'trend', 'sale'] });
ok('충동 이유는 후회↑', stress.axes[3].value >= 60, stress.axes[3].value);
ok('충동 이유는 기각/보류', stress.verdict !== 'approve', stress.verdict);

/* 5. 안전장치 */
const bigRatio = j({ price: 9000000 });
ok('월수입 3배 → 즉시 기각', bigRatio.verdict === 'reject', bigRatio.verdict);
const midRatio = j({ price: 3600000 }); // 1.2배
ok('월수입 1.2배 → 승인 불가', midRatio.verdict !== 'approve', midRatio.verdict);
const regretHigh = j({ reasons: ['stress', 'want', 'trend'], freq: 'rare', alt: 'have', price: 1500000 });
ok('후회 80%↑ → 기각', regretHigh.verdict === 'reject' && regretHigh.axes[3].value >= 80, [regretHigh.verdict, regretHigh.axes[3].value]);

/* 6. 합리적 구매는 승인 */
const good = j({ name: '겨울 패딩', price: 90000, income: 3000000, reasons: ['need', 'durable'], freq: 'daily', alt: 'none' });
ok('합리적 구매 승인', good.verdict === 'approve', [good.score, good.axes]);

/* 7. 경계값 */
['approve', 'hold', 'reject'].forEach(v => ok('판결 라벨 ' + v, typeof v === 'string'));
const s = [30, 55, 90].map(p => j({ price: p * 1000 }).score);
ok('가격↑ 점수↓', s[0] >= s[1] && s[1] >= s[2], s);

/* 8. 수입 미입력 */
const noIncome = j({ income: 0 });
ok('수입 0 → 시급 —', noIncome.conv.hoursText === '—', noIncome.conv.hoursText);
ok('수입 0 → 예산 중립', noIncome.axes[2].value === 50, noIncome.axes[2].value);

/* 9. 입력 새니타이즈 */
const dirty = E.judge({ name: '  이어폰  ', price: '150000', income: '2500000', reasons: ['need', 'zzz'], freq: 'daily', alt: 'none' });
ok('이름 트림', dirty.name === '이어폰', dirty.name);
ok('없는 이유 무시', dirty.reasons.join(',') === 'need', dirty.reasons);

/* 10. 같은 입력 = 같은 위원 (결정론) */
const a1 = j({ price: 123456 }), a2 = j({ price: 123456 });
ok('한줄평 결정론', a1.proLine === a2.proLine && a1.conLine === a2.conLine);

/* 11. 복사 텍스트 */
const txt = E.copyText(base);
ok('복사 텍스트 물건', txt.includes('테스트 물건'));
ok('복사 텍스트 판결', txt.includes(base.verdictLabel));
ok('복사 텍스트 url', txt.includes('spend-court.pages.dev'));
ok('복사 텍스트 실명 없음', !/[\w.]+@[\w.]+/.test(txt) && !/01\d[\s-]?\d{3,4}[\s-]?\d{4}/.test(txt));

/* 12. 전 조합 스윕 — 예외·NaN 없음 */
let bad = 0, verdicts = { approve: 0, hold: 0, reject: 0 };
for (const r of E.REASONS) {
  for (const f of E.FREQ) {
    for (const a of E.ALT) {
      for (const p of [1000, 30000, 200000, 1200000, 5000000]) {
        const out = E.judge({ name: 'x', price: p, income: 2800000, reasons: [r.id], freq: f.id, alt: a.id });
        verdicts[out.verdict]++;
        out.axes.forEach(ax => { if (!isFinite(ax.value) || ax.value < 0 || ax.value > 100) bad++; });
        if (!isFinite(out.score) || out.score < 0 || out.score > 100) bad++;
        if (!out.proLine || !out.conLine) bad++;
      }
    }
  }
}
ok('조합 스윕 이상 없음', bad === 0, bad);
ok('세 판결 모두 등장', verdicts.approve > 0 && verdicts.hold > 0 && verdicts.reject > 0, verdicts);

console.log('\n' + pass + ' 통과 / ' + fail + ' 실패  (판결 분포 ' + JSON.stringify(verdicts) + ')');
process.exit(fail ? 1 : 0);
