# 소비 참견 위원회 (spend-court)

"살까 말까" 고민되는 물건을 위원회에 회부하면 **구매 승인 / 24시간 보류 / 즉시 기각** 판결과 판결문 카드(PNG)를 내주는 무료 웹앱입니다.

- 주소(예정): https://spend-court.pages.dev
- 호스팅: Cloudflare Pages (앱팩 공용 계정 `c65ecfe8b05ecf42274bc883750e1a9c`, 프로젝트명 `spend-court`)
- 애드센스: `ca-pub-1889583966867923` (스크립트 + 슬롯 3개 + `ads.txt`)
- 저장: `localStorage`의 `ap_spendcourt_draft_v1`(초안), `ap_spendcourt_history_v1`(심의 기록, 최근 30건)
- 회원가입·결제·서버 없음. 모든 계산과 이미지 생성은 브라우저 안에서만 이루어집니다.

## 구성

| 파일 | 설명 |
|---|---|
| `index.html` | 화면(심의 접수 → 판결), SEO 메타, JSON-LD(WebApplication·Breadcrumb·FAQ), 광고 슬롯 3개 |
| `styles.css` | 모바일 우선(390px 기준) 고대비 카드 UI. 외부 웹폰트 없이 시스템 폰트 |
| `engine.js` | 심의 엔진(순수 JS, DOM 없음). `window.SpendCourtEngine` / `module.exports` |
| `app.js` | 화면 동작, localStorage, Canvas 판결문 카드(PNG), Web Share/복사, 광고 빈칸 접기 |
| `privacy/`, `terms/` | 개인정보처리방침·이용약관 |
| `ads.txt`, `robots.txt`, `sitemap.xml`, `og.png` | 애드센스·SEO 세트 |
| `tools/test_engine.js` | 엔진 단위 검증 37항목(node) |
| `tools/verify_local.py` | 로컬 서버 + Playwright 390×844 동작·UI 검증 34항목 |
| `tools/make_og.py` | `og.png` 생성 |

## 심의 로직

입력: 물건 이름, 가격, 한 달 수입, 고민 이유(8종·복수), 사용 예상 빈도(4종), 대체재 여부(3종).

1. **필요도** = 50 + (이유 가중치 합, −30~+30) + 빈도 가중치 + 대체재 가중치
2. **가성비** = `가격 ÷ 연 예상 사용 횟수`(매일 300 / 주1~2 75 / 월1~2 18 / 방치 4)로 1회 사용당 비용을 구해 8~95점으로 환산
3. **예산 여력** = 가격 ÷ 한 달 수입 비율로 4~96점
4. **후회 확률** = 30 + (충동·유행·스트레스·세일 가중치) + 방치·보유 가중치 + 가격 비중 보정(5~95%)
5. **총점** = 필요도 30% + 가성비 30% + 예산 여력 22% + (100 − 후회 확률) 18%

판결: 66점 이상 `구매 승인`, 42~65점 `24시간 보류`, 41점 이하 `즉시 기각`.
안전장치: 가격이 월 수입의 3배 이상이면 즉시 기각, 1.2배 이상이면 승인 불가(보류), 후회 확률 80% 이상이면 즉시 기각.

환산: 시급 = 월 수입 ÷ 209시간, 치킨 1마리 23,000원, 커피 1잔 4,500원.
같은 입력에는 같은 찬성·반대 위원 한줄평이 나오도록 입력 해시로 문장을 고정합니다.

## 검증

```bash
# 엔진 단위 검증 (node 22)
node tools/test_engine.js       # 37 통과 / 0 실패

# 로컬 서버 + Playwright(390×844, DPR 2) — Chromium에 libnspr 등이 없으면 LD_LIBRARY_PATH 필요
export LD_LIBRARY_PATH=/workspace/.libs/root/usr/lib/x86_64-linux-gnu:/workspace/.libs/root/lib/x86_64-linux-gnu
python3 tools/verify_local.py 8899   # 34 통과 / 0 실패
python3 tools/verify_local.py 8900 /workspace/tmp/spend-deploy  # 배포 zip 압축 해제본으로도 동일 검증
```

`verify_local.py`가 확인하는 것: 판결 화면 전환, 4축 렌더, 한줄평, 환산 4칸, 판결 텍스트 겹침 0, 빈 광고 박스 0,
가로 오버플로 0(390·1280), Canvas 1080×1350 카드 생성과 프레임 내부 수용(긴 이름·최악 조건 포함),
이미지 다운로드, 새로고침 후 초안·기록 복원, 기록 탭 → 판결 복원, 3개 판결(보류·승인·기각) 재현,
정적 파일(`/ads.txt`, `/robots.txt`, `/sitemap.xml`, `/privacy/`, `/terms/`, `/engine.js`, `/og.png`) 200, JS 오류 0.

## 배포 (남은 단계)

```bash
# 1) 저장소 (gh 토큰은 저장소 생성 권한이 없어 403 — 브라우저 또는 권한 있는 토큰으로 생성)
git -C apps/spend-court init -b main 2>/dev/null || true
git -C apps/spend-court add -A && git -C apps/spend-court commit -m "소비 참견 위원회 — 구매 심의 판결 웹앱"
git -C apps/spend-court remote add origin https://github.com/qotjdals147/spend-court.git
git -C apps/spend-court push -u origin main

# 2) Cloudflare Pages: 대시보드 → Workers & Pages → pages/new/upload (레거시 Pages) → zip 업로드
#    zip: projects/spend-court/_deploy/spend-court-2026-12-15.zip (아래 10개 파일만)
```

zip 구성(10개): `index.html`, `styles.css`, `engine.js`, `app.js`, `ads.txt`, `robots.txt`,
`sitemap.xml`, `og.png`, `privacy/index.html`, `terms/index.html`.

`sw.js`는 쓰지 않습니다(캐시 충돌 방지). `tools/`·`README.md`는 배포에서 제외합니다.

## Cloudflare Web Analytics (배포 후)

`index.html`의 `</head>` 앞에 토큰 자리(`CF_WEB_ANALYTICS_TOKEN`)를 주석으로 준비해 두었습니다.
Cloudflare Web Analytics에서 `spend-court.pages.dev` 사이트를 등록해 토큰을 받은 뒤 주석을 풀고 재배포하면 됩니다.

```html
<script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "<발급 토큰>"}'></script>
```

## 광고 빈칸

`ins.adsbygoogle`이 `data-ad-status="unfilled"`이 되거나 높이가 0이면 `.ad`에 `unfilled` 클래스를 붙여
빈 광고 박스를 화면에서 감춥니다(MutationObserver + 2.5초·6초 지연 점검).
