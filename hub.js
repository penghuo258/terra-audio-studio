(()=>{
const $=s=>document.getElementById(s),hub=document.createElement('dialog'),url='https://penghuo258.github.io/terra-audio-studio/'+(document.documentElement.lang==='ja'?'start-ja.html':'start.html')
hub.id='hub';document.body.append(hub)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const data={work:25,rest:5,long:15,rounds:4,phase:'work',left:1500,until:0,count:0,tasks:[],steps:[],dim:25,volume:20,active:null,lang:false}
try{Object.assign(data,JSON.parse(localStorage.getItem('terraHub4')||'{}'))}catch{}
let jp=false
try{jp=localStorage.terraJa==='1';if(jp)data.lang=false}catch{}
const tx=(cn,en,ja)=>jp?ja:tr(cn,en)
if(jp)data.lang=false;let tab='',imageUrl='',store,alertCtx
const tr=(cn,en)=>data.lang?en:cn
function message(s){if($('notice'))$('notice').textContent=s}
function save(){try{localStorage.setItem('terraHub4',JSON.stringify(data))}catch{message('浏览器未允许保存设置')}}
function theme(){
document.body.classList.toggle('calm',!!data.calm)
let layer='linear-gradient(#04111e'+Math.round(data.dim*2.55).toString(16).padStart(2,'0')+',#04111e'+Math.round(data.dim*2.55).toString(16).padStart(2,'0')+')'
for(let box of [$('studio'),hub]){box.style.setProperty('--shade',layer);if(imageUrl)box.style.setProperty('--img','url("'+imageUrl+'")');else box.style.removeProperty('--img')}
$('scene').textContent=tr('◇　设置','◇ Settings')
document.querySelectorAll('#dock button').forEach((b,i)=>b.textContent=tr(['首页','创作地图','任务','番茄钟','分享'][i],['Home','Map','Tasks','Timer','Share'][i]))
}
function photo(blob){if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=blob?URL.createObjectURL(blob):'';theme()}
function bg(action,blob){return new Promise((ok,no)=>{
let req=indexedDB.open('terraBackground',1);req.onupgradeneeded=()=>req.result.createObjectStore('images');req.onerror=()=>no(req.error)
req.onsuccess=()=>{let db=req.result,tx=db.transaction('images',action==='get'?'readonly':'readwrite'),s=tx.objectStore('images')
let q=action==='get'?s.get('current'):blob?s.put(blob,'current'):s.delete('current')
tx.oncomplete=()=>{db.close();ok(q.result)};tx.onabort=()=>no(tx.error)}
})}
theme();bg('get').then(photo).catch(()=>{})
const titles={home:['泰拉音乐终端','Terra Studio'],map:['创作地图','Studio map'],tasks:['任务星图','Task board'],clock:['番茄钟','Focus timer'],settings:['终端设置','Settings'],share:['分享与反馈','Share & feedback']}
const names={work:['专注','Focus'],rest:['短休息','Break'],long:['长休息','Long break']}
const steps=[['importer','导入歌曲','Import'],['separate','AI 分轨','Separate'],['notes','音符扒谱','MIDI'],['equalize','均衡','EQ'],['balance','自动混音','Balance'],['bounce','导出作品','Export']]
const button=(k,t,hot=false)=>'<button data-h="'+k+'" class="'+(hot?'hot':'')+'">'+t+'</button>'
const row=(name,control)=>'<label class="row rule">'+name+control+'</label>'
const num=(k,min,max)=>'<input type="number" data-number="'+k+'" min="'+min+'" max="'+max+'" value="'+data[k]+'">'
const active=()=>data.tasks.find(x=>x.id===data.active&&!x.done)
function time(s){return [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')}
const remaining=()=>data.until?Math.max(0,Math.ceil((data.until-Date.now())/1000)):data.left
function show(k){
tab=k;let body='',t=tr(...titles[k])
if(k==='home')body='<h3>'+tr('把一首歌拆开，<br>混出自己的版本。','Separate a song.<br>Make your mix.')+'</h3><p>'+tr('手机多轨工作站 · AI 分轨 · MIDI 扒谱 · 响度平衡<br>无需注册，音乐在本机处理。','Local AI stems, MIDI and multitrack mixing. No sign-up. The editor uses Chinese controls.')+'</p><div class="group">'+button('start',tr('进入工作台','Open studio'),true)+button('demo',tr('播放当前工程','Play session'))+'</div><div class="group">'+button('map',tr('新手路线','Guide'))+button('settings',tr('设置','Settings'))+button('lang',tr('English','中文'))+button('japan',jp?'简体中文':'日本語')+'</div><p>'+tr('首次使用建议先分离 5 秒。手机浏览器菜单可安装应用。','Try a five-second clip first. Install via the browser menu.')+'</p><div class="row">'+button('share',tr('分享与反馈','Share'))+'<a href="https://github.com/penghuo258/terra-audio-studio" target="_blank" rel="noopener">GitHub ↗</a></div>'
if(k==='share')body='<h3>Terra Studio</h3><p>'+tr('分享公开网站，不包含歌曲和工程。','Share the site without your project.')+'</p><p style="overflow-wrap:anywhere">'+url+'</p><div class="group">'+button('copyLink',tr('复制链接','Copy URL'),true)+button('native',tr('系统分享','Share'))+'</div><p><a href="https://github.com/penghuo258/terra-audio-studio/issues/new" target="_blank" rel="noopener">'+tr('提交问题或功能建议','Report an issue')+' ↗</a></p><p class="note">'+tr('访问记录仅在本机统计，可在设置中清除。','Usage counts stay on this device.')+'</p>'
if(k==='map'){
const pts=[[50,8],[24,29],[76,29],[24,54],[76,54],[50,83]]
body='<p>'+tr('点选节点打开工具，亮色代表已访问。','Tap a node to open it. Yellow marks visits.')+' '+data.steps.length+'/6</p><div class="route"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M50 8 L24 29 L24 54 L50 83 L76 54 L76 29 Z M24 29 L76 54 M76 29 L24 54" fill="none" stroke="#a5d6fa" stroke-dasharray="1 1.6" stroke-width=".45"/></svg>'+steps.map(([id,c,e],i)=>'<button data-h="go'+i+'" class="'+(data.steps.includes(id)?'hot':'')+'" style="left:'+pts[i][0]+'%;top:'+pts[i][1]+'%">◇ '+tr(c,e)+'</button>').join('')+'</div>'+button('tasks',tr('创建练习任务','New practice task'))}
if(k==='tasks')body='<div class="row"><small>'+tx('已完成','Done','完了')+' '+data.tasks.filter(x=>x.done).length+' / '+data.tasks.length+'</small><small>'+data.count+' 🍅</small></div><progress max="'+Math.max(1,data.tasks.length)+'" value="'+data.tasks.filter(x=>x.done).length+'"></progress>'+'<p>'+tx('点任务进入计时。勾选完成，✎ 修改名称。','Tap a task to focus. Tick to finish.','タスクを選び、タイマーを開始します。')+'</p><form id="addTask" class="group"><input id="taskText" type="text" required maxlength="70" placeholder="'+tr('例如：调整副歌人声','Balance the chorus')+'"><button class="hot" style="flex:0">＋</button></form>'+data.tasks.map(x=>'<div class="task '+(x.done?'done ':'')+(x.id===data.active?'selected':'')+'"><input aria-label="完成" type="checkbox" data-check="'+x.id+'" '+(x.done?'checked':'')+'>'+button('task'+x.id,esc(x.text)+' · '+x.n+' 🍅')+button('rename'+x.id,'✎')+button('delete'+x.id,'×')+'</div>').join('')+'<div class="group">'+button('clock',tr('番茄钟','Timer'))+button('map',tr('创作地图','Map'))+'</div>'
if(k==='clock')body='<p>'+esc(active()?.text||tr('自由创作','Free session'))+'</p><small>'+tr(...names[data.phase])+'　//　'+data.count+' 🍅</small><div class="big" id="digits"></div><div class="ruler" id="scale"></div><div class="group">'+button('toggle',data.until?tr('暂停','Pause'):tr('开始','Start'),true)+button('reset',tr('重置','Reset'))+button('next',tr('跳过','Skip'))+'</div><div class="group">'+button('tasks',tr('任务','Tasks'))+button('settings',tr('时长设置','Settings'))+button('start',tr('去混音','Mix'))+'</div><p>'+tr('切回工作台可继续计时。每轮结束后手动开启下一轮。','Timer continues while mixing. Start each new phase manually.')+'</p>'
if(k==='settings')body='<p><small>01　/　DISPLAY</small></p><div class="group">'+button('upload',tr('添加背景','Choose image'),true)+button('indoor',tr('恢复室内','Restore room'))+'</div><input type="file" id="pic" accept="image/jpeg,image/webp,image/png" hidden>'+row(tr('背景暗度','Dim'),'<input type="range" data-range="dim" min="0" max="85" value="'+data.dim+'">')+row(tr('减少动画与透明效果','Reduced motion'),'<input type="checkbox" id="calm" '+(data.calm?'checked':'')+'>')+row(tr('导航语言','Hub language'),button('lang',tr('English','中文'))+button('japan',jp?'简体中文':'日本語'))+'<p><small>02　/　FOCUS</small></p>'+row(tr('专注 · 分钟','Focus · min'),num('work',1,90))+row(tr('短休息 · 分钟','Break · min'),num('rest',1,30))+row(tr('长休息 · 分钟','Long break · min'),num('long',1,60))+row(tr('长休息间隔 · 轮','Rounds per long break'),num('rounds',2,10))+row(tr('提示音量','Chime'),'<input type="range" data-range="volume" min="0" max="100" value="'+data.volume+'">')+'<div class="group">'+button('clock',tr('番茄钟','Timer'))+button('clearVisits',tr('清除访问计数','Clear visits'))+'</div><p class="note">'+tr('本机打开次数','Local visits')+' '+data.visits+'</p>'
hub.innerHTML='<div class="frame"><div class="spine">◆　 TERRA　 /　 '+k.toUpperCase()+'　 ◇　05</div><div class="inside '+(k==='home'?'hero':'')+'"><small>TERMINAL EARTH　/　05</small><div class="row"><h2>'+t+'</h2>'+button('start','×')+'</div>'+body+'<p id="notice" role="status"></p></div></div>'
if(!hub.open)hub.showModal();hub.scrollTop=0
if(k==='tasks')$('addTask').onsubmit=e=>{e.preventDefault();let text=$('taskText').value.trim();if(text){data.tasks.push({id:Date.now(),text,n:0,done:false});save();show(k)}}
paint()}
function paint(){let s=remaining()
const mini=$('focusMini'),run=!!data.until
mini.hidden=!run&&!data.paused&&!data.finished
if(!mini.hidden){
let phase=jp?{work:'集中',rest:'休憩',long:'長い休憩'}[data.phase]:tr(...names[data.phase])
$('focusLabel').innerHTML='<span>'+esc(data.finished?tx('到时 · 下一轮','Next','次へ'):active()?.text||phase)+'</span> <b>'+time(s)+'</b>'
$('pauseMini').textContent=run?tx('暂停','Pause','一時停止'):tx('开始','Start','開始')
mini.style.setProperty('--pct',100*(1-s/(data[data.phase]*60))+'%')}
$('watch').textContent=data.until||s!==data[data.phase]*60?time(s):tr('番茄钟','Timer')
if($('digits')){$('digits').textContent=time(s);$('scale').style.setProperty('--fill',100*(1-s/(data[data.phase]*60))+'%')}}
function advance(finished){data.finished=finished;data.paused=false;
if(data.phase==='work'){if(finished){data.count++;let x=active();if(x&&x.id===data.bound)x.n++}data.phase=finished&&data.count%data.rounds===0?'long':'rest'}else data.phase='work'
data.until=0;data.left=data[data.phase]*60;data.bound=null;save();paint();if(hub.open&&['clock','tasks'].includes(tab))show(tab)}
function tick(){if(data.until&&remaining()===0){advance(true);$('watch').classList.add('hot');if(alertCtx&&data.volume&&!$('scoreDialog')&&!document.querySelector('dialog[open]:not(#hub)')&&!window.engine.playing){let a=alertCtx,o=a.createOscillator(),g=a.createGain();o.frequency.value=660;g.gain.value=data.volume/700;g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.75);o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+.76)}}paint()}
async function route(key){
if(Object.hasOwn(titles,key)){if(key==='clock')$('watch').classList.remove('hot');return show(key)}
if(key==='start'){hub.close();paint();return}
if(key==='demo'){hub.close();if(engine.tracks.length){engine.seek(0);engine.play()}else $('file').click();return}
if(key.startsWith('go')){hub.close();$(steps[+key.slice(2)][0]).click();return}
if(key==='japan'||key==='lang'&&jp){data.lang=key==='lang';localStorage.terraJa=jp?'0':'1';save();await window.settleMix?.();location.reload();return}
if(key==='lang'){data.lang=!data.lang;theme()}
if(key==='upload')return $('pic').click()
if(key==='indoor'){await bg('put',null);photo(null);return message(tr('已恢复室内背景','Room restored'))}
if(key==='copyLink'||key==='native'){if(key==='native'&&navigator.share)await navigator.share({title:'Terra Studio',url});else{await navigator.clipboard.writeText(url);message(tr('链接已复制','Link copied'))}return}
if(key==='clearVisits'){data.visits=0;data.steps=[]}
if(key==='mini'||key==='toggle'){data.finished=false;data.paused=!!data.until;if(data.until){data.left=remaining();data.until=0}else{if(data.volume)try{alertCtx ||= new AudioContext();alertCtx.resume()}catch{}data.bound=active()?.id;data.until=Date.now()+1000*data.left}}
if(key==='mini'){save();paint();return}
if(key==='reset'){data.paused=data.finished=false;data.until=0;data.left=data[data.phase]*60}
if(key==='next')return advance(false)
if(key.startsWith('task')){let x=data.tasks.find(x=>x.id===+key.slice(4));if(!x||x.done)return;data.active=x.id;if(data.phase==='work')data.bound=x.id;save();return show('clock')}
if(key.startsWith('rename')){let x=data.tasks.find(x=>x.id===+key.slice(6));let title=prompt(tx('修改任务','Rename task','タスク名を変更'),x.text)?.trim();if(title)x.text=title.slice(0,70)}
if(key.startsWith('delete')){if(!confirm(tx('删除这条任务？','Delete this task?','このタスクを削除しますか？')))return;data.tasks=data.tasks.filter(x=>x.id!==+key.slice(6));if(data.active===+key.slice(6))data.active=null}
save();show(tab)}
document.addEventListener('click',e=>{
const b=e.target.closest('button');if(!b)return
if(steps.some(s=>s[0]===b.id)&&!data.steps.includes(b.id)){data.steps.push(b.id);save()}
if(b.dataset.h)route(b.dataset.h).catch(err=>{if(err.name!=='AbortError')message(err.message)})})
$('scene').onclick=()=>show('settings')
hub.oninput=e=>{let k=e.target.dataset.range;if(k){data[k]=+e.target.value;save();theme();paint()}}
hub.onchange=async e=>{
let a=e.target,k=a.dataset.number
if(k){data[k]=Math.max(+a.min,Math.min(+a.max,Math.round(+a.value)));a.value=data[k];if(!data.until&&k===data.phase)data.left=data[k]*60}
if(a.id==='calm'){data.calm=a.checked;theme()}
if(a.dataset.check){let x=data.tasks.find(x=>x.id===+a.dataset.check);x.done=a.checked;if(x.done&&x.id===data.active)data.active=null;show('tasks')}
if(a.id==='pic'&&a.files.length){try{let im=await createImageBitmap(a.files[0]),c=document.createElement('canvas'),r=Math.min(1,2048/Math.max(im.width,im.height));c.width=Math.max(1,Math.round(im.width*r));c.height=Math.max(1,Math.round(im.height*r));c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close();let blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.9));if(!blob)throw Error();await bg('put',blob);photo(blob);message(tr('已在本机保存背景','Background saved locally'))}catch{message(tr('无法保存，请尝试较小的图片','Try a smaller image'))}a.value=''}
save();paint()}
window.addEventListener('storage',e=>{if(e.key==='terraHub4'&&e.newValue){Object.assign(data,JSON.parse(e.newValue));tick();if(hub.open&&['clock','tasks'].includes(tab))show(tab)}})
window.addEventListener('pageshow',tick);window.addEventListener('focus',tick)
data.visits=(data.visits||0)+1;save();tick();setInterval(tick,1000);document.addEventListener('visibilitychange',tick)
if(location.hash==='#home')show('home')
})()
