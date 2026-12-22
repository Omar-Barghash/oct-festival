/**
 * OCT Film Festival — Score Center API (v1)
 * BGS Group · Abkarino · 2026-12-15
 *
 * One Google Sheet is the single source of truth for every point in the festival.
 * Every point is ONE row in the "Ledger" tab with a unique key, so re-sending or
 * re-importing never double-counts (rows are upserted by key).
 *
 * Sources that write to the Ledger:
 *   game:huw      — «جحيم تحت الماء» online game (server-verified moves + server time)
 *   game:zb       — «ازاي تخنق زينب؟» sorting game (server replays the deposit log + server time)
 *   game:mil      — «من سيوفر المليون» quiz (v1.10.0): the answers live only in the MilBank tab; the server checks every answer
 *   qr            — QR quest points, imported from the QR Quest Results sheet (read-only)
 *   station:<id>  — activity station score per team /100 (station scorer, PIN). Since v1.6.0 the scorer ticks the
 *                   station's scoring sheet (Criteria tab) and the server computes the /100; ticks are kept in Marks.
 *   poster        — poster committee score per team per committee member (PIN)
 *   gt            — OCT Got Talent final score per team (0–100, head of panel / admin)
 *   bonus         — manual bonus/penalty (admin)
 *
 * v1.13.0 (20 Dec 2026): two stations are filled in by the TEAM in the app (Forms tab, one row per team):
 *   haram — pre-use inspection of the 5 lifting items + ONE Lifting Permit for the whole task
 *   ww3   — the 5 Whys investigation sheet for the 5 incidents
 * Criteria whose judge is «ميكي» are scored by Mickey (Claude) from those forms: Mickey writes rows to the
 * AIMarks tab and cron() merges them into Marks + Ledger. Station scorers can't change those criteria.
 *
 * Deploy: Extensions-free standalone project → Deploy → New deployment → Web app,
 * Execute as: Me, Who has access: Anyone. Run setup() once first.
 */

var SHEET_ID = '1jGYqCA3Crbsa26fgwR-ULvCRdUQSNHHCrEadxuwKzJE';
var QR_RESULTS_ID = '1AKViWQcOs0RTolByn2LaSyRsmMc9hasXZK2bZWxjBVY';   // QR Quest Results (read only)
var TEAM_REG_ID = '1G9yU7KSIfzDiAtUs9eQav-zzwIeme6e0EnJHJqMNeU0';     // Team Registration responses (read only)
var TZ = 'Africa/Cairo';
var VERSION = '1.14.0';

var TABS = {
  Settings: ['key', 'value', 'notes'],
  Teams: ['team_no', 'studio', 'film', 'director', 'members', 'active', 'size'],   // size: actual team size when it differs from the form (v1.8.3)
  Stations: ['id', 'name_ar', 'name_en', 'max_points', 'active'],
  Staff: ['name', 'role', 'scope', 'pin', 'active'],
  Associates: ['mobile', 'name', 'team_no', 'registered_at', 'token_hash', 'source'],
  Ledger: ['key', 'updated_at', 'category', 'source', 'team_no', 'mobile', 'name', 'points', 'max_points', 'by', 'note'],
  Plays: ['time', 'mobile', 'name', 'team_no', 'game', 'ms', 'trips', 'valid', 'points', 'reason'],
  Scoreboard: [],
  Log: ['time', 'action', 'who', 'detail'],
  Criteria: ['station', 'id', 'group', 'text', 'how', 'type', 'points', 'max_count', 'judge', 'critical', 'order', 'active'],
  Marks: ['key', 'updated_at', 'station', 'team_no', 'marks', 'raw', 'max', 'score', 'by'],
  Forms: ['key', 'station', 'team_no', 'data', 'first_at', 'updated_at', 'by', 'mobile', 'saves'],   // v1.13.0: team forms typed in the app (Lifting Permit, 5 Whys)
  AIMarks: ['station', 'team_no', 'marks', 'note', 'by', 'status', 'done_at'],                       // v1.13.0: Mickey's marks, imported by cron into Marks + Ledger
  // v1.8.0 (Omar, 18 Dec 2026): one person on two numbers. alias → main. kind: typo (QR mobile typed with 1–2 digits wrong,
  // same name) or merged (two app accounts of one person). active = TRUE to apply.
  Aliases: ['alias_mobile', 'main_mobile', 'name', 'kind', 'active', 'added_at', 'note'],
  // v1.8.0: test registrations moved out of Associates/Ledger; the QR import skips these mobiles. Delete a row to restore.
  Archived: ['archived_at', 'mobile', 'name', 'from_tab', 'reason', 'row'],
  // v1.10.0 «من سيوفر المليون»: a1 = the correct answer (the app shuffles). level 1–15. Not in the public repo on purpose.
  MilBank: ['id', 'level', 'type', 'q', 'a1', 'a2', 'a3', 'a4', 'expl', 'source', 'active'],
  // v1.14.0 «الناظر»: 5 sessions × 12 questions, sent to the moderator's phone only. correct = أ / ب / ج.
  NazerBank: ['id', 'session', 'session_name', 'q', 'a', 'b', 'c', 'correct', 'note', 'source', 'points', 'active']
};

var DEFAULT_SETTINGS = [
  ['weight_stations', 40, 'وزن المحطات في ترتيب الفرق (%)'],
  ['weight_gt', 30, 'وزن OCT Got Talent (%)'],
  ['weight_posters', 10, 'وزن تقييم لجنة البوسترات (%)'],
  ['weight_associates', 20, 'وزن نقط أفراد الفريق (QR + ألعاب) (%)'],
  ['huw_open', 'TRUE', 'اللعبة مفتوحة للتسجيل؟ TRUE / FALSE'],
  ['huw_points_finish', 20, 'نقط إنهاء «جحيم تحت الماء»'],
  ['huw_points_perfect', 5, 'بونص الحل المثالي (11 رحلة)'],
  ['huw_fast_sec', 120, 'لو الوقت أقل من أو يساوي ده (ثانية)…'],
  ['huw_points_fast', 5, '…ياخد البونص ده'],
  ['huw_good_sec', 240, 'لو الوقت أقل من أو يساوي ده (ثانية)…'],
  ['huw_points_good', 3, '…ياخد البونص ده'],
  ['huw_min_sec', 20, 'أي حل أسرع من كده يترفض (غش)'],
  ['zb_open', 'TRUE', '«ازاي تخنق زينب؟» مفتوحة؟ TRUE / FALSE'],
  ['zb_time_sec', 180, 'وقت «زينب» (ثانية) — لو خلص اللاعب يخسر'],
  ['zb_points_finish', 20, 'نقط إنهاء «زينب» (فرز الـ30 قطعة)'],
  ['zb_points_clean', 5, 'بونص من غير ولا غلطة'],
  ['zb_fast_sec', 90, 'لو الوقت أقل من أو يساوي ده (ثانية)…'],
  ['zb_points_fast', 5, '…ياخد البونص ده'],
  ['zb_good_sec', 130, 'لو الوقت أقل من أو يساوي ده (ثانية)…'],
  ['zb_points_good', 3, '…ياخد البونص ده'],
  ['zb_min_sec', 25, 'أي فرز أسرع من كده يترفض (غش)'],
  ['mil_open', 'TRUE', '«من سيوفر المليون» مفتوحة؟ TRUE / FALSE'],
  ['mil_points_per_q', 2, 'نقط كل إجابة صح في «من سيوفر المليون» (15 سؤال = 30)'],
  ['mil_grace_sec', 20, 'سماح النت فوق وقت السؤال (ثانية)'],
  ['mil_retry_penalty', 1, 'خصم نقط عن كل محاولة زيادة في «من سيوفر المليون» (المحاولة الأولى من غير خصم، والخصم ما يعديش نص النقط)'],
  ['qr_import', 'TRUE', 'سحب نقط كوادر الـQR أوتوماتيك؟'],
  ['board_public', 'TRUE', 'السكوربورد ظاهر للناس؟'],
  ['scoring_open', 'TRUE', 'الحكام والمحطات يقدروا يسجلوا؟']
];

var DEFAULT_STATIONS = [
  ['kenz', 'الكنز', 'The Treasure', 100, 'TRUE'],
  ['rahina', 'بين التانك والأرض', 'Between the Tank and the Ground', 100, 'TRUE'],
  ['lemby', 'اللمبي 8 كيلووات', 'El Lemby 8 kW', 100, 'TRUE'],
  ['dawarly', 'دورلي شكراً', 'Please Recycle', 100, 'FALSE'],   // side activity, no points (Omar, 17 Dec)
  ['ww3', 'الحادثة العالمية التالتة', 'World Incident III', 100, 'TRUE'],
  ['haram', 'الهرم الرابع', 'The Fourth Pyramid', 100, 'TRUE'],
  ['nazer', 'الناظر', 'El Nazer', 100, 'TRUE']
];

// Station scoring sheets v2 (17 Dec 2026, Omar feedback). Used only when the Criteria tab is missing or empty — edit the tab, not this.
// Columns: station, id, group, text, how, type (check|count|scale|penalty|fail|bonus), points, max_count, judge, critical, order
var DEFAULT_CRITERIA = [
  ["kenz", "K01", "الموارد المستخبية", "استخدموا الموارد اللي محدش قالهم عليها", "عدّ: صندوق الـ SOPs، دفاتر التصاريح، أدوات العزل، المانيوال (من 0 لـ 4)", "count", 3, 4, "", "N", 1],
  ["kenz", "K02", "التصاريح", "Line Breaking Permit اتملى صح قبل أي فك", "فيه أسامي اللي شغالين = الأقفال على الصندوق", "check", 8, 1, "", "N", 2],
  ["kenz", "K03", "الأنشطة الخمسة", "الفلكسبل: التسليم اتعمل صح", "قفله اتحط قبل ما قفل السيرفيس يتشال، واللوج بوك اتمضى", "check", 10, 1, "", "Y", 3],
  ["kenz", "K04", "الأنشطة الخمسة", "الجيج: التسليم اتعمل صح", "نفس الفلكسبل", "check", 10, 1, "", "Y", 4],
  ["kenz", "K05", "الأنشطة الخمسة", "الترومبة: عزلوا الـ 3 مصادر وكل فرد قفّل على Group LOTO Box", "E-02 وW-03 وW-04", "check", 12, 1, "", "Y", 5],
  ["kenz", "K06", "الأنشطة الخمسة", "الصمام: ما اعتبروش XV-01 نقطة عزل، وعزلوا الهوا والمية", "A-03 وW-05 وW-06", "check", 12, 1, "", "Y", 6],
  ["kenz", "K07", "الأنشطة الخمسة", "اللوحة: عزلوا من DB-00 وقاسوا Live–Dead–Live", "مش من سكينة الباب بس", "check", 10, 1, "", "Y", 7],
  ["kenz", "K08", "التحقق", "عدد الأنشطة اللي اتحققوا فيها إن الطاقة صفر قبل الشغل", "Try-out أو قراية صفر (من 0 لـ 5)", "count", 2, 5, "", "N", 8],
  ["kenz", "K09", "الكنز", "عدد أسئلة الكنز اللي اتحلّت صح", "من 0 لـ 9", "count", 1, 9, "", "N", 9],
  ["kenz", "K10", "الكنز", "محضر قص القفل اتعمل كامل", "اتصلوا بصاحب القفل + الفورم متملي + اللجنة مضت", "check", 7, 1, "", "N", 10],
  ["kenz", "X01", "خصومات", "مصدر طاقة فضل من غير قفل، أو حد اشتغل قبل التحقق", "لكل مرة", "penalty", -5, 5, "", "Y", 11],
  ["kenz", "X02", "خصومات", "مخالفة PPE", "لكل شخص", "penalty", -1, 15, "", "N", 12],
  ["rahina", "B01", "البلاغ", "واحد بس دخل المكان، شاف الانسكاب وسمع الاستغاثة، وبلّغ بالـ Pull Station واللاسلكي (أو التليفون)", "", "check", 6, 1, "", "N", 13],
  ["rahina", "B02", "المستندات", "قروا السيناريو وأخدوا المستندات المطلوبة بس من كومة التصاريح والورق", "", "check", 4, 1, "", "N", 14],
  ["rahina", "B03", "العزل", "LOTO على محبس الخط اللي بيغذي التانك + التحقق بالـ QR + قفل الداخل متركّب", "", "check", 10, 1, "", "N", 15],
  ["rahina", "B04", "التنظيم", "الفريق اتقسم: 2 إنقاذ (داخل + مشرف) و2 حواجز للمكان", "", "check", 3, 1, "", "N", 16],
  ["rahina", "B05", "الإنقاذ", "طلعوا البلاتفورم صح: حزام للاتنين + حزام للضحية + جهاز غازات + كمامة فلتر للداخل، والترايبود اتناول من تحت", "", "check", 5, 1, "", "N", 17],
  ["rahina", "B06", "الإنقاذ", "نصبوا الترايبود وقاسوا الغازات قبل الدخول", "", "check", 10, 1, "", "N", 18],
  ["rahina", "B07", "الإنقاذ", "لقوا قراية N2 واستخدموا الشفط لحد ما القراية بقت صفر", "", "check", 5, 1, "", "N", 19],
  ["rahina", "B08", "الإنقاذ", "الداخل نزل بالكمامة والحزام على السلم وربط الضحية بالحزام التاني", "", "check", 10, 1, "", "N", 20],
  ["rahina", "B09", "الإنقاذ", "المشرف رفع الضحية بالترايبود وكلهم طلعوا على البلاتفورم", "", "check", 6, 1, "", "N", 21],
  ["rahina", "B10", "الإنقاذ", "نقلوا الترايبود جنب الدرابزين ونزّلوا الضحية من هناك", "", "check", 8, 1, "", "N", 22],
  ["rahina", "B11", "الإسعافات", "اتنين إسعافات فكّوا الضحية ونقلوه برّه المكان", "", "check", 6, 1, "", "N", 23],
  ["rahina", "B12", "الانسكاب", "فريق الانسكاب (2): قروا SDS الـ Triquart، لبسوا (مريلة، جوانتي، نضارة، واقي وش) واستخدموا شنطة الانسكاب صح", "", "check", 10, 1, "", "N", 24],
  ["rahina", "B13", "الانسكاب", "غطّوا فتحة الصرف عشان الكيماوي مايوصلش للصرف", "", "check", 5, 1, "", "N", 25],
  ["rahina", "B14", "ورقة السيناريو", "عدد الأخطاء الصح اللي الفريق كتبها في ورقة «أخطاء السيناريو»", "نقطة لكل غلطة صح، لحد 8 (مثال: محمود مش في كشف المصرّح لهم بالأماكن المغلقة، مفيش تصريح دخول، مفيش قياس غازات، دخل لوحده من غير Standby، نقل الكيماوي في زجاجة، ساب الجركن والانسكاب رايح للصرف، الكاميرات مش شغالة، الاستعجال)", "count", 1, 8, "", "N", 26],
  ["rahina", "B15", "ورقة السيناريو", "كتبوا حلول تمنع تكرار الحادثة", "حل واحد مقبول على الأقل يغطي السبب (تصاريح، تدريب، كشف المصرح لهم، متابعة)", "check", 4, 1, "", "N", 27],
  ["rahina", "F01", "أخطاء قاتلة", "دخلوا التانك من غير ما يقروا SDS النيتروجين ويتأكدوا إن القراية صفر", "لو حصلت: الفريق ياخد صفر في المحطة", "fail", 0, 1, "", "Y", 28],
  ["rahina", "F02", "أخطاء قاتلة", "ما عملوش LOTO على محبس النيتروجين اللي ورا التانك", "لو حصلت: الفريق ياخد صفر في المحطة", "fail", 0, 1, "", "Y", 29],
  ["rahina", "X01", "خصومات", "توجيه أو تلقين للفريق من برّه", "لكل مرة", "penalty", -5, 5, "", "N", 30],
  ["ww3", "W1-1", "1 · خميس منصور — تزحلق على زيت (نظافة وانسكابات)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "ميكي", "N", 31],
  ["ww3", "W1-2", "1 · خميس منصور — تزحلق على زيت (نظافة وانسكابات)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "ميكي", "N", 32],
  ["ww3", "W1-3", "1 · خميس منصور — تزحلق على زيت (نظافة وانسكابات)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 33],
  ["ww3", "W1-4", "1 · خميس منصور — تزحلق على زيت (نظافة وانسكابات)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 34],
  ["ww3", "W2-1", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "ميكي", "N", 35],
  ["ww3", "W2-2", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "ميكي", "N", 36],
  ["ww3", "W2-3", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 37],
  ["ww3", "W2-4", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 38],
  ["ww3", "W3-1", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "ميكي", "N", 39],
  ["ww3", "W3-2", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "ميكي", "N", 40],
  ["ww3", "W3-3", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 41],
  ["ww3", "W3-4", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 42],
  ["ww3", "W4-1", "4 · غاندي — تكعبل في عدة متسابة (5S)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "ميكي", "N", 43],
  ["ww3", "W4-2", "4 · غاندي — تكعبل في عدة متسابة (5S)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "ميكي", "N", 44],
  ["ww3", "W4-3", "4 · غاندي — تكعبل في عدة متسابة (5S)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 45],
  ["ww3", "W4-4", "4 · غاندي — تكعبل في عدة متسابة (5S)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 46],
  ["ww3", "W5-1", "5 · علاء الدين + هويدا — حادثة عربية في الجراج (مرور ومشاة)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "ميكي", "N", 47],
  ["ww3", "W5-2", "5 · علاء الدين + هويدا — حادثة عربية في الجراج (مرور ومشاة)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "ميكي", "N", 48],
  ["ww3", "W5-3", "5 · علاء الدين + هويدا — حادثة عربية في الجراج (مرور ومشاة)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 49],
  ["ww3", "W5-4", "5 · علاء الدين + هويدا — حادثة عربية في الجراج (مرور ومشاة)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "ميكي", "N", 50],
  ["lemby", "L01", "المفاتيح", "عدد المفاتيح اللي في وضعها الصح (من 18)", "قارن بخريطة الحكم: تشغيل / قفل / نص", "count", 10, 18, "", "N", 51],
  ["lemby", "X01", "خصومات", "قفلوا حمل نظافة أو سلامة (M2، B7، R1، J3، Q8)", "لكل حمل", "penalty", -25, 5, "", "Y", 52],
  ["lemby", "X02", "خصومات", "قفلوا إضاءة لازم تبقى نص (L7، G2، N5، S6، W4)", "لكل لمبة", "penalty", -15, 5, "", "N", 53],
  ["haram", "P01", "البناء", "عدد أدوار الهرم المكتملة (من 0 لـ 4)", "الهرم 4 أدوار: 4×4 ثم 3×3 ثم 2×2 ثم 1 = 30 كرتونة. الدور يتحسب لو اكتمل", "count", 15, 4, "", "N", 54],
  ["haram", "P02", "الفحص", "عدد المعدات اللي اتفحصت قبل الاستخدام (من 0 لـ 5)", "3 فوركليفت + الونش + البلانكو", "count", 5, 5, "", "N", 55],
  ["haram", "P03", "التصاريح", "اتفتح تصريح رفع (Lifting Permit) واحد للمهمة كلها قبل أول رفعة", "تصريح واحد بيتكتب على الأبلكيشن وفيه كل الأخطار والاحتياطات — مش تصريح لكل رفعة", "check", 20, 1, "", "N", 56],
  ["haram", "P04", "التصاريح", "جودة تصريح الرفع (تقييم ميكي)", "ميكي بيقيّم اللي الفريق كتبه في التصريح على الأبلكيشن، من 0 لـ 10: الأخطار، الاحتياطات، المعدات وفحصها، الأدوار والإشارجي، منطقة العزل وممنوع الوقوف تحت الحمل، الأوزان", "scale", 20, 10, "ميكي", "N", 56.5],
  ["haram", "B01", "بونص", "الإشارجي وجّه حركة المعدات", "مش في الستاندرد: لو عملوها ياخدوا بونص", "bonus", 5, 1, "", "N", 57],
  ["haram", "X01", "خصومات", "شيلة غلط على الوزن", "22.5 كجم شخص، 45 كجم اتنين، أكتر = معدة. لكل مرة", "penalty", -5, 10, "", "Y", 58],
  ["haram", "X02", "خصومات", "استخدموا معدة فيها عيب", "لكل مرة", "penalty", -10, 5, "", "Y", 59],
  ["haram", "X03", "خصومات", "حد دخل منطقة غلط أو وقف تحت الحمل", "لكل مرة", "penalty", -10, 10, "", "Y", 60],
  ["nazer", "N01", "السبورة", "نقط الفريق على السبورة في الجولات التلاتة", "10 للسؤال العادي، 15 للصورة، والسرقة بنص النقط. لو الفريق ماعرفش، السؤال بيروح للجمهور. السقف 150", "scale", 100, 150, "", "N", 61]
];

// ===================== HTTP =====================
function doGet(e) { return handle_(e && e.parameter ? e.parameter : {}); }
function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData.contents || '{}'); } catch (err) { return out_({ ok: false, error: 'bad_json' }); }
  return handle_(body);
}

function handle_(p) {
  var a = p.action || 'ping';
  try {
    var fn = API[a];
    if (!fn) return out_({ ok: false, error: 'unknown_action' });
    var res = fn(p);
    res.ok = res.ok !== false;
    return out_(res);
  } catch (err) {
    log_('error', a, String(err && err.stack || err));
    return out_({ ok: false, error: String(err && err.message || err) });
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ===================== API =====================
var API = {
  ping: function () { return { version: VERSION, now: Date.now() }; },

  config: function () {
    var s = settings_();
    return {
      version: VERSION,
      teams: rows_('Teams').filter(function (t) { return truthy_(t.active); })
        .map(function (t) { return { no: +t.team_no, studio: String(t.studio || ''), film: String(t.film || '') }; })
        .sort(function (a, b) { return a.no - b.no; }),
      stations: rows_('Stations').filter(function (x) { return truthy_(x.active); })
        .map(function (x) { return { id: x.id, name: x.name_ar, en: x.name_en, max: +x.max_points, criteria: criteria_(x.id) }; }),
      huw: { open: truthy_(s.huw_open), finish: +s.huw_points_finish, perfect: +s.huw_points_perfect,
             fastSec: +s.huw_fast_sec, fast: +s.huw_points_fast, goodSec: +s.huw_good_sec, good: +s.huw_points_good },
      zb: zbCfg_(s),
      mil: { open: truthy_(s.mil_open), perQ: +s.mil_points_per_q, max: 15 * (+s.mil_points_per_q) },
      boardPublic: truthy_(s.board_public)
    };
  },

  // ---- associates ----
  register: function (p) {
    var mobile = normMobile_(p.mobile);
    var name = cleanName_(p.name);
    var team = +p.team || 0;
    if (!mobile) return { ok: false, error: 'bad_mobile' };
    if (!name) return { ok: false, error: 'bad_name' };
    if (team && !teamExists_(team)) return { ok: false, error: 'bad_team' };
    var token = Utilities.getUuid();
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      var sh = sheet_('Associates');
      var found = findRow_(sh, 1, mobile);
      var now = stamp_();
      if (found) {
        // same mobile on a new phone: keep the original team (changing team needs the admin)
        var cur = sh.getRange(found, 1, 1, 6).getValues()[0];
        var keepTeam = +cur[2] || team;
        sh.getRange(found, 2, 1, 5).setValues([[name, keepTeam || '', cur[3] || now, hash_(token), cur[5] || 'app']]);
        team = keepTeam;
      } else {
        sh.appendRow(['\'' + mobile, name, team || '', now, hash_(token), 'app']);
      }
    } finally { lock.releaseLock(); }
    // keep the name on the person's QR / game ledger rows in step
    log_('register', mobile, name + ' · team ' + team);
    return { token: token, me: me_(mobile) };
  },

  me: function (p) {
    var who = auth_(p);
    return { me: me_(who.mobile) };
  },

  // ---- game: «جحيم تحت الماء» ----
  gameStart: function (p) {
    var who = auth_(p);
    var s = settings_();
    if (!truthy_(s.huw_open)) return { ok: false, error: 'game_closed' };
    if (gameDone_('game:huw:', who.mobile)) return { ok: false, error: 'huw_done' };   // one correct solve per person (any of their numbers)
    var attempt = huwAttempt_(who.mobile, true);                                          // every «أكشن» = one attempt
    var runId = Utilities.getUuid();
    CacheService.getScriptCache().put('run_' + runId, JSON.stringify({ m: who.mobile, t0: Date.now() }), 21600);
    return { runId: runId, attempt: attempt };
  },

  gameFinish: function (p) {
    var who = auth_(p);
    var cache = CacheService.getScriptCache();
    var raw = cache.get('run_' + p.runId);
    if (!raw) return { ok: false, error: 'run_expired' };
    var run = JSON.parse(raw);
    if (run.m !== who.mobile) return { ok: false, error: 'run_mismatch' };
    cache.remove('run_' + p.runId);                     // one finish per run
    var ms = Date.now() - run.t0;
    var s = settings_();
    var check = HUW.replay(p.moves);
    var reason = check.ok ? '' : check.error;
    if (check.ok && ms < (+s.huw_min_sec) * 1000) { check.ok = false; reason = 'too_fast'; }
    var pts = check.ok ? HUW.points(ms, check.trips, s) : 0;
    var person = associate_(who.mobile);
    sheet_('Plays').appendRow([stamp_(), '\'' + who.mobile, person.name, person.team || '', 'huw', ms, check.trips || 0, check.ok, pts, reason]);
    if (!check.ok) return { ok: false, error: reason };

    // only the FIRST correct solve counts; after it the game is locked for this person (Omar, 16 Dec 2026)
    var key = 'game:huw:' + who.mobile;
    if (gameDone_('game:huw:', who.mobile)) return { ok: false, error: 'huw_done' };
    var attempts = huwAttempt_(who.mobile, false) || 1;
    ledgerUpsert_({ key: key, category: 'associate', source: 'game:huw', team_no: person.team || '', mobile: who.mobile,
      name: person.name, points: pts, max_points: HUW.maxPoints(s), by: 'game', note: 'ms=' + ms + ' trips=' + check.trips + ' attempts=' + attempts });
    bust_();
    return { ms: ms, trips: check.trips, points: pts, attempts: attempts, best: true, bestMs: ms, done: true,
             top: truthy_(s.board_public) ? gameTop_(10) : [], me: me_(who.mobile) };
  },

  gameBoard: function (p) { return truthy_(settings_().board_public) || isAdmin_(p) ? { top: gameTop_(10) } : { top: [] }; },

  // ---- game: «ازاي تخنق زينب؟» (same rules as «جحيم تحت الماء»: first win counts, then locked) ----
  zbStart: function (p) {
    var who = auth_(p);
    var s = settings_();
    if (!truthy_(s.zb_open)) return { ok: false, error: 'game_closed' };
    if (gameDone_('game:zb:', who.mobile)) return { ok: false, error: 'zb_done' };
    var attempt = gameAttempt_('zb_att_', who.mobile, true);
    var runId = Utilities.getUuid();
    CacheService.getScriptCache().put('zbrun_' + runId, JSON.stringify({ m: who.mobile, t0: Date.now() }), 21600);
    return { runId: runId, attempt: attempt, timeSec: +s.zb_time_sec };
  },

  zbFinish: function (p) {
    var who = auth_(p);
    var cache = CacheService.getScriptCache();
    var raw = cache.get('zbrun_' + p.runId);
    if (!raw) return { ok: false, error: 'run_expired' };
    var run = JSON.parse(raw);
    if (run.m !== who.mobile) return { ok: false, error: 'run_mismatch' };
    cache.remove('zbrun_' + p.runId);
    var ms = Date.now() - run.t0;
    var s = settings_();
    var log = p.log;
    if (typeof log === 'string') { try { log = JSON.parse(log); } catch (e) { log = null; } }
    var check = ZB.replay(log, ms);
    var reason = check.ok ? '' : check.error;
    if (check.ok && ms < (+s.zb_min_sec) * 1000) { check.ok = false; reason = 'too_fast'; }
    if (check.ok && ms > (+s.zb_time_sec + 15) * 1000) { check.ok = false; reason = 'time_up'; }
    var pts = check.ok ? ZB.points(ms, check.mistakes, zbCfg_(s)) : 0;
    var person = associate_(who.mobile);
    sheet_('Plays').appendRow([stamp_(), '\'' + who.mobile, person.name, person.team || '', 'zb', ms, check.mistakes || 0, check.ok, pts, reason]);
    if (!check.ok) return { ok: false, error: reason };
    var key = 'game:zb:' + who.mobile;
    if (gameDone_('game:zb:', who.mobile)) return { ok: false, error: 'zb_done' };
    var attempts = gameAttempt_('zb_att_', who.mobile, false) || 1;
    ledgerUpsert_({ key: key, category: 'associate', source: 'game:zb', team_no: person.team || '', mobile: who.mobile,
      name: person.name, points: pts, max_points: +s.zb_points_finish + +s.zb_points_clean + +s.zb_points_fast, by: 'game',
      note: 'ms=' + ms + ' mistakes=' + check.mistakes + ' attempts=' + attempts });
    bust_();
    return { ms: ms, mistakes: check.mistakes, points: pts, attempts: attempts, done: true,
             top: truthy_(s.board_public) ? zbTop_(10) : [], me: me_(who.mobile) };
  },

  // ---- game: «من سيوفر المليون» (v1.10.0, Omar 20 Dec 2026); open replays, BEST run counts (Omar, 21 Dec 2026); a dropped connection resumes the same run ----
  milStart: function (p) {
    var who = auth_(p), s = settings_();
    if (!truthy_(s.mil_open)) return { ok: false, error: 'game_closed' };
    // admins & moderators can play again and again to test; their runs never touch the scores (Omar, 20 Dec 2026)
    var test = false; try { test = !!(p.staffToken && staff_(p)); } catch (e) { test = false; }
    var run = milRun_(who.mobile);
    if (run) return milPub_(run, { resumed: true });
    if (!MIL.bank().length) return { ok: false, error: 'game_closed' };
    CacheService.getScriptCache().remove('millast_' + mainOf_(who.mobile));
    run = { m: who.mobile, lv: 0, used: [], ll: {}, t0: Date.now(), test: test, attempt: test ? 0 : gameAttempt_('mil_att_', who.mobile, true) };
    MIL.next(run); milSave_(run);
    return milPub_(run, { resumed: false });
  },
  milAnswer: function (p) {
    // Omar 20 Dec 2026 (محمد إسماعيل، سؤال COP27): a retry after a dropped reply must NOT be judged against the NEXT question.
    // The app sends the level it is answering; a repeat for the same level gets the first reply back, unchanged.
    var who = auth_(p), hasLv = p.lv !== undefined && p.lv !== '' && p.lv !== null, plv = +p.lv;
    var run = milRun_(who.mobile), last = milLast_(who.mobile);
    if (hasLv && last && last.lv === plv && (!run || run.t0 === last.t0)) return last.res;
    if (!run) return { ok: false, error: 'run_expired' };
    if (hasLv && run.lv !== plv) return { ok: false, error: 'run_expired' };
    var lvNow = run.lv, t0 = run.t0, res = milJudge_(run, p);
    milLastSave_(who.mobile, { lv: lvNow, t0: t0, res: res });
    return res;
  },
  milLL: function (p) {
    var who = auth_(p), run = milRun_(who.mobile), kind = String(p.kind);
    if (!run) return { ok: false, error: 'run_expired' };
    if (['fifty', 'aud', 'phone'].indexOf(kind) < 0) return { ok: false, error: 'bad_ll' };
    if (run.ll[kind]) return { ok: false, error: 'll_used' };
    var res = MIL.lifeline(run, kind); run.ll[kind] = 1; milSave_(run);
    return res;
  },
  // Omar 21 Dec 2026 (Hader Hasan, LED question): the question clock starts when the player SEES the question, not when the
  // server hands it over — a player reading the explanation before «السؤال اللي بعده» was judged late on a right answer.
  milShow: function (p) {
    var who = auth_(p), run = milRun_(who.mobile);
    if (!run) return { ok: false, error: 'run_expired' };
    if (+p.lv === run.lv && !run.q.shown) { run.q.shown = Math.min(Date.now(), run.q.at + 180000); milSave_(run); }
    return { shown: true };
  },
  milWalk: function (p) {
    var who = auth_(p), run = milRun_(who.mobile);
    if (!run) return { ok: false, error: 'run_expired' };
    return { end: milFinish_(run, 'walk') };
  },

  // admins & moderators: top 10, how many played, average level, the questions that knock people out (Omar, 20 Dec 2026)
  milBoard: function (p) { staff_(p); return { top: milTop_(10), stats: milStats_() }; },

  zbBoard: function (p) { return truthy_(settings_().board_public) || isAdmin_(p) ? { top: zbTop_(10) } : { top: [] }; },

  // ---- scoreboard ----
  board: function (p) {
    var s = settings_();
    if (!truthy_(s.board_public) && !isAdmin_(p)) return { ok: false, error: 'board_hidden' };
    var c = CacheService.getScriptCache().get('board');
    if (c) return JSON.parse(c);
    var b = computeBoard_();
    var res = { teams: b.teams, associates: b.associates.slice(0, 20).map(stripMobile_), game: gameTop_(10), zb: zbTop_(10), weights: b.weights, at: Date.now() };
    CacheService.getScriptCache().put('board', JSON.stringify(res), 30);
    return res;
  },

  // ---- staff ----
  staffLogin: function (p) {
    var st = staffByPin_(p.pin);
    if (!st) return { ok: false, error: 'bad_pin' };
    var tok = Utilities.getUuid();
    CacheService.getScriptCache().put('staff_' + tok, JSON.stringify(st), 21600);
    log_('staffLogin', st.name, st.role + ' ' + st.scope);
    return { staffToken: tok, staff: st, existing: staffScores_(st) };
  },

  // station / poster / gt score for one team
  score: function (p) {
    var st = staff_(p);
    var s = settings_();
    if (!truthy_(s.scoring_open) && st.role !== 'admin') return { ok: false, error: 'scoring_closed' };
    var team = +p.team;
    if (!teamExists_(team)) return { ok: false, error: 'bad_team' };
    var kind = String(p.kind || st.role);
    var pts = Number(p.points);
    var key, source, max, cat = 'team';
    if (kind === 'station') {
      var stationId = st.role === 'admin' ? String(p.scope) : st.scope;
      var stn = rows_('Stations').filter(function (x) { return x.id === stationId; })[0];
      if (!stn) return { ok: false, error: 'bad_station' };
      max = +stn.max_points; key = 'station:' + stationId + ':' + team; source = 'station:' + stationId;
      var crit = criteria_(stationId);
      if (p.marks && typeof p.marks === 'object' && crit.length) {
        if (st.role !== 'admin') crit.forEach(function (c) { if (c.judge === AI_JUDGE) delete p.marks[c.id]; });   // Mickey's criteria come only from AIMarks
        var sheetRes = saveMarks_(stationId, team, p.marks, st.name, crit);
        pts = Math.round(sheetRes.pct / 100 * max * 10) / 10;
        p.note = sheetRes.raw + ' / ' + sheetRes.max + ' (' + sheetRes.done + ' / ' + sheetRes.total + ' بند)' + (sheetRes.failed ? ' · صفر: خطأ قاتل' : '') + (p.note ? ' · ' + p.note : '');
      }
    } else if (kind === 'poster') {
      if (st.role !== 'poster' && st.role !== 'admin') return { ok: false, error: 'forbidden' };
      max = 100; key = 'poster:' + team + ':' + st.name; source = 'poster';
    } else if (kind === 'gt') {
      if (st.role !== 'admin') return { ok: false, error: 'forbidden' };   // manual override, admin only (Omar, 17 Dec)
      max = 100; key = 'gt:' + team; source = 'gt';
    } else if (kind === 'bonus') {
      if (st.role !== 'admin') return { ok: false, error: 'forbidden' };
      max = 0; key = 'bonus:' + team + ':' + Date.now(); source = 'bonus';
    } else return { ok: false, error: 'bad_kind' };
    if (kind !== 'station' && st.role === 'station') return { ok: false, error: 'forbidden' };
    if (!isFinite(pts) || (max && (pts < 0 || pts > max))) return { ok: false, error: 'bad_points' };
    ledgerUpsert_({ key: key, category: cat, source: source, team_no: team, mobile: '', name: '', points: pts,
      max_points: max, by: st.name, note: String(p.note || '').slice(0, 300) });
    bust_();
    log_('score', st.name, key + ' = ' + pts);
    return { saved: key, points: pts, existing: staffScores_(st) };
  },

  // ---- team forms (v1.13.0) ----
  formGet: function (p) { var c = formCtx_(p, 'get'); return { form: formRow_(c.station, c.team) }; },
  formView: function (p) { var c = formCtx_(p, 'view'); return { form: formRow_(c.station, c.team) }; },
  formSave: function (p) {
    var c = formCtx_(p, 'save');
    var data = String(p.data || '{}');
    if (data.length > 45000) return { ok: false, error: 'too_long' };
    try { if (typeof JSON.parse(data) !== 'object') throw 0; } catch (e) { return { ok: false, error: 'bad_data' }; }
    var key = 'form:' + c.station + ':' + c.team, sh = ensureTab_('Forms');
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      delete _cache.Forms;
      var cur = formRow_(c.station, c.team), now = stamp_();
      var row = [key, c.station, c.team, data, cur ? cur.first_at : now, now, c.by, c.mobile ? '\'' + c.mobile : '', (cur ? +cur.saves || 0 : 0) + 1];
      var at = cur ? findRow_(sh, 1, key) : 0;
      if (at) sh.getRange(at, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
      delete _cache.Forms;
    } finally { lock.releaseLock(); }
    if (!cur) log_('formOpen', c.by, key);
    return { form: formRow_(c.station, c.team) };
  },
  // ---- «الناظر» buzzers (v1.14.0) ----
  nzRoom: function (p) { if (p.staffToken) staff_(p); else auth_(p); return nzCred_(); },   // players: the channel only, never the questions
  nzHost: function (p) {
    var st = staff_(p); if (st.role !== 'admin' && !(st.role === 'station' && st.scope === 'nazer')) throw new Error('forbidden');
    var c = nzCred_();
    c.bank = rows_('NazerBank').filter(function (r) { return r.q && r.correct && (r.active === '' || r.active == null || truthy_(r.active)); })
      .map(function (r) { return { id: +r.id, ses: +r.session, sname: String(r.session_name || ''), q: String(r.q), o: [String(r.a), String(r.b), String(r.c)], c: String(r.correct).trim(), note: String(r.note || ''), pts: +r.points || 10 }; })
      .sort(function (a, b) { return a.ses - b.ses || a.id - b.id; });
    c.teams = rows_('Teams').filter(function (t) { return truthy_(t.active); }).map(function (t) { return { no: +t.team_no, studio: String(t.studio || '') }; });
    return c;
  },
  aiImport: function (p) { staffAdmin_(p); return { imported: importAIMarks_() }; },

  // ---- admin ----
  importQR: function (p) { staffAdmin_(p); return { imported: importQR_() }; },
  syncTeams: function (p) { staffAdmin_(p); return { teams: syncTeams_() }; },
  recompute: function (p) { staffAdmin_(p); writeScoreboard_(); bust_(); return { done: true }; }
};

// ===================== station scoring rules (same as js/station-rules.js) =====================
var STR = (function () {
  function num(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function clean(c, v) {
    var t = c.type, mx = Math.max(1, num(c.max_count) || 1);
    if (t === 'check' || t === 'fail' || t === 'bonus') return num(v) > 0 ? 1 : 0;
    return Math.max(0, Math.min(mx, Math.round(num(v) * 10) / 10));
  }
  function maxOf(c) {
    var t = c.type, p = num(c.points), mx = Math.max(1, num(c.max_count) || 1);
    if (t === 'check' || t === 'scale') return Math.max(0, p);
    if (t === 'count') return Math.max(0, p * mx);
    return 0;
  }
  function earned(c, v) {
    var t = c.type, p = num(c.points), mx = Math.max(1, num(c.max_count) || 1);
    if (t === 'check' || t === 'bonus') return v ? p : 0;
    if (t === 'count' || t === 'penalty') return p * v;
    if (t === 'scale') return p * v / mx;
    return 0;
  }
  function score(criteria, marks) {
    marks = marks || {};
    var max = 0, raw = 0, failed = false, done = 0, out = {};
    criteria.forEach(function (c) {
      max += maxOf(c);
      if (!(c.id in marks) || marks[c.id] === '' || marks[c.id] == null) return;
      var v = clean(c, marks[c.id]); out[c.id] = v; done++;
      if (c.type === 'fail' && v) failed = true;
      raw += earned(c, v);
    });
    raw = Math.round(raw * 10) / 10;
    var pct = max > 0 ? Math.round(Math.max(0, Math.min(max, raw)) / max * 1000) / 10 : 0;
    if (failed) pct = 0;
    return { raw: raw, max: max, pct: pct, failed: failed, done: done, total: criteria.length, marks: out };
  }
  return { score: score, clean: clean, maxOf: maxOf };
})();

// ===================== «جحيم تحت الماء» rules =====================
var HUW = {
  KIND: { R: 1, S: 1, G: 1 },      // inputs: rain, surface, ground
  ALL: ['R', 'S', 'G', 'V', 'P', 'W'],
  bad: function (arr) {
    var a = 0, b = 0;
    arr.forEach(function (k) { if (HUW.KIND[k]) a++; else b++; });
    return a > 0 && b > a;          // outputs outnumber inputs on a bank where inputs exist
  },
  replay: function (moves) {
    if (!Array.isArray(moves) || moves.length < 1 || moves.length > 200) return { ok: false, error: 'bad_moves' };
    var pos = {}; HUW.ALL.forEach(function (k) { pos[k] = 'L'; });
    var boat = 'L';
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      if (!Array.isArray(m) || m.length < 1 || m.length > 2) return { ok: false, error: 'bad_trip_' + (i + 1) };
      if (m.length === 2 && m[0] === m[1]) return { ok: false, error: 'dup_' + (i + 1) };
      var to = boat === 'L' ? 'R' : 'L';
      for (var j = 0; j < m.length; j++) {
        if (!(m[j] in pos) || pos[m[j]] !== boat) return { ok: false, error: 'not_on_bank_' + (i + 1) };
        pos[m[j]] = to;
      }
      boat = to;
      var l = [], r = [];
      HUW.ALL.forEach(function (k) { (pos[k] === 'L' ? l : r).push(k); });
      if (HUW.bad(l) || HUW.bad(r)) return { ok: false, error: 'rule4_trip_' + (i + 1) };
    }
    var done = HUW.ALL.every(function (k) { return pos[k] === 'R'; });
    return done ? { ok: true, trips: moves.length } : { ok: false, error: 'not_finished' };
  },
  points: function (ms, trips, s) {
    var p = +s.huw_points_finish;
    if (trips === 11) p += +s.huw_points_perfect;
    if (ms <= +s.huw_fast_sec * 1000) p += +s.huw_points_fast;
    else if (ms <= +s.huw_good_sec * 1000) p += +s.huw_points_good;
    return p;
  },
  maxPoints: function (s) { return +s.huw_points_finish + +s.huw_points_perfect + +s.huw_points_fast; }
};

// «ازاي تخنق زينب؟» — identical to js/zb-rules.js (tests/rules.test.js checks both)
var ZB = (function () {
  // bins: 0 organic · 1 plastic · 2 paper · 3 metal · 4 hazardous
  var BINS = [
    { n: 'مخلفات عضوية', s: 'عضوي', c: '#3c9a3f' },
    { n: 'مخلفات بلاستيكية', s: 'بلاستيك', c: '#2f6fc4' },
    { n: 'مخلفات ورقية', s: 'ورق', c: '#e0a92a' },
    { n: 'مخلفات معدنية', s: 'معدن', c: '#7b7f86' },
    { n: 'مخلفات خطرة', s: 'خطر', c: '#c0392b' }
  ];
  // [id, Arabic name, bin]
  var ITEMS = [
    ['banana', 'قشرة موز', 0], ['orange', 'قشر برتقال', 0], ['apple', 'بقايا تفاحة', 0],
    ['egg', 'قشر بيض', 0], ['bread', 'بقايا عيش', 0], ['carrot', 'بقايا خضار', 0],
    ['bottle', 'زجاجة مياه بلاستيك', 1], ['bag', 'كيس بلاستيك', 1], ['cup', 'كوباية بلاستيك', 1],
    ['yogurt', 'علبة زبادي', 1], ['shampoo', 'زجاجة شامبو', 1], ['spoon', 'معلقة بلاستيك', 1],
    ['newspaper', 'جريدة', 2], ['box', 'كرتونة', 2], ['paper', 'ورقة متكرمشة', 2],
    ['notebook', 'كشكول قديم', 2], ['envelope', 'ظرف ورقي', 2], ['paperbag', 'كيس ورقي', 2],
    ['tuna', 'علبة تونة', 3], ['soda', 'علبة كانز', 3], ['foil', 'ورق ألومنيوم', 3],
    ['foodcan', 'علبة فول معدن', 3], ['cap', 'غطا معدن', 3], ['fork', 'شوكة معدن', 3],
    ['syringe', 'سرنجة مستعملة', 4], ['battery', 'بطارية', 4], ['pills', 'دوا منتهي الصلاحية', 4],
    ['bulb', 'لمبة فلورسنت', 4], ['spray', 'عبوة مبيد', 4], ['glass', 'كوباية زجاج مكسورة', 4]
  ];
  var IDX = {}; ITEMS.forEach(function (it, i) { IDX[it[0]] = i; });
  var MIN_GAP = 250;   // ms between two deposits: you have to walk to a bin

  function replay(log, ms) {
    if (!Array.isArray(log) || log.length < ITEMS.length || log.length > 200) return { ok: false, error: 'bad_log' };
    var done = {}, mistakes = 0, last = -1;
    for (var i = 0; i < log.length; i++) {
      var e = log[i];
      if (!Array.isArray(e) || e.length !== 3 || !(e[0] in IDX)) return { ok: false, error: 'bad_entry_' + (i + 1) };
      var bin = +e[1], t = +e[2];
      if (!(bin >= 0 && bin <= 4) || bin !== Math.floor(bin) || !(t >= 0)) return { ok: false, error: 'bad_entry_' + (i + 1) };
      if (last >= 0 && t - last < MIN_GAP) return { ok: false, error: 'too_quick_' + (i + 1) };
      if (ms != null && t > ms + 3000) return { ok: false, error: 'clock_' + (i + 1) };
      last = t;
      if (done[e[0]]) return { ok: false, error: 'twice_' + (i + 1) };
      if (ITEMS[IDX[e[0]]][2] === bin) done[e[0]] = 1; else mistakes++;
    }
    if (Object.keys(done).length !== ITEMS.length) return { ok: false, error: 'not_finished' };
    return { ok: true, mistakes: mistakes, sorted: ITEMS.length };
  }
  // s: { finish, clean, fastSec, fast, goodSec, good }
  function points(ms, mistakes, s) {
    var p = +s.finish;
    if (mistakes === 0) p += +s.clean;
    if (ms <= s.fastSec * 1000) p += +s.fast; else if (ms <= s.goodSec * 1000) p += +s.good;
    return p;
  }
  return { BINS: BINS, ITEMS: ITEMS, IDX: IDX, MIN_GAP: MIN_GAP, replay: replay, points: points };
})();


// ===================== «من سيوفر المليون» (v1.10.0) =====================
var MIL = (function () {
  var PRIZE = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 1000000];
  function bank() { return rows_('MilBank').filter(function (r) { return truthy_(r.active === '' ? 'TRUE' : r.active) && r.q && r.a1; }); }
  function byId(id) { return bank().filter(function (r) { return String(r.id) === String(id); })[0]; }
  function time(lv) { return lv < 5 ? 30 : lv < 10 ? 45 : 60; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function next(run) {
    var all = bank(), lvl = run.lv + 1;
    var pool = all.filter(function (r) { return +r.level === lvl && run.used.indexOf(String(r.id)) < 0; });
    if (!pool.length) pool = all.filter(function (r) { return +r.level === lvl; });
    if (!pool.length) pool = all.filter(function (r) { return Math.abs(+r.level - lvl) <= 1; });
    var q = pool[Math.floor(Math.random() * pool.length)];
    run.used.push(String(q.id));
    run.q = { id: String(q.id), perm: shuffle([0, 1, 2, 3]), at: Date.now(), extra: 0, removed: [] };
  }
  function lifeline(run, kind) {
    var cur = run.q, ci = cur.perm.indexOf(0), live = [0, 1, 2, 3].filter(function (i) { return cur.removed.indexOf(i) < 0; });
    var wrong = live.filter(function (i) { return i !== ci; });
    if (kind === 'fifty') { cur.removed = shuffle(wrong).slice(0, 2); return { removed: cur.removed }; }
    // Omar 20 Dec 2026: the audience and the friend are ALWAYS right — the majority goes to the correct answer, the margin shrinks with the level
    if (kind === 'phone') { cur.extra += 35; return { idx: ci, sure: run.lv < 10 || Math.random() < 0.5 }; }
    cur.extra += 15;
    var lo = run.lv < 5 ? 70 : run.lv < 10 ? 55 : 40, hi = run.lv < 5 ? 85 : run.lv < 10 ? 70 : 55;
    var v = [0, 0, 0, 0], others = live.filter(function (i) { return i !== ci; });
    v[ci] = lo + Math.floor(Math.random() * (hi - lo + 1));
    var rest = 100 - v[ci];
    others.forEach(function (i, k) {
      var x = k === others.length - 1 ? rest : Math.round(rest * (0.35 + Math.random() * 0.4));
      v[i] = x; rest -= x;
    });
    var mx = Math.max.apply(null, others.map(function (i) { return v[i]; }));
    if (mx >= v[ci]) {   // keep the correct answer strictly on top (at least 1% ahead)
      var j = others.filter(function (i) { return v[i] === mx; })[0], d = mx - v[ci] + 1;
      v[j] -= d; v[ci] += d;
    }
    return { votes: v };
  }
  function result(lv, reason) {   // lv = correct answers so far
    var n = reason === 'won' ? 15 : reason === 'walk' ? lv : (lv >= 10 ? 10 : lv >= 5 ? 5 : 0);
    return { count: n, prize: n ? PRIZE[n - 1] : 0 };
  }
  return { PRIZE: PRIZE, bank: bank, byId: byId, time: time, next: next, lifeline: lifeline, result: result };
})();
function milJudge_(run, p) {
  var s = settings_(), cur = run.q, ci = cur.perm.indexOf(0), choice = +p.choice;
  var late = Date.now() - (cur.shown || cur.at) > (MIL.time(run.lv) + (cur.extra || 0) + (+s.mil_grace_sec || 20)) * 1000;
  var q = MIL.byId(cur.id), good = !late && choice === ci && choice >= 0;
  var res = { correct: good, correctIdx: ci, expl: q ? String(q.expl || '') : '', timeUp: late || choice < 0 };
  if (!good) { res.end = milFinish_(run, late || choice < 0 ? 'time_up' : 'wrong'); return res; }
  run.lv++;
  if (run.lv >= 15) { res.end = milFinish_(run, 'won'); return res; }
  MIL.next(run); milSave_(run);
  var pub = milPub_(run, {}); res.lv = pub.lv; res.q = pub.q; res.time = pub.time;
  return res;
}
function milLast_(mobile) { var raw = CacheService.getScriptCache().get('millast_' + mainOf_(mobile)); return raw ? JSON.parse(raw) : null; }
function milLastSave_(mobile, rec) { CacheService.getScriptCache().put('millast_' + mainOf_(mobile), JSON.stringify(rec), 21600); }
function milRun_(mobile) { var raw = CacheService.getScriptCache().get('milrun_' + mainOf_(mobile)); return raw ? JSON.parse(raw) : null; }
function milSave_(run) { CacheService.getScriptCache().put('milrun_' + mainOf_(run.m), JSON.stringify(run), 21600); }
function milPub_(run, extra) {
  var q = MIL.byId(run.q.id), opts = [q.a1, q.a2, q.a3, q.a4].map(String), cur = run.q;
  var left = Math.max(5, Math.round(MIL.time(run.lv) + (cur.extra || 0) - (Date.now() - (cur.shown || cur.at)) / 1000));
  var o = { lv: run.lv, time: extra.resumed ? Math.min(left, MIL.time(run.lv)) : MIL.time(run.lv), ll: run.ll, removed: cur.removed || [],
    q: { text: String(q.q), type: String(q.type || 'مناخ'), opts: cur.perm.map(function (i) { return opts[i]; }) } };
  if (extra.resumed) { o.resumed = true; cur.at = Date.now() - (MIL.time(run.lv) - o.time) * 1000; if (cur.shown) cur.shown = cur.at; milSave_(run); }
  return o;
}
function milFinish_(run, reason) {
  var s = settings_(), r = MIL.result(run.lv, reason), per = +s.mil_points_per_q || 0, raw = r.count * per;
  // Omar 21 Dec 2026: the million on the 1st try must beat the million on the 10th — every extra attempt costs points (never more than half the run)
  var att = Math.max(1, +run.attempt || 1), pen = Math.min(Math.floor(raw / 2), (+s.mil_retry_penalty || 0) * (att - 1)), pts = raw - pen;
  CacheService.getScriptCache().remove('milrun_' + mainOf_(run.m));
  var person = associate_(run.m), ms = Date.now() - run.t0;
  var lostAt = reason === 'wrong' || reason === 'time_up' ? '|' + run.q.id : '';
  sheet_('Plays').appendRow([stamp_(), '\'' + run.m, person.name, person.team || '', 'mil', ms, run.lv, true, pts, (run.test ? 'test:' : '') + reason + lostAt]);
  if (run.test) return { reason: reason, count: r.count, prize: r.prize, points: raw, max: 15 * per, test: true, me: me_(run.m) };
  // Omar 21 Dec 2026: everyone may play again; the person's BEST run stays in the Ledger (a worse run never lowers it)
  var prev = milBest_(run.m), better = !prev || pts > +prev.points || (pts === +prev.points && run.lv > milReached_(prev));
  if (better) {
    ledgerUpsert_({ key: prev ? prev.key : 'game:mil:' + run.m, category: 'associate', source: 'game:mil', team_no: person.team || '', mobile: prev ? String(prev.mobile).replace(/^'/, '') : run.m,
      name: person.name, points: pts, max_points: 15 * per, by: 'game',
      note: 'ms=' + ms + ' level=' + r.count + ' prize=' + r.prize + ' reached=' + run.lv + ' reason=' + reason + ' attempts=' + att + ' raw=' + raw + ' penalty=' + pen });
    bust_();
  }
  var best = better ? pts : +prev.points;
  return { reason: reason, count: r.count, prize: r.prize, points: pts, max: 15 * per, best: best, improved: better, first: !prev, attempt: att, raw: raw, penalty: pen, me: me_(run.m) };
}
// the person's live «من سيوفر المليون» result across all their merged numbers (null if none)
function milBest_(mobile) {
  var live = groupOf_(mobile).map(function (m) { var r = ledgerGet_('game:mil:' + m); return r && !isVoided_(r) ? Object.assign({ key: 'game:mil:' + m, mobile: m }, r) : null; }).filter(Boolean);
  live.sort(function (a, b) { return +b.points - +a.points || milReached_(b) - milReached_(a); });
  return live[0] || null;
}
function milReached_(r) { var m = String(r.note || '').match(/reached=(\d+)/); return m ? +m[1] : 0; }

// ===================== scoring model =====================
function computeBoard_() {
  var s = settings_();
  var w = { stations: +s.weight_stations || 0, gt: +s.weight_gt || 0, posters: +s.weight_posters || 0, associates: +s.weight_associates || 0 };
  var wSum = w.stations + w.gt + w.posters + w.associates || 1;
  var teams = {};
  rows_('Teams').filter(function (t) { return truthy_(t.active); }).forEach(function (t) {
    // team size cap (Omar, 18 Dec 2026): a team bigger than the cap (15) keeps all its people, but its score × cap / size
    // Omar 21 Dec 2026: the size is AUTOMATIC — the bigger of the sheet's size (or the form's members) and the people who actually scored for the team in the app
    var size = +t.size || +t.members || 0;
    teams[+t.team_no] = { no: +t.team_no, studio: String(t.studio || ''), film: String(t.film || ''), size: size, sheetSize: size, factor: 1,
      st: 0, stMax: 0, stDone: 0, gt: null, posters: [], assoc: 0, bonus: 0, members: 0 };
  });
  var stations = rows_('Stations').filter(function (x) { return truthy_(x.active); });
  var stationMaxTotal = stations.reduce(function (a, x) { return a + (+x.max_points || 0); }, 0) || 1;
  var people = {};
  rows_('Associates').forEach(function (a) {
    var m = normMobile_(a.mobile); if (!m || mainOf_(m) !== m) return;   // a merged second account counts under the main number
    people[m] = { mobile: m, name: String(a.name || ''), team: +a.team_no || 0, pts: 0, qr: 0, games: 0 };
  });
  rows_('Ledger').forEach(function (r) {
    var pts = +r.points || 0, team = +r.team_no || 0, src = String(r.source);
    if (r.category === 'associate') {
      var m = mainOf_(normMobile_(r.mobile)); if (!m) return;
      var pr = people[m] || (people[m] = { mobile: m, name: String(r.name || ''), team: team, pts: 0, qr: 0, games: 0 });
      pr.pts += pts;
      if (src === 'qr') pr.qr += pts; else pr.games += pts;
      return;
    }
    var t = teams[team]; if (!t) return;
    if (src.indexOf('station:') === 0) { t.st += pts; t.stDone++; }
    else if (src === 'gt') t.gt = pts;
    else if (src === 'poster') t.posters.push(pts);
    else if (src === 'bonus') t.bonus += pts;
  });
  try {
    if (truthy_(gtSettings_().gt_announced)) gtResults_().best.forEach(function (r) { var t = teams[r.team]; if (t && t.gt == null) t.gt = r.best; });
  } catch (e) {}
  Object.keys(people).forEach(function (m) {
    var pr = people[m]; var t = teams[pr.team];
    if (t && pr.pts > 0) { t.assoc += pr.pts; t.members++; }
  });
  var cap = +s.team_size_cap || 15;
  Object.keys(teams).forEach(function (k) { var t = teams[k]; t.size = Math.max(t.sheetSize, t.members); t.factor = t.size > cap ? cap / t.size : 1; });
  var list = Object.keys(teams).map(function (k) { return teams[k]; });
  var maxAssoc = list.reduce(function (a, t) { return Math.max(a, t.assoc); }, 0) || 1;
  list.forEach(function (t) {
    var stN = t.st / stationMaxTotal * 100;
    var gtN = t.gt == null ? 0 : t.gt;
    var poN = t.posters.length ? t.posters.reduce(function (a, b) { return a + b; }, 0) / t.posters.length : 0;
    var asN = t.assoc / maxAssoc * 100;
    t.parts = { stations: r1_(stN), gt: r1_(gtN), posters: r1_(poN), associates: r1_(asN) };
    var before = (stN * w.stations + gtN * w.gt + poN * w.posters + asN * w.associates) / wSum + t.bonus;
    t.total = r1_(before * t.factor);
    t.raw = { stations: t.st, stationsDone: t.stDone, stationsCount: stations.length, gt: t.gt, posterVotes: t.posters.length, associatesPts: t.assoc, activeMembers: t.members, bonus: t.bonus,
      size: t.size, sheetSize: t.sheetSize, factor: Math.round(t.factor * 1000) / 1000, beforeSize: r1_(before) };
    delete t.st; delete t.stMax; delete t.stDone; delete t.posters; delete t.assoc; delete t.members; delete t.gt; delete t.bonus; delete t.factor; delete t.sheetSize;
  });
  list.sort(function (a, b) { return b.total - a.total || a.no - b.no; });
  var teamName = {}; list.forEach(function (t) { teamName[t.no] = t.studio; });
  var assoc = Object.keys(people).map(function (m) { return people[m]; }).filter(function (p) { return p.pts > 0; })
    .sort(function (a, b) { return b.pts - a.pts; })
    .map(function (p, i) { return { rank: i + 1, name: p.name, team: p.team, studio: teamName[p.team] || '', pts: p.pts, qr: p.qr, games: p.games, tail: p.mobile.slice(-3), mobile: p.mobile }; });
  return { teams: list, associates: assoc, weights: w };
}

function me_(mobile) {
  var p = associate_(mobile);
  var b = computeBoard_();
  var mine = b.associates.filter(function (a) { return a.mobile === mainOf_(mobile); })[0];
  var teamRow = b.teams.filter(function (t) { return t.no === p.team; })[0];
  var bestGame = ledgerGet_('game:huw:' + mobile);
  var zbGame = ledgerGet_('game:zb:' + mobile);
  var milGame = ledgerGet_('game:mil:' + mobile);
  return {
    name: p.name, team: p.team, studio: teamRow ? teamRow.studio : '', tail: mobile.slice(-3),
    points: mine ? mine.pts : 0, qr: mine ? mine.qr : 0, games: mine ? mine.games : 0,
    rank: mine ? mine.rank : null, of: b.associates.length,
    teamRank: teamRow ? b.teams.indexOf(teamRow) + 1 : null,
    huwBestMs: bestGame ? +String(bestGame.note).replace(/^ms=(\d+).*/, '$1') : null,
    huwBestPts: bestGame ? +bestGame.points : null,
    huwAttempts: bestGame ? noteAttempts_(bestGame.note) : null,
    zbBestMs: zbGame ? +String(zbGame.note).replace(/^ms=(\d+).*/, '$1') : null,
    zbBestPts: zbGame ? +zbGame.points : null,
    zbMistakes: zbGame ? +String(zbGame.note).replace(/.*mistakes=(\d+).*/, '$1') : null,
    zbAttempts: zbGame ? noteAttempts_(zbGame.note) : null,
    milPts: milGame ? +milGame.points : null,
    milPrize: milGame ? +String(milGame.note).replace(/.*prize=(\d+).*/, '$1') : null
  };
}

function gameTop_(n) {
  var teamName = {};
  rows_('Teams').forEach(function (t) { teamName[+t.team_no] = String(t.studio || ''); });
  return rows_('Ledger').filter(function (r) { return r.source === 'game:huw' && !isVoided_(r); })
    .map(function (r) { var ms = +String(r.note).replace(/^ms=(\d+).*/, '$1'); return { name: String(r.name), team: +r.team_no || 0, studio: teamName[+r.team_no] || '', ms: ms, pts: +r.points, tail: String(r.mobile).slice(-3), trips: +String(r.note).replace(/.*trips=(\d+).*/, '$1'), attempts: noteAttempts_(r.note) }; })
    .sort(function (a, b) { return b.pts - a.pts || (a.attempts || 99) - (b.attempts || 99) || a.ms - b.ms; }).slice(0, n);
}

function zbTop_(n) {
  var teamName = {};
  rows_('Teams').forEach(function (t) { teamName[+t.team_no] = String(t.studio || ''); });
  return rows_('Ledger').filter(function (r) { return r.source === 'game:zb' && !isVoided_(r); })
    .map(function (r) { var nt = String(r.note); return { name: String(r.name), team: +r.team_no || 0, studio: teamName[+r.team_no] || '', ms: +nt.replace(/^ms=(\d+).*/, '$1'), pts: +r.points, tail: String(r.mobile).slice(-3), mistakes: +nt.replace(/.*mistakes=(\d+).*/, '$1'), attempts: noteAttempts_(nt) }; })
    .sort(function (a, b) { return b.pts - a.pts || (a.attempts || 99) - (b.attempts || 99) || a.ms - b.ms; }).slice(0, n);
}
function milTop_(n) {
  var teamName = {};
  rows_('Teams').forEach(function (t) { teamName[+t.team_no] = String(t.studio || ''); });
  return rows_('Ledger').filter(function (r) { return r.source === 'game:mil' && !isVoided_(r); })
    .map(function (r) { var nt = String(r.note), num = function (k) { var m = nt.match(new RegExp(k + '=(\\d+)')); return m ? +m[1] : 0; };
      return { name: String(r.name), team: +r.team_no || 0, studio: teamName[+r.team_no] || '', pts: +r.points, prize: num('prize'), level: num('reached'), ms: num('ms'), attempts: num('attempts') || 1, tail: String(r.mobile).slice(-3) }; })
    .sort(function (a, b) { return b.pts - a.pts || a.attempts - b.attempts || b.level - a.level || a.ms - b.ms; }).slice(0, n);
}
function milStats_() {
  var all = rows_('Plays').filter(function (r) { return r.game === 'mil'; }), people = {}, lost = {}, sum = 0, won = 0;
  var plays = all.filter(function (r) { return String(r.reason).indexOf('test:') !== 0; });   // staff test runs don't count
  plays.forEach(function (r) {
    people[String(r.mobile)] = 1; sum += +r.trips || 0;
    var rs = String(r.reason).split('|');
    if (rs[0] === 'won') won++;
    if (rs[1]) lost[rs[1]] = (lost[rs[1]] || 0) + 1;
  });
  var bank = MIL.bank(), qOf = {}; bank.forEach(function (q) { qOf[String(q.id)] = q; });
  var hardest = Object.keys(lost).map(function (id) { var q = qOf[id] || {}; return { id: id, level: +q.level || 0, q: String(q.q || id), out: lost[id] }; })
    .sort(function (a, b) { return b.out - a.out || a.level - b.level; }).slice(0, 5);
  return { tests: all.length - plays.length, plays: plays.length, people: Object.keys(people).length, avgLevel: plays.length ? Math.round(sum / plays.length * 10) / 10 : 0, won: won, hardest: hardest };
}
function zbCfg_(s) {
  return { open: truthy_(s.zb_open), timeSec: +s.zb_time_sec, finish: +s.zb_points_finish, clean: +s.zb_points_clean,
           fastSec: +s.zb_fast_sec, fast: +s.zb_points_fast, goodSec: +s.zb_good_sec, good: +s.zb_points_good };
}
function gameAttempt_(prefix, mobile, add) {
  var props = PropertiesService.getScriptProperties(), k = prefix + mobile;
  if (!add) return +props.getProperty(k) || 0;
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { var n = (+props.getProperty(k) || 0) + 1; props.setProperty(k, String(n)); return n; } finally { lock.releaseLock(); }
}

// attempts at «جحيم تحت الماء» per person (Script Properties: survives restarts, one key per mobile)
function huwAttempt_(mobile, add) {
  var props = PropertiesService.getScriptProperties(), k = 'huw_att_' + mobile;
  if (!add) return +props.getProperty(k) || 0;
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { var n = (+props.getProperty(k) || 0) + 1; props.setProperty(k, String(n)); return n; } finally { lock.releaseLock(); }
}
function noteAttempts_(note) { var m = String(note).match(/attempts=(\d+)/); return m ? +m[1] : null; }

// ===================== imports =====================
function importQR_() {
  var s = settings_();
  if (!truthy_(s.qr_import)) return 0;
  var src = SpreadsheetApp.openById(QR_RESULTS_ID).getSheetByName('Leaderboard');
  if (!src) return 0;
  var v = src.getDataRange().getValues();
  var head = v.shift().map(String);
  var iName = head.indexOf('الاسم'), iMob = head.indexOf('الموبايل'), iPts = head.indexOf('النقط');
  if (iMob < 0 || iPts < 0) throw new Error('QR leaderboard columns changed');
  var people = {};
  rows_('Associates').forEach(function (a) { var m = normMobile_(a.mobile); if (m) people[m] = a; });
  var arch = archivedSet_(), map = aliasMap_();
  var lb = {}, lbName = {};
  v.forEach(function (r) { var m = normMobile_(r[iMob]); if (!m || arch[m]) return; lb[m] = +r[iPts] || 0; lbName[m] = String(r[iName] || ''); });
  // v1.8.0: one person on two numbers → one total on the main number. A frame answered from both numbers counts once.
  var groups = {};
  Object.keys(lb).forEach(function (m) { var mm = map[m] ? map[m].main : m; (groups[mm] = groups[mm] || []).push(m); });
  var multi = Object.keys(groups).some(function (k) { return groups[k].length > 1 || groups[k][0] !== k; });
  var resp = multi ? qrResponses_() : {};
  var list = [];
  Object.keys(groups).forEach(function (main) {
    var mobs = groups[main].slice().sort(function (a, b) { return a === main ? -1 : b === main ? 1 : 0; });
    var total = 0, seen = {};
    mobs.forEach(function (m) {
      var pts = lb[m], firsts = {};
      (resp[m] || []).forEach(function (x) { if (!(x.f in firsts)) firsts[x.f] = x.p; });
      Object.keys(firsts).forEach(function (f) { if (seen[f]) pts -= firsts[f]; });
      Object.keys(firsts).forEach(function (f) { seen[f] = 1; });
      total += Math.max(0, pts);
    });
    var p = people[main] || people[mobs[0]];
    var note = mobs.length > 1 || mobs[0] !== main ? 'numbers: ' + mobs.map(function (m) { return '…' + m.slice(-3); }).join(' + ') : '';
    list.push({ key: 'qr:' + main, category: 'associate', source: 'qr', team_no: p ? (+p.team_no || '') : '', mobile: main,
      name: p ? p.name : (lbName[main] || lbName[mobs[0]]), points: total, max_points: '', by: 'qr-import', note: note });
    mobs.forEach(function (m) {
      if (m === main) return;
      list.push({ key: 'qr:' + m, category: 'associate', source: 'qr', team_no: p ? (+p.team_no || '') : '', mobile: m,
        name: lbName[m], points: 0, max_points: '', by: 'qr-import', note: 'merged into …' + main.slice(-3) });
    });
  });
  ledgerUpsertMany_(list);
  bust_();
  return list.length;
}

// one read + only changed rows written (the QR import runs every 10 minutes)
function ledgerUpsertMany_(list) {
  if (!list.length) return;
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sh = sheet_('Ledger'), last = sh.getLastRow(), W = TABS.Ledger.length;
    var cur = last >= 2 ? sh.getRange(2, 1, last - 1, W).getValues() : [];
    var at = {}; cur.forEach(function (r, i) { at[String(r[0])] = i; });
    var add = [], now = stamp_();
    list.forEach(function (o) {
      var row = [o.key, now, o.category, o.source, o.team_no, o.mobile ? '\'' + o.mobile : '', o.name, o.points, o.max_points, o.by, o.note];
      var i = at[o.key];
      if (i == null) { add.push(row); return; }
      var c = cur[i];
      if (+c[7] === +o.points && String(c[6]) === String(o.name) && String(c[4]) === String(o.team_no) && String(c[10] || '') === String(o.note || '')) return;   // unchanged
      sh.getRange(i + 2, 1, 1, W).setValues([row]);
    });
    if (add.length) sh.getRange(Math.max(last, 1) + 1, 1, add.length, W).setValues(add);
  } finally { lock.releaseLock(); }
  delete _cache.Ledger;
}

// QR Quest «All Responses»: mobile → [{frame, points}] in sheet order (only read when someone has two numbers)
function qrResponses_() {
  var sh = SpreadsheetApp.openById(QR_RESULTS_ID).getSheetByName('All Responses'); if (!sh) return {};
  var v = sh.getDataRange().getValues(), head = v.shift().map(String);
  var iF = head.indexOf('الكادر'), iM = head.indexOf('الموبايل'), iP = head.indexOf('النقط'), out = {};
  if (iF < 0 || iM < 0 || iP < 0) return {};
  v.forEach(function (r) { var m = normMobile_(r[iM]); if (m) (out[m] = out[m] || []).push({ f: String(r[iF]), p: +r[iP] || 0 }); });
  return out;
}

// Alternate numbers (Omar, 18 Dec 2026 — standing rule): two numbers 1–2 digits apart (a typo or a missing digit) whose
// names match — same name, or one is the start of the other («محمد» / «محمد عادل») — are one person: added to Aliases
// with active = TRUE automatically by the cron. Numbers that close with different names are added with active = FALSE for
// review. A row already in Aliases (TRUE or FALSE) is a decision and is never touched. Both numbers registered in the app →
// kind merged (first try of each game counts). Run by hand too: scanAliases()
function scanAliases() {
  var names = {}, pts = {}, reg = {};
  var add = function (m, n) { m = normMobile_(m); if (!m) return; var k = engName_(n); names[m] = names[m] || {}; if (k.replace(/\s/g, '').length > 1) names[m][k] = String(n).trim(); };
  rows_('Associates').forEach(function (a) { var m = normMobile_(a.mobile); if (m) reg[m] = 1; add(a.mobile, a.name); });
  var sh = SpreadsheetApp.openById(QR_RESULTS_ID).getSheetByName('Leaderboard');
  if (sh) { var src = sh.getDataRange().getValues(), h = src.shift().map(String), iM = h.indexOf('الموبايل'), iN = h.indexOf('الاسم'), iP = h.indexOf('النقط');
    src.forEach(function (r) { var m = normMobile_(r[iM]); if (!m) return; add(m, r[iN]); pts[m] = +r[iP] || 0; }); }
  var arch = archivedSet_(), rowsA = rows_('Aliases'), seen = {}, root = {};
  rowsA.forEach(function (r) { var x = normMobile_(r.alias_mobile), y = normMobile_(r.main_mobile); if (x) seen[x] = 1; if (truthy_(r.active) && x && y) root[x] = y; });
  var R = function (m) { var k = 0; while (root[m] && k++ < 5) m = root[m]; return m; };
  var mobs = Object.keys(names).filter(function (m) { return !arch[m]; }).sort(), out = [], auto = 0;
  for (var i = 0; i < mobs.length; i++) for (var j = i + 1; j < mobs.length; j++) {
    var a = mobs[i], b = mobs[j];
    if (Math.abs(a.length - b.length) > 2 || !near_(a, b)) continue;
    var ra = R(a), rb = R(b); if (ra === rb) continue;
    // main: registered first, then more QR points, then the number already acting as a main
    var score = function (m) { return (reg[m] ? 1e6 : 0) + (pts[m] || 0); };
    var main = score(ra) >= score(rb) ? ra : rb, alias = main === ra ? rb : ra;
    if (seen[alias]) continue;
    var hit = nameMatch_(names[main], names[alias]);
    var kind = reg[main] && reg[alias] ? 'merged' : 'typo';
    out.push(['\'' + alias, '\'' + main, hit || firstName_(names[main]) || firstName_(names[alias]), kind, hit ? 'TRUE' : 'FALSE', stamp_(),
      (hit ? 'auto: ' : 'review — names differ: ' + firstName_(names[alias]) + ' / ' + firstName_(names[main]) + ' · ') + editDist_(alias, main) + ' digit(s) apart']);
    seen[alias] = 1; if (hit) { root[alias] = main; auto++; }
  }
  if (out.length) { var t = sheet_('Aliases'); t.getRange(t.getLastRow() + 1, 1, out.length, 7).setValues(out); delete _cache.Aliases; delete _cache._alias; log_('aliases', 'cron', auto + ' auto, ' + (out.length - auto) + ' for review'); }
  return out.length;
}
function near_(a, b) {   // ≤ 2 digits apart; fast path for equal length
  if (a.length === b.length) { var d = 0; for (var i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 2) return false; return true; }
  return editDist_(a, b) <= 2;
}
function firstName_(o) { var k = o && Object.keys(o)[0]; return k ? o[k] : ''; }
// same name, or one name is the start of the other (whole words): «محمد» ↔ «محمد عادل»
function nameMatch_(A, B) {
  if (!A || !B) return '';
  var ka = Object.keys(A), kb = Object.keys(B);
  for (var i = 0; i < ka.length; i++) for (var j = 0; j < kb.length; j++) {
    var x = ka[i], y = kb[j]; if (x === y) return A[x];
    var s = x.length < y.length ? x : y, l = s === x ? y : x;
    if (s.replace(/\s/g, '').length >= 3 && (l + ' ').indexOf(s + ' ') === 0) return (s === x ? B[y] : A[x]);
  }
  return '';
}
function editDist_(a, b) {
  var d = []; for (var i = 0; i <= a.length; i++) { d[i] = [i]; }
  for (var j = 1; j <= b.length; j++) d[0][j] = j;
  for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function syncTeams_() {
  var src = SpreadsheetApp.openById(TEAM_REG_ID).getSheets()[0].getDataRange().getValues();
  var head = src.shift().map(String);
  var iNo = head.indexOf('رقم الفريق'), iStudio = head.indexOf('اسم الستوديو');
  var iFilm = head.findIndex ? head.findIndex(function (h) { return h.indexOf('اسم الفيلم') === 0; }) : 3;
  var iDir = head.indexOf('اسم المخرج بالكامل');
  var stars = head.map(function (h, i) { return h.indexOf('النجم') === 0 ? i : -1; }).filter(function (i) { return i >= 0; });
  var sh = sheet_('Teams');
  var existing = rows_('Teams');
  var byNo = {}; existing.forEach(function (t) { byNo[+t.team_no] = t; });
  src.forEach(function (r) {
    var no = +r[iNo]; if (!no) return;
    // members = the stars listed + the director only if he isn't already one of them (Omar, 18 Dec 2026: the form lists
    // 186 stars; adding every director on top counted most directors twice)
    var names = stars.map(function (i) { return String(r[i]).trim(); }).filter(String);
    var dir = String(r[iDir]).trim();
    var members = names.length + (dir && !names.some(function (n) { return sameMember_(n, dir); }) ? 1 : 0);
    byNo[no] = { team_no: no, studio: String(r[iStudio]).trim(), film: String(r[iFilm]).trim(), director: String(r[iDir]).trim(),
      members: members, active: byNo[no] ? byNo[no].active : 'TRUE' };
  });
  var list = Object.keys(byNo).map(function (k) { return byNo[k]; }).sort(function (a, b) { return a.team_no - b.team_no; });
  sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 6).clearContent();
  if (list.length) sh.getRange(2, 1, list.length, 6).setValues(list.map(function (t) { return [t.team_no, t.studio, t.film, t.director, t.members, t.active]; }));
  delete _cache.Teams;
  addNewTeamsToRunningOrder_(list);
  bust_(); CacheService.getScriptCache().remove('gtState');
  return list.length;
}

// same person in the team form: «إخراج احمد سعيد» = «احمد سعيد», «Alaa Hashem» = «Alaa Hassan Hashem», «مازن» = «مازن نبيل»;
// a star marked «مخرج» is the director
function sameMember_(star, director) {
  var tag = /(^|\s)(اخراج|مخرج|تاليف|انتاج)(\s|$)/g;
  var a = engName_(star), b = engName_(director);
  if (/(^|\s)مخرج(\s|$)/.test(a)) return true;
  a = a.replace(tag, ' ').trim(); b = b.replace(tag, ' ').trim();
  if (!a || !b) return false;
  var ta = a.split(' '), tb = b.split(' '), s = ta.length <= tb.length ? ta : tb, l = s === ta ? tb : ta;
  return s.every(function (w) { return l.indexOf(w) >= 0; });
}

// a team that registers after the running order was made goes to the end of the half that keeps the halves equal
function addNewTeamsToRunningOrder_(list) {
  var ro = sheet_('RunningOrder'); if (!ro || ro.getLastRow() < 2) return;
  var rows = rows_('RunningOrder'), have = {}, maxOrder = 0, half1 = 0, n = rows.length;
  rows.forEach(function (r) { have[+r.team_no] = 1; maxOrder = Math.max(maxOrder, +r.order || 0); if (+r.half === 1) half1++; });
  var add = [];
  list.forEach(function (t) {
    if (have[t.team_no] || !truthy_(t.active)) return;
    // halves stay equal (Omar, 16 Dec): half 1 holds ceil(n/2) — 13 → 7/6, 14 → 7/7, 16 → 8/8
    n++; var half = half1 < Math.ceil(n / 2) ? 1 : 2; if (half === 1) half1++;
    add.push([++maxOrder, half, t.team_no, 'waiting', '', '', '', 'FALSE', '', '']);
  });
  if (!add.length) return;
  ro.getRange(ro.getLastRow() + 1, 1, add.length, 10).setValues(add); delete _cache.RunningOrder;
  // keep each half together: half 1 first, then half 2, each in its existing order; renumber 1..n
  var all = ro.getRange(2, 1, ro.getLastRow() - 1, 10).getValues().filter(function (r) { return r.join('') !== ''; });
  all.sort(function (a, b) { return (+a[1] - +b[1]) || (+a[0] - +b[0]); });
  all.forEach(function (r, i) { r[0] = i + 1; });
  ro.getRange(2, 1, all.length, 10).setValues(all); delete _cache.RunningOrder;
}

// ===================== Scoreboard tab (for Omar in the sheet) =====================
function writeScoreboard_() {
  var b = computeBoard_();
  var sh = sheet_('Scoreboard');
  sh.clear();
  var rows = [['ترتيب الفرق', '', '', '', '', '', '', '', 'آخر تحديث: ' + stamp_()],
    ['#', 'رقم الفريق', 'الستوديو', 'المجموع', 'المحطات /100', 'Got Talent /100', 'البوسترات /100', 'نقط الأفراد /100', 'محطات اتلعبت']];
  b.teams.forEach(function (t, i) { rows.push([i + 1, t.no, t.studio, t.total, t.parts.stations, t.parts.gt, t.parts.posters, t.parts.associates, t.raw.stationsDone + ' / ' + t.raw.stationsCount]); });
  rows.push(['', '', '', '', '', '', '', '', '']);
  rows.push(['أحسن أسوشيت', '', '', '', '', '', '', '', '']);
  rows.push(['#', 'الاسم', 'الفريق', 'النقط', 'QR', 'ألعاب', 'آخر 3 أرقام', '', '']);
  b.associates.slice(0, 50).forEach(function (a) { rows.push([a.rank, a.name, a.team ? a.team + ' · ' + a.studio : '—', a.pts, a.qr, a.games, a.tail, '', '']); });
  sh.getRange(1, 1, rows.length, 9).setValues(rows);
  sh.setRightToLeft(true);
}

// every 10 min (setup() installs it)
function cron() {
  try { syncTeams_(); } catch (e) { log_('error', 'cron.syncTeams', String(e)); }   // form edits (studio, film, director, stars) flow in automatically
  try { scanAliases(); } catch (e) { log_('error', 'cron.scanAliases', String(e)); }
  try { importQR_(); } catch (e) { log_('error', 'cron.importQR', String(e)); }
  try { applyMerges_(); } catch (e) { log_('error', 'cron.merges', String(e)); }
  try { importAIMarks_(); } catch (e) { log_('error', 'cron.aiMarks', String(e)); }
  try { writeScoreboard_(); } catch (e) { log_('error', 'cron.scoreboard', String(e)); }
}

// ===================== setup (run once by Omar) =====================
function setup() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  ss.setSpreadsheetTimeZone(TZ);
  Object.keys(TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var head = TABS[name];
    if (head.length && sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#0a1228').setFontColor('#ffd24a');
      sh.setFrozenRows(1);
    }
    sh.setRightToLeft(true);
  });
  ['Associates', 'Ledger', 'Plays'].forEach(function (n) {
    var sh = ss.getSheetByName(n); var col = TABS[n].indexOf('mobile') + 1;
    sh.getRange(1, col, sh.getMaxRows(), 1).setNumberFormat('@');
  });
  ss.getSheetByName('Ledger').getRange('A:A').setNumberFormat('@');
  var set = ss.getSheetByName('Settings');
  if (set.getLastRow() < 2) set.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setValues(DEFAULT_SETTINGS);
  var stn = ss.getSheetByName('Stations');
  if (stn.getLastRow() < 2) stn.getRange(2, 1, DEFAULT_STATIONS.length, 5).setValues(DEFAULT_STATIONS);
  var crt = ss.getSheetByName('Criteria');
  if (crt.getLastRow() < 2) crt.getRange(2, 1, DEFAULT_CRITERIA.length, 12).setValues(DEFAULT_CRITERIA.map(function (r) { return r.concat(['TRUE']); }));
  var staff = ss.getSheetByName('Staff');
  if (staff.getLastRow() < 2) {
    var pin = function () { return String(Math.floor(100000 + Math.random() * 900000)); };
    var rows = [['عمر برغش', 'admin', 'all', pin(), 'TRUE'], ['فريدة', 'admin', 'all', pin(), 'TRUE'],
      ['عمر مسعود', 'gt', 'gt', pin(), 'TRUE'], ['لجنة البوسترات 1', 'poster', 'poster', pin(), 'TRUE'],
      ['لجنة البوسترات 2', 'poster', 'poster', pin(), 'TRUE'], ['لجنة البوسترات 3', 'poster', 'poster', pin(), 'TRUE']];
    DEFAULT_STATIONS.forEach(function (x) { rows.push(['محطة ' + x[1], 'station', x[0], pin(), 'TRUE']); });
    staff.getRange(2, 1, rows.length, 5).setValues(rows);
    staff.getRange('D:D').setNumberFormat('@');
  }
  var def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  syncTeams_();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'cron') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('cron').timeBased().everyMinutes(10).create();
  cron();
  log_('setup', 'owner', VERSION);
}

// ===================== helpers =====================
var _ss = null, _cache = {};
function ss_() { return _ss || (_ss = SpreadsheetApp.openById(SHEET_ID)); }
function sheet_(n) { return ss_().getSheetByName(n); }
function rows_(n) {
  if (_cache[n]) return _cache[n];
  if (!sheet_(n)) return [];
  var v = sheet_(n).getDataRange().getValues();
  var head = v.shift().map(String);
  return (_cache[n] = v.filter(function (r) { return r.join('') !== ''; }).map(function (r) {
    var o = {}; head.forEach(function (h, i) { o[h] = r[i]; }); return o;
  }));
}
function settings_() {
  var o = {}; DEFAULT_SETTINGS.forEach(function (r) { o[r[0]] = r[1]; });
  rows_('Settings').forEach(function (r) { if (r.key) o[r.key] = r.value; });
  return o;
}
function truthy_(v) { return v === true || String(v).toUpperCase() === 'TRUE' || v === 1 || v === '1'; }
function r1_(x) { return Math.round(x * 10) / 10; }
function stamp_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function stripMobile_(a) { var o = {}; Object.keys(a).forEach(function (k) { if (k !== 'mobile') o[k] = a[k]; }); return o; }
function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function normMobile_(v) {
  var s = String(v == null ? '' : v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
    .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }).replace(/\D/g, '');
  if (s.indexOf('0020') === 0) s = s.slice(3);
  else if (s.indexOf('20') === 0 && s.length === 12) s = '0' + s.slice(2);
  if (s.length === 10 && s[0] === '1') s = '0' + s;
  return /^01[0125]\d{8}$/.test(s) ? s : '';
}
// ---- aliases (v1.8.0) ----
function aliasMap_() {
  if (_cache._alias) return _cache._alias;
  var m = {};
  rows_('Aliases').forEach(function (r) {
    var a = normMobile_(r.alias_mobile), b = normMobile_(r.main_mobile);
    if (a && b && a !== b && truthy_(r.active)) m[a] = { main: b, kind: String(r.kind || 'typo') };
  });
  return (_cache._alias = m);
}
function mainOf_(mobile) { var a = aliasMap_()[mobile]; return a ? a.main : mobile; }
function groupOf_(mobile) {
  var main = mainOf_(mobile), map = aliasMap_(), g = [main];
  Object.keys(map).forEach(function (a) { if (map[a].main === main) g.push(a); });
  return g;
}
function archivedSet_() { var o = {}; rows_('Archived').forEach(function (r) { var m = normMobile_(r.mobile); if (m) o[m] = 1; }); return o; }
function isVoided_(r) { return /^voided:/.test(String(r.note || '')); }
// a game is done for the person if any of their numbers already has a (not voided) result
function gameDone_(prefix, mobile) {
  return groupOf_(mobile).some(function (m) { var r = ledgerGet_(prefix + m); return r && !isVoided_(r); });
}
// merged accounts: only the FIRST result of each game counts across the person's numbers (Omar, 18 Dec 2026)
function applyMerges_() {
  var map = aliasMap_(), mains = {};
  Object.keys(map).forEach(function (a) { if (map[a].kind === 'merged') (mains[map[a].main] = mains[map[a].main] || []).push(a); });
  var fixes = [];
  Object.keys(mains).forEach(function (main) {
    var g = [main].concat(mains[main]);
    ['game:huw:', 'game:zb:', 'game:mil:'].forEach(function (pre) {
      var live = g.map(function (m) { return ledgerGet_(pre + m); }).filter(function (r) { return r && !isVoided_(r); });
      if (live.length < 2) return;
      live.sort(function (x, y) { return engTs_(x.updated_at) < engTs_(y.updated_at) ? -1 : 1; });
      live.slice(1).forEach(function (r) {
        fixes.push({ key: r.key, category: r.category, source: r.source, team_no: r.team_no, mobile: normMobile_(r.mobile), name: r.name, points: 0,
          max_points: r.max_points, by: r.by, note: 'voided: second account of …' + main.slice(-3) + ', first try kept (Omar 18 Dec) | was ' + r.points + ' · ' + r.note });
      });
    });
  });
  fixes.forEach(ledgerUpsert_);
  if (fixes.length) { log_('merge', 'cron', fixes.length + ' duplicate game results voided'); bust_(); }
  return fixes.length;
}
function cleanName_(v) { return String(v || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40); }
function teamExists_(no) { return rows_('Teams').some(function (t) { return +t.team_no === +no && truthy_(t.active); }); }
function findRow_(sh, col, value) {
  var last = sh.getLastRow(); if (last < 2) return 0;
  var v = sh.getRange(2, col, last - 1, 1).getValues();
  for (var i = 0; i < v.length; i++) { if (normMobile_(v[i][0]) === value || String(v[i][0]) === value) return i + 2; }
  return 0;
}
function associate_(mobile) {
  var a = rows_('Associates').filter(function (r) { return normMobile_(r.mobile) === mobile; })[0];
  return a ? { name: String(a.name), team: +a.team_no || 0, token_hash: String(a.token_hash) } : { name: '', team: 0, token_hash: '' };
}
function auth_(p) {
  var mobile = normMobile_(p.mobile);
  if (!mobile || !p.token) throw new Error('not_registered');
  var a = associate_(mobile);
  if (!a.token_hash || a.token_hash !== hash_(p.token)) throw new Error('not_registered');
  return { mobile: mobile, name: a.name, team: a.team };
}
function staffByPin_(pin) {
  pin = String(pin || '').trim(); if (pin.length < 4) return null;
  var r = rows_('Staff').filter(function (x) { return String(x.pin).trim() === pin && truthy_(x.active); })[0];
  return r ? { name: String(r.name), role: String(r.role), scope: String(r.scope) } : null;
}
function staff_(p) {
  var raw = CacheService.getScriptCache().get('staff_' + p.staffToken);
  if (!raw) throw new Error('staff_login_expired');
  return JSON.parse(raw);
}
function isAdmin_(p) { try { return !!(p && p.staffToken) && staff_(p).role === 'admin'; } catch (e) { return false; } }
function staffAdmin_(p) { var st = staff_(p); if (st.role !== 'admin') throw new Error('forbidden'); return st; }
function staffScores_(st) {
  return rows_('Ledger').filter(function (r) {
    if (st.role === 'station') return r.source === 'station:' + st.scope;
    if (st.role === 'poster') return r.source === 'poster' && r.by === st.name;
    if (st.role === 'gt') return r.source === 'gt';
    if (st.role !== 'admin') return false;
    return r.category === 'team';
  }).map(function (r) {
    var o = { key: r.key, source: r.source, team: +r.team_no, points: +r.points, by: r.by, at: String(r.updated_at), note: String(r.note || '') };
    if (String(r.source).indexOf('station:') === 0) { var m = marksGet_(r.key); if (m) o.marks = m; }
    return o;
  });
}
// ---- station scoring sheets ----
function criteria_(stationId) {
  var list = [];
  if (sheet_('Criteria')) list = rows_('Criteria').filter(function (c) { return c.station && c.id && (c.active === '' || c.active == null || truthy_(c.active)); })
    .map(function (c) { return { station: String(c.station), id: String(c.id), group: String(c.group || ''), text: String(c.text || ''), how: String(c.how || ''), type: String(c.type || 'check'),
      points: +c.points || 0, max_count: +c.max_count || 1, judge: String(c.judge || ''), critical: String(c.critical || '').toUpperCase() === 'Y', order: +c.order || 0 }; });
  if (!list.length) list = DEFAULT_CRITERIA.map(function (r) { return { station: r[0], id: r[1], group: r[2], text: r[3], how: r[4], type: r[5], points: r[6], max_count: r[7], judge: r[8], critical: r[9] === 'Y', order: r[10] }; });
  return list.filter(function (c) { return c.station === stationId; }).sort(function (a, b) { return a.order - b.order; });
}
function marksGet_(key) {
  if (!sheet_('Marks')) return null;
  var r = rows_('Marks').filter(function (x) { return x.key === key; })[0];
  if (!r) return null;
  try { return JSON.parse(String(r.marks || '{}')); } catch (e) { return null; }
}
// Merges the ticks sent by one scorer into the team's sheet (several judges can each fill their part), then scores it.
function saveMarks_(stationId, team, sent, by, crit) {
  var key = 'station:' + stationId + ':' + team;
  var ss = ss_(), sh = ss.getSheetByName('Marks');
  if (!sh) { sh = ss.insertSheet('Marks'); sh.getRange(1, 1, 1, TABS.Marks.length).setValues([TABS.Marks]); sh.setFrozenRows(1); }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    delete _cache.Marks;
    var cur = marksGet_(key) || {}, ids = {};
    crit.forEach(function (c) { ids[c.id] = c; });
    Object.keys(sent).forEach(function (id) {
      if (!ids[id]) return;
      if (sent[id] === null || sent[id] === '') delete cur[id]; else cur[id] = STR.clean(ids[id], sent[id]);
    });
    var res = STR.score(crit, cur);
    var row = [key, stamp_(), stationId, team, JSON.stringify(res.marks), res.raw, res.max, res.pct, by];
    var last = sh.getLastRow(), at = 0;
    if (last >= 2) { var keys = sh.getRange(2, 1, last - 1, 1).getValues(); for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === key) { at = i + 2; break; } }
    if (at) sh.getRange(at, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
    delete _cache.Marks;
    return res;
  } finally { lock.releaseLock(); }
}
// ---- team forms + Mickey's marks (v1.13.0) ----
var AI_JUDGE = 'ميكي', FORM_STATIONS = ['haram', 'ww3'];
function nzCred_() {
  var pr = PropertiesService.getScriptProperties(), v = pr.getProperty('nz_cred');
  if (!v) {
    var lock = LockService.getScriptLock(); lock.waitLock(10000);
    try { v = pr.getProperty('nz_cred'); if (!v) { v = Utilities.getUuid() + '|' + Utilities.getUuid() + Utilities.getUuid(); pr.setProperty('nz_cred', v); } } finally { lock.releaseLock(); }
  }
  var a = v.split('|'); return { room: a[0].replace(/-/g, ''), key: a[1].replace(/-/g, '') };
}
function ensureTab_(name) {
  var sh = sheet_(name);
  if (!sh) { sh = ss_().insertSheet(name); sh.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold'); sh.setFrozenRows(1); sh.setRightToLeft(true); sh.getRange('A:A').setNumberFormat('@'); }
  return sh;
}
function formRow_(station, team) {
  var r = rows_('Forms').filter(function (x) { return x.key === 'form:' + station + ':' + team; })[0];
  return r ? { key: r.key, station: String(r.station), team_no: +r.team_no, data: String(r.data || '{}'), first_at: String(r.first_at), updated_at: String(r.updated_at), by: String(r.by || ''), saves: +r.saves || 0 } : null;
}
// who is asking, for which station and team. Associates: their own team (form must be open). Admin: any team. Station scorer: view only, own station.
function formCtx_(p, mode) {
  var station = String(p.station || '');
  if (FORM_STATIONS.indexOf(station) < 0) throw new Error('bad_station');
  if (p.staffToken) {
    var st = staff_(p), team = +p.team;
    if (!(st.role === 'admin' || (mode !== 'save' && st.role === 'station' && st.scope === station))) throw new Error('forbidden');
    if (!teamExists_(team)) throw new Error('bad_team');
    return { station: station, team: team, by: st.name, mobile: '' };
  }
  if (mode === 'view') throw new Error('forbidden');
  var who = auth_(p);
  if (!who.team) throw new Error('bad_team');
  var s = settings_();
  if (mode === 'save' && s.forms_open !== undefined && s.forms_open !== '' && !truthy_(s.forms_open)) throw new Error('form_closed');
  return { station: station, team: who.team, by: who.name, mobile: who.mobile };
}
// Writes one station score to the Ledger from the merged sheet result (same rule as API.score).
function stationLedger_(stationId, team, res, by, note) {
  var stn = rows_('Stations').filter(function (x) { return x.id === stationId; })[0];
  var max = stn ? +stn.max_points : 100, pts = Math.round(res.pct / 100 * max * 10) / 10;
  ledgerUpsert_({ key: 'station:' + stationId + ':' + team, category: 'team', source: 'station:' + stationId, team_no: team, mobile: '', name: '', points: pts, max_points: max, by: by,
    note: (res.raw + ' / ' + res.max + ' (' + res.done + ' / ' + res.total + ' بند)' + (res.failed ? ' · صفر: خطأ قاتل' : '') + (note ? ' · ' + note : '')).slice(0, 300) });
  return pts;
}
// AIMarks rows (station, team_no, marks JSON {criterion id: value}, note) with an empty status are merged into the
// team's sheet. Only criteria whose judge is «ميكي» are taken. Status becomes done / error: <reason>.
function importAIMarks_() {
  var sh = sheet_('AIMarks'); if (!sh || sh.getLastRow() < 2) return 0;
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, TABS.AIMarks.length).getValues(), n = 0;
  for (var i = 0; i < v.length; i++) {
    var r = v[i], status = String(r[5] || '').trim();
    if (!r[0] || status) continue;
    var stationId = String(r[0]).trim(), team = +r[1], out;
    try {
      if (!teamExists_(team)) throw new Error('bad_team');
      var crit = criteria_(stationId); if (!crit.length) throw new Error('bad_station');
      var sent = JSON.parse(String(r[2] || '{}')), mine = {};
      crit.forEach(function (c) { if (c.judge === AI_JUDGE && c.id in sent) mine[c.id] = sent[c.id]; });
      if (!Object.keys(mine).length) throw new Error('no_ai_criteria');
      var res = saveMarks_(stationId, team, mine, String(r[4] || AI_JUDGE), crit);
      var pts = stationLedger_(stationId, team, res, String(r[4] || AI_JUDGE), String(r[3] || ''));
      out = ['done · ' + pts, stamp_()]; n++;
      log_('aiMarks', r[4] || AI_JUDGE, 'station:' + stationId + ':' + team + ' = ' + pts);
    } catch (e) { out = ['error: ' + String(e && e.message || e), stamp_()]; }
    sh.getRange(i + 2, 6, 1, 2).setValues([out]);
  }
  if (n) { bust_(); try { writeScoreboard_(); } catch (e) {} }
  return n;
}
function ledgerGet_(key) { return rows_('Ledger').filter(function (r) { return r.key === key; })[0] || null; }
function ledgerUpsert_(o) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_('Ledger');
    var row = [o.key, stamp_(), o.category, o.source, o.team_no, o.mobile ? '\'' + o.mobile : '', o.name, o.points, o.max_points, o.by, o.note];
    var last = sh.getLastRow(), at = 0;
    if (last >= 2) {
      var keys = sh.getRange(2, 1, last - 1, 1).getValues();
      for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === o.key) { at = i + 2; break; }
    }
    if (at) sh.getRange(at, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
  } finally { lock.releaseLock(); }
  delete _cache.Ledger;
}
function bust_() { CacheService.getScriptCache().remove('board'); CacheService.getScriptCache().remove('engagement'); delete _cache.Ledger; delete _cache.Associates; delete _cache._alias; }
function log_(action, who, detail) {
  try { sheet_('Log').appendRow([stamp_(), action, String(who || ''), String(detail || '').slice(0, 500)]); } catch (e) {}
}

// ===================== OCT Got Talent (judges + head of panel + audience vote) =====================
// Follows «OCT Got Talent Judge App_Content and Requirements_v3»: 3 judges score Message/Creativity/
// Participation/Stage 1–10 (×4/×3/×2/×1 → /100); −5 over 11:00; audience rates Message+Creativity
// for 5 minutes after «انهِ الفقرة»; Best Performance = 50% panel + 50% audience;
// Audience Choice needs ≥10 ratings; nothing is shown before «إعلان النتايج».
var GT_TABS = {
  RunningOrder: ['order', 'half', 'team_no', 'status', 'started_at', 'ended_at', 'duration_s', 'waived', 'vote_closes_at', 'note'],
  GTScores: ['key', 'time', 'team_no', 'judge', 'message', 'creativity', 'participation', 'stage', 'total', 'note', 'safety'],
  GTVotes: ['time', 'team_no', 'device', 'mobile', 'message', 'creativity', 'score']
};
var GT_DEFAULTS = { gt_vote_minutes: 5, gt_overtime_sec: 660, gt_penalty: 5, gt_min_votes_choice: 10, gt_judges_required: 3, gt_announced: 'FALSE' };
var GT_CTRL = { gthead: 1, gt: 1, admin: 1 }, GT_JUDGE = { judge: 1, gthead: 1, admin: 1 };

function ensureGT_() {
  var ss = ss_(), made = false;
  Object.keys(GT_TABS).forEach(function (n) {
    if (ss.getSheetByName(n)) return;
    var sh = ss.insertSheet(n); made = true;
    sh.getRange(1, 1, 1, GT_TABS[n].length).setValues([GT_TABS[n]]).setFontWeight('bold').setBackground('#0a1228').setFontColor('#ffd24a');
    sh.setFrozenRows(1); sh.setRightToLeft(true);
    if (n === 'GTVotes') sh.getRange('D:D').setNumberFormat('@');
  });
  var ro = ss.getSheetByName('RunningOrder');
  if (ro.getLastRow() < 2) {
    var teams = rows_('Teams').filter(function (t) { return truthy_(t.active); }).map(function (t) { return +t.team_no; }).sort(function (a, b) { return a - b; });
    if (teams.length) ro.getRange(2, 1, teams.length, 10).setValues(teams.map(function (no, i) { return [i + 1, i < Math.ceil(teams.length / 2) ? 1 : 2, no, 'waiting', '', '', '', 'FALSE', '', '']; }));
    made = true;
  }
  var set = ss.getSheetByName('Settings'), have = {};
  rows_('Settings').forEach(function (r) { have[r.key] = 1; });
  var add = Object.keys(GT_DEFAULTS).filter(function (k) { return !have[k]; }).map(function (k) { return [k, GT_DEFAULTS[k], 'OCT Got Talent']; });
  if (add.length) { set.getRange(set.getLastRow() + 1, 1, add.length, 3).setValues(add); delete _cache.Settings; }
  if (made) { delete _cache.RunningOrder; }
}
function gtSettings_() { var s = settings_(), o = {}; Object.keys(GT_DEFAULTS).forEach(function (k) { o[k] = s[k] == null ? GT_DEFAULTS[k] : s[k]; }); return o; }
function gtOrder_() {
  ensureGT_();
  return rows_('RunningOrder').map(function (r, i) { r._row = i + 2; return r; }).sort(function (a, b) { return a.order - b.order; });
}
function gtWrite_(r) {
  sheet_('RunningOrder').getRange(r._row, 1, 1, 10).setValues([[r.order, r.half, r.team_no, r.status, r.started_at, r.ended_at, r.duration_s, r.waived, r.vote_closes_at, r.note]]);
  delete _cache.RunningOrder; CacheService.getScriptCache().remove('gtState');
}
function gtResults_() {
  var s = gtSettings_(), teamName = {};
  rows_('Teams').forEach(function (t) { teamName[+t.team_no] = { studio: String(t.studio || ''), film: String(t.film || '') }; });
  ensureGT_();
  var res = {};
  gtOrder_().forEach(function (a) { res[+a.team_no] = { team: +a.team_no, studio: (teamName[+a.team_no] || {}).studio || '', film: (teamName[+a.team_no] || {}).film || '', status: a.status, judges: [], votes: [], over: +a.duration_s > +s.gt_overtime_sec && !truthy_(a.waived), duration: +a.duration_s || 0 }; });
  rows_('GTScores').forEach(function (r) { var t = res[+r.team_no]; if (t) t.judges.push(+r.total); });
  rows_('GTVotes').forEach(function (r) { var t = res[+r.team_no]; if (t) t.votes.push(+r.score); });
  var list = Object.keys(res).map(function (k) {
    var t = res[k], avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; };
    var panel = avg(t.judges); if (panel != null && t.over) panel = Math.max(0, panel - +s.gt_penalty);
    var aud = avg(t.votes);
    var best = panel == null ? null : (aud == null ? panel : (panel + aud) / 2);
    return { team: t.team, studio: t.studio, film: t.film, status: t.status, judges: t.judges.length, votes: t.votes.length,
      panel: panel == null ? null : r1_(panel), audience: aud == null ? null : r1_(aud), best: best == null ? null : r1_(best),
      overtime: t.over, choiceEligible: t.votes.length >= +s.gt_min_votes_choice };
  });
  var bestList = list.filter(function (t) { return t.best != null && t.status !== 'absent'; }).sort(function (a, b) { return b.best - a.best; });
  var choice = list.filter(function (t) { return t.choiceEligible && t.status !== 'absent'; }).sort(function (a, b) { return b.audience - a.audience; })[0] || null;
  return { list: list, best: bestList, choice: choice };
}

API.gtState = function (p) {
  var c = CacheService.getScriptCache().get('gtState');
  var st;
  if (c) st = JSON.parse(c);
  else {
    var s = gtSettings_(), teamName = {};
    rows_('Teams').forEach(function (t) { teamName[+t.team_no] = { studio: String(t.studio || ''), film: String(t.film || '') }; });
    var acts = gtOrder_().map(function (a) { var tn = teamName[+a.team_no] || {}; return { order: +a.order, half: +a.half, team: +a.team_no, studio: tn.studio || '', film: tn.film || '', status: String(a.status), startedAt: +a.started_at || null, endedAt: +a.ended_at || null, voteClosesAt: +a.vote_closes_at || null }; });
    var live = acts.filter(function (a) { return a.status === 'live'; })[0] || null;
    var vote = acts.filter(function (a) { return a.voteClosesAt && a.voteClosesAt > Date.now(); }).sort(function (a, b) { return b.voteClosesAt - a.voteClosesAt; })[0] || null;
    var lastEnded = acts.filter(function (a) { return a.status === 'ended'; }).sort(function (a, b) { return b.endedAt - a.endedAt; })[0] || null;
    var next = acts.filter(function (a) { return a.status === 'waiting'; })[0] || null;
    st = { acts: acts, live: live, vote: vote, onStage: live || lastEnded, next: next, announced: truthy_(s.gt_announced), voteMinutes: +s.gt_vote_minutes };
    if (st.announced) { var r = gtResults_(); st.results = { best: r.best.slice(0, 18), choice: r.choice }; }
    CacheService.getScriptCache().put('gtState', JSON.stringify(st), 4);
  }
  st.now = Date.now();
  return st;
};

API.gtScore = function (p) {
  var st = staff_(p);
  if (!GT_JUDGE[st.role]) return { ok: false, error: 'forbidden' };
  var team = +p.team, act = gtOrder_().filter(function (a) { return +a.team_no === team; })[0];
  if (!act) return { ok: false, error: 'bad_team' };
  if (act.status === 'waiting' || act.status === 'absent') return { ok: false, error: 'act_not_started' };
  if (act.status === 'closed' && st.role !== 'admin') return { ok: false, error: 'act_closed' };
  var c = [p.message, p.creativity, p.participation, p.stage].map(Number);
  if (c.some(function (x) { return !(x >= 1 && x <= 10 && x === Math.round(x)); })) return { ok: false, error: 'bad_points' };
  var total = c[0] * 4 + c[1] * 3 + c[2] * 2 + c[3];
  var key = team + ':' + st.name;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = sheet_('GTScores'), last = sh.getLastRow(), at = 0;
    if (last >= 2) { var keys = sh.getRange(2, 1, last - 1, 1).getValues(); for (var i = 0; i < keys.length; i++) if (String(keys[i][0]) === key) { at = i + 2; break; } }
    var row = [key, stamp_(), team, st.name, c[0], c[1], c[2], c[3], total, String(p.note || '').slice(0, 200), p.safety ? 'TRUE' : ''];
    if (at) sh.getRange(at, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
  } finally { lock.releaseLock(); }
  delete _cache.GTScores; bust_();
  return { saved: key, total: total, mine: gtMine_(st) };
};
function gtMine_(st) {
  ensureGT_();
  return rows_('GTScores').filter(function (r) { return r.judge === st.name; }).map(function (r) { return { team: +r.team_no, message: +r.message, creativity: +r.creativity, participation: +r.participation, stage: +r.stage, total: +r.total, note: String(r.note || ''), safety: truthy_(r.safety) }; });
}
API.gtMine = function (p) { var st = staff_(p); return { mine: gtMine_(st) }; };

API.gtPanel = function (p) {
  var st = staff_(p);
  if (!GT_CTRL[st.role]) return { ok: false, error: 'forbidden' };
  ensureGT_();
  var judges = {}, votes = {}, safety = {};
  rows_('GTScores').forEach(function (r) { (judges[+r.team_no] = judges[+r.team_no] || []).push(String(r.judge)); if (truthy_(r.safety)) (safety[+r.team_no] = safety[+r.team_no] || []).push(String(r.judge) + (r.note ? ': ' + r.note : '')); });
  rows_('GTVotes').forEach(function (r) { votes[+r.team_no] = (votes[+r.team_no] || 0) + 1; });
  var s = gtSettings_();
  var res = { acts: gtOrder_().map(function (a) { return { team: +a.team_no, order: +a.order, half: +a.half, status: String(a.status), duration: +a.duration_s || 0, waived: truthy_(a.waived), judges: judges[+a.team_no] || [], votes: votes[+a.team_no] || 0, safety: safety[+a.team_no] || [], voteClosesAt: +a.vote_closes_at || null, note: String(a.note || '') }; }),
    required: +s.gt_judges_required, overtime: +s.gt_overtime_sec, announced: truthy_(s.gt_announced), now: Date.now() };
  if (st.role === 'admin' || truthy_(s.gt_announced)) res.results = gtResults_();
  return res;
};

API.gtControl = function (p) {
  var st = staff_(p);
  if (!GT_CTRL[st.role]) return { ok: false, error: 'forbidden' };
  var op = String(p.op), team = +p.team, s = gtSettings_();
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (op === 'announce') {
      var set = sheet_('Settings'), v = set.getDataRange().getValues();
      for (var i = 1; i < v.length; i++) if (v[i][0] === 'gt_announced') set.getRange(i + 1, 2).setValue(p.value ? 'TRUE' : 'FALSE');
      delete _cache.Settings; CacheService.getScriptCache().remove('gtState'); bust_();
      log_('gt', st.name, 'announce ' + !!p.value);
      return { done: op };
    }
    var acts = gtOrder_(), act = acts.filter(function (a) { return +a.team_no === team; })[0];
    if (!act) return { ok: false, error: 'bad_team' };
    var now = Date.now();
    if (op === 'start') {
      if (acts.some(function (a) { return a.status === 'live' && +a.team_no !== team; })) return { ok: false, error: 'another_live' };
      act.status = 'live'; act.started_at = now; act.ended_at = ''; act.duration_s = '';
    } else if (op === 'end') {
      if (act.status !== 'live') return { ok: false, error: 'not_live' };
      act.status = 'ended'; act.ended_at = now; act.duration_s = Math.round((now - +act.started_at) / 1000);
      act.vote_closes_at = now + (+s.gt_vote_minutes) * 60000;
    } else if (op === 'closeVote') { act.vote_closes_at = now; }
    else if (op === 'close') {
      var n = rows_('GTScores').filter(function (r) { return +r.team_no === team; }).length;
      if (n < +s.gt_judges_required && !p.reason) return { ok: false, error: 'judges_missing', have: n };
      act.status = 'closed'; if (p.reason) act.note = String(p.reason).slice(0, 200);
    } else if (op === 'reopen') { act.status = act.ended_at ? 'ended' : 'waiting'; }
    else if (op === 'absent') { act.status = 'absent'; act.note = String(p.reason || 'غياب'); }
    else if (op === 'waive') { act.waived = p.value ? 'TRUE' : 'FALSE'; }
    else if (op === 'move') {
      if (act.status !== 'waiting') return { ok: false, error: 'already_started' };
      var idx = acts.indexOf(act), j = p.dir === 'up' ? idx - 1 : p.dir === 'down' ? idx + 1 : acts.length - 1;
      if (j < 0 || j >= acts.length || j === idx) return { done: op };
      var moved = acts.splice(idx, 1)[0]; acts.splice(j, 0, moved);
      acts.forEach(function (a, k) { a.order = k + 1; });
      var sh = sheet_('RunningOrder');
      sh.getRange(2, 1, acts.length, 10).setValues(acts.map(function (a) { return [a.order, a.half, a.team_no, a.status, a.started_at, a.ended_at, a.duration_s, a.waived, a.vote_closes_at, a.note]; }));
      delete _cache.RunningOrder; CacheService.getScriptCache().remove('gtState');
      return { done: op };
    } else return { ok: false, error: 'bad_op' };
    gtWrite_(act);
  } finally { lock.releaseLock(); }
  log_('gt', st.name, op + ' ' + team);
  bust_();
  return { done: op };
};

API.gtVote = function (p) {
  var team = +p.team, m = +p.message, c = +p.creativity;
  if (!(m >= 1 && m <= 10 && c >= 1 && c <= 10)) return { ok: false, error: 'bad_points' };
  var device = String(p.device || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  if (device.length < 8) return { ok: false, error: 'bad_device' };
  var act = gtOrder_().filter(function (a) { return +a.team_no === team; })[0];
  if (!act || !(+act.vote_closes_at > Date.now())) return { ok: false, error: 'vote_closed' };
  var mobile = '';
  if (p.mobile && p.token) { try { var who = auth_(p); mobile = who.mobile; if (who.team && +who.team === team) return { ok: false, error: 'own_team' }; } catch (e) {} }
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var dup = rows_('GTVotes').some(function (r) { return +r.team_no === team && (String(r.device) === device || (mobile && normMobile_(r.mobile) === mobile)); });
    if (dup) return { ok: false, error: 'already_voted' };
    sheet_('GTVotes').appendRow([stamp_(), team, device, mobile ? '\'' + mobile : '', m, c, r1_((m * 4 + c * 3) / 70 * 100)]);
  } finally { lock.releaseLock(); }
  delete _cache.GTVotes;
  return { voted: team };
};

// ===================== Engagement dashboard (admin) — Omar, 17 Dec 2026 =====================
// How associates engage with the festival and the app: who registered, who played what, how
// they did, QR frames, teams' coverage, and on the day: stations, posters, Got Talent votes.
// Read-only, admin PIN only, cached 60 s. Mobile numbers never leave the server (last 3 digits only).
API.engagement = function (p) {
  staffAdmin_(p);
  var cache = CacheService.getScriptCache(), c = cache.get('engagement');
  if (c && !p.fresh) return JSON.parse(c);
  var props = {};
  try { props = PropertiesService.getScriptProperties().getProperties() || {}; } catch (e) {}
  var has = function (n) { return !!sheet_(n); };
  var res = engagementCompute_({
    teams: rows_('Teams'), associates: rows_('Associates'), ledger: rows_('Ledger'), plays: rows_('Plays'),
    stations: rows_('Stations'), order: has('RunningOrder') ? rows_('RunningOrder') : [],
    gtScores: has('GTScores') ? rows_('GTScores') : [], votes: has('GTVotes') ? rows_('GTVotes') : [],
    props: props, settings: settings_(), now: stamp_(), alias: aliasMap_()
  });
  try { cache.put('engagement', JSON.stringify(res), 60); } catch (e) {}
  return res;
};

function engTs_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm:ss');
  var s = String(v == null ? '' : v).trim(), m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] : s.slice(0, 16);
}
function engName_(s) { return String(s || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[.\s]+/g, ' ').trim().toLowerCase(); }
function engMed_(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), k = Math.floor(s.length / 2); return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }
function engAvg_(a) { return a.length ? r1_(a.reduce(function (x, y) { return x + y; }, 0) / a.length) : null; }

function engagementCompute_(d) {
  var S = d.settings || {};
  var huwMax = (+S.huw_points_finish || 20) + (+S.huw_points_perfect || 5) + (+S.huw_points_fast || 5);
  var zbMax = (+S.zb_points_finish || 20) + (+S.zb_points_clean || 5) + (+S.zb_points_fast || 5);
  var teams = {}, teamList = [];
  (d.teams || []).filter(function (t) { return truthy_(t.active); }).forEach(function (t) {
    var o = { no: +t.team_no, studio: String(t.studio || ''), film: String(t.film || ''), members: +t.members || 0,
      registered: 0, players: 0, both: 0, qrPeople: 0, gamePts: 0, qrPts: 0, huw: 0, zb: 0 };
    teams[o.no] = o; teamList.push(o);
  });
  var people = {}, AL = d.alias || {}, MAIN = function (m) { return AL[m] ? AL[m].main : m; };
  var person = function (m, name, team) {
    return people[m] || (people[m] = { m: m, name: String(name || ''), team: +team || 0, reg: '', app: false, huw: null, zb: null, qr: null, invalid: 0, huwTries: 0, zbTries: 0 });
  };
  var hours = {}, hour = function (ts) { var h = engTs_(ts).slice(0, 13); if (h.length < 13) return null; return hours[h] || (hours[h] = { h: h, reg: 0, huw: 0, zb: 0 }); };
  (d.associates || []).forEach(function (a) {
    var m = normMobile_(a.mobile); if (!m || MAIN(m) !== m) return;
    var pr = person(m, a.name, a.team_no); pr.app = true; pr.name = String(a.name || pr.name); pr.team = +a.team_no || 0;
    pr.reg = engTs_(a.registered_at); var hb = hour(a.registered_at); if (hb) hb.reg++;
  });
  var stationRows = {}, posterRows = [], gtManual = 0, bonus = 0;
  (d.ledger || []).forEach(function (r) {
    var src = String(r.source || '');
    if (r.category === 'associate') {
      var m = MAIN(normMobile_(r.mobile)); if (!m) return;
      if (/^voided:|^merged into/.test(String(r.note || ''))) return;
      var pr = person(m, r.name, r.team_no); if (!pr.team && +r.team_no) pr.team = +r.team_no;
      var note = String(r.note || ''), ms = +(note.match(/ms=(\d+)/) || [])[1] || null;
      if (src === 'qr') pr.qr = (pr.qr || 0) + (+r.points || 0);
      else if (src === 'game:huw') pr.huw = { pts: +r.points || 0, ms: ms, att: noteAttempts_(note), trips: +(note.match(/trips=(\d+)/) || [])[1] || null, at: engTs_(r.updated_at) };
      else if (src === 'game:zb') pr.zb = { pts: +r.points || 0, ms: ms, att: noteAttempts_(note), mistakes: +(note.match(/mistakes=(\d+)/) || [])[1] || 0, at: engTs_(r.updated_at) };
      return;
    }
    if (src.indexOf('station:') === 0) { var id = src.slice(8); (stationRows[id] = stationRows[id] || []).push({ team: +r.team_no, pts: +r.points || 0, by: String(r.by || '') }); }
    else if (src === 'poster') posterRows.push({ team: +r.team_no, pts: +r.points || 0, by: String(r.by || '') });
    else if (src === 'gt') gtManual++;
    else if (src === 'bonus') bonus++;
  });
  var reasons = {};
  (d.plays || []).forEach(function (x) {
    var m = MAIN(normMobile_(x.mobile)), ok = truthy_(x.valid);
    if (!ok) { reasons[String(x.reason || 'other')] = (reasons[String(x.reason || 'other')] || 0) + 1; if (m && people[m]) people[m].invalid++; return; }
    var hb = hour(x.time); if (hb && (x.game === 'huw' || x.game === 'zb')) hb[x.game]++;
  });
  var props = d.props || {};
  Object.keys(people).forEach(function (m) { var pr = people[m]; pr.huwTries = +props['huw_att_' + m] || 0; pr.zbTries = +props['zb_att_' + m] || 0; });

  // per person and per team
  var list = Object.keys(people).map(function (m) { return people[m]; });
  var g = { huw: { pts: [], sec: [], att: [], first: 0, full: 0, stuck: 0, maxAtt: null }, zb: { pts: [], sec: [], att: [], first: 0, full: 0, stuck: 0, clean: 0, maxAtt: null } };
  var sum = { reach: list.length, registered: 0, withTeam: 0, noTeam: 0, players: 0, huw: 0, zb: 0, both: 0, notPlayed: 0, stuckOnly: 0, qrPeople: 0, qrOnly: 0, qrLinked: 0, formMembers: 0 };
  list.forEach(function (pr) {
    var t = teams[pr.team];
    if (pr.app) { sum.registered++; if (t) { sum.withTeam++; t.registered++; } else sum.noTeam++; }
    var played = !!(pr.huw || pr.zb);
    if (played) sum.players++;
    if (pr.huw) sum.huw++;
    if (pr.zb) sum.zb++;
    if (pr.huw && pr.zb) sum.both++;
    if (pr.app && !played) { sum.notPlayed++; if (pr.huwTries || pr.zbTries) sum.stuckOnly++; }
    if (pr.qr != null) { sum.qrPeople++; if (pr.app) sum.qrLinked++; else sum.qrOnly++; }
    ['huw', 'zb'].forEach(function (k) {
      var x = pr[k], G = g[k];
      if (x) {
        G.pts.push(x.pts); if (x.ms) G.sec.push(Math.round(x.ms / 1000)); if (x.att) G.att.push(x.att);
        if (x.att === 1) G.first++;
        if (x.pts >= (k === 'huw' ? huwMax : zbMax)) G.full++;
        if (k === 'zb' && x.mistakes === 0) G.clean++;
        if (x.att && (!G.maxAtt || x.att > G.maxAtt.att)) G.maxAtt = { att: x.att, name: pr.name };
      } else if (pr[k + 'Tries']) G.stuck++;
    });
    pr.gamePts = (pr.huw ? pr.huw.pts : 0) + (pr.zb ? pr.zb.pts : 0);
    pr.total = pr.gamePts + (pr.qr || 0);
    if (t) {
      if (played) t.players++;
      if (pr.huw && pr.zb) t.both++;
      if (pr.huw) t.huw++;
      if (pr.zb) t.zb++;
      if (pr.qr != null) t.qrPeople++;
      t.gamePts += pr.gamePts; t.qrPts += pr.qr || 0;
    }
  });
  teamList.forEach(function (t) {
    sum.formMembers += t.members;
    t.coverage = t.members ? Math.min(1, t.registered / t.members) : null;
    t.playRate = t.members ? Math.min(1, t.players / t.members) : null;
    t.pts = t.gamePts + t.qrPts;
  });
  teamList.sort(function (a, b) { return (b.playRate || 0) - (a.playRate || 0) || b.pts - a.pts || a.no - b.no; });

  var games = {};
  ['huw', 'zb'].forEach(function (k) {
    var G = g[k];
    games[k] = { players: G.pts.length, avgPts: engAvg_(G.pts), max: k === 'huw' ? huwMax : zbMax, full: G.full, firstTry: G.first,
      avgSec: engAvg_(G.sec), medSec: engMed_(G.sec), medAtt: engMed_(G.att), avgAtt: engAvg_(G.att), maxAtt: G.maxAtt, stuck: G.stuck,
      clean: k === 'zb' ? G.clean : null, open: truthy_(S[k + '_open'] == null ? 'TRUE' : S[k + '_open']) };
  });

  // data-quality flags
  var byName = {};
  list.forEach(function (pr) { var k = engName_(pr.name); if (k.length > 2) (byName[k] = byName[k] || []).push(pr); });
  var dupNames = Object.keys(byName).filter(function (k) { return byName[k].length > 1; }).map(function (k) {
    return { name: byName[k][0].name, entries: byName[k].map(function (pr) { return { tail: pr.m.slice(-3), app: pr.app, qr: pr.qr, team: pr.team }; }) };
  });
  var testNames = list.filter(function (pr) { return pr.app && engName_(pr.name).replace(/\s/g, '').length <= 2; }).map(function (pr) { return { name: pr.name, tail: pr.m.slice(-3), reg: pr.reg }; });

  // event day
  var stations = (d.stations || []).filter(function (x) { return truthy_(x.active); }).map(function (x) {
    var rows = stationRows[x.id] || [];
    return { id: String(x.id), name: String(x.name_ar || x.id), teams: rows.length, of: teamList.length, avg: engAvg_(rows.map(function (r) { return r.pts; })) };
  });
  var posterTeams = {}; posterRows.forEach(function (r) { posterTeams[r.team] = (posterTeams[r.team] || 0) + 1; });
  var votesBy = {}, devices = {};
  (d.votes || []).forEach(function (v) { votesBy[+v.team_no] = (votesBy[+v.team_no] || 0) + 1; devices[String(v.device)] = 1; });
  var judgesBy = {}; (d.gtScores || []).forEach(function (s) { judgesBy[+s.team_no] = (judgesBy[+s.team_no] || 0) + 1; });
  var acts = (d.order || []).map(function (a) { var no = +a.team_no; return { team: no, studio: (teams[no] || {}).studio || '', status: String(a.status || ''), half: +a.half || 0, judges: judgesBy[no] || 0, votes: votesBy[no] || 0 }; });

  var hourList = Object.keys(hours).sort().map(function (k) { return hours[k]; });
  var teamName = {}; teamList.forEach(function (t) { teamName[t.no] = t.studio; });
  var peopleOut = list.sort(function (a, b) { return b.total - a.total || (a.reg < b.reg ? -1 : 1); }).map(function (pr) {
    return { name: pr.name, tail: pr.m.slice(-3), team: pr.team, studio: teamName[pr.team] || '', app: pr.app, reg: pr.reg,
      huw: pr.huw, zb: pr.zb, qr: pr.qr, total: pr.total, huwTries: pr.huwTries, zbTries: pr.zbTries, invalid: pr.invalid };
  });
  return {
    at: d.now, summary: sum, games: games, teams: teamList, hours: hourList, reasons: reasons,
    qrTop: list.filter(function (pr) { return pr.qr != null; }).sort(function (a, b) { return b.qr - a.qr; }).slice(0, 10).map(function (pr) { return { name: pr.name, tail: pr.m.slice(-3), qr: pr.qr, app: pr.app, team: pr.team }; }),
    flags: { noTeam: sum.noTeam, dupNames: dupNames, testNames: testNames },
    eventDay: { stations: stations, posters: { scores: posterRows.length, teams: Object.keys(posterTeams).length }, gtManual: gtManual, bonus: bonus,
      gt: { acts: acts, ended: acts.filter(function (a) { return a.status === 'ended' || a.status === 'closed'; }).length, judgeScores: (d.gtScores || []).length, votes: (d.votes || []).length, voters: Object.keys(devices).length } },
    people: peopleOut
  };
}
