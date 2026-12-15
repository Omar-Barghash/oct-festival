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
        await pg.click('#win [data-go=board]'); await pg.wait_for_timeout(800)
        await pg.screenshot(path=f'{OUT}/09_board_teams.png', full_page=True)
        await pg.click('#bTabs [data-t=people]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/10_board_people.png', full_page=True)
        await pg.click('#bTabs [data-t=game]'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=f'{OUT}/11_board_game.png', full_page=True)
        await pg.goto(URL + '#home'); await pg.wait_for_timeout(800)
        await pg.screenshot(path=f'{OUT}/12_home_registered.png', full_page=True)
        # staff: station scorer
        await pg.goto(URL + '#staff'); await pg.wait_for_timeout(500)
        await pg.fill('#pin', '111111'); await pg.click('#pinBtn'); await pg.wait_for_timeout(600)
        await pg.click('#stTeams button[data-team="3"]'); await pg.wait_for_timeout(500)
        await pg.fill('#stPts', '77'); await pg.screenshot(path=f'{OUT}/13_station_score.png', full_page=True)
        await pg.click('#stSave'); await pg.wait_for_timeout(600)
        assert '77' in await pg.inner_text('#stTeams button[data-team="3"]')
        await pg.click('#stOut'); await pg.fill('#pin', '222222'); await pg.click('#pinBtn'); await pg.wait_for_timeout(600)
        await pg.click('#stTeams button[data-team="5"]'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f'{OUT}/14_poster_score.png', full_page=True)
        await pg.click('#stSave'); await pg.wait_for_timeout(500)
        await pg.click('#stOut'); await pg.fill('#pin', '000000'); await pg.click('#pinBtn'); await pg.wait_for_timeout(600)
        await pg.screenshot(path=f'{OUT}/15_admin.png', full_page=True)
        # desktop / big screen board
        pg2 = await b.new_page(viewport={'width': 1366, 'height': 768})
        await pg2.goto('http://127.0.0.1:8765/index.html?screen=1#board'); await pg2.wait_for_timeout(900)
        await pg2.screenshot(path=f'{OUT}/16_screen_board.png')
        print('errors:', errs); assert not errs
        await b.close()
asyncio.run(main())
print('UI OK')
