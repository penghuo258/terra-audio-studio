(() => {
 const libs = {}, load = file => libs[file] ||= new Promise((ok,fail)=>{
   const s=document.createElement('script');s.src=file+'.js';s.onload=ok;s.onerror=()=>{delete libs[file];fail(Error(file))}; document.head.append(s)
 })
 window.loadNoteLib=load;
 const draft={},clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
 let ctx
 window.openNotes = track => {
   const host=document.createElement('dialog')
   host.id='scoreDialog'
   host.style.cssText='margin:0;position:fixed;inset:0;max-width:none;max-height:none;width:100%;height:100dvh;box-sizing:border-box;border:0;background:linear-gradient(135deg,#132a40f9,#050c15fc);padding:0;color:#ebf6ff;overflow:hidden'
   document.body.append(host)

   const section=document.createElement('section')
   host.append(section)
   const ui=section.attachShadow({mode:'open'})
   ui.innerHTML=`<style>
   *{box-sizing:border-box}
   main{height:100dvh;display:flex;flex-direction:column;gap:8px;padding:max(10px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));font:14px system-ui;color:#e8f6ff}
   nav,header{display:flex;align-items:center;gap:6px;overflow:auto;flex:none;scrollbar-width:thin}
   strong{font:700 20px system-ui,sans-serif;letter-spacing:.1em;flex:none}
   span{margin-right:auto;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;color:#94bdd4}
   button,select{border:1px solid #b6d9f44a;font:600 14px system-ui;height:42px;padding:0 12px;flex:none;background:#bddcff0c;color:inherit;cursor:pointer;touch-action:manipulation}
   button:active{background:#498abd77}button:disabled{opacity:.4;cursor:default}option{background:#102135}
   .lit{background:#cceaff;color:#0c2131}
   canvas{min-height:40px;height:0;flex:1;width:100%;touch-action:none;border:1px solid #9bbdd74d;cursor:crosshair}
   aside{color:#bfdcee;font:400 15px/1.5 system-ui,sans-serif;letter-spacing:.045em}
   output{font:12px monospace;white-space:nowrap;color:#c7e8fe;min-width:72px}
   label{display:flex;align-items:center;gap:5px;white-space:nowrap}input{width:90px;accent-color:#a5dcff}
   @media(max-width:660px){button,select{padding:0 9px;font-size:13px}nav{flex-wrap:wrap}main{gap:6px}}
   @media(max-height:500px){button,select{height:34px}aside{font-size:12px}main{gap:4px;padding-block:4px}nav{flex-wrap:nowrap}header strong{font-size:15px}}
   </style>
   <main><header><strong>◇ 音符编辑</strong><span></span><button id="back">返回</button></header>
   <nav><button id="detect" class="lit">AI 扒谱</button><button id="read">导入 MIDI</button><button id="write">导出 MIDI</button><button class="lit" id="mix">加入混音</button>
   <input type="file" accept=".midi,.mid,audio/midi" hidden>
   <select aria-label="合成音色"><option value="ep">电钢琴</option><option value="bass">贝斯</option><option value="bell">钟琴</option><option value="pad">柔和铺底</option></select>
   <button id="play">▶ 试听</button><button id="home">归零</button><output></output></nav>
   <canvas aria-label="钢琴卷帘"></canvas>
   <nav><button id="less">−</button><button id="more">＋</button><button id="undo">撤销</button><button id="del">删除</button><button id="short">缩短</button><button id="long">延长</button>
   <label>力度 <input type="range" min="1" max="100" value="70"></label><button id="clear">清空</button>
   <select id="step" aria-label="时间网格"><option value=".125">125 ms</option><option value=".25">250 ms</option><option value=".05">50 ms</option><option value=".01">10 ms</option></select></nav>
   <aside role="status"></aside></main>`
   const $=q=>ui.querySelector(q), on=(id,fn)=>$('#'+id).onclick=fn
   const cv=$('canvas'),g=cv.getContext('2d'), name=track?.name||'手写旋律',store=track||draft
   $('span').textContent=name
   let notes=structuredClone(Array.isArray(store.score)?store.score.filter(n=>n&&Number.isInteger(n.midi)&&n.midi>=0&&n.midi<128&&Number.isFinite(n.time)&&n.time>=0&&Number.isFinite(n.duration)&&n.duration>=0&&Number.isFinite(n.velocity)&&n.velocity>=0&&n.velocity<=1):[]),sel=null,px=138,y=0,x=0,cur=0,W,H,row=28,drag,history=[],busy=false,player,job=0
   const help='轻触空格写音符，拖空白平移，拖音符右端改时长。点标尺定位。'
   function tip(msg=help){$('aside').textContent=msg}
   const key=m=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][m%12]+(Math.floor(m/12)-1)
   const duration=()=>notes.reduce((s,n)=>Math.max(s,n.time+n.duration),0)
   function paint(){
     const d=Math.min(devicePixelRatio,2)
     W=cv.clientWidth;H=cv.clientHeight
     if(cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)){cv.width=Math.round(W*d);cv.height=Math.round(H*d);g.scale(d,d)}
     y=clamp(y,0,Math.max(0,128*row-H+28));x=clamp(x,0,(Math.max(duration(),cur)+600)*px)
     function rect(a,b,w,h,c){g.fillStyle=c;g.fillRect(a,b,w,h)}
     function label(t,a,b,c='#afcede'){g.fillStyle=c;g.font='12px monospace';g.fillText(t,a,b)}
     rect(0,0,W,H,'#091525')
     g.save();g.beginPath();g.rect(0,28,W,H);g.clip()
     for(let i=Math.floor(y/row);i<128&&i*row-y<H;i++){
       const m=127-i,t=28+i*row-y,black=[1,3,6,8,10].includes(m%12)
       rect(0,t,W,row-1,black?'#0e1a2a':'#14273a');rect(0,t,46,row-1,black?'#0b131d':'#b1c8d9')
       label(key(m),7,t+18,black?'#accade':'#0a1e34')
     }
     g.restore();g.save();g.beginPath();g.rect(46,0,W,H);g.clip()
     let step=px<70?2:1
     for(let i=Math.floor(x/px/step)*step;i*px-x<W;i+=step){
       let left=46+i*px-x
       label(i+'s',left+4,18);rect(left,27,1,H,'#6593b955')
       for(let j=1;j<4;j++)rect(left+step*px*j/4,27,1,H,'#6593b921')
     }
     g.beginPath();g.rect(46,28,W,H);g.clip()
     for(const n of notes){
       const l=46+n.time*px-x,t=31+(127-n.midi)*row-y,w=Math.max(6,n.duration*px)
       if(l>W||l+w<46||t>H||t<5)continue
       rect(l,t,w,row-6,n===sel?'#ffdda3':`rgba(154,220,255,${.4+n.velocity*.6})`)
       if(w>38)label(key(n.midi),l+4,t+15,'#102639')
       if(w>18)rect(l+w-5,t+4,2,row-14,'#24486988')
     }
     g.restore();if(cur*px>=x)rect(46+cur*px-x,0,1.5,H,'#ffe7aa')
     $('output').textContent=cur.toFixed(1)+'s / '+notes.length+' 音'
     for(const id of ['short','long','del'])$('#'+id).disabled=!sel||busy
     for(const id of ['write','mix','play','clear'])$('#'+id).disabled=!notes.length||busy
     $('#read').disabled=busy;$('#detect').disabled=!track?.buffer;$('#undo').disabled=!history.length||busy
     $('label input').disabled=!sel||busy
     if(sel)$('label input').value=Math.round(sel.velocity*100)
   }
   function center(){
     const first=notes.reduce((a,b)=>!a||a.time>b.time?b:a,null)
     y=(127-(first?.midi??63))*row-H/2+28;x=Math.max(0,(first?.time||0)*px-32);paint()
   }
   function stop(){if(player){player.stop();player=null}$('#play').textContent='▶ 试听'}
   function remember(){stop();history.push(structuredClone(notes));while(history.length>Math.min(28,Math.max(1,30000/Math.max(1,notes.length))))history.shift()}
   const snap=t=>Math.max(0,Math.round(t/$('#step').value)*$('#step').value)
   function synth(ns,origin=0){
     const sr=32000,end=ns.reduce((s,n)=>Math.max(s,n.time+n.duration),0)-origin
     if(end>1200)throw Error('too long')
     const buf=new AudioBuffer({length:Math.ceil((Math.max(.01,end)+.2)*sr),sampleRate:sr}), a=buf.getChannelData(0)
     const tone=$('select').value
     for(const n of ns){
       const base=2*Math.PI*440*2**((n.midi-69)/12),at=Math.round((n.time-origin)*sr)
       for(let j=Math.max(0,-at);j<(n.duration+.16)*sr&&at+j<a.length;j++){
         const t=j/sr,b=t*base
         let v=tone==='bell'?Math.exp(-2.2*t)*(Math.sin(b)+.42*Math.sin(2.72*b)):tone==='bass'?Math.sin(b)+.35*Math.sin(2*b)+.16*Math.sin(3*b):tone==='pad'?(.5*Math.sin(.996*b)+.5*Math.sin(b))*Math.min(1,t*8):Math.exp(-1.4*t)*(Math.sin(b)+.3*Math.sin(2*b)*Math.exp(-3*t))
         a[j+at]+=v*.22*n.velocity*Math.min(1,t*160,(n.duration+.16-t)/.16)
       }
     }
     return buf
   }
   function audio(){ctx ||= new AudioContext();ctx.resume();return ctx}
   function listen(n){
     const s=audio().createBufferSource();s.buffer=synth([{...n,time:0,duration:Math.min(.5,n.duration)}]);s.connect(ctx.destination);s.start()
   }
   cv.onpointerdown=e=>{
     if(busy||drag)return
     stop();const a=e.offsetX,b=e.offsetY
     if(b<28){cur=Math.max(0,(x+a-46)/px);return paint()}
     const m=127-Math.floor((b+y-28)/row)
     if(a<46)return listen({midi:m,velocity:.7,duration:.35})
     sel=notes.findLast(n=>n.midi===m&&a>=46+n.time*px-x&&a<=46+n.time*px-x+Math.max(7,n.duration*px))||null
     drag={a,b,x,y,m,id:e.pointerId,old:{...sel},resize:sel&&a>46+sel.time*px-x+sel.duration*px-Math.min(16,sel.duration*px*.35)}
     cv.setPointerCapture(e.pointerId);paint()
   }
   cv.onpointermove=e=>{
     if(drag?.id!==e.pointerId)return
     const dx=e.offsetX-drag.a,dy=e.offsetY-drag.b
     if(!drag.moved&&Math.abs(dx)+Math.abs(dy)<5)return
     if(!drag.moved&&sel)remember()
     drag.moved=true
     if(!sel){x=drag.x-dx;y=drag.y-dy}
     else if(drag.resize)sel.duration=Math.max(+$('#step').value,snap(drag.old.duration+dx/px))
     else {sel.time=snap(drag.old.time+dx/px);sel.midi=clamp(drag.m+Math.round(-dy/row),0,127)}
     paint()
   }
   cv.onpointerup=e=>{
     if(drag?.id!==e.pointerId)return
     if(!sel&&!drag.moved){remember();sel={time:snap((x+drag.a-46)/px),duration:.5,midi:drag.m,velocity:.7};notes.push(sel)}
     drag=null;if(sel){listen(sel);tip(key(sel.midi)+'  ·  '+sel.time.toFixed(2)+' s  ·  时长 '+sel.duration.toFixed(2)+' s')}paint()
   }
   cv.onpointercancel=()=>drag=null
   cv.onwheel=e=>{e.preventDefault();y+=e.shiftKey?0:e.deltaY;x+=e.deltaX+(e.shiftKey?e.deltaY:0);paint()}
   for(const [id,f] of [['less',.67],['more',1.5]])on(id,()=>{let old=px;px=clamp(px*f,24,650);x=x/old*px;paint()})
   on('home',()=>{stop();x=cur=0;paint()})
   on('undo',()=>{stop();notes=history.pop();sel=null;tip();paint()})
   on('clear',()=>{remember();notes=[];sel=null;cur=x=0;tip();paint()})
   on('del',()=>{remember();notes.splice(notes.indexOf(sel),1);sel=null;tip();paint()})
   for(const [id,f] of [['short',-1],['long',1]])on(id,()=>{remember();sel.duration=Math.max(.03,sel.duration+f*$('#step').value);tip('时长 '+sel.duration.toFixed(2)+' s');paint()})
   $('label input').oninput=e=>{remember();sel.velocity=e.target.value/100;paint()}
   on('play',()=>{
     if(player)return stop()
     if(cur>=duration()){cur=x=0}
     try{
       const s=audio().createBufferSource();s.buffer=synth(notes,cur);s.connect(ctx.destination);s.start()
       player=s;$('#play').textContent='暂停'
       const beg=ctx.currentTime-cur
       function tick(){if(player!==s)return;cur=ctx.currentTime-beg;if(cur*px-x>W-50||cur*px<x)x=Math.max(0,cur*px-12);paint();requestAnimationFrame(tick)}
       s.onended=()=>{if(player===s){stop();cur=x=0;paint()}};tick()
     }catch{tip('试听失败，请缩短乐段后重试。')}
   })
   function replace(ns){
     if(!ns.length)return tip('未找到音符。可改用单乐器片段，或手动输入。')
     remember();notes=ns;sel=null;cur=0;center();tip('共 '+ns.length+' 个音符 · 可撤销本次替换。')
   }
   on('read',()=>$('input[type=file]').click())
   $('input[type=file]').onchange=async e=>{
     const file=e.target.files[0];if(!file)return
     e.target.value=''
     try{await load('midi');const mid=new TerraMidi(await file.arrayBuffer());replace(mid.tracks.flatMap(t=>t.notes.map(({time,midi,duration,velocity})=>({time,midi,duration,velocity}))));tip('MIDI 已合并为单轨音符，原文件保留。')}catch{tip('无法读取，请选择有效的 MIDI 文件。')}
   }
   on('write',async ()=>{
     try{await load('midi');const m=new TerraMidi(),t=m.addTrack();for(const n of notes)t.addNote(n)
       const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([m.toArray()],{type:'audio/midi'}));a.download=name+'.mid';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
     }catch{tip('导出失败，请检查 MIDI 模块。')}
   })
   const idle=()=>{busy=false;$('#detect').textContent='AI 扒谱';paint()}
   on('detect',async ()=>{
     const id=++job;if(busy){idle();return tip('已取消')}
     stop();busy=true;$('#detect').textContent='取消';paint()
     tip('正在本机加载 Basic Pitch…')
     try{
       await load('pitch');if(job!==id)return
       const off=track.trim||0,len=(track.end||track.buffer.duration)-off
       const oc=new OfflineAudioContext(1,Math.ceil(len*22050),22050),src=oc.createBufferSource()
       src.buffer=track.buffer;src.connect(oc.destination);src.start(0,off,len)
       const buf=await oc.startRendering()
       if(id!==job)return;const ns=await terraPredict(buf.getChannelData(0),p=>{if(job!==id)return false;tip('Basic Pitch · '+Math.round(p*100)+'% · 保持页面打开');return true})
       if(job===id)replace(ns)
     }catch(e){if(job===id)tip('本机识别失败，请缩短片段或导入 MIDI。');console.warn(e)}
     finally{if(job===id)idle()}
   })
   function close(){
     job++;stop();observer.disconnect();store.score=notes;host.close();host.remove();if(track)window.dispatchEvent(new Event("scorechange"))
   }
   on('mix',async()=>{try{stop();await window.commitNotes(synth(notes),name+' · '+$('select').selectedOptions[0].textContent,structuredClone(notes));close()}catch{tip('写入失败，请缩短片段或导出 MIDI。')}})
   on('back',close);host.oncancel=e=>{e.preventDefault();close()};host.onkeydown=e=>e.stopPropagation()
   const observer=new ResizeObserver(()=>{y+=(H-cv.clientHeight)/2;paint()});observer.observe(cv)
   tip(track?.buffer?'单乐器扒谱效果更好。'+help:help);window.translateRoot?.(ui);host.showModal();paint();center()
 }
})()
