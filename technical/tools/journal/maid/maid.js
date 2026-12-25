(function(){
  'use strict';
  const source=new URL('layers.js',document.currentScript.src).href;
  let loading,controller=null,enabled=false;
  const notify=()=>window.dispatchEvent(new CustomEvent('maid:enabled',{detail:enabled}));
  function load(){
    if(!loading)loading=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src=source;
      s.onload=()=>window.BlogCompanion?.bootstrap?resolve():reject(new Error('看板娘脚本不完整'));
      s.onerror=()=>{s.remove();reject(new Error('看板娘组件加载失败，请检查 maid 目录'))};
      document.head.appendChild(s);
    });
    return loading;
  }
  function setEnabled(on){
    on=Boolean(on);
    if(on===enabled&&(controller||!on))return Promise.resolve(on);
    const changed=on!==enabled;
    enabled=on;
    if(!enabled){
      controller?.preferences.update({collapsed:false});
      controller?.destroy();
      controller=null;
      if(changed)notify();
      return Promise.resolve(false);
    }
    if(changed)notify();
    return load().then(()=>{
      if(!enabled)return false;
      if(!controller){
        controller=window.BlogCompanion.bootstrap();
        if(!controller.preferences.value.collapsed)controller.expand();
      }
      return true;
    }).catch(error=>{
      enabled=false;loading=null;controller?.destroy();controller=null;
      console.warn(error.message);notify();
      return false;
    });
  }
  window.maidWidget={setEnabled,isEnabled:()=>enabled};
})();
