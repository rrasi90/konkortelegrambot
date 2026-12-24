// Deterministic taxonomy for all AEL management courses (arshad + PhD).
// 20 course sections -> 50 topics. Every topic id is `<sectionId>.<slug>`.
// Classification is deterministic and auditable: sourceNodeId mapping, course
// default fallback, or exam layout (printed-question blocks / aptitude ranges).

export const TAXONOMY_VERSION = 'all-courses-taxonomy-v1';

export const COURSE_META = {
  english: {
    course_id: 'course.english',
    course_slug: 'english',
    title: 'زبان عمومی و تخصصی (انگلیسی)',
  },
  islamic: {
    course_id: 'course.islamic',
    course_slug: 'islamic',
    title: 'اصول و مبانی مدیریت از دیدگاه اسلام',
  },
  math_stats: {
    course_id: 'course.math_stats',
    course_slug: 'math_stats',
    title: 'ریاضی و آمار',
  },
  management_theories: {
    course_id: 'course.management_theories',
    course_slug: 'management_theories',
    title: 'تئوری‌های مدیریت',
  },
  economics: {
    course_id: 'course.economics',
    course_slug: 'economics',
    title: 'اقتصاد خرد و کلان',
  },
  public_finance: {
    course_id: 'course.public_finance',
    course_slug: 'public_finance',
    title: 'مالیه عمومی و بودجه',
  },
  human_resources: {
    course_id: 'course.human_resources',
    course_slug: 'human_resources',
    title: 'مدیریت منابع انسانی',
  },
  operations_research: {
    course_id: 'course.operations_research',
    course_slug: 'operations_research',
    title: 'تحقیق در عملیات',
  },
  financial_management: {
    course_id: 'course.financial_management',
    course_slug: 'financial_management',
    title: 'مدیریت مالی',
  },
  production: {
    course_id: 'course.production',
    course_slug: 'production',
    title: 'مدیریت تولید',
  },
  marketing: {
    course_id: 'course.marketing',
    course_slug: 'marketing',
    title: 'بازاریابی',
  },
  investment_risk: {
    course_id: 'course.investment_risk',
    course_slug: 'investment_risk',
    title: 'مدیریت سرمایه‌گذاری و ریسک',
  },
  accounting: {
    course_id: 'course.accounting',
    course_slug: 'accounting',
    title: 'حسابداری مالی و صنعتی',
  },
  transportation: {
    course_id: 'course.transportation',
    course_slug: 'transportation',
    title: 'دانش حمل‌ونقل',
  },
  business_transportation: {
    course_id: 'course.business_transportation',
    course_slug: 'business_transportation',
    title: 'دانش مدیریت بازرگانی و حمل‌ونقل',
  },
  publishing: {
    course_id: 'course.publishing',
    course_slug: 'publishing',
    title: 'اصول و مبانی نشر',
  },
  governmental_accounting: {
    course_id: 'course.governmental_accounting',
    course_slug: 'governmental_accounting',
    title: 'حسابداری دولتی',
  },
  phd_specialized: {
    course_id: 'course.phd_specialized',
    course_slug: 'phd_specialized',
    title: 'دروس تخصصی دکتری مدیریت (بخش‌های ترکیبی چتری)',
  },
  phd_aptitude: {
    course_id: 'course.phd_aptitude',
    course_slug: 'phd_aptitude',
    title: 'آزمون استعداد تحصیلی دکتری',
  },
  entrepreneurship: {
    course_id: 'course.entrepreneurship',
    course_slug: 'entrepreneurship',
    title: 'مبانی کارآفرینی',
  },
};

const T = (sectionId, slug, title, summary, keyConcepts, misconceptions) => ({
  topic_id: `${sectionId}.${slug}`,
  slug,
  title,
  summary,
  key_concepts: keyConcepts,
  misconceptions,
});

export const TOPICS_BY_COURSE = {
  english: [
    T(
      'english',
      'language',
      'زبان عمومی و تخصصی مدیریت (انگلیسی)',
      'واژگان عمومی و تخصصی مدیریت و بازاریابی، گرامر آزمونی، ساختارهای جمله و تکنیک‌های درک مطلب و ترجمهٔ متون مدیریتی.',
      ['واژگان و اصطلاحات تخصصی مدیریت', 'گرامر و ساختار جمله', 'درک مطلب و استنباط از متن', 'ترجمه و معادل‌یابی واژه‌ها'],
      [
        'بسنده کردن به ترجمهٔ واژه‌به‌واژه به‌جای فهم مفهوم جمله.',
        'یکسان گرفتن واژه‌های هم‌خانواده در بافت‌های متفاوت مدیریتی.',
      ],
    ),
  ],
  islamic: [
    T(
      'islamic',
      'principles',
      'اصول و مبانی مدیریت از دیدگاه اسلام',
      'مبانی ارزشی مدیریت اسلامی، اخلاق و امانت‌داری در مدیریت، سیرهٔ مدیریتی پیامبر و ائمه، عدالت و انصاف سازمانی و مقایسه با مکاتب مدیریت غربی.',
      ['مدیریت اسلامی و مبانی ارزشی', 'سیرهٔ نبوی و علوی در مدیریت', 'عدالت و انصاف سازمانی', 'اخلاق و امانت‌داری مدیریتی'],
      [
        'یکسان دانستن مدیریت اسلامی با مدیریت غربی به‌همراه افزودن چند آیه.',
        'تصور اینکه عدالت اسلامی فقط به برابری پاداش اشاره دارد.',
      ],
    ),
  ],
  math_stats: [
    T(
      'math_stats',
      'core',
      'ریاضی و آمار',
      'آمار توصیفی، شاخص‌های مرکزی و پراکندگی، احتمال و توزیع‌های احتمال، برآورد و آزمون فرضیه، نمونه‌گیری و محاسبات ریاضی کاربردی در مدیریت.',
      ['آمار توصیفی و شاخص‌های پراکندگی', 'احتمال و توزیع‌های احتمال', 'برآورد و آزمون فرضیه', 'نمونه‌گیری و توزیع نمونه‌ای'],
      [
        'یکسان گرفتن واریانس با انحراف معیار.',
        'فراموش کردن شرط استقلال در ضرب احتمالات.',
      ],
    ),
    T(
      'math_stats',
      'regression',
      'همبستگی و رگرسیون',
      'ضریب همبستگی، معادلهٔ رگرسیون خطی، ضریب تعیین و سهم واریانس تبیین‌شده و آزمون معناداری رابطه.',
      ['ضریب همبستگی پیرسون', 'خط رگرسیون و شیب', 'ضریب تعیین', 'آزمون معناداری رابطه'],
      [
        'تفسیر همبستگی بالا به‌عنوان رابطهٔ علّی.',
        'یکسان گرفتن علامت شیب با قدرت رابطه.',
      ],
    ),
  ],
  management_theories: [
    T(
      'management_theories',
      'structure',
      'ساختار و طراحی سازمان',
      'ابعاد ساختاری، ساختارهای مکانیکی و ارگانیک، تمرکز و رسمیت، طراحی سازمان و نظریه‌های سازمان و مدیریت.',
      ['ابعاد ساختاری و پیچیدگی', 'ساختار مکانیکی و ارگانیک', 'رسمیت و تمرکز', 'طراحی ساختار سازمانی'],
      [
        'یکسان گرفتن ساختار مکانیکی با ساختار ارگانیک در محیط پویا.',
        'تصور اینکه تمرکز بیشتر همیشه به هماهنگی بهتر می‌انجامد.',
      ],
    ),
    T(
      'management_theories',
      'contingency',
      'نظریه‌های اقتضایی و طراحی سازمان',
      'عدم قطعیت محیط، اندازه و فناوری به‌عنوان اقتضائات ساختار، مدل‌های اقتضایی برنز و استاکر، لارنس و لورش و وودوارد.',
      ['اقتضائات محیط و اندازه', 'عدم قطعیت محیطی', 'فناوری و ساختار', 'مدل‌های اقتضایی ساختار'],
      [
        'تصور وجود یک ساختار بهینهٔ واحد برای همهٔ سازمان‌ها.',
        'نادیده گرفتن سازگاری ساختار با محیط در نظریهٔ اقتضایی.',
      ],
    ),
    T(
      'management_theories',
      'culture',
      'فرهنگ سازمانی',
      'فرهنگ سازمانی، مدل‌های فرهنگ (دنیسون، شاین، رابینز)، هویت و ارزش‌های مشترک و نقش فرهنگ در عملکرد سازمان.',
      ['فرهنگ سازمانی و ارزش‌های مشترک', 'مدل دنیسون', 'لایه‌های فرهنگ شاین', 'فرهنگ و عملکرد سازمانی'],
      [
        'یکسان گرفتن فرهنگ سازمانی با جو سازمانی.',
        'تغییر فرهنگ با تغییر شعار و نمادها بدون تغییر رفتارها.',
      ],
    ),
    T(
      'management_theories',
      'leadership',
      'رهبری و نظریه‌های رهبری',
      'تئوری‌های رهبری، سبک‌های رهبری، رهبری موقعیتی و تحول‌آفرین، قدرت و نفوذ و تفاوت مدیریت با رهبری.',
      ['تفاوت رهبری و مدیریت', 'سبک‌های رهبری', 'رهبری موقعیتی و تحول‌آفرین', 'منابع قدرت و نفوذ'],
      [
        'یکسان گرفتن مدیریت با رهبری.',
        'تصور اینکه یک سبک رهبری در همهٔ موقعیت‌ها اثربخش است.',
      ],
    ),
    T(
      'management_theories',
      'decision',
      'تصمیم‌گیری مدیریتی',
      'فرآیند تصمیم‌گیری، تصمیم‌گیری عقلایی و رفتاری، مدل‌های تصمیم‌گیری، عدم قطعیت و سوگیری‌های تصمیم‌گیری.',
      ['مراحل تصمیم‌گیری', 'مدل عقلایی و الگوی اداری', 'شرایط قطعیت و عدم قطعیت', 'سوگیری‌های شناختی'],
      [
        'یکسان گرفتن مدل عقلایی با تصمیم‌گیری واقعی مدیران.',
        'نادیده گرفتن نقش قضاوت و شهود در شرایط عدم قطعیت.',
      ],
    ),
    T(
      'management_theories',
      'motivation',
      'انگیزش و رفتار سازمانی',
      'تئوری‌های انگیزش (مازلو، هرزبرگ، مک‌کللند، انتظار، برابری، هدف‌گذاری) و پیوند انگیزش با عملکرد و رضایت شغلی.',
      ['سلسله‌مراتب نیازها و انگیزش', 'نظریهٔ دو عاملی هرزبرگ', 'نظریهٔ انتظار و برابری', 'هدف‌گذاری و بازخورد'],
      [
        'یکسان گرفتن عامل بهداشتی با عامل انگیزشی در نظریهٔ هرزبرگ.',
        'تصور اینکه افزایش حقوق به‌تنهایی انگیزش بلندمدت می‌سازد.',
      ],
    ),
    T(
      'management_theories',
      'strategic',
      'مدیریت استراتژیک و تفکر استراتژیک',
      'تحلیل سبد کسب‌وکار، ماتریس‌های استراتژیک، مزیت رقابتی، چشم‌انداز و مأموریت و فرآیند مدیریت استراتژیک.',
      ['تحلیل سبد کسب‌وکار', 'مزیت رقابتی و رقابت پورتر', 'چشم‌انداز، مأموریت و هدف', 'سطوح استراتژی'],
      [
        'یکسان گرفتن استراتژی با برنامهٔ عملیاتی کوتاه‌مدت.',
        'تصور اینکه هر تحلیل سبد کسب‌وکار به یک نسخهٔ واحد منتهی می‌شود.',
      ],
    ),
  ],
  economics: [
    T(
      'economics',
      'core',
      'اقتصاد خرد و کلان',
      'عرضه و تقاضا، تعادل بازار، رفتار مصرف‌کننده و تولیدکننده، ساختارهای بازار، درآمد ملی، تورم، بیکاری و سیاست‌های پولی و مالی.',
      ['عرضه، تقاضا و کشش', 'هزینه‌ها و ساختارهای بازار', 'درآمد ملی و حساب‌های ملی', 'تورم، بیکاری و سیاست‌های کلان'],
      [
        'یکسان گرفتن تغییر در تقاضا با تغییر در مقدار تقاضا.',
        'نادیده گرفتن هزینهٔ فرصت در محاسبهٔ سود اقتصادی.',
      ],
    ),
  ],
  public_finance: [
    T(
      'public_finance',
      'core',
      'مالیهٔ عمومی و بودجه',
      'نقش دولت در اقتصاد، کالاهای عمومی، مالیات و اصول مالیات‌بندی، بودجه‌ریزی عمومی و فرآیند بودجه در ایران.',
      ['کالاهای عمومی و شکست بازار', 'اصول مالیات‌بندی و نرخ مالیات', 'انواع بودجه و بودجه‌ریزی', 'کسری بودجه و تأمین مالی دولت'],
      [
        'یکسان گرفتن مالیات تصاعدی با مالیات تناسبی.',
        'تصور اینکه کالای عمومی همیشه از بازار خصوصی تأمین می‌شود.',
      ],
    ),
  ],
  human_resources: [
    T(
      'human_resources',
      'core',
      'مدیریت منابع انسانی',
      'تحلیل شغل، جذب و استخدام، آموزش و توسعه، ارزیابی عملکرد، جبران خدمات، روابط کار و نقش راهبردی مدیریت منابع انسانی.',
      ['تحلیل شغل و شرح شغل', 'جذب، انتخاب و آموزش', 'ارزیابی عملکرد و جبران خدمات', 'روابط کار و نقش راهبردی منابع انسانی'],
      [
        'یکسان گرفتن مصاحبهٔ ساخت‌نیافته با ابزار معتبر انتخاب.',
        'تصور اینکه ارزیابی عملکرد فقط ابزار تنبیه یا پاداش است.',
      ],
    ),
  ],
  operations_research: [
    T(
      'operations_research',
      'linear-programming',
      'برنامه‌ریزی خطی، سیمپلکس و دوگانگی',
      'فرمول‌بندی برنامه‌ریزی خطی، روش سیمپلکس، حل گرافیکی، تحلیل حساسیت، مسئلهٔ دوگان و حمل‌ونقل و تخصیص.',
      ['فرمول‌بندی مدل برنامه‌ریزی خطی', 'روش سیمپلکس و متغیرهای کمکی', 'دوگانگی و قضایای دوگان', 'تحلیل حساسیت و سایهٔ قیمت'],
      [
        'یکسان گرفتن متغیرهای کمکی با متغیرهای مصنوعی.',
        'نادیده گرفتن علامت محدودیت‌ها هنگام نوشتن مدل دوگان.',
      ],
    ),
    T(
      'operations_research',
      'dea-queueing',
      'تحلیل پوششی داده‌ها و صف‌بندی',
      'کارایی نسبی واحدهای تصمیم با تحلیل پوششی داده‌ها (DEA)، مدل‌های CCR و BCC و مبانی نظریهٔ صف و زمان انتظار.',
      ['کارایی نسبی و مرز تولید', 'مدل CCR و BCC در DEA', 'صف و شدت ورود و سرویس', 'زمان انتظار در صف'],
      [
        'یکسان گرفتن کارایی فنی با کارایی مقیاس.',
        'تصور اینکه هر واحد کارا در یک مدل، در همهٔ مدل‌ها کارا می‌ماند.',
      ],
    ),
  ],
  financial_management: [
    T(
      'financial_management',
      'core',
      'مدیریت مالی',
      'ارزش زمانی پول، ریسک و بازده، هزینهٔ سرمایه، ساختار سرمایه، تصمیم‌های سرمایه‌گذاری و بودجه‌بندی سرمایه‌ای و سیاست تقسیم سود.',
      ['ارزش زمانی پول و ارزش فعلی خالص', 'ریسک و بازده و CAPM', 'هزینهٔ سرمایه و ساختار سرمایه', 'تصمیم‌های بودجه‌بندی و تقسیم سود'],
      [
        'یکسان گرفتن نرخ تنزیل با نرخ بازده داخلی.',
        'نادیده گرفتن ارزش زمانی پول در مقایسهٔ پروژه‌ها.',
      ],
    ),
  ],
  production: [
    T(
      'production',
      'core',
      'مدیریت تولید و عملیات',
      'پیش‌بینی تقاضا، برنامه‌ریزی تولید، اقتصاد مقیاس، موجودی و مدل‌های EOQ، کنترل کیفیت، چیدمان و برنامه‌ریزی پروژه.',
      ['پیش‌بینی و برنامه‌ریزی تولید', 'مدل‌های موجودی و EOQ', 'کنترل کیفیت و SPC', 'چیدمان و زمان‌بندی عملیات'],
      [
        'تصور اینکه افزایش اندازهٔ سفارش همیشه هزینهٔ کل موجودی را کم می‌کند.',
        'نادیده گرفتن هزینهٔ نبود موجودی در محاسبهٔ نقطهٔ سفارش.',
      ],
    ),
  ],
  marketing: [
    T(
      'marketing',
      'core',
      'بازاریابی و مدیریت بازاریابی',
      'محیط بازاریابی، رفتار مصرف‌کننده، تقسیم‌بندی، هدف‌گذاری و جایگاه‌یابی، آمیختهٔ بازاریابی، چرخهٔ عمر محصول و ارتباطات بازاریابی.',
      ['تقسیم‌بندی، هدف‌گذاری و جایگاه‌یابی', 'آمیختهٔ بازاریابی و ۴P', 'چرخهٔ عمر محصول', 'رفتار مصرف‌کننده و ارتباطات بازاریابی'],
      [
        'یکسان گرفتن تقسیم‌بندی بازار با جایگاه‌یابی.',
        'تصور اینکه محصول در مرحلهٔ افول همیشه باید کنار گذاشته شود.',
      ],
    ),
    T(
      'marketing',
      'branding',
      'برند و ارزش ویژهٔ برند',
      'ارزش ویژهٔ برند، مدل‌های برند کلر و آکر، هویت و تصویر برند و راهبردهای برندسازی.',
      ['ارزش ویژهٔ برند', 'مدل CBBE کلر', 'هویت و تصویر برند', 'راهبردهای برندسازی'],
      [
        'یکسان گرفتن هویت برند با تصویر برند در ذهن مشتری.',
        'تصور اینکه تبلیغات تنها سازندهٔ ارزش ویژهٔ برند است.',
      ],
    ),
    T(
      'marketing',
      'strategic',
      'بازاریابی استراتژیک و استراتژی رقابتی',
      'تحلیل سبد کسب‌وکار، مزیت رقابتی، استراتژی‌های عمومی رقابت و رویکرد منبع‌محور در بازاریابی.',
      ['سبد کسب‌وکار و ماتریس‌های استراتژیک', 'استراتژی‌های عمومی رقابت', 'مزیت رقابتی', 'رویکرد منبع‌محور'],
      [
        'یکسان گرفتن رهبری هزینه با تفکیک محصول.',
        'نادیده گرفتن تناسب استراتژی بازاریابی با مزیت رقابتی.',
      ],
    ),
  ],
  investment_risk: [
    T(
      'investment_risk',
      'core',
      'مدیریت سرمایه‌گذاری و ریسک',
      'ابزارهای سرمایه‌گذاری، ریسک و بازده، قیمت‌گذاری دارایی‌های سرمایه‌ای، سبد بهینه و مدیریت ریسک مالی و بازار.',
      ['ریسک و بازده دارایی‌ها', 'مدل قیمت‌گذاری دارایی‌های سرمایه‌ای', 'سبد سرمایه‌گذاری و تنوع‌بخشی', 'مدیریت ریسک مالی و بازار'],
      [
        'یکسان گرفتن ریسک سیستماتیک با ریسک غیرسیستماتیک.',
        'تصور اینکه افزایش تعداد اوراق همیشه ریسک سیستماتیک را حذف می‌کند.',
      ],
    ),
  ],
  accounting: [
    T(
      'accounting',
      'core',
      'حسابداری مالی و صنعتی',
      'اصول و مفروضات حسابداری، تجزیه و تحلیل معاملات، صورت‌های مالی، حسابداری بهای تمام‌شده و هزینه‌یابی محصولات.',
      ['اصول و مفروضات حسابداری', 'ثبت معاملات و دفترداری', 'صورت‌های مالی اساسی', 'بهای تمام‌شده و هزینه‌یابی'],
      [
        'یکسان گرفتن جریان وجه نقد با سود حسابداری.',
        'نادیده گرفتن تفاوت هزینهٔ ثابت و متغیر در تصمیم‌های هزینه‌یابی.',
      ],
    ),
  ],
  transportation: [
    T(
      'transportation',
      'core',
      'دانش حمل‌ونقل',
      'حمل‌ونقل جاده‌ای، ریلی، دریایی و هوایی، اقتصاد حمل‌ونقل، ایمنی و ترافیک، لجستیک و مدیریت زنجیرهٔ عرضه.',
      ['حمل‌ونقل و اقتصاد آن', 'حمل‌ونقل جاده‌ای و ایمنی', 'حمل‌ونقل ریلی، دریایی و هوایی', 'لجستیک و زنجیرهٔ عرضه'],
      [
        'یکسان گرفتن لجستیک با حمل‌ونقل صرف.',
        'نادیده گرفتن هزینه‌های خارجی در ارزیابی پروژه‌های حمل‌ونقل.',
      ],
    ),
  ],
  business_transportation: [
    T(
      'business_transportation',
      'core',
      'مدیریت بازرگانی و حمل‌ونقل',
      'مدیریت بازرگانی و تجارت، بازاریابی حمل‌ونقل، مدیریت زنجیرهٔ عرضه، بازرگانی بین‌الملل و قوانین حمل‌ونقل.',
      ['تجارت و بازرگانی بین‌الملل', 'مدیریت زنجیرهٔ عرضه', 'بازاریابی خدمات حمل‌ونقل', 'قوانین و اسناد حمل‌ونقل'],
      [
        'یکسان گرفتن بازرگانی بین‌الملل با حمل‌ونقل بین‌المللی.',
        'نادیده گرفتن اسناد و تعهدات حمل در قراردادهای تجاری.',
      ],
    ),
  ],
  publishing: [
    T(
      'publishing',
      'core',
      'اصول و مبانی نشر',
      'فرآیند نشر کتاب، ویرایش فنی و محتوایی، طراحی و صفحه‌آرایی، مدیریت تولید، حقوق و قراردادهای نشر و توزیع و بازاریابی کتاب.',
      ['فرآیند نشر از تألیف تا توزیع', 'ویرایش و آماده‌سازی کتاب', 'حقوق و قراردادهای نشر', 'توزیع و بازاریابی نشر'],
      [
        'یکسان گرفتن ویرایش فنی با ویرایش محتوایی.',
        'تصور اینکه مجوز نشر جایگزین قرارداد حقوقی ناشر و پدیدآور است.',
      ],
    ),
  ],
  governmental_accounting: [
    T(
      'governmental_accounting',
      'core',
      'حسابداری دولتی',
      'اصول حسابداری دولتی، حسابداری بودجه‌ای و مالی، خزانه‌داری و پرداخت‌ها، اموال دولتی و گزارشگری مالی بخش عمومی.',
      ['اصول حسابداری دولتی', 'حسابداری بودجه‌ای و مالی', 'خزانه‌داری و پرداخت‌ها', 'اموال دولتی و گزارشگری'],
      [
        'یکسان گرفتن حسابداری دولتی با حسابداری بازرگانی.',
        'نادیده گرفتن مبنای نقدی تعدیل‌شده در شناخت درآمد و هزینه.',
      ],
    ),
  ],
  entrepreneurship: [
    T(
      'entrepreneurship',
      'basics',
      'مبانی کارآفرینی',
      'مفهوم و فرآیند کارآفرینی، ویژگی‌های کارآفرین، مدل کسب‌وکار، طرح کسب‌وکار، تأمین مالی و انواع کارآفرینی.',
      ['فرآیند و انواع کارآفرینی', 'ویژگی‌های کارآفرین', 'مدل و طرح کسب‌وکار', 'تأمین مالی کسب‌وکار نوپا'],
      [
        'یکسان گرفتن کارآفرینی با راه‌اندازی کسب‌وکار کوچک.',
        'تصور اینکه طرح کسب‌وکار تضمین‌کنندهٔ موفقیت است.',
      ],
    ),
    T(
      'entrepreneurship',
      'innovation',
      'نوآوری، مدیریت فناوری و منحنی S',
      'منحنی S فناوری، چرخهٔ عمر فناوری، نوآوری باز، انتقال فناوری، تحقیق و توسعه و نوآوری سازمانی.',
      ['منحنی S و چرخهٔ عمر فناوری', 'نوآوری باز و نوآوری سازمانی', 'انتقال فناوری', 'تحقیق و توسعه و راهبرد نوآوری'],
      [
        'تصور اینکه منحنی S برای همهٔ فناوری‌ها یک شکل و طول عمر دارد.',
        'یکسان گرفتن اختراع با نوآوری تجاری‌شده.',
      ],
    ),
  ],
  phd_specialized: [
    T(
      'phd_specialized',
      'stats-and-math',
      'آمار و ریاضی در مدیریت (دکتری)',
      'آمار توصیفی و استنباطی، آزمون فرضیه، همبستگی و رگرسیون، احتمال و مدل‌های کمی در پژوهش مدیریت.',
      ['آمار توصیفی و استنباطی', 'آزمون فرضیه و معناداری', 'همبستگی و رگرسیون', 'مدل‌سازی کمی'],
      ['تفسیر معناداری آماری به‌عنوان معناداری عملی.', 'نادیده گرفتن مفروضات آزمون‌های آماری.'],
    ),
    T(
      'phd_specialized',
      'organization-theory',
      'تئوری‌های سازمان و مدیریت (دکتری)',
      'نظریه‌های سازمان، ساختار، فرهنگ، قدرت و کنترل، نهادگرایی و دیدگاه‌های نوین سازمان.',
      ['ساختار و محیط سازمان', 'فرهنگ و هویت سازمانی', 'قدرت، کنترل و نهادها', 'تئوری‌های سازمان'],
      ['یکسان گرفتن دیدگاه نهادی با اقتضایی.', 'نادیده گرفتن سطح تحلیل در نظریه‌های سازمان.'],
    ),
    T(
      'phd_specialized',
      'islamic-management',
      'مدیریت اسلامی و اخلاق سازمانی (دکتری)',
      'مبانی فلسفی و ارزشی مدیریت اسلامی، اخلاق سازمانی، عدالت و معنویت در سازمان و مقایسه با مکاتب مدیریت.',
      ['مبانی ارزشی مدیریت اسلامی', 'اخلاق سازمانی', 'عدالت و معنویت در سازمان', 'مقایسهٔ مکاتب'],
      ['تقلیل مدیریت اسلامی به مجموعه‌ای از توصیه‌های اخلاقی.', 'نادیده گرفتن تفاوت مبانی فلسفی مکاتب.'],
    ),
    T(
      'phd_specialized',
      'marketing',
      'بازاریابی پیشرفته (دکتری)',
      'رفتار مصرف‌کننده، تحقیقات بازاریابی، راهبردهای بازاریابی، برند و بازارهای بین‌الملل.',
      ['رفتار مصرف‌کننده و تصمیم خرید', 'راهبرد و برنامهٔ بازاریابی', 'برند و ارزش ویژه', 'بازاریابی بین‌الملل'],
      ['یکسان گرفتن سهم بازار با سودآوری.', 'نادیده گرفتن تفاوت بازارهای B2B و B2C.'],
    ),
    T(
      'phd_specialized',
      'strategy',
      'مدیریت استراتژیک (دکتری)',
      'فرآیند مدیریت استراتژیک، تحلیل صنعت و رقابت، مزیت رقابتی، استراتژی‌های سطح کسب‌وکار و شرکت و تغییر استراتژیک.',
      ['تحلیل صنعت و رقابت', 'مزیت رقابتی و رویکرد منبع‌محور', 'استراتژی سطح شرکت و تنوع', 'تغییر و اجرای استراتژی'],
      ['یکسان گرفتن استراتژی شرکت با استراتژی کسب‌وکار.', 'تصور اینکه مزیت رقابتی همیشه پایدار است.'],
    ),
    T(
      'phd_specialized',
      'public-administration',
      'مدیریت دولتی (دکتری)',
      'نظریه‌های سازمان دولتی، مدیریت دولتی نوین، خدمات عمومی، حکمرانی و اصلاحات اداری.',
      ['مدیریت دولتی نوین', 'خدمات عمومی و ارزش عمومی', 'حکمرانی و شبکه‌های سیاستی', 'اصلاحات و ظرفیت اداری'],
      ['یکسان گرفتن مدیریت دولتی با مدیریت خصوصی.', 'تقلیل حکمرانی به ساختار رسمی دولت.'],
    ),
    T(
      'phd_specialized',
      'public-policy',
      'خط‌مشی‌گذاری عمومی (دکتری)',
      'فرآیند خط‌مشی‌گذاری، بازیگران و نهادها، نظریه‌های خط‌مشی، اجرا و ارزیابی خط‌مشی عمومی.',
      ['چرخهٔ خط‌مشی‌گذاری', 'بازیگران و نهادهای سیاستی', 'اجرا و ابزارهای خط‌مشی', 'ارزیابی خط‌مشی'],
      ['یکسان گرفتن تدوین خط‌مشی با اجرای آن.', 'تصور اینکه خط‌مشی فرآیندی خطی و یک‌طرفه است.'],
    ),
    T(
      'phd_specialized',
      'policy-analysis',
      'تحلیل و ارزیابی سیاست عمومی (دکتری)',
      'روش‌های تحلیل سیاست، تحلیل هزینه–فایده، شاخص‌ها و مدل‌های تصمیم‌گیری در سیاست‌گذاری عمومی.',
      ['تحلیل هزینه–فایده و هزینه–اثربخشی', 'مدل‌های تصمیم‌گیری سیاستی', 'شاخص‌ها و سنجش سیاست', 'ارزیابی پیامدها'],
      ['نادیده گرفتن هزینهٔ فرصت در تحلیل سیاست.', 'یکسان گرفتن ستانده با پیامد سیاست.'],
    ),
    T(
      'phd_specialized',
      'operations-research',
      'تحقیق در عملیات و تصمیم‌گیری کمی (دکتری)',
      'برنامه‌ریزی خطی و عدد صحیح، دوگانگی، مدل‌های شبکه، تصمیم‌گیری چندمعیاره و تحلیل پوششی داده‌ها.',
      ['برنامه‌ریزی خطی و دوگانگی', 'برنامه‌ریزی عدد صحیح و شبکه', 'تصمیم‌گیری چندمعیاره', 'تحلیل پوششی داده‌ها'],
      ['یکسان گرفتن جواب سیمپلکس با جواب بهینهٔ عدد صحیح.', 'نادیده گرفتن واحدها در مدل‌های چندمعیاره.'],
    ),
    T(
      'phd_specialized',
      'production-operations',
      'مدیریت تولید و عملیات (دکتری)',
      'راهبرد عملیات، پیش‌بینی، برنامه‌ریزی و کنترل تولید، موجودی، کیفیت و زنجیرهٔ تأمین.',
      ['راهبرد و بهره‌وری عملیات', 'برنامه‌ریزی و کنترل تولید', 'مدیریت موجودی و زنجیرهٔ تأمین', 'مدیریت کیفیت'],
      ['تقلیل بهره‌وری به تولید بیشتر.', 'نادیده گرفتن تناسب راهبرد عملیات با راهبرد کسب‌وکار.'],
    ),
    T(
      'phd_specialized',
      'management-information-systems',
      'سیستم‌های اطلاعات مدیریت (دکتری)',
      'سیستم‌های اطلاعاتی سازمانی، پایگاه داده، هوش تجاری، سیستم‌های پشتیبان تصمیم و مدیریت پروژه‌های فناوری اطلاعات.',
      ['سیستم‌های اطلاعاتی و سطوح سازمان', 'پایگاه داده و مدل‌سازی داده', 'هوش تجاری و پشتیبان تصمیم', 'مدیریت پروژهٔ فناوری اطلاعات'],
      ['یکسان گرفتن سیستم اطلاعاتی با نرم‌افزار صرف.', 'نادیده گرفتن پیوند سیستم اطلاعاتی با راهبرد سازمان.'],
    ),
    T(
      'phd_specialized',
      'knowledge-management',
      'مدیریت دانش و سرمایهٔ فکری (دکتری)',
      'دانش آشکار و ضمنی، تبدیل دانش نوناکا، یادگیری سازمانی، جوامع عمل و سنجش سرمایهٔ فکری.',
      ['دانش آشکار و ضمنی', 'مدل SECI نوناکا', 'یادگیری سازمانی و جوامع عمل', 'سرمایهٔ فکری و سنجش آن'],
      ['یکسان گرفتن داده، اطلاعات و دانش.', 'تصور اینکه مدیریت دانش فقط ذخیرهٔ اسناد است.'],
    ),
    T(
      'phd_specialized',
      'entrepreneurship',
      'کارآفرینی و کسب‌وکارهای نوپا (دکتری)',
      'نظریه‌های کارآفرینی، تشخیص فرصت، مدل کسب‌وکار، تأمین مالی کارآفرینانه و بین‌المللی‌شدن کسب‌وکارهای نوپا.',
      ['تشخیص و ارزیابی فرصت', 'مدل کسب‌وکار و چارچوب‌های آن', 'تأمین مالی و سرمایهٔ مخاطره', 'بین‌المللی‌شدن کسب‌وکار نوپا'],
      ['یکسان گرفتن ایده با فرصت کارآفرینانه.', 'نادیده گرفتن ریسک و عدم قطعیت در مدل کسب‌وکار.'],
    ),
    T(
      'phd_specialized',
      'innovation-systems',
      'نظام‌های نوآوری و توسعهٔ فناوری (دکتری)',
      'نظام‌های ملی و منطقه‌ای نوآوری، سیاست فناوری، شبکه‌های نوآوری، انتقال فناوری و توسعهٔ فناوری.',
      ['نظام ملی و منطقه‌ای نوآوری', 'سیاست فناوری و تحقیق و توسعه', 'شبکه‌های نوآوری و همکاری', 'انتقال و انتشار فناوری'],
      ['یکسان گرفتن تولید علم با نوآوری صنعتی.', 'نادیده گرفتن نقش نهادها در نظام نوآوری.'],
    ),
    T(
      'phd_specialized',
      'investment-and-risk',
      'سرمایه‌گذاری و مدیریت ریسک (دکتری)',
      'ابزارهای مالی، قیمت‌گذاری دارایی‌ها، سبد بهینه، ریسک مالی و ابزارهای مشتقه و پوشش ریسک.',
      ['قیمت‌گذاری دارایی و CAPM', 'سبد بهینه و تنوع‌بخشی', 'ریسک مالی و اندازه‌گیری آن', 'ابزارهای مشتقه و پوشش ریسک'],
      ['یکسان گرفتن بتا با انحراف معیار.', 'تصور اینکه پوشش ریسک ریسک را کاملاً حذف می‌کند.'],
    ),
    T(
      'phd_specialized',
      'capital-markets',
      'بازارها و نهادهای مالی (دکتری)',
      'ساختار بازارهای مالی، ابزارهای بدهی و سهام، نهادهای مالی و نظارت و مقررات بازار سرمایه.',
      ['ساختار بازار پول و سرمایه', 'ابزارهای بدهی و سهام', 'نهادهای مالی و واسطه‌ها', 'نظارت و مقررات بازار'],
      ['یکسان گرفتن بازار اولیه با بازار ثانویه.', 'نادیده گرفتن نقش کارایی اطلاعاتی در قیمت‌گذاری.'],
    ),
    T(
      'phd_specialized',
      'organizational-behavior',
      'رفتار سازمانی و ارتباطات سازمانی (دکتری)',
      'نگرش‌ها و شخصیت، انگیزش و رهبری، گروه‌ها و ارتباطات سازمانی، قدرت و سیاست سازمانی و فرهنگ.',
      ['نگرش، شخصیت و ادراک', 'انگیزش و رهبری در سطح فردی', 'گروه‌ها و ارتباطات سازمانی', 'قدرت و سیاست سازمانی'],
      ['تقلیل رفتار سازمانی به روابط انسانی صرف.', 'نادیده گرفتن سطح تحلیل گروهی و سازمانی.'],
    ),
    T(
      'phd_specialized',
      'advanced-strategy',
      'استراتژی پیشرفته و مزیت رقابتی (دکتری)',
      'رویکردهای پیشرفتهٔ استراتژی، قابلیت‌های پویا، استراتژی رقابتی و همکاری، تنوع و ادغام و تغییر راهبردی.',
      ['قابلیت‌های پویا و رویکرد منبع‌محور', 'استراتژی همکاری و اتحادها', 'تنوع، ادغام و خرید', 'تغییر راهبردی و رهبری استراتژیک'],
      ['یکسان گرفتن قابلیت پویا با مزیت رقابتی فعلی.', 'نادیده گرفتن هزینهٔ سازمانی تنوع و ادغام.'],
    ),
  ],
  phd_aptitude: [
    T(
      'phd_aptitude',
      'verbal',
      'استعداد کلامی (دکتری)',
      'درک متن، استدلال کلامی، ارتباط معنایی واژه‌ها و تحلیل منطقی گزاره‌های زبانی.',
      ['درک مطلب و استنباط', 'روابط معنایی واژه‌ها', 'استدلال کلامی', 'تحلیل منطقی گزاره‌ها'],
      ['بسنده کردن به شباهت لفظی به‌جای رابطهٔ منطقی.', 'نادیده گرفتن قیدها و دامنهٔ گزاره‌ها.'],
    ),
    T(
      'phd_aptitude',
      'quantitative',
      'استعداد کمی و ریاضی (دکتری)',
      'مسائل عددی، تناسب و درصد، جبر، هندسه، آمار مقدماتی و حل مسئله‌های کمی.',
      ['تناسب، درصد و نسبت', 'جبر و معادله', 'هندسه و اندازه‌گیری', 'آمار مقدماتی و استدلال کمی'],
      ['بی‌توجهی به واحدها و مقیاس در مسائل عددی.', 'شتاب در محاسبه و نادیده گرفتن شرط مسئله.'],
    ),
    T(
      'phd_aptitude',
      'analytical',
      'استعداد تحلیلی و استدلال منطقی (دکتری)',
      'استدلال قیاسی و استقرایی، شرط‌های منطقی، مجموعه‌ها، الگوها و حل مسئله‌های تحلیلی.',
      ['استدلال قیاسی و استقرایی', 'گزاره‌های شرطی و عکس نقیض', 'الگوها و دنباله‌ها', 'تحلیل مجموعه‌ها و دسته‌بندی'],
      ['اشتباه گرفتن عکس قاعدهٔ شرطی با خود آن.', 'نادیده گرفتن استثناها در استدلال قیاسی.'],
    ),
  ],
};

// Source-node -> topic slug, per section. Unknown nodes fall back to the
// section default topic with method `course_default_fallback`.
export const NODE_TOPIC_MAP = {
  english: { 'bus.english_eshraghi': 'language' },
  islamic: { 'bus.islamic_moghimi': 'principles' },
  math_stats: {
    'bus.math_stats_ranjbaran_tourani': 'core',
    'stats.scales': 'core',
    'stats.anova': 'core',
    'stats.nonparametric': 'core',
    'stats.regression': 'regression',
  },
  management_theories: {
    'mb.structure': 'structure',
    'mb.contingency': 'contingency',
    'mb.culture': 'culture',
    'mb.leadership': 'leadership',
    'mb.decision': 'decision',
    'mb.ob_motivation': 'motivation',
    'sm.portfolio': 'strategic',
  },
  economics: { 'bus.econ_nazari': 'core' },
  public_finance: { 'fin.public_finance': 'core', 'bus.pubfin_hub': 'core' },
  human_resources: { 'hr.practices_hrm': 'core', 'bus.hr_hub': 'core' },
  operations_research: {
    'ind.or_simplex_duality': 'linear-programming',
    'ind.mcdm_dea_queue': 'dea-queueing',
  },
  financial_management: { 'fin.risk_investment': 'core', 'bus.finmgmt_hub': 'core' },
  production: {
    'ind.pom_eoq_mrp': 'core',
    'ind.mcdm_dea_queue': 'core',
    'mkt.plc': 'core',
    'inno.s_curve': 'core',
    'inno.open_rd_transfer': 'core',
  },
  marketing: {
    'mkt.plc': 'core',
    'mkt.brand': 'branding',
    'sm.portfolio': 'strategic',
    'sm.rbv': 'strategic',
  },
  investment_risk: { 'fin.risk_investment': 'core', 'bus.invrisk_hub': 'core' },
  accounting: { 'fin.accounting': 'core', 'bus.accounting_hub': 'core' },
  transportation: { 'ops.transport': 'core', 'bus.transport_hub': 'core' },
  business_transportation: { 'ops.transport': 'core', 'bus.commerce_transport_hub': 'core' },
  publishing: { 'bus.publishing_principles': 'core' },
  governmental_accounting: { 'fin.accounting': 'core' },
  entrepreneurship: {
    'inno.s-curve': 'innovation',
    'inno.s_curve': 'innovation',
    'bus.entrep_hub': 'basics',
  },
};

export const DEFAULT_TOPIC_SLUG = {
  english: 'language',
  islamic: 'principles',
  math_stats: 'core',
  management_theories: 'structure',
  economics: 'core',
  public_finance: 'core',
  human_resources: 'core',
  operations_research: 'linear-programming',
  financial_management: 'core',
  production: 'core',
  marketing: 'core',
  investment_risk: 'core',
  accounting: 'core',
  transportation: 'core',
  business_transportation: 'core',
  publishing: 'core',
  governmental_accounting: 'core',
  entrepreneurship: 'basics',
  phd_specialized: 'stats-and-math',
  phd_aptitude: 'verbal',
};

// PhD specialized booklets: 16-question blocks, blocks 0..19.
export const PHD_SPECIALIZED_BLOCK_TOPICS = [
  'stats-and-math',
  'organization-theory',
  'islamic-management',
  'marketing',
  'strategy',
  'public-administration',
  'public-policy',
  'policy-analysis',
  'operations-research',
  'production-operations',
  'management-information-systems',
  'knowledge-management',
  'knowledge-management',
  'entrepreneurship',
  'innovation-systems',
  'investment-and-risk',
  'investment-and-risk',
  'capital-markets',
  'organizational-behavior',
  'advanced-strategy',
];
export const PHD_SPECIALIZED_BLOCK_SIZE = 16;

export function phdAptitudeSlug(printedNumber) {
  const n = Number(printedNumber);
  if (!Number.isInteger(n) || n < 1 || n > 25) return null;
  if (n <= 7 || n >= 21) return 'verbal';
  if (n <= 13) return 'quantitative';
  return 'analytical';
}

/**
 * Deterministic classification of one question.
 * @returns {{ topic_id: string, method: string }}
 */
export function classifyQuestion(q) {
  const sectionId = q.courseSectionId;
  const topics = TOPICS_BY_COURSE[sectionId];
  if (!Array.isArray(topics) || topics.length === 0) {
    throw new Error(`Unknown courseSectionId: ${sectionId}`);
  }
  const topicIdFor = (slug) => `${sectionId}.${slug}`;
  const knownSlugs = new Set(topics.map((t) => t.slug));

  if (sectionId === 'phd_specialized') {
    const n = Number(q.bookletQuestionNumber);
    let block = Number.isInteger(n) && n >= 1
      ? Math.floor((n - 1) / PHD_SPECIALIZED_BLOCK_SIZE)
      : 0;
    if (block < 0) block = 0;
    if (block >= PHD_SPECIALIZED_BLOCK_TOPICS.length) block = PHD_SPECIALIZED_BLOCK_TOPICS.length - 1;
    const slug = PHD_SPECIALIZED_BLOCK_TOPICS[block];
    if (!knownSlugs.has(slug)) throw new Error(`Unknown block topic slug ${slug}`);
    return { topic_id: topicIdFor(slug), method: 'exam_block_subject_layout' };
  }

  if (sectionId === 'phd_aptitude') {
    const slug = phdAptitudeSlug(q.bookletQuestionNumber) ?? 'verbal';
    if (!knownSlugs.has(slug)) throw new Error(`Unknown aptitude topic slug ${slug}`);
    return { topic_id: topicIdFor(slug), method: 'exam_section_layout' };
  }

  const nodeMap = NODE_TOPIC_MAP[sectionId] || {};
  const mappedSlug = q.sourceNodeId ? nodeMap[q.sourceNodeId] : undefined;
  if (mappedSlug && knownSlugs.has(mappedSlug)) {
    return { topic_id: topicIdFor(mappedSlug), method: 'source_node_mapping' };
  }
  if (!q.sourceNodeId && topics.length === 1) {
    return { topic_id: topicIdFor(topics[0].slug), method: 'source_node_mapping' };
  }
  const defaultSlug = DEFAULT_TOPIC_SLUG[sectionId];
  if (!knownSlugs.has(defaultSlug)) throw new Error(`Invalid default topic for ${sectionId}`);
  return { topic_id: topicIdFor(defaultSlug), method: 'course_default_fallback' };
}

// Existing authored flashcard nodeId -> topic_id map (cards outside this map are
// skipped and documented in pipeline-status limitations).
export const FLASHCARD_NODE_TOPIC = {
  'mb.structure': 'management_theories.structure',
  'mb.contingency': 'management_theories.contingency',
  'mb.culture': 'management_theories.culture',
  'mb.ob_motivation': 'management_theories.motivation',
  'sm.portfolio': 'marketing.strategic',
  'sm.rbv': 'marketing.strategic',
  'sm.value_chain': 'marketing.strategic',
  'sm.dynamic': 'marketing.strategic',
  'stats.scales': 'math_stats.core',
  'stats.anova': 'math_stats.core',
  'stats.nonparametric': 'math_stats.core',
  'stats.regression': 'math_stats.regression',
  'mkt.plc': 'marketing.core',
  'mkt.consumer': 'marketing.core',
  'mkt.brand': 'marketing.branding',
  'ind.pom_eoq_mrp': 'production.core',
  'ind.mcdm_dea_queue': 'operations_research.dea-queueing',
  'inno.s_curve': 'entrepreneurship.innovation',
  'inno.s-curve': 'entrepreneurship.innovation',
  'inno.open_rd_transfer': 'entrepreneurship.innovation',
  'inno.ambidextrous': 'entrepreneurship.innovation',
  'fin.risk_investment': 'investment_risk.core',
  'fin.markets_institutions': 'investment_risk.core',
  'hr.practices_hrm': 'human_resources.core',
  'hr.ob_leadership': 'human_resources.core',
  'bus.econ_nazari': 'economics.core',
  'bus.islamic_moghimi': 'islamic.principles',
  'ind.or_simplex_duality': 'operations_research.linear-programming',
  'bus.english_eshraghi': 'english.language',
  'lang.phd_readings': 'english.language',
  'bus.finmgmt_hub': 'financial_management.core',
  'bus.accounting_hub': 'accounting.core',
  'bus.transport_hub': 'transportation.core',
  'ops.transport': 'transportation.core',
  'bus.commerce_transport_hub': 'business_transportation.core',
  'bus.publishing_principles': 'publishing.core',
  'fin.public_finance': 'public_finance.core',
  'bus.pubfin_hub': 'public_finance.core',
  'bus.invrisk_hub': 'investment_risk.core',
  'bus.entrep_hub': 'entrepreneurship.basics',
};

export function topicIndex() {
  const map = new Map();
  for (const [sectionId, topics] of Object.entries(TOPICS_BY_COURSE)) {
    const meta = COURSE_META[sectionId];
    if (!meta) throw new Error(`Missing COURSE_META for ${sectionId}`);
    for (const topic of topics) {
      if (map.has(topic.topic_id)) throw new Error(`Duplicate topic_id ${topic.topic_id}`);
      map.set(topic.topic_id, { sectionId, topic, meta });
    }
  }
  return map;
}

export function allTopics() {
  const rows = [];
  for (const [sectionId, topics] of Object.entries(TOPICS_BY_COURSE)) {
    for (const topic of topics) rows.push({ sectionId, topic, meta: COURSE_META[sectionId] });
  }
  return rows;
}
