// Kai UI v5: the in-process button and the sync strip. No dependencies.
var KaiUI=(function(){
  var TICK='<svg class="kai-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function wrap(btn){
    if(btn.classList.contains('kai-act')) return;
    btn.classList.add('kai-act');
    btn.innerHTML='<span class="lab">'+btn.innerHTML+'</span><span class="kai-spin" aria-hidden="true"></span>'+TICK;
  }
  // Morphs the button into a small progress ring while `p` runs, then a spring check, then back.
  // Resolves with p's value after the check was shown (so the caller can change screens). Rejects at once if p fails.
  function busy(btn,p,holdMs){
    wrap(btn); btn.disabled=true; btn.classList.add('is-busy'); btn.setAttribute('aria-busy','true');
    var label=btn.getAttribute('aria-label'); btn.setAttribute('aria-label','…');
    function reset(){ btn.classList.remove('is-busy','is-ok'); btn.removeAttribute('aria-busy'); btn.disabled=false; if(label==null) btn.removeAttribute('aria-label'); else btn.setAttribute('aria-label',label); }
    return Promise.resolve(p).then(function(v){
      btn.classList.remove('is-busy'); btn.classList.add('is-ok');
      return new Promise(function(res){ setTimeout(function(){ reset(); res(v); }, holdMs==null?750:holdMs); });
    },function(e){ reset(); throw e; });
  }
  // Wavy strip at the top. Shows only after 400 ms of waiting so quick syncs stay quiet.
  var timer=null;
  function strip(el,on){
    clearTimeout(timer);
    if(on) timer=setTimeout(function(){ el.classList.add('on'); },400); else el.classList.remove('on');
  }
  // Rise-in for the children of a section, only when the screen changes.
  function rise(el){ el.classList.remove('kai-rise'); void el.offsetWidth; el.classList.add('kai-rise'); setTimeout(function(){ el.classList.remove('kai-rise'); },800); }
  return {busy:busy,strip:strip,rise:rise,wrap:wrap};
})();
