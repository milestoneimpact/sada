-- فرعُ مسوّدة الشهر في مستودع الحزمة (D-494): `draft/YYYY-MM`.
--
-- ## لماذا
--
-- يُبنى الشهرُ القادم في فرعٍ مؤقّت لا في الفرع المربوط: صدى تفتح الفرعَ من رأس الفرع المربوط، وتكتب فيه ملخّصَ الاستمرار
-- `months/YYYY-MM/00-brief.md`، والوكيلُ يكمل الشهرَ فيه، والدمجُ قرارُ المالك. **صدى لا تكتب في الفرع المربوط أبدًا.**
-- وهذا الجدولُ ذاكرةُ تلك الكتابة لكلّ (منظّمة، شهر): أيُّ فرع، ومن أيّ التزام، وبصمةُ الملخّص، والحال وسببها.
--
-- ## الأعمدة
--
-- - `branch`: اسمُ الفرع (`draft/2027-01`)، و`base_commit`: رأسُ الفرع المربوط الذي فُتح منه.
-- - `brief_sha`: بصمةُ git للملخّص بعد الكتابة، تُرسَل في الكتابة التالية فلا يُدهس تعديلُ الوكيل بلا علم.
-- - `status`: `written` أو `needs_write` (الإذنُ للقراءة وحدها) أو `failed`، و`reason` بالعربيّة بلا رمز.
--
-- إضافيٌّ خالص: جدولٌ جديد، ولا عمودَ يتغيّر في جدولٍ قائم، ولا مفتاحَ أجنبيّ. يُطبَّق قبل نشر الشيفرة.
CREATE TABLE draft_branches (
  org_id      TEXT NOT NULL,
  period      TEXT NOT NULL CHECK (period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  branch      TEXT NOT NULL,
  base_commit TEXT,
  brief_sha   TEXT,
  status      TEXT NOT NULL CHECK (status IN ('written', 'needs_write', 'failed')),
  reason      TEXT,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, period)
);
