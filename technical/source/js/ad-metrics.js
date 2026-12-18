(()=>{
'use strict'
const root=location.hostname
if(!['adaydream.top','blog.adaydream.cn'].includes(root)||navigator.globalPrivacyControl||navigator.doNotTrack==='1')return
const blog=root==='blog.adaydream.cn',q=new URLSearchParams(location.search),store='ad-ref-1'
let ref=''
try{ref=new URL(document.referrer).hostname}catch{}
let list='x xhs wechat qq jike v2ex bilibili douyin juejin zhihu reddit hn producthunt linkedin instagram youtube tiktok github search adaydream share direct other qa'.split(' ')
const aliases={twitter:'x',xiaohongshu:'xhs',red:'xhs',weixin:'wechat',b23:'bilibili',bili:'bilibili',ph:'producthunt',hackernews:'hn'}
const known={'t.co':'x','x.com':'x','twitter.com':'x','xiaohongshu.com':'xhs','weixin.qq.com':'wechat','okjike.com':'jike','v2ex.com':'v2ex','bilibili.com':'bilibili','douyin.com':'douyin','juejin.cn':'juejin','zhihu.com':'zhihu','reddit.com':'reddit','news.ycombinator.com':'hn','producthunt.com':'producthunt','linkedin.com':'linkedin','instagram.com':'instagram','youtube.com':'youtube','tiktok.com':'tiktok','github.com':'github','google.com':'search','bing.com':'search','baidu.com':'search','adaydream.cn':'adaydream','adaydream.top':'adaydream'}
let source=(q.get('utm_source')||'').toLowerCase(),campaign=(q.get('utm_campaign')||'').toLowerCase()
const external=ref&&ref!==root,shared=location.hash.startsWith('#r=')
let prior
try{prior=JSON.parse(sessionStorage.getItem(store))}catch{}
if(!source&&!external&&!shared&&!campaign&&prior&&Date.now()-prior.time<1800000){source=prior.source;campaign=prior.campaign}
if(Object.hasOwn(aliases,source))source=aliases[source]
if(!source)source=shared?'share':external?Object.entries(known).find(([host])=>ref===host||ref.endsWith('.'+host))?.[1]||'other':'direct'
if(!list.includes(source))source='other'
if(!['launch','launch_zh','launch_en','profile','organic','share','newyear','test'].includes(campaign))campaign=shared?'share':'organic'
const scope=source+'/'+campaign
const siteLang=()=>{const v=document.documentElement.dataset.siteLang||document.documentElement.lang||'';return String(v).toLowerCase().startsWith('en')?'en':'zh'}
let done=new Set(prior&&prior.source===source&&prior.campaign===campaign&&Date.now()-prior.time<1800000?prior.done:[])
function count(ev,lang=siteLang()){
 if(done.has(ev))return
 done.add(ev)
 try{sessionStorage.setItem(store,JSON.stringify({time:Date.now(),source,campaign,done:[...done]}))}catch{}
 const url='/_ad/'+scope+'/'+ev+'/'+(lang.startsWith('en')?'en':'zh')
 fetch(url,{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}).catch(()=>{})
}
window.ADCount=count
if(blog){
 count('blog_visit')
 const post=()=>{if(document.querySelector('.content.post')||document.querySelector('meta[property="og:type"][content="article"]'))count('read')}
 post();window.addEventListener('pjax:success',post)
}else{
 const a=document.querySelector('#toBlog')
 function href(){
 let en=siteLang()==='en'
 a.textContent=en?'Read my blog ↗':'读我的博客 ↗'
 a.href='https://blog.adaydream.cn/?lang='+(en?'en':'zh')+'&utm_source='+source+'&utm_campaign='+campaign+'&utm_medium=jelly'
 }
 href();new MutationObserver(href).observe(document.documentElement,{attributes:true,attributeFilter:['data-site-lang']})
 a.addEventListener('click',()=>count('blog_click'))
 document.addEventListener('DOMContentLoaded',()=>count('visit'),{once:true})
}
})()
