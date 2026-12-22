# موجودی منبع Word دفترچه‌ها

**تاریخ:** 2026-12-06 · **ابزار:** `scripts/exams/build-docx-source-registry.mts` · **داده:** `content/exam-sources/docx-manifest.json`

همهٔ اعداد این گزارش از فایل‌های tracked مشتق شده‌اند. هیچ PDF باز نشده و هیچ OCR جدیدی اجرا نشده است. هویت از سربرگ داخل سند خوانده می‌شود، نه از نام فایل؛ تنها استثنای مستند، سال دفترچه‌های زبان عمومی ۱۴۰۰ است که در سربرگ نیست و با هم‌خوانی کد کنترل از نام فایل گرفته می‌شود (`examYearEvidence = filename_derived`).

## ۱. خلاصه

| سنجه | تعداد |
|---|---:|
| فایل Word کشف‌شده | ۷۹ |
| سند canonical | ۴۵ |
| سند variant | ۴ |
| سند تکراری با hash یکسان | ۰ |
| سند ناقص (بدون بازه) | ۳ |
| سند با هویت متناقض | ۲۷ |
| دفترچهٔ استخراج‌شده | ۸۳ |
| ردیف بازهٔ درس | ۳۱۱ |
| دفترچهٔ دارای جدول کلید | ۳۰ |

## ۲. فهرست اسناد

| مسیر | ردهٔ منبع | مقطع | سال | مجموعه | کنترل | وضعیت | اطمینان هویت | دفترچه | بازه |
|---|---|---|---:|---|---|---|---:|---:|---:|
| `docs/exam-ocr/1142/1142-1396.docx` | staging_extract | master | 1396 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1397.docx` | staging_extract | master | 1397 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1398.docx` | staging_extract | master | 1398 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1399.docx` | staging_extract | master | 1399 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1400.docx` | staging_extract | master | 1400 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1401.docx` | staging_extract | master | 1401 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1402.docx` | staging_extract | master | 1402 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1403.docx` | staging_extract | master | 1403 | 1142 | 142A | incomplete | 1 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1404.docx` | staging_extract | master | 1404 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/1142/1142-1405.docx` | staging_extract | master | 1405 | 1142 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1396.docx` | staging_extract | doctorate | 1396 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1397.docx` | staging_extract | doctorate | 1397 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1398.docx` | staging_extract | doctorate | 1398 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1399.docx` | staging_extract | doctorate | 1399 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1400.docx` | staging_extract | doctorate | 1400 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1401.docx` | staging_extract | doctorate | 1401 | 2162 | 1250 | incomplete | 1 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1402.docx` | staging_extract | doctorate | 1402 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1403.docx` | staging_extract | doctorate | 1403 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1404-variant2.docx` | staging_extract | doctorate | 1404 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1404.docx` | staging_extract | doctorate | 1404 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1405-variant2.docx` | staging_extract | doctorate | 1405 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `docs/exam-ocr/2162/2162-1405.docx` | staging_extract | doctorate | 1405 | 2162 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1391.docx` | owner_word | master | 1391 | 1142 | 103D | canonical | 1 | ۱ | ۱۴ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1392.docx` | owner_word | master | 1392 | 1142 | 103A | canonical | 1 | ۱ | ۱۴ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1393.docx` | owner_word | master | 1393 | 1142 | 103A | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1394.docx` | owner_word | master | 1394 | 1142 | 103C | canonical | 1 | ۱ | ۱۷ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1395.docx` | owner_word | master | 1395 | 1142 | 107A | canonical | 1 | ۱ | ۱۷ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1396.docx` | owner_word | master | 1396 | 1142 | 106C | canonical | 1 | ۱ | ۱۷ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1397.docx` | owner_word | master | 1397 | 1142 | 116A | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1398.docx` | owner_word | master | 1398 | 1142 | 716C | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1399.docx` | owner_word | master | 1399 | 1142 | 316A | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1400.docx` | owner_word | master | 1400 | 1142 | 716C | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1401.docx` | owner_word | master | 1401 | 1142 | 517A | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1402.docx` | owner_word | master | 1402 | 1142 | 818C | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1403.docx` | owner_word | master | 1403 | 1142 | 141C | variant | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1404.docx` | owner_word | master | 1404 | 1142 | 519C | canonical | 1 | ۱ | ۱۶ |
| `konkor/master/ارشد مدیریت/word/Azmoon_Arshad_Modiriyat_1142_1405_319A.docx` | owner_word | master | 1405 | 1142 | 319A | canonical | 1 | ۱ | ۱۶ |
| `konkor/phd/English_PhD_1403.docx` | owner_word | doctorate | — | — | UNKNOWN | identity_conflict | 0.25 | ۱ | ۰ |
| `konkor/phd/English_PhD_1404_Full_Text.docx` | owner_word | doctorate | 1404 | — | 920A | canonical | 0.75 | ۱ | ۱ |
| `konkor/phd/English_PhD_1405_OCR_Editable.docx` | owner_word | doctorate | 1405 | — | 720A | canonical | 0.75 | ۱ | ۱ |
| `konkor/phd/Management_PhD_1404.docx` | owner_word | doctorate | — | 2162 | 820 | identity_conflict | 0.75 | ۱ | ۰ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1396_134F.docx` | owner_word | doctorate | 1396 | 2170 | 134F | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1397_134E.docx` | owner_word | doctorate | 1397 | 2170 | 134E | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1398_533A.docx` | owner_word | doctorate | 1398 | 2170 | 533A | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1399_133E.docx` | owner_word | doctorate | 1399 | 2170 | 133E | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1400_333A.docx` | owner_word | doctorate | 1400 | 2170 | 333A | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1401_133F.docx` | owner_word | doctorate | 1401 | 2170 | 133F | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1402_333F.docx` | owner_word | doctorate | 1402 | 2170 | 333F | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1403_623C.docx` | owner_word | doctorate | 1403 | 2170 | 623C | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1404_823A.docx` | owner_word | doctorate | 1404 | 2170 | 823A | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Gardeshgari_2170_1405_623A.docx` | owner_word | doctorate | 1405 | 2170 | 623A | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Karafarini_2169_1396.docx` | owner_word | doctorate | 1396 | 2169 | 133F | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1397.docx` | owner_word | doctorate | 1397 | 2169 | 133E | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1398.docx` | owner_word | doctorate | 1398 | 2169 | 532A | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1399.docx` | owner_word | doctorate | 1399 | 2169 | 132E | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1400.docx` | owner_word | doctorate | 1400 | 2169 | 332A | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1401.docx` | owner_word | doctorate | 1401 | 2169 | 132F | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Karafarini_Ayandepajoohi_Modiriyat_Tech_2169_1402.docx` | owner_word | doctorate | 1402 | 2169 | 332F | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_2107_1395_104D.docx` | owner_word | doctorate | 1395 | 2107 | 104D | canonical | 1 | ۱ | ۳ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1403.docx` | owner_word | doctorate | 1403 | 2162 | 620C، 720C، 750C | variant | 1 | ۳ | ۱۳ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_2162_1404.docx` | owner_word | doctorate | 1404 | 2162 | 820A، 920A، 950A | variant | 1 | ۳ | ۱۳ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1397_D.docx` | owner_word | doctorate | 1397 | 2162 | 126D | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1398_B.docx` | owner_word | doctorate | 1398 | 2162 | 525B | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1399_D.docx` | owner_word | doctorate | 1399 | 2162 | 125D | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1400_B.docx` | owner_word | doctorate | 1400 | 2162 | 325B | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1401_D.docx` | owner_word | doctorate | 1401 | 2162 | 125D | variant | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Modiriyat_Bazargani_Rahbordi_2162_1402_A.docx` | owner_word | doctorate | 1402 | 2162 | 325A | canonical | 1 | ۱ | ۱ |
| `konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1398_801C.docx` | owner_word | doctorate | 1398 | — | 801C | canonical | 0.75 | ۱ | ۳ |
| `konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1400_551C.docx` | owner_word | doctorate | 1400 | — | 551C | canonical | 0.75 | ۱ | ۳ |
| `konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1401_151.docx` | owner_word | doctorate | 1401 | — | 151 | canonical | 0.75 | ۱ | ۳ |
| `konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1403_720C.docx` | owner_word | doctorate | 1403 | — | 720C | canonical | 0.75 | ۱ | ۳ |
| `konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1404_920A.docx` | owner_word | doctorate | 1404 | — | 920A | canonical | 0.75 | ۱ | ۳ |
| `konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1405_720A.docx` | owner_word | doctorate | 1405 | — | 720A | canonical | 0.75 | ۱ | ۳ |
| `konkor/phd/PhD_1402_English_File_1.docx` | owner_word | doctorate | — | — | UNKNOWN | identity_conflict | 0.25 | ۱ | ۰ |
| `konkor/phd/PhD_General_English_1399_OCR.docx` | owner_word | doctorate | 1399 | — | UNKNOWN | identity_conflict | 0.5 | ۱ | ۰ |
| `konkor/phd/PhD_Industrial_Management_1399_OCR.docx` | owner_word | doctorate | 1399 | 2164 | UNKNOWN | identity_conflict | 0.75 | ۱ | ۰ |
| `konkor/phd/PhD_Industrial_Management_1401_OCR.docx` | owner_word | doctorate | — | — | UNKNOWN | identity_conflict | 0.25 | ۱ | ۰ |
| `konkor/phd/PhD_Management_1403_OCR.docx` | owner_word | doctorate | — | 2162 | 620 | identity_conflict | 0.75 | ۱ | ۰ |
| `konkor/phd/PhD_Management_1405_OCR_Editable.docx` | owner_word | doctorate | 1405 | — | 620A | incomplete | 0.75 | ۱ | ۰ |

## ۴. محدودیت‌ها

- فایل‌های OCR-editable دکتری فقط به‌عنوان Word خوانده شده‌اند؛ متن آن‌ها ممکن است نویز OCR داشته باشد و همین در ستون وضعیت/اطمینان دیده می‌شود.
- سندی که جدول بازه ندارد «ناقص» است و بازه برایش ساخته نشده؛ هیچ بازه‌ای حدس زده نشده است.
