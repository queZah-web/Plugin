"""Every visible string, English and Arabic side by side."""
ITEMS = {
    "timber": ("Timber", "خشب"), "shale": ("Shale", "صخر طيني"), "bloom": ("Iron Bloom", "حديد خام"),
    "bar": ("Iron Bar", "قضيب حديد"), "brine": ("Brine Crystal", "بلورة ملح"), "fibre": ("Dry Fibre", "ألياف جافة"),
    "tarcloth": ("Tarcloth", "قماش مقطرن"), "tar": ("Hull Tar", "قطران"), "brass": ("Brass Scrap", "خردة نحاس أصفر"),
    "sprocket": ("Sprocket", "ترس"), "spring": ("Coil Spring", "نابض"), "pipe": ("Bilge Pipe", "أنبوب"),
    "plate": ("Hull Plate", "صفيحة هيكل"), "shale_hatchet": ("Shale Hatchet", "فأس صخري"),
    "shale_pick": ("Shale Pick", "معول صخري"), "iron_hatchet": ("Shipwright's Hatchet", "فأس صانع السفن"),
    "iron_pick": ("Shipwright's Pick", "معول صانع السفن"), "steel_hatchet": ("Breakwater Hatchet", "فأس كاسر الأمواج"),
    "steel_pick": ("Breakwater Pick", "معول كاسر الأمواج"), "gaff": ("Boat Gaff", "رمح القارب"),
    "bandage": ("Salt Dressing", "ضماد ملحي"), "logbook": ("Salvor's Logbook", "دفتر المنقّب"),
}
BLOCKS = {
    "node_shale": ("Shale Outcrop", "نتوء صخري"), "node_bloom": ("Bloom Outcrop", "نتوء حديد"),
    "node_brine": ("Brine Cluster", "تجمّع ملح"), "node_timber": ("Driftwood Heap", "كومة خشب"),
    "drum": ("Washed-up Drum", "برميل جرفه البحر"), "drum_tar": ("Tar Drum", "برميل قطران"),
    "locker": ("Crew Locker", "خزانة الطاقم"), "bench_1": ("Driftwood Bench", "طاولة خشبية"),
    "bench_2": ("Shipwright's Bench", "طاولة صانع السفن"), "bench_3": ("Drydock Bench", "طاولة الحوض الجاف"),
}
TEXT = {
    "entity.hollow:breaker.name": ("Hull Breaker", "كسّارة الحطام"),
    "item.spawn_egg.entity.hollow:breaker.name": ("Hull Breaker", "كسّارة الحطام"),
    "itemGroup.name.hollow": ("Hollowtide", "Hollowtide"),
    "hollow.cat.tools": ("Tools", "أدوات"), "hollow.cat.supplies": ("Supplies", "مؤن"),
    "hollow.cat.parts": ("Parts", "قطع"), "hollow.cat.stations": ("Stations", "محطات"),
    "hollow.ui.time": ("%s s each", "%s ثانية للقطعة"), "hollow.ui.make": ("Make %s", "اصنع %s"),
    "hollow.ui.can": ("Enough for %s", "يكفي لصنع %s"), "hollow.ui.lacking": ("Missing materials", "مواد ناقصة"),
    "hollow.ui.unknown": ("Plan not learned", "المخطط غير معروف"),
    "hollow.ui.study": ("Study it  (%s brass)", "ادرسه  (%s نحاس)"),
    "hollow.ui.study_help": ("Bring one of these and %s brass scrap. The sample is taken apart and lost.",
                             "أحضر واحدة منه و %s خردة نحاس. القطعة ستُفكك ولن تعود."),
    "hollow.ui.back": ("Back", "رجوع"), "hollow.ui.queue": ("Work queue", "قائمة العمل"),
    "hollow.ui.queue_help": ("Pick a job to cancel it. Materials come back.", "اختر عملاً لإلغائه، وستعود المواد."),
    "hollow.ui.queue_empty": ("Nothing in the works.", "لا يوجد عمل حالياً."), "hollow.ui.guide": ("Notes", "ملاحظات"),
    "hollow.err.short": ("Not enough materials.", "المواد لا تكفي."), "hollow.err.tier": ("Needs a better bench.", "تحتاج طاولة أفضل."),
    "hollow.err.plan": ("You don't know this plan.", "لا تعرف هذا المخطط."), "hollow.err.queue": ("The queue is full.", "قائمة العمل ممتلئة."),
    "hollow.err.sample": ("You need one to study.", "تحتاج قطعة لدراستها."), "hollow.err.brass": ("Not enough brass.", "النحاس لا يكفي."),
    "hollow.msg.learned": ("Learned:", "تعلمت:"),
    "hollow.msg.arrive": ("The sea left. It didn't take its wrecks. Open the logbook.", "رحل البحر وترك حطامه. افتح الدفتر."),
    "hollow.edge.near": ("§eBrine storm ahead: %s m", "§eعاصفة ملح أمامك: %s م"),
    "hollow.edge.past": ("§cThe air is brine. Turn back.", "§cالهواء ملح. عُد."),
    "hollow.breaker.on": ("Breaker running", "الكسّارة تعمل"), "hollow.breaker.off": ("Breaker stopped", "الكسّارة متوقفة"),
    "hollow.breaker.empty": ("Hopper empty", "الصف الأول فارغ"), "hollow.breaker.full": ("Tray full", "صف الناتج ممتلئ"),
    "hollow.cmd.edge": ("Show or set the map size", "عرض أو تغيير حجم الخريطة"),
    "hollow.cmd.wreck": ("Nearest wreck", "أقرب حطام"),
    "hollow.guide": (
        "§6Gathering§r\\nHit outcrops and driftwood heaps. A steady rhythm pays more. Logs come down as timber; sneak to keep them whole. Tear up grass for fibre.\\n\\n"
        "§6Salvage§r\\nBreak drums, open lockers. Brass scrap only comes from salvage.\\n\\n"
        "§6Hull breaker§r\\nFound inside wrecks. Fill the top row, hit the machine to start it, take the pieces from the lower rows.\\n\\n"
        "§6Plans§r\\nSome things must be studied first: find one, bring brass to a bench.",
        "§6التجميع§r\\nاضرب الصخور وأكوام الخشب. الضرب بإيقاع ثابت يعطي أكثر. الأشجار تعطي خشباً، وانحنِ إذا أردت الجذع كاملاً. اقطع العشب للألياف.\\n\\n"
        "§6الخردة§r\\nاكسر البراميل وافتح الخزائن. النحاس لا يأتي إلا من الخردة.\\n\\n"
        "§6كسّارة الحطام§r\\nتجدها داخل السفن. ضع الأغراض في الصف الأول، واضرب الآلة لتشغيلها، وخذ الناتج من الصفوف السفلية.\\n\\n"
        "§6المخططات§r\\nبعض الأشياء تحتاج دراسة أولاً: اعثر على قطعة وأحضر النحاس إلى الطاولة."),
}
