(function () {
  'use strict';
  const data=window.FrontierTermData, native='button,select,input,summary,a[href],label';
  function mount(panel,defaults){
    const contexts=new WeakMap(), title=panel.querySelector('strong'),kind=panel.querySelector('small'),effect=panel.querySelector('p');
    let anchor=null, hideTimer, pressTimer, touch=null, blocked=null, touchUntil=0, focusLock=false, mouseX, mouseY;
    const target=node=>node instanceof Element?node.closest('[data-term]'):null;
    const control=node=>node?.closest(native);
    const observer=new MutationObserver(()=>{
      if(anchor && (!anchor.isConnected || !anchor.getClientRects().length || (panel.parentElement.tagName==='DIALOG'&&!panel.parentElement.open))) hide();
    });
    function describe(el,on){
      const ids=new Set((el.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
      if(on) ids.add(panel.id); else ids.delete(panel.id);
      if(ids.size)el.setAttribute('aria-describedby',[...ids].join(' '));else el.removeAttribute('aria-describedby');
    }
    function hide(){
      clearTimeout(hideTimer);observer.disconnect();
      if(anchor)describe(anchor,false);
      anchor=null;panel.hidden=true;
    }
    function place(){
      if(!anchor)return;
      const a=anchor.getBoundingClientRect(),b=panel.getBoundingClientRect(),w=document.documentElement.clientWidth,h=window.innerHeight;
      if(a.bottom<=0||a.top>=h||a.right<=0||a.left>=w){hide();return;}
      const gap=6,pad=8,below=h-a.bottom-pad,above=a.top-pad;
      const y=below>=b.height+gap||below>=above?a.bottom+gap:a.top-b.height-gap;
      panel.style.left=Math.max(pad,Math.min(a.left,w-b.width-pad))+'px';
      panel.style.top=Math.max(pad,Math.min(y,h-b.height-pad))+'px';
    }
    function open(el){
      if(!el?.isConnected||!el.getClientRects().length)return;
      const ctx={...defaults(),...contexts.get(el)},row=data.lookup(el.dataset.term,ctx);
      if(!row)return;
      clearTimeout(hideTimer);if(anchor===el&&!panel.hidden)return;
      hide();anchor=el;
      const parent=el.closest('dialog[open]')||document.body;
      if(panel.parentElement!==parent)parent.append(panel);
      title.textContent=row.name;kind.textContent=row.kind;effect.textContent=row.effect+(ctx.note?' '+ctx.note:'');
      describe(el,true);panel.hidden=false;place();
      if(anchor)observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden']});
    }
    function mark(el,id,ctx={}){
      if(!id){if(anchor===el)hide();delete el.dataset.term;contexts.delete(el);return el;}
      if(el===anchor)hide();
      el.dataset.term=id;el.removeAttribute('title');contexts.set(el,ctx);
      if(!el.matches(native)&&!el.hasAttribute('tabindex'))el.tabIndex=0;
      return el;
    }
    const labels=[...data.labels].filter(n=>n.length>1).sort((a,b)=>b.length-a.length);
    const pattern=new RegExp(labels.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
    function annotate(el){
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),nodes=[];
      while(walker.nextNode())if(!walker.currentNode.parentElement.closest('[data-term],select,button,textarea,summary,label'))nodes.push(walker.currentNode);
      for(const n of nodes){
        const txt=n.data,frag=document.createDocumentFragment();let last=0;
        for(const m of txt.matchAll(pattern)){
          const span=document.createElement('span');span.className='term-word';span.textContent=m[0];
          frag.append(txt.slice(last,m.index),mark(span,data.keyForName(m[0])));last=m.index+m[0].length;
        }
        if(last){frag.append(txt.slice(last));n.replaceWith(frag);}
      }
    }
    function later(){clearTimeout(hideTimer);hideTimer=setTimeout(hide,140);}
    document.addEventListener('pointerover',e=>{
      if(e.pointerType==='touch'||focusLock)return;
      if(panel.contains(e.target)){clearTimeout(hideTimer);return;}
      const el=target(e.target);if(el)open(el);
    });
    document.addEventListener('pointerout',e=>{
      if(e.pointerType==='touch'||!anchor||focusLock)return;
      if(!panel.contains(e.relatedTarget)&&!anchor.contains(e.relatedTarget)&&(anchor.contains(e.target)||panel.contains(e.target)))later();
    });
    document.addEventListener('focusin',e=>{
      if(Date.now()<touchUntil)return;
      const el=target(e.target);focusLock=!!el;if(el)open(el);else hide();
    });
    document.addEventListener('focusout',e=>{if(anchor?.contains(e.target)&&!anchor.contains(e.relatedTarget))later();});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&anchor){e.preventDefault();e.stopPropagation();hide();}},true);
    function clearPress(){clearTimeout(pressTimer);touch=null;}
    document.addEventListener('pointerdown',e=>{
      clearPress();blocked=null;focusLock=false;
      if(!panel.contains(e.target))hide();
      if(e.pointerType!=='touch')return;
      touchUntil=Date.now()+1200;
      const el=target(e.target);if(!el)return;
      touch={el,x:e.clientX,y:e.clientY,id:e.pointerId};
      if(control(el))pressTimer=setTimeout(()=>{blocked=el;open(el);},500);
    },true);
    document.addEventListener('pointermove',e=>{
      if(e.pointerType!=='touch'&&(mouseX!==e.clientX||mouseY!==e.clientY)){
        mouseX=e.clientX;mouseY=e.clientY;
        if(focusLock){focusLock=false;const el=target(e.target);if(el)open(el);else if(!panel.contains(e.target))later();}
      }
      if(touch&&touch.id===e.pointerId&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>9)clearPress();
    },true);
    document.addEventListener('pointerup',e=>{
      if(!touch||touch.id!==e.pointerId)return;
      const el=touch.el;clearPress();touchUntil=Date.now()+600;
      if(el===target(e.target)&&!control(el))open(el);
    },true);
    document.addEventListener('pointercancel',clearPress,true);
    document.addEventListener('contextmenu',e=>{if(blocked&&blocked.contains(e.target))e.preventDefault();},true);
    document.addEventListener('click',e=>{
      if(blocked&&blocked.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();blocked=null;}
    },true);
    document.addEventListener('scroll',()=>{if(anchor)place();},true);
    window.addEventListener('resize',place);
    window.addEventListener('blur',hide);
    return {mark,annotate};
  }
  window.FrontierTermHelp=Object.freeze({mount});
})();
