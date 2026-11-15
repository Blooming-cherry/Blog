(function (global, document) {
  'use strict';
  if (global.__musicDock) { global.__musicDock.mount(); return; }
  var cleanups=[], player, panel, shell, trigger, state, device, drag, suppressed=false, clickTimer=0;
  var media=global.matchMedia('(max-width:768px), (pointer:coarse)'), reduced=global.matchMedia('(prefers-reduced-motion: reduce)');
  var keyPrefix='vinyl-dock-v1:', spring={value:0,velocity:0,target:0,raf:0,last:0,start:0};
  function listen(target,type,fn,options) {
    target.addEventListener(type,fn,options);
    cleanups.push(function(){target.removeEventListener(type,fn,options);});
  }
  function viewport() {
    var v=global.visualViewport, s=getComputedStyle(player);
    function inset(side){return parseFloat(s.getPropertyValue('--mp-safe-'+side))||0;}
    return {x:v?v.offsetLeft:0,y:v?v.offsetTop:0,w:v?v.width:innerWidth,h:v?v.height:innerHeight,
      l:inset('left'),r:inset('right'),t:inset('top'),b:inset('bottom')};
  }
  function save(){try{localStorage.setItem(keyPrefix+device,JSON.stringify(state));}catch(_){}}
  function read() {
    device=media.matches?'mobile':'desktop';
    state={mode:media.matches?'collapsed':'expanded',edge:media.matches?'right':'',x:null,y:null};
    try {
      var saved=JSON.parse(localStorage.getItem(keyPrefix+device));
      if(saved){
        state.mode=media.matches?'collapsed':saved.mode==='collapsed'?'collapsed':'expanded';
        state.edge=saved.edge==='left'||saved.edge==='right'?saved.edge:saved.hidden?'right':'';
        if(Number.isFinite(saved.x)&&Number.isFinite(saved.y)){state.x=saved.x;state.y=saved.y;}
      }
    }catch(_){}
    if(state.x===null){var v=viewport();state.x=(v.w-v.r-(media.matches?38:140))/v.w;state.y=(v.h-v.b-(media.matches?78:96))/v.h;}
  }
  function center(actual) {
    var v=viewport(), w=state.mode==='expanded'?240:44, h=state.mode==='expanded'?52:44;
    var c={x:Math.max(v.x+v.l+8+w/2,Math.min(v.x+v.w-v.r-8-w/2,v.x+state.x*v.w)),
      y:Math.max(v.y+v.t+8+h/2,Math.min(v.y+v.h-v.b-8-h/2,v.y+state.y*v.h))};
    if(actual&&state.edge)c.x=state.edge==='left'?v.x+v.l+18-22:v.x+v.w-v.r-18+22;
    return c;
  }
  function positionPanel() {
    if(!panel||panel.hidden)return;
    var v=viewport(),c=center(true),h=state.mode==='expanded'?52:44,halfWidth=state.mode==='expanded'?120:22;
    panel.style.right='auto';panel.style.bottom='auto';
    var left=v.x+v.l+8,right=v.x+v.w-v.r-8,top=v.y+v.t+8,bottom=v.y+v.h-v.b-8;
    panel.style.maxHeight=Math.max(0,bottom-top)+'px';
    var w=panel.offsetWidth,ph=panel.offsetHeight,gap=10;
    var above=c.y-h/2-gap-top,below=bottom-c.y-h/2-gap;
    var x=Math.max(left,Math.min(c.x-w/2,right-w)),y;
    if(ph<=above)y=c.y-h/2-gap-ph;
    else if(ph<=below)y=c.y+h/2+gap;
    else if(c.x+halfWidth+gap+w<=right){x=c.x+halfWidth+gap;y=Math.max(top,Math.min(c.y-ph/2,bottom-ph));}
    else if(c.x-halfWidth-gap-w>=left){x=c.x-halfWidth-gap-w;y=Math.max(top,Math.min(c.y-ph/2,bottom-ph));}
    else {
      // On a short, narrow viewport, scroll the menu in the larger vertical
      // pocket instead of clamping it over its own draggable record.
      var useAbove=above>=below;
      panel.style.maxHeight=Math.max(0,useAbove?above:below)+'px';
      ph=panel.offsetHeight;y=useAbove?c.y-h/2-gap-ph:c.y+h/2+gap;
    }
    panel.style.left=x+'px';panel.style.top=y+'px';
  }
  function paint() {
    var p=spring.value, blend=Math.max(0,Math.min(1,p));
    // A dedicated clipped shell contracts around one fixed center. Text never scales.
    shell.style.clipPath='inset('+Math.max(0,5*p)+'px '+Math.max(0,99*p)+'px round 26px)';
    var gray=Math.round(255-235*blend);shell.style.backgroundColor='rgb('+gray+','+gray+','+gray+')';
    shell.style.borderColor='rgba(80,78,75,'+(.15*(1-blend))+')';
    trigger.style.transform='translateX('+(-92*(1-p))+'px)';
    document.getElementById('mpDiscFrame').style.transform='scale('+(1+.5*p)+')';
    ['mpTitle','mpBtn','mpFold'].forEach(function(id){document.getElementById(id).style.opacity=String(Math.max(0,1-blend*3));});
    player.dataset.progress=String(p);
  }
  function stop(snap) {
    if(spring.raf)cancelAnimationFrame(spring.raf);spring.raf=0;
    if(snap){spring.value=spring.target;spring.velocity=0;if(shell)paint();}
    if(player)player.classList.remove('is-morphing');
  }
  function frame(now) {
    var dt=Math.min(.05,(now-spring.last)/1000);spring.last=now;
    // Exact damped oscillator step: mass 1, stiffness 100, damping 10.
    // Retargeting retains both position and velocity instead of restarting a tween.
    var a=spring.value-spring.target,b=(spring.velocity+5*a)/Math.sqrt(75),e=Math.exp(-5*dt),co=Math.cos(Math.sqrt(75)*dt),si=Math.sin(Math.sqrt(75)*dt);
    spring.value=spring.target+e*(a*co+b*si);
    spring.velocity=e*(-5*(a*co+b*si)+Math.sqrt(75)*(-a*si+b*co));
    paint();
    if((Math.abs(spring.value-spring.target)<.001&&Math.abs(spring.velocity)<.01)||now-spring.start>1200){stop(true);return;}
    spring.raf=requestAnimationFrame(frame);
  }
  function render() {
    var c=center(true);player.dataset.mode=state.mode;player.dataset.edge=state.edge;
    player.style.left=(c.x-22)+'px';player.style.top=(c.y-22)+'px';
    player.hidden=!!document.getElementById('musicStage');
    var folded=state.mode==='collapsed';
    ['mpTitle','mpBtn','mpFold'].forEach(function(id){document.getElementById(id).inert=folded;});
    document.getElementById('mpRestore').hidden=media.matches||!folded;
    document.getElementById('mpTuck').hidden=!media.matches;
    trigger.setAttribute('aria-label',state.edge?'恢复唱片并打开音乐控制':'打开音乐控制；拖动或方向键移动');
    if(player.hidden)global.dispatchEvent(new Event('music:dock-hidden'));
    positionPanel();save();
  }
  function setMode(mode,snap) {
    if(media.matches)mode='collapsed';
    state.mode=mode;state.edge='';spring.target=mode==='collapsed'?1:0;
    render();
    if(reduced.matches||snap){stop(true);return;}
    if(!spring.raf){spring.last=spring.start=performance.now();player.classList.add('is-morphing');spring.raf=requestAnimationFrame(frame);}
    else spring.start=performance.now();
  }
  function tuck(side) {
    state.edge=side||'right';state.mode='collapsed';spring.target=1;stop(true);
    global.dispatchEvent(new Event('music:dock-hidden'));render();
  }
  function finish(event,cancelled) {
    if(!drag||(event&&drag.id!==event.pointerId))return;
    var d=drag;drag=null;player.classList.remove('is-dragging');
    try{if(d.target.hasPointerCapture(d.id))d.target.releasePointerCapture(d.id);}catch(_){}
    // A partially offscreen touch target may receive pointerup without a browser
    // click. Complete a genuine tap here, then ignore only its compatibility click.
    if(!cancelled&&!d.moved&&d.touch&&d.onTrigger){
      trigger.click();suppressed=true;clearTimeout(clickTimer);clickTimer=setTimeout(function(){suppressed=false;},400);
    }
    if(d.moved&&!cancelled){
      suppressed=true;clearTimeout(clickTimer);clickTimer=setTimeout(function(){suppressed=false;},400);
      var c=center(true),v=viewport();
      if(media.matches){if(c.x-22<=v.x+v.l+20)tuck('left');else if(c.x+22>=v.x+v.w-v.r-20)tuck('right');}
    }
    save();
  }
  function dispose(){if(drag)finish(null,true);stop(true);cleanups.splice(0).forEach(function(fn){fn();});clearTimeout(clickTimer);suppressed=false;}
  function mount() {
    dispose();player=document.getElementById('miniPlayer');if(!player)return;
    panel=document.getElementById('mpPlaylist');shell=document.getElementById('mpShell');trigger=document.getElementById('mpExpand');
    read();spring.target=state.mode==='collapsed'?1:0;spring.value=spring.target;spring.velocity=0;player.classList.add('dock-ready');paint();render();
    listen(document.getElementById('mpFold'),'click',function(e){setMode('collapsed',e.detail===0);trigger.focus({preventScroll:true});});
    listen(document.getElementById('mpRestore'),'click',function(e){setMode('expanded',e.detail===0);global.dispatchEvent(new Event('music:dock-hidden'));});
    listen(document.getElementById('mpTuck'),'click',function(){var v=viewport();tuck(center(true).x<v.x+v.w/2?'left':'right');});
    listen(document.getElementById('mpHide'),'click',function(){tuck('right');});
    // A touch tap can move the dock/open the panel before its compatibility click,
    // so that trailing click may be retargeted to a track rather than the trigger.
    listen(document,'pointerdown',function(e){if(e.isTrusted){suppressed=false;clearTimeout(clickTimer);}},true);
    listen(document,'click',function(e){
      if(suppressed&&e.detail!==0){suppressed=false;e.stopImmediatePropagation();e.preventDefault();return;}
    },true);
    // Capture runs before the UI click listener, restoring and opening in one gesture.
    listen(trigger,'click',function(e){
      if(state.edge){state.edge='';render();}
    },true);
    listen(player,'dragstart',function(e){e.preventDefault();});
    listen(player,'pointerdown',function(e){
      if(!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
      if(e.target.closest('button,input,a')!==trigger&&!trigger.contains(e.target)&&e.target!==shell&&e.target.id!=='mpTitle'&&e.target!==player)return;
      var c=center(true),target=trigger.contains(e.target)?trigger:e.target;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:c.x,cy:c.y,moved:false,target:target,touch:e.pointerType==='touch',onTrigger:trigger.contains(e.target)};
      target.setPointerCapture(e.pointerId);
    });
    listen(player,'pointermove',function(e){
      if(!drag||e.pointerId!==drag.id)return;
      var dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<6)return;
      if(!drag.moved)stop(true);
      drag.moved=true;state.edge='';player.classList.add('is-dragging');
      var v=viewport();state.x=(drag.cx+dx-v.x)/v.w;state.y=(drag.cy+dy-v.y)/v.h;
      var c=center(false);state.x=(c.x-v.x)/v.w;state.y=(c.y-v.y)/v.h;render();
    });
    listen(player,'pointerup',function(e){finish(e,false);});listen(player,'pointercancel',function(e){finish(e,true);});listen(player,'lostpointercapture',function(e){finish(e,true);});
    listen(trigger,'keydown',function(e){
      var d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!d)return;
      e.preventDefault();stop(true);state.edge='';var v=viewport(),step=e.shiftKey?30:10;state.x+=d[0]*step/v.w;state.y+=d[1]*step/v.h;render();
    });
    function resize(){if(drag)finish(null,true);stop(true);if((media.matches?'mobile':'desktop')!==device){save();read();spring.target=state.mode==='collapsed'?1:0;stop(true);}render();}
    listen(media,'change',resize);listen(global,'resize',resize);if(global.visualViewport){listen(global.visualViewport,'resize',resize);listen(global.visualViewport,'scroll',resize);}
    listen(reduced,'change',function(){if(reduced.matches)stop(true);});
  }
  global.__musicDock={mount:mount,dispose:dispose,positionPanel:positionPanel};
  global.addEventListener('pjax:send',dispose);global.addEventListener('pjax:success',mount);mount();
})(window,document);
