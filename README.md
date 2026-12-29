# مهرجان OCT السينمائي · OCT Film Festival app (v1.18.0)

The festival app for the Mars OCT HSE Day (Tue 22 Dec 2026). Built by BGS Group / Evexía (Abkarino).
One link for everyone: associates register, play «جحيم تحت الماء», and follow the scoreboard;
station scorers, the poster committee, Got Talent and admins score from the same app with a PIN.

## How it fits together

```
Phone (GitHub Pages, this repo)  ──POST──>  Apps Script web app (backend/Code.gs)
                                              │
                                              ▼
                     Google Sheet «OCT Film Festival_Score Center_v1» (Omar's Drive)
                     Ledger = every point in the festival, one row per key (no double counting)
                              ▲                         ▲
     every 10 min: QR Quest Results › Leaderboard   Team Registration responses › Teams
```

| Source | Who enters it | Ledger key | Counts for |
|---|---|---|---|
| «جحيم تحت الماء» online game | the server, after replaying every move and timing it | `game:huw:<mobile>` (best run only) | the person + their team |
| «ازاي تخنق زينب؟» sorting game | the server, after replaying the deposit log (30 items, wrong bins = mistakes) and timing it | `game:zb:<mobile>` (first finished run only, then locked) | the person + their team |
| «من سيوفر المليون» quiz (`mil/`) | the server: it alone knows the answers (Sheet › MilBank tab, not in this public repo), checks each answer and the time, one counted run per person (a dropped connection resumes the same question); points = correct answers × `mil_points_per_q` (falls back to the 5 / 10 safe havens on a wrong answer) | `game:mil:<mobile>` | the person + their team |
| QR frames | imported from the QR Quest Results sheet | `qr:<mobile>` | the person + their team |
| Activity stations (7 films) | station scorer (PIN) | `station:<id>:<team>` | team |
| Poster committee | each committee member (PIN), 4 criteria → /100, averaged | `poster:<team>:<member>` | team |
| OCT Got Talent | 3 judges score each act (message 40 · creativity 30 · participation 20 · stage 10), audience votes 5 min after «انهِ الفقرة»; Best Performance = 50/50; shown after «إعلان النتايج» (tabs RunningOrder, GTScores, GTVotes). Plan B: admin types a final /100 | `gt:<team>` (manual) | team |
| «الهرم الرابع» inspection + Lifting Permit, «الحادثة العالمية التالتة» 5 Whys (v1.13.0) | the team types it in the app (home tiles, from Tue 06:00; staff any time) → Forms tab, one row per team. Criteria with judge «ميكي» are scored by Mickey: rows in the AIMarks tab (station, team_no, marks JSON) → cron merges them into Marks + Ledger; station scorers see the team's sheet read-only and can't change Mickey's criteria. Settings `forms_open` = FALSE stops team saves | `station:<id>:<team>` (merged) | team |
| «الناظر» buzzers (`nazer/`, v1.14.0) | nobody — it runs the match and shows the final score; the scorer then types it in the station sheet. Questions: sheet › NazerBank (moderator only, `nzHost`). Players press on their own phones over two public MQTT brokers at once, AES-encrypted with a key from `nzRoom`; the moderator's phone is the referee. No internet: `nazer/?duel=1`, one phone between the teams | – | – |
| «الكنز» chest questions (`kenz/`, v1.14.1) | nobody — 3 boxes × 3 questions; the number of the chosen option is a digit of the padlock. The page never says right or wrong and the answers are not in this repo (answer key: Drive). Station scorer counts them as before | – | – |
| «بين التانك والأرض» papers (`tank/`, v1.14.2) | nobody — scenario, errors sheet, authorised names and 5 SDS files as buttons, open to everyone without login. The judge's score sheet holds the answers and stays out of this repo | – | – |
| Bonus / penalty | admin | `bonus:<team>:<time>` | team |

**Best team** = weighted mix of 0–100 parts (weights in the sheet's Settings tab):
stations 40 · Got Talent 30 · posters 10 · team members' own points 20, plus any bonus.
**Best associate** = the person's own points (QR + games).

Phone numbers never leave the sheet: the public scoreboard shows names and the last 3 digits only.

## 22 Dec version = locked, kept separately (v1.15.1)
Every page of the 22 Dec festival loads `js/gate.js` first; without the passcode it goes to `gate.html` (passcode in the festival's Drive folder, not here). Not encryption: the repo is public.
Untouched copy of the code as it ran on the day: branch `archive/festival-22-dec-2026` (never merge into it or delete it). Its data stays in the Score Center sheet; the live edition never writes there.

## Live edition (`live/`, v1.18.0, 30 Dec 2026)
70 associates who missed the day: 10 teams × 7. Teams 1–5 play here 10–12 while 6–10 are with Quality, then they swap 1–3. `live/?host=1` = the presenter's laptop (passcode; also in the Drive guide), the QR on it = the phones. One QR and one score sheet for the whole day (`lvG3_D` in localStorage); rehearsals are a separate game (`lvG3_T`).
- No server and no sheet: the laptop is the referee and keeps names, mobile numbers, answers and scores in its own localStorage (reload-safe). Use the same laptop and browser all day. Mobile numbers are never sent back to phones. Export: «الفرق والنقط» › «نزّل كشف الحضور والنتيجة».
- Phones ↔ laptop over the same two public MQTT brokers as the buzzers, AES-encrypted with the secret in the QR.
- The clock starts when the question appears. Space / arrow = next, P = pause. «✕ خروج» leaves at any time, nothing is lost.
- `core.js` rules · `games.js` games on the phone (bin race, river, treasure, 8 kW) · `live.js` phone + presenter. Kinds of question: mcq, multi, order = the captain's phone; quest («الكنز») = any phone of the team opens the three boxes; power («اللمبي») = the captain's phone is the switch board with no names, the other phones see the plant live; buzz = first press; vote, race, river = every phone.
- `art/` = the approved chest photo cut into lid / body / lock, the mirror lettering, the plant board and the switch-board wood (Drive › 04_Design_and_Artwork). The 26 circuits come from Circuit Schedule v3.
- `story/` = the incident films: picture + voice (AI voices made for the characters) + captions; the texts, camera moves and caption times are in the bank. Replace a voice = same file name, then rebuild the bank so the captions match.
- Questions: `live/bank.enc.json`, encrypted with the passcode because this repo is public. Never commit the plain bank; source: Drive › OCT Film Festival Live Edition.
- **Two rooms, one app (v1.18.0).** The menu after the passcode picks the room: «السيفتي» or «الكواليتي» (`&room=q` preselects it). One laptop per room, each with its own QR, its own game (`lvG3_D` / `lvG3_QD`) and the opposite five teams of the same session. A phone that registered in one room enters the other by scanning its QR (`lvMe`, same day only).
- The two laptops exchange scores, team names and progress over the same brokers (`BANK.hs` is the shared secret), so «بطل اليوم» adds up by itself; a score typed by hand is kept. Never open the same room's day game on two laptops.
- Quality games: erase, bins (speed) · spot (taps on a picture, places stay on the laptop) · path, sort (the captain fills the board, his team watches). Pictures in `live/q/` come from the Quality team's files; rounds in the bank under `QA` / `QB`, same length as Safety (48 questions).
- Buzzer: a wrong answer is struck out and the buzzer opens again for the other teams with at least 15 s, until one choice is left.
- No internet: the presenter clicks a team at the bottom of the screen and types its answer.
- Tests: `node tests/live.test.js [bank.json]`; `python3 tests/ui_live.test.py OUT PASSCODE bank.json A|B` (serve on 8765 + `tests/nazer_broker.js`); `tests/ui_quality.test.py` = both rooms together, same arguments.

## Files
- `index.html`, `css/`, `js/`, `assets/`, `fonts/` — the app (static, GitHub Pages).
- `js/config.js` — the only line to change: `API_URL` = the Apps Script web-app URL. Empty = demo mode.
- `backend/Code.gs`, `backend/appsscript.json` — the API. Run `setup()` once, then deploy as a web app.
- `tests/` — `node tests/rules.test.js`, `node tests/backend.test.js`, `python3 tests/ui.test.py`, `python3 tests/ui_zb.test.py` (serve the folder on port 8765 first).
- `assets/zb/` — «ازاي تخنق زينب؟» art: Gemini (Nano Banana) generations cut out on green/magenta; faces cropped from Omar's reference. Sources in Drive › 04_Design_and_Artwork › Game 2 › 01_Game-Art.

## Run it on the day — troubleshooting
- **Scoreboard not moving** → open the sheet › Log tab for errors; admin can press «سحب نقط الـQR» and «تحديث تاب Scoreboard».
- **A scorer lost their PIN** → sheet › Staff tab (column pin). Set `active` to FALSE to block a PIN.
- **Close the game / hide the board / stop scoring** → sheet › Settings: `huw_open`, `zb_open`, `board_public`, `scoring_open`.
- **«من سيوفر المليون»** → questions in sheet › MilBank (a1 = the right answer, level 1–15, active TRUE/FALSE); Settings: `mil_open`, `mil_points_per_q`, `mil_grace_sec`. Music: `mil/audio/` cut from the show's soundtrack (cue list in Drive › 4. من سيوفر المليون).
- **«زينب» time limit and points** → sheet › Settings: `zb_time_sec`, `zb_points_*`, `zb_fast_sec`, `zb_good_sec` (defaults in Code.gs apply until a row is added).
- **Change weights or game points** → sheet › Settings. The board updates within 30 seconds.
- **Someone picked the wrong team** → sheet › Associates, change `team_no`.
- **Internet down at a station** → paper score sheet, admin enters it later (it overwrites by key, nothing doubles).

## Release
Version in `js/config.js`, `css` / `js` query strings and `sw.js` cache name. Work on a branch, run the tests, then merge.
Fonts: Cairo, Aref Ruqaa, Oswald (SIL Open Font License).
