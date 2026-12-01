/**
 * GENERATED FILE — دست نزنید.
 *
 * رجیستر دفترچه‌های دکتری مدیریت که از فایل‌های Word رسمی مالک وارد شده‌اند.
 * عمداً جدا از `YEARLY_KONKOR_BOOKLETS` (ارشد) است — ادغام دو سطح پوشش هر دو را
 * خراب می‌کند (سند پوشش §۸ و رجیستر خانوادهٔ کدهای دکتری). موجودی **جزئی** است:
 * ۲۱۶۹ (۱۳۹۶–۱۴۰۲) و چتری ۲۱۶۲ (۱۴۰۳–۱۴۰۴) ثبت شده‌اند؛ هستهٔ ۲۱۶۲ (۱۳۹۶–۱۴۰۲)،
 * کدهای ۲۱۶۳ تا ۲۱۶۸ و ۲۱۷۱، ۲۱۴۳، ۲۱۱۵ و سال ۱۴۰۵ هنوز در این رجیستر نیستند.
 *
 * بازتولید: npm run import:exam-phd-docx
 */

export interface PhdKonkorBooklet {
  /** سال آزمون. */
  year: number;
  /** کد مجموعهٔ امتحانی؛ برای سال‌های ۱۴۰۳ به بعد کد فراگیر ۲۱۶۲ است. */
  examSetCode: string;
  /** شمارهٔ دفترچه در سال چتری (تخصصی/استعداد/زبان)؛ برای تک‌دفترچه‌ای‌ها '1'. */
  bookletNumber: string;
  /** کد کنترل چاپی روی جلد همان دفترچه. */
  bookletControlCode: string;
  /** نقش دفترچه در سال چتری؛ برای تک‌دفترچه‌ای‌ها «specialized». */
  role: 'english' | 'aptitude' | 'specialized';
  title: string;
  totalQuestionsInBooklet: number;
  /** Parsed question paragraphs retained for import-quality diagnostics. */
  parsedQuestionParagraphs?: number;
  /** Number of answer keys extracted from the source DOCX booklet. */
  docxKeyCount?: number;
  durationMinutes: number | null;
  examDate: string | null;
  sections: Array<{ title: string; fromQuestion: number | null; toQuestion: number | null }>;
  declaredVerified: boolean;
  declaredEvidence: string[];
  sourceFile: string;
  sourceSha256: string;
}

export const YEARLY_PHD_BOOKLETS: PhdKonkorBooklet[] = [
  {
    "year": 1397,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "126D",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1396/12/04",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1397_D.docx",
    "sourceSha256": "cb552e86b22a0468900a6df0081273ae1e977506e7e477c291aba7a3747502bb",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1398,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "525B",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1397/12/03",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1398_B.docx",
    "sourceSha256": "348ff55e49b5e65c75e34924b8cdc0595e81c62a5c0276f5392d5ab4f12687d4",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1399,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "125D",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1398/12/09",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1399_D.docx",
    "sourceSha256": "77144b50442e1df40f00fa94cb719c8c20c061d857cbf8e370b9aeeccad8adf0",
    "docxKeyCount": 78,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1400,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "325B",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1399/12/15",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1400_B.docx",
    "sourceSha256": "d036d5763b376ff125b85fe0789e3708196e3d9855cd342a9c6ed0a1674ec3e9",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1401,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "125D",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1400/12/06",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1401_D.docx",
    "sourceSha256": "d70b995fe71e6ecbb1b6d8f0a0c63d832e126b1b4f7a225bb979bc10783dd73d",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1402,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "325A",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 70,
    "parsedQuestionParagraphs": 70,
    "durationMinutes": null,
    "examDate": "صبح پنج‌شنبه 1401/12/11",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1402_A.docx",
    "sourceSha256": "04924b7a597f39a9b8a612c671f41c64a3be12b1a875e9a55fcbe3ad7e54d324",
    "docxKeyCount": 70,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 10
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 11,
        "toQuestion": 30
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 31,
        "toQuestion": 40
      },
      {
        "title": "بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته",
        "fromQuestion": 41,
        "toQuestion": 70
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1403,
    "examSetCode": "2162",
    "bookletNumber": "3",
    "bookletControlCode": "620C",
    "role": "specialized",
    "title": "",
    "totalQuestionsInBooklet": 320,
    "parsedQuestionParagraphs": 320,
    "durationMinutes": null,
    "examDate": "عصر جمعه 1402/12/04",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1403.docx",
    "sourceSha256": "0eda45b5e7cfb32c26568e1a12afcbedab399cf54e7fcf383ba0d456eea3fa4e",
    "docxKeyCount": 160,
    "sections": [
      {
        "title": "(تخصصی) - بخش اول: آمار و کاربرد آن در مدیریت، مبانی سازمان و مدیریت، اصول و مبانی مدیریت از دیدگاه اسلام (سؤالات 1 تا 40)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "(تخصصی) - بخش دوم: بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته (سؤالات 41 تا 80)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "(تخصصی) - بخش سوم: نظریه‌ها و مبانی مدیریت دولتی - نظریه‌ها و مبانی خط‌مشی‌گذاری دولتی (سؤالات 81 تا 120)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "(تخصصی) - بخش چهارم: تحقیق در عملیات پیشرفته - مدیریت تولید و عملیات پیشرفته (سؤالات 121 تا 160)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "(تخصصی) - بخش پنجم: سیستم‌های اطلاعات مدیریت پیشرفته - مدیریت دانش (سؤالات 161 تا 200)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "(تخصصی) - بخش ششم: نظریه‌های کارآفرینی - تئوری‌های نوآوری - مدیریت استراتژیک پیشرفته (سؤالات 201 تا 240)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "(تخصصی) - بخش هفتم: ریسک و مدیریت سرمایه‌گذاری - بازارها و نهادهای مالی (سؤالات 241 تا 280)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "(تخصصی) - بخش هشتم: مدیریت ارتباط و رفتار سازمانی - مدیریت استراتژیک (سؤالات 281 تا 320)",
        "fromQuestion": null,
        "toQuestion": null
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1403,
    "examSetCode": "2162",
    "bookletNumber": "2",
    "bookletControlCode": "750C",
    "role": "aptitude",
    "title": "آزمون استعداد تحصیلی (کد کنترل 750C - ۲۵ سؤال - ۵۰ دقیقه)",
    "totalQuestionsInBooklet": 25,
    "parsedQuestionParagraphs": 30,
    "durationMinutes": 50,
    "examDate": "عصر جمعه 1402/12/04",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1403.docx",
    "sourceSha256": "0eda45b5e7cfb32c26568e1a12afcbedab399cf54e7fcf383ba0d456eea3fa4e",
    "docxKeyCount": 25,
    "sections": [
      {
        "title": "درک مطلب (سؤالات 1 تا 7)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "استعداد کمی و ریاضیاتی (سؤالات 8 تا 13)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "توانایی تحلیلی (سؤالات 14 تا 20)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "بخش چهارم - الف: استعداد منطقی (سؤالات 21 تا 25 - ویژه غیر فنی و مهندسی)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "بخش چهارم - ب: استعداد تجسمی (سؤالات 21 تا 25 - ویژه گروه فنی و مهندسی)",
        "fromQuestion": null,
        "toQuestion": null
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1403,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "720C",
    "role": "english",
    "title": "زبان انگلیسی - عمومی (کد کنترل 720C - ۴۰ سؤال - ۴۰ دقیقه)",
    "totalQuestionsInBooklet": 40,
    "parsedQuestionParagraphs": 40,
    "durationMinutes": 40,
    "examDate": "عصر جمعه 1402/12/04",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1403.docx",
    "sourceSha256": "0eda45b5e7cfb32c26568e1a12afcbedab399cf54e7fcf383ba0d456eea3fa4e",
    "docxKeyCount": 40,
    "sections": [],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1404,
    "examSetCode": "2162",
    "bookletNumber": "1",
    "bookletControlCode": "920A",
    "role": "english",
    "title": "زبان انگلیسی - عمومی (کد کنترل 920A - ۴۰ سؤال - ۴۰ دقیقه)",
    "totalQuestionsInBooklet": 40,
    "parsedQuestionParagraphs": 40,
    "durationMinutes": 40,
    "examDate": "عصر پنج‌شنبه 1403/12/02",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1404.docx",
    "sourceSha256": "947745664736afc9b2eeef2e9c43ae5b5e4fca7eb7a5aaebf28db2e18040dfca",
    "docxKeyCount": 0,
    "sections": [],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1404,
    "examSetCode": "2162",
    "bookletNumber": "2",
    "bookletControlCode": "950A",
    "role": "aptitude",
    "title": "آزمون استعداد تحصیلی (کد کنترل 950A - ۲۵ سؤال - ۵۰ دقیقه)",
    "totalQuestionsInBooklet": 25,
    "parsedQuestionParagraphs": 30,
    "durationMinutes": 50,
    "examDate": "عصر پنج‌شنبه 1403/12/02",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1404.docx",
    "sourceSha256": "947745664736afc9b2eeef2e9c43ae5b5e4fca7eb7a5aaebf28db2e18040dfca",
    "docxKeyCount": 0,
    "sections": [
      {
        "title": "درک مطلب (سؤالات 1 تا 7)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "استعداد کمی و ریاضیاتی (سؤالات 8 تا 13)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "توانایی تحلیلی (سؤالات 14 تا 20)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "بخش چهارم - الف: استعداد منطقی (سؤالات 21 تا 25 - ویژه غیر فنی و مهندسی)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "بخش چهارم - ب: استعداد تجسمی (سؤالات 21 تا 25 - ویژه گروه فنی و مهندسی)",
        "fromQuestion": null,
        "toQuestion": null
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1404,
    "examSetCode": "2162",
    "bookletNumber": "3",
    "bookletControlCode": "820A",
    "role": "specialized",
    "title": "",
    "totalQuestionsInBooklet": 320,
    "parsedQuestionParagraphs": 320,
    "durationMinutes": null,
    "examDate": "عصر پنج‌شنبه 1403/12/02",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1404.docx",
    "sourceSha256": "947745664736afc9b2eeef2e9c43ae5b5e4fca7eb7a5aaebf28db2e18040dfca",
    "docxKeyCount": 160,
    "sections": [
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش اول: آمار و کاربرد آن در مدیریت، مبانی سازمان و مدیریت، اصول و مبانی مدیریت از دیدگاه اسلام (سؤالات 1 تا 40)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش دوم: بازاریابی و مدیریت بازار پیشرفته - مدیریت استراتژیک پیشرفته (سؤالات 41 تا 80)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش سوم: نظریه‌ها و مبانی مدیریت دولتی - نظریه‌ها و مبانی خط‌مشی‌گذاری دولتی (سؤالات 81 تا 120)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش چهارم: تحقیق در عملیات پیشرفته - مدیریت تولید و عملیات پیشرفته (سؤالات 121 تا 160)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش پنجم: سیستم‌های اطلاعات مدیریت پیشرفته - مدیریت دانش (سؤالات 161 تا 200)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش ششم: نظریه‌های کارآفرینی - تئوری‌های نوآوری - مدیریت استراتژیک پیشرفته (سؤالات 201 تا 240)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش هفتم: ریسک و مدیریت سرمایه‌گذاری - بازارها و نهادهای مالی (سؤالات 241 تا 280)",
        "fromQuestion": null,
        "toQuestion": null
      },
      {
        "title": "دروس تخصصی مدیریت (کد کنترل 820A) - بخش هشتم: مدیریت ارتباط و رفتار سازمانی - مدیریت استراتژیک (سؤالات 281 تا 320)",
        "fromQuestion": null,
        "toQuestion": null
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1396,
    "examSetCode": "2169",
    "bookletNumber": "1",
    "bookletControlCode": "133F",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1395/12/06",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Karafarini_2169_1396.docx",
    "sourceSha256": "4d9d7ec91bc80f306df036936f37e7df348f64e0aff848b3aebaab06c199eeb1",
    "docxKeyCount": 0,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 13
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 14,
        "toQuestion": 30
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 31,
        "toQuestion": 40
      },
      {
        "title": "نظریه‌های کارآفرینی",
        "fromQuestion": 41,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1397,
    "examSetCode": "2169",
    "bookletNumber": "1",
    "bookletControlCode": "133E",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1396/12/04",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1397.docx",
    "sourceSha256": "5045723fca4ce57daadceaf46bdb002d4adbca1a5c2f5bda60f9711942c93266",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "نظریه‌های کارآفرینی، تئوری‌های نوآوری و مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1398,
    "examSetCode": "2169",
    "bookletNumber": "1",
    "bookletControlCode": "532A",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1397/12/03",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1398.docx",
    "sourceSha256": "26324dafc1559e2b302144b9942e45d8c18055eb63d678615891b1eb4c6e6b1d",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "نظریه‌های کارآفرینی، تئوری‌های نوآوری و مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1399,
    "examSetCode": "2169",
    "bookletNumber": "1",
    "bookletControlCode": "132E",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1398/12/09",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1399.docx",
    "sourceSha256": "1790fd55aa96614068686b02e19cc8c1212356546b30e1ebdc3e504a1e2669fd",
    "docxKeyCount": 0,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "نظریه‌های کارآفرینی، تئوری‌های نوآوری و مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1400,
    "examSetCode": "2169",
    "bookletNumber": "1",
    "bookletControlCode": "332A",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1399/12/15",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1400.docx",
    "sourceSha256": "d324de5985afe0697526b4f7806cad76312a44d92e133dc4eec9280192db2fbf",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "نظریه‌های کارآفرینی، تئوری‌های نوآوری و مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1401,
    "examSetCode": "2169",
    "bookletNumber": "1",
    "bookletControlCode": "132F",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 80,
    "parsedQuestionParagraphs": 80,
    "durationMinutes": 120,
    "examDate": "صبح جمعه 1400/12/06",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1401.docx",
    "sourceSha256": "c3c8888de72d269ea6adefb5b886b51a197585d4987bd937e452f00f7426fa50",
    "docxKeyCount": 80,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 16
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 17,
        "toQuestion": 32
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 33,
        "toQuestion": 44
      },
      {
        "title": "نظریه‌های کارآفرینی، تئوری‌های نوآوری و مدیریت استراتژیک پیشرفته",
        "fromQuestion": 45,
        "toQuestion": 80
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  },
  {
    "year": 1402,
    "examSetCode": "2169",
    "bookletNumber": "1",
    "bookletControlCode": "332F",
    "role": "specialized",
    "title": "دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)",
    "totalQuestionsInBooklet": 70,
    "parsedQuestionParagraphs": 70,
    "durationMinutes": null,
    "examDate": "صبح پنج‌شنبه 1401/12/11",
    "sourceFile": "konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1402.docx",
    "sourceSha256": "bd035d9696bcd394914945e77db4d95c51b5262be8022e8a6abdd7d6c60fc541",
    "docxKeyCount": 70,
    "sections": [
      {
        "title": "آمار و کاربرد آن در مدیریت",
        "fromQuestion": 1,
        "toQuestion": 10
      },
      {
        "title": "مبانی سازمان و مدیریت",
        "fromQuestion": 11,
        "toQuestion": 30
      },
      {
        "title": "اصول و مبانی مدیریت از دیدگاه اسلام",
        "fromQuestion": 31,
        "toQuestion": 40
      },
      {
        "title": "نظریه‌های کارآفرینی، تئوری‌های نوآوری و مدیریت استراتژیک پیشرفته",
        "fromQuestion": 41,
        "toQuestion": 70
      }
    ],
    "declaredVerified": true,
    "declaredEvidence": [
      "سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند."
    ]
  }
];
