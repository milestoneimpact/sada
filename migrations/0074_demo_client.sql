-- «العميلُ التجريبيّ» (D-462).
--
-- ## ما صار (إضافيٌّ خالص)
--
-- - `orgs.is_demo`: علامةُ المنظّمة التجريبيّة التي ينشئها المالكُ ليستكشف بها اللوحة — منشوراتٌ وخطّةٌ ورأيُ عميلٍ مزروعة.
-- - **والقاعدةُ آخرُ طبقةٍ تمنع النشرَ منها** (بعد الواجهة والمسار ومستهلك الطابور): محفّزاتٌ ترفض أن يصير منشورُها
--   `queued` أو `published`، وأن تُكتب له محاولةُ نشر، وأن يُكتب لها سطرٌ في `cost_ledger`، وأن يُخزَّن لها رمزُ منصّة.
--
-- يُطبَّق قبل نشر الشيفرة (الترحيلُ قبل الدالّة): الشيفرةُ تقرأ `is_demo`.
ALTER TABLE orgs ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1));

CREATE TRIGGER demo_posts_no_publish_insert
BEFORE INSERT ON posts
WHEN NEW.status IN ('queued', 'published')
  AND EXISTS (SELECT 1 FROM orgs WHERE id = NEW.org_id AND is_demo = 1)
BEGIN
  SELECT RAISE(ABORT, 'demo_org: the demo client never publishes');
END;

CREATE TRIGGER demo_posts_no_publish_update
BEFORE UPDATE OF status ON posts
WHEN NEW.status IN ('queued', 'published')
  AND EXISTS (SELECT 1 FROM orgs WHERE id = NEW.org_id AND is_demo = 1)
BEGIN
  SELECT RAISE(ABORT, 'demo_org: the demo client never publishes');
END;

CREATE TRIGGER demo_no_publish_attempts
BEFORE INSERT ON publish_attempts
WHEN EXISTS (SELECT 1 FROM orgs WHERE id = NEW.org_id AND is_demo = 1)
BEGIN
  SELECT RAISE(ABORT, 'demo_org: the demo client never publishes');
END;

CREATE TRIGGER demo_no_cost
BEFORE INSERT ON cost_ledger
WHEN EXISTS (SELECT 1 FROM orgs WHERE id = NEW.org_id AND is_demo = 1)
BEGIN
  SELECT RAISE(ABORT, 'demo_org: the demo client never spends');
END;

CREATE TRIGGER demo_no_tokens
BEFORE INSERT ON tokens
WHEN EXISTS (SELECT 1 FROM orgs WHERE id = NEW.org_id AND is_demo = 1)
BEGIN
  SELECT RAISE(ABORT, 'demo_org: the demo client links no accounts');
END;
