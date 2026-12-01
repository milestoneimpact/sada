-- «رابطُ العميل الدائم» (D-460).
--
-- ## ما كان
--
-- رابطُ الموافقة (D-353، `review_links`) لخطّةٍ بعينها ولأربعة عشر يومًا: كلُّ خطّةٍ جديدة رابطٌ جديد يُنسخ ويُرسَل، ومن ضاع
-- منه الرابطُ لا يعود إلّا برسالةٍ من المالك.
--
-- ## ما صار (إضافيٌّ خالص)
--
-- - `client_links`: رابطٌ واحدٌ نافذٌ لكلّ عميل (منظّمة) يفتح **أحدثَ خطّةٍ له** أيًّا كانت. تُحفظ بصمتُه (SHA-256) لا رمزُه،
--   ويُدوَّر (يُلغى القديمُ ويُنشأ جديد) ويُلغى. و`opened_at` آخرُ فتحٍ ليقول المالكُ «لم يُفتح منذ N يومًا»، و`reminded_at`
--   آخرُ تذكيرٍ أرسله.
-- - `client_contacts`: بريدُ العميل الذي سجّله المالك (وهاتفُه لرابط واتساب) — لا كلمةَ مرور، والبريدُ وحده باب العودة.
-- - `client_entries`: رابطُ دخولٍ إلى ذلك البريد، بصمتُه لا رمزُه، لسبعة أيّام، ويسقط بإلغاء الرابط الدائم.
--
-- يُطبَّق قبل نشر الشيفرة (الترحيلُ قبل الدالّة).
CREATE TABLE client_links (
  id           TEXT PRIMARY KEY,
  org_id       TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  created_by   TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at   TEXT,
  opened_at    TEXT,
  reminded_at  TEXT
);
CREATE INDEX idx_client_links_org ON client_links (org_id, revoked_at);

CREATE TABLE client_contacts (
  org_id      TEXT PRIMARY KEY,
  email       TEXT,
  phone       TEXT,
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_client_contacts_email ON client_contacts (email);

CREATE TABLE client_entries (
  token_hash  TEXT PRIMARY KEY,
  link_id     TEXT NOT NULL REFERENCES client_links(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT NOT NULL
);
CREATE INDEX idx_client_entries_link ON client_entries (link_id);
