"""소비 참견 위원회 — 로컬 서버 + Playwright(390x844) 동작·UI 검증.

사용: python3 tools/verify_local.py [port]
결과: downloads/spend-court-* 스크린샷, 표준출력에 점검 결과(실패 시 exit 1)
"""
import http.server
import os
import socketserver
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent
OUT = Path("/workspace/downloads")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8899

results = []


def check(name, cond, extra=""):
    results.append((bool(cond), name, extra))
    print(("PASS  " if cond else "FAIL  ") + name + (f"  [{extra}]" if extra else ""))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, *a):
        pass


def serve():
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), Handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd


def fill(page, name, price, income, reasons, freq, alt):
    page.fill("#itemName", name)
    page.fill("#price", price)
    page.fill("#income", income)
    for r in reasons:
        page.click(f'#reasonChips .chip[data-reason="{r}"]')
    page.click(f'#freqSeg button[data-freq="{freq}"]')
    page.click(f'#altSeg button[data-alt="{alt}"]')


def main():
    httpd = serve()
    base = f"http://127.0.0.1:{PORT}"
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))

        # 1) 폼 화면
        page.goto(base + "/", wait_until="load")
        page.wait_for_timeout(400)
        check("engine 로드", page.evaluate("typeof window.SpendCourtEngine === 'object'"))
        check("이유 칩 8개", page.locator("#reasonChips .chip").count() == 8,
              page.locator("#reasonChips .chip").count())
        check("가로 오버플로 없음(폼)",
              page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
              page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
        page.screenshot(path=str(OUT / "spend-court-local-form-top-2026-12-15.png"))
        page.screenshot(path=str(OUT / "spend-court-local-form-2026-12-15.png"), full_page=True)

        # 광고 스크립트가 없는 환경(차단·오프라인)에서는 빈 광고 박스를 감춘다
        page.wait_for_timeout(6600)
        ads_report = page.evaluate("""() => Array.from(document.querySelectorAll('.ad')).map(ad => ({
            hidden: ad.classList.contains('unfilled'),
            status: (ad.querySelector('ins') || {}).getAttribute ? ad.querySelector('ins').getAttribute('data-ad-status') : null,
            h: Math.round((ad.querySelector('ins') || ad).getBoundingClientRect().height)
        }))""")
        blank = [a for a in ads_report if not a["hidden"] and a["h"] < 8]
        check("빈 광고 박스 없음", len(blank) == 0, ads_report)

        # 2) 시나리오 A — 보류 (충동성 구매)
        fill(page, "무선 이어폰", "189000", "3200000",
             ["want"], "weekly", "alternative")
        page.click("#startBtn")
        page.wait_for_timeout(700)
        check("판결 화면 전환", page.is_visible("#verdictScreen"))
        verdict_a = page.inner_text("#stampText")
        score_a = page.inner_text("#scoreValue")
        check("A 판결 = 24시간 보류", verdict_a == "24시간 보류", f"{verdict_a} / {score_a}")
        check("A 점수 숫자", score_a.isdigit(), score_a)
        check("4축 렌더", page.locator("#axisList .axis").count() == 4,
              page.locator("#axisList .axis").count())
        check("찬성/반대 한줄평", len(page.inner_text("#proLine")) > 10 and len(page.inner_text("#conLine")) > 10)
        check("환산 4칸", page.locator(".conv").count() == 4)
        check("가로 오버플로 없음(판결)",
              page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
              page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
        page.screenshot(path=str(OUT / "spend-court-mobile-local-2026-12-15.png"), full_page=True)
        page.screenshot(path=str(OUT / "spend-court-local-verdict-top-2026-12-15.png"))

        # 3) 겹침 자동 점검 — 판결 카드 내부 텍스트 요소 사각형 교차
        overlap = page.evaluate("""
        () => {
          const sels = ['#stampText','#verdictHead','#scoreValue','#conditionText','#verdictTime',
                        '#proLine','#conLine','#convHours','#convChicken','#convUse','#convCoffee'];
          const boxes = sels.map(s => {
            const el = document.querySelector(s);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return {s, x: r.x, y: r.y, w: r.width, h: r.height, txt: (el.textContent||'').slice(0,12)};
          }).filter(Boolean);
          const hits = [];
          for (let i=0;i<boxes.length;i++) for (let j=i+1;j<boxes.length;j++) {
            const a = boxes[i], b = boxes[j];
            const ox = Math.min(a.x+a.w, b.x+b.w) - Math.max(a.x, b.x);
            const oy = Math.min(a.y+a.h, b.y+b.h) - Math.max(a.y, b.y);
            if (ox > 1 && oy > 1) hits.push([a.s, b.s]);
          }
          return hits;
        }
        """)
        check("판결 텍스트 겹침 0", len(overlap) == 0, overlap)

        # 4) 이미지 생성 (Canvas)
        card = page.evaluate("""
        () => {
          const cv = window.SpendCourtApp.drawCard(window.SpendCourtApp.state.current);
          const url = cv.toDataURL('image/png');
          return {w: cv.width, h: cv.height, len: url.length, head: url.slice(0, 22),
                  bottom: Math.round((cv.__bottom || 0) * (cv.__scale || 1)), scale: cv.__scale};
        }
        """)
        check("카드 1080x1350", card["w"] == 1080 and card["h"] == 1350, card)
        check("카드 PNG 생성", card["head"].startswith("data:image/png") and card["len"] > 40000, card["len"])
        check("카드 내용이 프레임 안", card["bottom"] <= 1300, card)

        # 카드 PNG 파일로 저장해 육안 검수
        png_b64 = page.evaluate("""
        () => window.SpendCourtApp.drawCard(window.SpendCourtApp.state.current).toDataURL('image/png').split(',')[1]
        """)
        import base64
        (OUT / "spend-court-card-sample-2026-12-15.png").write_bytes(base64.b64decode(png_b64))

        # 5) 저장/공유 버튼이 다운로드를 만든다
        with page.expect_download(timeout=8000) as dl:
            page.click("#saveImgBtn")
        download = dl.value
        check("이미지 저장 다운로드", download.suggested_filename.endswith(".png"), download.suggested_filename)
        download.save_as(str(OUT / download.suggested_filename))

        # 6) 기록 저장 + 새로고침 후 복원
        page.reload(wait_until="load")
        page.wait_for_timeout(400)
        check("기록 개수 1", page.inner_text("#historyCount") == "1", page.inner_text("#historyCount"))
        check("초안 복원(이름)", page.input_value("#itemName") == "무선 이어폰", page.input_value("#itemName"))
        page.click("#historyList .hitem")
        page.wait_for_timeout(400)
        check("기록 탭 → 판결 복원", page.is_visible("#verdictScreen") and page.inner_text("#stampText") == verdict_a)

        # 7) 시나리오 B — 승인 / 시나리오 C — 기각
        page.click("#againBtn")
        page.wait_for_timeout(300)
        page.evaluate("""() => {
          document.querySelectorAll('#reasonChips .chip.on').forEach(b => b.click());
        }""")
        fill(page, "겨울 패딩", "89000", "3500000", ["need", "durable"], "daily", "none")
        page.click("#startBtn")
        page.wait_for_timeout(500)
        verdict_b = page.inner_text("#stampText")
        score_b = page.inner_text("#scoreValue")
        check("B 판결 = 구매 승인", verdict_b == "구매 승인", f"{verdict_b} / {score_b}")
        page.screenshot(path=str(OUT / "spend-court-local-approve-2026-12-15.png"), full_page=True)

        page.click("#againBtn")
        page.wait_for_timeout(300)
        page.evaluate("""() => {
          document.querySelectorAll('#reasonChips .chip.on').forEach(b => b.click());
        }""")
        fill(page, "한정판 피규어", "890000", "2600000", ["stress", "want", "trend", "sale"], "rare", "have")
        page.click("#startBtn")
        page.wait_for_timeout(500)
        verdict_c = page.inner_text("#stampText")
        score_c = page.inner_text("#scoreValue")
        check("C 판결 = 즉시 기각", verdict_c == "즉시 기각", f"{verdict_c} / {score_c}")
        page.screenshot(path=str(OUT / "spend-court-local-reject-2026-12-15.png"), full_page=True)

        # 8) 긴 물건 이름도 레이아웃 유지
        page.click("#againBtn")
        page.wait_for_timeout(300)
        page.evaluate("""() => {
          document.querySelectorAll('#reasonChips .chip.on').forEach(b => b.click());
        }""")
        fill(page, "아주 길고 긴 이름의 무선 노이즈캔슬링 블루투스 이어폰 세트", "1290000", "2800000",
             ["hobby"], "weekly", "alternative")
        page.click("#startBtn")
        page.wait_for_timeout(500)
        check("긴 이름 오버플로 없음",
              page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
              page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
        card_long = page.evaluate("""
        () => {
          const cv = window.SpendCourtApp.drawCard(window.SpendCourtApp.state.current);
          const d = cv.toDataURL('image/png');
          return {len: d.length, bottom: Math.round((cv.__bottom || 0) * (cv.__scale || 1)), scale: cv.__scale,
                  png: d.split(',')[1]};
        }
        """)
        check("긴 이름 카드 생성", card_long["len"] > 40000, card_long["len"])
        check("긴 이름 카드 프레임 안", card_long["bottom"] <= 1300,
              {"bottom": card_long["bottom"], "scale": round(card_long["scale"], 3)})
        import base64 as _b64
        (OUT / "spend-court-card-longname-2026-12-15.png").write_bytes(_b64.b64decode(card_long["png"]))

        # 8-1) 최악 조건(40자 이름 + 충동 이유 4개 + 방치 + 보유)
        worst = page.evaluate("""
        () => {
          const r = window.SpendCourtEngine.judge({
            name: '아주 길고 긴 이름의 무선 노이즈캔슬링 블루투스 이어폰 세트 한정판 에디션 구성품 포함',
            price: 189000, income: 2600000,
            reasons: ['stress','want','trend','sale'], freq: 'rare', alt: 'have'
          });
          const cv = window.SpendCourtApp.drawCard(r);
          const d = cv.toDataURL('image/png');
          return {len: d.length, bottom: Math.round((cv.__bottom || 0) * (cv.__scale || 1)), scale: cv.__scale,
                  png: d.split(',')[1]};
        }
        """)
        check("최악 조건 카드 프레임 안", worst["bottom"] <= 1300,
              {"bottom": worst["bottom"], "scale": round(worst["scale"], 3)})
        (OUT / "spend-court-card-worst-2026-12-15.png").write_bytes(_b64.b64decode(worst["png"]))

        # 9) 데스크톱 렌더
        page.set_viewport_size({"width": 1280, "height": 900})
        page.goto(base + "/", wait_until="load")
        page.wait_for_timeout(400)
        check("데스크톱 오버플로 없음",
              page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
              page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
        page.screenshot(path=str(OUT / "spend-court-local-desktop-2026-12-15.png"), full_page=True)

        # 10) 정적 파일 라우팅
        for path, must in [("/ads.txt", "pub-1889583966867923"),
                           ("/robots.txt", "spend-court.pages.dev"),
                           ("/sitemap.xml", "https://spend-court.pages.dev/"),
                           ("/privacy/", "개인정보처리방침"),
                           ("/terms/", "이용약관"),
                           ("/engine.js", "SpendCourtEngine"),
                           ("/og.png", "")]:
            resp = page.request.get(base + path)
            body = resp.text() if path != "/og.png" else ""
            okp = resp.status == 200 and (must in body if must else resp.headers.get("content-type", "").startswith("image/png"))
            check(f"정적 {path} 200", okp, resp.status)

        # 11) 콘솔 오류 (외부 광고·분석 스크립트 실패는 제외)
        own = [e for e in errors if "pagead" not in e and "googlesyndication" not in e
               and "cloudflareinsights" not in e and "ERR_" not in e]
        check("JS 오류 없음", len(own) == 0, own[:3])

        browser.close()
    httpd.shutdown()

    fails = [r for r in results if not r[0]]
    print("\n%d 통과 / %d 실패" % (len(results) - len(fails), len(fails)))
    print("판결: A=%s / B=%s / C=%s" % (verdict_a, verdict_b, verdict_c))
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
