# حقائق المنصّات — متحقَّق منها

> تاريخ التحقّق: 2026-09-02. الأسعار والصلاحيات تتغيّر؛ هذا الملفّ يُحدَّث عند
> كلّ تغيير مع تاريخه. موقعا `developer.x.com` و`learn.microsoft.com` كانا
> محجوبين من بيئة التحقّق، فاعتُمد على أدلّة 2026 المستقلّة الناقلة عن الوثائق
> الرسمية. ما لم يُؤكَّد مكتوبٌ صراحةً «غير مؤكَّد».

## LinkedIn

| البند | الحقيقة | المصدر |
|---|---|---|
| النشر على الحساب الشخصي | منتج `Share on LinkedIn` ذاتيّ الخدمة يمنح `w_member_social` بلا مراجعة | Blotato posting guide · Zernio |
| النطاقات للحساب الشخصي | `openid profile w_member_social` مع `Sign In with LinkedIn using OpenID Connect` | Blotato |
| أنواع المنشورات | نصّ، صورة، فيديو، مستند، متعدّد الصور، استطلاع، مقال | Microsoft Learn (Posts API) |
| النشر على صفحة شركة | يتطلّب `Community Management API` و`w_organization_social` | Microsoft Learn |
| شروط طلب الوصول | بريد عمل موثَّق، اسم قانوني، عنوان مسجَّل، موقع، سياسة خصوصية، وتصديق Super Admin للصفحة | singhamandeep.com · connectsafely |
| Development Tier | 500 طلب للتطبيق يوميّاً، 100 للعضو | Microsoft Learn migration guide |
| الترقية إلى Standard | تسجيل شاشة يُظهر OAuth كاملاً والنشر؛ المهلة 12 شهراً وإلا يُسحَب الوصول | singhamandeep.com |
| الرسوم | لا رسوم لكلّ منشور؛ الحدود بالطلبات | Blotato pricing |
| الترويسة الإلزامية | `LinkedIn-Version: YYYYMM` في كلّ طلب مُصدَّر | Blotato |
| الرموز | `access_token` 60 يوماً؛ `refresh_token` 365 يوماً للتطبيقات المخوَّلة | وثائق OAuth (غير مؤكَّد للتاريخ الحالي) |

## X

| البند | الحقيقة | المصدر |
|---|---|---|
| نموذج التسعير | دفع بالاستخدام عبر رصيد مسبق؛ لا اشتراك ولا حدّ أدنى | docs.x.com pricing · opentweet |
| إنشاء منشور (نصّ أو وسائط) | 0.015 دولار للطلب | docs.x.com · Blotato |
| إنشاء منشور يحوي رابطاً | 0.200 دولار للطلب | docs.x.com · Blotato |
| قراءة مورد مملوك | 0.001 دولار للمورد | opentweet |
| قراءة منشور طرف ثالث | نحو 0.005 دولار | Blotato |
| رفع الوسائط | **غير مؤكَّد** — يُقرأ من Developer Console | — |
| المطوّرون الجدد | لا Basic ولا Pro؛ قسيمة اختبار صغيرة لمرّة واحدة | opentweet |
| آخر تغيير سعري | 20 أبريل 2026، أُعلن في منتدى المطوّرين لا في بيان | Blotato |
| OAuth | 2.0 مع PKCE؛ النطاقات `tweet.read tweet.write users.read offline.access` | وثائق X (غير مؤكَّد للتاريخ الحالي) |

## نتائج تصميمية مباشرة

1. الثريد يُحاسَب بعدد منشوراته لا كوحدة.
2. الرابط في X يكلّف 13 ضعف المنشور العاديّ؛ لذلك `has_url` يُحسَب بالشيفرة ويُعرَض قبل الاعتماد.
3. التكلفة تُقرأ من كلّ استجابة وتُسجَّل في `cost_ledger`، ولا تُفترَض من هذا الملفّ.
4. طلب `Community Management API` يُقدَّم في اليوم الأوّل، ولا يُبنى عليه شيء قبل اعتماده.

## ما بُنيت عليه الشيفرة — ويُصحَّح عند أوّل دورة حقيقية

أُضيف 2026-09-03. القيم في `src/lib/oauth/providers.ts`، موضعٌ واحد لا أكثر:

| المنصّة | النهاية | القيمة المفترَضة | حالتها |
|---|---|---|---|
| LinkedIn | authorize | `https://www.linkedin.com/oauth/v2/authorization` | مستقرّة منذ سنين |
| LinkedIn | token | `https://www.linkedin.com/oauth/v2/accessToken` | مستقرّة |
| LinkedIn | الهوية | `https://api.linkedin.com/v2/userinfo` | OIDC، يعيد `sub` |
| LinkedIn | الترويسة | `LinkedIn-Version: 202606` | تُرفَع يدوياً بعد قراءة ملاحظات التغيير |
| X | authorize | `https://x.com/i/oauth2/authorize` | **غير مؤكَّدة** |
| X | token | `https://api.x.com/2/oauth2/token` | **غير مؤكَّدة** |
| X | الهوية | `https://api.x.com/2/users/me` | **غير مؤكَّدة** |

مصادقة نهاية الرمز تختلف: LinkedIn يقبل `client_secret` في الجسم، وX يوجب
ترويسة `Basic`. وكلاهما يمرّ بـ PKCE في صدى — X لأنّه يوجبه، وLinkedIn لأنّ
المسار واحد ولا يتشعّب بحالتين.

الثلاثة الموسومة «غير مؤكَّدة» تُثبتها أوّل دورة OAuth حقيقية، والمهمّة
`M-04` تطلب التحقّق منها قبلها.

## ما قِيس من نهاية رمز LinkedIn — حرفا

أُضيف 2026-09-06 بعد قياسٍ حيّ على تطبيق المالك.

| ما أُرسل | ما عاد |
|---|---|
| `client_credentials` + سرٌّ خاطئ | `invalid_client` · «Client authentication failed» |
| `client_credentials` + معرّفٌ مجهول | `invalid_client_id` · «The passed in client_id is invalid …» |
| `client_credentials` + **تطبيقٌ بلا منحة رموز التطبيقات** | `access_denied` · «This application is not allowed to create application tokens» |
| `authorization_code` + رمزٌ باطل | `invalid_request` · «Unable to retrieve access token: authorization code not found» |

**وثلاثةُ أحكامٍ تُستخرَج من هذا الجدول:**

1. **الرمزُ يُفحَص قبل السرّ** في منحة `authorization_code` — فجوابُ الرمز
   الباطل يعود **سواءٌ صحَّ السرُّ أم لم يصحّ**، ولا يميّز.
2. **`access_denied` خطأُ منتَجٍ لا خطأُ توثيق** — يعود بالنصّ نفسِه لأيّ
   سرّ. **وقراءتُه جوازا كذبٌ صريح** (D-076).
3. فحصُ الزوج بمنحة `client_credentials` **لا يحكم لتطبيقٍ بلا هذا
   المنتَج**. والبرهانُ الوحيد نجاحُ الربط.

## عقدُ رفع YouTube — مقروءٌ من وثيقة Google لا من الذاكرة

أُضيف 2026-09-06. المصدرُ **آليّ**: `discovery/v1/apis/youtube/v3/rest`
— وهي الوثيقةُ التي تولّد منها Google عملاءَها، فلا تشيخ عن الواجهة.

| القيمة | ما قرأتُه | كيف تُعاد قراءتُه |
|---|---|---|
| المسار | `youtube/v3/videos` · `POST` | `resources.videos.methods.insert.path` |
| الرفعُ المستأنَف | `/resumable/upload/youtube/v3/videos` | `…insert.mediaUpload.protocols.resumable` |
| الرفعُ البسيط | `/upload/youtube/v3/videos` | `…protocols.simple` |
| المعامل الإلزاميّ | `part` | `…parameterOrder` |
| النطاق | `…/auth/youtube.upload` | `…insert.scopes` |
| السقف | ‏٢٥٦ غيغابايت | `…mediaUpload.maxSize` |
| المقبول | `video/*` · `application/octet-stream` | `…mediaUpload.accept` |

**وما في `providers.ts` صحيحٌ ومقيس:**

    https://www.googleapis.com/upload/youtube/v3/videos
      ?uploadType=resumable&part=snippet,status

نُودي بلا إذنٍ فردّ **401** (فالمسار موجود)، وبـ`uploadType` مخترَعٍ ردّ
**400** — **فالمعاملُ يُفحَص فعلا**، وليس مُهمَلا يُظنّ مقبولا.

**والنطاقُ الذي نطلبه هو الذي يوجبه الرفع** — طُوبق حرفا.

### وأُعيدت القراءةُ في 2026-09-07 (D-096)

قِيست الوثيقةُ الآليّةُ نفسُها مرّةً أخرى قبل بناء السائق، فطابقت حرفا.
وزيد عليها ما يلزم الرفع:

| القيمة | ما قُرئ | الموضع |
|---|---|---|
| السرّيّة | `public` · `unlisted` · `private` | `schemas.VideoStatus.privacyStatus.enum` |
| صغارُ المشاهدين | `selfDeclaredMadeForKids` | `schemas.VideoStatus` |
| القسم | `categoryId` نصّا | `schemas.VideoSnippet` |

وقِيس المسارُ حيّا مرّةً أخرى: **٤٠١** بلا إذن، و**٤٠٠** بـ`uploadType`
مخترَع.

**وما ليس في الوثيقة الآليّة يبقى موسوما:**

| القيمة | مصدرُها | لماذا لا تُقاس |
|---|---|---|
| العنوان ‏١٠٠ محرف | وثيقةُ Google المقروءة | تُفرَض عند الحفظ لا في المخطّط |
| الوصف ‏٥٠٠٠ | المصدر نفسه | كذلك |
| الحصّة ‏١٦٠٠/‏١٠٠٠٠ | وثيقةُ الحصص | ليست في `discovery` |
| قفلُ `private` قبل الإجازة | سياسةُ Google | سلوكٌ لا مخطّط |

فيُقصّ عند الحدود احتياطا، **ولا يُحرَس بالحصّة**: تُقرأ في رسالة الخطأ
حين تقع (`quotaExceeded`).

## ما لا يُقاس من حاوية البناء — **والسببُ ليس المنصّة** (D-138)

كُتب في D-096 أنّ نهايات TikTok «محجوبة»، **وهو تشخيصٌ خاطئ**. أُعيد
القياسُ في 2026-09-17 فتبيّن السبب: حاويةُ البناء تمرّ بوكيلٍ **يسمح
بقائمةٍ ويرفض ما عداها**، ويقول ذلك حرفا:

    gateway answered 403 to CONNECT (policy denial or upstream failure)

**والدليلُ القاطع أنّ `api.linkedin.com` و `api.x.com` مرفوضتان كذلك** —
وهما المنصّتان اللتان تنشران فعلا في الإنتاج منذ D-077.

| المضيف | من الحاوية | في الإنتاج |
|---|---|---|
| `www.googleapis.com` | يمرّ | يعمل |
| `api.linkedin.com` | **مرفوض** | **يعمل** |
| `api.x.com` | **مرفوض** | **يعمل** |
| `open.tiktokapis.com` | مرفوض | لم يُجرَّب |
| `graph.instagram.com` | مرفوض | لم يُجرَّب |

**فـ«لا يُقاس من هنا» لا يقول شيئا عن المنصّة ولا عن السائق.** يقول عن
حاويتنا وحدَها. ومن قرأ «محجوب» فظنّ العطلَ عند TikTok بنى على وهم.

### وما يبقى صحيحا بعد التصحيح

نهاياتُ TikTok و Instagram في `providers.ts` و `publish/*.ts` **مكتوبةٌ من
وثائقها المقروءة لا من نداءٍ حيّ**، وتبقى موسومةً كذلك. **والقاعدةُ تبقى**:
ليلةُ D-071 حتّى D-077 درسٌ واحد — قيمةٌ تُكتب بلا مصدرٍ تكذب.

**والفرقُ أنّ ثمنَ الخطأ صار معلوما**: أوّلُ ربطٍ حقيقيٍّ هو أوّلُ اختبار،
وما يردّ حينها يُقاس ويُصحَّح — لا أنّ المنصّةَ تمنعنا.

## TikTok — مسوّدةٌ في الصندوق (D-092 · D-519)

| القيمة | ما كُتب | مصدرُه |
|---|---|---|
| الصندوق | `POST …/v2/post/publish/inbox/video/init/` | وثيقةُ Content Posting API |
| النشرُ المباشر | `POST …/v2/post/publish/video/init/` | المصدر نفسه |
| الحال | `POST …/v2/post/publish/status/fetch/` | المصدر نفسه |
| الرفع | `FILE_UPLOAD` + `Content-Range` في قطعةٍ واحدة | المصدر نفسه |
| الوصف | ‏٢٢٠٠ محرفا | المصدر نفسه |

**وبابان في السائق، ولا يُطلب إلّا الأوّل** (D-519): لا تجيز TikTok النشرَ المباشر لأداةٍ تنشر على حساباتٍ يديرها صاحبُها وفريقُه.

| النطاق | ما يقع | يحتاج Audit؟ |
|---|---|---|
| `video.upload` | يصل المقطعُ **صندوقَ التطبيق** فينشره المالك | **لا** |
| `video.publish` | يُنشَر مباشرةً باسمه | نعم |

فيُختار البابُ من النطاق الممنوح، **ولا ينتظر السائقُ الإجازةَ ليعمل**.

**ولم يُقَس منها شيءٌ حيّا** — للسبب أعلاه، لا لغيره.

## Instagram — حاويةٌ ثمّ نشر (D-121)

| القيمة | ما كُتب | مصدرُه |
|---|---|---|
| الجذر | `graph.instagram.com/v21.0` | وثيقةُ Instagram Graph |
| الحاوية | `POST …/media` ← `creation_id` | المصدر نفسه |
| النشر | `POST …/media_publish` ← `id` | المصدر نفسه |
| حالُ الحاوية | `status_code` حتّى `FINISHED` | المصدر نفسه |
| ما يُقبَل | **صورةٌ أو مقطع، ولا ثالث** | المصدر نفسه |

**ولا تقبل Instagram بايتاتٍ مدفوعة** — تطلب عنوانا يفتحه خادمُها بنفسه،
وذلك ما بُنيت له النافذةُ الموقّعة في `media/link.ts`.

**وحسابٌ احترافيٌّ شرط**: الشخصيُّ يردّ ‏٤٠٠ لا ‏٤٠٣ — «طلبٌ خطأ» وهو
«حسابٌ خطأ». فتُنقَل رسالةُ Meta كما هي.

**ولم يُقَس منها شيءٌ حيّا** — للسبب أعلاه، لا لغيره.

فما في `providers.ts` و `publish/tiktok.ts` من نهاياتها **مكتوبٌ بلا
قياس**، ويبقى موسوما كذلك.

**وسائقُها (D-092) بُني من وثيقتها المقروءة لا من قياس** — وذلك خلافُ
القاعدة المكتوبة هنا. وقُبل بشرطٍ واحد: **لا يُدَّعى أنّه يعمل**. فأوّلُ
ربطٍ حقيقيٍّ هو أوّلُ اختبار، وما يردّ حينها يُقاس ويُصحَّح.

**والقاعدةُ تبقى**: ليلةُ D-071 حتّى D-077 كلُّها درسٌ واحد — **قيمةٌ
تُكتب بلا مصدرٍ تكذب، وثمنُها يقع بعد شهور**.

## نصُّ LinkedIn بصيغة «little»، وسلسلةُ X — من الوثيقة، ولم يُقَسا حيًّا (D-324)

**LinkedIn** تقرأ `commentary` في Posts API بلغةٍ صغيرة: «little Text Format»
(`learn.microsoft.com/linkedin/marketing/community-management/shares/little-text-format`، `li-lms-2026-10`، قُرئت
2026-11-06). والوثيقةُ تقول: «All reserved characters need to be escaped with a backslash, even if those characters are not used
in one of the supported elements or templates»، والمحجوزُ في قاعدة `Text`: ‎`| { } @ [ ] ( ) < > # \ * _ ~`‎، والوسمُ بالقالب
‎`{hashtag|\#|tag}`‎. فكلُّ نصٍّ يُرسَل مهرَّبًا (`src/lib/publish/littleText.ts`)، والوسمُ في أوّل النصّ أو بعد فراغٍ قالبٌ، والرابطُ
يُهرَّب ولا يُقرأ ما فيه وسمًا. **ولم يُرَ على منشورٍ حقيقيّ** — M-41. ولا يُعرَف بعدُ أيُعَدّ حدُّ ‏3000 قبل التهريب أم بعده: صدى يعدّه قبله.

**X**: السلسلةُ تغريداتٌ كلٌّ في `POST /2/tweets` بـ `reply.in_reply_to_tweet_id` بالتي قبلها، **وكلُّ تغريدةٍ طلبٌ مدفوع**
(البندُ ١ من «نتائج تصميميّة» أعلاه): ‏0.015$، وبرابطٍ ‏0.20$. ولم يُرَ ردٌّ حيٌّ بعد — M-42.
**وتغريدةٌ لم يُعرَف جوابُها** (مهلةٌ أو شبكةٌ أو 5xx أو جوابٌ بلا `data.id`) لا تُعاد وحدها: قد تكون على X، فتبقى `sent` حتّى يقول
المالكُ ما وجد («وجدتُها» برابطها أو «لم أجدها»)، **والسلسلةُ تُكمَل من الحساب الذي بدأها** وحده (مراجعة D-324).

## وحدُّ الطيّ لا يُقاس من هنا — والمعاينةُ لا ترسمه (D-100)

LinkedIn يطوي المنشورَ الطويلَ خلف «اقرأ المزيد»، **وحدُّ الطيّ ليس رقما
واحدا**: يتبدّل بعرض الجهاز، وبوجود صورةٍ مرفقة، وبين الويب والتطبيق.
ولا يُعلنه توثيقٌ رسميّ، **ولا يُقاس من هنا**: قياسُه يحتاج منشورا حقيقيّا
يُقرأ على أجهزةٍ عدّة.

فمعاينةُ المسوّدة **ترسم ما تعرفه ولا ترسم ما لا تعرفه**: تعرض النصَّ
فقرةً بأسطره كما كُتبت، وتُثخِّن السطرَ الأوّل — **وهو ما يُقرأ قبل أيّ
طيٍّ مهما كان حدُّه**. ولا تُرسَم فيها خطُّ قطعٍ عند رقم.

**ورقمٌ من الذاكرة هنا يقع على المالك مرّتين**: يقصّر نصَّه على وهم، أو
يطيله فيُطوى ما ظنّه ظاهرا. وهو درسُ D-071 حتّى D-077 نفسُه.

### وما يلزم لرسمه — إن أُريد

| # | ما هو |
|---|---|
| ١ | يُنشَر منشورٌ حقيقيٌّ طويل (‏≥‏١٥٠٠ محرف) بصورةٍ وبلا صورة |
| ٢ | يُقرأ على ويب سطح المكتب، وويب الجوّال، والتطبيق |
| ٣ | يُعَدّ المحرفُ الأخيرُ الظاهرُ قبل «اقرأ المزيد» في كلٍّ |
| ٤ | **يُكتَب أدنى الأرقام** لا متوسّطُها — والمعاينةُ تعِد بالأقلّ |
| ٥ | يُقيَّد هنا بتاريخه، ويُرسَم في `preview()` |

**وما لم يقع هذا يبقى الطيُّ غيرَ مرسوم** — ولا يُقدَّر.

## المصادر

- https://docs.x.com/x-api/getting-started/pricing
- https://opentweet.io/how-to/x-api-pay-per-use-explained
- https://www.blotato.com/blog/twitter-api-pricing
- https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview?view=li-lms-2026-06
- https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-api-migration-guide?view=li-lms-2026-06
- https://singhamandeep.com/linkedin-community-management-api-access/
- https://www.blotato.com/blog/linkedin-posting-api
- https://www.blotato.com/blog/linkedin-api-pricing
- https://postproxy.dev/blog/linkedin-api-automate-company-page-publishing/
