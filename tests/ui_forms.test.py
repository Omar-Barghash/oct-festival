# Station forms (v1.13.0): a team member fills the Lifting Permit and the 5 Whys sheet; the station scorer sees it read-only.
# Serve the folder on port 8765 first:  python3 -m http.server 8765
import asyncio, sys, os
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots_forms'; os.makedirs(OUT, exist_ok=True)
URL = 'http://127.0.0.1:8765/index.html?demo=1'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto(URL + '#home'); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(600)
        assert not await pg.is_visible('.sf-haram'), 'hidden before Tuesday for associates'
        await pg.evaluate("OCT_AGENDA.openAt = '2020-01-01T00:00:00+02:00'; location.hash = '#x'; location.hash = '#home'"); await pg.wait_for_timeout(500)
        assert await pg.is_visible('.sf-haram') and await pg.is_visible('.sf-ww3')
        await pg.screenshot(path=f'{OUT}/01_home_tiles.png', full_page=True)
        await pg.click('.sf-haram'); await pg.wait_for_timeout(500)
        assert await pg.is_visible('#v-register'), 'register first'
        await pg.fill('#rName', 'عمر برغش'); await pg.fill('#rMobile', '01225181610'); await pg.select_option('#rTeam', '3')
        await pg.click('#regBtn'); await pg.wait_for_timeout(900)
        assert await pg.is_visible('#v-sform'), 'back to the form'
        assert 'فريق 3' in await pg.inner_text('#sfHead')
        # inspection: forklift 1 all OK + green card
        for i in range(5): await pg.click(f'#sfBody [data-f="f1_chk"] button[data-i="{i}"][data-y="y"]')
        await pg.click('#sfBody [data-f="f1_res"] button[data-i="0"]')
        await pg.screenshot(path=f'{OUT}/02_inspection.png', full_page=True)
        assert '2/15' in await pg.inner_text('#sfTabs button[data-p="0"]')
        await pg.click('#sfTabs button[data-p="1"]'); await pg.wait_for_timeout(300)
        await pg.fill('#sfBody [data-f="p_req"] input', 'عمر برغش')
        await pg.fill('#sfBody [data-f="p_job"] textarea', 'نبني الهرم 30 كرتونة من منطقة البداية للهرم')
        await pg.fill('#sfBody [data-f="p_hz"] input[data-k="ra"][data-i="0"]', 'وقوع الحمل')
        await pg.fill('#sfBody [data-f="p_hz"] input[data-k="rb"][data-i="0"]', 'منطقة معزولة ومحدش تحت الحمل')
        await pg.fill('#sfBody [data-f="p_hz"] input[data-k="ra"][data-i="1"]', 'إصابة الضهر')
        await pg.fill('#sfBody [data-f="p_hz"] input[data-k="rb"][data-i="1"]', 'لحد 22.5 كجم للفرد')
        await pg.fill('#sfBody [data-f="p_hz"] input[data-k="ra"][data-i="2"]', 'اصطدام')
        assert await pg.locator('#sfBody [data-f="p_hz"] .r').count() == 4, 'a new hazard row appears'
        await pg.click('#sfBody [data-f="p_ppe"] button[data-i="0"]'); await pg.click('#sfBody [data-f="p_ppe"] button[data-i="2"]')
        await pg.screenshot(path=f'{OUT}/03_permit.png', full_page=True)
        await pg.click('#sfSave'); await pg.wait_for_timeout(500)
        assert 'محفوظ' in await pg.inner_text('#sfState'), await pg.inner_text('#sfState')
        # reload keeps it (server copy)
        await pg.evaluate("localStorage.removeItem('octForm_haram_3')"); await pg.reload(); await pg.wait_for_timeout(500)
        await pg.evaluate("OCT_AGENDA.openAt = '2020-01-01T00:00:00+02:00'; location.hash = '#x'; location.hash = '#sform?st=haram'"); await pg.wait_for_timeout(700)
        await pg.click('#sfTabs button[data-p="1"]')
        assert await pg.input_value('#sfBody [data-f="p_req"] input') == 'عمر برغش'
        # ww3: 5 incident tabs
        await pg.evaluate("location.hash = '#sform?st=ww3'"); await pg.wait_for_timeout(600)
        assert await pg.locator('#sfTabs button').count() == 5
        await pg.fill('#sfBody [data-f="i1_what"] input', 'اتزحلق على زيت')
        await pg.fill('#sfBody [data-f="i1_why"] input[data-i="0"]', 'الزيت في الممر')
        await pg.fill('#sfBody [data-f="i1_root"] textarea', 'مفيش متابعة للتسريبات')
        await pg.screenshot(path=f'{OUT}/04_ww3.png', full_page=True)
        await pg.click('#sfSave'); await pg.wait_for_timeout(500)
        # station scorer (admin in demo) sees the team's sheet read-only, P04 is Mickey's
        await pg.evaluate("location.hash = '#staff'"); await pg.wait_for_timeout(400)
        await pg.fill('#pin', '000000'); await pg.click('#pinBtn'); await pg.wait_for_timeout(800)
        await pg.select_option('#stKind', 'station|haram'); await pg.wait_for_timeout(300)
        await pg.click('#stTeams button[data-team="3"]'); await pg.wait_for_timeout(700)
        assert await pg.is_visible('#sfView')
        await pg.click('#sfView summary'); await pg.wait_for_timeout(300)
        assert 'منطقة معزولة' in await pg.inner_text('#sfViewBody')
        assert await pg.locator('.sitem[data-id="P04"] .sai').count() == 1, 'P04 read-only'
        await pg.screenshot(path=f'{OUT}/05_scorer_view.png', full_page=True)
        assert not errs, errs
        print('forms UI OK')
        await b.close()
asyncio.run(main())
