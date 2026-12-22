# «الكنز» chest questions: home tile → 3 boxes → 3 questions × 6 options → the dial shows the picked numbers.
import sys, os
from playwright.sync_api import sync_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/kz'; os.makedirs(OUT, exist_ok=True); B = 'http://127.0.0.1:8765/'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    g = b.new_context(viewport={'width': 360, 'height': 740}, has_touch=True, service_workers='block').new_page()
    errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto(B + 'index.html?demo=1'); g.locator('.kztile').scroll_into_view_if_needed(); g.wait_for_timeout(600); g.screenshot(path=f'{OUT}/0.png')
    g.click('.kztile'); g.wait_for_url('**/kenz/'); assert g.locator('.box').count() == 3; g.screenshot(path=f'{OUT}/1.png')
    for n in range(3):
        g.click(f'[data-b="{n}"]'); g.wait_for_selector('.q'); assert g.locator('.q').count() == 3 and g.locator('.o').count() == 18
        for i, k in enumerate((1, 2, 3)): g.click(f'.o[data-i="{i}"][data-k="6"]'); g.click(f'.o[data-i="{i}"][data-k="{k}"]')
        assert g.locator('#dial').inner_text().split() == ['1', '2', '3'] and g.locator('.o[aria-pressed=true]').count() == 3
        assert g.evaluate('document.documentElement.scrollWidth') <= 360
        g.screenshot(path=f'{OUT}/b{n+1}.png'); g.click('#bk'); g.wait_for_selector('.box')
    g.click('[data-b="0"]'); g.reload(); assert g.locator('.o[aria-pressed=true]').count() == 3, 'picks survive a reload'
    g.go_back(); g.wait_for_selector('.box'); assert not errs, errs; print('kenz ui ok')
