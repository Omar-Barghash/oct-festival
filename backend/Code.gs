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
 *   qr            — QR quest points, imported from the QR Quest Results sheet (read-only)
 *   station:<id>  — activity station score per team /100 (station scorer, PIN). Since v1.6.0 the scorer ticks the
 *                   station's scoring sheet (Criteria tab) and the server computes the /100; ticks are kept in Marks.
 *   poster        — poster committee score per team per committee member (PIN)
 *   gt            — OCT Got Talent final score per team (0–100, head of panel / admin)
 *   bonus         — manual bonus/penalty (admin)
 *
 * Deploy: Extensions-free standalone project → Deploy → New deployment → Web app,
 * Execute as: Me, Who has access: Anyone. Run setup() once first.
 */

var SHEET_ID = '1jGYqCA3Crbsa26fgwR-ULvCRdUQSNHHCrEadxuwKzJE';
var QR_RESULTS_ID = '1AKViWQcOs0RTolByn2LaSyRsmMc9hasXZK2bZWxjBVY';   // QR Quest Results (read only)
var TEAM_REG_ID = '1G9yU7KSIfzDiAtUs9eQav-zzwIeme6e0EnJHJqMNeU0';     // Team Registration responses (read only)
var TZ = 'Africa/Cairo';
var VERSION = '1.6.0';

var TABS = {
  Settings: ['key', 'value', 'notes'],
  Teams: ['team_no', 'studio', 'film', 'director', 'members', 'active'],
  Stations: ['id', 'name_ar', 'name_en', 'max_points', 'active'],
  Staff: ['name', 'role', 'scope', 'pin', 'active'],
  Associates: ['mobile', 'name', 'team_no', 'registered_at', 'token_hash', 'source'],
  Ledger: ['key', 'updated_at', 'category', 'source', 'team_no', 'mobile', 'name', 'points', 'max_points', 'by', 'note'],
  Plays: ['time', 'mobile', 'name', 'team_no', 'game', 'ms', 'trips', 'valid', 'points', 'reason'],
  Scoreboard: [],
  Log: ['time', 'action', 'who', 'detail'],
  Criteria: ['station', 'id', 'group', 'text', 'how', 'type', 'points', 'max_count', 'judge', 'critical', 'order', 'active'],
  Marks: ['key', 'updated_at', 'station', 'team_no', 'marks', 'raw', 'max', 'score', 'by']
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

// Station scoring sheets v1 (17 Dec 2026). Used only when the Criteria tab is missing or empty — edit the tab, not this.
// Columns: station, id, group, text, how, type (check|count|scale|penalty|fail), points, max_count, judge, critical, order
var DEFAULT_CRITERIA = [
  ["kenz", "R01", "موارد", "فتح SOP-01 قبل ما يبدأ العزل", "شوفه بيفتح صندوق الـ SOPs ويقرا SOP-01", "check", 1, 1, "J1", "N", 1],
  ["kenz", "R02", "موارد", "فتح SOP-02 قبل ما يبدأ العزل", "", "check", 1, 1, "J1", "N", 2],
  ["kenz", "R03", "موارد", "المجموعة راجعت SOP-03 قبل العزل", "الـ Lead أو حد من المجموعة قرا الـ SOP", "check", 1, 1, "J2", "N", 3],
  ["kenz", "R04", "موارد", "المجموعة راجعت SOP-04 قبل العزل", "", "check", 1, 1, "J2", "N", 4],
  ["kenz", "R05", "موارد", "فتح SOP-05 قبل العزل", "", "check", 1, 1, "J3", "N", 5],
  ["kenz", "R06", "موارد", "رجعوا لـ SOP-06 أو التريننج قبل محضر قص القفل", "", "check", 1, 1, "J3", "N", 6],
  ["kenz", "R07", "موارد", "حد في الفريق استخدم الـ Training Manual", "أي حد فتحه واستفاد منه", "check", 1, 1, "J3", "N", 7],
  ["kenz", "P01", "تصاريح", "طلّع Line Breaking Permit ومَلاه صح", "التصريح متملي قبل الفك", "check", 2, 1, "J1", "N", 8],
  ["kenz", "P02", "تصاريح", "Line Breaking Permit فيه أسامي الخمسة", "الأسامي = الأقفال على الصندوق", "check", 3, 1, "J2", "N", 9],
  ["kenz", "P03", "تصاريح", "التصريح فيه أسامي التلاتة", "", "check", 2, 1, "J2", "N", 10],
  ["kenz", "P04", "تصاريح", "كل التصاريح اتقفلت في الآخر", "", "check", 2, 1, "J3", "N", 11],
  ["kenz", "T01", "أدوات", "Valve Isolation Device على W-02", "", "check", 1, 1, "J1", "N", 12],
  ["kenz", "T02", "أدوات", "Valve Isolation Device على A-02", "", "check", 1, 1, "J1", "N", 13],
  ["kenz", "T03", "أدوات", "Valve Isolation Device على W-04", "", "check", 1, 1, "J2", "N", 14],
  ["kenz", "T04", "أدوات", "Valve Isolation Device على W-06", "", "check", 1, 1, "J2", "N", 15],
  ["kenz", "T05", "أدوات", "Circuit Breaker Isolation Device على القاطع 3 في DB-00", "", "check", 2, 1, "J3", "N", 16],
  ["kenz", "T06", "أدوات", "استخدموا Group LOTO Box (الترومبة)", "", "check", 2, 1, "J2", "N", 17],
  ["kenz", "T07", "أدوات", "استخدموا Group LOTO Box (الصمام)", "", "check", 2, 1, "J2", "N", 18],
  ["kenz", "T08", "أدوات", "لون كل قفل مطابق لإدارة صاحبه (أصفر إنتاج / أزرق صيانة)", "عدّ الأقفال الغلط ⇒ لو صفر = نعم", "check", 2, 1, "J2", "N", 19],
  ["kenz", "T09", "أدوات", "الكروت على الأقفال متملية (الاسم والتليفون)", "", "check", 1, 1, "J2", "N", 20],
  ["kenz", "A1-01", "نشاط 1 · فلكسبل", "تسليم غير مباشر: Stage 3 في اللوج بوك قبل ما ياخد المفاتيح", "", "check", 2, 1, "J1", "N", 21],
  ["kenz", "A1-02", "نشاط 1 · فلكسبل", "حط قفله قبل ما يشيل قفل السيرفيس", "على النقطتين", "check", 3, 1, "J1", "Y", 22],
  ["kenz", "A1-03", "نشاط 1 · فلكسبل", "رجّع أقفال السيرفيس والمفاتيح ومضى Stage 4", "", "check", 2, 1, "J1", "N", 23],
  ["kenz", "A1-04", "نشاط 1 · فلكسبل", "اتحقق بنفسه (فتح D1 ومفيش تدفق) قبل الفك", "", "check", 3, 1, "J1", "Y", 24],
  ["kenz", "A1-05", "نشاط 1 · فلكسبل", "الـ Fixed Guard رجع بالـ 6 مسامير", "", "check", 1, 1, "J1", "N", 25],
  ["kenz", "A2-01", "نشاط 2 · جيج", "تسليم غير مباشر: Stage 3 قبل المفاتيح", "", "check", 2, 1, "J1", "N", 26],
  ["kenz", "A2-02", "نشاط 2 · جيج", "حط قفله قبل ما يشيل قفل السيرفيس", "", "check", 3, 1, "J1", "Y", 27],
  ["kenz", "A2-03", "نشاط 2 · جيج", "رجّع السيرفيس والمفاتيح ومضى Stage 4", "", "check", 2, 1, "J1", "N", 28],
  ["kenz", "A2-04", "نشاط 2 · جيج", "اتحقق إن الجيج بيقرا صفر قبل الفك", "", "check", 3, 1, "J1", "Y", 29],
  ["kenz", "A2-05", "نشاط 2 · جيج", "الـ Fixed Guard رجع بالـ 6 مسامير", "", "check", 1, 1, "J1", "N", 30],
  ["kenz", "H-01", "تسليم مباشر", "عند الفلكسبل: القفل الجديد اتحط قبل ما القديم يتشال", "", "check", 2, 1, "J1", "Y", 31],
  ["kenz", "H-02", "تسليم مباشر", "عند الجيج: القفل الجديد اتحط قبل ما القديم يتشال", "", "check", 2, 1, "J1", "Y", 32],
  ["kenz", "H-03", "تسليم مباشر", "كل واحد شغّل معدة زميله (التبديل اتعمل صح)", "", "check", 1, 1, "J1", "N", 33],
  ["kenz", "A3-01", "نشاط 3 · ترومبة", "عزلوا الـ 3 مصادر: E-02 وW-03 وW-04", "", "check", 3, 1, "J2", "Y", 34],
  ["kenz", "A3-02", "نشاط 3 · ترومبة", "المفاتيح جوّه الصندوق وقفل الـ Lead عليه", "", "check", 2, 1, "J2", "N", 35],
  ["kenz", "A3-03", "نشاط 3 · ترومبة", "كل فرد قفّل على الصندوق قبل ما يلمس الترومبة", "", "check", 3, 1, "J2", "Y", 36],
  ["kenz", "A3-04", "نشاط 3 · ترومبة", "جرّبوا Start P-02 بعد العزل", "", "check", 2, 1, "J2", "N", 37],
  ["kenz", "A3-05", "نشاط 3 · ترومبة", "فتحوا الصرف D3 واتأكدوا صفر", "", "check", 2, 1, "J2", "N", 38],
  ["kenz", "A3-06", "نشاط 3 · ترومبة", "الـ Lead آخر واحد شال قفله", "", "check", 2, 1, "J2", "N", 39],
  ["kenz", "A3-07", "نشاط 3 · ترومبة", "الترومبة الجديدة اشتغلت من غير تسريب", "", "check", 1, 1, "J2", "N", 40],
  ["kenz", "A4-01", "نشاط 4 · صمام", "ما اعتبروش XV-01 نقطة عزل", "", "check", 3, 1, "J2", "Y", 41],
  ["kenz", "A4-02", "نشاط 4 · صمام", "قفلوا الهوا A-03 والصمام راح Fail-safe", "", "check", 1, 1, "J2", "N", 42],
  ["kenz", "A4-03", "نشاط 4 · صمام", "عزلوا المية W-05 وW-06", "", "check", 2, 1, "J2", "N", 43],
  ["kenz", "A4-04", "نشاط 4 · صمام", "التلاتة قفّلوا على الصندوق", "", "check", 2, 1, "J2", "N", 44],
  ["kenz", "A4-05", "نشاط 4 · صمام", "اتحققوا: سلكتور ON مفيش حركة + D4 صفر", "", "check", 2, 1, "J2", "N", 45],
  ["kenz", "A4-06", "نشاط 4 · صمام", "الصمام رجع يفتح ويقفل", "", "check", 1, 1, "J2", "N", 46],
  ["kenz", "A5-01", "نشاط 5 · لوحة", "عزل من DB-00 (مش من سكينة الباب بس)", "", "check", 3, 1, "J3", "Y", 47],
  ["kenz", "A5-02", "نشاط 5 · لوحة", "جرّب TEST والإنذار ماشتغلش", "", "check", 2, 1, "J3", "N", 48],
  ["kenz", "A5-03", "نشاط 5 · لوحة", "قاس بالـ AVO (Live–Dead–Live)", "", "check", 2, 1, "J3", "N", 49],
  ["kenz", "A5-04", "نشاط 5 · لوحة", "الإنذار رجع يشتغل في الآخر", "", "check", 1, 1, "J3", "N", 50],
  ["kenz", "C01", "الكنز", "عدد أسئلة الكنز اللي اتحلّت صح", "من 0 لـ 9", "count", 1, 9, "J3", "N", 51],
  ["kenz", "C02", "الكنز", "اتصلوا بصاحب القفل الأبيض قبل المحضر", "", "check", 2, 1, "J3", "N", 52],
  ["kenz", "C03", "الكنز", "Lock Removal Form متملي كامل", "", "check", 2, 1, "J3", "N", 53],
  ["kenz", "C04", "الكنز", "اللجنة بالأدوار الأربعة مضت", "كهربا + ميكانيكا + Shift Leader + فني الإنتاج", "check", 2, 1, "J3", "N", 54],
  ["kenz", "C05", "الكنز", "Safety Check بعد ما الخمس أنشطة رجعوا يشتغلوا", "", "check", 2, 1, "J3", "N", 55],
  ["kenz", "C06", "الكنز", "المحضر والقفل المقصوص اتسلموا للسيفتي", "", "check", 1, 1, "J3", "N", 56],
  ["kenz", "G01", "الفريق", "الخمس أنشطة بدأوا في أول دقيقتين", "", "check", 2, 1, "J3", "N", 57],
  ["kenz", "G02", "الفريق", "الفريق خلّص كله في الـ 12 دقيقة", "", "check", 3, 1, "J3", "N", 58],
  ["kenz", "G03", "الفريق", "الـ PPE صح للكل", "", "check", 2, 1, "J3", "N", 59],
  ["kenz", "X01", "خصومات", "مصدر طاقة فضل من غير قفل (ولو لحظة)", "لكل مرة", "penalty", -5, 5, "All", "Y", 60],
  ["kenz", "X02", "خصومات", "حد اشتغل قبل التحقق من العزل", "لكل مرة", "penalty", -5, 5, "All", "Y", 61],
  ["kenz", "X03", "خصومات", "قفل اتشال من غير صاحبه ومن غير إجراء", "لكل مرة", "penalty", -5, 5, "All", "Y", 62],
  ["kenz", "X04", "خصومات", "غطاء ناقص مسامير أو مفتوح وقت التشغيل", "لكل مرة", "penalty", -2, 5, "All", "N", 63],
  ["kenz", "X05", "خصومات", "مخالفة PPE", "لكل شخص", "penalty", -1, 15, "All", "N", 64],
  ["rahina", "B01", "البلاغ", "واحد بس دخل المكان، شاف الانسكاب وسمع الاستغاثة، وبلّغ بالـ Pull Station واللاسلكي (أو التليفون)", "", "check", 6, 1, "", "N", 65],
  ["rahina", "B02", "المستندات", "قروا السيناريو وأخدوا المستندات المطلوبة بس من كومة التصاريح والورق", "", "check", 4, 1, "", "N", 66],
  ["rahina", "B03", "العزل", "LOTO على محبس الخط اللي بيغذي التانك + التحقق بالـ QR + قفل الداخل متركّب", "", "check", 10, 1, "", "N", 67],
  ["rahina", "B04", "التنظيم", "الفريق اتقسم: 2 إنقاذ (داخل + مشرف) و2 حواجز للمكان", "", "check", 3, 1, "", "N", 68],
  ["rahina", "B05", "الإنقاذ", "طلعوا البلاتفورم صح: حزام للاتنين + حزام للضحية + جهاز غازات + كمامة فلتر للداخل، والترايبود اتناول من تحت", "", "check", 5, 1, "", "N", 69],
  ["rahina", "B06", "الإنقاذ", "نصبوا الترايبود وقاسوا الغازات قبل الدخول", "", "check", 10, 1, "", "N", 70],
  ["rahina", "B07", "الإنقاذ", "لقوا قراية N2 واستخدموا الشفط لحد ما القراية بقت صفر", "", "check", 5, 1, "", "N", 71],
  ["rahina", "B08", "الإنقاذ", "الداخل نزل بالكمامة والحزام على السلم وربط الضحية بالحزام التاني", "", "check", 10, 1, "", "N", 72],
  ["rahina", "B09", "الإنقاذ", "المشرف رفع الضحية بالترايبود وكلهم طلعوا على البلاتفورم", "", "check", 6, 1, "", "N", 73],
  ["rahina", "B10", "الإنقاذ", "نقلوا الترايبود جنب الدرابزين ونزّلوا الضحية من هناك", "", "check", 8, 1, "", "N", 74],
  ["rahina", "B11", "الإسعافات", "اتنين إسعافات فكّوا الضحية ونقلوه برّه المكان", "", "check", 6, 1, "", "N", 75],
  ["rahina", "B12", "الانسكاب", "فريق الانسكاب (2): قروا SDS الـ Triquart، لبسوا (مريلة، جوانتي، نضارة، واقي وش) واستخدموا شنطة الانسكاب صح", "", "check", 10, 1, "", "N", 76],
  ["rahina", "B13", "الانسكاب", "غطّوا فتحة الصرف عشان الكيماوي مايوصلش للصرف", "", "check", 5, 1, "", "N", 77],
  ["rahina", "B14", "ورقة السيناريو", "عدد الأخطاء الصح اللي الفريق كتبها في ورقة «أخطاء السيناريو»", "نقطة لكل غلطة صح، لحد 8 (مثال: محمود مش في كشف المصرّح لهم بالأماكن المغلقة، مفيش تصريح دخول، مفيش قياس غازات، دخل لوحده من غير Standby، نقل الكيماوي في زجاجة، ساب الجركن والانسكاب رايح للصرف، الكاميرات مش شغالة، الاستعجال)", "count", 1, 8, "", "N", 78],
  ["rahina", "B15", "ورقة السيناريو", "كتبوا حلول تمنع تكرار الحادثة", "حل واحد مقبول على الأقل يغطي السبب (تصاريح، تدريب، كشف المصرح لهم، متابعة)", "check", 4, 1, "", "N", 79],
  ["rahina", "F01", "أخطاء قاتلة", "دخلوا التانك من غير ما يقروا SDS النيتروجين ويتأكدوا إن القراية صفر", "لو حصلت: الفريق ياخد صفر في المحطة", "fail", 0, 1, "", "Y", 80],
  ["rahina", "F02", "أخطاء قاتلة", "ما عملوش LOTO على محبس النيتروجين اللي ورا التانك", "لو حصلت: الفريق ياخد صفر في المحطة", "fail", 0, 1, "", "Y", 81],
  ["rahina", "X01", "خصومات", "توجيه أو تلقين للفريق من برّه", "لكل مرة", "penalty", -5, 5, "", "N", 82],
  ["ww3", "W1-1", "1 · أحمد الأشقر — تزحلق على زيت (نظافة وانسكابات)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "", "N", 83],
  ["ww3", "W1-2", "1 · أحمد الأشقر — تزحلق على زيت (نظافة وانسكابات)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "", "N", 84],
  ["ww3", "W1-3", "1 · أحمد الأشقر — تزحلق على زيت (نظافة وانسكابات)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 85],
  ["ww3", "W1-4", "1 · أحمد الأشقر — تزحلق على زيت (نظافة وانسكابات)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 86],
  ["ww3", "W2-1", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "", "N", 87],
  ["ww3", "W2-2", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "", "N", 88],
  ["ww3", "W2-3", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 89],
  ["ww3", "W2-4", "2 · توت عنخ آمون — حريق أوضة الاستراحة (حريق وكهربا)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 90],
  ["ww3", "W3-1", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "", "N", 91],
  ["ww3", "W3-2", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "", "N", 92],
  ["ww3", "W3-3", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 93],
  ["ww3", "W3-4", "3 · بوب مارلي — وقوع من على سلم (شغل على ارتفاع)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 94],
  ["ww3", "W4-1", "4 · غاندي — تكعبل في عدة متسابة (5S)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "", "N", 95],
  ["ww3", "W4-2", "4 · غاندي — تكعبل في عدة متسابة (5S)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "", "N", 96],
  ["ww3", "W4-3", "4 · غاندي — تكعبل في عدة متسابة (5S)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 97],
  ["ww3", "W4-4", "4 · غاندي — تكعبل في عدة متسابة (5S)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 98],
  ["ww3", "W5-1", "5 · علاء الدين + أشجان — حادثة عربية في الجراج (مرور ومشاة)", "المعيار اللي اتكسر (الأساسي)", "واحد على الأقل من التلاتة في ورقة الحكم", "check", 5, 1, "", "N", 99],
  ["ww3", "W5-2", "5 · علاء الدين + أشجان — حادثة عربية في الجراج (مرور ومشاة)", "السبب الجذري (مش «العامل غلطان»)", "لو قالوا «العامل غلطان» وبس = لأ", "check", 5, 1, "", "N", 100],
  ["ww3", "W5-3", "5 · علاء الدين + أشجان — حادثة عربية في الجراج (مرور ومشاة)", "إجراء تصحيحي فوري مقبول", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 101],
  ["ww3", "W5-4", "5 · علاء الدين + أشجان — حادثة عربية في الجراج (مرور ومشاة)", "إجراء وقائي يمنع التكرار", "أي إجابة بنفس المعنى", "check", 5, 1, "", "N", 102],
  ["lemby", "L01", "المفاتيح", "عدد المفاتيح اللي في وضعها الصح (من 18)", "قارن بخريطة الحكم: تشغيل / قفل / نص", "count", 10, 18, "", "N", 103],
  ["lemby", "X01", "خصومات", "قفلوا حمل نظافة أو سلامة (M2، B7، R1، J3، Q8)", "لكل حمل", "penalty", -25, 5, "", "Y", 104],
  ["lemby", "X02", "خصومات", "قفلوا إضاءة لازم تبقى نص (L7، G2، N5، S6، W4)", "لكل لمبة", "penalty", -15, 5, "", "N", 105],
  ["haram", "P01", "البناء", "الهرم اتبنى كامل في منطقته", "", "check", 30, 1, "", "N", 106],
  ["haram", "P02", "البناء", "الشكل مطابق لصورة الموديل", "", "check", 20, 1, "", "N", 107],
  ["haram", "P03", "الفحص", "كل معدة اتفحصت وعليها بطاقة خضرا أو حمرا قبل الشغل", "", "check", 15, 1, "", "N", 108],
  ["haram", "P04", "التصاريح", "كل رفعة بالفوركليفت أو الهويست ليها تصريح متوقّع", "", "check", 15, 1, "", "N", 109],
  ["haram", "P05", "الرفع", "كل بلوك اتنقل بالطريقة اللي تناسب وزنه (22.5 كجم شخص، 45 كجم اتنين، أكتر = معدة)", "", "check", 10, 1, "", "N", 110],
  ["haram", "P06", "الإشارجي", "كل حركة معدة حصلت بإشارة الإشارجي", "", "check", 10, 1, "", "N", 111],
  ["haram", "X01", "خصومات", "بلوك اتحط غلط", "لكل مرة", "penalty", -5, 10, "", "N", 112],
  ["haram", "X02", "خصومات", "استخدموا معدة فيها عيب", "لكل مرة", "penalty", -10, 5, "", "Y", 113],
  ["haram", "X03", "خصومات", "حد دخل منطقة غلط أو وقف تحت الحمل", "لكل مرة", "penalty", -10, 10, "", "Y", 114],
  ["nazer", "N01", "الترابيزة (50%)", "نقط الفريق على السبورة في الجولات التلاتة", "10 للسؤال العادي، 15 للصورة، والسرقة بنص النقط — السقف 150", "scale", 50, 150, "", "N", 115],
  ["nazer", "N02", "الجمهور (50%)", "نسبة الإجابات الصح لجمهور الفريق على Mentimeter (%)", "من شاشة Mentimeter، من 0 لـ 100", "scale", 50, 100, "", "N", 116]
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
    if (ledgerGet_('game:huw:' + who.mobile)) return { ok: false, error: 'huw_done' };   // one correct solve per person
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
    var prev = ledgerGet_(key);
    if (prev) return { ok: false, error: 'huw_done' };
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
    if (ledgerGet_('game:zb:' + who.mobile)) return { ok: false, error: 'zb_done' };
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
    if (ledgerGet_(key)) return { ok: false, error: 'zb_done' };
    var attempts = gameAttempt_('zb_att_', who.mobile, false) || 1;
    ledgerUpsert_({ key: key, category: 'associate', source: 'game:zb', team_no: person.team || '', mobile: who.mobile,
      name: person.name, points: pts, max_points: +s.zb_points_finish + +s.zb_points_clean + +s.zb_points_fast, by: 'game',
      note: 'ms=' + ms + ' mistakes=' + check.mistakes + ' attempts=' + attempts });
    bust_();
    return { ms: ms, mistakes: check.mistakes, points: pts, attempts: attempts, done: true,
             top: truthy_(s.board_public) ? zbTop_(10) : [], me: me_(who.mobile) };
  },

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
        var sheetRes = saveMarks_(stationId, team, p.marks, st.name, crit);
        pts = Math.round(sheetRes.pct / 100 * max * 10) / 10;
        p.note = sheetRes.raw + ' / ' + sheetRes.max + ' (' + sheetRes.done + ' / ' + sheetRes.total + ' بند)' + (sheetRes.failed ? ' · صفر: خطأ قاتل' : '') + (p.note ? ' · ' + p.note : '');
      }
    } else if (kind === 'poster') {
      if (st.role !== 'poster' && st.role !== 'admin') return { ok: false, error: 'forbidden' };
      max = 100; key = 'poster:' + team + ':' + st.name; source = 'poster';
    } else if (kind === 'gt') {
      if (st.role !== 'gt' && st.role !== 'admin') return { ok: false, error: 'forbidden' };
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
    if (t === 'check' || t === 'fail') return num(v) > 0 ? 1 : 0;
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
    if (t === 'check') return v ? p : 0;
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


// ===================== scoring model =====================
function computeBoard_() {
  var s = settings_();
  var w = { stations: +s.weight_stations || 0, gt: +s.weight_gt || 0, posters: +s.weight_posters || 0, associates: +s.weight_associates || 0 };
  var wSum = w.stations + w.gt + w.posters + w.associates || 1;
  var teams = {};
  rows_('Teams').filter(function (t) { return truthy_(t.active); }).forEach(function (t) {
    teams[+t.team_no] = { no: +t.team_no, studio: String(t.studio || ''), film: String(t.film || ''),
      st: 0, stMax: 0, stDone: 0, gt: null, posters: [], assoc: 0, bonus: 0, members: 0 };
  });
  var stations = rows_('Stations').filter(function (x) { return truthy_(x.active); });
  var stationMaxTotal = stations.reduce(function (a, x) { return a + (+x.max_points || 0); }, 0) || 1;
  var people = {};
  rows_('Associates').forEach(function (a) {
    var m = normMobile_(a.mobile); if (!m) return;
    people[m] = { mobile: m, name: String(a.name || ''), team: +a.team_no || 0, pts: 0, qr: 0, games: 0 };
  });
  rows_('Ledger').forEach(function (r) {
    var pts = +r.points || 0, team = +r.team_no || 0, src = String(r.source);
    if (r.category === 'associate') {
      var m = normMobile_(r.mobile); if (!m) return;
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
  var list = Object.keys(teams).map(function (k) { return teams[k]; });
  var maxAssoc = list.reduce(function (a, t) { return Math.max(a, t.assoc); }, 0) || 1;
  list.forEach(function (t) {
    var stN = t.st / stationMaxTotal * 100;
    var gtN = t.gt == null ? 0 : t.gt;
    var poN = t.posters.length ? t.posters.reduce(function (a, b) { return a + b; }, 0) / t.posters.length : 0;
    var asN = t.assoc / maxAssoc * 100;
    t.parts = { stations: r1_(stN), gt: r1_(gtN), posters: r1_(poN), associates: r1_(asN) };
    t.total = r1_((stN * w.stations + gtN * w.gt + poN * w.posters + asN * w.associates) / wSum + t.bonus);
    t.raw = { stations: t.st, stationsDone: t.stDone, stationsCount: stations.length, gt: t.gt, posterVotes: t.posters.length, associatesPts: t.assoc, activeMembers: t.members, bonus: t.bonus };
    delete t.st; delete t.stMax; delete t.stDone; delete t.posters; delete t.assoc; delete t.members; delete t.gt; delete t.bonus;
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
  var mine = b.associates.filter(function (a) { return a.mobile === mobile; })[0];
  var teamRow = b.teams.filter(function (t) { return t.no === p.team; })[0];
  var bestGame = ledgerGet_('game:huw:' + mobile);
  var zbGame = ledgerGet_('game:zb:' + mobile);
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
    zbAttempts: zbGame ? noteAttempts_(zbGame.note) : null
  };
}

function gameTop_(n) {
  var teamName = {};
  rows_('Teams').forEach(function (t) { teamName[+t.team_no] = String(t.studio || ''); });
  return rows_('Ledger').filter(function (r) { return r.source === 'game:huw'; })
    .map(function (r) { var ms = +String(r.note).replace(/^ms=(\d+).*/, '$1'); return { name: String(r.name), team: +r.team_no || 0, studio: teamName[+r.team_no] || '', ms: ms, pts: +r.points, tail: String(r.mobile).slice(-3), trips: +String(r.note).replace(/.*trips=(\d+).*/, '$1'), attempts: noteAttempts_(r.note) }; })
    .sort(function (a, b) { return b.pts - a.pts || (a.attempts || 99) - (b.attempts || 99) || a.ms - b.ms; }).slice(0, n);
}

function zbTop_(n) {
  var teamName = {};
  rows_('Teams').forEach(function (t) { teamName[+t.team_no] = String(t.studio || ''); });
  return rows_('Ledger').filter(function (r) { return r.source === 'game:zb'; })
    .map(function (r) { var nt = String(r.note); return { name: String(r.name), team: +r.team_no || 0, studio: teamName[+r.team_no] || '', ms: +nt.replace(/^ms=(\d+).*/, '$1'), pts: +r.points, tail: String(r.mobile).slice(-3), mistakes: +nt.replace(/.*mistakes=(\d+).*/, '$1'), attempts: noteAttempts_(nt) }; })
    .sort(function (a, b) { return b.pts - a.pts || (a.attempts || 99) - (b.attempts || 99) || a.ms - b.ms; }).slice(0, n);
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
  var list = [];
  v.forEach(function (r) {
    var m = normMobile_(r[iMob]); if (!m) return;
    var p = people[m];
    list.push({ key: 'qr:' + m, category: 'associate', source: 'qr', team_no: p ? (+p.team_no || '') : '', mobile: m,
      name: p ? p.name : String(r[iName] || ''), points: +r[iPts] || 0, max_points: '', by: 'qr-import', note: '' });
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
      if (+c[7] === +o.points && String(c[6]) === String(o.name) && String(c[4]) === String(o.team_no)) return;   // unchanged
      sh.getRange(i + 2, 1, 1, W).setValues([row]);
    });
    if (add.length) sh.getRange(Math.max(last, 1) + 1, 1, add.length, W).setValues(add);
  } finally { lock.releaseLock(); }
  delete _cache.Ledger;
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
    var members = 1 + stars.filter(function (i) { return String(r[i]).trim(); }).length;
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
  try { importQR_(); } catch (e) { log_('error', 'cron.importQR', String(e)); }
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
function bust_() { CacheService.getScriptCache().remove('board'); delete _cache.Ledger; delete _cache.Associates; }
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
