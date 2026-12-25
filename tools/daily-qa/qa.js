/* npm i jsdom somewhere on NODE_PATH, then: node tools/daily-qa/qa.js [file] [quick] : rules + drive tests for the merged Daily Garden */
const boot=require('./boot'),fs=require('fs'); const FILE=process.argv[2]||require('path').join(__dirname,'../../maths-daily.html'); const QUICK=process.argv[3]==='quick';
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; if(bad<40) console.log('FAIL',m); } };
const strip=s=>String(s).replace(/<[^>]+>/g,' ').replace(/&#8377;/g,'').replace(/,/g,'').replace(/\s+/g,' ').trim();
function badShape(v,p,inArr){ if(v===undefined) return p+' undefined'; if(typeof v==='number'&&!isFinite(v)) return p+' NaN'; if(typeof v==='function') return p+' fn';
  if(Array.isArray(v)){ if(inArr) return p+' nested array'; for(let i=0;i<v.length;i++){ const r=badShape(v[i],p+'['+i+']',true); if(r) return r; } return ''; }
  if(v&&typeof v==='object'){ for(const k in v){ if(k===''||/^__.*__$/.test(k)) return p+' bad key '+k; const r=badShape(v[k],p+'.'+k,false); if(r) return r; } } return ''; }
/* answers whatever question is on screen through real clicks. good=true/false. returns after grading */
function answer(w,good){
  const d=w.document,$=id=>d.getElementById(id),it=w.eval('R.items[R.i]'); const cl=id=>{ const e=$(id); if(e&&!e.disabled) e.click(); };
  if(it.t==='learn'){ cl('gotIt'); return 'learn'; }
  if(it.t==='play'){ w.eval('PL.done=true;R.lock=false'); w.eval('playNext()'); return 'play'; }
  if(it.t==='task'){ it.steps.forEach((_,k)=>cl('ST'+k)); cl('taskDone'); if(it.nbk){ it.check.forEach((_,k)=>{ if(good||k>0) cl('CK'+k); }); } cl('nextBtn'); return 'task'; }
  const once=()=>{
    if(it.t==='mcq'){ let k=it.a; if(!good){ k=it.o.findIndex((_,j)=>j!==it.a&&!(it.gone&&it.gone[j])); } cl('o'+k); }
    else if(it.t==='blanks'){ if(good){ const v=it.v&&it.v.type==='equiv'?null:it.ans.map(a=>a[0]); if(v){ v.forEach((x,k)=>{ w.eval('selSlot('+k+')'); String(x).split('').forEach(c=>w.eval('padKey('+JSON.stringify(c)+')')); }); } else { const m=it.v; it.ans.forEach((_,k)=>{ w.eval('selSlot('+k+')'); const mult=2+Math.floor(k/2); String(k%2?m.d*mult:m.n*mult).split('').forEach(c=>w.eval('padKey('+JSON.stringify(c)+')')); }); } }
      else it.ans.forEach((a,k)=>{ w.eval('selSlot('+k+')'); w.eval('padKey('+JSON.stringify(it.pad==='roman'?'C':'9')+')'); if(!(it.w&&it.w[k]===1)&&it.pad!=='roman'){ w.eval('padKey("9")'); w.eval('padKey("7")'); } }); cl('chkB'); }
    else if(it.t==='order'){ const pool=w.eval('OST.pool.map(function(o){return o.t;})'), used={}; const want=good?it.items:it.items.slice().reverse(); if(!good&&it.extra&&it.extra.length) want[0]=it.extra[0]; want.forEach(t=>{ const p=pool.findIndex((x,i)=>x===t&&!used[i]); used[p]=1; w.eval('pickOrder('+p+')'); }); cl('ordChk'); }
    else if(it.t==='match'){ const R=w.eval('MST.right.map(function(r){return r.k;})'); it.pairs.forEach((_,i)=>{ const t=good?i:(i+1)%it.pairs.length; cl('L'+i); cl('R'+R.indexOf(t)); }); }
    else if(it.t==='sort'){ it.items.forEach((x,i)=>cl('B'+i+'_'+(good?x[1]:(x[1]+1)%it.buckets.length))); cl('sortChk'); }
    else if(it.t==='pickall'){ (good?it.a:[it.o.findIndex((_,k)=>!it.a.includes(k))]).forEach(k=>cl('PK'+k)); cl('pkChk'); }
    else if(it.t==='shade'){ for(let k=0;k<(good?it.need:(it.need===1?2:it.need-1));k++) w.eval('shadeTap('+k+')'); cl('shChk'); }
  };
  once(); if(!w.eval('R.lock')&&!good) once();
  return it.t;
}
function run(w,acc,check){ let g=0; const log=[]; while(w.eval('!!R && !R.ended')&&g++<80){ const it=w.eval('R.items[R.i]'), good=Math.random()<acc; const i0=w.eval('R.i'); const t=answer(w,good);
    if(!/learn|play|task/.test(t)){ ok(w.eval('R.lock'),'not graded '+(it.id||it.sk)+' '+it.t); const res=w.eval('R.results[R.i]'); ok(good?res===true:res===false||(it.t==='mcq'&&it.o.length===2&&res===false),'result '+(it.id||it.sk)+' '+it.t+' good='+good+' res='+res); log.push({it,good}); if(check) check(it,good); const nx=w.document.getElementById('nextBtn'); if(nx) nx.click(); else { ok(false,'no next '+(it.id||it.sk)); w.eval('R.lock=true;goNext()'); } }
    ok(w.eval('!R || R.ended || R.i')!==i0,'stuck '+(it.id||it.sk)); } return log; }
/* 1. boot clean */
{ const b=boot(FILE); ok(!b.errs.length,'boot '+b.errs[0]); const w=b.w;
  ok(w.eval('SKILLS.map(function(s){return s.id}).length===Object.keys(SK).length'),'dup skill id');
  ok(w.eval('Object.keys(PAPER).every(function(k){return SK[k]})'),'PAPER ids '+w.eval('Object.keys(PAPER).filter(function(k){return !SK[k]}).join()'));
  ok(w.eval('Object.keys(FINM).every(function(k){return SK[k]})'),'FINM ids'); ok(w.eval('SKILLS.every(function(s){return CH[s.ch]&&LS[s.learn]})'),'card/chapter');
  ok(w.eval('WORLD_ORDER.every(function(w){return WORLDS[w].stations.every(function(s){return s.skills.every(function(k){return SK[k]})})})'),'station skill ids');
  /* 2. maths finish + copy, worked again independently */
  const cnt={}; for(let i=0;i<(QUICK?300:3000);i++) for(const k of Object.keys(w.eval('FINM'))){ const it=w.eval('FINM.'+k+'()'),m=it.m,r=strip(it.o[it.a]),Y='Yes it is complete'; ok(it.o.length===4,'fin opts '+k+' '+it.o.length); ok(it.o.map(strip).includes(Y),'fin yes '+k); if(m.ok) cnt[k]=(cnt[k]||0)+1;
      ok((r===Y)===m.ok,'fin flag '+k); const q=strip(it.q); if(!m.ok){ let e;
        if(k==='unitary') e='No. Now find '+m.u+' &times; '+m.k+' = '+m.u*m.k; if(k==='story2') e='No. Now take away '+m.c; if(k==='ldiv1') e='No. It must also say that '+(m.n%m.d)+(m.n%m.d===1?' is':' are')+' left'; const g=(a,b)=>b?g(b,a%b):a; if(k==='hcf') e='No. It must say the HCF is '+g(m.a,m.b); if(k==='factors') e='No. '+m.miss+' is missing';
        if(e) ok(r===e,'fin right '+k+' '+r+' / '+e); else ok(r.startsWith('No. The units are missing: '+(m.a+m.b)+' ')&&r.includes(' '+(m.x+m.y)+' '),'fin units '+r);
        if(k==='factors') ok(m.n%m.miss===0&&!new RegExp('written: .*\\b'+m.miss+'\\b').test(q)&&it.o.filter((_,j)=>j!==it.a).map(strip).filter(x=>x!==Y).every(x=>m.n%+x.match(/\d+/)[0]!==0),'factors '+q);
      } else { if(k==='factors'){ const L=q.match(/written: ([\d ]+)/)[1].trim().split(' ').map(Number); let c=0; for(let j=1;j<=m.n;j++) if(m.n%j===0) c++; ok(L.length===c&&L.every(x=>m.n%x===0),'factors full '+q); } if(k==='unitary') ok(q.includes('= '+m.u*m.k),'unitary full'); } }
  for(const k in cnt) ok(cnt[k]/(QUICK?300:3000)>.2&&cnt[k]/(QUICK?300:3000)<.5,'fin complete share '+k);
  for(let i=0;i<(QUICK?300:3000);i++){ const it=w.eval('G.copyCheck()'); ok(it.o.length===4,'copy opts'); const q=it.q.match(/<b>(.*?)<\/b>/)[1]; ok(it.o[it.a]===q&&it.o.filter(x=>x===q).length===1,'copy key'); }
}
/* 3. every fixed question, right and wrong, through the screen */
{ const b=boot(FILE),w=b.w; const ids=w.eval('SKILLS.filter(function(s){return s.topic}).map(function(s){return s.id})'); let items=0;
  for(const id of ids) for(const g of ['bank','fin','nb']){ const len=w.eval('SK["'+id+'"].topic.'+g+'?SK["'+id+'"].topic.'+g+'().length:0'); for(let i=0;i<len;i++) for(const good of [true,false]){ items++;
      w.eval('(function(){var l=SK["'+id+'"].topic.'+g+'(), it=JSON.parse(JSON.stringify(l['+i+'])); it.sk="'+id+'"; it.ch=SK["'+id+'"].ch; runItems({id:"t",mode:"practice",title:"t"},[it]);})()');
      const it=w.eval('R.items[0]'); const t=answer(w,good); if(t!=='task'){ ok(w.eval('R.results[0]')===good,'drive '+it.id+' '+good+' '+w.eval('R.results[0]')); if(!good) ok(!!w.eval('S.wrong["i_'+it.id+'"]')||w.eval('Object.keys(S.wrong).length')>=40,'bank '+it.id); w.document.getElementById('nextBtn').click(); }
      const h=w.document.getElementById('app').innerHTML; ok(!/undefined|NaN|\[object/.test(h),'text '+it.id); } }
  ok(!b.errs.length,'drive errs '+b.errs[0]); console.log('fixed questions driven:',items/2); }
/* 3b. Discovery Lab: every station finished, guided and why answered right and wrong */
{ const D=require('./world-lab.drive.js'); const b=boot(FILE),w=b.w; const st=w.eval('WORLDS.disc?WORLDS.disc.stations.map(function(s){return s.id}):[]'); ok(st.length===8,'8 stations');
  for(let r=0;r<(QUICK?4:30);r++) for(const id of st){ w.eval('openLab("'+id+'")'); let g=0; const good=r%2===0; while(w.eval('!R.ended')&&g++<20){ const it=w.eval('R.items[R.i]'); if(it.t==='play'){ try{ D[it.sc](w); }catch(e){ ok(false,'scene '+id+' '+e.message); break; } w.eval('playNext()'); } else if(it.t==='learn') w.document.getElementById('gotIt').click(); else { answer(w,good); const res=w.eval('R.results[R.i]'); ok(res===good,'station '+id+' '+it.role+' '+res); w.document.getElementById('nextBtn').click(); } }
      ok(w.eval('R.ended'),'station ends '+id); ok(w.eval('S.st["'+id+'"].s')===(r===0||good?3:3)||r>0,'stars '+id); }
  ok(w.eval('Object.keys(S.wrong).length')===0,'lab never banks'); ok(!b.errs.length,'lab errs '+b.errs[0]); }
/* 4. 60 days of real sessions */
for(const acc of QUICK?[.8]:[.6,.8,.95]){ let ls={},rows=[],subSeen={},tm=0; const D=QUICK?15:60;
  for(let day=0;day<D;day++){ const b=boot(FILE,{ls,day}),w=b.w; const p=w.eval('JSON.stringify(plan(false))'),P=JSON.parse(p); ok(P.count.m===10&&P.count.o===6,'counts '+p.slice(-60)); ok(!!P.fin,'fin seat day '+day); ok(!!P.nb,'nb seat');
    const chs={}; P.chosen.forEach(c=>{ const ch=w.eval('SK["'+c.sk+'"].ch'); chs[ch]=(chs[ch]||0)+1; if(w.eval('isSub("'+ch+'")')) subSeen[c.sk]=1; }); Object.keys(chs).forEach(c=>{ if(w.eval('isSub("'+c+'")')) ok(chs[c]<=2,'too many '+c); });
    w.eval('startDaily()'); const list=w.eval('R.items'), q=list.filter(i=>i.t!=='learn'&&i.t!=='play'); ok(q.length===16,'16 items got '+q.length); ok(q[q.length-1].nbk===1,'nb last'); ok(q.filter(i=>i.fin&&!i.fromBank).length===1,'one fin '+q.filter(i=>i.fin).length);
    const fid=q.filter(i=>i.id).map(i=>i.id); ok(new Set(fid).size===fid.length,'repeat in a day '+fid); ok(q[0].sk==='tab','starts with tables');
    const log=run(w,acc); ok(w.eval('S.done.d===todayISO()'),'done'); ok(w.eval('S.streak')===day+1,'streak '+w.eval('S.streak')+' day '+day); const bs=badShape(JSON.parse(JSON.stringify(w.eval('S'))),'S'); ok(!bs,'shape '+bs);
    ok(w.eval('Object.keys(S.wrong).length')<=40,'bank size'); w.eval('home()'); const h=w.document.getElementById('app').innerHTML; ok(!/undefined|NaN|\[object/.test(h),'home text'); ok(!b.errs.length,'errs day '+day+' '+b.errs[0]);
    if(day%15===14){ const od=JSON.parse(w.eval('JSON.stringify((function(){var t=addDays(todayISO(),1),m=0,o=0,f=0;SKILLS.forEach(function(s){var x=skState(s.id);if(s.daily)return;if(x.b===0){if(isSub(s.ch))f++;}else if(x.due<=t){isSub(s.ch)?o++:m++;}});return [m,o,f];})())')); rows.push('d'+(day+1)+' maths due '+od[0]+', other due '+od[1]+', other untried '+od[2]+', state '+Math.round(w.localStorage.getItem('diksha_maths_daily_v1').length/1024)+'KB'); }
    ls={'diksha_maths_daily_v1':w.localStorage.getItem('diksha_maths_daily_v1')}; w.close(); }
  console.log('acc',acc,rows.join(' | '),'topics met',Object.keys(subSeen).length); }
/* 5. coming from her present state: old All-Subjects + old quests */
{ const today=new Date().toLocaleDateString('en-CA'); const old={xp:640,streak:9,lastDay:today,mistakes:[{id:'s1',topic:'sci_force'},{id:'zz'}],boxes:{}};
  const b=boot(FILE,{ls:{diksha_daily_all_v1:JSON.stringify(old),diksha_maths_daily_v1:JSON.stringify({v:1,xp:500,streak:4,best:6,lastDay:today,n:12,updatedAt:5,sk:{pv:{b:4,due:'2027-01-05',n:6,r:5,w:1,last:today,lw:false,h:0}},wrong:{},badges:['first'],log:[]}),diksha_maths_wt3_v1:JSON.stringify({mistakes:[{tag:'Column Sub'},{tag:'Symmetry'}]}),diksha_science_midterm_v1:'{broken'}}),w=b.w;
  ok(w.eval('S.xp')===1140,'xp merge '+w.eval('S.xp')); ok(w.eval('S.streak')===9,'streak merge'); ok(w.eval('S.sk.pv.b')===4,'maths kept'); ok(w.eval('S.weak.m8sub')===1&&w.eval('S.weak.symshape')===1,'weak wt3 '+w.eval('JSON.stringify(S.weak)')); ok(w.eval('S.updatedAt')===5,'no stamp');
  const f=w.eval('FROM["diksha_daily_all_v1#s1"]'); ok(!!f,'s1 origin'); if(f){ ok(w.eval('S.old["diksha_daily_all_v1#s1"]')===1,'s1 owed'); const it=w.eval('USED={},makeItem("'+f+'")'); ok(it.from&&it.from[1]==='s1','owed first '+it.id);
    w.eval('runItems({id:"daily",mode:"daily",title:"x"},[makeItem("'+f+'")])'); w.eval('USED={}'); }
  const ls={}; for(let i=0;i<w.localStorage.length;i++){ const k=w.localStorage.key(i); ls[k]=w.localStorage.getItem(k); } const b2=boot(FILE,{ls}); ok(b2.w.eval('S.xp')===1140,'merge once'); ok(!b.errs.length&&!b2.errs.length,'merge errs'); }
/* 6. cloud: newer copy wins, beaten mistakes leave the cloud, whole block sent */
module.exports={answer,run,badShape,ok};
(async()=>{ let doc={diksha_maths_daily_v1:{updatedAt:9e14,xp:77,mg:1,nm:10,no:6,sk:{},wrong:{},badges:[],log:[]}}, sets=[]; const fb={firestore:()=>({collection:()=>({doc:()=>({set:(p,o)=>{ sets.push([JSON.parse(JSON.stringify(p)),o]); return Promise.resolve(); }})})})};
  const sync={init:()=>true,isReady:()=>true,attachUI(){},getCode:()=>'TEST-1',arm(){},push(){ sets.push('merge push'); },pull:k=>Promise.resolve(doc[k]||null)};
  const b=boot(FILE,{sync,firebase:fb}); await new Promise(r=>setTimeout(r,200)); const w=b.w; ok(w.eval('S.xp')===77,'remote adopted'); ok(sets.length>0&&sets.every(x=>Array.isArray(x)&&x[1].mergeFields[0]==='diksha_maths_daily_v1'),'whole push '+JSON.stringify(sets).slice(0,200)); ok(w.eval('S.wkd')===w.eval('todayISO()'),'old quests read'); ok(!b.errs.length,'cloud errs '+b.errs[0]);
/* 7. random taps */
  const seeds=QUICK?20:150; let taps=0; for(let s=0;s<seeds;s++){ const b=boot(FILE,{day:s%9}),w=b.w,d=w.document; for(let i=0;i<120;i++){ const e=[...d.querySelectorAll('button:not([disabled]),summary,[onclick]')].filter(x=>!/doReset|closeLvl/.test(x.getAttribute('onclick')||'')||Math.random()<.1); if(!e.length){ ok(false,'nothing to tap'); break; } const x=e[Math.floor(Math.random()*e.length)]; x.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); taps++; if(b.errs.length){ ok(false,'soak '+(x.getAttribute('onclick')||x.id)+' '+b.errs[0].slice(0,300)); break; } } const bs=badShape(JSON.parse(JSON.stringify(w.eval('S'))),'S'); ok(!bs,'soak shape '+bs); w.close(); }
  console.log(n+' checks, '+bad+' failures, '+taps+' random taps'); process.exit(bad?1:0); })();
