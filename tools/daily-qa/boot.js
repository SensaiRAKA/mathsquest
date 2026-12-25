const {JSDOM}=require('jsdom'),fs=require('fs');
module.exports=function(file,opt){ opt=opt||{};
  let html=fs.readFileSync(file||'daily.html','utf8').replace(/<script src="[^"]*"><\/script>/g,'').replace(/<link[^>]*googleapis[^>]*>/g,'');
  const errs=[];
  const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',pretendToBeVisual:false,beforeParse(w){
    w.scrollTo=()=>{}; w.HTMLCanvasElement.prototype.getContext=()=>null; w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.addEventListener('error',e=>errs.push(e.error&&e.error.stack||e.message));
    w.__off=opt.day||0; const RD=w.Date; class D extends RD{ constructor(...a){ if(a.length) super(...a); else super(RD.now()+w.__off*864e5); } static now(){ return RD.now()+w.__off*864e5; } }
    w.Date=D;
    if(opt.ls) for(const k in opt.ls) w.localStorage.setItem(k,opt.ls[k]);
    if(opt.sync){ w.DikshaSync=opt.sync; } if(opt.firebase) w.firebase=opt.firebase;
  }});
  return {w:dom.window,errs,dom};
};
