-- هويّةُ الوكالة على صفحة العميل (`/r` و`/c`) — D-478.
--
-- إضافيٌّ خالص: ثلاثةُ أعمدةٍ تقبل الفراغ على `orgs`. ما لم تُملأ تبقى الصفحةُ باسم المنظّمة كما كانت.
-- - `brand_name`: الاسمُ الذي يراه العميلُ في الرأس.
-- - `brand_logo_url`: شعارٌ بعنوان https.
-- - `brand_whatsapp`: رقمُ واتساب الوكالة (أرقامٌ فقط حين يُقرأ) لرابط «راسلنا على واتساب».
--
-- يُطبَّق قبل نشر الشيفرة (الترحيلُ قبل الدالّة).
ALTER TABLE orgs ADD COLUMN brand_name TEXT;
ALTER TABLE orgs ADD COLUMN brand_logo_url TEXT;
ALTER TABLE orgs ADD COLUMN brand_whatsapp TEXT;
