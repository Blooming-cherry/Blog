;(function(){
'use strict'
const {data,links}=window.journalSources
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s))
const page=$('#page'),menu=$('#drop'),finder=$('#finder'),drawer=$('#info'),mBtn=$('#menuOpen'),iBtn=$('#infoOpen'),sBtn=$('#searchOpen'),needle=$('#query')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=id=>'<svg class="glyph" aria-hidden="true"><use href="#i-'+id+'"/></svg>'
const nameMap={'主题':'Theme','正文字号':'Text size','小':'A−','中':'A','大':'A+','极简':'Minimal','完整':'Full','个性化':'Preferences','分类':'Browse','博客':'Blog','日志':'Dev log','选读':'Selected reading','订阅':'Subscribe','站点概览':'Overview','文章目录':'Contents','标签':'Tags','归档':'Archive','文苑':'Prose','更多信息':'More information','看板娘':'Companion','音乐':'Music','鼠标拖尾':'Pointer trail','文章详情':'Post details','关闭':'Close','搜索':'Search','菜单':'Menu','复制订阅地址':'Copy feed URL','回到顶部':'Back to top','友情链接':'Friends','阅读全文':'Read more','副题和诗引':'Subheading & quote','搜索全文':'Search all text','前一页':'Previous page','后一页':'Next page','关闭图片':'Close image'}
const key='next-local-journal-v2',defaults={scheme:'Muse',en:false,maid:false,music:false,trail:false,details:false,size:1}
let prefs={...defaults},pin=false,hoverTimer,delay,notice,active=null,toc=[],searchToken='',current='',scrollPositions={},returnRoute='blog',focusFrom=null
try{prefs={...defaults,...JSON.parse(localStorage.getItem(key)||'{}')}}catch{}
const language=new URLSearchParams(location.search).get('lang')
if(language==='zh'||language==='en')prefs.en=language==='en'
const t=(zh,en)=>prefs.en?en||nameMap[zh]||zh:zh
const title=p=>prefs.en?p.enTitle:p.title
const desc=p=>prefs.en&&p.enDesc?p.enDesc:p.desc
const blog=data.filter(p=>p.kind==='blog'),logs=data.filter(p=>p.kind==='logs'),special=data.find(p=>p.kind==='read')
const tags=[...new Set(blog.flatMap(p=>p.tags))].sort()
const subEN=['','A node and the C++ files around it','Linear algebra in C++','More notes on learning Rust','First steps in Rust','Notes on learning and a few thoughts','A digression on water','Building a combat engine in C++','From LeetCode to a C++ program','Reflections on agents','Picking up C++ again','A map of the information age','Revisiting a student project','Reflections on agents','From TypeScript to RAG','', 'TypeScript notes I','Rebuilding a Feishu MCP project','String matching','Hash tables','C++ notes II','Local model deployment','From C to C++','C notes II','C notes I','Customizing Arch Linux','Installing Arch Linux','','']
const subByTitle=Object.fromEntries(['己见','缘木求鱼','亨于西山','静影沉璧','暮色四合','闲敲棋子','是时候水一篇博客了','闲云野鹤','大象席地而坐','百衲成衣（续','否极泰来','翩翩不富','月寒日暖，来煎人寿','百衲成衣','向晦宴息','西西弗斯','不能承受的生命之轻','林深见鹿','第欧根尼','曲水流觞','风烟迷津','素履之往','巫纷若吉','十朋之龟','朱绂方来','庖鱼及宾','云雀叫了一整天','松花酿酒，春水煎茶','贲于丘园'].map((s,i)=>[s,subEN[i]]))
const subtitle=p=>prefs.en?(p.kind==='blog'?subByTitle[p.slug]||'':p.kind==='read'?'Chinese translation':''):p.sub||''
const opts=[['en','globe','EN'],['maid','person','看板娘'],['music','sound','音乐'],['details','info','文章详情'],['trail','trail','鼠标拖尾']]
function save(){try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}}
function notify(text){clearTimeout(notice);$('#liveMsg').textContent=text;notice=setTimeout(()=>$('#liveMsg').textContent='',2300)}
function aria(btn,on){btn.setAttribute('aria-expanded',String(on))}
function closeMenu(){clearTimeout(hoverTimer);clearTimeout(delay);pin=false;menu.hidden=true;aria(mBtn,false)}
function closeInfo(){if(docked())return;drawer.hidden=true;aria(iBtn,false);$('#infoOpen use').setAttribute('href','#i-bars')}
function closeSearch(){finder.hidden=true;aria(sBtn,false)}
function closePanels(){closeMenu();closeSearch();closeInfo()}
function otherPanels(){window.dispatchEvent(new CustomEvent('blog:float-menu-open',{detail:{source:'nav'}}))}
window.addEventListener('blog:float-menu-open',e=>{if(e.detail?.source!=='nav')closePanels()})
function openMenu(pinned){
 clearTimeout(delay);clearTimeout(hoverTimer);closeInfo();closeSearch();otherPanels()
 pin=pinned;menu.hidden=false;aria(mBtn,true)
}
const entry=$('#hoverSpace')
entry.addEventListener('pointerenter',e=>{
 if(e.pointerType!=='mouse')return
 clearTimeout(delay);if(!pin&&menu.hidden)hoverTimer=setTimeout(()=>openMenu(false),110)
})
entry.addEventListener('pointerleave',e=>{
 if(e.pointerType!=='mouse')return
 clearTimeout(hoverTimer);if(!pin)delay=setTimeout(()=>{if(!entry.matches(':hover'))closeMenu()},250)
})
mBtn.onclick=e=>{
 if(pin)return closeMenu()
 openMenu(true)
 if(e.detail===0)menu.querySelector('a').focus()
}
menu.addEventListener('pointerdown',()=>{pin=true;clearTimeout(delay)})
entry.addEventListener('focusout',()=>setTimeout(()=>{if(!entry.contains(document.activeElement)&&!entry.matches(':hover')&&!menu.hidden)closeMenu()},0))
function syncSwitches(){
 for(const [k] of opts){const button=$('[data-pref="'+k+'"]');button.setAttribute('aria-checked',String(!!prefs[k]))}
 for(const b of $$('[data-mode]'))b.setAttribute('aria-pressed',String(['maid','music','details','trail'].every(k=>!!prefs[k]===(b.dataset.mode==='all'))))
}
function switchUI(){
 document.documentElement.lang=prefs.en?'en':'zh-CN'
 document.documentElement.dataset.siteLang=document.documentElement.lang
 $$('.site-title')[0].textContent=t('“松花酿酒，春水煎茶”','“Pine Blossom Wine, Spring Water Tea”')
 $('#subline').textContent=t('来一杯春季特调的毛峰芽尖','A cup of spring Maofeng tea')
 $('#aboutMe').textContent=t('在下不才，于图门下求道，辟此秘境，记录技术学习点滴。','Notes from my journey through computer science.')
 $$('[data-t]').forEach(el=>el.textContent=t(el.dataset.t))
 document.querySelectorAll('[aria-label]').forEach(el=>{
   const label=el.dataset.originalLabel||(el.dataset.originalLabel=el.getAttribute('aria-label'))
   if(nameMap[label])el.setAttribute('aria-label',t(label))
 })
 needle.placeholder=t('搜索文章、日志和选读','Search the blog, dev log and selected reading')
 $('#copyFeed').title=t('复制订阅地址')
 for(const [k,id,l] of opts){
  let b=$('[data-pref="'+k+'"]')
  if(!b){
   b=document.createElement('button');b.className='pref';b.dataset.pref=k;b.setAttribute('role','switch')
   b.innerHTML=icon(id)+'<b></b><span class="toggleMark" aria-hidden="true"></span>';$('#toggles').append(b)
   b.onclick=()=>changePreference(k)
  }
  b.querySelector('b').textContent=k==='en'?t('EN · 英文版','EN · English'):t(l)
 }
 const link=([label,h])=>'<a href="'+esc(h)+'" target="_blank" rel="noopener noreferrer">'+esc(label==='网易云音乐'?t(label,'NetEase Music'):label)+'</a>'
 $('#social').innerHTML=links.slice(0,4).map(link).join('')
 $('#friends').innerHTML='<b>'+t('友情链接')+'</b>'+links.slice(4).map(link).join('')
 syncSwitches()
}
function applyWidgets(){
 window.trailEnabled=!!prefs.trail
 $('#mouseTrail').hidden=!prefs.trail
 window.__blogMouseTrail?.mount()
 if(window.musicWidget.isEnabled()!==prefs.music)window.musicWidget.setEnabled(prefs.music)
 if(window.maidWidget.isEnabled()!==prefs.maid)window.maidWidget.setEnabled(prefs.maid).then(ok=>{
   if(ok&&active&&innerWidth<=768)window.__blogCompanion?.tuck('left')
   if(!ok&&prefs.maid)notify(t('未加载看板娘，请检查本地资源。','The companion could not be loaded.'))
 })
}
function changePreference(k){
 const before=page.getBoundingClientRect().top,ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight)
 const oldY=scrollY,keep=menu.scrollTop
 if(k==='all'||k==='quiet')for(const id of ['music','maid','details','trail'])prefs[id]=k==='all'
 else prefs[k]=!prefs[k]
 save()
 if(k==='en'){
 const url=new URL(location.href);url.searchParams.set('lang',prefs.en?'en':'zh')
 history.replaceState(null,'',url);switchUI()
}
 applyWidgets()
 if(k==='en'||(!active&&['all','quiet','details'].includes(k))){
   render()
   if(before<0)scrollTo(0,Math.max(0,ratio*(document.documentElement.scrollHeight-innerHeight)));else scrollTo(0,oldY)
 }
 syncSwitches();menu.scrollTop=keep
}
for(const b of $$('[data-mode]'))b.onclick=()=>changePreference(b.dataset.mode)
for(const k of ['music','maid'])window.addEventListener(k+':enabled',e=>{prefs[k]=!!e.detail;save();syncSwitches()})
async function copy(txt){
 try{await navigator.clipboard.writeText(txt);return true}catch{}
 const el=document.createElement('textarea');el.value=txt;el.style='position:fixed;top:0;left:0;opacity:0';document.body.append(el);el.select()
 let ok=false;try{ok=document.execCommand('copy')}catch{}
 el.remove();return ok
}
$('#copyFeed').onclick=async()=>{const feed=$('.feed a').href;notify(await copy(feed)?t('RSS 地址已复制','RSS link copied'):feed)}
function infoTab(panel){
 const list=panel==='contents'&&toc.length
 $('#contentsBox').hidden=!list;$('#aboutBox').hidden=!!list
 $('#contentsTab').setAttribute('aria-pressed',String(!!list));$('#profileTab').setAttribute('aria-pressed',String(!list));drawer.scrollTop=0
}
function showInfo(contents){
 closeSearch();closeMenu();otherPanels();infoTab(contents?'contents':'about')
 drawer.hidden=false;aria(iBtn,true);$('#infoOpen use').setAttribute('href','#i-x')
}
iBtn.onclick=()=>drawer.hidden?showInfo(!!active&&toc.length>0):closeInfo()
$('#contentsTab').onclick=()=>infoTab('contents');$('#profileTab').onclick=()=>infoTab('about')
function scrollState(){
 document.body.classList.toggle('scrolled',scrollY>64)
 if(!drawer.hidden&&toc.length){
   const n=toc.reduce((m,h,j)=>h.getBoundingClientRect().top<innerHeight*.33?j:m,0)
   $$('#contentsBox button').forEach((el,i)=>i===n?el.setAttribute('aria-current','location'):el.removeAttribute('aria-current'))
 }
}
window.addEventListener('scroll',scrollState,{passive:true})
const route=p=>p.kind==='read'?'read':p.key
const ext=(href,label)=>'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>'
function meta(p,details){
 return '<div class="post-meta"><span>'+icon('date')+'<time>'+p.date+'</time></span>'+
 (details&&p.updated&&p.updated!==p.date?'<span>'+t('更新于 ','Updated ')+p.updated+'</span>':'')+
 (details&&p.size?'<span>'+p.size+t(' 字',' characters')+'</span>':'')+(details&&p.minutes?'<span>≈ '+p.minutes+t(' 分钟',' min')+'</span>':'')+'</div>'
}
function landing(currentPage){
 const start=(currentPage-1)*10,total=Math.ceil(blog.length/10)
 const rows=blog.slice(start,start+10).map(p=>{
  const sub=subtitle(p),caption=desc(p)
  return '<article class="post-block"><header class="post-header"><h2 class="post-title"><a class="post-title-link" href="#'+p.key+'">'+esc(title(p))+'</a></h2>'+
    meta(p,prefs.details)+'</header>'+
    '<p class="itemText '+(prefs.details||!sub?'poetry':'')+'">'+esc(prefs.details?caption:(sub||caption))+'</p>'+
    (prefs.details?'<div class="post-button"><a class="btn" href="#'+p.key+'">'+t('阅读全文')+' »</a></div>':'')+'</article>'
 }).join('<div class="post-eof"></div>')
 return '<div id="postList" class="index posts-expand '+(prefs.details?'expanded':'')+'">'+rows+'</div><nav class="pageNav">'+
  Array.from({length:total},(_,idx)=>'<a href="#'+(idx?'blog-'+(idx+1):'blog')+'" '+(idx+1===currentPage?'aria-current="page"':'')+'>'+(idx+1)+'</a>').join('')+'</nav>'
}
function listing(rows,label,grouped=true){
 let month=''
 return '<div class="listing"><h2>'+esc(label)+'</h2>'+rows.map(p=>{
  const when=p.date.slice(0,7),item=grouped&&when!==month?'<h3>'+when+'</h3>':'';month=when
  return item+'<a class="entry" href="'+esc(p.extra||'#'+route(p))+'"><time>'+p.date+'</time><span><b>'+esc(title(p))+'</b>'+(p.kind==='logs'&&desc(p)?'<small>'+esc(desc(p))+'</small>':'')+'</span></a>'
 }).join('')+'</div>'
}
function tagPage(){
 const k=Number(current.split('-')[1]),tag=tags[k]
 return '<div class="listing"><h2>'+t('标签')+'</h2><nav class="tagsRow">'+tags.map((tag,i)=>'<a href="#tags-'+i+'" '+(k===i?'aria-current="page"':'')+'>'+esc(tag)+'</a>').join('')+'</nav></div>'+
 (tag?'<div style="margin-top:46px">'+listing(blog.filter(p=>p.tags.includes(tag)),tag,false)+'</div>':'')
}
function backName(back){return t(back==='logs'?'日志':back==='archive'?'归档':back.startsWith('tags')?'标签':'博客')}
function reader(p){
 const group=p.kind==='logs'?logs:p.kind==='blog'?blog:[special],i=group.indexOf(p)
 const prev=group[i-1],next=group[i+1],link=p=>'<a href="'+esc(p.extra||'#'+route(p))+'">'+esc(title(p))+'</a>'
 const paper=p.kind==='read'
 const back=paper?'blog':returnRoute
 const content=prefs.en&&p.en?p.en:p.html
 return '<article><header class="readhead">'+(paper?'<span class="smallBack">'+t('选读')+'</span>':'<a class="smallBack" href="#'+back+'">'+icon('back')+backName(back)+'</a>')+
 '<h1 class="'+(paper?'latin':'')+'">'+esc(title(p))+'</h1>'+(subtitle(p)?'<p>'+esc(subtitle(p))+'</p>':'')+meta(p,true)+
 (p.kind==='blog'&&desc(p)?'<p class="desc">'+esc(desc(p))+'</p>':'')+
 (prefs.en?'<p class="autoLang">'+(p.en?'Machine translation · <button id="original">中文原文</button>':'Chinese source · '+(paper?ext('https://arxiv.org/abs/1706.03762','Original paper'):'Original text'))+'</p>':'')+
 '<div class="reading-tools"><button class="navTOC">'+icon('bars')+t('文章目录')+'</button></div></header>'+
 '<div class="post-body paperBody">'+content+'</div>'+
 '<nav class="prevnext">'+(prev?link(prev):'<span></span>')+(next?link(next):'<a href="#'+back+'">'+backName(back)+' →</a>')+'</nav></article>'
}
function applySize(){
 $('.readerSize').style.setProperty('--pos',prefs.size)
 const mobile=innerWidth<=767
 const sizes=mobile?[15,16,20]:[16,18,21]
 if(prefs.size===1)document.documentElement.style.removeProperty('--read-size')
 else document.documentElement.style.setProperty('--read-size',sizes[prefs.size]+'px')
 $$('[data-size-index]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.sizeIndex)===prefs.size)))
}
function prepareReader(){
 toc=$$('.paperBody :is(h1,h2,h3,h4,h5,h6)').filter(e=>e.textContent.trim())
 const min=Math.min(...toc.map(h=>Number(h.tagName[1])))
 $('#contentsTab').hidden=!toc.length;$('.reading-tools').hidden=!toc.length
 $('#contentsBox').replaceChildren()
 toc.forEach((h,i)=>{
  const btn=document.createElement('button');btn.textContent=h.textContent.trim()
  btn.style.setProperty('--nest',Math.max(0,Number(h.tagName[1])-min))
  btn.onclick=()=>{closeInfo();h.scrollIntoView({block:'start'});h.tabIndex=-1;h.focus({preventScroll:true})}
  $('#contentsBox').append(btn)
 })
 $('.navTOC').onclick=()=>showInfo(true)
 applySize()
 if($('#original'))$('#original').onclick=()=>changePreference('en')
 $$('.paperBody table').forEach(table=>{if(!table.closest('.highlight,.table-scroller')){const wrap=document.createElement('div');wrap.className='table-scroller';table.before(wrap);wrap.append(table)}})
 $$('.paperBody figure.highlight').forEach(fig=>{
   const code=fig.querySelector('.code pre');if(!code)return
   const btn=document.createElement('button');btn.className='copy';btn.textContent=t('复制代码','Copy code')
   btn.onclick=async()=>{if(await copy(code.innerText.trimEnd()))notify(t('代码已复制','Code copied'));else{const r=document.createRange();r.selectNodeContents(code);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(r);notify(t('已选中代码，请复制','Code selected'))}}
   fig.append(btn)
 })
 $$('.paperBody img').forEach(img=>{
  img.tabIndex=0
  img.onclick=()=>showZoom(img,img.src,img.alt)
  img.onkeydown=e=>{if(e.key==='Enter')img.click()}
 })
}
function render(){
 toc=[];$('#contentsTab').hidden=true
 active=data.find(p=>route(p)===current)||null
 let group=active?.kind||(current==='logs'?'logs':'blog')
 $$('[data-nav]').forEach(a=>a.dataset.nav===group?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
 document.title=(active?title(active)+' | ':'')+$('.site-title').textContent
 const player=page.querySelector('.samples video')
 if(player){player.pause();player.removeAttribute('src');player.load()}
 if(active){page.innerHTML=reader(active);prepareReader();prepareSamples()}
 else if(current==='logs')page.innerHTML=listing(logs,t('日志'))
 else if(current==='archive')page.innerHTML=listing(blog,t('归档'))
 else if(current.startsWith('tags'))page.innerHTML=tagPage()
 else page.innerHTML=landing(Number(current.split('-')[1])||1)
 syncLayout(true)
 scrollState()
}
function jump(){
 const dest=location.hash.slice(1)
 const next=/^(?:post-\d+|log-[a-z0-9-]+|blog(?:-\d+)?|read|logs|archive|tags(?:-\d+)?)$/.test(dest)?dest:document.body.dataset.start||'blog'
 const extraTarget=data.find(p=>route(p)===next)?.extra
 if(extraTarget){location.replace(extraTarget);return}
 if(active===null&&current&&current!=='read')returnRoute=current
 const old=current
 current=next
 if(!old&&current.startsWith('log-'))returnRoute='logs'
 closePanels();render()
 if(active?.kind==='blog')window.ADCount?.('read')
 if(active&&matchMedia('(max-width:768px),(pointer:coarse)').matches){
   if(prefs.maid)window.__blogCompanion?.tuck('left')
   if(prefs.music && !$('#miniPlayer').dataset.edge)$('#mpTuck').click()
 }
 window.scrollTo(0,scrollPositions[current]||0)
 if(searchToken&&active){
   const q=searchToken.toLowerCase()
   const match=$$('.paperBody p,.paperBody pre,.paperBody h2,.paperBody li').find(p=>p.textContent.toLowerCase().includes(q))
   if(match){match.classList.add('found');match.scrollIntoView({block:'center'})}
 }
 if(dest&&dest!==next){try{document.getElementById(decodeURIComponent(dest))?.scrollIntoView()}catch{}}
 searchToken=''
}
function showZoom(origin,src,alt){
 focusFrom=origin
 $('#zoomLayer img').src=src;$('#zoomLayer img').alt=alt
 $('#zoomLayer').hidden=false;$('#dismissZoom').focus({preventScroll:true})
}
function closeZoom(){$('#zoomLayer').hidden=true;focusFrom?.focus({preventScroll:true});focusFrom=null}
$('#zoomLayer').onclick=closeZoom
function results(){
 const q=needle.value.trim(),fold=q.toLowerCase(),list=$('#results');list.replaceChildren()
 if(!fold)return
 const matches=[]
 for(const p of data){
  const text=prefs.en&&p.enText?p.enText:p.text
  const head=[p.title,p.enTitle,p.sub,subtitle(p),p.desc,p.enDesc].join(' ').toLowerCase()
  const index=text.toLowerCase().indexOf(fold)
  if(!head.includes(fold)&&index<0&&!p.text.toLowerCase().includes(fold))continue
  const body=index<0?p.text:text,pos=body.toLowerCase().indexOf(fold)
  const descText=pos<0?(subtitle(p)||desc(p)||''):body.slice(Math.max(0,pos-27),pos+fold.length+48)
  matches.push({p,descText,priority:head.includes(fold)?0:1})
 }
 matches.sort((a,b)=>a.priority-b.priority)
 for(const {p,descText} of matches){
  const a=document.createElement('a');a.href=p.extra||'#'+route(p)
  const i=descText.toLowerCase().indexOf(fold)
  const highlighted=i<0?esc(descText):esc(descText.slice(0,i))+'<mark>'+esc(descText.slice(i,i+q.length))+'</mark>'+esc(descText.slice(i+q.length))
  a.innerHTML='<b>'+esc(title(p))+'</b><small>'+t({read:'选读',logs:'日志',blog:'博客'}[p.kind])+'　'+p.date+'</small><p>'+highlighted+'</p>'
  if(!p.extra)a.onclick=()=>{searchToken=q}
  list.append(a)
 }
 if(!matches.length)list.innerHTML='<p class="nohits">'+t('未找到相关内容，请换一个关键词。','No matches. Try a different word.')+'</p>'
 finder.scrollTop=0
}
function openSearch(){
 closePanels();otherPanels();finder.hidden=false;aria(sBtn,true);results();needle.focus();needle.select()
}
sBtn.onclick=()=>finder.hidden?openSearch():closeSearch()
$('#searchClose').onclick=()=>{closeSearch();sBtn.focus()}
needle.oninput=results
needle.onkeydown=e=>{if(e.isComposing)return;const first=$('#results a');if(e.key==='Enter'&&first){e.preventDefault();first.click()}else if(e.key==='ArrowDown')first?.focus()}
document.addEventListener('pointerdown',e=>{
 if(!entry.contains(e.target))closeMenu()
 if(!drawer.contains(e.target)&&!iBtn.contains(e.target))closeInfo()
 if(!finder.contains(e.target)&&!sBtn.contains(e.target))closeSearch()
})
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]')
 if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return
 if(a.closest('.paperBody')){
   const id=decodeURIComponent(a.getAttribute('href').slice(1)),h=document.getElementById(id)
   if(h){e.preventDefault();h.scrollIntoView();return}
   e.preventDefault();return
 }
 const to=a.getAttribute('href').slice(1)
 scrollPositions[current]=scrollY
 if(!active||data.some(p=>route(p)===to))scrollPositions[to]=0
 if(a.id==='journalHome'||a.hasAttribute('data-nav'))scrollPositions[to]=0
 closePanels()
 e.preventDefault()
 if(location.hash==='#'+to)jump();else location.hash=to
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(!$('#zoomLayer').hidden){closeZoom();return}
  if(!menu.hidden)mBtn.focus({preventScroll:true});else if(!drawer.hidden)iBtn.focus({preventScroll:true});else if(!finder.hidden)sBtn.focus({preventScroll:true})
  closePanels()
 }
 if(e.key==='/'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest('input,textarea,[contenteditable]')){e.preventDefault();openSearch()}
})
window.addEventListener('hashchange',jump)
window.addEventListener('resize',()=>{applySize();scrollState()})
if('scrollRestoration' in history)history.scrollRestoration='manual'
const sizesBar=$('.readerSize')
function chooseSize(n){
 prefs.size=Math.max(0,Math.min(2,n))
 save();applySize()
}
// A shared three/four-stop control. Capture the pointer so a drag may leave the rail.
function segmented(bar,select){
 const buttons=Array.from(bar.children)
 bar.style.setProperty('--count',buttons.length)
 function slide(e){
  const rect=bar.getBoundingClientRect()
  const i=Math.max(0,Math.min(buttons.length-1,Math.floor(buttons.length*(e.clientX-rect.left)/rect.width)))
  if(buttons[i].getAttribute('aria-pressed')!=='true')select(i)
 }
 bar.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  bar.setPointerCapture(e.pointerId)
  slide(e)
 }
 bar.onpointermove=bar.onpointerup=e=>{if(bar.hasPointerCapture(e.pointerId))slide(e)}
 bar.onclick=e=>{const i=buttons.indexOf(e.target);if(i>=0)select(i)}
 bar.onkeydown=e=>{
  const i=buttons.indexOf(e.target)
  const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:buttons.length-1}[e.key]
  if(!Number.isInteger(next))return
  e.preventDefault()
  const n=Math.max(0,Math.min(buttons.length-1,next))
  select(n);buttons[n].focus({preventScroll:true})
 }
}
const themes=$$('.themeChoices button'),styles=$$('link[data-next]')
const wide=matchMedia('(min-width:992px)')
const columns=()=>['Pisces','Gemini'].includes(prefs.scheme)
const docked=()=>columns()&&wide.matches
const mast=$('#mast'),inner=$('#mastInner'),nav=$('#schemeNav'),foot=$('#foot')
for(const a of $$('#drop nav a')){
 const li=document.createElement('li')
 li.className='menu-item';li.append(a.cloneNode(true));nav.firstElementChild.append(li)
}
function measureMast(){
 if(docked())drawer.style.setProperty('--mast-height',inner.offsetHeight+'px')
}
new ResizeObserver(measureMast).observe(inner)
function syncLayout(reset=false){
 const dock=docked(),custom=prefs.scheme!=='Muse'
 mast.classList.toggle('header',custom)
 inner.classList.toggle('header-inner',custom)
 $('#brandBox').classList.toggle('site-brand-container',custom)
 nav.hidden=!custom||!wide.matches
 for(const a of nav.querySelectorAll('a'))a.parentNode.classList.toggle('menu-item-active',a.hasAttribute('aria-current'))
 $('#layout').classList.toggle('main-inner',custom)
 page.classList.toggle('content-wrap',custom)
 page.classList.toggle('content',prefs.scheme==='Mist')
 page.querySelector(':scope > article,:scope > .listing')?.classList.toggle('post-block',columns())
 page.querySelector('.pageNav')?.classList.toggle('pagination',custom)
 foot.parentNode.classList.toggle('footer',custom)
 foot.classList.toggle('footer-inner',custom)
 foot.querySelector('small').textContent='Hexo　·　NexT.'+prefs.scheme
 drawer.classList.toggle('sidebar',!columns())
 drawer.classList.toggle('sidebar-inner',dock)
 iBtn.hidden=dock
 if(dock){
  if(reset||drawer.hidden)infoTab(toc.length?'contents':'about')
  drawer.hidden=false;measureMast()
 }else closeInfo()
}
wide.addEventListener('change',()=>syncLayout())
function setScheme(i){
 const scheme=styles[i].dataset.next
 const point=innerHeight*.27
 const anchor=scrollY>0&&$$('.paperBody > *,#postList article,#page .entry').find(el=>el.getBoundingClientRect().bottom>point)
 const top=anchor&&anchor.getBoundingClientRect().top
 const oldScroll=scrollY
 prefs.scheme=scheme
 document.documentElement.dataset.scheme=scheme
 styles.forEach((sheet,n)=>{sheet.media=n===i?'all':'not all'})
 themes.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)))
 $('.themeChoices').style.setProperty('--pos',i)
 syncLayout()
 if(anchor)window.scrollBy({top:anchor.getBoundingClientRect().top-top,behavior:'instant'})
 else if(oldScroll===0)window.scrollTo({top:0,behavior:'instant'})
 scrollState()
}
function prepareSamples(){
 const samples=page.querySelector('.samples')
 if(!samples)return
 const player=samples.querySelector('video'),status=samples.querySelector('output')
 const still=page.querySelector('a[href$="/h3-paper-boat/first-frame.png"]')
 if(still)still.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey)return
  e.preventDefault();showZoom(still,still.href,still.textContent)
 }
 const links=Array.from(samples.querySelectorAll('a'))
 let currentLink
 player.onerror=()=>{if(player.hasAttribute('src'))status.textContent=t('加载失败，点击样片重试','Loading failed. Select again to retry.')}
 for(const a of links)a.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey)return
  e.preventDefault()
  const repeat=currentLink===a&&!player.error
  currentLink=a
  links.forEach(l=>l===a?l.setAttribute('aria-current','true'):l.removeAttribute('aria-current'))
  player.hidden=false
  status.textContent=a.parentElement.dataset.label+' · '+a.textContent
  if(!repeat)player.src=a.href
  else player.currentTime=0
  player.play().catch(()=>{if(currentLink===a&&!player.error)status.textContent+=t(' · 点击播放',' · Press play')})
 }
}
segmented(sizesBar,chooseSize)
segmented($('.themeChoices'),i=>{setScheme(i);save()})
setScheme(Math.max(0,styles.findIndex(s=>s.dataset.next===prefs.scheme)))
switchUI();applySize();applyWidgets();jump()
})()
