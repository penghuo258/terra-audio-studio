(()=>{
const $=id=>document.getElementById(id),E=window.engine,sel=()=>E.tracks[ix],esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),pad=x=>String(x).padStart(2,'0'),time=x=>pad(Math.floor(x/60))+':'+pad(Math.floor(x%60))+'.'+Math.floor(x*10%10),gain=v=>v?(20*Math.log10(v)).toFixed(1)+' dB':'−∞ dB'
let region=null;let ix=0,name='潮汐信号',demo=true,zoom=1,edit=false,scene=0,loop=false,was=false,past=[],future=[],timer,saveTimer,dirty=0
function tip(a,b=''){let c=document.querySelector('.news-card');c.querySelector('.news-headline').textContent=a;c.querySelector('.news-body').textContent=b;c.classList.add('visible');c.onclick=()=>c.classList.remove('visible');clearTimeout(timer);timer=setTimeout(c.onclick,3400)}
function snap(){return {name,master:E.master,compressor:E.compressor,limiter:E.limiter,threshold:E.threshold,tracks:E.tracks.map(t=>({...t})),ix,demo}}
function remember(){past.push(snap());if(past.length>16)past.shift();future=[]}
async function save(){let k=++dirty;clearTimeout(saveTimer);try{await storeMix.save(snap());if(k===dirty)$('state').textContent='◇　已自动保存到本机'}catch{$('state').textContent='保存失败，请导出工程备份'}}
window.settleMix=async()=>{if(dirty)await save()};function changed(){if(demo)$('projectId').textContent=pad(scene+1)+'　/　MIX SESSION';demo=false;dirty++;$('state').textContent='◇　正在保存…';clearTimeout(saveTimer);saveTimer=setTimeout(save,700);$('undo').disabled=!past.length;$('redo').disabled=!future.length}
function apply(s){name=s.name;demo=!!s.demo;ix=s.ix||0;region=null;E.master=s.master;E.limiter=!!s.limiter;E.threshold=Number.isFinite(s.threshold)?Math.max(-36,Math.min(0,s.threshold)):-16;E.compressor=s.compressor;E.tracks=s.tracks;E.rebuild();render()}
function history(a,b){if(!a.length)return;b.push(snap());apply(a.pop());changed()}
$('undo').onclick=()=>history(past,future);$('redo').onclick=()=>history(future,past)
function reset(){was=false;E.pause();E.seek(0);E.tracks=[];ix=0;demo=false;E.master=1;E.threshold=-16;E.limiter=false;region=null;E.compressor=false;zoom=1;name='未命名工程'}
function example(){
reset();demo=true;name=document.documentElement.lang==='ja'?'潮のシグナル':'潮汐信号'
const sr=24000,B=.6
for(let k=0;k<4;k++){
let b=new AudioBuffer({numberOfChannels:1,length:Math.round(sr*B*32),sampleRate:sr}),a=b.getChannelData(0)
function note(at,n,d,v,type){let f=440*2**((n-69)/12)
for(let j=0;j<sr*d;j++){let t=j/sr,p=t*f*6.28318,q=Math.round(at*sr*B)+j
let y=type===0?Math.sin(p)*.73+Math.sin(2.005*p)*.2+Math.sin(3*p)*.07:type===1?(Math.sin(p)+Math.sin(p*1.003)+Math.sin(p*.997))/3:type===2?Math.sin(p)+.16*Math.sin(2*p):type===3?Math.sin(t*310+15*(1-Math.exp(-35*t))):Math.random()*2-1
a[q]+=v*y*Math.min(1,t/(type===1?.36:.007))*Math.exp(-t*(type===1?.31:type===3?10:type===4?32:2.4))*Math.min(1,(d-t)*9)}}
for(let i=0;i<8;i++){let c=[[50,57,60,65],[46,53,57,62],[53,60,64,69],[48,55,62,64]][i%4],o=i*4
if(!k)[1,2,3,2,1,3,2,1].forEach((j,l)=>note(o+l/2,c[j]+12+(i>3&&l===5?12:0),1.2,l%2?.12:.21,0))
if(k===1)c.forEach(n=>note(o,n,2.4,.105,1))
if(k===2)[0,1.5,2.5,3].forEach((l,j)=>note(o+l,c[0]-12+(j===2?12:0),.58,.33,2))
if(k===3){[0,2,2.75].forEach(l=>note(o+l,0,.4,.47,3));for(let l=0;l<8;l++)note(o+l/2,0,.18,l%4===2?.16:.05,4)}}
let t=E.add(b,(document.documentElement.lang==='ja'?['エレピ','ストリングス','ベース','ドラム']:['电钢琴','弦乐铺底','低音贝斯','鼓组'])[k]);t.color=['#8ad9ff','#baa6ed','#60d4bc','#f0b47c'][k];t.reverb=[.23,.29,0,0][k];t.pan=[-.12,.16,0,0][k]}
render()}
function bind(el,t,key,label,fmt,done){
function show(){el.value=t[key]??0;el.style.setProperty('--p',(el.value-el.min)/(el.max-el.min)*100+'%');if(label)label.textContent=fmt(+el.value)}
show();let started=false;el.oninput=()=>{if(!started)remember();started=true;t[key]=+el.value;show();E.update();changed()};el.onchange=()=>{started=false;done?.()}}
let span=1
function faders(){
const parent=$('bank');parent.replaceChildren()
if(!bank)return
for(let [i,t] of E.tracks.entries()){
const col=document.createElement('div');col.className='fader'+(i===ix?' picked':'');col.style.setProperty('--c',t.color)
col.innerHTML='<small>CH '+pad(i+1)+'</small><button class="ch">'+esc(t.name)+'</button><div class="flex"><button title="静音" class="'+(t.mute?'on':'')+'">M</button><button title="独奏" class="'+(t.solo?'on':'')+'">S</button></div><input aria-label="声像" type="range" min="-1" max="1" step=".01"><output></output><div class="rail"><input aria-label="增益" type="range" min="0" max="2" step=".01"><div><i></i></div></div><output></output>'
parent.append(col);let [ch,m,s]=col.querySelectorAll('button'),[p,v]=col.querySelectorAll('input'),[l,d]=col.querySelectorAll('output')
ch.onclick=()=>{ix=i;render();if(innerWidth<=760)$('strip').scrollIntoView({block:'nearest'})}
for(let [btn,k] of [[m,'mute'],[s,'solo']])btn.onclick=()=>{remember();t[k]=!t[k];E.update();render();changed()}
bind(v,t,'volume',d,gain,strip);bind(p,t,'pan',l,v=>v===0?'中央':(v<0?'L ':'R ')+Math.round(Math.abs(v)*100),strip)
}}
let bank=false
$('bankBtn').onclick=()=>{bank=!bank;edit=false;render()}

function render(){
$('region').classList.toggle('on',!!region);$('masterFx').classList.toggle('on',!!E.limiter);
ix=Math.min(ix,Math.max(0,E.tracks.length-1));$('titleName').textContent=name;$('projectId').textContent=pad(scene+1)+'　/　'+(demo?'DEMO SESSION':'MIX SESSION');$('trackCount').textContent=pad(E.tracks.length)+' TRACKS'
$('undo').disabled=!past.length;$('redo').disabled=!future.length
$('comp').classList.toggle('on',E.compressor);bind($('master'),E,'master',$('db'),gain)
$('mix').classList.toggle('active',!edit);$('edit').classList.toggle('active',edit)
const root=$('lanes');root.style.width=zoom*100+'%';span=Math.max(.1,E.duration)
root.innerHTML='<div class="row ruler"><div class="head">CHANNEL　/　M · S</div><div class="lane">'+Array.from({length:10},(_,i)=>'<span>'+ +(span*i/10).toFixed(1)+'</span>').join('')+'</div></div><div id="needle"></div>'
function seek(ev){let r=ev.currentTarget.getBoundingClientRect();E.seek((ev.clientX-r.left)/r.width*span)}
root.querySelector('.lane').onclick=seek
if(!E.tracks.length)root.insertAdjacentHTML('beforeend','<button onclick="document.getElementById(\'importer\').click()" style="height:160px;width:100%">＋　导入歌曲或分轨音频</button>')
E.tracks.forEach((t,i)=>{
let r=document.createElement('div');r.className='row track'+(ix===i?' chosen':'');r.style.setProperty('--c',t.color)
r.innerHTML='<div class="head"><div class="line"><b><em>'+pad(i+1)+'</em>'+esc(t.name)+'</b><span class="value"></span></div><div class="flex"><button title="静音" class="m '+(t.mute?'on':'')+'">M</button><button title="独奏" class="'+(t.solo?'on':'')+'">S</button><input aria-label="音轨音量" type="range" min="0" max="2" step=".01"></div><div class="meter"><i></i></div></div><div class="lane"><canvas height="128"></canvas></div>';root.append(r)
r.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>{remember();let k=j?'solo':'mute';t[k]=!t[k];E.update();render();changed()})
bind(r.querySelector('input'),t,'volume',r.querySelector('.value'),gain,strip)
r.querySelector('.line').onclick=()=>{ix=i;render();if(innerWidth<=760)$('strip').scrollIntoView({behavior:'smooth',block:'nearest'})}
let lane=r.querySelector('.lane');lane.onclick=ev=>{seek(ev);ix=i;render()}
let c=r.querySelector('canvas'),w=c.width=Math.ceil(1800*zoom*(t.end-t.trim)/span),ctx=c.getContext('2d');c.style.left=t.start/span*100+'%';c.style.width=(t.end-t.trim)/span*100+'%';c.style.opacity=t.mute||(!t.solo&&E.tracks.some(x=>x.solo))?.35:1
let a=t.buffer.getChannelData(0),rate=t.buffer.sampleRate,step=(t.end-t.trim)*rate/w;ctx.fillStyle=t.color
for(let x=0;x<w;x+=2){let v=0,s=Math.floor(t.trim*rate+x*step);for(let j=0;j<2*step;j+=Math.max(1,Math.floor(step/50)))v=Math.max(v,Math.abs(a[s+j]||0));v=Math.min(62,1+110*v);ctx.fillRect(x,64-v,1.6,v*2)}
if(t.automation?.length)curve(ctx,t,t.automation,w,128);r._meter=r.querySelector('i')})
faders();$('bank').hidden=!bank;$('timeline').hidden=bank;$('bankBtn').classList.toggle('active',bank);$('mix').classList.toggle('active',!bank&&!edit);strip();$('total').textContent='/ '+time(E.duration)}
function update(){E.rebuild();render();changed()}
function strip(){
const box=$('strip'),t=sel();if(!t){box.innerHTML='<h2>尚无音轨</h2>导入音频或打开音符编辑器。';return}
box.style.setProperty('--c',t.color);box.innerHTML='<small>CH '+pad(ix+1)+'　 /　'+(edit?'CLIP EDITOR':'CHANNEL STRIP')+'</small><h2>'+esc(t.name)+'</h2><div class="params"></div>'
if(edit){
box.insertAdjacentHTML('beforeend','<div class="flex"><button id="openShift">变速 / 变调</button><button id="upTrack">上移</button><button id="downTrack">下移</button></div><input type="text" aria-label="音轨名" maxlength="64" value="'+esc(t.name)+'">')
$('openShift').onclick=()=>stretchDialog(t);for(let [key,step] of [['upTrack',-1],['downTrack',1]]){let target=ix+step;$(key).disabled=!E.tracks[target];$(key).onclick=()=>{remember();E.tracks.splice(ix,1);E.tracks.splice(target,0,t);ix=target;render();changed()}}
box.querySelector('input').onchange=e=>{remember();t.name=e.target.value.trim()||t.name;update()}
for(let [k,l] of Object.entries({start:'时间轴起点',trim:'源入点',end:'源出点',fadeIn:'淡入',fadeOut:'淡出'})){
let label=document.createElement('label');label.className='line';label.innerHTML=l+'（秒）<input style="width:48%" type="number" min="0" step=".01" value="'+ +(t[k]||0).toFixed(3)+'">';box.append(label);label.lastChild.onchange=e=>{let v=+e.target.value;if(v<0||v>7200||k==='end'&&(v<=t.trim||v>t.buffer.duration+.001)||k==='trim'&&v>=t.end){tip('时间超出范围');strip();return}remember();t[k]=k==='end'?Math.min(v,t.buffer.duration):v;update()}}
box.insertAdjacentHTML('beforeend','<div class="flex"><button id="split">在游标切分</button><button id="copy">复制</button><button id="remove">删除</button></div>')
$('remove').onclick=()=>{remember();E.tracks.splice(ix,1);update()}
function duplicate(split){let p=E.position-t.start+t.trim;if(split&&(p<=t.trim||p>=t.end))return tip('请先点击片段内部的波形定位');remember();let n={...t,id:Date.now()+'c',name:t.name+' Ⅱ',start:t.start+(split?p:t.end)-t.trim};if(split){n.trim=p;t.end=p;t.fadeOut=n.fadeIn=0}E.tracks.splice(++ix,0,n);update()}
$('split').onclick=()=>duplicate(true);$('copy').onclick=()=>duplicate(false);return}
for(let [k,l,min,max] of [['volume','音量',0,2],['pan','声像',-1,1],['low','低频',-12,12],['mid','中频',-12,12],['high','高频',-12,12],['reverb','混响',0,1],['delay','延迟',0,1],['compress','轨道压缩',0,1]]){
let label=document.createElement('label');label.innerHTML='<div class="line">'+l+'<output></output></div><input aria-label="'+l+'" type="range" min="'+min+'" max="'+max+'" step="'+(max===12?.5:.01)+'">';box.querySelector('.params').append(label)
bind(label.lastChild,t,k,label.querySelector('output'),v=>k==='volume'?gain(v):max===12?v+' dB':k==='pan'?v===0?'中央':(v<0?'L ':'R ')+Math.round(Math.abs(v)*100):Math.round(v*100)+'%',render)}
box.insertAdjacentHTML('beforeend','<div class="flex"><button id="preset">音色预设</button><button id="dry">重置参数</button><button id="ab">'+(t._fx?'恢复效果':'旁通效果')+'</button></div>')
$('preset').onclick=presets;$('dry').onclick=()=>{remember();Object.assign(t,{volume:1,pan:0,low:0,mid:0,high:0,reverb:0,delay:0,compress:0,eq:Array(7).fill(0),_fx:null});update()}
$('ab').onclick=()=>{remember();if(t._fx)Object.assign(t,t._fx,{_fx:null});else{t._fx={eq:t.eq||Array(7).fill(0)};t.eq=Array(7).fill(0);for(let k of ['low','mid','high','delay','reverb','compress']){t._fx[k]=t[k]??0;t[k]=0}}update()}}
$('play').onclick=()=>{if(E.playing){was=false;E.pause()}else E.play().catch(()=>tip('请允许浏览器播放音频'))}
$('home').onclick=()=>E.seek(0)
$('loop').onclick=()=>{region=null;$('region').classList.remove('on');loop=!loop;$('loop').classList.toggle('on',loop)}
$('comp').onclick=()=>{remember();E.compressor=!E.compressor;E.update();render();changed()}
$('mix').onclick=()=>{bank=false;edit=false;render()};$('edit').onclick=()=>{bank=false;edit=true;render();if(innerWidth<=760)$('strip').scrollIntoView({block:'nearest'})}
$('plus').onclick=()=>{zoom=Math.min(8,zoom*2);render()};$('minus').onclick=()=>{zoom=Math.max(1,zoom/2);render()}

$('notes').onclick=()=>{was=false;E.pause();window.openNotes(sel()||null)}
window.addEventListener('scorechange',changed);window.commitNotes=(buffer,title,score)=>{let at=sel()?.start||0;remember();Object.assign(E.add(buffer,title),{start:at,score});ix=E.tracks.length-1;edit=false;update();tip('已写入新音轨',title)}
$('importer').onclick=()=>$('audioInput').click()
$('audioInput').onchange=async e=>{let files=[...e.target.files];e.target.value='';let n=0,fail=0
for(let f of files){try{tip('正在解码',f.name);let b=await E.decode(f);if(!n){remember();if(demo&&E.tracks.length===4&&past.length===1)reset();else demo=false;if(!E.tracks.length)name=f.name.replace(/\.[^.]+$/,'')}E.add(b,f.name);n++}catch{fail++}}
if(n){ix=E.tracks.length-n;update()}tip('已导入 '+n+' 条音轨',fail?fail+' 个文件解码失败':'M 静音 · S 独奏 · 点击波形定位')}
const modal=$('modal')
function menu(title,body,opts){modal.innerHTML='<h2>'+title+'</h2>'+body;for(let [text,fn] of Object.entries({...opts,'返回工作台':()=>{}})){let b=document.createElement('button');b.textContent=text;modal.append(b);b.onclick=async()=>{modal.close();try{await fn()}catch(e){tip('操作失败',e.message)}}}modal.showModal()}
async function library(){
const items=await storeMix.listVersions()
const total=items.reduce((n,x)=>n+x.size,0)
menu('本机工程库','<small>LOCAL ARCHIVE　/　'+items.length+' 个版本 · '+(total/1048576).toFixed(1)+' MB</small><p>版本仅保存在当前浏览器，清理站点数据会丢失。请另存重要工程到文件。</p><label>版本名称<input id="saveTitle" maxlength="60" value="'+esc(name)+'"></label><button id="archiveSave" class="primary">保存当前版本</button><div id="versions"></div>',{})
const container=$('versions')
function error(err){let status=$('libraryError');status.textContent='操作失败 · '+(err.name==='QuotaExceededError'?'本机可用空间不足，请下载工程备份。':err.message)}
container.innerHTML='<p id="libraryError" role="status"></p>'
$('archiveSave').onclick=async()=>{
let title=$('saveTitle').value.trim()||name
$('archiveSave').disabled=true
try{await storeMix.archive({...snap(),name:title});if(modal.open&&container.isConnected)await library()}catch(e){if(container.isConnected){error(e);$('archiveSave').disabled=false}}}
for(const item of items){
const row=document.createElement('div');row.className='version'
row.innerHTML='<b>'+esc(item.name)+'</b><p>'+new Date(item.date).toLocaleString()+' · '+item.count+' 轨 · '+(item.size/1048576).toFixed(1)+' MB</p><div class="flex"><button>打开</button><button>下载</button><button>删除</button></div>'
container.append(row)
let [open,download,remove]=row.querySelectorAll('button')
open.onclick=async()=>{open.disabled=true
try{const s=await storeMix.import(await storeMix.getVersion(item.id));if(!modal.open||!container.isConnected)return
menu('打开版本','<p>将用「'+esc(item.name)+'」替换工作区。已保存的版本不受影响。</p>',{'保存当前版本并打开':async()=>{await storeMix.archive(snap());restore()},'直接打开':restore,'返回工程库':library})
function restore(){remember();reset();apply(s);changed();tip('已打开本机版本',item.name)}
}catch(e){error(e)}finally{open.disabled=false}}
download.onclick=async()=>{try{let file=await storeMix.getVersion(item.id),a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=item.name+'.terra';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}catch(e){error(e)}}
remove.onclick=()=>menu('删除本机版本','<p>仅删除「'+esc(item.name)+'」于 '+new Date(item.date).toLocaleString()+' 保存的版本。删除后无法撤销。</p>',{'保留并返回':library,'确认删除':async()=>{await storeMix.deleteVersion(item.id);await library()}})
}}

function replace(fn){menu('替换当前工作区','<p>自动保存只保留当前工程。请先导出需要保留的工程。</p>',{'确认替换':()=>{remember();fn();render();changed()}})}
$('file').onclick=async()=>{let usage=await storeMix.usage().catch(()=>0)
menu('工程管理','<input id="rename" maxlength="60" value="'+esc(name)+'"><p>本机自动保存约 '+(usage/1048576).toFixed(1)+' MB · 最多撤销 16 步</p>',{'本机工程库 · 保存与恢复':library,'确认改名':()=>{remember();name=$('rename').value.trim()||name;render();changed()},'下载工程备份 · .terra':()=>storeMix.export(snap()),'打开工程文件':()=>$('projectInput').click(),'新建空白工程':()=>replace(reset),'载入四轨示例':()=>replace(example),'使用指南':()=>menu('快速操作','<p>导入一首歌或同时选择多个分轨。首次导入会替换未编辑的四轨示例，可撤销。点击轨名切换通道，点击波形定位。M 静音，S 独奏。左右滑动推子调音，旁通可对比效果。</p><p>剪辑面板可切分、调整位置、设置淡入淡出。AI 扒谱建议先用单乐器。写入混音会生成新音轨并保留音符，也可以导出 MIDI。</p>',{})})}
$('projectInput').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return;try{let s=await storeMix.import(f);replace(()=>{reset();apply(s)})}catch{tip('无法读取工程','请检查文件是否完整')}}
async function packStems(){
const tracks=E.tracks.filter(t=>!t.mute&&(!E.tracks.some(c=>c.solo)||t.solo))
if(!tracks.length)return tip('没有可听的音轨')
if(tracks.reduce((n,t)=>n+(t.start+t.end-t.trim+3)*176400,0)>4000000000)throw Error('超出 ZIP 容量，请分批独奏导出')
const crc=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i})
let parts=[],central=[],offset=0,abort=false
function header(n,...words){let b=new Uint8Array(n),d=new DataView(b.buffer),at=0;for(let x of words){if(Array.isArray(x)){d.setUint32(at,x[0],true);at+=4}else{d.setUint16(at,x,true);at+=2}}return b}
modal.innerHTML='<h2>正在逐轨导出</h2><p id="zipmsg"></p><progress id="zipbar"></progress><button id="stopZip">取消</button>';modal.showModal()
modal.oncancel=e=>{e.preventDefault();abort=true};$('stopZip').onclick=()=>{abort=true;$('zipmsg').textContent='正在停止…'}
try{
for(let [i,t] of tracks.entries()){
$('zipmsg').textContent=(i+1)+' / '+tracks.length+'　'+t.name;$('zipbar').value=i/tracks.length
let data=await E.exportWav(t);if(abort)return
let hash=-1
for(let j=0;j<data.size;j+=1048576){let bytes=new Uint8Array(await data.slice(j,j+1048576).arrayBuffer());for(let x of bytes)hash=(hash>>>8)^crc[(hash^x)&255];if(abort)return}
let filename=new TextEncoder().encode(pad(i+1)+'_'+t.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,64)+'.wav')
let common=[20,2048,0,0,33,[~hash],[data.size],[data.size],filename.length,0]
parts.push(header(30,[0x04034b50],...common),filename,data)
central.push(header(46,[0x02014b50],20,...common,0,0,0,[0],[offset]),filename)
offset+=30+filename.length+data.size
}
let zip=new Blob([...parts,...central,header(22,[0x06054b50],0,0,tracks.length,tracks.length,[central.reduce((n,b)=>n+b.length,0)],[offset],0)],{type:'application/zip'})
let a=document.createElement('a');a.href=URL.createObjectURL(zip);a.download=name+'-分轨.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);tip('已打包 '+tracks.length+' 条音轨','每条音轨均保留时间轴起点和当前效果。')
}finally{modal.oncancel=null;modal.close()}}

async function wav(track){if(!E.tracks.length)return tip('请先添加音轨');$('bounce').disabled=true;tip('正在渲染 WAV','请保持页面打开');try{let url=URL.createObjectURL(await E.exportWav(track)),a=document.createElement('a');a.href=url;a.download=(track?.name||name)+'.wav';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);tip('渲染完成','立体声 WAV · 44.1 kHz / 16 bit')}finally{$('bounce').disabled=false}}
$('bounce').onclick=()=>menu('导出音频','<p>44.1 kHz　/　16 bit　/　立体声</p>',{'完整混音 WAV':()=>wav(),'当前音轨 WAV':()=>wav(sel()),'可听分轨 ZIP · 独立 WAV':packStems,'下载工程备份':()=>storeMix.export(snap())})
function stretchDialog(t){
was=false;E.pause()
let ctrl=null,ready=null,source=null
const stop=()=>{if(source){source.onended=null;source.stop();source.disconnect();source=null}if($('listenShift'))$('listenShift').textContent='试听结果'}
modal.innerHTML='<small>TIME　/　PITCH</small><h2>变速与变调</h2><p>'+esc(t.name)+' · '+(t.end-t.trim).toFixed(2)+' 秒</p><div class="line">播放速度 <output id="speedN"></output></div><input id="speed" aria-label="播放速度" type="range" min="65" max="150" step="1" value="100"><div class="line">音高 <output id="shiftN"></output></div><input id="shift" type="range" aria-label="半音" min="-6" max="6" step="1" value="0"><p id="expect"></p><progress id="stretchProgress" max="1" value="0" hidden></progress><button id="transform" class="primary">生成试听</button><div class="line"><button id="listenShift" disabled>试听结果</button><button id="writeShift" disabled>加入混音</button></div><p>试听为处理后的干声。加入后原轨静音保留，新轨沿用混音参数。大幅调整可能出现颤动。</p><button id="stopShift">取消</button>'
const speed=$('speed'),shift=$('shift'),go=$('transform'),listen=$('listenShift'),write=$('writeShift'),bar=$('stretchProgress')
function refresh(){
stop();ready=null;listen.disabled=write.disabled=true
for(let slider of [speed,shift])slider.style.setProperty('--p',100*(slider.value-slider.min)/(slider.max-slider.min)+'%')
$('speedN').textContent=speed.value+'%';$('shiftN').textContent=(shift.value>0?'+':'')+shift.value+' 半音'
$('expect').textContent='预计时长 '+((t.end-t.trim)*100/speed.value).toFixed(2)+' 秒 · 速度和音高独立调整'
go.disabled=+speed.value===100&&+shift.value===0}
speed.oninput=shift.oninput=refresh;refresh()
const close=()=>{stop();ctrl?.abort();ctrl=null;modal.oncancel=null;modal.close()}
modal.oncancel=e=>{e.preventDefault();close()};$('stopShift').onclick=close
go.onclick=async()=>{
stop();ctrl=new AbortController();let signal=ctrl.signal
go.disabled=speed.disabled=shift.disabled=listen.disabled=write.disabled=true;bar.value=0;bar.hidden=false
try{
let result=await stretchAudio(t,+speed.value/100,+shift.value,p=>bar.value=p,signal)
if(signal.aborted)return
ready=result;listen.disabled=write.disabled=false;$('expect').textContent='已生成 '+ready.duration.toFixed(2)+' 秒 · 试听后可加入混音'
}catch(err){if(!signal.aborted)$('expect').textContent='处理失败 · '+err.message}
finally{if(!signal.aborted){bar.hidden=true;speed.disabled=shift.disabled=go.disabled=false}}}
listen.onclick=()=>{if(source){stop();return}E.context.resume();source=E.context.createBufferSource();source.buffer=ready;source.connect(E.context.destination);source.onended=()=>{source.disconnect();source=null;listen.textContent='试听结果'};source.start();listen.textContent='停止试听'}
write.onclick=()=>{
if(!ready)return
close();remember()
let tempo=+speed.value/100,newTrack=E.add(ready,t.name+' · '+speed.value+'% '+(+shift.value>0?'+':'')+shift.value+'st')
for(let k of ['volume','pan','low','mid','high','eq','compress','delay','reverb','solo','start','_fx'])if(t[k]!=null)newTrack[k]=structuredClone(t[k])
newTrack.fadeIn=(t.fadeIn||0)/tempo;newTrack.fadeOut=(t.fadeOut||0)/tempo
if(t.automation?.length){
let points=t.automation
function at(x){let j=points.findIndex(p=>p[0]>=x);if(j<=0)return points[j<0?points.length-1:0][1];let [x0,y0]=points[j-1],[x1,y1]=points[j];return y0+(y1-y0)*(x-x0)/(x1-x0)}
newTrack.automation=[[0,at(t.trim)],...points.filter(p=>p[0]>t.trim&&p[0]<t.end).map(([u,v])=>[(u-t.trim)/tempo,v]),[(t.end-t.trim)/tempo,at(t.end)]]}
t.solo=false;t.mute=true;ix=E.tracks.length-1;edit=false;region=null;update();E.seek(t.start);$('timeline').scrollTop=$('timeline').scrollHeight;tip('已加入新音轨','原轨静音保留，可撤销。')}
modal.showModal()}

function presets(){
const t=sel();if(!t)return
let opts={}
for(let [title,low,mid,high,compress,reverb,delay] of [
['清晰人声',-3,2,2.5,.58,.1,.06],['温暖钢琴',1.5,-1,-1.5,.21,.22,0],['低音聚焦',3,-1,-2,.63,0,0],['鼓组冲击',2,-2,3,.5,.04,0],['远景铺底',-3,-2,1,.18,.38,.2]]){
opts[title]=()=>{remember();Object.assign(t,{low,mid,high,compress,reverb,delay,_fx:null});update();tip(title,'保留原有音量与声像，可撤销')}}
menu('通道预设 · '+esc(t.name),'<p>应用均衡、压缩、混响与延迟。可继续调整每个参数。</p>',opts)}
$('masterFx').onclick=()=>{
menu('母带处理','<small>MASTER　/　DYNAMICS</small><p>压缩比 3∶1，降低阈值可让更多声音进入压缩。末端软限幅可抑制突出的峰值。</p><div class="line">压缩阈值 <output id="thValue"></output></div><input aria-label="压缩阈值" type="range" id="th" min="-36" max="0" step="1"><button id="mComp"></button><button id="lim"></button><button id="preview"></button>',{})
bind($('th'),E,'threshold',$('thValue'),v=>v+' dB')
function buttons(){for(let [id,key,text] of [['mComp','compressor','总线压缩'],['lim','limiter','软限幅']]){let b=$(id);b.textContent=text+(E[key]?'　开启':'　关闭');b.classList.toggle('on',E[key]);b.onclick=()=>{remember();E[key]=!E[key];E.update();render();changed();buttons()}}
$('preview').textContent=E.playing?'暂停':'播放试听';$('preview').onclick=()=>{$('play').click();buttons()}}
buttons()}
$('region').onclick=()=>{
let a=region?.[0]??Math.min(E.position,Math.max(0,E.duration-.3)),b=region?.[1]??Math.min(a+8,E.duration)
if(!E.duration)return tip('请先添加音轨')
menu('区间循环','<p>以秒为单位。点击波形可先定位起点。</p><label class="line">A　起点<input id="a" type="number" min="0" step=".01" value="'+a.toFixed(3)+'"></label><label class="line">B　终点<input id="b" type="number" step=".01" value="'+b.toFixed(3)+'"></label>',{'循环试听':()=>{let x=+$('a').value,y=+$('b').value;if(x<0||y-x<.2||y>E.duration+.001)return tip('区间无效','至少 0.2 秒，终点不可超出工程');region=[x,Math.min(y,E.duration)];loop=false;$('loop').classList.remove('on');E.seek(x);E.play();render();tip('循环试听',time(x)+' → '+time(y))},'关闭区间循环':()=>{region=null;render()}})}
function curve(ctx,t,pts,w,h){
if(!pts.length)return
const x=u=>(u-t.trim)/(t.end-t.trim)*w,y=g=>h-g*h/2
ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.beginPath();ctx.moveTo(Math.min(0,x(pts[0][0])),y(pts[0][1]))
for(let [u,g] of pts)ctx.lineTo(x(u),y(g));ctx.lineTo(Math.max(w,x(pts.at(-1)[0])),y(pts.at(-1)[1]));ctx.stroke()}
$('automate').onclick=()=>{
let t=sel();if(!t)return tip('请选择音轨')
let pts=structuredClone(t.automation||[]),idx=-1,drag=false
menu('音量曲线 · '+esc(t.name),'<small>+6 dB　/　顶部　　 0 dB　/　中线</small><p>点击添加控制点，拖动调整。底部为静音。</p><canvas id="env" width="800" height="380"></canvas><div class="line"><output id="point"></output><button id="delPoint" style="width:auto">删除选中</button></div><button id="clearEnv">清空曲线</button>',{'应用曲线':()=>{remember();t.automation=pts;update()}})
let c=$('env'),g=c.getContext('2d'),len=t.end-t.trim
function draw(){g.clearRect(0,0,800,380);g.fillStyle='#80caff38'
for(let j=0;j<=8;j++){g.fillRect(j*100,0,1,380);g.fillRect(0,j*47.5,800,j===4?3:1)}
let arr=t.buffer.getChannelData(0),rate=t.buffer.sampleRate
for(let i=0;i<800;i+=2){let mx=0;for(let j=0;j<30;j++)mx=Math.max(mx,Math.abs(arr[Math.floor((t.trim+(i+j/15)*len/800)*rate)]||0));g.fillRect(i,190-mx*180,2,mx*360)}
curve(g,t,pts.length?pts:[[t.trim,1]],800,380)
pts.forEach(([u,v],i)=>{g.beginPath();g.arc((u-t.trim)/len*800,380-190*v,12,0,Math.PI*2);g.fillStyle=i===idx?'#ffce7a':'#97ebff';g.fill()})
$('point').textContent=idx<0?pts.length+' 个点':(pts[idx][0]-t.trim).toFixed(2)+' s　'+gain(pts[idx][1]);$('delPoint').disabled=idx<0}
function change(e,first){let r=c.getBoundingClientRect(),x=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),u=t.trim+x*len,v=Math.max(0,Math.min(2,2-2*(e.clientY-r.top)/r.height));if(Math.abs(v-1)<.04)v=1
if(first){idx=pts.findIndex(p=>p[0]>=t.trim&&p[0]<=t.end&&Math.abs(p[0]-u)*r.width/len<14);if(idx<0){pts.push([u,v]);pts.sort((a,b)=>a[0]-b[0]);idx=pts.findIndex(p=>p[0]===u)}else{draw();return}}
if(idx>=0){pts[idx]=[Math.max(t.trim,(pts[idx-1]?.[0]??-1)+.00001,Math.min(u,(pts[idx+1]?.[0]??Infinity)-.00001)),v];draw()}}
c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);drag=true;change(e,true)};c.onpointermove=e=>{if(drag)change(e,false)};c.onlostpointercapture=()=>drag=false
$('delPoint').onclick=()=>{pts.splice(idx,1);idx=-1;draw()};$('clearEnv').onclick=()=>{pts=[];idx=-1;draw()};draw()}
$('record').onclick=()=>{was=false;E.pause();let at=E.position;openRecorder((buffer,title)=>{remember();E.add(buffer,title).start=at;ix=E.tracks.length-1;edit=false;bank=false;update();tip('录音已加入工程',time(at))})}
$('separate').onclick=()=>{
let t=sel();if(!t)return tip('请先导入歌曲')
let duration=t.end-t.trim
menu('音轨分离 · '+esc(t.name),'<p>AI 将估算人声、鼓、贝斯和其他伴奏。建议先试 5 秒。原轨会整条静音保留，只生成选定范围。一次可撤销。</p><label class="line">从片段第几秒开始<input id="from" type="number" step=".1" min="0" value="0"></label><label class="line">处理秒数<input id="len" type="number" min=".01" step=".1" value="'+Math.min(5,duration)+'"></label><button id="full">选择整个片段 · '+duration.toFixed(1)+' 秒</button><p>首次加载分轨模块约 37 MB，短片段也可能需要数分钟。快速分解只按声像或频率拆分，不会识别乐器。</p>',{'AI 四轨分离':()=>process('ai'),'快速分解 · 低中高频':()=>process('bands'),'快速分解 · 中置与侧声':()=>process('ms')})
$('full').onclick=()=>{$('from').value=0;$('len').value=duration}
async function process(mode){
let off=+$('from').value,d=Math.min(duration-off,+$('len').value)
if(off<0||d<=0)return tip('范围无效')
if(mode==='ms'&&t.buffer.numberOfChannels<2)return tip('中侧分解需要立体声音频')
was=false;E.pause()
let started=Date.now(),clockId=setInterval(()=>{if(!signal.aborted)$('pc').textContent=Math.round($('prog').value*100)+'%　/　已用 '+Math.floor((Date.now()-started)/1000)+' 秒'},1000);let ctrl=new AbortController(),signal=ctrl.signal
modal.innerHTML='<h2>正在分轨</h2><p>本机计算，请保持页面打开。</p><progress id="prog" max="1" value="0"></progress><small id="pc">准备音频</small><button id="cancel">取消</button>'
modal.showModal();modal.oncancel=e=>{e.preventDefault();ctrl.abort()};$('cancel').onclick=()=>{ctrl.abort();$('cancel').disabled=true;$('pc').textContent='正在取消'}
function progress(n){$('prog').value=n;$('pc').textContent=Math.round(n*100)+'%'}
try{
let rate=t.buffer.sampleRate,start=Math.round((off+t.trim)*rate),length=Math.min(t.buffer.length-start,Math.round(d*rate)),channels=Math.min(2,t.buffer.numberOfChannels)
let stems
if(mode==='ai')stems=await window.separate(t.buffer,progress,signal,{offset:t.trim+off,duration:d})
else{
let src=new AudioBuffer({sampleRate:rate,length,numberOfChannels:channels})
for(let i=0;i<channels;i++)src.copyToChannel(t.buffer.getChannelData(i).subarray(start,start+length),i)

let keys=mode==='ms'?['中置','侧声']:['低频','中频','高频']
stems=Object.fromEntries(keys.map(k=>[k,new AudioBuffer({sampleRate:rate,length,numberOfChannels:channels})]))
for(let ch=0;ch<channels;ch++){
let [low,mid,hi]=Object.values(stems).map(b=>b.getChannelData(ch)),a=src.getChannelData(ch),b=src.getChannelData(channels-ch-1),l=0,m=0,al=1-Math.exp(-2*Math.PI*180/rate),am=1-Math.exp(-2*Math.PI*4000/rate)
for(let i=0;i<length;i++){if(mode==='ms'){low[i]=(a[i]+b[i])/2;mid[i]=a[i]-low[i]}else{l+=al*(a[i]-l);m+=am*(a[i]-m);low[i]=l;mid[i]=m-l;hi[i]=a[i]-m}
if(!(i%262144)){progress((ch+i/length)/channels);await new Promise(r=>setTimeout(r,0));signal.throwIfAborted()}}}}
signal.throwIfAborted()
let names=document.documentElement.lang==='ja'?{vocals:'ボーカル',drums:'ドラム',bass:'ベース',other:'その他'}:{vocals:'人声',drums:'鼓组',bass:'贝斯',other:'其他伴奏'}
if(!Object.values(stems).length||!Object.values(stems).every(v=>v instanceof AudioBuffer))throw Error('没有得到有效音轨')
remember();let solo=t.solo;t.mute=true;t.solo=false;ix=E.tracks.length
for(let [key,buffer] of Object.entries(stems))Object.assign(E.add(buffer,(names[key]||key)+' · '+t.name),{start:t.start+off,solo,volume:t.volume})
bank=false;edit=false;region=null;update();E.seek(t.start+off);$('timeline').scrollTop=$('timeline').scrollHeight;tip('已生成 '+Object.keys(stems).length+' 条音轨','原轨已静音。可撤销，或用独奏逐轨检查。')
}catch(err){tip(signal.aborted?'分轨已取消':'分轨失败',signal.aborted?'原轨未修改':err.message)}finally{clearInterval(clockId);modal.oncancel=null;modal.close()}}
}

let previousFrame=-1;function frame(now=0){if(now-previousFrame<32){requestAnimationFrame(frame);return}previousFrame=now;let p=E.position;if(region&&(E.playing||was)&&region[0]<E.duration&&p>=Math.min(region[1],E.duration)){E.seek(region[0]);if(!E.playing)E.play()}if(loop&&was&&!E.playing&&p>=E.duration&&E.duration)E.play();was=E.playing
$('clock').textContent=time(p);let b=$('play');if(b.dataset.on!==String(was)){b.dataset.on=was;b.textContent=was?'Ⅱ':'▶';b.setAttribute('aria-label',was?'暂停':'播放')}
let r=$('lanes').querySelector('.head');if(r)$('needle').style.left=r.offsetWidth+($('lanes').offsetWidth-r.offsetWidth)*Math.min(1,p/span)+'px'
function meter(el,v){el.style.width=Math.min(100,Math.sqrt(v)*100)+'%';el.style.backgroundColor=v>=.99?'#ff785e':''}
const [L,R]=E.stereo?.()||[E.peak(),E.peak()];meter($('peak'),L);meter($('right'),R);if(bank)document.querySelectorAll('.rail i').forEach((el,i)=>el.style.height=Math.min(100,Math.sqrt(E.peak(E.tracks[i]))*100)+'%');else document.querySelectorAll('#lanes .track').forEach((r,i)=>meter(r._meter,E.peak(E.tracks[i])));requestAnimationFrame(frame)}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&/正在保存|保存中/.test($('state').textContent))save()})
$('batch').onclick=()=>{was=false;E.pause();window.batchScore()};window.mountMixLab({E,sel,remember,render,changed,tip,esc,gain,play:()=>$('play').click()});example();frame()
let initial=dirty
storeMix.load().then(s=>{if(s&&initial===dirty){apply(s);tip('已恢复本机工程',name)}}).catch(()=>{$('state').textContent='本机存储不可用，请导出备份'})
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
})()



