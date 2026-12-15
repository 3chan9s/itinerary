/* たびのしおり ウェブアプリ版
   Claude 上で使っている window.claude.use(...) を、
   Firebase（保存・共有・ログイン）、Gemini API（写真・文章の読み取り）、
   ブラウザの音声認識（音声入力）で置き換えます。 */
(function(){
  'use strict';
  window.__WEB = 1;
  /* 古い版のページが表示されていたら、新しい版を読み込み直す */
  try{
    fetch('version.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(j){
      if(!j||!j.v||!window.__BUILD||j.v===window.__BUILD)return;
      var k='shiori-reload-'+j.v;try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1')}catch(e){}
      location.replace(location.pathname+'?r='+j.v+location.hash);
    }).catch(function(){});
  }catch(e){}
  var V = '10.12.2';
  /* ---------- 保存先（Firebase）の設定：使う人がそれぞれ自分の Firebase を入れる ---------- */
  var FB_KEY='shiori-fb',FB_LIST='shiori-fb-list';
  function okCfg(c){return !!(c&&typeof c==='object'&&/^[A-Za-z0-9_.\-]{10,}$/.test(c.apiKey||'')&&/^[a-z0-9-]{3,40}$/.test(c.projectId||'')&&/^[0-9]+:[0-9]+:web:[0-9a-f]+$/.test(c.appId||'')&&/^[a-z0-9.\-]+$/.test(c.authDomain||''))}
  function pick(c){return{apiKey:c.apiKey,authDomain:c.authDomain||(c.projectId+'.firebaseapp.com'),projectId:c.projectId,appId:c.appId}}
  function parseCfg(t){
    t=String(t||'');var o={};
    try{var j=JSON.parse(t);if(j&&typeof j==='object')o=j}catch(e){}
    ['apiKey','authDomain','projectId','appId'].forEach(function(k){if(!o[k]){var m=new RegExp(k+'["\']?\\s*[:=]\\s*["\']([^"\']+)["\']').exec(t);if(m)o[k]=m[1].trim()}});
    if(!o.authDomain&&o.projectId)o.authDomain=o.projectId+'.firebaseapp.com';
    o=pick(o);return okCfg(o)?o:null;
  }
  function loadJ(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
  function cfgList(){var l=loadJ(FB_LIST);return Array.isArray(l)?l.filter(okCfg).map(pick):[]}
  function saveCfg(c){c=pick(c);try{localStorage.setItem(FB_KEY,JSON.stringify(c));var l=cfgList().filter(function(x){return x.projectId!==c.projectId});l.unshift(c);localStorage.setItem(FB_LIST,JSON.stringify(l.slice(0,10)))}catch(e){}}
  function encCfg(c){return btoa(JSON.stringify([c.apiKey,c.projectId,c.appId,c.authDomain===c.projectId+'.firebaseapp.com'?'':c.authDomain])).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
  function decCfg(s){try{var a=JSON.parse(atob(s.replace(/-/g,'+').replace(/_/g,'/')));var c=pick({apiKey:a[0],projectId:a[1],appId:a[2],authDomain:a[3]||''});return okCfg(c)?c:null}catch(e){return null}}
  var JOIN=/^#j-([a-z0-9]+)-([a-z0-9]+)(?:~([A-Za-z0-9_-]+))?$/.exec(location.hash);
  var cfg=loadJ(FB_KEY);if(!okCfg(cfg))cfg=null;else cfg=pick(cfg);
  var configured=!!cfg;
  var KEY_NAME = 'shiori-gemini-key';

  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function rnd(n){var a=new Uint8Array(n||12);crypto.getRandomValues(a);return Array.from(a,function(b){return b.toString(36).padStart(2,'0')}).join('').slice(0,n||16)}
  function cerr(code,msg){var e=new Error(msg||code);e.code=code;return e}
  var AIS=[['gemini','Gemini'],['claude','Claude'],['openai','ChatGPT']];
  var KEYS={gemini:KEY_NAME,claude:'shiori-claude-key',openai:'shiori-openai-key'};
  function getAi(){var a='';try{a=localStorage.getItem('shiori-ai')||''}catch(e){}return KEYS[a]?a:'gemini'}
  function getKey(ai){try{return localStorage.getItem(KEYS[ai||getAi()])||''}catch(e){return''}}
  function aiName(ai){return (AIS.filter(function(x){return x[0]===ai})[0]||AIS[0])[1]}

  /* ---------- ログイン画面 ---------- */
  var loginEl=null;
  function showLogin(AU,auth){
    if(loginEl){loginEl.style.display='flex';return}
    loginEl=document.createElement('div');
    loginEl.style.cssText='position:fixed;inset:0;z-index:100;background:var(--bg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;text-align:center';
    loginEl.innerHTML='<div style="font:900 32px/1.2 \'Zen Kaku Gothic New\',sans-serif">たびのしおり</div><p style="margin:0;color:var(--mute)">みんなで作って、旅行中はサッと見る。</p><button type="button" class="btn" id="webLogin" style="min-width:240px">Googleでログイン</button><p id="webLoginMsg" class="hint" style="margin:0;min-height:1.4em"></p>';
    document.body.appendChild(loginEl);
    loginEl.querySelector('#webLogin').onclick=function(){
      var p=new AU.GoogleAuthProvider();var msg=loginEl.querySelector('#webLoginMsg');msg.textContent='';
      AU.signInWithPopup(auth,p).catch(function(e){
        var c=e&&e.code||'';
        if(c==='auth/popup-blocked'||c==='auth/operation-not-supported-in-this-environment'){AU.signInWithRedirect(auth,p).catch(function(){msg.textContent='ログインできませんでした。SafariやChromeで開いてお試しください。'});return}
        if(c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request')return;
        msg.textContent=c==='auth/unauthorized-domain'?'このURLがFirebaseのログイン許可リストにありません（READMEの手順を確認してください）。':'ログインできませんでした（'+c+'）。';
      });
    };
  }
  function hideLogin(){if(loginEl)loginEl.style.display='none'}

  /* ---------- 最初の設定画面（自分の Firebase を入れる） ---------- */
  var RULES_URL='https://github.com/3chan9s/itinerary/blob/main/web/firestore.rules';
  function setupHtml(msg){
    var li='style="margin:0 0 8px"';
    return '<div style="max-width:560px;margin:0 auto;padding:28px 20px 40px">'
      +'<div style="font:900 30px/1.2 \'Zen Kaku Gothic New\',sans-serif;margin-bottom:6px">たびのしおり</div>'
      +'<p style="margin:0 0 18px;color:var(--mute)">使い始める前に、データを保存する場所として、あなた自身の Firebase（Google の無料サービス）を用意してください。旅行のデータはあなたの Firebase に保存されます。</p>'
      +'<p class="note" style="margin:0 0 16px">同行者から<b>招待リンク</b>をもらった人は、この準備はいりません。そのリンクを開いてください。</p>'
      +'<div style="font-weight:700;margin:0 0 8px">準備の手順（無料・10分ほど）</div>'
      +'<ol style="margin:0 0 16px;padding-left:20px;font-size:14px;line-height:1.6">'
      +'<li '+li+'><a href="https://console.firebase.google.com/" target="_blank" rel="noopener" style="color:var(--c);font-weight:700">Firebase コンソール</a>を開き、Google アカウントでログインして「プロジェクトを作成」。Google アナリティクスはオフで大丈夫です。</li>'
      +'<li '+li+'>「セキュリティ」→「Authentication」→「始める」→「ログイン方法」で <b>Google</b> を有効にして保存。</li>'
      +'<li '+li+'>同じ画面の「設定」→「承認済みドメイン」→「ドメインの追加」で <b>'+esc(location.hostname)+'</b> を追加。</li>'
      +'<li '+li+'>「Database と Storage」→「Firestore」→「データベースを作成」。場所は <b>asia-northeast1（東京）</b>、「本番環境モード」で作成。バックアップのチェックは入れません。</li>'
      +'<li '+li+'>Firestore の「ルール」タブで、最初の文を全部消して<a href="'+RULES_URL+'" target="_blank" rel="noopener" style="color:var(--c);font-weight:700">このルール</a>を貼り付け、「公開」。</li>'
      +'<li '+li+'>「設定」→「全般」→ 下の「マイアプリ」で <b>&lt;/&gt;</b>（ウェブ）を押し、名前を付けて「アプリを登録」。表示された <b>firebaseConfig</b> のコードを丸ごとコピーして、下の欄に貼り付けます。</li>'
      +'</ol>'
      +'<p class="hint" style="margin:0 0 10px">「アップグレード」や「Blaze プラン」は選ばないでください。無料の Spark プランのままなら料金はかかりません。</p>'
      +'<label class="fl fla" style="margin:0 0 10px"><span class="k">firebaseConfig を貼り付け</span><textarea id="fbIn" spellcheck="false" autocomplete="off" style="min-height:150px;font:500 13px/1.5 ui-monospace,monospace" placeholder="const firebaseConfig = {\n  apiKey: &quot;…&quot;,\n  authDomain: &quot;…&quot;,\n  projectId: &quot;…&quot;,\n  …\n};"></textarea></label>'
      +'<p id="fbMsg" class="hint" style="margin:0 0 12px;min-height:1.4em;color:#e5484d">'+esc(msg||'')+'</p>'
      +'<button type="button" class="btn wide" id="fbSave">この Firebase を使う</button>'
      +'</div>';
  }
  function showSetup(msg){
    var el=document.createElement('div');
    el.style.cssText='position:fixed;inset:0;z-index:110;background:var(--bg);overflow:auto';
    el.innerHTML=setupHtml(msg);document.body.appendChild(el);
    el.querySelector('#fbSave').onclick=function(){
      var c=parseCfg(el.querySelector('#fbIn').value);
      if(!c){el.querySelector('#fbMsg').textContent='読み取れませんでした。apiKey・projectId・appId が入ったコードを丸ごと貼り付けてください。';return}
      saveCfg(c);location.reload();
    };
    return new Promise(function(){});
  }
  function askSwitch(nc){
    return new Promise(function(res){
      var el=document.createElement('div');el.className='cfm on';el.style.zIndex='120';
      el.innerHTML='<div class="cfmb"><p class="cfmt">招待された旅行を開きます</p><p class="cfms">この旅行は、招待した人の Firebase（<b>'+esc(nc.projectId)+'</b>）に保存されています。保存先をそちらに切り替えて参加しますか？<br>（あとで設定の「保存先」から元に戻せます）</p><div class="foot"><button type="button" class="btn" data-ok>参加する</button><button type="button" class="btn ghost" data-no>やめる</button></div></div>';
      document.body.appendChild(el);
      el.querySelector('[data-ok]').onclick=function(){el.remove();res(true)};
      el.querySelector('[data-no]').onclick=function(){el.remove();res(false)};
    });
  }

  /* ---------- Firebase の準備 ---------- */
  var ready = (async function(){
    var lc=JOIN&&JOIN[3]?decCfg(JOIN[3]):null;
    if(lc&&(!cfg||cfg.projectId!==lc.projectId)){
      if(!cfg||await askSwitch(lc)){saveCfg(lc);cfg=lc;configured=true}
      else{history.replaceState(null,'','#');JOIN=null}
    }
    if(!cfg)await showSetup();
    var base='https://www.gstatic.com/firebasejs/'+V+'/';
    var mods=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
    var A=mods[0],AU=mods[1],F=mods[2];
    var app=A.initializeApp(cfg);
    var auth=AU.getAuth(app);
    var fs=F.initializeFirestore(app,{ignoreUndefinedProperties:true});
    try{await AU.getRedirectResult(auth)}catch(e){}
    var user=await new Promise(function(res){
      AU.onAuthStateChanged(auth,function(u){if(u){hideLogin();res(u)}else showLogin(AU,auth)});
    });
    var uid=user.uid;window.__uid=uid;
    try{await F.setDoc(F.doc(fs,'people',uid),{name:user.displayName||(user.email||'').split('@')[0]||'',at:Date.now()},{merge:true})}catch(e){}
    /* 招待リンク（#j-旅行ID-招待コード）で開いたときは、その旅行に参加する */
    var m=JOIN;
    if(m){
      var upd={members:F.arrayUnion(uid)};upd['joins.'+uid]=m[2];
      try{await F.updateDoc(F.doc(fs,'trips',m[1]),upd)}catch(e){}
      history.replaceState(null,'','#t-'+m[1]);
      setTimeout(function(){dispatchEvent(new HashChangeEvent('hashchange'))},0);
    }
    return {AU:AU,auth:auth,F:F,fs:fs,user:user,uid:uid};
  })().catch(function(e){console.error(e);return null});

  /* ---------- db（Firestore） ---------- */
  var cache=new Map();
  function mapErr(e){var c=e&&e.code||'';return cerr(c==='unavailable'?'unavailable':c==='resource-exhausted'?'quota_exceeded':c==='permission-denied'?'permission_denied':'error',e&&e.message)}
  function makeDb(b){
    var F=b.F,fs=b.fs,uid=b.uid;
    function wrapSnap(s){return{docs:s.docs.map(function(d){var x=d.data();cache.set(d.ref.path,x);return{id:d.id,data:function(){return x}}}),metadata:{fromCache:s.metadata.fromCache}}}
    function wrap(p){return p.catch(function(e){throw mapErr(e)})}
    function docRef(path){
      var r=F.doc(fs,path),isTrip=/^trips\/[^/]+$/.test(path),isPeople=/^people\//.test(path);
      return{
        set:function(d){
          d=Object.assign({},d);
          if(isTrip){
            var old=cache.get(path);
            if(old){if(old.inv&&!d.inv)d.inv=old.inv;if(old.joins&&!d.joins)d.joins=old.joins;if(old.locked&&d.locked==null)d.locked=true;if(old.by&&!d.by)d.by=old.by}
            if(!d.inv)d.inv=rnd(16);
            d.members=Array.isArray(d.members)?d.members.slice():[];
            if(d.members.indexOf(uid)<0)d.members.push(uid);
          }
          return wrap(isPeople?F.setDoc(r,d,{merge:true}):F.setDoc(r,d));
        },
        update:function(d){return wrap(F.updateDoc(r,d))},
        delete:function(){return wrap(F.deleteDoc(r))},
        get:function(){return wrap(F.getDoc(r)).then(function(s){var x=s.exists()?s.data():undefined;return{id:s.id,exists:s.exists(),data:function(){return x}}})}
      };
    }
    function col(path){
      var ref=F.collection(fs,path);
      var q=path==='trips'?F.query(ref,F.where('members','array-contains',uid)):ref;
      return{
        doc:function(id){return docRef(path+'/'+id)},
        onSnapshot:function(cb,er){return F.onSnapshot(q,function(s){cb(wrapSnap(s))},function(e){if(er)er(mapErr(e))})},
        get:function(){return wrap(F.getDocs(q)).then(wrapSnap)}
      };
    }
    return Object.freeze({collection:col,doc:docRef});
  }
  function makeUser(b){
    var F=b.F,fs=b.fs;
    return Object.freeze({
      id:async function(){return b.uid},
      can:async function(){return true},
      profiles:async function(ids){var o={};await Promise.all((ids||[]).map(async function(i){try{var s=await F.getDoc(F.doc(fs,'people',i));o[i]={name:s.exists()&&s.data().name||''}}catch(e){o[i]={name:''}}}));return o}
    });
  }

  /* ---------- 読み取り（Gemini API） ---------- */
  function b64(blob){return new Promise(function(res,rej){var fr=new FileReader();fr.onload=function(){res(String(fr.result).split(',')[1]||'')};fr.onerror=rej;fr.readAsDataURL(blob)})}
  var GBASE='https://generativelanguage.googleapis.com/v1beta/';
  var modelP=null;
  /* そのキーで使えるモデルの中から、新しい Flash モデルを選ぶ */
  function pickModel(k){
    if(modelP)return modelP;
    modelP=(async function(){
      try{
        var r=await fetch(GBASE+'models?pageSize=200',{headers:{'x-goog-api-key':k}});
        if(!r.ok)return ['gemini-2.5-flash'];
        var j=await r.json();
        var ms=(j.models||[]).filter(function(m){return (m.supportedGenerationMethods||[]).indexOf('generateContent')>=0}).map(function(m){return String(m.name||'').replace(/^models\//,'')});
        var ver=function(n){var m=/gemini-(\d+(?:\.\d+)?)/.exec(n);return m?parseFloat(m[1]):0};
        var byVer=function(x,y){return ver(y)-ver(x)};
        /* 速い順：Flash-Lite → Flash（どちらも正式版を優先） */
        var lite=ms.filter(function(n){return /^gemini-\d+(\.\d+)?-flash-lite$/.test(n)}).sort(byVer);
        var fl=ms.filter(function(n){return /^gemini-\d+(\.\d+)?-flash$/.test(n)}).sort(byVer);
        fl=lite.slice(0,1).concat(fl.slice(0,2));
        /* 新しいモデルが混んでいるときの予備：落ち着いている旧版も候補に入れる */
        ['gemini-2.5-flash-lite','gemini-2.5-flash','gemini-2.0-flash'].forEach(function(n){if(ms.indexOf(n)>=0&&fl.indexOf(n)<0)fl.push(n)});
        if(!fl.length)fl=ms.filter(function(n){return /^gemini-.*flash/.test(n)&&!/(image|tts|audio|live|exp|thinking)/.test(n)}).sort(byVer).slice(0,3);
        return fl.length?fl:['gemini-2.5-flash'];
      }catch(e){return ['gemini-2.5-flash']}
    })();
    return modelP;
  }
  /* 読み取り中のボタンに、使っているモデルと経過秒数を出す */
  var stT=null,st0=0,stTxt='';
  function status(t){stTxt=t;if(!stT){st0=Date.now();stT=setInterval(paint,1000)}paint()}
  function paint(){var b=document.querySelector('[data-qa="run"]');if(!b||!b.disabled){clearInterval(stT);stT=null;return}b.style.cssText+=';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15px;padding:0 10px';b.title=stTxt;b.innerHTML=(/再試行/.test(stTxt)?'再試行中… ':'読み取り中… ')+'<span class="nm" style="transform:none;margin:0">'+Math.round((Date.now()-st0)/1000)+'</span>秒'}
  function parseJ(txt){
    if(!txt)throw cerr('empty_completion');
    txt=String(txt).replace(/^\s*```(?:json)?\s*/,'').replace(/\s*```\s*$/,'');
    try{return JSON.parse(txt)}catch(e){}
    var a=txt.indexOf('{'),b=txt.lastIndexOf('}');
    if(a>=0&&b>a){try{return JSON.parse(txt.slice(a,b+1))}catch(e){}}
    throw cerr('invalid_json');
  }
  async function errText(r){try{var j=await r.json();var e=j&&j.error;return e?(e.type||e.code||e.status||'')+(e.message?' '+String(e.message).slice(0,80):''):''}catch(x){return''}}
  /* ---------- Claude（Anthropic API） ---------- */
  var cModelP=null;
  function claudeHeaders(k){return{'x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true','content-type':'application/json'}}
  function claudeModel(k){
    if(cModelP)return cModelP;
    cModelP=(async function(){
      try{var r=await fetch('https://api.anthropic.com/v1/models?limit=100',{headers:claudeHeaders(k)});if(!r.ok)return 'claude-haiku-4-5';
        var ids=((await r.json()).data||[]).map(function(m){return m.id});
        return ids.filter(function(i){return /haiku/.test(i)})[0]||ids.filter(function(i){return /sonnet/.test(i)})[0]||ids[0]||'claude-haiku-4-5'}
      catch(e){return 'claude-haiku-4-5'}
    })();
    return cModelP;
  }
  async function claudeJson(k,prompt,o){
    var content=[];
    for(var i=0;i<(o.images||[]).length;i++){var bl=o.images[i];content.push({type:'image',source:{type:'base64',media_type:bl.type||'image/jpeg',data:await b64(bl)}})}
    content.push({type:'text',text:prompt+'\n\n必ずJSONだけを返してください。'});
    var model=await claudeModel(k);status(model.replace(/^claude-/,''));
    var r;try{r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:claudeHeaders(k),body:JSON.stringify({model:model,max_tokens:4096,messages:[{role:'user',content:content}]})})}catch(e){throw cerr('error','通信できませんでした')}
    if(r.status===429||r.status===529)throw cerr('rate_limited');
    if(!r.ok)throw cerr('error','Claude '+r.status+' '+(await errText(r))+' / '+model);
    var j=await r.json();return parseJ((j.content||[]).filter(function(c){return c.type==='text'}).map(function(c){return c.text}).join(''));
  }
  /* ---------- ChatGPT（OpenAI API） ---------- */
  var oModelP=null;
  function openaiModel(k){
    if(oModelP)return oModelP;
    oModelP=(async function(){
      try{var r=await fetch('https://api.openai.com/v1/models',{headers:{Authorization:'Bearer '+k}});if(!r.ok)return 'gpt-4o-mini';
        var ids=((await r.json()).data||[]).map(function(m){return m.id});
        var ver=function(n){var m=/gpt-(\d+(?:\.\d+)?)/.exec(n);return m?parseFloat(m[1]):0};
        var mini=ids.filter(function(i){return /^gpt-\d+(\.\d+)?o?-mini$/.test(i)}).sort(function(a,b){return ver(b)-ver(a)});
        return mini[0]||(ids.indexOf('gpt-4o-mini')>=0?'gpt-4o-mini':(ids.filter(function(i){return /^gpt-/.test(i)})[0]||'gpt-4o-mini'))}
      catch(e){return 'gpt-4o-mini'}
    })();
    return oModelP;
  }
  async function openaiJson(k,prompt,o){
    var content=[{type:'text',text:prompt+'\n\n必ずJSONだけを返してください。'}];
    for(var i=0;i<(o.images||[]).length;i++){var bl=o.images[i];content.push({type:'image_url',image_url:{url:'data:'+(bl.type||'image/jpeg')+';base64,'+(await b64(bl))}})}
    var model=await openaiModel(k);status(model);
    var r;try{r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+k,'Content-Type':'application/json'},body:JSON.stringify({model:model,messages:[{role:'user',content:content}],response_format:{type:'json_object'}})})}catch(e){throw cerr('error','通信できませんでした')}
    if(r.status===429)throw cerr('rate_limited');
    if(!r.ok)throw cerr('error','ChatGPT '+r.status+' '+(await errText(r))+' / '+model);
    var j=await r.json();return parseJ(((j.choices||[])[0]||{}).message&&j.choices[0].message.content);
  }
  function makeSample(){
    var ai=getAi(),k=getKey(ai);if(!k)return null;
    return Object.freeze({
      limits:async function(){return{images:6}},
      json:function(prompt,o){o=o||{};return ai==='claude'?claudeJson(k,prompt,o):ai==='openai'?openaiJson(k,prompt,o):geminiJson(k,prompt,o)}
    });
  }
  /* ---------- Gemini ---------- */
  async function geminiJson(k,prompt,o){
    var parts=[{text:prompt}];
    for(var i=0;i<(o.images||[]).length;i++){var bl=o.images[i];parts.push({inline_data:{mime_type:bl.type||'image/jpeg',data:await b64(bl)}})}
    var models=(await pickModel(k)).slice(0,5);
    /* 考える時間（thinking）を最小にして速くする。受け付けないモデルなら外して送り直す */
    var think=function(m){return /^gemini-2\.5/.test(m)?{thinkingBudget:0}:/^gemini-[3-9]/.test(m)?{thinkingLevel:'low'}:null};
    var mkBody=function(m,useThink){var g={responseMimeType:'application/json',temperature:0.2};var tc=useThink&&think(m);if(tc)g.thinkingConfig=tc;return JSON.stringify({contents:[{role:'user',parts:parts}],generationConfig:g})};
    /* 1つ目のモデルの返事が遅い・混んでいるときは、待たずに次のモデルにも同時に頼み、先に返ってきた方を使う。全体で60秒まで */
    return await new Promise(function(resolve,reject){
      var idx=0,inflight=0,finished=false,last='',busy=false,ctrls=[],timers=[];
      var end=function(){finished=true;ctrls.forEach(function(c){try{c.abort()}catch(e){}});timers.forEach(clearTimeout)};
      var maybeFail=function(){if(!finished&&inflight===0&&idx>=models.length){end();reject(cerr(busy?'rate_limited':'error',last||'Gemini'))}};
      var run=async function(m,useThink,ac){
        var tm=setTimeout(function(){ac.abort()},30000);
        try{
          var r=await fetch(GBASE+'models/'+m+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':k},body:mkBody(m,useThink),signal:ac.signal});
          clearTimeout(tm);
          if(r.ok){var j=await r.json();var c=(j.candidates||[])[0];var txt=c&&c.content&&c.content.parts?c.content.parts.map(function(p){return p.text||''}).join(''):'';return{ok:true,val:parseJ(txt)}}
          var t='';try{var ej=await r.json();t=ej&&ej.error&&(ej.error.status||ej.error.message)||''}catch(x){}
          if(r.status===400&&useThink&&think(m))return run(m,false,ac);
          if(r.status===503||r.status===500||r.status===429)busy=true;
          return{ok:false,msg:'Gemini '+r.status+(t?' '+t:'')+' / '+m};
        }catch(e){clearTimeout(tm);if(e&&e.code)return{ok:false,msg:e.message,err:e};return{ok:false,msg:e&&e.name==='AbortError'?'返事がありませんでした / '+m:'通信できませんでした'}}
      };
      var launch=function(){
        if(finished||idx>=models.length)return;var m=models[idx++];inflight++;status(m.replace(/^gemini-/,'')+(idx>1?' で再試行':''));
        var ac=new AbortController();ctrls.push(ac);
        run(m,true,ac).then(function(res){inflight--;if(finished)return;
          if(res.ok){end();resolve(res.val);return}
          last=res.msg;launch();maybeFail()});
      };
      launch();
      /* 10秒ごとに、まだ返事がなければ次のモデルにも頼む（同時に2つまで） */
      var hedge=function(){if(finished)return;if(inflight<2)launch();timers.push(setTimeout(hedge,10000))};
      timers.push(setTimeout(hedge,10000));
      timers.push(setTimeout(function(){if(finished)return;end();reject(cerr('timeout'))},60000));
    });
  }


  /* ---------- 音声入力（ブラウザの音声認識） ---------- */
  function makeDict(){
    var SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return null;
    var rec=null,fin=[],par=[],st=[];
    function emit(a,x){a.forEach(function(f){try{f(x)}catch(e){}})}
    return Object.freeze({
      onFinal:function(f){fin.push(f)},onPartial:function(f){par.push(f)},onState:function(f){st.push(f)},
      start:function(){return new Promise(function(res,rej){
        var started=false;rec=new SR();rec.lang='ja-JP';rec.interimResults=true;rec.continuous=true;
        rec.onstart=function(){started=true;emit(st,{state:'listening'});res()};
        rec.onresult=function(e){var it='';for(var i=e.resultIndex;i<e.results.length;i++){var x=e.results[i];if(x.isFinal)emit(fin,{text:x[0].transcript});else it+=x[0].transcript}emit(par,{text:it})};
        rec.onerror=function(e){var c=(e.error==='not-allowed'||e.error==='service-not-allowed')?'not_granted':'error';if(!started)rej(cerr(c))};
        rec.onend=function(){rec=null;emit(st,{state:'idle'})};
        try{rec.start()}catch(e){rej(cerr('error'))}
      })},
      stop:async function(){if(rec)rec.stop()}
    });
  }

  /* ---------- window.claude の代わり ---------- */
  var nsCache={};
  window.claude=Object.freeze({use:async function(name){
    if(name==='sample')return makeSample();
    if(name==='dictation')return makeDict();
    if(name==='assets')return null;
    var b=await ready;if(!b)return null;
    if(name==='db')return nsCache.db||(nsCache.db=makeDb(b));
    if(name==='user')return nsCache.user||(nsCache.user=makeUser(b));
    return null;
  }});

  /* ---------- 設定メニューに足す項目 ---------- */
  function row(key,label,state){
    return '<button type="button" class="mrow" data-web="'+key+'" style="font-size:15px;gap:10px"><span style="text-align:left">'+label+'</span><span style="display:flex;align-items:center;gap:6px;flex:none">'+(state?'<small style="font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--soft);color:var(--mute)">'+state+'</small>':'')+'<span style="font-size:20px;line-height:1">›</span></span></button>';
  }
  window.__webMenu=function(){
    return '<div class="dlab" style="margin-top:14px">ウェブ版の設定</div>'
      +row('storage','データの保存先（Firebase）',cfg?esc(cfg.projectId):'未設定')
      +row('gemini','写真・文章の読み取り（AI）',getKey()?aiName(getAi()):'未設定')
      +(configured?row('logout','<b style="color:#e5484d;font-size:15px">ログアウト</b>',''):'');
  };
  function flash(m){try{toast(m)}catch(e){alert(m)}}
  function ownerOf(v){var m=Array.isArray(v.members)?v.members:[];return v.by||m[0]||''}
  function pName(u){var x=cache.get('people/'+u);return (x&&x.name)||'名前のない人'}
  window.__inviteBox=function(v,it){
    if(!it||!v||!v.inv)return '<div class="f" style="margin-top:6px"><span>共有メンバー</span><p class="hint" style="margin:0">保存すると、招待リンクを作れます。</p></div>';
    var me=window.__uid||'',own=ownerOf(v),isOwn=me&&me===own,locked=v.locked===true;
    var u=location.origin+location.pathname+'#j-'+v.id+'-'+v.inv+(cfg?'~'+encCfg(cfg):'');var ms=Array.isArray(v.members)?v.members:[];
    var rows=ms.map(function(x){
      return '<div class="mbr"><span class="mbn">'+esc(pName(x))+(x===me&&x!==own?'（自分）':'')+'</span>'+(x===own?'<small class="mbt">作成者</small>':'')
        +(isOwn&&x!==own?'<button type="button" class="mbx" data-mrm="'+esc(x)+'" data-mnm="'+esc(pName(x))+'">外す</button>':'')+'</div>';
    }).join('');
    var lock=isOwn?'<label class="mbl"><span><b>ロック</b><small>オンにすると、新しい人が招待リンクから参加できなくなります</small></span><input type="checkbox" role="switch" class="tgl" data-mlock="'+esc(v.id)+'" '+(locked?'checked':'')+' aria-label="ロック"></label>':'';
    var link=locked?'<p class="hint" style="margin:8px 0 0">ロック中のため、新しい人は参加できません。'+(isOwn?'':'参加者を増やしたいときは作成者に頼んでください。')+'</p>'
      :'<p class="hint" style="margin:8px 0 8px">招待リンクを開いてGoogleでログインした人が、この旅行を見たり編集したりできます。リンクを知っている人は誰でも参加できるので、送る相手に気をつけてください。ほかの旅行は見えません。</p><button type="button" class="btn ghost wide" data-copy="'+esc(u)+'">招待リンクをコピー</button>';
    return '<div class="f mbox" style="margin-top:6px"><span>共有メンバー（'+ms.length+'人）</span><div class="mbs">'+rows+'</div>'+lock+link+'</div>';
  };
  function mbCss(){if(document.getElementById('mbcss'))return;var st=document.createElement('style');st.id='mbcss';st.textContent='.mbs{display:grid;gap:6px;margin:2px 0 10px}.mbr{display:flex;align-items:center;gap:8px;min-height:48px;padding:4px 8px 4px 12px;border:1px solid var(--line);border-radius:14px;background:var(--bg)}.mbox .mbr span.mbn{display:block;flex:1;min-width:0;margin:0;font-size:15px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mbt{font-size:12px;color:var(--mute);font-weight:700}.mbx{border:1px solid var(--line);background:var(--card);color:#e5484d;font-family:inherit;font-weight:700;font-size:13px;line-height:1;padding:7px 12px;border-radius:10px}.mbl{display:flex;gap:12px;align-items:flex-start;padding:10px 12px;border:1px solid var(--line);border-radius:14px;background:var(--bg);cursor:pointer}.mbox .mbl span{display:block;flex:1;min-width:0;margin:0;font-weight:400}.tgl{-webkit-appearance:none;appearance:none;flex:none;position:relative;width:56px;height:31px;margin:6px 0 0;border-radius:31px;background:light-dark(#d6d9df,#4b505b);border:0;cursor:pointer;transition:background .2s}.tgl::before{content:"";position:absolute;top:2px;left:2px;width:33px;height:27px;border-radius:14px;background:#fff;box-shadow:0 2px 4px rgba(0,0,0,.25);transition:transform .2s}.tgl:checked{background:var(--c)}.tgl:checked::before{background:var(--on,#fff)}.tgl:checked::before{transform:translateX(19px)}.tgl:focus-visible{outline:2px solid var(--c);outline-offset:2px}.mbl b{display:block;font-size:15px}.mbl small{display:block;font-size:12px;color:var(--mute);margin-top:2px}';document.head.appendChild(st)}
  if(document.head)mbCss();else document.addEventListener('DOMContentLoaded',mbCss);
  function tripIdNow(){var m=/#t-([^&]+)/.exec(location.hash);return m?decodeURIComponent(m[1]):''}
  document.addEventListener('change',function(e){var x=e.target;if(!x||!x.dataset||x.dataset.mlock==null)return;var id=x.dataset.mlock||tripIdNow(),on=x.checked;
    ready.then(function(b){if(!b)throw 0;return b.F.updateDoc(b.F.doc(b.fs,'trips',id),{locked:on})}).then(function(){var c=cache.get('trips/'+id);if(c)c.locked=on;var cp=document.querySelector('.mbox [data-copy]');if(cp)cp.style.display=on?'none':'';var hp=document.querySelector('.mbox>.hint');if(hp){if(!hp.dataset.org)hp.dataset.org=hp.textContent;hp.textContent=on?'ロック中のため、新しい人は参加できません。':hp.dataset.org}flash(on?'ロックしました。新しい人は参加できません':'ロックを外しました')}).catch(function(){x.checked=!on;flash('変更できませんでした（Firestore のルールを最新にしてください）')});
  });
  document.addEventListener('click',function(e){var x=e.target&&e.target.closest&&e.target.closest('[data-mrm]');if(!x)return;e.preventDefault();var who=x.dataset.mrm,nm=x.dataset.mnm||'この人';
    var id=(document.querySelector('[data-mlock]')||{}).dataset;id=(id&&id.mlock)||tripIdNow();
    if(!confirm(nm+' さんをこの旅行から外しますか？\n外すと、この旅行の日程などは見られなくなります。招待リンクも新しくなり、前のリンクは使えなくなります。'))return;
    x.disabled=true;
    ready.then(function(b){if(!b)throw 0;var F=b.F;var upd={members:F.arrayRemove(who),inv:rnd(16)};upd['joins.'+who]=F.deleteField();return F.updateDoc(F.doc(b.fs,'trips',id),upd)})
      .then(function(){var row=x.closest('.mbr');if(row)row.remove();var h=document.querySelector('.mbox>span');if(h){var n=document.querySelectorAll('.mbox .mbr').length;h.textContent='共有メンバー（'+n+'人）'}var cp=document.querySelector('.mbox [data-copy]');if(cp)cp.remove();var hp=document.querySelector('.mbox>.hint');if(hp)hp.textContent='招待リンクが新しくなりました。閉じてもう一度開くと、新しいリンクをコピーできます。';flash(nm+' さんを外しました')})
      .catch(function(){x.disabled=false;flash('外せませんでした（Firestore のルールを最新にしてください）')});
  });
  var HELP={
    gemini:{ph:'AQ.… または AIza…',url:'https://aistudio.google.com/apikey',site:'Google AI Studio のAPIキーのページ',
      steps:['を開き、Googleアカウントでログインします。','「APIキーを作成」を押します。プロジェクトを聞かれたら「Default Gemini Project」などを選びます。','できたキーの横のコピーボタンを押して、下の欄に貼り付けて「保存」します。'],
      notes:['<b>無料で使えます。</b>「お支払い情報を設定」をしなければ無料のままで、上限を超えても請求はされず、その日は使えなくなるだけです。','無料枠では、送った写真や文章が Google のサービス改善に使われることがあります。気になる部分は隠したスクリーンショットを使ってください。','「混み合っています」と出たときは、少し時間をおいて試してください。']},
    claude:{ph:'sk-ant-…',url:'https://console.anthropic.com/settings/keys',site:'Claude Console のAPIキーのページ',
      steps:['を開き、ログインします。','「Create Key」を押して名前（例：しおり）を付けて作ります。','表示されたキーをコピーして、下の欄に貼り付けて「保存」します。キーはこのときしか表示されません。'],
      notes:['<b>有料です。</b>使った分だけ料金がかかり、先にクレジットの購入が必要です。Claude Pro などの月額プランとは別の契約です。','使いすぎが心配なら、Console の「Limits」で毎月の上限額を決めておくと安心です。','APIで送った内容は、初期設定では学習に使われません（Anthropic の規約によります）。']},
    openai:{ph:'sk-…',url:'https://platform.openai.com/api-keys',site:'OpenAI Platform のAPIキーのページ',
      steps:['を開き、ログインします。','「Create new secret key」を押して名前（例：しおり）を付けて作ります。','表示されたキーをコピーして、下の欄に貼り付けて「保存」します。キーはこのときしか表示されません。'],
      notes:['<b>有料です。</b>使った分だけ料金がかかり、先にクレジットの購入が必要です。ChatGPT Plus などの月額プランとは別の契約です。','使いすぎが心配なら、Platform の「Limits」で上限額を決めておくと安心です。','APIで送った内容は、初期設定では学習に使われません（OpenAI の規約によります）。']}
  };
  var DD_IC='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
  var DD_X='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function storageDialog(){
    var el=document.createElement('div');el.className='cfm on';el.setAttribute('role','dialog');
    var list=cfgList();if(cfg&&!list.some(function(x){return x.projectId===cfg.projectId}))list.unshift(cfg);
    el.innerHTML='<div class="cfmb" style="max-height:86vh;overflow:auto"><div style="display:flex;align-items:center;gap:10px;margin:0 0 6px"><p class="cfmt" style="margin:0">データの保存先</p><button type="button" data-x2 aria-label="閉じる" style="margin-left:auto;flex:none;width:36px;height:36px;border:0;border-radius:50%;background:var(--soft);color:var(--mute);font:500 22px/1 sans-serif;padding:0">×</button></div>'
      +'<p class="cfms" style="margin:0 0 12px">旅行のデータを保存している Firebase です。招待された旅行は、招待した人の Firebase に保存されています。</p>'
      +list.map(function(c){var on=cfg&&c.projectId===cfg.projectId;return '<button type="button" class="mrow" data-pj="'+esc(c.projectId)+'" style="font-size:15px"><span>'+esc(c.projectId)+'</span><span style="display:flex;align-items:center;gap:6px">'+(on?'<small style="font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--c);color:#fff">使用中</small>':'<small style="font-size:12px;font-weight:700;color:var(--mute)">切り替える</small>')+'</span></button>'}).join('')
      +'<details style="margin:10px 0 0"><summary style="cursor:pointer;font-weight:700;font-size:14px;padding:6px 0">別の Firebase を追加する</summary>'
      +'<label class="fl fla" style="margin:8px 0 10px"><span class="k">firebaseConfig を貼り付け</span><textarea data-in spellcheck="false" style="min-height:120px;font:500 13px/1.5 ui-monospace,monospace"></textarea></label><p data-msg class="hint" style="margin:0 0 10px;color:#e5484d"></p><button type="button" class="btn wide" data-add>追加して切り替える</button></details>'
      +'<div class="foot" style="margin-top:14px"><button type="button" class="btn ghost" data-x>閉じる</button></div></div>';
    document.body.appendChild(el);
    var close=function(){el.remove()};
    el.querySelector('[data-x]').onclick=close;el.querySelector('[data-x2]').onclick=close;
    el.onclick=function(e){if(e.target===el)close()};
    el.querySelectorAll('[data-pj]').forEach(function(b){b.onclick=function(){var c=list.filter(function(x){return x.projectId===b.dataset.pj})[0];if(!c||(cfg&&c.projectId===cfg.projectId))return;saveCfg(c);location.hash='';location.reload()}});
    el.querySelector('[data-add]').onclick=function(){var c=parseCfg(el.querySelector('[data-in]').value);if(!c){el.querySelector('[data-msg]').textContent='読み取れませんでした。firebaseConfig のコードを丸ごと貼り付けてください。';return}saveCfg(c);location.hash='';location.reload()};
  }
  function keyDialog(){
    var el=document.createElement('div');el.className='cfm on';el.setAttribute('role','dialog');
    var cur=getAi(),open=false,typed={};
    var li='style="margin:0 0 6px"';
    function draw(){
      var inp=el.querySelector('[name=k]');if(inp)typed[cur0]=inp.value;
      var h=HELP[cur],val=typed[cur]!=null?typed[cur]:getKey(cur);
      el.innerHTML='<form class="cfmb" style="max-height:86vh;overflow:auto"><div style="display:flex;align-items:center;gap:10px;margin:0 0 6px"><p class="cfmt" style="margin:0">写真・文章の読み取り</p><button type="button" data-x2 aria-label="閉じる" style="margin-left:auto;flex:none;width:36px;height:36px;border:0;border-radius:50%;background:var(--soft);color:var(--mute);font:500 22px/1 sans-serif;padding:0">×</button></div>'
        +'<p class="cfms" style="margin:0 0 10px">予約メールのスクリーンショットや文章から、予定や予約を読み取る機能です。使うAIを選んで、そのAPIキーを入れてください。</p>'
        +'<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0 12px;min-height:40px"><b style="font-size:14px">使うAI</b>'
        +'<div style="position:relative;width:128px;height:40px"><div class="ddm '+(open?'open':'')+'"><button type="button" class="ddh" data-dd="1" aria-expanded="'+open+'"><span>'+aiName(cur)+'</span><span class="ddi" aria-hidden="true">'+(open?DD_X:DD_IC)+'</span></button>'
        +(open?AIS.filter(function(x){return x[0]!==cur}).map(function(x){return'<button type="button" class="ddo" data-ai="'+x[0]+'">'+x[1]+'</button>'}).join(''):'')+'</div></div></div>'
        +'<div style="font-size:14px;font-weight:700;margin:12px 0 6px">APIキーの作り方</div>'
        +'<ol style="margin:0 0 10px;padding-left:20px;font-size:14px;line-height:1.55">'
        +'<li '+li+'><a href="'+h.url+'" target="_blank" rel="noopener" style="color:var(--c);font-weight:700">'+h.site+'</a>'+h.steps[0]+'</li>'
        +'<li '+li+'>'+h.steps[1]+'</li><li '+li+'>'+h.steps[2]+'</li></ol>'
        +'<div style="font-size:14px;font-weight:700;margin:12px 0 6px">注意</div>'
        +'<ul style="margin:0 0 14px;padding-left:20px;font-size:13px;line-height:1.55;color:var(--mute)">'
        +h.notes.map(function(n){return'<li '+li+'>'+n+'</li>'}).join('')
        +'<li '+li+'>キーは他の人に教えないでください。この端末のブラウザにだけ保存され、同行者はそれぞれ自分のキーを入れます。</li></ul>'
        +'<label class="fl" style="margin:0 0 14px"><span class="k">'+aiName(cur)+' のAPIキー</span><input name="k" autocomplete="off" spellcheck="false" placeholder="'+h.ph+'" value="'+esc(val)+'"></label>'
        +'<div class="foot"><button type="submit" class="btn">保存</button><button type="button" class="btn ghost" data-x>キャンセル</button></div>'
        +(getKey(cur)?'<button type="button" class="btn ghost wide" data-del style="margin-top:10px;color:#e5484d">'+aiName(cur)+' のキーを削除</button>':'')
        +'</form>';
      cur0=cur;
      var f=el.querySelector('form');
      f.onsubmit=function(e){e.preventDefault();var v=f.elements.k.value.trim();try{if(v)localStorage.setItem(KEYS[cur],v);else localStorage.removeItem(KEYS[cur]);localStorage.setItem('shiori-ai',cur)}catch(x){}location.reload()};
      el.querySelector('[data-x]').onclick=function(){el.remove()};
      el.querySelector('[data-x2]').onclick=function(){el.remove()};
      var d=el.querySelector('[data-del]');if(d)d.onclick=function(){try{localStorage.removeItem(KEYS[cur])}catch(x){}location.reload()};
      el.querySelector('[data-dd]').onclick=function(){open=!open;draw()};
      el.querySelectorAll('[data-ai]').forEach(function(b){b.onclick=function(){cur=b.dataset.ai;open=false;draw()}});
    }
    var cur0=cur;
    document.body.appendChild(el);draw();
    el.onclick=function(e){if(e.target===el)el.remove()};
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-web]');if(!b)return;
    e.stopPropagation();
    if(b.dataset.web==='gemini')keyDialog();
    else if(b.dataset.web==='storage')storageDialog();
    else if(b.dataset.web==='logout')ready.then(function(x){if(x)x.AU.signOut(x.auth).then(function(){location.hash='';location.reload()})});
  },true);
})();
