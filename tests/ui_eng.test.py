# v1.7.0 engagement dashboard: admin only, all five tabs render (demo mode, serve the folder on port 8765).
import asyncio, sys, os
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots_eng'; os.makedirs(OUT, exist_ok=True)
URL = 'http://127.0.0.1:8765/index.html?demo=1'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL + '#eng'); await pg.wait_for_timeout(600)
        assert not await pg.is_visible('#v-eng'), 'public cannot open the dashboard'
        await pg.goto(URL + '#staff'); await pg.wait_for_timeout(500)
        await pg.fill('#pin', '000000'); await pg.click('#pinBtn'); await pg.wait_for_timeout(600)
        await pg.click('#stAdmin [data-go=eng]'); await pg.wait_for_timeout(800)
        assert await pg.is_visible('#v-eng'), 'admin opens it from the admin tools'
        for t in ['over', 'teams', 'games', 'people', 'day']:
            await pg.click(f'#eTabs [data-t={t}]'); await pg.wait_for_timeout(300)
            assert await pg.inner_text('#eBody'), t
            await pg.screenshot(path=f'{OUT}/eng_{t}.png', full_page=True)
        await pg.click('#eTabs [data-t=people]'); await pg.fill('#eQ', 'zzzz'); await pg.wait_for_timeout(200)
        assert '0 من' in await pg.inner_text('#eBody'), 'search filters'
        print('errors:', errs); assert not errs
        print('ENG UI OK')
        await b.close()
asyncio.run(main())
