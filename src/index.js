// Geitab APK Bot — button-only Telegram bot on Cloudflare Workers
// Flow on /start: 🌍 language -> 📱 phone confirm -> 📊 survey -> 🏠 main menu
// App list is fetched live from GitHub; downloads are proxied through this
// worker so private-repo APKs also work. User state stored in KV (USERS).

const GH_USER = "sasa200000";
const PAGE_SIZE = 8;
const CACHE_TTL_MS = 5 * 60 * 1000;
const FREE_APPS = new Set(["shadowray-warp"]);
const ADMIN_IDS = new Set([5172146198]);
const DEFAULT_PRICE_SINGLE = 1000;

const CATS = [
  { id: "vpn",   names: ["LionVPN","privpn-vpn","MooshVpn","LookVpn","tatavpn","VINVPN","v2rvpn-client","WaveVPN","XioVPN","TurboVPN","hermes-aura-build","shadowray-warp","shadowray-vpn"] },
  { id: "tv",    names: ["Tv","sasatv"] },
  { id: "tools", names: ["Agent-Ai-Render","v2ray-config-bot","model400-bot","telegram-bot-src","proxy-hub","aurazen","ninibot"] },
  { id: "other", names: ["sasa200000.github.io","privpn-updates","JinX-X4G","rhm-shop"] },
];
const CAT_OF = {};
for (const c of CATS) for (const n of c.names) CAT_OF[n] = c.id;
const ICONS = {
  "LionVPN":"🦁","privpn-vpn":"🌈","MooshVpn":"🐭","LookVpn":"👀","tatavpn":"🔥",
  "VINVPN":"💎","v2rvpn-client":"🦊","WaveVPN":"🌊","XioVPN":"✖️","TurboVPN":"🚀",
  "hermes-aura-build":"✨","shadowray-warp":"🌑","shadowray-vpn":"👻","Tv":"📺",
  "sasatv":"🛰️","aurazen":"🧘","proxy-hub":"🔌",
};

const LANGS = [
  { code: "fa", label: "🇮🇷 فارسی" },
  { code: "en", label: "🇬🇧 English" },
  { code: "ar", label: "🇸🇦 العربية" },
  { code: "tr", label: "🇹🇷 Türkçe" },
];

const L = {
  fa: {
    cat_vpn: "📱 اپ‌های VPN", cat_tv: "📺 تلویزیون و مدیا", cat_tools: "🤖 ربات‌ها و ابزارها", cat_other: "🌐 سایت و سایر",
    ask_phone: "📱 برای ادامه و فعال‌سازی حساب، لطفاً شماره موبایل خود را با دکمه زیر ارسال و تأیید کنید:",
    send_phone: "📱 ارسال شماره موبایل", skip: "⏭ رد کردن",
    phone_ok: p => `✅ شماره شما تأیید شد:\n<code>${p}</code>`,
    phone_skipped: "⏭ مرحله شماره رد شد.",
    survey_q1: "📊 یک نظرسنجی کوتاه (۲ سؤال)\n\n❓ بیشتر به چه چیزی علاقه‌مندید؟",
    q1_opts: [["vpn","📱 اپ‌های VPN و فیلترشکن"],["tv","📺 تلویزیون، فیلم و سریال"],["bot","🤖 ربات‌های تلگرام"],["other","🧩 سایر"]],
    survey_q2: "❓ ربات را از کجا پیدا کردید؟",
    q2_opts: [["friend","👥 معرفی دوستان"],["search","🔍 جستجو در تلگرام"],["channel","📢 کانال یا گروه"],["other","🧩 سایر"]],
    thanks: "🎉 ممنون از مشارکت شما! نظرسنجی ثبت شد.",
    home_title: "🏠 <b>مخزن اپ‌های sasa200000</b>",
    home_sub: "همه اپ‌ها و فایل‌های دانلود گیت‌هاب اینجاست 👇\nیک دسته را انتخاب کن:",
    total: (n, x) => `📊 مجموع: ${n} پروژه — ${x} مورد فایل دانلود دارد`,
    all_apps: "📋 همه اپ‌ها", refresh: "🔄 بروزرسانی لیست",
    menu: "🏠 منو", search: "🔍 جستجو", lang_change: "🌍 تغییر زبان", main_menu: "🏠 منوی اصلی",
    pick: "یکی را انتخاب کن 👇", count: n => `تعداد: ${n}`, notfound: "چیزی پیدا نشد 😕",
    results: q => `🔍 نتایج جستجو برای «${q}»`,
    back_app: "⬅️ برگشت به اپ",
    no_release: "این پروژه فایل دانلود (ریلیز) ندارد.",
    github_btn: "🐙 مشاهده در گیت‌هاب", website_btn: "🌐 وب‌سایت پروژه",
    version: "🏷️ نسخه", private: " 🔒 خصوصی",
    search_prompt: "🔍 اسم اپ را بنویس تا جستجو کنم:",
    need_steps: "⚠️ ابتدا مراحل انتخاب زبان، شماره و نظرسنجی را کامل کنید 👇",
    use_button: "لطفاً از دکمه‌های زیر استفاده کنید 👇",
    lang_ok: name => `✅ زبان شما انتخاب شد: <b>${name}</b>`,
    premium_badge: " پریمیوم 👑", free_badge: " رایگان 🆓",
    premium_locked: "🔒 این اپ پریمیوم است",
    premium_locked_hint: "برای دانلود، یک کلید اشتراک بخرید یا وارد کنید 👇",
    buy_key: "🔑 خرید کلید اشتراک", buy_all_key: "🌟 کلید همه اپ‌ها (اشتراک کامل)",
    enter_key: "🎫 وارد کردن کلید اشتراک", enter_key_prompt: "🎫 کلید اشتراک را بفرستید:",
    key_invalid: "❌ کلید نامعتبر است.", key_wrong_app: "❌ این کلید برای این اپ نیست.",
    key_used: "❌ این کلید قبلاً استفاده شده است.", key_disabled_msg: "❌ این کلید غیرفعال است.",
    key_expired_msg: "❌ این کلید منقضی شده است.",
    key_ok_app: (a, d) => `✅ اشتراک «<b>${a}</b>» فعال شد!${d ? ` تا ${d}` : ""}\nحالا می‌توانید دانلود کنید 👇`,
    key_ok_all: d => `✅ اشتراک کامل (همه اپ‌ها) فعال شد!${d ? ` تا ${d}` : ""}\nحالا همه اپ‌ها برای شما باز است 👇`,
    wallet: "👛 کیف پول", balance: b => `💰 موجودی: <b>${b}</b> تومان`,
    my_subs: "🎫 اشتراک‌های من", no_subs: "اشتراک فعالی ندارید.",
    sub_until: d => `تا: ${d}`, sub_never: "بدون محدودیت زمانی",
    not_enough: "💸 موجودی کیف پول کافی نیست.",
    charge_hint: "برای شارژ کیف پول با پشتیبانی در تماس باشید.",
    charge_wallet: "💳 شارژ کیف پول", charge_amount_prompt: "💳 مبلغ شارژ را بفرستید (حداقل ۱۰۰ تومان):",
    charge_card: "🏦 شماره کارت:", charge_send_receipt: "📤 ارسال رسید پرداخت",
    charge_receipt_prompt: "📤 عکس رسید پرداخت را بفرستید (یا رسید را همینجا آپلود کنید):",
    charge_no_card: "⚠️ شماره کارت توسط ادمین تنظیم نشده است — با پشتیبانی تماس بگیرید.",
    charge_pending_sent: "✅ رسید شما ارسال شد و در انتظار تأیید ادمین است. بعد از تأیید، موجودی کیف پول‌تان شارژ می‌شود.",
    charge_custom: "✏️ مبلغ دلخواه", charge_go_receipt: "📤 ارسال رسید به ادمین", charge_waiting: "⏳ منتظر ارسال رسید...",
    charge_min: "❌ حداقل مبلغ شارژ ۱۰۰ تومان است.",
    charge_bad_amount: "❌ مبلغ معتبر نیست. یک عدد بفرستید.",
    charge_rejected_user: "❌ رسید شما توسط ادمین رد شد. برای شارژ دوباره تلاش کنید.",
    charge_approved_user: "✅ شارژ شما تأیید شد و به کیف پول‌تان اضافه شد!",
    bought_app: (a, pr) => `✅ کلید اشتراک «<b>${a}</b>» به قیمت ${pr} تومان خریداری و فعال شد!`,
    bought_all: pr => `✅ کلید اشتراک کامل (همه اپ‌ها) به قیمت ${pr} تومان خریداری و فعال شد!`,
    price_label: pr => `قیمت: ${pr} تومان`, duration_label: "مدت: نامحدود",
    already_owned: "✅ این اپ قبلاً برای شما فعال است.", already_all: "✅ اشتراک کامل شما فعال است.",
    bot_off: "🔴 ربات موقتاً خاموش است. لطفاً بعداً مراجعه کنید.",
    cancel_hint: "برای لغو، 🏠 منوی اصلی را بزنید.",
    admin_panel: "🛠 پنل مدیریت", admin_only: "⛔ فقط مدیر ربات",
  },
  en: {
    cat_vpn: "📱 VPN Apps", cat_tv: "📺 TV & Media", cat_tools: "🤖 Bots & Tools", cat_other: "🌐 Sites & Others",
    ask_phone: "📱 To continue and activate your account, please send your phone number using the button below:",
    send_phone: "📱 Send my phone number", skip: "⏭ Skip",
    phone_ok: p => `✅ Your number was verified:\n<code>${p}</code>`,
    phone_skipped: "⏭ Phone step skipped.",
    survey_q1: "📊 A short survey (2 questions)\n\n❓ What are you most interested in?",
    q1_opts: [["vpn","📱 VPN apps & filters"],["tv","📺 TV, movies & series"],["bot","🤖 Telegram bots"],["other","🧩 Other"]],
    survey_q2: "❓ How did you find this bot?",
    q2_opts: [["friend","👥 Recommended by a friend"],["search","🔍 Searched in Telegram"],["channel","📢 Channel or group"],["other","🧩 Other"]],
    thanks: "🎉 Thanks for participating! Your survey was recorded.",
    home_title: "🏠 <b>sasa200000 App Repository</b>",
    home_sub: "All GitHub apps and download files are here 👇\nPick a category:",
    total: (n, x) => `📊 Total: ${n} projects — ${x} with download files`,
    all_apps: "📋 All Apps", refresh: "🔄 Refresh list",
    menu: "🏠 Menu", search: "🔍 Search", lang_change: "🌍 Change language", main_menu: "🏠 Main Menu",
    pick: "Pick one 👇", count: n => `Count: ${n}`, notfound: "Nothing found 😕",
    results: q => `🔍 Search results for "${q}"`,
    back_app: "⬅️ Back to app",
    no_release: "This project has no download files (releases).",
    github_btn: "🐙 View on GitHub", website_btn: "🌐 Project website",
    version: "🏷️ Version", private: " 🔒 Private",
    search_prompt: "🔍 Type the app name to search:",
    need_steps: "⚠️ Please complete the language, phone and survey steps first 👇",
    use_button: "Please use the buttons below 👇",
    lang_ok: name => `✅ Your language was set: <b>${name}</b>`,
    premium_badge: " Premium 👑", free_badge: " Free 🆓",
    premium_locked: "🔒 This app is premium",
    premium_locked_hint: "Buy or enter a subscription key to download 👇",
    buy_key: "🔑 Buy subscription key", buy_all_key: "🌟 All-apps key (full access)",
    enter_key: "🎫 Enter a subscription key", enter_key_prompt: "🎫 Send your subscription key:",
    key_invalid: "❌ Invalid key.", key_wrong_app: "❌ This key is not for this app.",
    key_used: "❌ This key was already used.", key_disabled_msg: "❌ This key is disabled.",
    key_expired_msg: "❌ This key has expired.",
    key_ok_app: (a, d) => `✅ Subscription for "<b>${a}</b>" activated!${d ? ` until ${d}` : ""}\nYou can download now 👇`,
    key_ok_all: d => `✅ Full subscription (all apps) activated!${d ? ` until ${d}` : ""}\nAll apps are now unlocked 👇`,
    wallet: "👛 Wallet", balance: b => `💰 Balance: <b>${b}</b> Toman`,
    my_subs: "🎫 My subscriptions", no_subs: "You have no active subscription.",
    sub_until: d => `Until: ${d}`, sub_never: "No expiry",
    not_enough: "💸 Insufficient wallet balance.",
    charge_hint: "Contact support to top up your wallet.",
    charge_wallet: "💳 Top up wallet", charge_amount_prompt: "💳 Send the amount to top up (minimum 100 Toman):",
    charge_card: "🏦 Card number:", charge_send_receipt: "📤 Send payment receipt",
    charge_receipt_prompt: "📤 Send a photo of your payment receipt:",
    charge_no_card: "⚠️ No card number is set by the admin yet — contact support.",
    charge_pending_sent: "✅ Your receipt was sent and is awaiting admin approval. Your wallet will be topped up after approval.",
    charge_custom: "✏️ Custom amount", charge_go_receipt: "📤 Send receipt to admin", charge_waiting: "⏳ Waiting for your receipt...",
    charge_min: "❌ Minimum top-up is 100 Toman.",
    charge_bad_amount: "❌ Invalid amount. Send a number.",
    charge_rejected_user: "❌ Your receipt was rejected by the admin. Please try again.",
    charge_approved_user: "✅ Your top-up was approved and added to your wallet!",
    bought_app: (a, pr) => `✅ Subscription key for "<b>${a}</b>" bought for ${pr} Toman and activated!`,
    bought_all: pr => `✅ Full subscription key (all apps) bought for ${pr} Toman and activated!`,
    price_label: pr => `Price: ${pr} Toman`, duration_label: "Duration: unlimited",
    already_owned: "✅ This app is already active for you.", already_all: "✅ Your full subscription is active.",
    bot_off: "🔴 The bot is temporarily off. Please come back later.",
    cancel_hint: "Tap 🏠 Main Menu to cancel.",
    admin_panel: "🛠 Admin Panel", admin_only: "⛔ Admin only",
  },
  ar: {
    cat_vpn: "📱 تطبيقات VPN", cat_tv: "📺 التلفاز والوسائط", cat_tools: "🤖 البوتات والأدوات", cat_other: "🌐 المواقع وأخرى",
    ask_phone: "📱 للمتابعة وتفعيل حسابك، يرجى إرسال رقم هاتفك باستخدام الزر أدناه:",
    send_phone: "📱 إرسال رقم هاتفي", skip: "⏭ تخطي",
    phone_ok: p => `✅ تم تأكيد رقمك:\n<code>${p}</code>`,
    phone_skipped: "⏭ تم تخطي خطوة الرقم.",
    survey_q1: "📊 استطلاع قصير (سؤالان)\n\n❓ ما الذي يهمك أكثر؟",
    q1_opts: [["vpn","📱 تطبيقات VPN"],["tv","📺 التلفاز والأفلام والمسلسلات"],["bot","🤖 بوتات تلغرام"],["other","🧩 أخرى"]],
    survey_q2: "❓ كيف وجدت هذا البوت؟",
    q2_opts: [["friend","👥 أوصاني به صديق"],["search","🔍 بحثت في تلغرام"],["channel","📢 قناة أو مجموعة"],["other","🧩 أخرى"]],
    thanks: "🎉 شكرًا لمشاركتك! تم تسجيل الاستطلاع.",
    home_title: "🏠 <b>مستودع تطبيقات sasa200000</b>",
    home_sub: "كل تطبيقات وملفات GitHub هنا 👇\nاختر فئة:",
    total: (n, x) => `📊 المجموع: ${n} مشروع — ${x} لديه ملفات تنزيل`,
    all_apps: "📋 كل التطبيقات", refresh: "🔄 تحديث القائمة",
    menu: "🏠 القائمة", search: "🔍 بحث", lang_change: "🌍 تغيير اللغة", main_menu: "🏠 القائمة الرئيسية",
    pick: "اختر واحدًا 👇", count: n => `العدد: ${n}`, notfound: "لم يتم العثور على شيء 😕",
    results: q => `🔍 نتائج البحث عن «${q}»`,
    back_app: "⬅️ العودة إلى التطبيق",
    no_release: "ليس لهذا المشروع ملفات تنزيل (إصدارات).",
    github_btn: "🐙 عرض على GitHub", website_btn: "🌐 موقع المشروع",
    version: "🏷️ الإصدار", private: " 🔒 خاص",
    search_prompt: "🔍 اكتب اسم التطبيق للبحث:",
    need_steps: "⚠️ يرجى إتمام خطوات اللغة والرقم والاستطلاع أولًا 👇",
    use_button: "يرجى استخدام الأزرار أدناه 👇",
    lang_ok: name => `✅ تم تعيين لغتك: <b>${name}</b>`,
    premium_badge: " مميز 👑", free_badge: " مجاني 🆓",
    premium_locked: "🔒 هذا التطبيق مميز",
    premium_locked_hint: "اشترِ أو أدخل مفتاح اشتراك للتنزيل 👇",
    buy_key: "🔑 شراء مفتاح اشتراك", buy_all_key: "🌟 مفتاح كل التطبيقات (وصول كامل)",
    enter_key: "🎫 إدخال مفتاح اشتراك", enter_key_prompt: "🎫 أرسل مفتاح الاشتراك:",
    key_invalid: "❌ المفتاح غير صالح.", key_wrong_app: "❌ هذا المفتاح ليس لهذا التطبيق.",
    key_used: "❌ تم استخدام هذا المفتاح من قبل.", key_disabled_msg: "❌ هذا المفتاح معطل.",
    key_expired_msg: "❌ انتهت صلاحية هذا المفتاح.",
    key_ok_app: (a, d) => `✅ تم تفعيل اشتراك «<b>${a}</b>»!${d ? ` حتى ${d}` : ""}\nيمكنك التنزيل الآن 👇`,
    key_ok_all: d => `✅ تم تفعيل الاشتراك الكامل (كل التطبيقات)!${d ? ` حتى ${d}` : ""}\nكل التطبيقات مفتوحة الآن 👇`,
    wallet: "👛 المحفظة", balance: b => `💰 الرصيد: <b>${b}</b> تومان`,
    my_subs: "🎫 اشتراكاتي", no_subs: "ليس لديك اشتراك نشط.",
    sub_until: d => `حتى: ${d}`, sub_never: "بدون تاريخ انتهاء",
    not_enough: "💸 رصيد المحفظة غير كافٍ.",
    charge_hint: "تواصل مع الدعم لشحن محفظتك.",
    charge_wallet: "💳 شحن المحفظة", charge_amount_prompt: "💳 أرسل مبلغ الشحن (الحد الأدنى 100 تومان):",
    charge_card: "🏦 رقم البطاقة:", charge_send_receipt: "📤 إرسال إيصال الدفع",
    charge_receipt_prompt: "📤 أرسل صورة إيصال الدفع:",
    charge_no_card: "⚠️ لم يتم تعيين رقم بطاقة من قبل المسؤول بعد — تواصل مع الدعم.",
    charge_pending_sent: "✅ تم إرسال إيصالك وهو بانتظار موافقة المسؤول. سيتم شحن محفظتك بعد الموافقة.",
    charge_custom: "✏️ مبلغ مخصص", charge_go_receipt: "📤 إرسال الإيصال إلى المسؤول", charge_waiting: "⏳ بانتظار الإيصال...",
    charge_min: "❌ الحد الأدنى للشحن 100 تومان.",
    charge_bad_amount: "❌ مبلغ غير صالح. أرسل رقمًا.",
    charge_rejected_user: "❌ تم رفض إيصالك من قبل المسؤول. حاول مرة أخرى.",
    charge_approved_user: "✅ تمت الموافقة على شحنك وتمت إضافته إلى محفظتك!",
    bought_app: (a, pr) => `✅ تم شراء مفتاح اشتراك «<b>${a}</b>» بمبلغ ${pr} تومان وتفعيله!`,
    bought_all: pr => `✅ تم شراء مفتاح الاشتراك الكامل بمبلغ ${pr} تومان وتفعيله!`,
    price_label: pr => `السعر: ${pr} تومان`, duration_label: "المدة: غير محدودة",
    already_owned: "✅ هذا التطبيق مفعّل لديك بالفعل.", already_all: "✅ اشتراكك الكامل نشط.",
    bot_off: "🔴 البوت متوقف مؤقتًا. عُد لاحقًا.",
    cancel_hint: "اضغط 🏠 القائمة الرئيسية للإلغاء.",
    admin_panel: "🛠 لوحة التحكم", admin_only: "⛔ للمسؤول فقط",
  },
  tr: {
    cat_vpn: "📱 VPN Uygulamaları", cat_tv: "📺 TV ve Medya", cat_tools: "🤖 Botlar ve Araçlar", cat_other: "🌐 Siteler ve Diğer",
    ask_phone: "📱 Devam etmek ve hesabınızı etkinleştirmek için lütfen telefon numaranızı aşağıdaki düğmeyle gönderin:",
    send_phone: "📱 Telefon numaramı gönder", skip: "⏭ Atla",
    phone_ok: p => `✅ Numaranız doğrulandı:\n<code>${p}</code>`,
    phone_skipped: "⏭ Telefon adımı atlandı.",
    survey_q1: "📊 Kısa bir anket (2 soru)\n\n❓ En çok neyle ilgileniyorsunuz?",
    q1_opts: [["vpn","📱 VPN uygulamaları"],["tv","📺 TV, film ve diziler"],["bot","🤖 Telegram botları"],["other","🧩 Diğer"]],
    survey_q2: "❓ Bu botu nereden buldunuz?",
    q2_opts: [["friend","👥 Bir arkadaş önerdi"],["search","🔍 Telegram'da aradım"],["channel","📢 Kanal veya grup"],["other","🧩 Diğer"]],
    thanks: "🎉 Katıldığınız için teşekkürler! Anketiniz kaydedildi.",
    home_title: "🏠 <b>sasa200000 Uygulama Deposu</b>",
    home_sub: "Tüm GitHub uygulamaları ve indirme dosyaları burada 👇\nBir kategori seçin:",
    total: (n, x) => `📊 Toplam: ${n} proje — ${x} tanesinde indirme dosyası var`,
    all_apps: "📋 Tüm Uygulamalar", refresh: "🔄 Listeyi yenile",
    menu: "🏠 Menü", search: "🔍 Ara", lang_change: "🌍 Dili değiştir", main_menu: "🏠 Ana Menü",
    pick: "Birini seçin 👇", count: n => `Sayı: ${n}`, notfound: "Bir şey bulunamadı 😕",
    results: q => `🔍 "${q}" için arama sonuçları`,
    back_app: "⬅️ Uygulamaya dön",
    no_release: "Bu projede indirme dosyası (sürüm) yok.",
    github_btn: "🐙 GitHub'da görüntüle", website_btn: "🌐 Proje web sitesi",
    version: "🏷️ Sürüm", private: " 🔒 Özel",
    search_prompt: "🔍 Aramak için uygulama adını yazın:",
    need_steps: "⚠️ Lütfen önce dil, telefon ve anket adımlarını tamamlayın 👇",
    use_button: "Lütfen aşağıdaki düğmeleri kullanın 👇",
    lang_ok: name => `✅ Diliniz ayarlandı: <b>${name}</b>`,
    premium_badge: " Premium 👑", free_badge: " Ücretsiz 🆓",
    premium_locked: "🔒 Bu uygulama premium",
    premium_locked_hint: "İndirmek için bir abonelik anahtarı alın veya girin 👇",
    buy_key: "🔑 Abonelik anahtarı al", buy_all_key: "🌟 Tüm uygulamalar anahtarı (tam erişim)",
    enter_key: "🎫 Abonelik anahtarı gir", enter_key_prompt: "🎫 Abonelik anahtarınızı gönderin:",
    key_invalid: "❌ Geçersiz anahtar.", key_wrong_app: "❌ Bu anahtar bu uygulama için değil.",
    key_used: "❌ Bu anahtar zaten kullanıldı.", key_disabled_msg: "❌ Bu anahtar devre dışı.",
    key_expired_msg: "❌ Bu anahtarın süresi doldu.",
    key_ok_app: (a, d) => `✅ "<b>${a}</b>" aboneliği etkinleştirildi!${d ? ` ${d} tarihine kadar` : ""}\nŞimdi indirebilirsiniz 👇`,
    key_ok_all: d => `✅ Tam abonelik (tüm uygulamalar) etkinleştirildi!${d ? ` ${d} tarihine kadar` : ""}\nTüm uygulamalar artık açık 👇`,
    wallet: "👛 Cüzdan", balance: b => `💰 Bakiye: <b>${b}</b> Toman`,
    my_subs: "🎫 Aboneliklerim", no_subs: "Aktif aboneliğiniz yok.",
    sub_until: d => `Bitiş: ${d}`, sub_never: "Süresiz",
    not_enough: "💸 Cüzdan bakiyesi yetersiz.",
    charge_hint: "Bakiye yüklemek için destekle iletişime geçin.",
    charge_wallet: "💳 Bakiye yükle", charge_amount_prompt: "💳 Yüklenecek tutarı gönderin (en az 100 Toman):",
    charge_card: "🏦 Kart numarası:", charge_send_receipt: "📤 Ödeme makbuzunu gönder",
    charge_receipt_prompt: "📤 Ödeme makbuzunuzun fotoğrafını gönderin:",
    charge_no_card: "⚠️ Yönetici henüz kart numarası belirlemedi — destekle iletişime geçin.",
    charge_pending_sent: "✅ Makbuzunuz gönderildi ve yönetici onayı bekleniyor. Onaydan sonra cüzdanınız yüklenecek.",
    charge_custom: "✏️ Özel tutar", charge_go_receipt: "📤 Makbuzu yöneticiye gönder", charge_waiting: "⏳ Makbuz bekleniyor...",
    charge_min: "❌ Minimum yükleme 100 Toman'dır.",
    charge_bad_amount: "❌ Geçersiz tutar. Bir sayı gönderin.",
    charge_rejected_user: "❌ Makbuzunuz yönetici tarafından reddedildi. Tekrar deneyin.",
    charge_approved_user: "✅ Yüklemeniz onaylandı ve cüzdanınıza eklendi!",
    bought_app: (a, pr) => `✅ "<b>${a}</b>" abonelik anahtarı ${pr} Toman'a alındı ve etkinleştirildi!`,
    bought_all: pr => `✅ Tam abonelik anahtarı ${pr} Toman'a alındı ve etkinleştirildi!`,
    price_label: pr => `Fiyat: ${pr} Toman`, duration_label: "Süre: sınırsız",
    already_owned: "✅ Bu uygulama sizin için zaten etkin.", already_all: "✅ Tam aboneliğiniz etkin.",
    bot_off: "🔴 Bot geçici olarak kapalı. Lütfen sonra tekrar gelin.",
    cancel_hint: "İptal için 🏠 Ana Menü'ye dokunun.",
    admin_panel: "🛠 Yönetim Paneli", admin_only: "⛔ Yalnızca yönetici",
  },
};
const t = (lang, key) => (L[lang] && L[lang][key]) ?? L.fa[key];
const catLabel = (lang, id) => t(lang, "cat_" + id);

let cache = { at: 0, apps: null };
let BOT_BASE = "";
const memUsers = new Map();

const esc = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const mb = n => (n / 1024 / 1024).toFixed(1) + " MB";
const dlUrl = (full, a, uid) => `${BOT_BASE}/dl?r=${encodeURIComponent(full)}&a=${a.id}&n=${encodeURIComponent(a.name)}&u=${uid || ""}`;
const btn = (text, cb) => ({ text, callback_data: cb });
const urlBtn = (text, url) => ({ text, url });

// ---------- user state (KV + memory fallback) ----------
function defaultUser(chatId) {
  return { chat_id: chatId, lang: null, phone: null, phone_skipped: false, step: "lang", survey: {}, balance: 0, subs: {}, sub_all: null, wallet_hist: [], input: null, created_at: Date.now() };
}
async function getUser(env, chatId) {
  const mem = memUsers.get(chatId) || null;
  let kvU = null;
  if (env.USERS) {
    try { kvU = await env.USERS.get("user:" + chatId, "json"); } catch (e) {}
  }
  let u;
  if (kvU && mem) {
    // whichever snapshot is newer wins (isolates don't share memory; KV is eventually consistent)
    u = (mem.updated_at || 0) > (kvU.updated_at || 0) ? mem : { ...defaultUser(chatId), ...kvU };
  } else if (kvU) {
    u = { ...defaultUser(chatId), ...kvU };
  } else {
    u = mem || defaultUser(chatId);
  }
  memUsers.set(chatId, u);
  return u;
}
async function saveUser(env, u) {
  u.updated_at = Date.now();
  memUsers.set(u.chat_id, u);
  if (env.USERS) {
    try { await env.USERS.put("user:" + u.chat_id, JSON.stringify(u)); } catch (e) { console.error("KV put failed", e); }
  }
}
const flowDone = u => u.step === "done";

// ---------- GitHub ----------
async function resolveGhToken(env) {
  try { const cfg = await getConfig(env); if (cfg.gh_token) return cfg.gh_token; } catch (e) {}
  return env.GH_TOKEN;
}
async function ghFetch(env, path) {
  const tok = await resolveGhToken(env);
  const r = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${tok}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "geitabapkbot",
    },
  });
  if (!r.ok) throw new Error(`GitHub ${r.status} ${path}`);
  return r.json();
}
function pickBestAsset(assets) {
  if (!assets || !assets.length) return null;
  const isApk = a => /\.apk$/i.test(a.name);
  const has = sub => assets.find(a => a.name.toLowerCase().includes(sub));
  // Proxy Hub ships debug+release APKs: prefer release
  let apks = assets.filter(isApk);
  const releaseApks = apks.filter(a => /release/i.test(a.name));
  if (releaseApks.length) apks = releaseApks;
  const inApks = sub => apks.find(a => a.name.toLowerCase().includes(sub));
  return inApks("arm64")
    || inApks("universal")
    || inApks("x86_64")
    || apks.find(a => !/universal/i.test(a.name))
    || apks[0]
    || assets[0];
}
async function fetchAppsLive(env) {
  const repos = await ghFetch(env, `/user/repos?per_page=100&sort=updated`);
  // Fetch the latest release of every repo IN PARALLEL (26 sequential
  // round-trips made the bot feel ~6s slow; parallel is ~1s).
  const apps = await Promise.all(repos.map(async (repo) => {
    let releases = [];
    try { releases = await ghFetch(env, `/repos/${repo.full_name}/releases?per_page=1`); } catch (e) {}
    const rel = (releases && releases[0]) || null;
    const assets = rel ? (rel.assets || [])
      .filter(a => !/SHA256SUMS|SIGNING_CERT/i.test(a.name))
      .map(a => ({ id: a.id, name: a.name, size: a.size, url: a.browser_download_url })) : [];
    return {
      name: repo.name, full: repo.full_name, private: repo.private,
      desc: repo.description || "", lang: repo.language || "",
      url: repo.html_url, homepage: repo.homepage || "",
      cat: CAT_OF[repo.name] || "other",
      icon: ICONS[repo.name] || "📦",
      // latest release ONLY, single best file ONLY
      latest: rel ? { tag: rel.tag_name, name: rel.name || rel.tag_name, url: rel.html_url, published: rel.published_at } : null,
      asset: pickBestAsset(assets),
      assetsCount: assets.length,
    };
  }));
  return apps;
}
async function getApps(env) {
  if (cache.apps && Date.now() - cache.at < CACHE_TTL_MS) return cache.apps;
  // KV cache (survives isolate recycling in front of the GitHub fetch)
  if (env.USERS) {
    try {
      const cached = await env.USERS.get("apps:latest", "json");
      if (cached && cached.apps && Date.now() - (cached.at || 0) < CACHE_TTL_MS) {
        cache = { at: cached.at, apps: cached.apps };
        return cached.apps;
      }
    } catch (e) {}
  }
  const apps = await fetchAppsLive(env);
  cache = { at: Date.now(), apps };
  if (env.USERS) {
    // fire-and-forget KV write so the response doesn't wait on it
    env.USERS.put("apps:latest", JSON.stringify({ at: cache.at, apps })).catch(() => {});
  }
  return apps;
}
async function getApp(env, full) {
  const apps = await getApps(env);
  return apps.find(a => a.full === full) || null;
}
// ---------- Telegram ----------
async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({}));
}

// ---------- keyboards ----------
function langKeyboard() {
  return { inline_keyboard: LANGS.map(l => [btn(l.label, "lang:" + l.code)]) };
}
function mainReplyKeyboard(lang, isAdmin) {
  const rows = [
    [{ text: t(lang, "menu") }, { text: t(lang, "all_apps") }],
    [{ text: t(lang, "search") }],
    [{ text: t(lang, "wallet") }, { text: t(lang, "my_subs") }],
    [{ text: t(lang, "lang_change") }],
  ];
  if (isAdmin) rows.push([{ text: t(lang, "admin_panel") }]);
  return { keyboard: rows, resize_keyboard: true };
}
function homeInline(lang, chatId) {
  const rows = [
    ...CATS.map(c => [btn(catLabel(lang, c.id), `cat:${c.id}`)]),
    [btn(t(lang, "all_apps"), "cat:all")],
    [btn(t(lang, "wallet"), "wallet"), btn(t(lang, "my_subs"), "mysubs")],
    [btn(t(lang, "lang_change"), "langmenu")],
    [btn(t(lang, "refresh"), "home")],
  ];
  if (isAdminChat(chatId)) rows.push([btn(t(lang, "admin_panel"), "adm:panel")]);
  return rows;
}
function surveyKeyboard(lang, q) {
  const opts = q === 1 ? t(lang, "q1_opts") : t(lang, "q2_opts");
  const rows = opts.map(([v, label]) => [btn(label, `sv${q}:${lang}:${v}`)]);
  rows.push([btn(t(lang, "skip"), `sv${q}:${lang}:skip`)]);
  return { inline_keyboard: rows };
}

// ---------- flow screens ----------
const LANG_SELECT_TEXT =
`🌍 <b>خوش آمدید! / Welcome!</b>

لطفاً زبان خود را انتخاب کنید 👇
Please select your language 👇
الرجاء اختيار لغتك 👇
Lütfen dilinizi seçin 👇`;

async function sendLangSelect(env, chatId, editMsgId = null) {
  if (editMsgId) {
    await tg(env, "editMessageText", { chat_id: chatId, message_id: editMsgId, text: LANG_SELECT_TEXT, parse_mode: "HTML", reply_markup: langKeyboard() });
  } else {
    await tg(env, "sendMessage", { chat_id: chatId, text: LANG_SELECT_TEXT, parse_mode: "HTML", reply_markup: langKeyboard() });
  }
}

async function sendAskPhone(env, chatId, lang) {
  await tg(env, "sendMessage", {
    chat_id: chatId,
    text: t(lang, "ask_phone"),
    parse_mode: "HTML",
    reply_markup: {
      keyboard: [
        [{ text: t(lang, "send_phone"), request_contact: true }],
        [{ text: t(lang, "skip") }],
      ],
      resize_keyboard: true,
      one_time_keyboard: true,
    },
  });
}

async function sendSurvey1(env, chatId, lang) {
  await tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "survey_q1"), parse_mode: "HTML", reply_markup: surveyKeyboard(lang, 1) });
}
async function sendSurvey2(env, chatId, lang) {
  await tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "survey_q2"), parse_mode: "HTML", reply_markup: surveyKeyboard(lang, 2) });
}

async function promptStep(env, chatId, u) {
  if (!u.lang) return sendLangSelect(env, chatId);
  if (!u.phone && !u.phone_skipped) return sendAskPhone(env, chatId, u.lang);
  if (!u.survey.q1) return sendSurvey1(env, chatId, u.lang);
  if (!u.survey.q2) return sendSurvey2(env, chatId, u.lang);
  return sendHome(env, chatId, u.lang);
}

// ---------- menu screens ----------
async function sendHome(env, chatId, lang, editMsgId = null) {
  const apps = await getApps(env);
  const withFiles = apps.filter(a => a.asset).length;
  const text = `${t(lang, "home_title")}\n\n${t(lang, "home_sub")}\n\n${t(lang, "total")(apps.length, withFiles)}`;
  if (editMsgId) {
    await tg(env, "editMessageText", { chat_id: chatId, message_id: editMsgId, text, parse_mode: "HTML", reply_markup: { inline_keyboard: homeInline(lang, chatId) } });
  } else {
    await tg(env, "sendMessage", { chat_id: chatId, text, parse_mode: "HTML", reply_markup: { inline_keyboard: homeInline(lang, chatId) } });
  }
  await tg(env, "sendMessage", { chat_id: chatId, text: "⌨️", reply_markup: mainReplyKeyboard(lang, ADMIN_IDS.has(chatId)) });
}

function appsKeyboard(lang, list, cat, page) {
  const total = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  page = Math.min(Math.max(0, page), total - 1);
  const slice = list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const rows = slice.map(a => [btn(`${a.icon} ${a.name}${isFreeApp(a.name) ? " 🆓" : " 👑"}${a.private ? " 🔒" : ""}`, `app:${a.full}`)]);
  const nav = [];
  if (page > 0) nav.push(btn("⬅️", `pg:${cat}:${page - 1}`));
  nav.push(btn(`${page + 1}/${total}`, "noop"));
  if (page < total - 1) nav.push(btn("➡️", `pg:${cat}:${page + 1}`));
  rows.push(nav, [btn(t(lang, "main_menu"), "home")]);
  return { inline_keyboard: rows };
}

async function showList(env, chatId, lang, cat, page = 0, editMsgId = null, query = null) {
  const apps = await getApps(env);
  // free app(s) first (ShadowRay Warp), then the rest in their usual order
  let list = [...apps].sort((a, b) => (isFreeApp(b.name) ? 1 : 0) - (isFreeApp(a.name) ? 1 : 0));
  let title = t(lang, "all_apps");
  if (query != null) { title = t(lang, "results")(esc(query)); list = apps.filter(a => (a.name + " " + a.desc).toLowerCase().includes(query.toLowerCase())); }
  else if (cat === "all") { title = t(lang, "all_apps"); }
  else { title = catLabel(lang, cat); list = apps.filter(a => a.cat === cat); }
  const text = list.length ? `${title}\n\n${t(lang, "count")(list.length)} — ${t(lang, "pick")}` : `${title}\n\n${t(lang, "notfound")}`;
  const kb = appsKeyboard(lang, list, query != null ? "all" : cat, page);
  if (editMsgId) await tg(env, "editMessageText", { chat_id: chatId, message_id: editMsgId, text, parse_mode: "HTML", reply_markup: kb });
  else await tg(env, "sendMessage", { chat_id: chatId, text, parse_mode: "HTML", reply_markup: kb });
}

async function showApp(env, chatId, lang, full, editMsgId = null) {
  const app = await getApp(env, full);
  if (!app) return;
  const u = await getUser(env, chatId);
  const free = isFreeApp(app.name);
  const access = hasAccess(u, app);
  let head = `${app.icon} <b>${esc(app.name)}</b>${free ? t(lang, "free_badge") : t(lang, "premium_badge")}${app.private ? t(lang, "private") : ""}\n`;
  if (app.desc) head += `${esc(app.desc)}\n`;
  head += `\n<code>${esc(app.full)}</code>`;
  if (app.lang) head += ` · ${esc(app.lang)}`;
  let rows;
  const lockRows = () => [
    [btn(t(lang, "buy_key"), `buy:${app.name}`)],
    [btn(t(lang, "buy_all_key"), "buyall")],
    [btn(t(lang, "enter_key"), `enterkey:${app.name}`)],
  ];
  if (app.asset) {
    if (app.latest) head += `\n${t(lang, "version")}: <b>${esc(app.latest.tag)}</b>`;
    if (access) {
      rows = [[urlBtn(`⬇️ ${app.asset.name} — ${mb(app.asset.size)}`, dlUrl(app.full, app.asset, chatId))]];
    } else {
      const cfg = await getConfig(env);
      head += `\n\n${t(lang, "premium_locked")}\n${t(lang, "premium_locked_hint")}\n${t(lang, "price_label")(fmtToman(priceSingle(cfg, app.name)))}`;
      rows = lockRows();
    }
  } else if (access) {
    head += `\n\n${t(lang, "no_release")}`;
    rows = [];
    if (app.homepage) rows.push([urlBtn(t(lang, "website_btn"), app.homepage)]);
    rows.push([urlBtn(t(lang, "github_btn"), app.url)]);
  } else {
    head += `\n\n${t(lang, "premium_locked")}\n${t(lang, "premium_locked_hint")}`;
    rows = lockRows();
  }
  rows.push([btn(t(lang, "main_menu"), "home")]);
  const body = { chat_id: chatId, text: head, parse_mode: "HTML", reply_markup: { inline_keyboard: rows } };
  if (editMsgId) { body.message_id = editMsgId; await tg(env, "editMessageText", body); }
  else await tg(env, "sendMessage", body);
}

// ---------- premium: config, keys, wallet, admin ----------
const KEY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
let cfgCache = { at: 0, val: null };
const isFreeApp = name => FREE_APPS.has(name);
const isAdminChat = id => ADMIN_IDS.has(Number(id));
const fmtToman = n => Math.round(Number(n) || 0).toLocaleString("en-US");
const fmtDate = ts => ts ? new Date(ts).toISOString().slice(0, 10) : "";
const normalizeCode = x => String(x || "").trim().toUpperCase().replace(/[\s-]/g, "");
function displayCode(rawNorm) { const r = normalizeCode(rawNorm); return "GTB-" + r.slice(3, 9) + "-" + r.slice(9, 15); }
function genCodeRawNorm() {
  const buf = new Uint32Array(12);
  try { crypto.getRandomValues(buf); } catch (e) { for (let i = 0; i < 12; i++) buf[i] = Math.floor(Math.random() * 4294967296); }
  let str = "GTB";
  for (let i = 0; i < 12; i++) str += KEY_ALPHABET[buf[i] % KEY_ALPHABET.length];
  return str;
}
async function getConfig(env) {
  if (cfgCache.val && Date.now() - cfgCache.at < 15000) return cfgCache.val;
  let c = null;
  if (env.USERS) { try { c = await env.USERS.get("cfg:main", "json"); } catch (e) {} }
  const cfg = { bot_on: true, prices: {}, price_all: null, card: "", gh_token: null, ...(c || {}) };
  cfgCache = { at: Date.now(), val: cfg };
  return cfg;
}
async function saveConfig(env, cfg) {
  cfgCache = { at: Date.now(), val: cfg };
  if (env.USERS) { try { await env.USERS.put("cfg:main", JSON.stringify(cfg)); } catch (e) { console.error("saveConfig", e); } }
}
const priceSingle = (cfg, appKey) => (cfg.prices && cfg.prices[appKey] != null) ? cfg.prices[appKey] : DEFAULT_PRICE_SINGLE;
const priceAll = cfg => cfg.price_all != null ? cfg.price_all : DEFAULT_PRICE_SINGLE * 2;
async function getKey(env, codeInput) {
  const raw = normalizeCode(codeInput);
  if (!env.USERS || raw.length < 10) return null;
  try { return await env.USERS.get("key:" + raw, "json"); } catch (e) { return null; }
}
async function putKey(env, k) {
  if (!env.USERS) return;
  try { await env.USERS.put("key:" + normalizeCode(k.code), JSON.stringify(k)); } catch (e) { console.error("putKey", e); }
}
async function deleteKey(env, codeInput) {
  const raw = normalizeCode(codeInput);
  if (!env.USERS) return;
  try { await env.USERS.delete("key:" + raw); } catch (e) {}
  try {
    const idx = (await env.USERS.get("keys:index", "json")) || [];
    await env.USERS.put("keys:index", JSON.stringify(idx.filter(c => normalizeCode(c) !== raw)));
  } catch (e) {}
}
async function addKeyToIndex(env, codeInput) {
  const raw = normalizeCode(codeInput);
  if (!env.USERS) return;
  try {
    const idx = (await env.USERS.get("keys:index", "json")) || [];
    if (!idx.includes(raw)) { idx.push(raw); await env.USERS.put("keys:index", JSON.stringify(idx)); }
  } catch (e) { console.error("keyIndex", e); }
}
async function listKeys(env) {
  if (!env.USERS) return [];
  let idx = [];
  try { idx = (await env.USERS.get("keys:index", "json")) || []; } catch (e) {}
  const keys = await Promise.all(idx.map(c => getKey(env, c).catch(() => null)));
  return keys.filter(Boolean).sort((x, y) => (y.created_at || 0) - (x.created_at || 0));
}
function isActiveGrant(g) { return !!g && (!g.until || g.until > Date.now()); }
function hasAccess(u, app) {
  if (!app) return false;
  if (isFreeApp(app.name)) return true;
  if (isAdminChat(u.chat_id)) return true;
  if (isActiveGrant(u.sub_all)) return true;
  if (isActiveGrant(u.subs && u.subs[app.name])) return true;
  return false;
}
async function loadUserRaw(env, chatId) {
  let u = null;
  if (env.USERS) { try { u = await env.USERS.get("user:" + chatId, "json"); } catch (e) {} }
  return u ? { ...defaultUser(chatId), ...u } : defaultUser(chatId);
}
function grantFromKey(u, k) {
  const until = k.days > 0 ? Date.now() + k.days * 86400000 : null;
  if (k.scope === "all") u.sub_all = { until, key: k.code };
  else { u.subs = u.subs || {}; u.subs[k.app] = { until, key: k.code }; }
}
function ownsForever(u, scope, appKey) {
  if (scope === "all") return !!(u.sub_all && !u.sub_all.until);
  const g = u.subs && u.subs[appKey];
  return !!(g && !g.until);
}
async function sendOrEdit(env, chatId, text, rows, editMsgId) {
  const body = { chat_id: chatId, text, parse_mode: "HTML", reply_markup: { inline_keyboard: rows } };
  if (editMsgId) { body.message_id = editMsgId; await tg(env, "editMessageText", body); }
  else await tg(env, "sendMessage", body);
}
async function showWallet(env, chatId, lang, editMsgId = null, u = null) {
  u = u || await getUser(env, chatId);
  const text = `${t(lang, "wallet")}\n\n${t(lang, "balance")(fmtToman(u.balance || 0))}\n\n${t(lang, "charge_hint")}`;
  await sendOrEdit(env, chatId, text, [
    [btn(t(lang, "charge_wallet"), "charge")],
    [btn(t(lang, "my_subs"), "mysubs")],
    [btn(t(lang, "enter_key"), "enterkey")],
    [btn(t(lang, "main_menu"), "home")],
  ], editMsgId);
}
async function showMySubs(env, chatId, lang, editMsgId = null, u = null) {
  u = u || await getUser(env, chatId);
  const lines = [];
  if (isActiveGrant(u.sub_all)) lines.push(`🌟 ${esc(t(lang, "all_apps"))} — ${u.sub_all.until ? t(lang, "sub_until")(fmtDate(u.sub_all.until)) : t(lang, "sub_never")}`);
  for (const [appKey, g] of Object.entries(u.subs || {})) {
    if (isActiveGrant(g)) lines.push(`🎫 <b>${esc(appKey)}</b> — ${g.until ? t(lang, "sub_until")(fmtDate(g.until)) : t(lang, "sub_never")}`);
    else lines.push(`⌛ <b>${esc(appKey)}</b> — ${t(lang, "key_expired_msg")}`);
  }
  const text = `${t(lang, "my_subs")}\n\n${lines.length ? lines.join("\n") : t(lang, "no_subs")}`;
  await sendOrEdit(env, chatId, text, [
    [btn(t(lang, "wallet"), "wallet")],
    [btn(t(lang, "enter_key"), "enterkey")],
    [btn(t(lang, "main_menu"), "home")],
  ], editMsgId);
}
async function showBuyScreen(env, chatId, lang, scope, appKey, editMsgId, u) {
  const cfg = await getConfig(env);
  const apps = await getApps(env).catch(() => []);
  const app = appKey ? apps.find(a => a.name === appKey) : null;
  const price = scope === "all" ? priceAll(cfg) : priceSingle(cfg, appKey);
  const title = scope === "all" ? `🌟 ${esc(t(lang, "buy_all_key"))}` : `${app ? app.icon + " " : ""}<b>${esc(appKey)}</b> 👑`;
  const text = `🔑 ${title}\n\n${t(lang, "price_label")(fmtToman(price))}\n${t(lang, "duration_label")}\n${t(lang, "balance")(fmtToman(u.balance || 0))}`;
  const rows = [
    [btn(`✅ ${t(lang, "buy_key")}`, scope === "all" ? "buyallconfirm" : `buyconfirm:${appKey}`)],
    [btn(t(lang, "wallet"), "wallet")],
    [btn(t(lang, "enter_key"), scope === "all" ? "enterkey" : `enterkey:${appKey}`)],
  ];
  if (app) rows.push([btn(t(lang, "back_app"), `app:${app.full}`)]);
  rows.push([btn(t(lang, "main_menu"), "home")]);
  await sendOrEdit(env, chatId, text, rows, editMsgId);
}
async function doPurchase(env, chatId, lang, scope, appKey, editMsgId, u) {
  const cfg = await getConfig(env);
  const price = scope === "all" ? priceAll(cfg) : priceSingle(cfg, appKey);
  if (ownsForever(u, scope, appKey) || (scope !== "all" && isActiveGrant(u.sub_all))) {
    return sendOrEdit(env, chatId, scope === "all" ? t(lang, "already_all") : t(lang, "already_owned"), [[btn(t(lang, "main_menu"), "home")]], editMsgId);
  }
  if ((u.balance || 0) < price) {
    const text = `${t(lang, "not_enough")}\n\n${t(lang, "balance")(fmtToman(u.balance || 0))}\n${t(lang, "price_label")(fmtToman(price))}\n\n${t(lang, "charge_hint")}`;
    return sendOrEdit(env, chatId, text, [[btn(t(lang, "wallet"), "wallet")], [btn(t(lang, "main_menu"), "home")]], editMsgId);
  }
  const k = { code: displayCode(genCodeRawNorm()), scope, app: scope === "all" ? null : appKey, days: 0, price, status: "used", disabled: false, used_by: chatId, used_at: Date.now(), created_at: Date.now(), created_by: chatId };
  await putKey(env, k);
  await addKeyToIndex(env, k.code);
  u.balance = (u.balance || 0) - price;
  u.wallet_hist = [...(u.wallet_hist || []), { delta: -price, reason: scope === "all" ? "buy_all" : "buy:" + appKey, at: Date.now() }].slice(-20);
  grantFromKey(u, k);
  await saveUser(env, u);
  const rows = [];
  if (scope !== "all") {
    const apps = await getApps(env).catch(() => []);
    const app = apps.find(a => a.name === appKey);
    if (app && app.asset) rows.push([urlBtn(`⬇️ ${app.asset.name} — ${mb(app.asset.size)}`, dlUrl(app.full, app.asset, chatId))]);
  }
  rows.push([btn(t(lang, "main_menu"), "home")]);
  return sendOrEdit(env, chatId, scope === "all" ? t(lang, "bought_all")(fmtToman(price)) : t(lang, "bought_app")(esc(appKey), fmtToman(price)), rows, editMsgId);
}
async function handleUserPremiumCallback(env, chatId, mid, data, u, lang, cbId) {
  await tg(env, "answerCallbackQuery", { callback_query_id: cbId });
  if (data === "wallet") return showWallet(env, chatId, lang, mid, u);
  if (data === "mysubs") return showMySubs(env, chatId, lang, mid, u);
  if (data === "enterkey" || data.startsWith("enterkey:")) {
    u.input = { kind: "enter_key", app: data.startsWith("enterkey:") ? data.slice(9) : null };
    await saveUser(env, u);
    return sendOrEdit(env, chatId, `${t(lang, "enter_key_prompt")}\n\n${t(lang, "cancel_hint")}`, [[btn(t(lang, "main_menu"), "home")]], mid);
  }
  if (data === "buyall") return showBuyScreen(env, chatId, lang, "all", null, mid, u);
  if (data === "buyallconfirm") return doPurchase(env, chatId, lang, "all", null, mid, u);
  if (data === "charge") return showChargeScreen(env, chatId, lang, mid, u);
  if (data === "chcustom") return showChargeCustomPrompt(env, chatId, lang, mid, u);
  if (data.startsWith("chamt:")) {
    const amt = parseInt(data.slice(6), 10);
    if (!amt || amt < 100) {
      await tg(env, "answerCallbackQuery", { callback_query_id: cbId, text: t(lang, "charge_min"), show_alert: true });
      return showChargeAmountScreen(env, chatId, lang, mid, u);
    }
    return showChargeReceiptScreen(env, chatId, lang, amt, mid, u);
  }
  if (data === "chgoreceipt" || data.startsWith("chgoreceipt:")) {
    const amtFromBtn = parseInt((data.split(":")[1] || ""), 10);
    const amt = amtFromBtn >= 100 ? amtFromBtn : (u.input?.kind === "charge_receipt" ? u.input.amount : null);
    if (!amt) return showChargeAmountScreen(env, chatId, lang, mid, u);
    u.input = { kind: "charge_receipt", amount: amt };
    await saveUser(env, u);
    return sendOrEdit(env, chatId, `📤 ${t(lang, "charge_receipt_prompt")}\n\n${t(lang, "charge_waiting")}`, [[btn(t(lang, "main_menu"), "home")]], mid);
  }
  if (data.startsWith("buy:")) return showBuyScreen(env, chatId, lang, "app", data.slice(4), mid, u);
  if (data.startsWith("buyconfirm:")) return doPurchase(env, chatId, lang, "app", data.slice(11), mid, u);
}

async function showChargeAmountScreen(env, chatId, lang, editMsgId, u) {
  const cfg = await getConfig(env);
  const card = (cfg.card || "").trim();
  u.input = { kind: "charge_amount" };
  await saveUser(env, u);
  const amounts = [100, 500, 1000, 5000, 10000, 50000, 100000];
  const rows = [];
  for (let i = 0; i < amounts.length; i += 3) {
    rows.push(amounts.slice(i, i + 3).map(a => btn(`${fmtToman(a)}`, `chamt:${a}`)));
  }
  rows.push([btn(t(lang, "charge_custom"), "chcustom")]);
  rows.push([btn(t(lang, "main_menu"), "home")]);
  const text = `💳 ${t(lang, "charge_wallet")}\n\n${t(lang, "charge_amount_prompt")}`
    + (card ? `\n\n${t(lang, "charge_card")}\n<code>${esc(card)}</code>` : `\n\n${t(lang, "charge_no_card")}`);
  await sendOrEdit(env, chatId, text, rows, editMsgId);
}
async function showChargeCustomPrompt(env, chatId, lang, editMsgId, u) {
  const cfg = await getConfig(env);
  const card = (cfg.card || "").trim();
  u.input = { kind: "charge_amount" };
  await saveUser(env, u);
  const text = `💳 ${t(lang, "charge_custom")}\n\n${t(lang, "charge_amount_prompt")}`
    + (card ? `\n\n${t(lang, "charge_card")}\n<code>${esc(card)}</code>` : `\n\n${t(lang, "charge_no_card")}`);
  await sendOrEdit(env, chatId, text, [
    [btn(t(lang, "charge_custom"), "noop")],
    [btn(t(lang, "main_menu"), "home")],
  ], editMsgId);
}
async function showChargeReceiptScreen(env, chatId, lang, amount, editMsgId, u) {
  u.input = { kind: "charge_receipt", amount };
  await saveUser(env, u);
  const cfg = await getConfig(env);
  const card = (cfg.card || "").trim();
  const text = `💳 ${t(lang, "charge_wallet")} — <b>${fmtToman(amount)}</b> تومان\n\n${card ? `${t(lang, "charge_card")} <code>${esc(card)}</code>\n\n` : ""}${t(lang, "charge_receipt_prompt")}\n\n${t(lang, "charge_waiting")}`;
  await sendOrEdit(env, chatId, text, [
    [btn(t(lang, "charge_go_receipt"), `chgoreceipt:${amount}`)],
    [btn(t(lang, "main_menu"), "home")],
  ], editMsgId);
}
async function showChargeScreen(env, chatId, lang, editMsgId, u) {
  return showChargeAmountScreen(env, chatId, lang, editMsgId, u);
}
async function forwardReceiptToAdmins(env, u, amount, photo, msgId) {
  const cfg = await getConfig(env);
  const reqId = "chg_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
  const req = { id: reqId, user_id: u.chat_id, amount, status: "pending", created_at: Date.now(), message_id: msgId || null };
  if (env.USERS) { try { await env.USERS.put("req:" + reqId, JSON.stringify(req)); } catch (e) {} }
  const rows = [[btn("✅ تأیید و شارژ", `chga:${reqId}`), btn("❌ رد کردن", `chgr:${reqId}`)]];
  const caption = `💳 <b>درخواست شارژ کیف پول</b>\n\n👤 <code>${u.chat_id}</code>\n💰 مبلغ: <b>${fmtToman(amount)}</b> تومان\n🆔 ${reqId}`;
  for (const aid of ADMIN_IDS) {
    try {
      let res;
      if (photo) {
        res = await tg(env, "sendPhoto", { chat_id: aid, photo, caption, parse_mode: "HTML", reply_markup: { inline_keyboard: rows } });
      } else {
        res = await tg(env, "sendMessage", { chat_id: aid, text: caption + "\n\n📎 رسید تصویری ندارد", parse_mode: "HTML", reply_markup: { inline_keyboard: rows } });
      }
      req.admin_msg_id = req.admin_msg_id || {};
      req.admin_msg_id[aid] = res?.result?.message_id || null;
    } catch (e) { console.error("forwardReceipt", e); }
  }
  if (env.USERS) { try { await env.USERS.put("req:" + reqId, JSON.stringify(req)); } catch (e) {} }
  return req;
}
async function resolveChargeRequest(env, reqId, approve) {
  let req = null;
  if (env.USERS) { try { req = await env.USERS.get("req:" + reqId, "json"); } catch (e) {} }
  if (!req || req.status !== "pending") return { ok: false, why: "notfound" };
  const target = await loadUserRaw(env, req.user_id);
  const tlang = target.lang || "fa";
  if (approve) {
    target.balance = (target.balance || 0) + req.amount;
    target.wallet_hist = [...(target.wallet_hist || []), { delta: req.amount, reason: "charge_receipt", at: Date.now() }].slice(-20);
    await saveUser(env, target);
    req.status = "approved"; req.resolved_at = Date.now(); req.resolved_by = "admin";
    if (env.USERS) { try { await env.USERS.put("req:" + reqId, JSON.stringify(req)); } catch (e) {} }
    await tg(env, "sendMessage", { chat_id: req.user_id, text: `${t(tlang, "charge_approved_user")}\n\n${t(tlang, "balance")(fmtToman(target.balance))}` });
    return { ok: true, req, balance: target.balance };
  }
  req.status = "rejected"; req.resolved_at = Date.now(); req.resolved_by = "admin";
  if (env.USERS) { try { await env.USERS.put("req:" + reqId, JSON.stringify(req)); } catch (e) {} }
  await tg(env, "sendMessage", { chat_id: req.user_id, text: t(tlang, "charge_rejected_user") });
  return { ok: true, req };
}

// ----- admin panel (Persian UI, owner only) -----
const A = {
  panel: "🛠 <b>پنل مدیریت</b>", keys: "🔑 کلیدهای اشتراک", prices: "💲 قیمت‌ها",
  toggle: "🤖 روشن / خاموش کردن ربات", users: "👥 کاربران", charge: "💳 شارژ کیف پول کاربر",
  gh: "🐙 ورود به گیت‌هاب",
  back: "🔙 برگشت", home: "🏠 منوی اصلی",
};
async function showAdminPanel(env, chatId, editMsgId = null) {
  const cfg = await getConfig(env);
  const keys = await listKeys(env).catch(() => []);
  let users = 0;
  if (env.USERS) { try { const l = await env.USERS.list({ prefix: "user:", limit: 1000 }); users = (l.keys || []).length; } catch (e) {} }
  const unused = keys.filter(k => k.status === "unused" && !k.disabled).length;
  const used = keys.filter(k => k.status === "used").length;
  const text = `${A.panel}\n\n🤖 وضعیت ربات: <b>${cfg.bot_on ? "🟢 روشن" : "🔴 خاموش"}</b>\n👥 کاربران: ${users}\n🔑 کلیدها: کل ${keys.length} | استفاده‌نشده ${unused} | استفاده‌شده ${used}\n🌟 قیمت کل اپ‌ها: ${fmtToman(priceAll(cfg))} تومان`;
  await sendOrEdit(env, chatId, text, [
    [btn(A.keys, "adm:keys:0")],
    [btn(A.prices, "adm:prices")],
    [btn(A.gh, "adm:gh")],
    [btn(`🏦 کارت: ${cfg.card ? esc(cfg.card) : "تنظیم نشده"}`, "adm:card")],
    [btn(`${A.toggle} (${cfg.bot_on ? "🟢 روشن" : "🔴 خاموش"})`, "adm:togglebot")],
    [btn(A.users, "adm:users")],
    [btn(A.charge, "adm:charge")],
    [btn(A.home, "home")],
  ], editMsgId);
}
async function ghAccountInfo(env) {
  try {
    const tok = await resolveGhToken(env);
    const r = await fetch("https://api.github.com/user", {
      headers: { Authorization: `Bearer ${tok}`, Accept: "application/vnd.github+json", "User-Agent": "geitabapkbot" },
    });
    if (!r.ok) return null;
    const j = await r.json();
    return {
      login: j.login, name: j.name, html_url: j.html_url,
      public_repos: j.public_repos || 0, total_private: j.total_private_repositories || 0,
      scopes: r.headers.get("x-oauth-scopes") || "",
      rate_left: r.headers.get("x-ratelimit-remaining") || "",
      expiry: r.headers.get("x-access-token-expiry") || "",
    };
  } catch (e) { return null; }
}
async function showAdminGitHub(env, chatId, editMsgId = null, note = "") {
  const info = await ghAccountInfo(env);
  const cfgNow = await getConfig(env);
  const tokNow = cfgNow.gh_token || env.GH_TOKEN || "";
  const tokSrc = cfgNow.gh_token ? "ذخیره‌شده در ربات 🔐" : "سیکرت ورکر";
  const tokMasked = tokNow ? tokNow.slice(0, 4) + "•••" + tokNow.slice(-4) : "—";
  const login = (info && info.login) || "sasa200000";
  const prof = (info && info.html_url) || `https://github.com/${login}`;
  const lines = [`🐙 <b>گیت‌هاب</b>`];
  if (note) lines.push("", esc(note));
  if (info) {
    lines.push(
      `👤 ${esc(info.name || info.login)} (<code>@${esc(info.login)}</code>)`,
      `📦 مجموع ریپوها: ${(info.public_repos || 0) + (info.total_private || 0)} (عمومی ${info.public_repos} | خصوصی ${info.total_private})`,
      `🔑 توکن ربات: <b>فعال ✅</b> — منبع: ${tokSrc} (<code>${tokMasked}</code>)`,
    );
    if (info.scopes) lines.push(`مجوزها: <code>${esc(info.scopes)}</code>`);
    if (info.rate_left) lines.push(`📊 سهمیه API باقی‌مانده: ${esc(info.rate_left)}`);
    if (info.expiry) lines.push(`⏳ انقضای توکن: ${esc(info.expiry)}`);
  } else {
    lines.push(`🔑 توکن ربات خوانده نشد ❌`);
  }
  lines.push("", "از دکمه‌های زیر مستقیم به گیت‌هاب وصل شوید:");
  await sendOrEdit(env, chatId, lines.join("\n"), [
    [urlBtn("🌐 ورود به وب‌سایت گیت‌هاب", "https://github.com/login")],
    [urlBtn("📦 ریپوهای من", `${prof}?tab=repositories`), urlBtn("👤 پروفایل", prof)],
    [btn("📋 لیست ریپوها در ربات", "adm:ghrepos:0")],
    [btn("🔄 بروزرسانی کش لیست", "adm:ghrefresh")],
    [urlBtn("🔑 ساخت توکن جدید", "https://github.com/settings/tokens/new"), urlBtn("🔑 توکن Fine-grained", "https://github.com/settings/personal-access-tokens/new")],
    [btn("🔁 جایگزینی توکن ربات", "adm:ghtoken_set"), btn("🧪 تست توکن", "adm:ghtoken_test")],
    [btn("🗑 حذف توکن ذخیره‌شده", "adm:ghtoken_del")],
    [urlBtn("🗑 لغو توکن در گیت‌هاب", "https://github.com/settings/tokens")],
    [btn(A.back, "adm:panel")],
  ], editMsgId);
}
async function showAdminGhRepos(env, chatId, page, editMsgId) {
  const apps = await getApps(env);
  const per = 8;
  const total = Math.max(1, Math.ceil(apps.length / per));
  page = Math.min(Math.max(0, page), total - 1);
  const slice = apps.slice(page * per, page * per + per);
  const rows = slice.map(a => [
    urlBtn(`${a.icon} ${a.name}${isFreeApp(a.name) ? " 🆓" : " 👑"}${a.private ? " 🔒" : ""}`, a.url),
    urlBtn("🏷️ ریلیز", `https://github.com/${a.full}/releases`),
  ]);
  const nav = [];
  if (page > 0) nav.push(btn("⬅️", `adm:ghrepos:${page - 1}`));
  nav.push(btn(`${page + 1}/${total}`, "noop"));
  nav.push(btn("➡️", page < total - 1 ? `adm:ghrepos:${page + 1}` : "noop"));
  rows.push(nav);
  rows.push([btn("🔄 بروزرسانی کش لیست", "adm:ghrefresh")]);
  rows.push([btn(A.back, "adm:gh")]);
  await sendOrEdit(env, chatId, `🐙 <b>ریپوهای گیت‌هاب</b> (${apps.length})\n\nبرای ورود به هر ریپو یا صفحه ریلیزهایش روی دکمه بزنید:`, rows, editMsgId);
}
async function showAdminKeys(env, chatId, page, editMsgId) {
  const keys = await listKeys(env);
  const per = 8;
  const total = Math.max(1, Math.ceil(keys.length / per));
  page = Math.min(Math.max(0, page), total - 1);
  const slice = keys.slice(page * per, page * per + per);
  const badge = k => k.disabled ? "⚫" : k.status === "used" ? "🔴" : "🟢";
  const scopeLbl = k => k.scope === "all" ? "🌟 همه" : `🎫 ${k.app}`;
  const rows = slice.map(k => [btn(`${badge(k)} ${k.code} — ${scopeLbl(k)}`, `adm:key:${k.code}`)]);
  const nav = [];
  if (page > 0) nav.push(btn("⬅️", `adm:keys:${page - 1}`));
  nav.push(btn(`${page + 1}/${total}`, "noop"));
  nav.push(btn("➡️", page < total - 1 ? `adm:keys:${page + 1}` : "noop"));
  rows.push(nav);
  rows.push([btn("➕ کلید تکی", "adm:genmenu"), btn("➕ کلید همه اپ‌ها", "adm:genall")]);
  rows.push([btn(A.back, "adm:panel")]);
  const text = keys.length ? `🔑 <b>کلیدهای اشتراک</b> (${keys.length})\n\n🟢 استفاده‌نشده | 🔴 استفاده‌شده | ⚫ غیرفعال\nبرای مشاهده یک کلید را انتخاب کنید:` : `🔑 <b>کلیدهای اشتراک</b>\n\nهنوز کلیدی ساخته نشده است.`;
  await sendOrEdit(env, chatId, text, rows, editMsgId);
}
async function showAdminKey(env, chatId, code, editMsgId) {
  const k = await getKey(env, code);
  if (!k) return sendOrEdit(env, chatId, "❌ کلید یافت نشد.", [[btn(A.back, "adm:keys:0")]], editMsgId);
  const st = k.disabled ? "⚫ غیرفعال" : k.status === "used" ? "🔴 استفاده‌شده" : "🟢 آماده استفاده";
  const lines = [
    `🔑 <code>${esc(k.code)}</code>`,
    `نوع: ${k.scope === "all" ? "🌟 همه اپ‌ها" : `🎫 ${esc(k.app)}`}`,
    `وضعیت: ${st}`,
    `قیمت: ${fmtToman(k.price || 0)} تومان`,
    `ساخته‌شده: ${fmtDate(k.created_at)}`,
  ];
  if (k.status === "used") lines.push(`استفاده‌کننده: <code>${k.used_by}</code> — ${fmtDate(k.used_at)}`);
  const rows = [
    [btn(k.disabled ? "🟢 فعال کردن" : "🔴 غیرفعال کردن", `adm:keyt:${k.code}`)],
    [btn("🗑 حذف کلید", `adm:keyd:${k.code}`)],
    [btn(A.back, "adm:keys:0")],
  ];
  await sendOrEdit(env, chatId, lines.join("\n"), rows, editMsgId);
}
async function showAdminGenMenu(env, chatId, editMsgId) {
  const apps = await getApps(env);
  const prem = apps.filter(a => !isFreeApp(a.name));
  const rows = prem.map(a => [btn(`${a.icon} ${a.name} 👑`, `adm:gen:${a.name}`)]);
  rows.push([btn(A.back, "adm:keys:0")]);
  await sendOrEdit(env, chatId, "🔑 <b>ساخت کلید تکی</b>\n\nاپ را انتخاب کنید (بعد تعداد از شما پرسیده می‌شود):", rows, editMsgId);
}
async function showAdminPrices(env, chatId, editMsgId) {
  const cfg = await getConfig(env);
  const apps = await getApps(env);
  const rows = [[btn(`🌟 همه اپ‌ها: ${fmtToman(priceAll(cfg))} تومان`, "adm:priceall")]];
  for (const a of apps.filter(x => !isFreeApp(x.name))) {
    rows.push([btn(`${a.icon} ${a.name} 👑 — ${fmtToman(priceSingle(cfg, a.name))}`, `adm:price:${a.name}`)]);
  }
  rows.push([btn(A.back, "adm:panel")]);
  await sendOrEdit(env, chatId, "💲 <b>قیمت کلیدها</b> (حداقل ۱۰۰ تومان)\n\nبرای تغییر قیمت هر اپ، روی آن بزنید:", rows, editMsgId);
}
async function showPriceKeypad(env, chatId, kind, appKey, editMsgId) {
  const cfg = await getConfig(env);
  const cur = kind === "all" ? priceAll(cfg) : priceSingle(cfg, appKey);
  const amounts = [100, 500, 1000, 5000, 10000, 50000];
  const rows = [];
  for (let i = 0; i < amounts.length; i += 3) {
    rows.push(amounts.slice(i, i + 3).map(a => btn(fmtToman(a), kind === "all" ? `adm:setpa:${a}` : `adm:setp:${appKey}:${a}`)));
  }
  rows.push([btn("✏️ قیمت دلخواه", kind === "all" ? "adm:pacustom" : `adm:pcustom:${appKey}`)]);
  rows.push([btn(A.back, "adm:prices")]);
  const title = kind === "all" ? "🌟 کلید همه اپ‌ها" : `🎫 کلید «${esc(appKey)}»`;
  await sendOrEdit(env, chatId, `${title}\n\nقیمت فعلی: <b>${fmtToman(cur)} تومان</b>\n\nیک مبلغ انتخاب کنید یا قیمت دلخواه بفرستید:`, rows, editMsgId);
}
async function showAdminUsers(env, chatId, editMsgId) {
  let ids = [];
  if (env.USERS) { try { const l = await env.USERS.list({ prefix: "user:", limit: 100 }); ids = (l.keys || []).map(x => x.name.slice(5)); } catch (e) {} }
  const lines = [];
  for (const id of ids.slice(0, 12)) {
    const usr = await loadUserRaw(env, id);
    const subs = isActiveGrant(usr.sub_all) ? "🌟 همه" : Object.keys(usr.subs || {}).filter(k => isActiveGrant(usr.subs[k])).join(", ") || "—";
    lines.push(`<code>${id}</code> — 👛 ${fmtToman(usr.balance || 0)} — اشتراک: ${esc(subs)}`);
  }
  const text = `👥 <b>کاربران</b> (${ids.length})\n\n${lines.length ? lines.join("\n") : "کاربری ثبت نشده است."}`;
  await sendOrEdit(env, chatId, text, [[btn(A.back, "adm:panel")]], editMsgId);
}
async function handleAdminCallback(env, chatId, mid, data, u, cbId) {
  if (!isAdminChat(chatId)) {
    await tg(env, "answerCallbackQuery", { callback_query_id: cbId, text: "⛔ فقط مدیر ربات", show_alert: true });
    return true;
  }
  await tg(env, "answerCallbackQuery", { callback_query_id: cbId });
  const cfg = await getConfig(env);
  if (data === "adm:panel") { await showAdminPanel(env, chatId, mid); return true; }
  if (data === "adm:togglebot") { cfg.bot_on = !cfg.bot_on; await saveConfig(env, cfg); await showAdminPanel(env, chatId, mid); return true; }
  if (data === "adm:gh") { await showAdminGitHub(env, chatId, mid); return true; }
  if (data.startsWith("adm:ghrepos:")) { await showAdminGhRepos(env, chatId, parseInt(data.slice(12) || "0", 10), mid); return true; }
  if (data === "adm:ghrefresh") { cache.at = 0; cache.apps = null; try { await env.USERS?.delete("apps:latest"); } catch (e) {} await showAdminGitHub(env, chatId, mid, "✅ کش لیست پاک شد؛ دفعه بعد از گیت‌هاب تازه خوانده می‌شود."); return true; }
  if (data === "adm:ghtoken_set") { u.input = { kind: "adm_gh_token" }; await saveUser(env, u); await tg(env, "sendMessage", { chat_id: chatId, text: "🔑 توکن جدید گیت‌هاب را بفرستید:\n\n⚠️ بعد از ارسال، ربات پیام توکن را پاک می‌کند؛ شما هم از چت حذفش کنید." }); return true; }
  if (data === "adm:ghtoken_test") { const info = await ghAccountInfo(env); await showAdminGitHub(env, chatId, mid, info ? `🧪 تست توکن موفق ✅ — @${info.login}` : "🧪 تست توکن ناموفق ❌"); return true; }
  if (data === "adm:ghtoken_del") { await sendOrEdit(env, chatId, "🗑 توکن ذخیره‌شده در ربات حذف شود؟\n\nبعد از حذف، ربات از سیکرت ورکر استفاده می‌کند.", [[btn("✅ بله، حذف کن", "adm:ghtoken_del_y")], [btn(A.back, "adm:gh")]], mid); return true; }
  if (data === "adm:ghtoken_del_y") { cfg.gh_token = null; await saveConfig(env, cfg); cache.at = 0; cache.apps = null; try { await env.USERS?.delete("apps:latest"); } catch (e) {} await showAdminGitHub(env, chatId, mid, "✅ توکن ذخیره‌شده حذف شد."); return true; }
  if (data.startsWith("adm:keys:")) { await showAdminKeys(env, chatId, parseInt(data.split(":")[2] || "0", 10), mid); return true; }
  if (data === "adm:genmenu") { await showAdminGenMenu(env, chatId, mid); return true; }
  if (data === "adm:genall") {
    u.input = { kind: "adm_gen_count", scope: "all", app: null }; await saveUser(env, u);
    await tg(env, "sendMessage", { chat_id: chatId, text: "🔑 چند کلید «همه اپ‌ها» ساخته شود؟ (عدد، حداکثر ۲۰)" });
    return true;
  }
  if (data.startsWith("adm:gen:")) {
    u.input = { kind: "adm_gen_count", scope: "app", app: data.slice(8) }; await saveUser(env, u);
    await tg(env, "sendMessage", { chat_id: chatId, text: `🔑 چند کلید برای «${esc(data.slice(8))}» ساخته شود؟ (عدد، حداکثر ۲۰)` });
    return true;
  }
  if (data.startsWith("adm:keyt:")) { const k = await getKey(env, data.slice(9)); if (k) { k.disabled = !k.disabled; await putKey(env, k); } await showAdminKey(env, chatId, data.slice(9), mid); return true; }
  if (data.startsWith("adm:keydy:")) { await deleteKey(env, data.slice(10)); await showAdminKeys(env, chatId, 0, mid); return true; }
  if (data.startsWith("adm:keyd:")) { const code = data.slice(9); await sendOrEdit(env, chatId, `🗑 کلید <code>${esc(code)}</code> حذف شود؟`, [[btn("✅ بله، حذف کن", `adm:keydy:${code}`)], [btn(A.back, `adm:key:${code}`)]], mid); return true; }
  if (data.startsWith("adm:key:")) { await showAdminKey(env, chatId, data.slice(8), mid); return true; }
  if (data === "adm:prices") { await showAdminPrices(env, chatId, mid); return true; }
  if (data === "adm:priceall") { await showPriceKeypad(env, chatId, "all", null, mid); return true; }
  if (data.startsWith("adm:price:")) { await showPriceKeypad(env, chatId, "app", data.slice(10), mid); return true; }
  if (data.startsWith("adm:setpa:")) { const amt = parseInt(data.slice(10), 10); if (amt >= 100) { cfg.price_all = amt; await saveConfig(env, cfg); } await showAdminPrices(env, chatId, mid); return true; }
  if (data.startsWith("adm:setp:")) { const [appKey, amtS] = data.slice(9).split(":"); const amt = parseInt(amtS, 10); if (amt >= 100 && appKey) { cfg.prices = cfg.prices || {}; cfg.prices[appKey] = amt; await saveConfig(env, cfg); } await showAdminPrices(env, chatId, mid); return true; }
  if (data === "adm:pacustom") { u.input = { kind: "adm_price_all_custom" }; await saveUser(env, u); await tg(env, "sendMessage", { chat_id: chatId, text: "💲 قیمت جدید کلید همه اپ‌ها را بفرستید (حداقل ۱۰۰ تومان):" }); return true; }
  if (data.startsWith("adm:pcustom:")) { u.input = { kind: "adm_price_custom", app: data.slice(12) }; await saveUser(env, u); await tg(env, "sendMessage", { chat_id: chatId, text: `💲 قیمت جدید «${esc(data.slice(12))}» را بفرستید (حداقل ۱۰۰ تومان):` }); return true; }
  if (data === "adm:card") { u.input = { kind: "adm_card" }; await saveUser(env, u); await tg(env, "sendMessage", { chat_id: chatId, text: "🏦 شماره کارت (جهت نمایش به کاربر برای شارژ) را بفرستید. برای حذف «حذف» بفرستید:" }); return true; }
  if (data === "adm:users") { await showAdminUsers(env, chatId, mid); return true; }
  if (data === "adm:charge") { u.input = { kind: "adm_charge_id" }; await saveUser(env, u); await tg(env, "sendMessage", { chat_id: chatId, text: "💳 آیدی عددی کاربر را بفرستید:" }); return true; }
  await showAdminPanel(env, chatId, mid);
  return true;
}
async function handleTextInput(env, chatId, u, text, msgId) {
  const inp = u.input;
  u.input = null;
  const lang = u.lang || "fa";
  const send = (txt, rows) => tg(env, "sendMessage", { chat_id: chatId, text: txt, parse_mode: "HTML", reply_markup: rows ? { inline_keyboard: rows } : mainReplyKeyboard(lang, isAdminChat(chatId)) });
  if (inp.kind === "charge_amount") {
    const amt = parseInt(String(text).replace(/[^0-9]/g, ""), 10);
    if (!amt || isNaN(amt)) { u.input = inp; await saveUser(env, u); return send(t(lang, "charge_bad_amount")); }
    if (amt < 100) { u.input = inp; await saveUser(env, u); return send(t(lang, "charge_min")); }
    u.input = { kind: "charge_receipt", amount: amt };
    await saveUser(env, u);
    const cfg = await getConfig(env);
    const card = (cfg.card || "").trim();
    return showChargeReceiptScreen(env, chatId, lang, amt, null, u);
  }
  if (inp.kind === "charge_receipt_amount") {
    const amt = parseInt(String(text).replace(/[^0-9]/g, ""), 10);
    if (!amt || isNaN(amt)) { u.input = inp; await saveUser(env, u); return send(t(lang, "charge_bad_amount")); }
    if (amt < 100) { u.input = inp; await saveUser(env, u); return send(t(lang, "charge_min")); }
    await saveUser(env, u);
    await forwardReceiptToAdmins(env, u, amt, inp.photo, null);
    return send(t(lang, "charge_pending_sent"));
  }
  if (inp.kind === "enter_key") {
    const k = await getKey(env, text);
    const fail = async msg => { await saveUser(env, u); return send(msg, [[btn(t(lang, "enter_key"), inp.app ? `enterkey:${inp.app}` : "enterkey")], [btn(t(lang, "main_menu"), "home")]]); };
    if (!k) return fail(t(lang, "key_invalid"));
    if (k.disabled) return fail(t(lang, "key_disabled_msg"));
    if (k.status === "used") return fail(t(lang, "key_used"));
    if (k.expires_at && k.expires_at < Date.now()) return fail(t(lang, "key_expired_msg"));
    if (k.scope === "app" && inp.app && k.app !== inp.app) return fail(t(lang, "key_wrong_app"));
    if (ownsForever(u, k.scope, k.scope === "app" ? k.app : null)) { await saveUser(env, u); return send(k.scope === "all" ? t(lang, "already_all") : t(lang, "already_owned")); }
    k.status = "used"; k.used_by = chatId; k.used_at = Date.now();
    await putKey(env, k);
    grantFromKey(u, k);
    await saveUser(env, u);
    const okText = k.scope === "all"
      ? t(lang, "key_ok_all")(k.days > 0 ? fmtDate(Date.now() + k.days * 86400000) : "")
      : t(lang, "key_ok_app")(esc(k.app), k.days > 0 ? fmtDate(Date.now() + k.days * 86400000) : "");
    await send(okText);
    const target = k.scope === "app" ? k.app : inp.app;
    if (target) {
      const apps = await getApps(env).catch(() => []);
      const app = apps.find(a => a.name === target);
      if (app) return showApp(env, chatId, lang, app.full, null);
    }
    return sendHome(env, chatId, lang);
  }
  if (inp.kind === "adm_gen_count") {
    const n = parseInt(text, 10);
    if (!n || n < 1 || n > 20) { await saveUser(env, u); return send("❌ یک عدد بین ۱ تا ۲۰ بفرستید."); }
    const cfg = await getConfig(env);
    const price = inp.scope === "all" ? priceAll(cfg) : priceSingle(cfg, inp.app);
    const codes = [];
    for (let i = 0; i < n; i++) {
      const k = { code: displayCode(genCodeRawNorm()), scope: inp.scope, app: inp.scope === "all" ? null : inp.app, days: 0, price, status: "unused", disabled: false, created_at: Date.now(), created_by: chatId };
      await putKey(env, k);
      await addKeyToIndex(env, k.code);
      codes.push(k.code);
    }
    await saveUser(env, u);
    return send(`🔑 <b>${n} کلید</b> ساخته شد (${inp.scope === "all" ? "همه اپ‌ها 🌟" : esc(inp.app)}):\n\n<code>${codes.join("\n")}</code>`, [[btn("🔑 مشاهده کلیدها", "adm:keys:0")], [btn(A.home, "home")]]);
  }
  if (inp.kind === "adm_price_custom") {
    const amt = parseInt(String(text).replace(/[^0-9]/g, ""), 10);
    if (!amt || amt < 100) { await saveUser(env, u); return send("❌ حداقل قیمت ۱۰۰ تومان است."); }
    const cfg = await getConfig(env);
    cfg.prices = cfg.prices || {};
    cfg.prices[inp.app] = amt;
    await saveConfig(env, cfg);
    await saveUser(env, u);
    return send(`✅ قیمت «${esc(inp.app)}» شد: ${fmtToman(amt)} تومان`, [[btn(A.prices, "adm:prices")], [btn(A.panel, "adm:panel")]]);
  }
  if (inp.kind === "adm_price_all_custom") {
    const amt = parseInt(String(text).replace(/[^0-9]/g, ""), 10);
    if (!amt || amt < 100) { await saveUser(env, u); return send("❌ حداقل قیمت ۱۰۰ تومان است."); }
    const cfg = await getConfig(env);
    cfg.price_all = amt;
    await saveConfig(env, cfg);
    await saveUser(env, u);
    return send(`✅ قیمت کلید همه اپ‌ها شد: ${fmtToman(amt)} تومان`, [[btn(A.prices, "adm:prices")], [btn(A.panel, "adm:panel")]]);
  }
  if (inp.kind === "adm_charge_id") {
    const target = parseInt(String(text).trim(), 10);
    if (!target) { await saveUser(env, u); return send("❌ آیدی عددی معتبر نیست."); }
    u.input = { kind: "adm_charge_amt", target };
    await saveUser(env, u);
    return send(`💳 مبلغ شارژ برای کاربر <code>${target}</code> را بفرستید (تومان):`);
  }
  if (inp.kind === "adm_charge_amt") {
    const amt = parseInt(String(text).replace(/[^0-9]/g, ""), 10);
    if (!amt || amt < 1) { await saveUser(env, u); return send("❌ مبلغ معتبر نیست."); }
    const target = await loadUserRaw(env, inp.target);
    target.balance = (target.balance || 0) + amt;
    target.wallet_hist = [...(target.wallet_hist || []), { delta: amt, reason: "charge_admin", at: Date.now() }].slice(-20);
    await saveUser(env, target);
    await saveUser(env, u);
    return send(`✅ کاربر <code>${inp.target}</code> به مبلغ ${fmtToman(amt)} تومان شارژ شد.\nموجودی جدید: ${fmtToman(target.balance)} تومان`, [[btn(A.panel, "adm:panel")]]);
  }
  if (inp.kind === "adm_card") {
    const cfg = await getConfig(env);
    cfg.card = (text.trim() === "حذف") ? "" : text.trim().slice(0, 40);
    await saveConfig(env, cfg);
    await saveUser(env, u);
    return send(cfg.card ? `✅ شماره کارت ذخیره شد: <code>${esc(cfg.card)}</code>` : "✅ شماره کارت حذف شد.", [[btn(A.panel, "adm:panel")]]);
  }
  if (inp.kind === "adm_gh_token") {
    const tokIn = String(text || "").trim().replace(/^Bearer\s+/i, "").split(/\s+/)[0];
    try { if (msgId) await tg(env, "deleteMessage", { chat_id: chatId, message_id: msgId }); } catch (e) {}
    if (!tokIn || tokIn.length < 20) { await saveUser(env, u); return send("❌ توکن معتبر نیست. دوباره تلاش کنید.", [[btn("🔁 جایگزینی توکن", "adm:ghtoken_set")], [btn(A.back, "adm:gh")]]); }
    let okInfo = null, errMsg = "";
    try {
      const r = await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${tokIn}`, Accept: "application/vnd.github+json", "User-Agent": "geitabapkbot" } });
      if (r.ok) { const j = await r.json(); okInfo = { login: j.login, scopes: r.headers.get("x-oauth-scopes") || "", expiry: r.headers.get("x-access-token-expiry") || "" }; }
      else errMsg = `GitHub ${r.status}`;
    } catch (e) { errMsg = String(e); }
    if (!okInfo) { await saveUser(env, u); return send(`❌ توکن رد شد (${esc(errMsg)}). ذخیره نشد.`, [[btn("🔁 تلاش دوباره", "adm:ghtoken_set")], [btn(A.back, "adm:gh")]]); }
    const cfg = await getConfig(env);
    cfg.gh_token = tokIn;
    await saveConfig(env, cfg);
    cache.at = 0; cache.apps = null;
    try { await env.USERS?.delete("apps:latest"); } catch (e) {}
    await saveUser(env, u);
    return send(`✅ توکن ذخیره شد — @${esc(okInfo.login)}${okInfo.scopes ? `\nمجوزها: <code>${esc(okInfo.scopes)}</code>` : ""}${okInfo.expiry ? `\nانقضا: ${esc(okInfo.expiry)}` : ""}`, [[btn("🐙 گیت‌هاب", "adm:gh")], [btn(A.panel, "adm:panel")]]);
  }
  await saveUser(env, u);
  return sendHome(env, chatId, lang);
}

// ---------- update handling ----------
async function handleUpdate(env, update) {
  const msg = update.message;
  const cb = update.callback_query;
  {
    const cid0 = cb?.message?.chat?.id ?? msg?.chat?.id;
    if (cid0) {
      const cfg0 = await getConfig(env);
      if (!cfg0.bot_on && !isAdminChat(cid0)) {
        const u0 = await getUser(env, cid0);
        if (cb) await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
        await tg(env, "sendMessage", { chat_id: cid0, text: t(u0.lang || "fa", "bot_off"), reply_markup: { remove_keyboard: true } });
        return;
      }
    }
  }

  // ===== callback queries (buttons) =====
  if (cb) {
    const chatId = cb.message?.chat?.id;
    const mid = cb.message?.message_id;
    const data = cb.data || "";
    if (!chatId || !mid) return;
    const u = await getUser(env, chatId);
    const lang = u.lang || "fa";

    // language selection always allowed
    if (data.startsWith("lang:")) {
      const code = data.slice(5);
      if (!L[code]) return;
      await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
      const wasDone = flowDone(u);
      u.lang = code;
      if (!wasDone) u.step = "phone";
      await saveUser(env, u);
      const name = (LANGS.find(x => x.code === code) || {}).label || code;
      await tg(env, "editMessageText", { chat_id: chatId, message_id: mid, text: t(code, "lang_ok")(esc(name)), parse_mode: "HTML", reply_markup: { inline_keyboard: [] } });
      return wasDone ? sendHome(env, chatId, code) : sendAskPhone(env, chatId, code);
    }
    if (data === "langmenu") {
      await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
      return sendLangSelect(env, chatId, mid);
    }
    // survey answers always allowed
    if (data.startsWith("sv1:") || data.startsWith("sv2:")) {
      await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
      const [, lg, val] = data.split(":");
      if (L[lg]) u.lang = lg;
      if (data.startsWith("sv1:")) {
        u.survey.q1 = val; u.step = "survey2"; await saveUser(env, u);
        await tg(env, "editMessageText", { chat_id: chatId, message_id: mid, text: t(lg || lang, "survey_q1"), parse_mode: "HTML", reply_markup: { inline_keyboard: [] } });
        return sendSurvey2(env, chatId, lg || lang);
      }
      u.survey.q2 = val; u.step = "done"; await saveUser(env, u);
      await tg(env, "editMessageText", { chat_id: chatId, message_id: mid, text: t(lg || lang, "thanks"), parse_mode: "HTML", reply_markup: { inline_keyboard: [] } });
      return sendHome(env, chatId, lg || lang);
    }

    // ===== admin panel =====
    if (data.startsWith("adm:")) return handleAdminCallback(env, chatId, mid, data, u, cb.id);
    if (data.startsWith("chga:") || data.startsWith("chgr:")) {
      if (!isAdminChat(chatId)) {
        await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: t(lang, "admin_only"), show_alert: true });
        return;
      }
      await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
      const reqId = data.slice(5);
      const approve = data.startsWith("chga:");
      const res = await resolveChargeRequest(env, reqId, approve);
      const note = res.ok
        ? (approve ? `✅ تأیید شد — ${fmtToman(res.req.amount)} تومان به کیف کاربر <code>${res.req.user_id}</code> اضافه شد.` : `❌ درخواست شارژ کاربر <code>${res.req.user_id}</code> رد شد.`)
        : "⚠️ این درخواست قبلاً رسیدگی شده است.";
      try { await tg(env, "editMessageCaption", { chat_id: chatId, message_id: mid, caption: note, parse_mode: "HTML", reply_markup: { inline_keyboard: [] } }); } catch (e) {
        try { await tg(env, "editMessageText", { chat_id: chatId, message_id: mid, text: note, parse_mode: "HTML", reply_markup: { inline_keyboard: [] } }); } catch (e2) {}
      }
      return;
    }
    // ===== premium: wallet / buy / key =====
    if (data === "wallet" || data === "mysubs" || data === "charge" || data === "chcustom" || data === "chgoreceipt" || data.startsWith("chgoreceipt:") || data.startsWith("chamt:") || data === "buyall" || data === "buyallconfirm" || data === "enterkey" || data.startsWith("enterkey:") || data.startsWith("buy:") || data.startsWith("buyconfirm:")) {
      if (!flowDone(u)) {
        await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: t(lang, "need_steps"), show_alert: true });
        return promptStep(env, chatId, u);
      }
      return handleUserPremiumCallback(env, chatId, mid, data, u, lang, cb.id);
    }
    // everything below requires completed onboarding
    if (!flowDone(u)) {
      await tg(env, "answerCallbackQuery", { callback_query_id: cb.id, text: t(lang, "need_steps"), show_alert: true });
      return promptStep(env, chatId, u);
    }
    await tg(env, "answerCallbackQuery", { callback_query_id: cb.id });
    if (data === "noop") return;
    if (data === "home") { cache.at = 0; cache.apps = null; try { await env.USERS?.delete("apps:latest"); } catch (e) {} return sendHome(env, chatId, lang, mid); }
    if (data.startsWith("cat:")) return showList(env, chatId, lang, data.slice(4), 0, mid);
    if (data.startsWith("pg:")) { const [, c, p] = data.split(":"); return showList(env, chatId, lang, c, parseInt(p || "0", 10), mid); }
    if (data.startsWith("app:")) return showApp(env, chatId, lang, data.slice(4), mid);
    return;
  }

  if (!msg) return;
  const chatId = msg.chat?.id;
  if (!chatId) return;
  const u = await getUser(env, chatId);
  const lang = u.lang || "fa";

  // ===== contact (phone number) =====
  if (msg.contact && msg.contact.phone_number) {
    u.phone = msg.contact.phone_number; u.phone_skipped = false; u.step = "survey1";
    await saveUser(env, u);
    const lg = u.lang || "fa";
    await tg(env, "sendMessage", { chat_id: chatId, text: t(lg, "phone_ok")(esc(u.phone)), parse_mode: "HTML", reply_markup: { remove_keyboard: true } });
    return sendSurvey1(env, chatId, lg);
  }


  // ===== photo receipt (wallet charge) =====
  if (msg.photo && msg.photo.length && flowDone(u)) {
    const photo = msg.photo[msg.photo.length - 1].file_id;
    const caption = String(msg.caption || "").slice(0, 500);
    const capAmt = parseInt(caption.replace(/[^0-9]/g, ""), 10);
    const pend = () => tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "charge_pending_sent"), parse_mode: "HTML", reply_markup: mainReplyKeyboard(lang, isAdminChat(chatId)) });
    if (u.input?.kind === "charge_receipt" && u.input.amount) {
      const amount = u.input.amount;
      u.input = null;
      await saveUser(env, u);
      await forwardReceiptToAdmins(env, u, amount, photo, msg.message_id);
      return pend();
    }
    if (capAmt >= 100) {
      u.input = null;
      await saveUser(env, u);
      await forwardReceiptToAdmins(env, u, capAmt, photo, msg.message_id);
      return pend();
    }
    // amount not chosen yet (or state lagged): keep the photo, ask for the amount next
    u.input = { kind: "charge_receipt_amount", photo };
    await saveUser(env, u);
    return tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "charge_amount_prompt"), parse_mode: "HTML", reply_markup: mainReplyKeyboard(lang, isAdminChat(chatId)) });
  }
  if (!msg.text) {
    if (msg.photo || msg.document) {
      return tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "use_button") });
    }
    return;
  }
  const text = msg.text.trim();

  // ===== /start always (re)startsor continues the flow — never a search =====
  if (text.startsWith("/start")) {
    if (flowDone(u) && u.lang) return sendHome(env, chatId, u.lang);
    if (!u.lang) { u.step = "lang"; await saveUser(env, u); return sendLangSelect(env, chatId); }
    return promptStep(env, chatId, u);
  }
  if (text.startsWith("/")) {
    // any other slash command: show the current step / menu, no search
    if (flowDone(u)) return sendHome(env, chatId, lang);
    return promptStep(env, chatId, u);
  }

  // ===== skip button (⏭ ...) — matches every language's skip label =====
  const skipTexts = Object.values(L).map(x => x.skip);
  if (skipTexts.includes(text) || text.startsWith("⏭")) {
    if (!u.phone && !u.phone_skipped && u.lang) {
      u.phone_skipped = true; u.step = "survey1"; await saveUser(env, u);
      await tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "phone_skipped"), reply_markup: { remove_keyboard: true } });
      return sendSurvey1(env, chatId, lang);
    }
    if (flowDone(u)) return sendHome(env, chatId, lang);
    return promptStep(env, chatId, u);
  }

  // ===== during onboarding: any other text re-prompts the current step =====
  if (!flowDone(u)) {
    await tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "use_button"), reply_markup: { remove_keyboard: true } });
    return promptStep(env, chatId, u);
  }

  // ===== pending text inputs (enter key / admin forms) =====
  {
    const lbls = Object.values(L);
    const menuLike = [
      ...lbls.map(x => x.menu), ...lbls.map(x => x.all_apps), ...lbls.map(x => x.search),
      ...lbls.map(x => x.lang_change), ...lbls.map(x => x.wallet), ...lbls.map(x => x.my_subs),
      ...lbls.map(x => x.admin_panel),
    ];
    if (u.input && !menuLike.includes(text)) {
      return handleTextInput(env, chatId, u, text, msg.message_id);
    }
    if (u.input) { u.input = null; await saveUser(env, u); }
  }

  // ===== main reply-keyboard buttons (any language) =====
  const allTexts = Object.values(L);
  if (allTexts.some(x => x.menu === text)) return sendHome(env, chatId, lang);
  if (allTexts.some(x => x.all_apps === text)) return showList(env, chatId, lang, "all", 0);
  if (allTexts.some(x => x.search === text)) {
    return tg(env, "sendMessage", { chat_id: chatId, text: t(lang, "search_prompt"), reply_markup: mainReplyKeyboard(lang) });
  }
  if (allTexts.some(x => x.wallet === text)) return showWallet(env, chatId, lang, null, u);
  if (allTexts.some(x => x.my_subs === text)) return showMySubs(env, chatId, lang, null, u);
  if (allTexts.some(x => x.admin_panel === text)) {
    if (!isAdminChat(chatId)) return sendHome(env, chatId, lang);
    return showAdminPanel(env, chatId);
  }
  if (allTexts.some(x => x.lang_change === text)) {
    return sendLangSelect(env, chatId);
  }

  // ===== any other text = search =====
  return showList(env, chatId, lang, "all", 0, null, text);
}

// ---------- download proxy ----------
async function handleDownload(request, env) {
  const u = new URL(request.url);
  const repo = u.searchParams.get("r") || "";
  const asset = u.searchParams.get("a") || "";
  const name = u.searchParams.get("n") || "download";
  const uid = u.searchParams.get("u") || "";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^\d+$/.test(asset)) return new Response("bad request", { status: 400 });
  const appKey = repo.split("/")[1];
  const cfg = await getConfig(env);
  if (!cfg.bot_on && !isAdminChat(uid)) return new Response("bot is off", { status: 503 });
  if (!isFreeApp(appKey)) {
    if (!/^\d+$/.test(uid)) return new Response("403 premium only", { status: 403 });
    const user = await loadUserRaw(env, Number(uid));
    if (!hasAccess(user, { name: appKey })) return new Response("403 premium only", { status: 403 });
  }
  const tok = await resolveGhToken(env);
  const r = await fetch(`https://api.github.com/repos/${repo}/releases/assets/${asset}`, {
    headers: { Authorization: `Bearer ${tok}`, Accept: "application/octet-stream", "User-Agent": "geitabapkbot" },
    redirect: "follow",
  });
  if (!r.ok) return new Response(`GitHub error ${r.status}`, { status: 502 });
  const h = new Headers();
  h.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
  const len = r.headers.get("content-length"); if (len) h.set("Content-Length", len);
  h.set("Content-Type", r.headers.get("content-type") || "application/octet-stream");
  return new Response(r.body, { headers: h });
}
export default {
  async fetch(request, env) {
    BOT_BASE = new URL(request.url).origin;
    const u = new URL(request.url);
    if (u.pathname === "/dl") return handleDownload(request, env);
    if (u.pathname === "/" || u.pathname === "/health") {
      return new Response("🤖 Geitab APK Bot — online ✅\nPOST /webhook for Telegram updates.", {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    if (u.pathname === "/webhook" && request.method === "POST") {
      if (env.WEBHOOK_SECRET && request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET)
        return new Response("forbidden", { status: 403 });
      const update = await request.json().catch(() => ({}));
      try { await handleUpdate(env, update); } catch (e) { console.error(e); }
      return new Response("ok");
    }
    return new Response("not found", { status: 404 });
  },
};
