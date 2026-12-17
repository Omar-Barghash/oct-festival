# Plays the whole app in demo mode on a phone-sized screen and saves screenshots.
import asyncio, sys, os
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'; os.makedirs(OUT, exist_ok=True)
URL = 'http://127.0.0.1:8765/index.html'
SOL = [['R','V'],['R'],['P','W'],['V'],['R','S'],['R','P'],['R','G'],['W'],['V','P'],['R'],['R','W']]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        await pg.goto(URL + '#home'); await pg.wait_for_timeout(800)
        await pg.screenshot(path=f'{OUT}/01_home.png', full_page=True)
        await pg.click('.tile.big'); await pg.wait_for_timeout(500)
        assert await pg.is_visible('#v-register'), 'game asks to register first'
        await pg.fill('#rName', 'عمر برغش'); await pg.fill('#rMobile', '٠١٢٢٥١٨١٦١٠'); await pg.select_option('#rTeam', '1')
        await pg.screenshot(path=f'{OUT}/02_register.png', full_page=True)
        await pg.click('#regBtn'); await pg.wait_for_timeout(700)
        assert await pg.is_visible('#v-huw'), 'back to the game after registering'
        await pg.screenshot(path=f'{OUT}/03_game_intro.png', full_page=True)
        # lose once
        await pg.click('#huwPlay'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path=f'{OUT}/04_countdown.png')
        await pg.wait_for_timeout(2000)
        await pg.evaluate("HUW._pick('R'); HUW._pick('S')"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=f'{OUT}/05_in_boat.png')
        await pg.click('#mv'); await pg.wait_for_timeout(2800)
        assert await pg.is_visible('#lose'), 'rule 4 ends the run'
        await pg.screenshot(path=f'{OUT}/06_lose.png')
        await pg.click('#ta'); await pg.wait_for_timeout(3400)
        for i, m in enumerate(SOL):
            for k in m: await pg.evaluate(f"HUW._pick('{k}')")
            await pg.wait_for_timeout(250)
            if i == 4: await pg.screenshot(path=f'{OUT}/07_midgame.png')
            await pg.click('#mv'); await pg.wait_for_timeout(2650)
        await pg.wait_for_timeout(1200)
        assert await pg.is_visible('#win'), 'win screen'
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path=f'{OUT}/08_win.png', full_page=False)
        txt = await pg.inner_text('#win'); assert 'نقطة' in txt, txt
        assert 'في 2 محاولات' in txt, txt   # v1.3.0: lost once, solved on the 2nd «أكشن»
        # v1.2.0: no scoreboard / top-10 for the public
        assert not await pg.is_visible('#win [data-go=board]'), 'board button hidden from public'
        assert not await pg.is_visible('#wTop'), 'game top-10 hidden from public'
        assert await pg.is_visible('#win [data-go=home]'), 'public gets a home button'
        await pg.screenshot(path=f'{OUT}/08b_win_public.png', full_page=False)
        # v1.3.0: first correct solve locks the game
        assert not await pg.is_visible('#pa'), 'no play-again after a counted solve'
        await pg.click('#win [data-go=home]'); await pg.wait_for_timeout(500)
        await pg.goto(URL + '#huw'); await pg.wait_for_timeout(900)
        assert await pg.is_visible('#huwIntro') and not await pg.is_visible('#huwPlay'), 'play button gone after a correct solve'
        bt = await pg.inner_text('#huwBest'); assert 'اتقفلت' in bt and 'في 2 محاولات' in bt, bt
        await pg.screenshot(path=f'{OUT}/08c_huw_locked.png', full_page=True)
        await pg.goto(URL + '#board'); await pg.wait_for_timeout(600)
        assert await pg.is_visible('#v-home'), 'public #board goes home'
        await pg.goto(URL + '#how'); await pg.wait_for_timeout(600)
        assert await pg.is_visible('#v-home'), 'public #how goes home'
        assert not await pg.is_visible('.tile[data-go=board]') and not await pg.is_visible('.tile[data-go=how]'), 'tiles hidden from public'
        await pg.goto(URL + '#home'); await pg.wait_for_timeout(800)
        await pg.screenshot(path=f'{OUT}/12_home_registered.png', full_page=True)
        # staff: station scorer
        await pg.goto(URL + '#staff'); await pg.wait_for_timeout(500)
        await pg.fill('#pin', '111111'); await pg.click('#pinBtn'); await pg.wait_for_timeout(600)
        await pg.click('#stTeams button[data-team="3"]'); await pg.wait_for_timeout(500)
        # الكنز scoring sheet: judge J3 ticks his part
        assert await pg.locator('.sitem').count() == 64
        await pg.click('[data-j="J3"]'); await pg.wait_for_timeout(200)
        assert not await pg.is_visible('.sitem[data-id="R01"]') and await pg.is_visible('.sitem[data-id="C01"]'), 'judge filter'
        for _ in range(9): await pg.click('.sitem[data-id="C01"] [data-act="1"]')
        for i in ['G01', 'G02', 'G03', 'C02']: await pg.click(f'.sitem[data-id="{i}"] .stog')
        await pg.click('.sitem[data-id="X05"] [data-act="1"]')
        tot = await pg.inner_text('#shTotal'); assert '14.8' in tot, tot   # (9+2+3+2+2-1)=17/115
        await pg.screenshot(path=f'{OUT}/13_station_sheet.png', full_page=True)
        await pg.click('#stSave'); await pg.wait_for_timeout(600)
        lbl = await pg.inner_text('#stTeams button[data-team="3"]'); assert '✓' in lbl, lbl
        # reopen: ticks come back
        await pg.click('#stTeams button[data-team="3"]'); await pg.wait_for_timeout(400)
        assert await pg.inner_text('.sitem[data-id="C01"] .sval') == '9'
        await pg.click('#stOut'); await pg.fill('#pin', '222222'); await pg.click('#pinBtn'); await pg.wait_for_timeout(600)
        await pg.click('#stTeams button[data-team="5"]'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f'{OUT}/14_poster_score.png', full_page=True)
        await pg.click('#stSave'); await pg.wait_for_timeout(500)
        await pg.click('#stOut'); await pg.fill('#pin', '000000'); await pg.click('#pinBtn'); await pg.wait_for_timeout(600)
        await pg.screenshot(path=f'{OUT}/15_admin.png', full_page=True)
        await pg.click('#stAdmin [data-go=board]'); await pg.wait_for_timeout(800)
        assert await pg.is_visible('#v-board'), 'admin opens board'
        await pg.screenshot(path=f'{OUT}/09_board_teams.png', full_page=True)
        await pg.click('#bTabs [data-t=people]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/10_board_people.png', full_page=True)
        await pg.click('#bTabs [data-t=game]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/11_board_game.png', full_page=True)
        await pg.goto(URL + '#home'); await pg.wait_for_timeout(600)
        assert await pg.is_visible('.tile[data-go=board]') and await pg.is_visible('.tile[data-go=how]'), 'admin sees tiles'
        await pg.screenshot(path=f'{OUT}/15b_home_admin.png', full_page=True)
        await pg.click('.tile[data-go=how]'); await pg.wait_for_timeout(600)
        assert await pg.is_visible('#v-how'), 'admin opens how'
        await pg.screenshot(path=f'{OUT}/15c_how_admin.png', full_page=True)
        await pg.goto(URL + '#staff'); await pg.wait_for_timeout(400); await pg.click('#stOut'); await pg.wait_for_timeout(300)
        await pg.goto(URL + '#home'); await pg.wait_for_timeout(500)
        assert not await pg.is_visible('.tile[data-go=board]'), 'hidden again after logout'
        # desktop / big screen board
        pg2 = await b.new_page(viewport={'width': 1366, 'height': 768})
        await pg2.goto('http://127.0.0.1:8765/index.html?screen=1#board'); await pg2.wait_for_timeout(900)
        assert await pg2.is_visible('#v-home'), 'big screen needs an admin login'
        await pg2.goto('http://127.0.0.1:8765/index.html?screen=1#staff'); await pg2.wait_for_timeout(500)
        await pg2.fill('#pin', '000000'); await pg2.click('#pinBtn'); await pg2.wait_for_timeout(600)
        await pg2.goto('http://127.0.0.1:8765/index.html?screen=1#board'); await pg2.wait_for_timeout(900)
        assert await pg2.is_visible('#v-board'), 'big screen board after admin login'
        await pg2.screenshot(path=f'{OUT}/16_screen_board.png')
        print('errors:', errs); assert not errs
        await b.close()
asyncio.run(main())
print('UI OK')
