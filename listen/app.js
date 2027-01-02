'use strict';
const $=id=>document.getElementById(id), {lessons:L,dict:D,quiz:Q}=audioCourse, A=$('audio'), key='tingjian.voa.2', legacy='tingjian.voa.1', pad=n=>(''+n).padStart(2,'0'), fmt=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60)), day=()=>Math.floor((Date.now()+28800000)/86400000), date=d=>new Date(d*86400000).toISOString().slice(0,10), esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let db={l:0,i:0,records:{},words:{},days:{},rate:1,quiz:{}},notice;
function msg(s){$('toast').textContent=s;clearTimeout(notice);notice=setTimeout(()=>$('toast').textContent='',2600)}
function lost(){$('status').textContent='无法保存到浏览器，请导出备份'}
// The old course stored zero-based offsets. Remap by each retained line's original ID.
function migrate(x){
 const ids=new Map(),wordsByLine=new Map();
 L.forEach((l,li)=>l.sentences.forEach((v,i)=>{
  const k=li+':'+i;ids.set(li+':'+(v.sourceId-1),k);
  for(const w of v.en.toLowerCase().replaceAll('’',"'").match(/[a-z0-9]+(?:'[a-z]+)*/g)||[])
   if(!wordsByLine.has(w))wordsByLine.set(w,k);
 }));
 if(!Number.isInteger(x.l)||!Number.isInteger(x.i)||!L[x.l]||x.i<0||x.i>=L[x.l].originalCount)throw Error();
 const lines=L[x.l].sentences,i=lines.findIndex(v=>v.sourceId>x.i);
 const records=Object.fromEntries(Object.entries(x.records).filter(([k])=>ids.has(k)).map(([k,v])=>[ids.get(k),v]));
 const words=Object.fromEntries(Object.entries(x.words).map(([w,k])=>[w,ids.get(k)??wordsByLine.get(w.toLowerCase())??null]));
 const quiz={...x.quiz};delete quiz['5-4'];
 return {...x,i:i<0?lines.length-1:i,records,words,quiz};
}
try{
 const current=localStorage.getItem(key),old=current?null:localStorage.getItem(legacy);
 if(current)Object.assign(db,JSON.parse(current));
 else if(old)Object.assign(db,migrate(JSON.parse(old)));
}catch{lost()}
function save(){try{localStorage.setItem(key,JSON.stringify(db))}catch{lost()}}
let running=false,stamp=Date.now(),tab=0,filter=0,mode=0,loop=false,ab=null,rate=db.rate,ready=false,seekTo=0,ended=true,run=0,playingIdx=-1,playStart=0,practice='core',qidx=0,locked=false,shown=false,spoken=false;
const les=()=>L[db.l],ss=()=>les().sentences,s=()=>ss()[db.i],id=(l=db.l,i=db.i)=>l+':'+i,blank=()=>({p:0,r:0,m:0}),rec=(l=db.l,i=db.i)=>db.records[id(l,i)]||blank(),edit=()=>db.records[id()]??=blank(),due=r=>r.next!=null&&r.next<=day();
function timer(){const now=Date.now(),d=day();if(running&&(!document.hidden||!A.paused)){db.days[d]=(db.days[d]||0)+Math.min(2,(now-stamp)/1000)}stamp=now;const n=db.days[d]||0;$('timer').textContent=(running?'Ⅱ ':'▷ ')+fmt(n)+' / 35:00';if(running&&Math.floor(n)>=2100&&db.goalDay!==d){db.goalDay=d;save();finished('今日已练满 35 分钟');if(A.paused&&!$('dlg').open&&!$('input')?.value)summary('today')}
 if(Math.floor(n)%5===0&&running)save()}
$('timer').onclick=()=>{running=!running;stamp=Date.now();timer();save()};
setInterval(timer,1000);timer();addEventListener('pagehide',save);document.addEventListener('visibilitychange',()=>{save();stamp=Date.now()});
function modal(title,html){$('topic').textContent=title;$('body').innerHTML=html;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
$('close').onclick=()=>$('dlg').close();
const btn=(label,act,cl='alt')=>'<button type="button" data-act="'+act+'" class="'+cl+'">'+label+'</button>';
const wave=document.querySelector('canvas'),ctx=wave.getContext('2d');
function draw(t){
 let n=Math.round(wave.clientWidth),h=wave.clientHeight;if(n<=0)return;
 const dpr=Math.min(2,devicePixelRatio||1);if(wave.width!==Math.round(n*dpr)||wave.height!==Math.round(h*dpr)){wave.width=n*dpr;wave.height=h*dpr}
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,n,h);
 const {duration,wave:peaks}=les(),lo=ss()[ab?ab[0]:db.i].start,hi=ss()[ab?.[1]??db.i].end;
 ctx.fillStyle='#ffffff17';ctx.fillRect(lo/duration*n,0,Math.max(2,(hi-lo)/duration*n),h);
 for(let x=1;x<n;x+=4){const y=Math.max(3,peaks[Math.floor(x*peaks.length/n)]/100*(h-3)),u=x/n*duration;ctx.fillStyle=u<=t?'#75efcf':u>=lo&&u<=hi?'#fff':'#86a4c4';ctx.fillRect(x,(h-y)/2,2.5,y)}
 ctx.fillStyle='white';ctx.fillRect(n*t/duration,0,2,h);$('pos').textContent=fmt(t);$('seek').value=t
}
const curr=()=>ended?seekTo:A.currentTime;
addEventListener('resize',()=>draw(curr()));
function load(l,i=0){
 stop();db.l=l;db.i=i;ready=false;mode=0;loop=false;ab=null;tab=filter=qidx=0;const c=les();$('finish').hidden=true;
 $('lesson').textContent=c.id+'   /   VOA   ·   LEVEL 2';
 $('title').textContent=c.title.split(' - ').slice(1).join(' – ');$('cn').textContent=c.shortTitle.slice(4)+'  ·  '+ss().length+' 句';$('dur').textContent=fmt(c.duration);$('seek').max=c.duration;
 A.src=c.id+'.mp3?v=dialogue2';A.preservesPitch=true;A.load();A.playbackRate=rate;focusLine(i);controls();
}
function controls(){
 $('play').classList.toggle('active',!A.paused);$('rate').textContent=rate.toFixed(rate===1?1:2).replace(/(\.\d)0$/,'$1')+'×';
 $('mode').textContent=ab?.length===2?'A–B':mode?'整课':'单句';$('repeat').classList.toggle('on',loop);$('repeat').textContent=loop?'循环中':'循环';
 $('ab').classList.toggle('on',!!ab);$('ab').textContent=ab?ab.length===1?'选结束句':'取消 A–B':'A–B 复读';
 $('prev').disabled=db.i===0;$('next').disabled=db.i===ss().length-1;
 $('range').textContent=ab?.length===2?'第 '+(ab[0]+1)+'–'+(ab[1]+1)+' 句':'第 '+(db.i+1)+' / '+ss().length+' 句'
}
function stats(){
 const total=ss().filter((v,i)=>rec(db.l,i).p).length;
 $('tally').textContent='已听 '+total+' / '+ss().length;
 $('progress').style.width=(100*total/ss().length)+'%';
 $('avatar').textContent=s().speaker.replace(/^Ms[.] /,'')[0];
 if(total===ss().length&&$('finish').hidden)finished('全课已听完');
 $('who').textContent=pad(db.i+1)+'  ·  '+s().speaker;$('mark').textContent=rec().star?'★ 已标难句':'☆ 标难句';$('mark').classList.toggle('on',!!rec().star);
 $('book').textContent='复习本'+(Object.values(db.records).some(due)?' •':'');
 controls()
}
function list(scroll=false){
 [...$('filters').children].forEach((e,j)=>e.classList.toggle('on',j===filter));
 $('list').innerHTML=ss().map((v,j)=>{
 const r=rec(db.l,j);if(![true,r.star,r.m>0,!r.p][filter])return '';
 return '<button class="item '+(j===db.i?'selected':'')+'" data-line="'+j+'"><span>'+pad(j+1)+'</span><b>'+esc(v.speaker)+'</b><span class="grow"></span><small>'+(r.star?'★ ':'')+(due(r)?'待复测':r.m?'待巩固':r.p?'✓':'')+'</small><time>'+fmt(v.start)+'</time></button>'
 }).join('')||'<p class="soft hint">这里还没有句子。</p>';
 if(scroll){const el=$('list').querySelector('.selected');if(el)$('list').scrollTop=el.offsetTop-$('list').offsetTop-$('list').clientHeight/2}
}
function stop(){A.oncanplay=null;run++;A.pause();playingIdx=-1}
function focusLine(i){db.i=i;seekTo=s().start;ended=true;spoken=shown=locked=false;stats();list(true);work();draw(seekTo);save()}
function go(i,autoplay=true){if(i<0||i>=ss().length)return;stop();ab=null;focusLine(i);if(autoplay)play()}
function play(){
 if(A.error)return msg('音频载入失败，请重新打开页面');
 if(!ready){
  A.oncanplay=()=>{A.oncanplay=null;ready=true;play()};
  if(ended)A.currentTime=seekTo;
  A.play().catch(e=>{if(e.name!=='AbortError')msg('未能播放，请再点一次播放')});return
 }
 if(ended){A.currentTime=seekTo;ended=false}
 A.playbackRate=rate;playingIdx=db.i;playStart=A.currentTime;
 const gen=++run;
 A.play().then(()=>{if(gen!==run)return;spoken=true;if(!running){running=true;stamp=Date.now();timer()}controls();tick(gen)}).catch(e=>{if(e.name!=='AbortError')msg('未能播放，请再点一次播放')})
}
A.onloadedmetadata=()=>{ready=true;A.playbackRate=rate;if(ended&&seekTo)A.currentTime=seekTo};
A.onpause=A.onplay=controls;
A.onerror=()=>msg('音频载入失败，请检查网络后重新打开');
function heard(){
 if(playingIdx===db.i&&playStart<=s().start+.24&&A.currentTime>=s().end-.06){const r=edit();r.p++;r.lastPlay=day();playingIdx=-1;stats();list();save()}
}
function boundary(){
 if(ended)return;
 const t=A.currentTime; if(t>=s().end-.015)heard();
 const last=ab?.[1]??(mode?ss().length-1:db.i);
 if(t>=(last===ss().length-1?les().duration-.015:Math.min(ss()[last].end+.025,ss()[last+1].start-.016))||A.ended){
  const i=ab?.[0]??(mode?0:db.i);stop();ended=true;seekTo=ss()[i].start;
  if(loop||ab?.length===2){if(db.i!==i)focusLine(i);play()}else{if(db.i!==i)seekTo=s().start;draw(t);controls();
    if(last===ss().length-1){
     finished('已到本课结尾');
     if(mode&&!$('dlg').open)summary('lesson')
    }else if(db.goalDay===day()&&db.goalShown!==day()&&!$('dlg').open&&!$('input')?.value)summary('today')
  }
 }else if(db.i<last&&t>=ss()[db.i+1].start){
  db.i++;playingIdx=db.i;playStart=s().start;shown=locked=false;spoken=true;stats();list(true);if(tab!==3)work();save()
 }
}
function tick(gen){if(gen!==run||A.paused)return;draw(A.currentTime);boundary();if(gen===run)setTimeout(()=>tick(gen),16)}
A.onended=boundary;
$('play').onclick=()=>{if(!A.paused)stop();else{if(ended&&mode&&!ab&&db.i===ss().length-1)focusLine(0);play()}};
$('prev').onclick=()=>go(db.i-1);$('next').onclick=()=>go(db.i+1);
$('repeat').onclick=()=>{if(ab)ab=null;loop=!loop;controls();draw(curr())};
$('mode').onclick=()=>{stop();if(ab){ab=null;loop=false;mode=0}else mode=1-mode;ended=true;seekTo=mode?0:s().start;if(mode){tab=0;focusLine(0)}controls();draw(seekTo)};
$('rate').onclick=()=>{const rates=[1,.85,.75,.7,1.15,1.3];db.rate=rate=rates[(rates.indexOf(rate)+1)%rates.length];A.playbackRate=rate;save();controls()};
$('seek').oninput=e=>{const t=+e.target.value,was=!A.paused;stop();ab=null;const idx=ss().findLastIndex(v=>v.start<=t);if(db.i!==idx)focusLine(Math.max(0,idx));seekTo=Math.min(t,mode?les().duration-.02:s().end-.02);ended=true;controls();draw(seekTo);if(was)play()};
$('ab').onclick=()=>{stop();mode=0;loop=false;ab=ab?null:[db.i];seekTo=s().start;ended=true;controls();draw(curr());if(ab)msg('起点为当前句，请在列表点选结束句')};
$('list').onclick=e=>{let b=e.target.closest('[data-line]');if(!b)return;let j=+b.dataset.line;if(matchMedia('(max-width:800px)').matches)window.scrollTo(0,0);if(ab?.length===1){ab=[Math.min(ab[0],j),Math.max(ab[0],j)];loop=true;focusLine(ab[0]);play()}else go(j)};
$('mark').onclick=()=>{edit().star=!rec().star;stats();list();save()};
[...$('filters').children].forEach((b,i)=>b.onclick=()=>{filter=i;list(true)});
const tokens=t=>t.replace(/[’‘]/g,"'").match(/[A-Za-z0-9]+(?:'[A-Za-z]+)*/g)||[],norm=t=>tokens(t.toLowerCase().replace(/(\d)(am|pm)\b/g,'$1 $2').replace(/\ba\.m\./g,'am').replace(/\bp\.m\./g,'pm')).join(' '), same=(a,b)=>norm(a)===norm(b);
const prompts={'1:35':'面试定在几点？','2:1':'约定见面的时间是几点？','2:2':'他们迟到了多久？','2:16':'她等了多久？'};
const answers={'1:35':/^(?:10|ten|十)(?:00|:00|点|点钟|am|o'clock)?$/,'2:1':/^(?:8|08|eight|八)(?:00|:00|点|点钟|am|o'clock)?$/,'2:2':/^(43|fortythree|四十三)(minutes?|mins?|分钟|分)?$/,'2:16':/^(15|fifteen|十五)(minutes?|mins?|分钟|分)?$/};
function answerTime(a){return same(a,s().en)||answers[id()]?.test(a.toLowerCase().replace(/上午|早上|明天|[.\s-]/g,'').replace(/(\d):00am/,'$1am'))}
function wordUI(t,a=''){
 const aligned=align(t,a);let pos=0;
 return t.replace(/[&<>]/g,c=>'&#'+c.charCodeAt(0)+';').replace(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g,v=>{
 const k=aligned.words[pos++]?.ok?0:-1;
 const b=btn(v,'word:'+v,'');return a&&k<0?'<mark>'+b+'</mark>':b})
}
function details(a=''){
 let v=s(),n=v.note||{};
 return '<div class="en">'+wordUI(v.en,a)+'</div><p>'+esc(v.zh)+'</p><div class="hint">点英文单词查义或收藏</div>'+[['listening','听辨提示'],['vocab','词汇搭配'],['grammar','句子结构']].map(([k,name])=>n[k]?'<details><summary>'+name+'</summary><p>'+esc(n[k])+'</p></details>':'').join('')+'<div class="flex end">'+btn('重听本句','again')+btn(db.i===ss().length-1?'本课总结':'下一句','next','primary')+'</div>'
}
function expose(){shown=true;let r=edit();if(r.seen==null&&r.attempt==null&&r.next==null)r.next=day()+1;r.seen=day();save()}
function tabs(){[...$('tabs').children].forEach((b,i)=>b.classList.toggle('on',tab===i))}
[...$('tabs').children].forEach((b,i)=>b.onclick=()=>{if(tab===i)return;tab=i;if(i!==0){stop();A.oncanplay=null;ab=null;loop=false;mode=0;seekTo=s().start;ended=true;controls();draw(curr())}locked=false;work()});
let expected='',partial=false;
function work(){
 tabs();let h='',v=s(),r=rec();const box=$('work');
 if(tab===1){
 h=shown?details():'<p class="soft">先听一遍，再对照原文。看过答案后，本句今天只算练习。</p><div class="flex">'+btn('播放本句','again')+btn('展开原文与解析','reveal','primary')+'</div>';
 }else if(tab===3){
 let qs=Q[les().id],q=qs[qidx],ans=db.quiz[db.l+'-'+qidx];
 h='<p class="hint">课后巩固 · '+(qidx+1)+' / '+qs.length+'　不计听力成绩</p><p>'+esc(q.q)+'</p><div class="flex">'+q.options.map((o,j)=>btn(esc(o),'quiz:'+j,ans==null?'alt':j===q.ans?'good':j===ans?'bad':'alt')).join('')+'</div>'+(ans==null?'':'<p class="soft">'+esc(q.exp)+'</p>')+'<div class="flex end">'+btn(qidx===qs.length-1?'本课总结':'下一题','more')+'</div>';
 }else{
 partial=tab===2&&practice!=='full';expected=v.en;
 if(tab===2){
 h='<div class="flex">'+[['core','核心词'],['weak','弱读词'],['full','整句']].map(([k,n])=>btn(n,'type:'+k,k===practice?'primary':'alt')).join('')+'</div>';
 if(partial){
 expose();const words=tokens(v.en),kw=(v.keywords||[]).flatMap(x=>tokens(x.toLowerCase()));
 let j=practice==='weak'?words.findIndex(x=>/^(to|at|of|for|a|an|the|and|her|him|can|in|is|have|has|are|was|do)$/i.test(x)):words.findIndex(x=>kw.includes(x.toLowerCase()));
 if(j<0){j=words.reduce((p,c,i)=>c.length>words[p].length?i:p,0);h+='<p class="hint">本句没有匹配词，改练长词。</p>'}
 let count=0;expected=words[j];h+='<p class="en">'+esc(v.en).replace(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g,x=>count++===j?'<span class="blank">_____</span>':x)+'</p>'
 }}
 let prompt=tab===0&&prompts[id()];
 let practiceOnly=r.seen===day()||r.attempt===day()||partial;
 h+='<p>'+(prompt|| (partial?'听本句，写下缺少的单词。':mode||ab?'听完整段，暂停后可切回单句练习。':'听原音，写下你听到的这一句。'))+'</p>';
 if(!mode&&!ab)h+='<textarea id="input" maxlength="1400" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="你的答案" placeholder="'+(prompt?'可以用数字回答':partial?'填入一个词':'听不清的地方用 ___ 留空')+'"></textarea><div class="bar">'+btn('重听','again')+btn('没听清','skip','')+btn('核对','submit','primary')+'</div><p class="tiny">'+(practiceOnly?'练习模式 · 不计独立首答':due(r)?'到期复测 · 独立记录':r.attempt!=null?'提前复习 · 不改变复测日期':r.seen!=null?'复习练习 · 已看过原文':'首次盲听 · 忽略大小写和标点')+'</p>';
 else h+=btn('切回单句','single')
 }
 box.innerHTML=h;
}
function misses(a,expected){
 const found=tokens(a.toLowerCase());return tokens(expected.toLowerCase()).filter(w=>{let i=found.indexOf(w);if(i<0)return true;found.splice(i,1);return false})
}
function adaptive(){
 const all=records(),counts={};
 for(const [l,i,r] of all)for(const h of r.history||[])for(const w of h.missed||[])if(/^(at|to|a|an|of|for|the|is|in|on|and|are|her|or|it|have|was|has|from|can)$/.test(w))counts[w]=(counts[w]||0)+1;
 const ranked=Object.keys(counts).sort((a,b)=>counts[b]-counts[a]), options=[];
 L.forEach((lesson,l)=>lesson.sentences.forEach((v,i)=>{const r=rec(l,i),w=tokens(v.en.toLowerCase());if(r.p||r.seen!=null||id()===id(l,i)||w.length>11||w.length<3)return;const pri=ranked.findIndex(k=>w.includes(k));if(pri>=0)options.push([l,i,pri,w.length])}));
 options.sort((a,b)=>a[2]-b[2]||a[3]-b[3]);
 return options.slice(0,6)
}
function grade(skip){
 if(locked||!$('input'))return;
 const a=$('input').value.trim();if(!spoken)return msg('先播放本句原音');if(!a&&!skip)return msg('先填答案，没听清也可以直接标记');
 let r=edit(),d=day(),timed=tab===0&&!!prompts[id()],ok=!skip&&(timed?answerTime(a):same(a,expected)),label='练习',first=r.attempt==null&&r.seen==null;
 let independent=!partial&&r.seen!==d&&r.attempt!==d&&(due(r)||first);
 if(independent){
 label=first?'独立首答':'到期复测';r.attempt=d;r.history??=[];r.history.push({d,ok,a:skip?'':a,missed:(!skip&&!timed&&!ok)?misses(a,expected):[],type:timed?'时间':'整句',label});
 }
 if(partial){
 const fixes=r.fixes??={};
 const w=expected.toLowerCase();
 if(!ok)fixes[w]=0;else if(fixes[w]!=null)fixes[w]=Math.min(3,fixes[w]+1)
 if(fixes[w]!=null)label+=' · 拼写连对 '+fixes[w]+'/3';
 }
 if(!ok){
 r.m=(r.m||0)+1;r.r=0;r.next=d+1;r.wrong=skip?'未听清':a;r.fix=0;
 }else if(independent){
 r.m=Object.values(r.fixes||{}).some(n=>n<3)?Math.max(1,r.m):0;r.fix=0;r.r=Math.min(5,r.r+1);r.next=r.r<5?d+[1,2,4,8][r.r-1]:null;
 }else if(r.m&&!timed){r.fix=(r.fix||0)+1}
 if(ok&&partial&&r.r>0&&!Object.values(r.fixes||{}).some(n=>n<3))r.m=0;
 if(r.seen==null&&r.attempt==null&&r.next==null)r.next=d+1;
 locked=true;stop();expose();stats();list();save();
 const result=skip?'已标记 · 下次重听':ok?'答对了':'再听一遍';
 $('work').innerHTML='<div class="reply '+(ok?'good':'bad')+'"><b>'+result+' · '+label+'</b>'+(skip?'':'<div>你的答案　'+(timed||partial||ok?esc(a):showAnswer(s().en,a))+'</div>')+(!ok&&partial?'<div>缺词　'+esc(expected)+'</div>':'')+(r.m&&ok?'<p>订正正确，保留到期盲测。</p>':'')+'</div>'+(!ok&&!partial&&!timed?coach(s().en,a,skip):'')+details(!ok&&!timed&&!partial&&!skip?a:'')+'<div class="flex">'+btn('再练本句','retry','alt')+'</div>';
 if(db.i===ss().length-1){finished('已到本课结尾');summary('lesson')}
 else if(db.goalDay===day()&&db.goalShown!==day())summary('today')
}
function word(w){
 const k=w.toLowerCase(),m=D[k]||D[k.replace(/(s|ed|ing)$/,'')]||'可回到原句结合译文理解。';
 modal(w,'<p>'+esc(m)+'</p><div class="flex">'+btn('单词发音','say:'+k)+btn(Object.hasOwn(db.words,k)?'取消收藏':'收藏单词','collect:'+k,'primary')+'</div>')
}
function rows(arr){return arr.map(([l,i])=>{let v=L[l].sentences[i],r=rec(l,i);return '<button class="item" data-act="jump:'+l+':'+i+'"><span>'+L[l].id+' · '+pad(i+1)+'</span><b>'+esc(v.speaker)+'</b><span class="grow"></span><small>'+(due(r)?'今日复测':r.next?'复习 '+date(r.next).slice(5):r.r===5?'完成 5 轮':fmt(v.start))+'</small></button>'}).join('')||'<p class="hint">暂时没有记录。</p>'}
function records(){return Object.entries(db.records).map(([k,r])=>[...k.split(':').map(Number),r])}
function review(type='due'){
 const all=records().sort((a,b)=>(b[2].m||0)-(a[2].m||0)),sched=all.filter(a=>due(a[2]));
 const kinds={more:['换句练',adaptive()],due:['到期',sched],wrong:['错句',all.filter(a=>a[2].m)],star:['难句',all.filter(a=>a[2].star)],plan:['计划',all.filter(a=>a[2].next!=null).sort((a,b)=>a[2].next-b[2].next)]};
 modal('复习本','<div class="flex">'+Object.entries(kinds).map(([k,[t,v]])=>btn(t+' '+v.length,'rev:'+k,type===k?'primary':'alt')).join('')+'</div><p class="hint">'+(type==='more'?'按独立听写中漏掉的小词，挑没听过的短句。不会提前展示目标词。':'按句复测，常错优先。首次答对后，依次隔 1、2、4、8 天再听。答错次日重测，书面订正不移出错句。')+'</p>'+rows(kinds[type][1]))
}
function picked(){
 modal('选择课程',L.map((l,j)=>'<button class="item '+(j===db.l?'selected':'')+'" data-act="pick:'+j+'"><span>'+l.id+'</span><b>'+esc(l.shortTitle.slice(4))+'</b><span class="grow"></span><small>'+l.sentences.length+' 句 · '+fmt(l.duration)+'</small></button>').join(''))
}
$('pick').onclick=picked;$('book').onclick=()=>review();
$('notes').onclick=()=>modal('生词本',Object.entries(db.words).map(([w,v])=>'<div class="soft">'+btn(esc(w),'word:'+w)+' '+(v?btn('回到原句','jump:'+v,''):'<small>原句已移除</small>')+'</div>').join('')||'<p class="hint">在逐句精听里点英文单词，就能查义和收藏。</p>');
$('timeDrill').onclick=()=>modal('时间辨听','<p class="hint">从原课抽出的时间点和时长。选一句，盲听后直接填数字。</p>'+rows(Object.keys(prompts).map(k=>k.split(':').map(Number))));
function download(name,text){const uri=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=uri;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(uri),5000)}
function report(){
 const all=records(),hist=all.flatMap(x=>x[2].history||[]).filter(h=>h.d===day()),f=hist.filter(h=>h.label==='独立首答'),r=hist.filter(h=>h.label!=='独立首答'),score=a=>a.length?a.filter(h=>h.ok).length+'/'+a.length:'未测';
 return [date(day())+' · VOA 精听',les().shortTitle+' 第 '+(db.i+1)+' 句','计时 '+fmt(db.days[day()]||0)+' / 35:00','今日独立首答 '+score(f)+'，到期复测 '+score(r),'待复测 '+all.filter(x=>due(x[2])).length+' 句','今日错句 '+(all.filter(x=>x[2].seen===day()&&x[2].m).map(([l,i,r])=>L[l].id+'#'+(i+1)+'（'+r.wrong+'）').join('、')||'无')].join('\n')
}
$('extra').onclick=()=>modal('进度与导出','<div class="soft" style="white-space:pre-wrap">'+esc(report())+'</div><p class="hint">计时从播放开始，可点顶部暂停。首答和到期复测按原句或时间题核对，填空、订正和巩固不计入。按北京时间换日。</p><div class="flex">'+btn('复制今日记录','copy','primary')+btn('导出进度','backup')+btn('导入进度','restore')+btn('本课双语字幕','srt')+btn('本课词句卡片','csv')+'</div><input type="file" id="up" accept=".json" hidden>');
function stampSrt(t){return '00:'+fmt(t)+','+String(Math.round(t*1000)%1000).padStart(3,'0')}
function restore(f){
 if(!f||f.size>8000000)return;
 f.text().then(t=>{const o=JSON.parse(t);if(![legacy,key].includes(o.format)||!o.db)throw Error();
 const x=o.format===legacy?migrate(o.db):o.db;if(!L[x.l]?.sentences[x.i]||!Number.isInteger(x.i)||!Number.isInteger(x.l)||!x.days||!x.quiz||!x.records||!x.words||!Object.keys(x.words).every(w=>/^[a-z0-9']+$/i.test(w)&&(x.words[w]===null||(/^\d:\d+$/.test(x.words[w])&&L[x.words[w].split(':')[0]]?.sentences[x.words[w].split(':')[1]])))||!Object.keys(x.records).every(k=>/^\d:\d+$/.test(k)&&L[k.split(':')[0]]?.sentences[k.split(':')[1]]&&typeof x.records[k]==='object'&&x.records[k]&&(!x.records[k].history||Array.isArray(x.records[k].history))))throw Error();
 if(!confirm('用这份独立版备份替换当前浏览器的进度？'))return;localStorage.setItem(key,JSON.stringify(x));location.reload()
 }).catch(()=>alert('导入失败，请使用本站导出的 JSON 备份。'))
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;const [a,k,n]=b.dataset.act.split(':');
 switch(a){
 case 'dismiss':$('dlg').close();break;
 case 'scope':summary(k);break;
 case 'recap':$('dlg').close();load(+k,+n);window.scrollTo(0,0);play();break;
 case 'classlist':picked();break;
 case 'pick':case 'jump':$('dlg').close();load(+k,+n||0);window.scrollTo(0,0);break;
 case 'next':if(db.i===ss().length-1)summary('lesson');else{tab=0;go(db.i+1,false);window.scrollTo(0,0)}break;
 case 'again':case 'single':stop();ab=null;loop=false;mode=0;seekTo=s().start;ended=true;controls();if(a==='single')work();else play();break;
 case 'retry':locked=false;work();break;
 case 'reveal':if(!spoken)return msg('先听一次原音');if(rec().seen==null&&rec().attempt==null)edit().next=day()+1;expose();work();break;
 case 'type':practice=k;work();break;
 case 'submit':case 'skip':grade(a==='skip');break;
 case 'word':word(k);break;
 case 'say':if('speechSynthesis' in window){speechSynthesis.cancel();let u=new SpeechSynthesisUtterance(k);u.lang='en-US';speechSynthesis.speak(u)}else alert('此浏览器不支持单词发音');break;
 case 'collect':if(Object.hasOwn(db.words,k))delete db.words[k];else db.words[k]=id();save();$('dlg').close();break;
 case 'rev':review(k);break;
 case 'quiz':db.quiz[db.l+'-'+qidx]=+k;save();work();break;
 case 'more':if(qidx===Q[les().id].length-1){qidx=0;work();summary('lesson');break}qidx=(qidx+1)%Q[les().id].length;work();break;
 case 'backup':download('听见-'+date(day())+'.json',JSON.stringify({format:key,db}));break;
 case 'restore':$('up').onchange=e=>restore(e.target.files[0]);$('up').click();break;
 case 'copy':if(!navigator.clipboard){b.textContent='请选中上方文字复制';break}navigator.clipboard.writeText(report()).then(()=>b.textContent='已复制').catch(()=>b.textContent='请选中上方文字复制');break;
 case 'srt':download(les().id+'.srt',ss().map(v=>v.id+'\n'+stampSrt(v.start)+' --> '+stampSrt(v.end)+'\n'+v.en+'\n'+v.zh+'\n').join('\n'));break;
 case 'csv':download(les().id+'.csv','\ufeff'+ss().map(v=>[v.en,v.zh,v.note?.listening].map(t=>'"'+(t||'').replaceAll('"','""')+'"').join(',')).join('\n'));break
 }
});
document.addEventListener('keydown',e=>{if(e.isComposing||$('dlg').open)return;if(e.key==='Enter'&&e.target.id==='input'&&!e.shiftKey){e.preventDefault();grade(false)}else if(e.code==='Space'&&e.target===document.body){e.preventDefault();$('play').click()}});
// Compare in sequence so that repeated words and omitted phrases stay aligned.
function align(text,answer){
 const ref=tokens(text),typed=tokens(answer).slice(0,300),a=ref.map(norm),b=typed.map(norm);
 const d=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)
  d[i][j]=a[i]===b[j]?1+d[i+1][j+1]:Math.max(d[i+1][j],d[i][j+1]);
 let i=0,j=0;
 const words=ref.map(w=>({w,ok:false})),hits=new Set(),diff=[];
 while(i<a.length||j<b.length){
  if(i<a.length&&j<b.length&&a[i]===b[j]){words[i++].ok=true;hits.add(j++);continue}
  const missing=[],extra=[];
  while((i<a.length||j<b.length)&&(i===a.length||j===b.length||a[i]!==b[j])){
   if(i<a.length&&(j===b.length||d[i+1][j]>=d[i][j+1]))missing.push(ref[i++]);
   else extra.push(typed[j++])
  }
  diff.push({missing,extra})
 }
 return {words,hits,diff}
}
function showAnswer(t,a){
 const {hits}=align(t,a);let n=0;
 return a.split(/([A-Za-z0-9]+(?:['’‘][A-Za-z]+)*)/).map((x,i)=>i%2&&!hits.has(n++)?'<del>'+esc(x)+'</del>':esc(x)).join('')
}
function classify(t,a,skip,timed){
 if(skip)return '没听清';
 if(timed)return '时间信息';
 const {diff}=align(t,a);
 if(diff.some(x=>x.missing.length>=4))return '长句漏段';
 if(diff.some(x=>x.missing.some(w=>/['’]/.test(w))))return '缩写';
 if(diff.some(x=>x.missing.some(w=>/^(a|an|to|at|the|as|of|in|on|for|and|or|by|is|are|was|it)$/i.test(w))))return '小词';
 return '用词或拼写'
}
const tips={'长句漏段':'先听到停顿，再单独抓后半句的动作。','缩写':'留意代词末尾轻轻带出的辅音。','小词':'把重读词之间的轻音连起来听。','用词或拼写':'先辨开头和词尾，再对照拼写。','没听清':'先抓一个重读词，再向两边补。','时间信息':'先分清几点和多久，再听数字。'};
function cueText(t){
 if(/such a great job/i.test(t))return '把 such a great job 和 as a 整块听，注意两个轻读的 a。';
 if(/go back to being/i.test(t))return '听清 being 的尾音，再听它和后面的 a 怎么连在一起。';
 if(/scare me/i.test(t))return '先抓住句尾的 scare me，再回听谁让说话人害怕。';
 if(/can all leave/i.test(t))return '把 can all 连起来听，注意 all 和 leave 交界处的 L 音。';
 if(/been worrying/i.test(t))return '在 you know 后重新起听，抓住后半句担心的事。';
 if(/lost their job/i.test(t))return '先抓 has lost their job，再听停顿后的人名和部门。';
 return ''
}
function coach(t,a,skip){
 const type=classify(t,a,skip,false);
 return '<div class="cue"><b>'+type+'</b> '+(cueText(t)||tips[type])+'</div>'
}
const stories=[
 '同事们听说预算要削减，担心自己被解雇。开会时，老板却表扬了团队，还要分配新任务。留意大家的猜测和老板实际说的话。',
 '安娜需要一位和自己性格不同的搭档。皮特去面试，最后得到了这份工作。回想老板看重了两人的哪些特点。',
 '安娜和皮特迟到，讲出了两个版本的经过。顾问让他们轮流解释，两人才发现，意见不同恰好能成为节目的亮点。',
 '马戏表演到底算不算艺术？皮特起初不认同安娜。听完表演者讲述如何塑造角色后，他改变了看法。',
 '安娜想休假，丹用新设备帮她挑选行程。设备出了状况，最后反倒是安娜建议丹去度假。',
 '安娜带佩内洛普乘坐水陆两栖观光车。一个男孩一路分享沿途的趣闻，两人决定给他小费。',
 '男孩继续介绍沿途景点，收下小费后离开。两人向船长夸奖他的儿子，船长却说自己根本不认识那个男孩。'
];
$('body').addEventListener('toggle',event=>{
 const key=event.target.dataset?.compare;
 if(!event.target.open||!key||!db.records[key])return;
 const r=db.records[key];r.seen=day();save();
 if(key===id()&&!locked&&$('input')){const text=$('input').value;work();if($('input'))$('input').value=text}
},true);
function finished(label){
 const el=$('finish');el.hidden=false;el.textContent=label+'　 ·　查看学习总结  ›'
}
$('summary').onclick=()=>summary('lesson');
$('finish').onclick=()=>summary($('finish').textContent.includes('35')?'today':'lesson');
function summary(scope){
 const today=scope==='today',d=day(),all=records(),group=all.filter(([l])=>today||l===db.l);
 if(!A.paused)stop();
 running=false;stamp=Date.now();if(db.goalDay===d)db.goalShown=d;timer();save();
 const heardCount=group.filter(([, ,r])=>today?r.lastPlay===d:r.p).length;
 const attempts=[],issues=[],counts=new Map(),freq=new Map();
 for(const [l,i,r] of group){
  const hs=(r.history||[]).filter(h=>!today||h.d===d);
  attempts.push(...hs);
  const last=hs.at(-1);
  if(!last||last.ok)continue;
  const t=L[l].sentences[i].en,a=String(last.a||''),timed=last.type==='时间';
  const kind=classify(t,a,!a,timed);
  counts.set(kind,(counts.get(kind)||0)+1);
  let detail='';
  if(a&&!timed){
   const changes=align(t,a).diff;
   detail=changes.map(x=>{
    const ref=x.missing.join(' '),ans=x.extra.join(' ');
    x.missing.forEach(w=>freq.set(w.toLowerCase(),(freq.get(w.toLowerCase())||0)+1));
    return '<div class="change">'+(ans?'<del>'+esc(ans)+'</del> → ':'漏写 ')+ '<b>'+esc(ref||'多写')+'</b></div>'
   }).join('')
  }
  issues.push({l,i,kind,detail,a,t,when:r.next,who:L[l].sentences[i].speaker})
 }
 issues.sort((a,b)=>(a.when??Infinity)-(b.when??Infinity)||a.l-b.l||a.i-b.i);
 const score=label=>{const g=attempts.filter(h=>h.label===label);return g.length?g.filter(h=>h.ok).length+' / '+g.length:'未测'};
 const ranked=[...counts].sort((a,b)=>b[1]-a[1]),priority=ranked[0]?.[0];
 const repeated=[...freq].filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]).slice(0,5);
 const missing=ss().findIndex((v,i)=>!rec(db.l,i).p);
 const rows=issues.map(({l,i,kind,detail,a,t,when,who})=>
  '<div class="problem"><div class="bar"><b>'+L[l].id+' · '+pad(i+1)+'　'+esc(who)+'</b>'+btn('重听','recap:'+l+':'+i)+'</div>'+
  '<small>'+kind+(when!=null?'　·　'+(when<=d?'已到复测日':date(when).slice(5)+' 复测'):'')+'</small>'+
  '<details data-compare="'+l+':'+i+'"><summary>对照原答与原文</summary><p>原答　'+esc(a||'没听清')+'</p>'+detail+'<p class="reference">'+esc(t)+'</p>'+(cueText(t)?'<p class="cue">'+esc(cueText(t))+'</p>':'')+'</details></div>').join('');
 const metric=(v,k)=>'<div><b>'+v+'</b><small>'+k+'</small></div>';
 const scheduled=all.filter(([, ,r])=>due(r)).length;
 const focus=priority?tips[priority]:attempts.length?'最近一次独立作答都正确。可以换新句试试。':'播放和订正都不算独立作答。听完后盲写一句，再点核对。';
 const full=missing<0;
 modal('学习总结','<div class="tabs scope">'+btn('本课 · '+les().id,'scope:lesson',today?'':'on')+btn('今天 · 全部课程','scope:today',today?'on':'')+'</div>'+
 '<div class="summaryTop"><div class="bar"><b>'+(today?'今日精听':esc($('title').textContent))+'</b><span>'+(today?date(d).slice(5):les().id)+'</span></div>'+
 '<div class="score">'+metric(today?fmt(db.days[d]||0):heardCount+' / '+ss().length,today?'今日用时':'已听句数')+metric(score('独立首答'),'首答正确')+metric(score('到期复测'),'复测正确')+'</div></div>'+
 '<p class="tiny">'+(today?'已听 '+heardCount+' 句 · 北京时间':'本课累计')+' · 填空、订正和巩固不计分</p>'+
 (!today&&full?'<details class="story"><summary>本课讲了什么？</summary><p>'+stories[db.l]+'</p></details>':'')+
 '<div class="focus"><b>'+(priority?'优先练习 · '+priority:attempts.length?'继续保持':'还没有独立作答')+'</b><p>'+focus+'</p>'+
 ranked.map(([k,n])=>'<span>'+k+' '+n+'</span>').join('')+
 (repeated.length?'<details><summary>反复漏写或写错的词</summary>'+repeated.map(([k,n])=>esc(k)+' × '+n).join('　')+'</details>':'')+'</div>'+
 '<div class="bar"><h2>待重听 · '+issues.length+' 句</h2>'+btn('复习本 · '+scheduled+' 到期','rev:due')+'</div>'+
 '<p class="tiny">按每句最近一次独立作答整理。展开对照后，当天再练只算订正。</p>'+rows+
 '<div class="flex actions">'+(today?btn('复制今日记录','copy'):missing>=0?btn('继续第 '+(missing+1)+' 句','jump:'+db.l+':'+missing,'primary'):db.l+1<L.length?btn('进入下一课','pick:'+(db.l+1),'primary'):btn('选择课程','classlist','primary'))+btn('返回练习','dismiss')+'</div>')
}

load(db.l,db.i);
