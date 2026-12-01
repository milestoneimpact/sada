-- تفضيلاتُ العرض لكلّ مساحة عمل — D-484.
--
-- إضافيٌّ خالص: ثلاثةُ أعمدةٍ تقبل الفراغ على `orgs` (مساحةُ العمل).
-- - `currency`: عملةُ العرض لمالك الوكالة ('SAR' افتراضًا). الدفترُ `cost_ledger` يبقى بالدولار.
-- - `usd_to_sar`: سعرُ التحويل للعرض وحده (3.75 ربطُ الريال).
-- - `numerals`: 'latn' أو 'arab' — نظامُ الأرقام في التقرير والتواريخ.
--
-- يُطبَّق قبل نشر الشيفرة (الترحيلُ قبل الدالّة).
ALTER TABLE orgs ADD COLUMN currency TEXT DEFAULT 'SAR';
ALTER TABLE orgs ADD COLUMN usd_to_sar REAL DEFAULT 3.75;
ALTER TABLE orgs ADD COLUMN numerals TEXT DEFAULT 'latn';
