/* How to finish each Discovery Lab scene from the state on screen.
   Use: DRIVE[win.PL.it.sc](win) while a play item is showing. Answers the opening guess first. */
function go(f){ return function(w){
  if(w.PL.pred && !w.PL.predDone) w.predPick(w.PL.pred.a);
  for(var i=0;i<80 && !w.PL.done;i++) f(w, w.PL);
  if(!w.PL.done) throw new Error("scene not finished: "+w.PL.it.sc);
}; }
module.exports={
  dlPush:go(function(w,p){ var d=p.dlP;
    if(p.dlStep===0){ d.order.forEach(function(k){ w.dlPushGo(k); }); w.dlPushMost(d.order.indexOf("sand")); }
    else if(p.dlStep===1){ var f=w.DLFIX[d.fix[p.dlFx]], o=d.ord[p.dlFx]; w.dlPushFix(o.findIndex(function(i){ return f.tools[i][1]===f.want; })); w.dlPushNext(); }
    else { w.dlPushHard(); w.dlPushHard(); w.dlPushHard(); w.dlPushWork(w.dlPushOpts(d.yes).findIndex(function(t){ return /^No/.test(t); })); } }),
  dlLeaf:go(function(w,p){ var d=p.dlL;
    if(p.dlStep===0) Object.keys(w.DLNEED).forEach(function(k){ if(p.dlStep===0) w.dlLeafTap(k); });
    else if(p.dlStep===1) w.dlLeafTap("sun");
    else if(p.dlStep===2) w.dlLeafTap(p.dlOff);
    else w.dlLeafDoc(d.ord[p.dlK].indexOf(w.DLSICK[d.sick[p.dlK]].a)); }),
  dlFood:go(function(w,p){
    if(!w.SC.dlFood.ready()) w.dlFoodAct();
    else if(p.dlI<4) w.dlFoodGo(w.DLORG[p.dlI+1].k);
    else w.dlFoodQ(p.dlF.ord.indexOf(w.DLFOODQ[p.dlF.q].a)); }),
  dlFarm:go(function(w,p){ var l=w.SC.dlFarm.left();
    if(l.length){ w.dlFarmSeason(w.DLCROP[l[0]].s); w.dlFarmSow(l[0]); }
    else w.dlFarmName(p.dlC.ord.indexOf(w.DLCROP[p.dlC.ask].s)); }),
  dlSplit:go(function(w,p){ w.dlSplitTap("x"); w.dlSplitVerb(w.SC.dlSplit.opts().indexOf(w.DLSENT[p.dlE.ix[p.dlI]].v[0])); w.dlSplitNext(); }),
  dlDesk:go(function(w,p){ var f=p.dlD.f;
    if(p.dlStep===0) f.forEach(function(k){ w.dlDeskMake(k); });
    else if(p.dlStep===1)f.forEach(function(k){ w.dlDeskSave(k); });
    else if(p.dlStep===2) w.dlDeskCut();
    else if(p.dlStep===3) f.forEach(function(k){ if(!p.dlHd[k]) w.dlDeskGone(k); });
    else if(p.dlStep===4) f.forEach(function(k){ w.dlDeskOpen(k); });
    else if(p.dlStep===5) w.dlDeskAdd();
    else w.dlDeskEnd("save"); }),
  dlVachan:go(function(w,p){ w.dlVachRule(p.dlV.rs.indexOf(w.DLVACH[p.dlV.ix[p.dlI]][2])); w.dlVachNext(); }),
  dlSans:go(function(w,p){ var m=p.dlT.t[p.dlI]; w.dlSansKarta(p.dlT.ko.indexOf(m[0])); w.dlSansGam(); w.dlSansEnd(p.dlT.eo.indexOf(m[0])); w.dlSansNext(); })
};
