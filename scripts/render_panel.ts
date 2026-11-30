/**
 * يرسم اللوحة إلى ملفٍّ لتُرى.
 *
 * وُجد لأنّي كنتُ أبني الواجهة بالاستدلال: أقرأ الرموز وأحسب التباين
 * وأتخيّل النتيجة. **والتصميم لا يُبنى هكذا** — الفرقُ بين «صحيحٍ في
 * الحساب» و«جميلٍ في العين» لا يُدرَك إلا بالنظر.
 *
 * يستورد `panelPage` نفسها لا نسخةً منها، فما يُرى هنا هو ما يُرسَل.
 */
import { EMPTY_CHOICES } from '../src/lib/plan/prompt'
import { fixtureImage, writeAudited } from './writeAudited'
import { panelPage, type PanelData } from '../src/routes/panelView'
import { linkStates, viewChannels, type LinkedAccount } from '../src/lib/channels'
import { PRIVATE_ONLY } from '../src/lib/media/uploads'
import { pivot } from '../src/lib/pivot'
import { pulses } from '../src/lib/ops/heartbeat'
import { sli } from '../src/lib/ops/slo'
import { imageProviderGate, slideGate } from '../src/lib/image/gate'
import { imageReadiness, infographicReadiness, routeDot, videoReadiness } from '../src/lib/media/readiness'
import { videoCapGate } from '../src/lib/limits'

const now = new Date('2026-09-05T18:00:00Z')

/*
 * **نقاطُ الجاهزيّة من الدوالّ نفسِها لا من نصٍّ مكتوبٍ هنا** (D-163): مفتاحُ
 * المتصفّح غائبٌ والتركيبُ مرفوع، فتُرسَم «النصُّ فوقها» تنتظرك تحت d1 (صورتُها
 * مرفوضة)، ويُرسَم سطرُ المقطع برابط Worker وحده تحت d3 (صورتُها جاهزة) —
 * حالان «تنتظرك» برابطيهما، فيُقاس الرابطُ والسببُ لا النقاطُ وحدها.
 */
const slide = slideGate({ overlay: true, hasBrowserKey: false, hasAccount: false })
const mediaReady = {
  // ‏والمتصفّحُ مضبوطٌ ونموذجُ الكتابة كذلك — الزرُّ الأوّلُ يعمل (D-174)
  infographic: infographicReadiness({ blocker: null, browser: { key: true, account: true }, briefReady: true }),
  image: imageReadiness({
    blocker: null,
    provider: {
      label: 'Gemini',
      refusal: imageProviderGate({ name: 'gemini', exists: true, blocker: null, hasKey: true, hasAccount: false }),
    },
    slide,
    briefReady: true,
  }),
  // ‏**ومقطعا اليوم استُهلكا** (D-325): «حرّكها فيديو» معطَّلٌ تحت d3 وسببُه سطرُ المقطع — فيُقاس في «audit_disabled» زرٌّ
  // ‏معطَّلٌ مرسومٌ حقًّا. وكان مقطعًا واحدًا من اثنين (D-168)، فلا زرَّ معطَّلًا في عيّنةٍ واحدة
  video: videoReadiness({ face: 'binding', blocker: null, clips: videoCapGate(2, 2) }),
}

function ago(hours: number): string {
  return new Date(now.getTime() - hours * 3600_000).toISOString().slice(0, 19).replace('T', ' ')
}

const accounts: LinkedAccount[] = [
  { id: 'a1', platform: 'linkedin', kind: 'member', displayName: 'عمر عبدالحميد', status: 'active', createdAt: ago(700), expiresAt: ago(-24 * 40) },
  { id: 'a2', platform: 'linkedin', kind: 'org', displayName: 'بصائر للاستشارات', status: 'active', createdAt: ago(300), expiresAt: ago(-24 * 40) },
  { id: 'a3', platform: 'x', kind: 'member', displayName: '@omar_ah', status: 'needs_reauth', createdAt: ago(1200), expiresAt: null },
]

const data: PanelData = {
  env: 'staging',
  paused: false,
  autoEnqueue: true,
  autoImage: false,
  imageCap: 10,
  usedImages: 2,
  imageOverlay: true,
  pageOnly: [],
  slide,
  mediaReady,
  analysisCap: 10,
  spendCap: 5,
  usedAnalyses: 6,
  usedSpend: 1.84,
  videoCap: 2,
  usedClips: 1,
  // ‏من الدفتر كلِّه (ر-10): X بكلفة نشره وقياسه بجانب الذكاء، والأعمدةُ تساوي المجموع
  spendBy: [
    { key: 'anthropic', label: 'Anthropic', calls: 47, total: 18.2 },
    { key: 'deepseek', label: 'DeepSeek', calls: 12, total: 5.21 },
    { key: 'x', label: 'X — النشر والقياس', calls: 9, total: 0.14 },
  ],
  spendMonth: { total: 7.62, utc: false },
  series: [
    { day: '2026-08-23', total: 0.4 }, { day: '2026-08-24', total: 1.1 },
    { day: '2026-08-25', total: 0.9 }, { day: '2026-08-26', total: 2.3 },
    { day: '2026-08-27', total: 1.7 }, { day: '2026-08-28', total: 0 },
    { day: '2026-08-29', total: 0.6 }, { day: '2026-08-30', total: 2.9 },
    { day: '2026-08-31', total: 3.4 }, { day: '2026-09-01', total: 1.2 },
    { day: '2026-09-02', total: 2.1 }, { day: '2026-09-03', total: 1.5 },
    { day: '2026-09-04', total: 2.7 }, { day: '2026-09-05', total: 1.84 },
  ],
  sources: [
    {
      id: 's1', driveFileId: '1kDa1TyYKK_2lpT', name: 'منهجية إدارة المشروعات للقادة — الإطار الأول',
      analyzed: true, stale: false, worth: 0.86,
      summary: 'يشرح الإطار الأوّل من المنهجيّة: قيادة القيمة، وكيف تُقاس بمعالم لا بمخرجات.',
      reason: 'مادّة أصيلة، وفيها إطار قابل للاقتباس.',
      themes: ['إدارة المشروعات', 'القيادة', 'قياس الأثر'], lastSeenAt: ago(3),
    },
    {
      id: 's2', driveFileId: '1deicGMZG72tztw', name: 'تقرير الإغلاق — مشروع الرواد ألبانيا',
      analyzed: true, stale: true, worth: 0.61,
      summary: 'تقرير إغلاق فيه أرقام المستفيدين والدروس المستفادة.',
      reason: 'قابل للنشر بعد تجريده من التفاصيل التعاقديّة.',
      themes: ['أثر', 'ألبانيا'], lastSeenAt: ago(26),
    },
    {
      id: 's3', driveFileId: '1QpXm4Rt9YbNc2v', name: 'مسوّدة — ملاحظات متفرّقة',
      analyzed: false, stale: false, worth: null, summary: null, reason: null,
      themes: [], lastSeenAt: ago(50),
    },
  ],
  providers: [
    {
      name: 'anthropic', label: 'Anthropic', kind: 'anthropic',
      baseUrl: null, model: 'claude-opus-5', builtin: true, configured: true,
      secretName: 'ANTHROPIC_API_KEY', howToGet: 'console.anthropic.com ← API Keys',
      calls: 47, spend: 18.2, source: 'vault', hint: 'sk-ant-…_QAA', enabled: true,
      dailyCap: null, priceIn: 5, priceOut: 25, spendToday: 1.84, verifiedAt: null, updatedAt: ago(1),
      // ‏مفتاحٌ سقط بعد أسبوعٍ سليم (D-348): الوسمُ «مرفوض» وسطرُ العاقبة
      checks: [610, 540, 700, 580, 620].map((ms, i) => ({ ok: true, status: 200, ms, detail: 'المفتاح يعمل', source: 'daily' as 'daily' | 'panel', at: ago(24 * (6 - i)) }))
        .concat([{ ok: false, status: 401, ms: 210, detail: 'المفتاح مرفوض — تحقّق أنّه صحيح ولم يُلغ', source: 'daily' as const, at: ago(24) },
                 { ok: false, status: 401, ms: 190, detail: 'المفتاح مرفوض — تحقّق أنّه صحيح ولم يُلغ', source: 'panel' as const, at: ago(3) }]),
    },
    {
      name: 'gemini', label: 'Gemini', kind: 'openai_compat',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash', builtin: true, configured: false,
      secretName: 'GEMINI_API_KEY', howToGet: 'aistudio.google.com/apikey',
      calls: 0, spend: 0, source: 'none', hint: null, enabled: true,
      dailyCap: null, priceIn: null, priceOut: null, spendToday: 0, verifiedAt: null, updatedAt: ago(400), checks: [],
    },
    {
      name: 'deepseek', label: 'DeepSeek', kind: 'openai_compat',
      baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', builtin: false,
      configured: true, secretName: null, howToGet: '', calls: 12, spend: 5.21,
      source: 'vault', hint: 'sk-8f3a…c19d', enabled: true, dailyCap: 2,
      priceIn: 0.27, priceOut: 1.1, spendToday: 0.32, verifiedAt: ago(20), updatedAt: ago(20),
      checks: [420, 380, 1500, 410, 390, 450, 400].map((ms, i) => ({ ok: true, status: 200, ms, detail: 'المفتاح يعمل', source: 'daily' as const, at: ago(24 * (6 - i)) })),
    },
  ],
  routing: [
    { task: 'analyze', provider: 'anthropic', model: 'claude-opus-5', why: 'حكم يحتاج فهما عميقا', ready: true, implemented: true },
    { task: 'draft', provider: 'anthropic', model: 'claude-opus-5', why: 'الصياغة العربيّة', ready: false, implemented: false },
    { task: 'image', provider: 'gemini', model: 'gemini-2.5-flash-image', why: 'توليد الصور', ready: false, implemented: false },
    // والمقطعُ برابط Worker وحده: الجدولُ ينتظرك بملاحظة النقطة نفسِها لا «جاهز»
    {
      task: 'video', provider: 'cloudflare', model: 'alibaba/hh1-i2v', why: 'صورة ← مقطع رأسيّ',
      ready: false, implemented: true, pending: routeDot(mediaReady, 'video')?.note ?? '',
    },
  ],
  knownProviders: [
    { name: 'anthropic', label: 'Anthropic' },
    { name: 'gemini', label: 'Gemini' },
    { name: 'deepseek', label: 'DeepSeek' },
  ],
  drafts: [
    {
      id: 'd1', platform: 'linkedin',
      text: [
        'أكثر ما يُهدر في برامج الوقف ليس المال، بل الوقت بين القرار وأثره.',
        '',
        'قرأت تقرير الأثر لهذا العام مرّتين. في الأولى بحثت عن الأرقام، وفي',
        'الثانية عن الفجوات بينها — وهناك وجدت ما يستحقّ القول: البرامج التي',
        'قِيست شهريّا صحّحت مسارها في الربع الأوّل، والتي قِيست سنويّا اكتشفت',
        'الخطأ بعد أن صار كلفةً لا درسا.',
        '',
        'القياس ليس تقريرا يُرفع في آخر السنة. هو أداة قيادة تُستعمل وهي حارّة.',
        '',
        'ما الفترة التي تقيسون بها أثركم — ولماذا اخترتموها؟',
        '',
        '#الوقف #قياس_الأثر',
      ].join('\n'),
      rationale: 'زاوية الوقت لا زاوية المبلغ — الأرقام في التقرير تخدم الأولى.',
      status: 'draft', model: 'claude-opus-5', cost: 0.0412,
      sourceId: 's1', sourceName: 'تقرير الأثر السنويّ 2026.docx',
      stale: false, approvedBy: null, approvedAt: null,
      createdAt: ago(0.4),
      scheduledAt: null, accountName: null, dispatchedAt: null,
      publishCost: 0, originalText: null
    },
    {
      id: 'd2', platform: 'x',
      text:
        // **نصٌّ عليه ملحوظات** عمدا (D-090): حشوٌ وخاتمةٌ مستهلَكة —
        // ومدقّقٌ لا يرى لوحَ المراجعة لا يحرسه
        'ومما لا شك فيه ان البرامج التي تُقاس شهريّا تصحّح مسارها مبكّرا. والتي تُقاس سنويّا تكتشف الخطأ بعد أن يصير كلفةً لا درسا.\n\nما رأيكم؟',
      rationale: 'الفكرة كاملة في منشور واحد — لا خيط.',
      status: 'draft', model: 'claude-opus-5', cost: 0.0118,
      sourceId: 's1', sourceName: 'تقرير الأثر السنويّ 2026.docx',
      stale: true, approvedBy: null, approvedAt: null,
      createdAt: ago(0.9),
      scheduledAt: null, accountName: null, dispatchedAt: null,
      // **حالُ التحذير**: رابطٌ على X — ثلاثةَ عشرَ ضعفا (D-069)
      publishCost: 0.2, originalText: null
    },
    {
      id: 'd3', platform: 'linkedin',
      text:
        'ثلاثة دروس من مراجعة محفظة البرامج هذا الربع، وأحدها كلّفنا سنةً لنتعلّمه:\n\nأوّلا، البرنامج الذي لا صاحب له لا يفشل — يذبل. ولا أحد يعلن ذبوله.\n\nثانيا، مؤشّر واحد صادق خير من لوحة فيها عشرون لا يُنظر إليها.\n\nثالثا، ما لا يُراجَع في اجتماع ثابت لا يُراجَع أبدا.',
      rationale: 'الدروس الثلاثة أوضح ما في المصدر، وأقرب إلى قارئ LinkedIn.',
      status: 'edited', model: 'claude-opus-5', cost: 0.0389,
      sourceId: 's2', sourceName: 'مراجعة المحفظة — الربع الثالث.pdf',
      stale: false, approvedBy: 'panel:passkey', approvedAt: ago(22),
      createdAt: ago(26),
      scheduledAt: null, accountName: null, dispatchedAt: null,
      publishCost: 0, originalText: 'قيادة القيمة لا تُقاس بالمخرجات بل بالمعالم.\n\nوأكثر ما يُهدر في المشروعات هو الوقت.'
    },
    {
      // معتمَدةٌ ثانيةٌ عمدا: شريطُ التوزيع لا يظهر دون اثنتين (D-089)،
      // ومدقّقٌ لا يرى الشريطَ لا يحرسه
      id: 'd3b', platform: 'linkedin',
      text:
        'أكثر ما يُهدر في برامج الوقف ليس المال، بل الوقت بين القرار وأثره.\n\nوهذا ما يقيسه التقرير: كم يوما بين أن يُعتمد بند وأن يبدأ العمل به.',
      rationale: 'رقم واحد يقف وحده، ويصلح مدخلا للتقرير.',
      status: 'approved', model: 'claude-opus-5', cost: 0.0301,
      sourceId: 's1', sourceName: 'تقرير الأثر السنويّ 2026.docx',
      stale: false, approvedBy: 'panel:passkey', approvedAt: ago(18),
      createdAt: ago(20),
      scheduledAt: null, accountName: null, dispatchedAt: null,
      publishCost: 0, originalText: null
    },
    {
      id: 'd4', platform: 'x',
      text:
        'البرنامج الذي لا صاحب له لا يفشل — يذبل. ولا أحد يعلن ذبوله.\n\nوهذا أخطر من الفشل الصريح: الفشل يُراجَع، والذبول يُموَّل سنةً أخرى.',
      rationale: 'أحدّ جملة في المصدر، وتقف وحدها.',
      status: 'rejected', model: 'claude-opus-5', cost: 0.0102,
      sourceId: 's2', sourceName: 'مراجعة المحفظة — الربع الثالث.pdf',
      stale: false, approvedBy: 'panel:token', approvedAt: null,
      createdAt: ago(30),
      scheduledAt: null, accountName: null, dispatchedAt: null,
      publishCost: 0, originalText: null
    },
    {
      id: 'd5', platform: 'linkedin',
      text:
        'ما يُقاس شهريّا يُصحَّح في حينه. وما يُقاس سنويّا يُوثَّق بعد فوات أوانه.\n\nوالفرق بينهما ليس في الدقّة — كلاهما دقيق — بل في أنّ أحدهما يغيّر القرار والآخر يشرحه بعد وقوعه.\n\nاختر أيّهما تبني عليه، واعلم أنّك اخترت.',
      rationale: 'أقصر صياغة للفكرة، وأقربُها إلى قرار يُتّخذ.',
      status: 'queued', model: 'claude-opus-5', cost: 0.0355,
      sourceId: 's2', sourceName: 'مراجعة المحفظة — الربع الثالث.pdf',
      stale: false, approvedBy: 'panel:passkey', approvedAt: ago(4),
      createdAt: ago(5),
      scheduledAt: '2026-09-08 09:00:00',
      accountName: 'بصائر للاستشارات',
      dispatchedAt: null,
      publishCost: 0, originalText: null
    },
    {
      id: 'd6', platform: 'x',
      text:
        'البرنامج بلا صاحب لا يفشل — يذبل. والذبول يُموَّل سنةً أخرى لأنّ أحدا لم يعلنه.',
      rationale: 'جملة تقف وحدها.',
      status: 'queued', model: 'claude-opus-5', cost: 0.0097,
      sourceId: 's2', sourceName: 'مراجعة المحفظة — الربع الثالث.pdf',
      stale: false, approvedBy: 'panel:passkey', approvedAt: ago(9),
      createdAt: ago(10),
      scheduledAt: '2026-09-05 17:45:00',
      accountName: '@omar_ah',
      dispatchedAt: ago(0.2),
      publishCost: 0.015, originalText: null
    },
  ],
  plan: {
    id: 'pl1',
    week: '2026-09-13',
    model: 'claude-opus-5',
    status: 'draft',
    createdAt: ago(3),
    choices: EMPTY_CHOICES,
    version: 1,
    lockedAt: null,
    plan: {
      rationale:
        'أسبوع يبدأ بالأثقل: تقرير الأثر يفتح النقاش يوم الاثنين، ثمّ تسنده جملة حادّة على X بعد يومين، ويُختم بدرس من مراجعة المحفظة.',
      items: [
        {
          sourceId: 's1', platform: 'linkedin',
          angle: 'زاوية الوقت لا زاوية المبلغ — الفجوة بين القرار وأثره',
          day: '2026-09-14', time: '09:00',
          why: 'أعلى المصادر استحقاقا، ولم يُنشر منه شيء.',
        },
        {
          sourceId: 's1', platform: 'x',
          angle: 'الجملة التي تقف وحدها: القياس أداة قيادة لا تقرير',
          day: '2026-09-16', time: '11:30',
          why: 'المصدر نفسه بزاوية أحدّ، وبينهما يومان.',
        },
        {
          sourceId: 's2', platform: 'linkedin',
          angle: 'ثلاثة دروس من مراجعة المحفظة، وأحدها كلّف سنة',
          day: '2026-09-18', time: '08:00',
          why: 'يُغلق الأسبوع بخلاصة عمليّة.',
        },
      ],
    },
  },
  planReady: true,
  // ‏نموذجُ الخطّة (D-282): قناتان مربوطتان من خمس، وإيقاعُ الموجز، ومصدران محلَّلان، وكلفةُ الصورة من الدفتر
  planForm: {
    linked: ['linkedin', 'x'], chosen: ['linkedin', 'x'], perWeek: 3,
    sources: [{ id: 's1', name: 'تقرير الأثر 2025' }, { id: 's2', name: 'مراجعة المحفظة' }],
    perImage: 0.011, autoImage: false,
  },
  planPending: 2,
  // ‏«خطّةُ الشهر» في الرئيسيّة (D-289): ثلاثةُ بنودٍ كُتبت، واحدٌ معتمَد واثنان ينتظران
  planCounts: { written: 3, ready: 1, pending: 2 },
  media: [
    // معاينةٌ محلّيّة: `data:` تكفي للنظر، والحيُّ يُخدَم من `/panel/media/:id`
    {
      id: 'm1', postId: 'd3', mime: 'image/svg+xml', bytes: 148_320, cost: 0.039,
      status: 'ready',
      // **يُرسَم ليُقاس** (D-070): وصفٌ فارغٌ لا يُظهر الشارة
      prompt: 'مشهد تجريديّ بالأخضر والذهب، خطوط هادئة وإضاءة ناعمة',
      // **وأطولُ سببٍ يُقال** (D-162): فيه اسما سرّين لا ينكسر أحدُهما،
      // فيُقاس فيضُه على عرض الجوّال — والعنوانُ المقترح بعده
      note:
        'لا مفتاح متصفّح مضبوط — اضبط CF_BROWSER_TOKEN و CF_AI_ACCOUNT_ID' +
        ' في أسرار Worker ليُركَّب النصّ فوق الصورة',
      headline: 'أثر يُقاس',
      model: '@cf/black-forest-labs/flux-1-schnell', width: 1024, height: 1024,
    },
    {
      id: 'm2', postId: 'd1', mime: 'image/png', bytes: 0, cost: 0, status: 'rejected', prompt: '',
      note: null, headline: null, model: 'gemini', width: null, height: null,
    },
    // ‏والإنفوجرافيك (D-174): طوليٌّ 4:5 بمحتوى المنشور، والمحتوى من النصّ مباشرةً حين سقط النموذج
    {
      id: 'm3', postId: 'd5', mime: 'image/jpeg', bytes: 212_480, cost: 0.004, status: 'ready',
      prompt: '{"kind":"compare","title":"يغيّر القرار أم يشرحه"}',
      note: 'المحتوى من نصّ المنشور مباشرةً — تعذّر نموذج الكتابة: لا نصّ في جواب المزوّد',
      headline: 'ما يُقاس شهريّاً يُصحَّح في حينه', model: 'infographic:compare', width: 1080, height: 1350,
    },
  ],
  targets: [
    { id: 'a1', platform: 'linkedin', label: 'عمر عبدالحميد · LinkedIn' },
    { id: 'a2', platform: 'linkedin', label: 'بصائر للاستشارات · LinkedIn', page: true },
  ],
  writableSources: [
    { id: 's1', name: 'تقرير الأثر السنويّ 2026.docx' },
    { id: 's2', name: 'مراجعة المحفظة — الربع الثالث.pdf' },
  ],
  draftReady: true,
  flash: { kind: 'ok', text: 'انتهى فحص Drive: الملفّات في مجلّدك 3، 1 منها جديد. و1 بانتظار التحليل.' },
  now,
  csrf: 'demo-csrf-token',
  nonce: 'demoNonce123',
  sessions: [
    { handle: 'x1', at: ago(2), ip: '203.0.113.9', ua: 'Mozilla/5.0 (Macintosh) Chrome/120', via: 'admin_token', current: true, email: 'owner@example.com' },
    { handle: 'x2', at: ago(30), ip: '198.51.100.4', ua: 'Mozilla/5.0 (iPhone) Safari/17', via: 'passkey', current: false, email: 'sara@example.com' },
  ],
  audit: [
    // **كما فعل المالكُ يومَ قرّر** (D-135): ضغطتان على البطاقات وسقفُ الترويج —
    // فيُقاس أنّ المفتاحَ يُقرأ اسمًا، وأنّ المكرَّرَ يُطوى
    { at: ago(0.5), actor: 'panel', action: 'settings.write', target: 'dashboard_tiles', detail: '← تحليلات اليوم · المصادر المحلَّلة · إنفاق 30 يومًا · مسوّدات تنتظرك · مجدول للنشر · مزوّدون جاهزون', ip: '203.0.113.9' },
    { at: ago(0.6), actor: 'panel', action: 'settings.write', target: 'dashboard_tiles', detail: '← تحليلات اليوم · إنفاق اليوم · المصادر المحلَّلة · إنفاق 30 يومًا', ip: '203.0.113.9' },
    { at: ago(0.7), actor: 'panel', action: 'settings.write', target: 'weekly_promo_cap_usd', detail: '← 2', ip: '203.0.113.9' },
    { at: ago(1), actor: 'panel', action: 'provider.key', target: 'anthropic', detail: 'بُدّل إلى sk-ant-…_QAA', ip: '203.0.113.9' },
    { at: ago(2), actor: 'panel', action: 'session.open', target: null, detail: 'بعامل واحد', ip: '203.0.113.9' },
    { at: ago(26), actor: 'cron', action: 'drive.scan', target: null, detail: 'رأى 3 · تغيّر 1', ip: null },
  ],
  pulses: pulses([
    { job: 'renew', at: ago(0.2), outcome: 'ok', detail: 'لا مستحقّ' },
    { job: 'dispatch', at: ago(0.2), outcome: 'ok', detail: 'أُرسل 1' },
    { job: 'publish', at: ago(3), outcome: 'ok', detail: '1 رسالة' },
    { job: 'metrics', at: ago(5), outcome: 'ok', detail: '2 مستحقّ' },
    { job: 'scan', at: ago(26), outcome: 'ok', detail: 'رأى 3 · جديد 1 · تغيّر 0' },
    { job: 'alerts', at: ago(26), outcome: 'ok', detail: 'لا إذن يقترب' },
    { job: 'backup', at: ago(50), outcome: 'ok', detail: '38 جدولًا · 1204 صفًّا · 212KB' },
  ], new Date()),
  /*
   * ‏«صحّة صدى» (D-321) بحالاتها الثلاث معًا ليُقاس كلٌّ: مؤشّرٌ في هدفه بهامشٍ ينقص، وآخرُ بما ردّته المنصّةُ مستثنًى، وثالثٌ
   * ‏«لا قياس» (المراقبُ لم يسأل) — ونسخةٌ قبل يومين ومحاولةٌ فشلت بعدها.
   */
  health: {
    slis: [sli('on_time', 124, 125), sli('success', 40, 40, 2), sli('availability', 0, 0)],
    bound: true,
    lastOk: { id: 'b1', at: ago(50), status: 'ok', objectKey: 'snapshots/x.sada', tables: 38, rows: 1204, bytes: 216_900, kid: 'c693c945', ms: 840, pruned: 0, detail: null },
    last: { id: 'b2', at: ago(2), status: 'failed', objectKey: null, tables: 0, rows: 0, bytes: 0, kid: null, ms: 120, pruned: 0, detail: 'D1_ERROR: overloaded' },
    read: true,
  },
  today: {
    items: [
      { at: ago(0.5), kind: 'note', text: 'تغيير إعداد — بطاقات اللوح — مرّتين', go: '#activity', goLabel: 'سجلّ النشاط' },
      { at: ago(0.7), kind: 'note', text: 'تغيير إعداد — سقف الترويج الأسبوعيّ', go: '#activity', goLabel: 'سجلّ النشاط' },
      { at: ago(1), kind: 'note', text: 'تبديل مفتاح — Anthropic', go: '#activity', goLabel: 'سجلّ النشاط' },
      { at: ago(3), kind: 'ok', text: 'اعتمدت مسوّدةً لـLinkedIn', go: '#posts', goLabel: 'المنشورات' },
      { at: null, kind: 'ok', text: 'نُشر منشور على LinkedIn', go: '/panel/channels/linkedin', goLabel: 'شاشة LinkedIn' },
      { at: null, kind: 'bad', text: 'فشل النشر على X', go: '/panel/channels/x', goLabel: 'شاشة X' },
    ],
    more: 0,
  },
  rpId: 'sada2.basserh.com',
  // ‏منظّمتان فيُرسَم مبدّلُ الرافدة ويُقاس (‏scope.ts) — والأولى منظّمةُ المالك النشطة
  orgs: [
    { id: 'org_owner', name: 'بصائر للاستشارات', kind: 'agency', brands: 2 },
    { id: 'org_k', name: 'جمعيّة كفالة', kind: 'team', brands: 1 },
  ],
  org: 'org_owner',
  factors: { passkeys: [], totpConfirmed: false, recoveryLeft: 0, enforced: false },
  channels: viewChannels(accounts, (n) => n.startsWith('LINKEDIN')),
  baseUrl: 'https://sada2.basserh.com',
  // ما زادته القراراتُ الأخيرة — **ويُرسَم ليُقاس**
  openSuggestions: 2,      // D-058
  // ‏عدُّ الرحلة (D-177): مسوّداتٌ تنتظر، ومعتمَدٌ بلا موعد، ومجدولٌ على LinkedIn، وفشلٌ على X
  journey: {
    perPlatform: {
      linkedin: { draft: 3, approved: 1, queued: 2, published: 9, failed: 0, nextAt: '2026-09-06 09:15:00' },
      x: { draft: 1, approved: 0, queued: 0, published: 4, failed: 1, nextAt: null },
    },
    publishedWeek: 5,
  },
  // ‏مقاطعُ المالك (D-180): واحدٌ أُنشئ على YouTube وبقيت منصّتان، وآخرُ أفقيٌّ طويل، وثالثٌ لم يكتمل
  uploads: [
    { id: 'up1', r2Key: 'upload/up1.mp4', name: 'قيادة المعالم.mp4', mime: 'video/mp4', bytes: 58_200_000,
      width: 1080, height: 1920, durationMs: 42_000, status: 'ready', createdAt: ago(3),
      posts: [{ id: 'v1-youtube', platform: 'youtube', status: 'approved' }] },
    { id: 'up2', r2Key: 'upload/up2.mp4', name: 'ورشة الحوكمة — كاملة.mp4', mime: 'video/mp4', bytes: 412_000_000,
      width: 1920, height: 1080, durationMs: 1_260_000, status: 'ready', createdAt: ago(26), posts: [] },
    { id: 'up3', r2Key: 'upload/up3.mov', name: 'مقابلة.mov', mime: 'video/quicktime', bytes: 96_000_000,
      width: null, height: null, durationMs: null, status: 'uploading', createdAt: ago(1), posts: [] },
  ],
  /*
   * ‏**ونصوصٌ كُتبت لمقطعٍ أُنشئ على YouTube وحدَه** (D-190): فتُرسَم حقولُ TikTok وInstagram مملوءةً
   * ‏ليُقاس طولُها على الهاتف، وتحت YouTube «متّصل · يصل خاصًّا»، وتحت الآخرين «غير متّصل — اربطه».
   */
  captions: {
    up1: {
      about: 'لقاء عن قيادة المعالم: كيف يُقرأ المشروع بمعالمه لا بمهامّه',
      youtubeTitle: 'قيادة المعالم: اقرأ مشروعك بمعالمه لا بمهامّه',
      youtubeDescription: 'المعلم نقطة قرار لا تاريخ في جدول. في هذا المقطع: كيف تختار معالمَك، ومن يقرّر أنّ المعلم تحقّق.\n\n#قيادة #إدارة_المشاريع #Shorts',
      tiktok: 'مشروعك ليس قائمة مهامّ 👇\n#قيادة #إدارة_المشاريع #معالم',
      instagram: 'المعلم نقطة قرار، لا تاريخ في جدول.\n\nمن يقرّر أنّه تحقّق؟ وبأيّ رقم؟\n\n#قيادة #إدارة_المشاريع #معالم',
      model: 'claude-opus-5', cost: 0.012, at: new Date(now.getTime() - 10 * 60_000).toISOString(),
    },
  },
  links: { ...linkStates(accounts), youtube: 'linked' },
  reach: PRIVATE_ONLY,
  promoCap: 50,            // D-062
  cfAccountId: null,       // غير مضبوط: الإرشاد هو المرسوم
  // ‏قناةُ التنبيهات (D-109) — **وحالان يُرسمان**: ناجحٌ وفاشل، فيُقاس
  // ‏اللونان والتباينُ فيهما معا
  // ‏قناعٌ لا عنوان (D-318): ما يصل اللوحةَ فعلًا
  alertWebhook: 'https://hooks.slack.com/…xxxx',
  // الافتراضُ نفسُه — فالمقاييسُ تُقارَن بما يراه مَن لم يختر شيئا
  dashboardTiles: 'analyses_today,spend_today,sources_analyzed,spend_30d',
  /*
   * **واللوحُ المحوريُّ يُقاس بجدولٍ فيه صفوف** (D-120): جدولٌ فارغٌ
   * لا يُقاس منه ارتفاعٌ ولا تمزّقٌ ولا تباين — **والمدقّقُ يمرّ عليه
   * فيقول «نظيف» وهو لم ير شيئا**.
   */
  pivot: {
    // **والبذرةُ تحمل مفاتيحَ القاعدة لا أسماءَ العرض** (D-123): كانت
    // `'LinkedIn'` فرُسم الجدولُ بأسماءٍ لن يراها المالك، وستر العيبَ
    table: pivot(
      [
        { platform: 'linkedin', account: 'شخصيّ', status: 'published', day: '2026-09-07', type: 'text', attempts: 1, succeeded: true, cost: 0.02 },
        { platform: 'linkedin', account: 'الشركة', status: 'published', day: '2026-09-08', type: 'image', attempts: 2, succeeded: true, cost: 0.11 },
        { platform: 'x', account: 'شخصيّ', status: 'failed', day: '2026-09-08', type: 'text', attempts: 3, succeeded: false, cost: 0.01 },
        { platform: 'x', account: 'شخصيّ', status: 'published', day: '2026-09-09', type: 'text', attempts: 1, succeeded: true, cost: 0.01 },
        { platform: 'tiktok', account: 'القناة', status: 'queued', day: '2026-09-10', type: 'document', attempts: 0, succeeded: false, cost: 0 },
      ],
      { rows: 'platform', cols: 'status', measure: 'count' },
    ),
    rows: 'platform' as const,
    cols: 'status' as const,
    measure: 'count' as const,
    sinceDays: 30,
    capped: false,
    cap: 1500,
  },
  outbox: [
    { kind: 'token', body: 'صدى — إذن التجديد لحساب «بصائر للاستشارات» ينتهي خلال 7 أيّام.', status: 200, error: null, at: ago(20) },
    { kind: 'budget', body: 'صدى — بلغ إنفاق اليوم 5.00$ من سقف 5.00$.', status: 404, error: 'ردّت القناة 404', at: ago(50) },
  ],
}

// ‏والعيّنةُ ترى صورَها بمقاساتها (D-172): الملفُّ المدقَّق وحدَه، والمجرّدُ بمساره
writeAudited(process.argv[2] ?? '/tmp/panel.html', panelPage({ only: null, data }), {
  m1: fixtureImage(1024, 1024, 25), m3: fixtureImage(1080, 1350, 215),
})
/*
 * ‏**وكلُّ لوحٍ في مساره عيّنةٌ تُدقَّق** (D-211): صارت «/panel» الرئيسيّةَ والمنشوراتِ وحدهما، فلو بقيت العيّنةُ واحدةً
 * ‏لخرجت المكتبةُ والحساباتُ والإعداداتُ والتحليلُ من كلّ مدقّقٍ صامتةً — ألواحٌ تُشحَن ولا يراها حارس.
 */
for (const pane of ['library', 'accounts', 'settings', 'results'] as const) {
  writeAudited(`/tmp/panel-${pane}.html`, panelPage({ only: pane, data }), {
    m1: fixtureImage(1024, 1024, 25), m3: fixtureImage(1080, 1350, 215),
  })
}

/*
 * **ولوحُ اليوم الأوّل وضعٌ ثانٍ يُشحَن — فيُرسَم ليُدقَّق** (D-108).
 *
 * العيّنةُ أعلاه نظامٌ يعمل، **فاللوحُ يختفي فيها وهو الصواب** — ولا
 * يراه مدقّقٌ أبدا. **ووضعٌ يُشحَن ولا يُدقَّق وضعٌ بلا حارس** (D-102).
 *
 * فتُرسَم صورةٌ ثانيةٌ لنظامٍ ناقص: مصادرُ بلا تحليل، ولا قناةَ حيّة،
 * ولا خطّة — **وهي الحالُ التي يفتح فيها المالكُ لوحتَه أوّلَ مرّة**.
 */
const first = {
  ...data,
  sources: data.sources.map((s) => ({ ...s, analyzed: false, summary: null, worth: null })),
  channels: viewChannels(
    accounts.map((a) => ({ ...a, status: 'needs_reauth' as const })),
    (n) => n.startsWith('LINKEDIN'),
  ),
  plan: null,
  drafts: data.drafts.map((d) => ({ ...d, status: 'draft' as const })),
  // ‏واليومُ الأوّل لا نشرَ فيه ولا موعد: المسوّداتُ كلُّها تنتظر
  journey: { perPlatform: { linkedin: { draft: data.drafts.length, approved: 0, queued: 0, published: 0, failed: 0, nextAt: null } }, publishedWeek: 0 },
}
writeAudited('/tmp/panel-first.html', panelPage({ only: null, data: first }))
// ‏واليومُ الأوّل في «الحسابات» وجهٌ ثانٍ لها: كلُّ منصّةٍ منقطعةٌ أو تنتظر إعدادًا
writeAudited('/tmp/panel-first-accounts.html', panelPage({ only: 'accounts', data: first }))
/*
 * ‏**والرئيسيّةُ الخالية وضعٌ ثالثٌ يُشحَن فيُرسَم ليُدقَّق** (D-326 · خطّة التصميم 5.5 «أوّل تشغيل»): لا حسابَ ولا تطبيقَ ولا
 * ‏مصدرَ ولا مقطعَ ولا منشورَ ولا خطّةَ ولا كلفة — قائمةُ البدء «الخطوة 1 من 3» والمؤشّراتُ مخفيّة، و«منصّاتٌ لاحقة» مفتوحة. كان
 * ‏«اليومُ الأوّل» أعلاه سبعَ مسوّداتٍ وحساباتٍ منقطعة، فلم يُرسَم الصفرُ الحقيقيُّ ولم يُدقَّق قطّ.
 */
const zero = {
  ...data,
  sources: [],
  drafts: [],
  media: [],
  uploads: [],
  plan: null,
  planCounts: { written: 0, ready: 0, pending: 0 },
  planPending: 0,
  channels: viewChannels([], () => false),
  links: {},
  journey: { perPlatform: {}, publishedWeek: 0 },
  spendBy: [],
  spendMonth: { total: 0, utc: false },
  series: data.series.map((x) => ({ ...x, total: 0 })),
  usedSpend: 0,
  usedAnalyses: 0,
  usedImages: 0,
  usedClips: 0,
  openSuggestions: 0,
  today: { items: [], more: 0 },
  flash: null,
}
writeAudited('/tmp/panel-zero.html', panelPage({ only: null, data: zero }))
writeAudited('/tmp/panel-zero-accounts.html', panelPage({ only: 'accounts', data: zero }))
/*
 * ‏**ولحظةُ أوّل اعتمادٍ وضعٌ رابعٌ يُشحَن** (D-455): حسابٌ مربوطٌ ومنشورٌ واحدٌ اعتُمد وجُدول غدًا ولا خطّةَ ولا نشر — البدءُ
 * ‏«الخطوة 3 من 3» وكتلةُ «سيُنشر غدًا … على LinkedIn» فوقها. والحركةُ تحت العلامة، والكتلةُ تُقرأ بلاها.
 */
const firstPost = data.drafts.find((x) => x.platform === 'linkedin') ?? data.drafts[0]!
const tomorrow = new Date(data.now.getTime() + 86_400_000)
tomorrow.setUTCHours(6, 0, 0, 0)
const celebrate = {
  ...zero,
  channels: viewChannels(accounts.filter((a) => a.platform === 'linkedin'), (n) => n.startsWith('LINKEDIN')),
  drafts: [{ ...firstPost, status: 'queued' as const, scheduledAt: tomorrow.toISOString().slice(0, 19).replace('T', ' ') }],
  journey: { perPlatform: { linkedin: { draft: 0, approved: 0, queued: 1, published: 0, failed: 0, nextAt: null } }, publishedWeek: 0 },
}
writeAudited('/tmp/panel-celebrate.html', panelPage({ only: null, data: celebrate }))
/*
 * ‏**والمحرّرُ المركّزُ وضعٌ يُشحَن فيُرسَم ليُدقَّق** (D-198): `?open=<id>` بجوار القائمة. مسوّدةٌ
 * ‏بصورتها (الاعتمادُ والحفظُ والموعدُ بتوقيت المالك)، ومجدولةٌ («غيّر الموعد»).
 */
const pick = (id: string): (typeof data.drafts)[number] => data.drafts.find((d) => d.id === id)!
// ‏‏والمحرّرُ بحسابين بديلين كما قِيس (D-440): الصفحةُ وجهةٌ تُدقَّق في الرئيسيّة واللوح، وسقفُ المحرّر لما يُرسَم فيه
const peers = data.targets.map(({ id, platform, label }) => ({ id, platform, label }))
writeAudited('/tmp/panel-editor.html', panelPage({ only: null, data: { ...data, targets: peers, zone: 'Asia/Riyadh', editing: pick('d1') } }), {
  m1: fixtureImage(1024, 1024, 25), m3: fixtureImage(1080, 1350, 215),
})
writeAudited('/tmp/panel-editor-queued.html', panelPage({ only: null, data: { ...data, targets: peers, zone: 'Asia/Riyadh', editing: pick('d5') } }), {
  m1: fixtureImage(1024, 1024, 25), m3: fixtureImage(1080, 1350, 215),
})
/*
 * ‏**وشريطُ الأسبوع بمنصّاته الخمس** (مراجعة D-325): العيّنةُ أعلاه تجدول على X وLinkedIn وحدهما، فلم يُرسَم مربّعُ TikTok
 * ‏(‏#fe2c55، الحكمُ الذي تُرك للمالك في M-45) ولا Instagram ولا YouTube في عيّنةٍ قطّ — ولا قاسها مدقّق، ولا رأتها لقطة.
 * ‏فالرئيسيّةُ وحدَها ومعها أربعةُ مواعيدَ أخرى: TikTok بجوار X في يومٍ واحد (الزوجُ الذي كان ΔE_OK ‏1.7)، وInstagram وYouTube.
 */
const queued = (id: string, platform: 'x' | 'instagram' | 'tiktok' | 'youtube', at: string, account: string): (typeof data.drafts)[number] => ({
  ...pick('d5'), id, platform, scheduledAt: at, accountName: account, approvedAt: ago(2), createdAt: ago(3),
})
writeAudited('/tmp/panel-week.html', panelPage({ only: 'overview', data: { ...data, drafts: [
  ...data.drafts,
  queued('d7', 'instagram', '2026-09-09 08:00:00', 'basserh'),
  queued('d8', 'x', '2026-09-10 09:30:00', '@omar_ah'),
  queued('d9', 'tiktok', '2026-09-10 17:00:00', 'القناة'),
  queued('d10', 'youtube', '2026-09-11 15:00:00', 'القناة'),
] } }))
/*
 * ‏**وخدمةُ الخطّة غير جاهزة** (مراجعة D-325): سببُها («#pl-why») يُرسَم تحت «الخطّة الأسبوعيّة» حين لا خطّة، ولم ترسمه عيّنةٌ قطّ
 * ‏(العيّنةُ أعلاه جاهزة، واليومُ الأوّلُ بلا مصدرٍ محلَّل) — فمرّت فيه «المزوّدون»، كلمةٌ يمنعها المعجمُ واسمُ قسمٍ لم يعد
 * ‏موجودًا، ولم يقرأه `audit_copy` ولا `audit_disabled`.
 */
writeAudited('/tmp/panel-plan-off.html', panelPage({ only: null, data: { ...data, plan: null, planReady: false } }), {
  m1: fixtureImage(1024, 1024, 25), m3: fixtureImage(1080, 1350, 215),
})
/*
 * ‏**وخطّةٌ انقضى أسبوعُها** (SPEC-v1 §6.1 · §8): أسبوعُ ‏23–29 أغسطس واليومُ ‏5 سبتمبر — وسمُ «خطّة منتهية» وزرٌّ أوّليٌّ واحد يبني خطّةَ
 * ‏الأسبوع الحاليّ. لم ترسمه عيّنةٌ قبل هذا، فلم تُثبته اللقطات
 */
writeAudited('/tmp/panel-expired.html', panelPage({ only: null, data: { ...data, plan: { ...data.plan!, week: '2026-08-23' } } }))
console.log('رُسمت')
