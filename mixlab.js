window.mountMixLab=({E,sel,remember,render,changed,tip,esc,gain,play})=>{
const lab=document.createElement('dialog')
lab.id='lab';document.body.append(lab)
const el=id=>lab.querySelector('#'+id),button=(id,fn)=>el(id).onclick=fn
let dispose=()=>{},run=0
function dismiss(){run++;dispose();dispose=()=>{};lab.close()}
lab.oncancel=e=>{e.preventDefault();dismiss()}
function show(title,kicker,body){
dispose();dispose=()=>{};run++
lab.innerHTML='<small>'+kicker+'</small><div class="line"><h2>'+esc(title)+'</h2><button class="closeLab" id="exitLab" aria-label="关闭">×</button></div>'+body
button('exitLab',dismiss)
if(!lab.open)lab.showModal()
lab.scrollTop=0
return run}
function commit(){E.update();render();changed()}
const bands=[60,150,400,1000,2500,6000,12000],labels=['60','150','400','1k','2.5k','6k','12k']
const flat=()=>bands.map(()=>0)
function equalizer(){
let t=sel()
if(!t)return tip('请先选择音轨')
if(t._fx)return tip('效果器已旁通','请在通道面板点击恢复效果后再调整。')
let original=(t.eq||flat()).slice(),candidate=original.slice(),compare=false
show('均衡 · '+t.name,'07 BAND EQ　/　MASTER FFT',
'<canvas class="spectrum" id="spectrum"></canvas><div class="line subline"><span>蓝色 · 主输出频谱</span><span style="color:#f1cc98">金色 · 本轨七段响应</span></div><div class="bandgrid">'+bands.map((f,i)=>'<label><output></output><input id="band'+i+'" aria-label="'+f+' Hz" type="range" min="-12" max="12" step=".5">'+labels[i]+'</label>').join('')+'</div><div class="actions"><button id="bass">低频增厚</button><button id="clarity">人声清晰</button><button id="soft">柔化高频</button><button id="flat">归零</button></div><div class="actions pin"><button id="eqPlay">试听</button><button id="isolate">独奏</button><button id="compare">对比原值</button><button id="eqDone" class="primary">完成</button></div>')
const canvas=el('spectrum'),g=canvas.getContext('2d'),ctx=E.context
const filters=bands.map(f=>{let b=ctx.createBiquadFilter();b.type='peaking';b.frequency.value=f;b.Q.value=1.16;return b})
const freq=Float32Array.from({length:300},(_,i)=>30*Math.pow(600,i/299)),mag=new Float32Array(300),phase=new Float32Array(300),response=new Float32Array(300)
function recalc(values){
response.fill(0)
filters.forEach((f,k)=>{f.gain.value=values[k];f.getFrequencyResponse(freq,mag,phase);for(let j=0;j<300;j++)response[j]+=20*Math.log10(Math.max(.00001,mag[j]))})
}
function controls(){
let v=compare?original:candidate
bands.forEach((_,i)=>{let e=el('band'+i);e.value=v[i];e.disabled=compare;e.style.setProperty('--p',(v[i]+12)/24*100+'%');e.previousSibling.textContent=(v[i]>0?'+':'')+v[i]})
el('compare').classList.toggle('on',compare);el('compare').textContent=compare?'回到调整':'对比原值'
el('isolate').classList.toggle('on',t.solo)
recalc(v)}
function monitor(){let actual=t.eq;t.eq=compare?original:candidate;E.update();t.eq=actual}
function change(v,rec=true){if(rec)remember();compare=false;candidate=v;t.eq=v.slice();controls();E.update();changed()}
bands.forEach((_,i)=>{let e=el('band'+i),start=true;e.oninput=()=>{let v=candidate.slice();v[i]=+e.value;change(v,start);start=false};e.onchange=()=>start=true})
button('flat',()=>change(flat()));button('soft',()=>change([0,0,.5,0,-1,-2.5,-3]));button('bass',()=>change([3,2,-1,0,0,0,0]));button('clarity',()=>change([-3,-1,-1.5,1,2,1,.5]))
button('compare',()=>{compare=!compare;monitor();controls()})
button('eqDone',dismiss)
button('eqPlay',()=>{play();monitor()})
button('isolate',()=>{remember();t.solo=!t.solo;monitor();controls();changed()})
controls()
let last=-100,raf
function paint(now){
raf=requestAnimationFrame(paint)
if(now-last<48)return
last=now
el('eqPlay').textContent=E.playing?'暂停':'试听'
let w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,2)
if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h)
const x=f=>Math.log(f/30)/Math.log(600)*w
g.font='10px monospace';g.fillStyle='#8fb7d4'
for(let i=0;i<7;i++){let a=x(bands[i]);g.fillStyle='#a2dbff20';g.fillRect(a,0,1,h);g.fillStyle='#84a9c6';g.fillText(labels[i],a-7,h-4)}
for(let i=1;i<=5;i++){g.fillStyle=i===3?'#badaff55':'#badaff20';g.fillRect(0,i*(h-12)/6,w,1)}
let bins=E.spectrum?.()
if(E.playing&&bins?.length){
let prev=0;g.beginPath();g.moveTo(0,h-12)
for(let i=0;i<300;i++){let k=Math.min(bins.length-1,Math.round(freq[i]*2*bins.length/E.sampleRate)),level=bins[k];for(let j=prev+1;j<k;j++)level=Math.max(level,bins[j]);prev=k
g.lineTo(w*i/299,(h-12)*Math.min(1,Math.max(0,-level/90)))}
g.lineTo(w,h-12);g.closePath();let grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#92e9ff');grad.addColorStop(1,'#367af332');g.fillStyle=grad;g.fill()}
g.beginPath();response.forEach((v,i)=>g.lineTo(w*i/299,(h-12)*(.5-Math.max(-18,Math.min(18,v))/36)));g.strokeStyle='#f6cc8a';g.lineWidth=2;g.stroke()
g.fillStyle='#d2e6fa';g.fillText('+12',3,12);g.fillText('−12',3,h-20)}
raf=requestAnimationFrame(paint)
dispose=()=>{cancelAnimationFrame(raf);E.update();render()}
}
document.getElementById('equalize').onclick=equalizer
const audible=()=>{const solo=E.tracks.some(t=>t.solo);return E.tracks.filter(t=>!t.mute&&(!solo||t.solo)&&t.volume>0)}
const fmt=v=>Number.isFinite(v)?v.toFixed(1):'−∞'
const db=v=>fmt(20*Math.log10(v))
function analysisHome(){
if(!audible().length)return tip('没有可听音轨','请检查静音、独奏和推子位置。')
show('自动混音','MIX ASSIST　/　LEVELS','<p>先平衡各轨，再调整整体响度。两步都可以单独使用，应用后可撤销。</p><button class="primary" id="measureStems">01　分析并平衡 '+audible().length+' 条可听音轨</button><p>测量剪辑范围内的原始音频，保留声像、自动化和效果器。静音与零音量轨不会参与。</p><button id="measureMaster">02　测量混音并调整母带</button><p>离线渲染整个工程，计入效果器、推子、压缩和限幅。长工程会占用更多内存。</p>')
button('measureStems',()=>measure(false));button('measureMaster',()=>measure(true))}
async function measure(master){
const ctrl=new AbortController(),signal=ctrl.signal
const id=show(master?'正在渲染混音':'正在测量原始音轨','LOUDNESS　/　LUFS','<progress id="calc"></progress><p id="calcLabel">本机处理，请保持页面打开。</p><button id="stopCalc">取消</button>')
dispose=()=>ctrl.abort();button('stopCalc',dismiss)
try{
let tracks=audible()
if(master){if(!E.master)throw Error('请先调高主输出音量');let buffer=await E.renderMix();if(signal.aborted)return;tracks=[{buffer,trim:0,end:buffer.duration,volume:1}];lab.querySelector('h2').textContent='测量混音响度'}
const result=await analyzeMix(tracks,v=>{if(id===run){el('calc').value=v;el('calcLabel').textContent=Math.round(v*100)+'%'}},signal)
if(id!==run)return
if(master)masterPanel(result[0]);else balancePanel(tracks,result)
}catch(e){if(id===run){dismiss();tip('分析未完成',e.message)}}}
function balancePanel(tracks,results){
let original=tracks.map(t=>t.volume),test=false,applied=false
show('分轨响度与推子','LUFS　/　SAMPLE PEAK　/　GAIN',
'<p>按响度分配音量，给叠加的峰值留出余量。表内峰值和建议推子以 dB 表示。</p><div class="result"><b>轨道</b><span>LUFS</span><span>峰值</span><span>推子</span></div><div class="results">'+tracks.map((t,i)=>'<div class="result"><b>'+esc(t.name)+'</b><span>'+fmt(results[i].lufs)+'</span><span>'+db(results[i].peak)+'</span><span>'+db(results[i].volume)+'</span></div>').join('')+'</div><div class="actions"><button id="hear">播放原值</button><button id="tryGain">试听建议</button></div><button class="primary" id="applyGain">应用建议推子</button><button id="again">返回分析</button>')
function preview(){tracks.forEach((t,i)=>t.volume=test?results[i].volume:original[i]);E.update();tracks.forEach((t,i)=>t.volume=original[i]);el('tryGain').classList.toggle('on',test);el('tryGain').textContent=test?'切回原值':'试听建议';el('hear').textContent=E.playing?'暂停':test?'播放建议':'播放原值'}
button('tryGain',()=>{if(!E.playing)play();test=!test;preview()});button('hear',()=>{play();preview()})
button('again',analysisHome);button('applyGain',()=>{remember();tracks.forEach((t,i)=>t.volume=results[i].volume);applied=true;commit();dismiss();tip('已应用建议推子','可以继续测量母带，或撤销本次调整。')})
dispose=()=>{if(!applied)E.update()};preview()}
function masterPanel(r){
show('母带响度','MASTER　/　POST FX','<div class="readings"><div><small>综合 LUFS</small><b>'+fmt(r.lufs)+'</b></div><div><small>采样峰值 dBFS</small><b>'+db(r.peak)+'</b></div></div><div class="line">目标响度<select id="target">'+[-12,-14,-16,-18,-20,-23].map(n=>'<option '+(n===-16?'selected':'')+' value="'+n+'">'+n+' LUFS</option>').join('')+'</select></div><p id="proposal"></p><div class="actions"><button id="hearMaster">试听建议</button><button id="pauseMaster">播放原值</button></div><button class="primary" id="applyMaster">应用主输出增益</button><button id="again">返回分析</button><p>以 −1 dBFS 采样峰值为上限估算。受限幅、最大推子及响度门限影响，应用后建议重新测量。</p>')
let v=E.master,listening=false;function audition(){let base=E.master;if(listening)E.master=v;E.update();E.master=base;el("hearMaster").textContent=listening?"切回原值":"试听建议";el("hearMaster").classList.toggle("on",listening);el("pauseMaster").textContent=E.playing?"暂停":listening?"播放建议":"播放原值"};dispose=()=>E.update();button("hearMaster",()=>{if(!E.playing)play();listening=!listening;audition()});button("pauseMaster",()=>{play();audition()})
function compute(){
if(!Number.isFinite(r.lufs)||!(r.peak>0)){el('proposal').textContent='有效声音不足，无法建议增益。';el('applyMaster').disabled=true;el('hearMaster').disabled=true;return}
v=Math.max(.01,Math.floor(Math.min(1.4,E.master*10**((+el('target').value-r.lufs)/20),E.master*10**(-1/20)/r.peak)*100)/100)
el('proposal').textContent='主输出 '+gain(E.master)+' → '+gain(v)+'，预计 '+fmt(r.lufs+20*Math.log10(v/E.master))+' LUFS。'}
el('target').onchange=()=>{compute();audition()};compute();audition()
button('again',analysisHome);button('applyMaster',()=>{remember();E.master=v;commit();dismiss();tip('已调整主输出',gain(v))})}
document.getElementById('balance').onclick=analysisHome
}
