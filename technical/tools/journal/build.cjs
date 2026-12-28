const fs=require('node:fs'),path=require('node:path')
const site=path.resolve(__dirname,'../..'),root=path.join(site,'public'),out=path.join(root,'journal-ui')
fs.mkdirSync(out,{recursive:true})
for(const part of ['music','maid'])fs.cpSync(path.join(__dirname,part),path.join(out,part),{recursive:true})
const {parseDocument,DomUtils:D}=require(path.join(site,'node_modules/htmlparser2'))
const read=f=>fs.readFileSync(f,'utf8'),readPub=f=>read(path.join(root,f))
function copy(origin,target){
 const dest=path.resolve(out,target)
 if(!dest.startsWith(out+path.sep))throw Error(target)
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(origin,dest)
}
const local=(p,t=p)=>copy(path.join(root,p),t)
const save=(f,s)=>fs.writeFileSync(path.join(out,f),s)
const doc=f=>parseDocument(readPub(f))
const klass=(e,k)=>e.attribs?.class?.split(' ').includes(k)
const cl=(el,k)=>D.findOne(e=>klass(e,k),el.children)
const each=(el,n)=>D.findAll(e=>e.name===n,el.children)
const txt=e=>e?D.textContent(e).replace(/\s+/g,' ').trim():''
const zh=JSON.parse(readPub('en/ui.json')).ui
function lookup(route){
 let h=2166136261
 for(const ch of encodeURI(route)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}
 const name='en/pages/p_'+(h>>>0).toString(16).padStart(8,'0')+'.json'
 return fs.existsSync(path.join(root,name))?name:null
}
for(const f of fs.readdirSync(path.join(root,'en/pages')))if(f.endsWith('.json'))Object.assign(zh,JSON.parse(readPub('en/pages/'+f)))
const data=[],missing=[],media=new Set()
const cleanRoot='https://blog.adaydream.cn'
function bundleAsset(p){
 let v=decodeURIComponent(p).replace(/^(\.\.\/|\/)+/,'')
 if(!v.startsWith('attachments/')||v.includes('..')||!fs.existsSync(path.join(root,v)))return
 media.add(v)
 return '/'+v
}
function clean(body,link){
 for(const node of D.findAll(()=>true,body.children)){
  const a=node.attribs
  if(['script','style','object','embed','noscript','link'].includes(node.name)){D.removeElement(node);continue}
  for(const k of Object.keys(a))if(/^on/i.test(k))delete a[k]
  if(node.name==='img'){
   const v=a['data-src']||a.src
   const src=/^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)?v:bundleAsset(v)
   if(!src){missing.push(v);D.removeElement(node);continue}
   delete a['data-src'];a.src=src;a.loading='lazy';a.decoding='async'
  }
  if(node.name==='iframe'){
    const src=bundleAsset(a.src)
    if(src){node.attribs={src,title:a.title||'交互图示',sandbox:'allow-scripts',loading:'lazy'}}
    else D.removeElement(node)
  }
  if(node.name==='a'&&a.href&&!a.href.startsWith('#')){
    const h=a.href
    let dest=null
    try{dest=new URL(h,cleanRoot+link)}catch{}
    if(!dest||!['http:','https:','mailto:'].includes(dest.protocol)){delete a.href;continue}
    a.href=bundleAsset(h)||dest.href;a.target='_blank';a.rel='noopener noreferrer'
  }
 }
}
function translate(el,strings){
 if(['code','pre','math','style','svg','script'].includes(el.name)||klass(el,'katex')||klass(el,'highlight'))return
 if(el.type==='text'){
  const t=el.data.trim()
  if(t&&strings[t])el.data=el.data.replace(t,()=>strings[t])
 }else for(const n of el.children||[])translate(n,strings)
}
function buildBody(file,route,item){
 const page=doc(file),body=cl(page,'post-body')
 if(!body)throw Error(file)
 const m=lookup(route)
 if(file.startsWith('vibecoding/')&&fs.existsSync(path.join(site,'source',file))){
  const code=D.getInnerHTML(body)
  const title=String(item.title??'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))
  const standalone='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:"><title>'+title+'</title></head><body>'+code+'</body></html>'
  if(file==='vibecoding/2026-07-12-c-linked-list-guide.html')save('linked-list.html',standalone)
  const canonical=path.join(root,route.replace(/^\//,''))
  fs.mkdirSync(path.dirname(canonical),{recursive:true})
  fs.writeFileSync(canonical,standalone)
  item.extra=route
 }
 clean(body,route)
 item.html=D.getInnerHTML(body).trim()
 item.text=txt(body).slice(0,240000)
 if(m){
   const table=JSON.parse(readPub(m))
   translate(body,{...zh,...table})
   const enBody=D.getInnerHTML(body).trim()
   if(enBody!==item.html){item.en=enBody;item.enText=txt(body)}
 }
 item.link=cleanRoot+route
 item.enTitle=zh[item.title]||item.title
 item.enDesc=zh[item.desc]||''
 data.push(item)
}
const getData=(t,k)=>t.match(new RegExp('^'+k+':\\s*([^\\r\\n]*)','m'))?.[1].trim().replace(/^["']|["']$/g,'')||''
const pages=['index.html',...fs.readdirSync(path.join(root,'page')).filter(n=>/^\d+$/.test(n)).sort((a,b)=>a-b).map(n=>'page/'+n+'/index.html')]
for(const file of pages){
 const page=doc(file)
 for(const art of each(page,'article')){
  const a=cl(art,'post-title-link');if(!a)continue
  const route=decodeURI(a.attribs.href),name=route.split('/')[1]
  const meta=read(path.join(site,'source/_posts',name+'.md')).split('---')[1]
  const item={kind:'blog',key:'post-'+(data.length+1),slug:name,title:txt(a),sub:getData(meta,'subtitle'),desc:txt(cl(art,'post-description')),date:txt(each(art,'time')[0]),updated:txt(each(art,'time')[1]),tags:[]}
  const stat=txt(cl(art,'post-meta'))
  item.size=stat.match(/本文字数：\s*([\d.k]+)/)?.[1]
  item.minutes=stat.match(/(\d+)\s*分钟/)?.[1]
  buildBody(name+'/index.html',route,item)
 }
}
const tags=fs.readdirSync(path.join(root,'tags'),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name)
for(const tag of tags){
 const page=doc('tags/'+tag+'/index.html')
 const label=txt(cl(page,'collection-header')).replace(/\s*标签$/,'')||(tag==='C'?'C++':tag)
 for(const a of each(page,'a').filter(e=>klass(e,'post-title-link'))){
 const post=data.find(p=>p.slug===decodeURI(a.attribs.href).split('/')[1]);if(post)post.tags.push(label)
 }
}
const logs=cl(doc('vibecoding/index.html'),'post-body')
let when='',logId=0
for(const n of logs.children){
 if(n.name==='h3')when=txt(n)
 if(n.name!=='ul')continue
 for(const li of each(n,'li')){
  const a=each(li,'a')[0];if(!a)continue
  const file=decodeURI(a.attribs.href),sel=file==='2026-08-08-attention-is-all-you-need.html'
  if(!file.endsWith('.html')||file.includes('..'))throw Error(file)
  const entry={kind:sel?'read':'logs',key:sel?'attention':file.startsWith('2026-12-28-')?'log-'+file.slice(0,-5):'log-'+(++logId),title:sel?'Attention Is All You Need':txt(a),date:when,desc:txt(li).slice(txt(a).length).replace(/^\s*—\s*/,''),tags:[],sub:sel?'中文翻译':''}
  buildBody('vibecoding/'+file,'/vibecoding/'+file,entry)
 }
}
const cards=data.filter(p=>p.kind==='blog')
console.log('Blog',cards.length,'translations',cards.filter(p=>p.en).length,'logs',logId,'read',data.filter(p=>p.kind==='read').length,'images',media.size,'missing',missing)
if(!cards.length||!logId||data.filter(p=>p.kind==='read').length!==1)throw Error('Unexpected site index')
const nav=doc('index.html'),links=each(cl(nav,'links-of-author'),'a').concat(each(cl(nav,'links-of-blogroll'),'a')).map(a=>[txt(a),a.attribs.href])
const palette=readPub('index.html').match(/<style id="sky-home-palette">(.+?)<\/style>/)[1]
local('css/main.css','next.css');local('images/avatar.jpg','avatar.jpg');local('images/favicon-32x32-next.png','favicon.png')
copy(path.join(site,'themes/next/LICENSE.md'),'NexT-LICENSE.md')
copy(path.join(site,'node_modules/katex/LICENSE'),'math/LICENSE.txt')
const mathDir=path.join(site,'node_modules/katex/dist')
for(const name of fs.readdirSync(path.join(mathDir,'fonts')).filter(n=>n.endsWith('.woff2')))copy(path.join(mathDir,'fonts',name),'math/fonts/'+name)
copy(path.join(mathDir,'katex.min.css'),'math/katex.min.css')
const trail=read(path.join(site,'source/_data/body-end.swig')).split('<!-- 鼠标拖尾粒子 -->')[1].split('<script>')[1].split('</script>')[0].replace('return desktop.matches','return global.trailEnabled && desktop.matches')
const motion=readPub('js/controls-motion.js')
save('library.js','window.journalSources='+JSON.stringify({data,links}).replace(/</g,'\\u003c')+';')

save('journal.css',read(__dirname+'/journal.css'))
save('journal.js',motion+'\n'+trail+'\n'+read(__dirname+'/journal.js'))


const crypto=require('node:crypto')
const cssHash=crypto.createHash('sha256')
for(const file of ['next.css','next-Mist.css','next-Pisces.css','next-Gemini.css']){
 cssHash.update(read(path.join(out,file)))
}
const rev=cssHash.update(read(__dirname+'/template.html')).update(read(path.join(out,'library.js'))).update(read(path.join(out,'journal.js'))).update(read(path.join(out,'journal.css'))).digest('hex').slice(0,12)
const template=read(__dirname+'/template.html').replace('@@PALETTE@@',()=>palette)
 .replace(/(href|src)="((?:favicon|avatar|next|math|music|maid|library|journal)[^"]*)"/g,(_,k,name)=>k+'="/journal-ui/'+name+'?v='+rev+'"')
 .replace('</head>','<script defer src="/js/ad-metrics.js"></script></head>')
function publish(f,start){
 const old=readPub(f)
 const head=(old.match(/<(?:meta (?:name="description"|property="og:[^"]+"|name="twitter:[^"]+")|link rel="(?:canonical|alternate)")[^>]*>/g)||[]).join('\n')
 const fallback=old.match(/<main class="main">[\s\S]*?<\/main>/)?.[0]||''
 const html=template.replace(/<title>.*?<\/title>/,()=>head+'\n'+(old.match(/<title>[\s\S]*?<\/title>/)?.[0]||'<title>松花酿酒，春水煎茶</title>'))
  .replace('<body>',()=>'<body data-start="'+start+'" data-version="'+rev+'">')
  .replace('</main>',()=>'<noscript>'+fallback.replace(/<script\b[\s\S]*?<\/script>/gi,'')+'</noscript></main>')
 fs.writeFileSync(path.join(root,f),html)
}
pages.forEach((f,i)=>publish(f,i?'blog-'+(i+1):'blog'))
for(const p of data)if(!p.extra)publish(p.link.slice(cleanRoot.length+1)+(p.kind==='blog'?'index.html':''),p.kind==='read'?'read':p.key)
publish('vibecoding/index.html','logs')
publish('archives/index.html','archive')
for(const pathName of ['categories','tags']){
 fs.mkdirSync(path.join(root,pathName),{recursive:true})
 fs.writeFileSync(path.join(root,pathName,'index.html'),template.replace('<body>','<body data-start="'+(pathName==='tags'?'tags':'archive')+'" data-version="'+rev+'">'))
}
console.log('Journal release',rev)
