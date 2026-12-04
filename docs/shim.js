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
  var cfg = window.FIREBASE_CONFIG;
  var configured = !!(cfg && cfg.apiKey && !/YOUR_/.test(cfg.apiKey) && cfg.projectId && !/YOUR_/.test(cfg.projectId));
  var KEY_NAME = 'shiori-gemini-key';

  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function rnd(n){var a=new Uint8Array(n||12);crypto.getRandomValues(a);return Array.from(a,function(b){return b.toString(36).padStart(2,'0')}).join('').slice(0,n||16)}
  function cerr(code,msg){var e=new Error(msg||code);e.code=code;return e}
  function getKey(){try{return localStorage.getItem(KEY_NAME)||''}catch(e){return''}}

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

  /* ---------- Firebase の準備 ---------- */
  var ready = (async function(){
    if(!configured) return null;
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
    var uid=user.uid;
    try{await F.setDoc(F.doc(fs,'people',uid),{name:user.displayName||(user.email||'').split('@')[0]||'',at:Date.now()},{merge:true})}catch(e){}
    /* 招待リンク（#j-旅行ID-招待コード）で開いたときは、その旅行に参加する */
    var m=/^#j-([a-z0-9]+)-([a-z0-9]+)$/.exec(location.hash);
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
            if(old){if(old.inv&&!d.inv)d.inv=old.inv;if(old.joins&&!d.joins)d.joins=old.joins}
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
  function makeSample(){
    var k=getKey();if(!k)return null;
    return Object.freeze({
      limits:async function(){return{images:6}},
      json:async function(prompt,o){
        o=o||{};var parts=[{text:prompt}];
        for(var i=0;i<(o.images||[]).length;i++){var bl=o.images[i];parts.push({inline_data:{mime_type:bl.type||'image/jpeg',data:await b64(bl)}})}
        var models=(await pickModel(k)).slice(0,6);
        /* 考える時間（thinking）を最小にして速くする。受け付けないモデルなら外して送り直す */
        var think=function(m){return /^gemini-2\.5/.test(m)?{thinkingBudget:0}:/^gemini-[3-9]/.test(m)?{thinkingLevel:'low'}:null};
        var mkBody=function(m,useThink){var g={responseMimeType:'application/json',temperature:0.2};var tc=useThink&&think(m);if(tc)g.thinkingConfig=tc;return JSON.stringify({contents:[{role:'user',parts:parts}],generationConfig:g})};
        var noThink={};
        var r=null,last='',model='',busy=false;
        /* 混み合っている（503など）ときは、少し待ってやり直し、だめなら別のモデルで試す */
        outer:for(var mi=0;mi<models.length;mi++){
          model=models[mi];
          for(var tr=0;tr<2;tr++){
            status(model.replace(/^gemini-/,'')+(tr||mi?' で再試行':''));
            var ac=new AbortController(),tm=setTimeout(function(){ac.abort()},40000);
            try{r=await fetch(GBASE+'models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':k},body:mkBody(model,!noThink[model]),signal:ac.signal})}
            catch(e){r=null;last=e&&e.name==='AbortError'?'40秒たっても返事がありませんでした / '+model:'通信できませんでした';clearTimeout(tm);if(e&&e.name==='AbortError')break;continue}
            clearTimeout(tm);
            if(r.ok)break outer;
            var t='';try{var ej=await r.json();t=ej&&ej.error&&(ej.error.status||ej.error.message)||''}catch(x){}
            last='Gemini '+r.status+(t?' '+t:'')+' / '+model;
            if(r.status===400&&!noThink[model]&&think(model)){noThink[model]=1;tr--;continue}
            if(r.status===503||r.status===500||r.status===429){busy=true;if(tr===0)await new Promise(function(ok){setTimeout(ok,1500)});else break;continue}
            if(r.status===404||r.status===403)break;
            throw cerr('error',last);
          }
        }
        if(!r||!r.ok)throw cerr(busy?'rate_limited':'error',last||'Gemini');
        var j=await r.json();
        var c=(j.candidates||[])[0];var txt=c&&c.content&&c.content.parts?c.content.parts.map(function(p){return p.text||''}).join(''):'';
        if(!txt)throw cerr('empty_completion');
        try{return JSON.parse(txt.replace(/^\s*```(?:json)?\s*/,'').replace(/\s*```\s*$/,''))}catch(e){throw cerr('invalid_json')}
      }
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
      +row('gemini','写真・文章の読み取り（Gemini）',getKey()?'設定済み':'未設定')
      +(configured?row('logout','ログアウト',''):'');
  };
  window.__inviteBox=function(v,it){
    if(!it||!v||!v.inv)return '<div class="f" style="margin-top:6px"><span>一緒に使う人</span><p class="hint" style="margin:0">保存すると、招待リンクを作れます。</p></div>';
    var u=location.origin+location.pathname+'#j-'+v.id+'-'+v.inv;var n=Array.isArray(v.members)?v.members.length:1;
    return '<div class="f" style="margin-top:6px"><span>一緒に使う人（いま'+n+'人）</span><p class="hint" style="margin:0 0 8px">招待リンクを開いてGoogleでログインした人が、この旅行を見たり編集したりできます。リンクを知っている人は誰でも参加できるので、送る相手に気をつけてください。ほかの旅行は見えません。</p><button type="button" class="btn ghost wide" data-copy="'+esc(u)+'">招待リンクをコピー</button></div>';
  };
  function keyDialog(){
    var el=document.createElement('div');el.className='cfm on';el.setAttribute('role','dialog');
    var li='style="margin:0 0 6px"';
    el.innerHTML='<form class="cfmb" style="max-height:86vh;overflow:auto"><p class="cfmt">写真・文章の読み取り（Gemini）</p>'
      +'<p class="cfms" style="margin:0 0 10px">予約メールのスクリーンショットや文章から、予定や予約を読み取る機能です。Google の Gemini API を無料枠で使います。</p>'
      +'<div style="font-size:14px;font-weight:700;margin:12px 0 6px">APIキーの作り方</div>'
      +'<ol style="margin:0 0 10px;padding-left:20px;font-size:14px;line-height:1.55">'
      +'<li '+li+'><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="color:var(--c);font-weight:700">Google AI Studio のAPIキーのページ</a>を開き、Googleアカウントでログインします。</li>'
      +'<li '+li+'>「APIキーを作成」を押します。プロジェクトを聞かれたら「Default Gemini Project」などを選びます。</li>'
      +'<li '+li+'>できたキーの横のコピーボタンを押して、下の欄に貼り付けて「保存」します。</li>'
      +'</ol>'
      +'<div style="font-size:14px;font-weight:700;margin:12px 0 6px">注意</div>'
      +'<ul style="margin:0 0 14px;padding-left:20px;font-size:13px;line-height:1.55;color:var(--mute)">'
      +'<li '+li+'>「お支払い情報を設定」をしなければ無料のままです。上限を超えても請求はされず、その日は使えなくなるだけです。</li>'
      +'<li '+li+'>キーは他の人に教えないでください。この端末のブラウザにだけ保存され、同行者はそれぞれ自分のキーを入れます。</li>'
      +'<li '+li+'>無料枠では、送った写真や文章が Google のサービス改善に使われることがあります。気になる部分は隠したスクリーンショットを使ってください。</li>'
      +'<li '+li+'>「混み合っています」と出たときは、少し時間をおいて試してください。</li>'
      +'</ul>'
      +'<label class="fl" style="margin:0 0 14px"><span class="k">APIキー</span><input name="k" autocomplete="off" spellcheck="false" placeholder="AQ.… または AIza…" value="'+esc(getKey())+'"></label>'
      +'<div class="foot"><button type="submit" class="btn">保存</button><button type="button" class="btn ghost" data-x>キャンセル</button></div>'
      +(getKey()?'<button type="button" class="btn ghost wide" data-del style="margin-top:10px;color:#d23b3b">キーを削除して読み取りをオフにする</button>':'')
      +'</form>';
    document.body.appendChild(el);
    var f=el.querySelector('form');
    var save=function(v){try{if(v)localStorage.setItem(KEY_NAME,v);else localStorage.removeItem(KEY_NAME)}catch(x){}location.reload()};
    f.onsubmit=function(e){e.preventDefault();save(f.elements.k.value.trim())};
    el.querySelector('[data-x]').onclick=function(){el.remove()};
    var d=el.querySelector('[data-del]');if(d)d.onclick=function(){save('')};
    el.onclick=function(e){if(e.target===el)el.remove()};
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-web]');if(!b)return;
    e.stopPropagation();
    if(b.dataset.web==='gemini')keyDialog();
    else if(b.dataset.web==='logout')ready.then(function(x){if(x)x.AU.signOut(x.auth).then(function(){location.hash='';location.reload()})});
  },true);
})();
