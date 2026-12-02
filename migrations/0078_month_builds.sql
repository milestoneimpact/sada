-- بناءُ الشهر في صدى (D-502): زرٌّ واحدٌ يكتب الشهرَ كاملًا في فرع `draft/YYYY-MM`.
--
-- ## لماذا
--
-- النداءُ مدفوع ويطول (ثلاثةُ نداءاتٍ للنموذج)، فيجري في الطابور، وهذا الجدولُ حالُه: ما طلبه المالك، وبكم قُدّر، وكم كلّف فعلًا،
-- وإلى أيّ التزامٍ كُتب، أو لماذا تعثّر. والصفُّ يُحجز بمقارنةٍ وتبديل قبل أوّل نداء، فإعادةُ الرسالة لا تدفع مرّتين (D-004).
--
-- ## الأعمدة
--
-- - `status`: `queued` ثمّ `running` ثمّ `written` أو `failed`.
-- - `estimate` تقديرُ الكلفة الذي وافق عليه المالك بالدولار، و`cost` ما سُجّل فعلًا في `cost_ledger` (D-008).
-- - `note` طلبُ المالك بكلماته، و`commit_sha` التزامُ الفرع، و`problems` ما قاله الفحصُ (JSON)، و`reason` سببُ التعثّر بالعربيّة.
--
-- إضافيٌّ خالص: جدولٌ جديد بلا مفتاحٍ أجنبيّ. يُطبَّق قبل نشر الشيفرة.
CREATE TABLE month_builds (
  id          TEXT PRIMARY KEY,
  org_id      TEXT NOT NULL,
  period      TEXT NOT NULL CHECK (period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  status      TEXT NOT NULL CHECK (status IN ('queued', 'running', 'written', 'failed')),
  note        TEXT NOT NULL DEFAULT '',
  estimate    REAL NOT NULL DEFAULT 0,
  cost        REAL NOT NULL DEFAULT 0,
  commit_sha  TEXT,
  problems    TEXT,
  reason      TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX month_builds_org_period ON month_builds (org_id, period, created_at);
