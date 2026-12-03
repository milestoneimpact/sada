/**
 * ‏سكربتُ شاشة الخطّة في ملفٍّ وحدَه بلا استيراد (D-456): يبنيه `asset.ts` أصلًا ببصمةٍ في «/a/» (كسكربت اللوحة، D-153)،
 * ‏فيُخبَّأ سنةً ولا يدفعه المالكُ مع كلّ فتحة — وبلا استيرادٍ فلا حلقةَ مع القشرة (D-160).
 */
/**
 * **سكربتُ شاشة الخطّة** (D-330، بقرار D-328) — طبقةٌ فوق صفحةٍ أفعالُها نماذجُ تعمل بدونه:
 *
 * ١ · **الأفعالُ بلا إعادة تحميل**: نموذجٌ داخل `#rv-root` أو اللوح يُرسَل بـ`fetch` **إلى مساره نفسِه بحقوله نفسِها** (CSRF وحرّاسُ
 *     الخادم كما هي)، والخادمُ يردّ كما يردّ دائمًا (ينفّذ ويحوّل إلى الشاشة)، فتُجلب الشاشةُ ويُؤخذ منها `#rv-root` والإشعار. **لا قرارَ هنا**:
 *     ما يُرسَم هو ما رسمه الخادمُ مهرَّبًا. وردٌّ ليس الشاشةَ (جلسةٌ انتهت، خطأ) يفتح الشاشةَ بـGET ولا يُعيد الإرسال.
 * ٢ · **لوحُ البطاقة**: `[data-sheet]` يفتح `<dialog>` أصليًّا (تركيزٌ محبوس وEsc) ويملؤه من `/panel/plan/review/card`.
 * ٣ · **السحبُ بين الأيّام**: مصغَّرةٌ تُسحب إلى يومٍ آخر فيُرسَل `/panel/plan/review/move` — والحكمُ في الخادم (المدى، والماضي، وما أُرسل).
 * ٤ · **تحديثٌ حيّ**: ما دام صدى يكتب أو يرسم (`data-live`) تُجلب الشاشةُ كلَّ ثماني ثوانٍ ويُبدَّل جسدُها — لا إعادةَ تحميل.
 *     وللصور خمسَ عشرةَ مرّةً على الأكثر، ولا تبديلَ وشيءٌ محدَّدٌ أو اللوحُ مفتوحٌ أو التبويبُ مخفيّ.
 *
 * وسؤالُ التأكيد من `CONFIRM_SCRIPT` (في طور الالتقاط على الوثيقة) يسبق هذا، فما يُبدَّل داخلٌ فيه بلا ربطٍ جديد.
 */
/**
 * ‏**السكربتُ مطويًّا** (D-447): المسافاتُ في أوائل الأسطر تسقط، والسطرُ المنتهي بـ`;` أو `{` أو `,` يُلحق بما بعده —
 * ‏فلا يتغيّر معنًى (لا إدراجَ فاصلةٍ آليٍّ بعد هذه الثلاث)، والتعليقُ يبقى سطرَه فلا يبتلع ما يليه. فتبقى الشاشةُ تحت سقفها.
 */
export function compact(js: string): string {
  return js.split('\n').map((l) => l.trim()).filter((l) => l !== '')
    .map((l) => l.replace(/([;,{]) (?=[a-z!(])/g, '$1'))
    .reduce((out, l) => out === '' ? l : /[;{,]$/.test(out) && !out.slice(out.lastIndexOf('\n') + 1).includes('//') && !l.startsWith('//') ? out + l : out + '\n' + l, '')
}
export const PLAN_REVIEW_SCRIPT = compact(`(function(){
  var root=document.getElementById('rv-root'); if(!root)return;
  var sheet=document.getElementById('rv-sheet'), openI=null, flying=false;
  var said=document.createElement('p'); said.className='vh'; said.setAttribute('aria-live','polite'); root.before(said);
  var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function vt(fn){ if(document.startViewTransition&&!calm){document.startViewTransition(fn);} else fn(); }
  function upd(){var bar=document.getElementById('rv-bulk'), n=document.getElementById('rv-n'); if(!bar||!n)return;
    var k=root.querySelectorAll('input[name="sel"]:checked').length; n.textContent=k<1?'حدّد بنودًا':k<2?'واحدٌ محدَّد':k<3?'اثنان محدَّدان':k+(k<11?' محدَّدة':' محدَّدًا'); bar.querySelector('[data-all]').hidden=false;}
  document.addEventListener('change',function(e){if(e.target&&e.target.name==='sel')upd();});
  // ‏D-505: البطاقاتُ في طيّتها؛ ورابطٌ إلى بطاقةٍ بعينها يفتحها
  if(/^#c-\d+$/.test(location.hash)){var mo=document.getElementById('rv-more'); if(mo)mo.open=true;}
  upd(); view(); setTimeout(function(){root.setAttribute('data-seen','1');},700);
  // ‏منظارُ العرض (D-337): بطاقاتٌ أو قائمة — يُحفظ في المتصفّح وحدَه (تفضيلُ عرضٍ لا بيان)، ويُعاد بعد كلّ تحديثٍ حيّ
  function view(set){
    var v=set||root.getAttribute('data-view'); if(!v){try{v=localStorage.getItem('rv-view');}catch(_){} }
    if(v!=='list')v='cards';
    root.setAttribute('data-view',v);
    if(set){try{localStorage.setItem('rv-view',v);}catch(_){}}
    var g=root.querySelector('.rv-vw'); if(!g)return; g.hidden=false;
    g.querySelectorAll('[data-view]').forEach(function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-view')===v));});
  }
  document.addEventListener('click',function(e){var t=e.target, b=t&&t.closest?t.closest('.rv-vw [data-view]'):null; if(b)view(b.getAttribute('data-view'));
    if(t.closest&&t.closest('[data-all]')){root.querySelectorAll('.rv-days [name=sel]').forEach(function(x){x.checked=true;}); upd();}});
  function here(){return '/panel/plan/review'+location.search;}
  // ‏الإشعارُ من ردّ الخادم كما رسمه؛ ويذهب وحدَه بعد ستّ ثوانٍ إلّا الخطأ
  var flashT=null;
  function say(doc){
    var f=doc.getElementById('flash'); if(!f||!f.innerHTML.trim())return;
    var box=document.getElementById('flash');
    if(!box){box=document.createElement('div'); box.id='flash'; box.setAttribute('role','status'); box.setAttribute('aria-live','polite'); root.parentNode.appendChild(box);}
    box.innerHTML=f.innerHTML; box.classList.add('toast');
    clearTimeout(flashT); if(!box.querySelector('.toast-note.bad'))flashT=setTimeout(function(){box.innerHTML='';},6000);
  }
  function adopt(text,quiet){
    // ‏أنماطُ الردّ وسكربتاتُه لا تلزم ولا تُحلَّل: ما يُؤخذ منه جسدُ الشاشة وإشعارُها وحدهما (وCSP تردّ نمطًا بلا nonce هذه الصفحة)
    var doc=new DOMParser().parseFromString(text.replace(/<(style|script)\\b[\\s\\S]*?<\\/\\1>/gi,''),'text/html'), next=doc.getElementById('rv-root');
    if(!next)return false;
    var picked=[]; root.querySelectorAll('input[name="sel"]:checked').forEach(function(x){picked.push(x.value);});
    // ‏settle (D-341): ما تبدّلت حالُه بين الرسمين تنبض شارتُه مرّةً — الفعلُ يُرى أثرُه حيث وقع
    var pw=(root.querySelector('[data-prog]')||{}).textContent;
    var was={}; root.querySelectorAll('.rv[id]').forEach(function(a){var s=a.querySelector('.st'); was[a.id]=s?s.textContent:'';});
    vt(function(){
      root.innerHTML=next.innerHTML;
      ['data-live','data-plan','data-w'].forEach(function(a){root.setAttribute(a,next.getAttribute(a)||'');});
      root.querySelectorAll('input[name="sel"]').forEach(function(x){if(picked.indexOf(x.value)>=0)x.checked=true;});
      root.querySelectorAll('.rv[id]').forEach(function(a){var s=a.querySelector('.st'); if(s&&was[a.id]!==undefined&&was[a.id]!==s.textContent)s.classList.add('m-settle');});
      upd(); view();
      var pq=root.querySelector('[data-prog]'); if(pq&&pq.textContent!==pw)said.textContent=pq.textContent;
    });
    if(!quiet)say(doc);
    return true;
  }
  // ‏فعلٌ يقع والسابقُ في الطريق يصطفّ ولا يسقط: سحبٌ بعد «اعتمد» مباشرةً كان يُهمَل بصمت
  var queue=[];
  // ‏و«away» (D-387): «اعتمد الأسبوع» و«اعتمد المحدّد» تهبط في جدول النشر بعد الردّ، كما تفعل بلا سكربت؛ والبطاقةُ واللوحُ يبقيان في الورشة
  function post(url,body,form,away){
    if(flying){queue.push([url,body,form,away]); return;}
    flying=true; if(form)form.setAttribute('aria-busy','true');
    // ‏التحويلُ لا يُتبَع (كأفعال اللوحة، D-207): الخادمُ نفّذ وحوّل — فتُجلب الشاشةُ بـGET منفصل. وما ليس تحويلًا (جلسةٌ انتهت، خطأ) يفتحها كما هي
    fetch(url,{method:'POST',body:body,credentials:'same-origin',redirect:'manual'})
      .then(function(r){ if(r.type!=='opaqueredirect')throw new Error('away'); if(away){location.href='/panel/feed'; return new Promise(function(){});} return fetch(here(),{credentials:'same-origin'}); })
      .then(function(r){ if(!r.ok)throw new Error('away'); return r.text(); })
      .then(function(t){ if(!adopt(t,false))throw new Error('shape'); if(openI!==null)return fill(openI,true); })
      .catch(function(){ location.href=here(); })
      .then(function(){ flying=false; if(form)form.removeAttribute('aria-busy'); var n=queue.shift(); if(n)post(n[0],n[1],n[2],n[3]); });
  }
  document.addEventListener('submit',function(e){
    var f=e.target; if(e.defaultPrevented||!f||!f.closest)return;
    if(!(f.closest('#rv-root')||f.closest('#rv-sheet'))||String(f.method).toLowerCase()!=='post')return;
    e.preventDefault();
    var body=new FormData(f), s=e.submitter; if(s&&s.name)body.append(s.name,s.value);
    post(f.action,body,f,f.hasAttribute('data-away')||!!(s&&s.hasAttribute('data-away')));
  });

  // ‏لوحُ البطاقة
  // ‏رقائقُ الهاشتاق (D-336): تُقرأ من نصّ المسوّدة وتُرسم بـtextContent — لا innerHTML بنصّ المستخدم (D-328)
  function words(line){return line.split(' ').join(String.fromCharCode(9)).split(String.fromCharCode(9));}
  function tags(){
    var box=document.getElementById('rv-sh-tags'), ta=document.getElementById('rv-sh-text'); if(!box||!ta)return;
    var seen=[]; ta.value.split(String.fromCharCode(10)).forEach(function(l){words(l).forEach(function(x){if(x.charAt(0)==='#'&&x.length>1&&seen.indexOf(x)<0)seen.push(x);});});
    while(box.firstChild)box.removeChild(box.firstChild);
    seen.forEach(function(t){
      var b=document.createElement('button'); b.type='button'; b.className='rv-tag'; b.setAttribute('data-tag',t);
      var s=document.createElement('span'); s.textContent=t; b.appendChild(s);
      var x=document.createElement('span'); x.className='vh'; x.textContent=' — أزِله من النصّ'; b.appendChild(x);
      box.appendChild(b);
    });
  }
  document.addEventListener('input',function(e){if(e.target&&e.target.id==='rv-sh-text'){tags();
    // ‏D-506: النصُّ يُرى في المعاينة وأنت تكتبه
    var pv=document.querySelector('#rv-sheet .np-text'); if(pv)pv.textContent=e.target.value;}});
  document.addEventListener('click',function(e){
    var b=e.target&&e.target.closest?e.target.closest('.rv-tag'):null, ta=document.getElementById('rv-sh-text'); if(!b||!ta)return;
    var t=b.getAttribute('data-tag');
    ta.value=ta.value.split(String.fromCharCode(10)).map(function(l){return l.split(' ').filter(function(x){return x!==t;}).join(' ');}).join(String.fromCharCode(10)).replace(new RegExp('[ '+String.fromCharCode(10)+']+$'),'');
    tags(); ta.focus();
  });
  function shut(){openI=null; if(sheet&&sheet.open)sheet.close(); if(sheet)sheet.innerHTML='';}
  function fill(i,keep){
    if(!sheet||typeof sheet.showModal!=='function')return Promise.resolve(false);
    return fetch('/panel/plan/review/card?i='+encodeURIComponent(i)+'&w='+encodeURIComponent(root.getAttribute('data-w')||''),{credentials:'same-origin'})
      .then(function(r){ if(!r.ok)throw new Error('gone'); return r.text(); })
      .then(function(t){
        var typing=keep&&sheet.contains(document.activeElement)&&/^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName);
        if(typing)return true;
        sheet.innerHTML=t; openI=i; if(!sheet.open)sheet.showModal(); tags();
        var x=sheet.querySelector('[data-sheet-close]'); if(x&&!keep)x.focus();
        return true;
      })
      .catch(function(){ shut(); return false; });
  }
  if(sheet){
    sheet.addEventListener('close',function(){openI=null; sheet.innerHTML='';});
    sheet.addEventListener('click',function(e){ if(e.target===sheet||(e.target.closest&&e.target.closest('[data-sheet-close]')))shut(); });
  }
  document.addEventListener('click',function(e){
    var a=e.target&&e.target.closest?e.target.closest('[data-sheet]'):null;
    if(!a||e.metaKey||e.ctrlKey||e.shiftKey||!sheet||typeof sheet.showModal!=='function')return;
    e.preventDefault(); fill(a.getAttribute('data-sheet'),false);
  });

  // ‏السحبُ بين الأيّام — على ما يُسحب بالمؤشّر؛ واللمسُ ينقل من لوح البطاقة
  var drag=null;
  function csrf(){var x=root.querySelector('input[name="_csrf"]'); return x?x.value:'';}
  document.addEventListener('dragstart',function(e){
    var m=e.target&&e.target.closest?e.target.closest('.rv-mini[data-move]'):null; if(!m)return;
    drag={index:m.getAttribute('data-move'),key:m.getAttribute('data-key'),from:m.closest('[data-day]')};
    m.classList.add('is-drag'); e.dataTransfer.effectAllowed='move'; try{e.dataTransfer.setData('text/plain',drag.index);}catch(x){}
  });
  document.addEventListener('dragend',function(){drag=null; root.querySelectorAll('.is-over,.is-drag').forEach(function(n){n.classList.remove('is-over','is-drag');});});
  document.addEventListener('dragover',function(e){
    var d=e.target&&e.target.closest?e.target.closest('.rv-cal [data-day]'):null; if(!d||!drag)return;
    e.preventDefault(); root.querySelectorAll('.is-over').forEach(function(n){if(n!==d)n.classList.remove('is-over');}); d.classList.add('is-over');
  });
  document.addEventListener('drop',function(e){
    var d=e.target&&e.target.closest?e.target.closest('.rv-cal [data-day]'):null; if(!d||!drag)return;
    e.preventDefault(); var g=drag; drag=null; if(g.from===d)return;
    var body=new FormData(); body.append('_csrf',csrf()); body.append('id',root.getAttribute('data-plan')||''); body.append('index',g.index);
    body.append('key',g.key||''); body.append('day',d.getAttribute('data-day')); body.append('w',root.getAttribute('data-w')||'');
    post('/panel/plan/review/move',body,null);
  });

  // ‏السحبُ باللمس (D-336): ضغطةٌ مطوّلةٌ على مصغَّرةٍ تحملها، والإفلاتُ على يومٍ ينقلها — بالطلب نفسِه إلى المسار نفسِه.
  // ‏وقبل أن تُحمَل: الإصبعُ يمرّر الصفحةَ كعادته، والنقرةُ تفتح اللوح
  var hold=null, held=null, over=null, ate=false;
  function drop(){ if(hold){clearTimeout(hold); hold=null;} if(held)held.el.classList.remove('is-held'); if(over)over.classList.remove('is-over'); held=null; over=null; }
  document.addEventListener('touchstart',function(e){
    var m=e.target&&e.target.closest?e.target.closest('.rv-mini[data-move]'):null; drop(); if(!m||e.touches.length!==1)return;
    var t=e.touches[0], x=t.clientX, y=t.clientY;
    hold=setTimeout(function(){ hold=null; held={el:m,index:m.getAttribute('data-move'),key:m.getAttribute('data-key'),from:m.closest('[data-day]'),x:x,y:y}; m.classList.add('is-held'); if(navigator.vibrate)navigator.vibrate(10); },380);
    m._x=x; m._y=y;
  },{passive:true});
  document.addEventListener('touchmove',function(e){
    var t=e.touches[0]; if(!t)return;
    if(hold){ var m=e.target&&e.target.closest?e.target.closest('.rv-mini[data-move]'):null; if(!m||Math.abs(t.clientX-m._x)>8||Math.abs(t.clientY-m._y)>8)drop(); return; }
    if(!held)return;
    e.preventDefault();
    var el=document.elementFromPoint(t.clientX,t.clientY), d=el&&el.closest?el.closest('.rv-cal [data-day]'):null;
    if(over&&over!==d)over.classList.remove('is-over'); over=d; if(d)d.classList.add('is-over');
  },{passive:false});
  document.addEventListener('touchend',function(e){
    if(!held){drop(); return;}
    var g=held, d=over; drop(); ate=true; setTimeout(function(){ate=false;},400); e.preventDefault();
    if(!d||d===g.from)return;
    var body=new FormData(); body.append('_csrf',csrf()); body.append('id',root.getAttribute('data-plan')||''); body.append('index',g.index);
    body.append('key',g.key||''); body.append('day',d.getAttribute('data-day')); body.append('w',root.getAttribute('data-w')||'');
    post('/panel/plan/review/move',body,null);
  },{passive:false});
  document.addEventListener('touchcancel',drop);
  // ‏والنقرةُ التي تلي الإفلات لا تفتح اللوح
  document.addEventListener('click',function(e){ if(ate&&e.target&&e.target.closest&&e.target.closest('.rv-mini')){e.preventDefault(); e.stopPropagation();} },true);
  document.addEventListener('contextmenu',function(e){ if((held||hold)&&e.target&&e.target.closest&&e.target.closest('.rv-mini[data-move]'))e.preventDefault(); });

  // ‏تحديثٌ حيّ ما دام صدى يكتب أو يرسم
  var tries=0;
  setInterval(function(){
    var mode=root.getAttribute('data-live'); if(!mode){tries=0; return;}
    if(mode==='image'&&tries>=15)return;
    if(flying||document.hidden||openI!==null||root.querySelector('input[name="sel"]:checked')||document.querySelector('dialog[open]'))return;
    tries++;
    fetch(here(),{credentials:'same-origin'}).then(function(r){return r.ok?r.text():'';}).then(function(t){if(t&&!flying)adopt(t,true);}).catch(function(){});
  },8000);
})();`)
