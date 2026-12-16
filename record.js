/* Local, user-initiated microphone capture. The monitor is a meter only. */
(() => {
  window.openRecorder = function openRecorder(onCommit) {
    if (document.getElementById('recordDialog')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'recordDialog';
    dialog.setAttribute('aria-label', '录制音轨');
    dialog.style.cssText = 'padding:0;width:min(95vw,460px);max-width:95vw;max-height:95dvh;background:linear-gradient(135deg,#142f4c,#07111f);border:1px solid #a9d9ff88;overflow:auto';
    const section = document.createElement('section');
    dialog.append(section);
    const ui = section.attachShadow({mode:'open'});
    ui.innerHTML = `<style>
      *{box-sizing:border-box}
      main{padding:22px;font:14px system-ui,sans-serif;color:#ebf6ff}
      header,footer,nav{display:flex;align-items:center;gap:10px}
      header{justify-content:space-between}
      h2{font:italic 800 21px system-ui;letter-spacing:.06em;margin:0}
      small{display:block;color:#b6d8f1;letter-spacing:.13em;font:11px monospace;margin:0 0 5px}
      button{flex:1;min-height:44px;border:1px solid #a9d9ff70;background:#132b43;color:inherit;cursor:pointer;font:bold 14px system-ui;touch-action:manipulation;padding:4px 6px}
      button:disabled{opacity:.42;cursor:default}button:active:not(:disabled){filter:brightness(1.25)}
      #cancel{flex:none;padding-inline:14px;background:#091a2c77}
      #capture{color:#ffd0c8;border-color:#ff9a8b88}
      #capture.live{background:#8c3932;color:white}
      #insert{background:#bce9ff;color:#0a1b2d}
      article{margin:20px 0 12px;padding:14px 16px;border:1px solid #a6d5ef40;background:#06111e99}
      strong{display:block;font:700 32px Consolas,monospace;letter-spacing:.08em}
      .level{background:#193045;height:8px;margin-top:14px;overflow:hidden}
      i{display:block;background:#85d5ff;width:0;height:100%}
      p{margin:10px 0 18px;line-height:1.6;min-height:3.2em;color:#c8deef}
      footer{margin-top:14px;font:12px system-ui;color:#a4c0d7}
      @media(max-height:480px){main{padding:12px}article{margin:9px 0;padding:8px}strong{font-size:25px}p{margin:5px 0;min-height:0}footer{margin-top:8px}}
    </style>
    <main><header><div><small>TERMINAL EARTH　/　REC</small><h2>◇ 录制音轨</h2></div><button id="cancel">取消</button></header>
    <article><small id="source">MIC　/　麦克风</small><strong>00:00.0</strong><div class="level"><i></i></div></article>
    <p aria-live="polite"></p>
    <nav><button id="capture">● 录音</button><button id="listen">试听</button><button id="insert">加入混音</button></nav>
    <footer>音频仅在本机处理。录音时请保持页面打开。</footer></main>`;
    const q = s => ui.querySelector(s);
    const button = q('#capture'), preview=q('#listen'), insert=q('#insert'), cancel=q('#cancel');
    const notice = message => {q('p').textContent=message};
    const elapsed = seconds => {
      const pad=x=>String(Math.floor(x)).padStart(2,'0');
      q('strong').textContent=pad(seconds/60)+':'+pad(seconds%60)+'.'+Math.floor(seconds*10%10);
    };
    let context, stream, recorder, input, meter, source, samples, frame, buffer;
    let state='idle', closed=false;
    const stopStream = s => s?.getTracks().forEach(track=>track.stop());
    function release(){
      cancelAnimationFrame(frame);
      if(recorder && recorder.state!=='inactive') {
        try{recorder.stop()}catch{}
      }
      stopStream(stream);stream=null;
      input?.disconnect();meter?.disconnect();input=meter=null;
      if(source){source.onended=null;source.stop();source.disconnect();source=null}
      q('i').style.width='0';
    }
    function close(){
      if(closed)return;
      closed=true;release();buffer=null;
      window.removeEventListener('pagehide',close);
      dialog.close();dialog.remove();
    }
    function setState(mode, message){
      state=mode;
      const idle=mode==='idle',recording=mode==='recording',playing=mode==='playing';
      button.disabled=!(idle||recording);
      button.classList.toggle('live',recording);
      button.textContent=recording?'■ 停止':buffer?'● 重录':'● 录音';
      preview.disabled=!buffer||!(idle||playing);
      preview.textContent=playing?'停止试听':'试听';
      insert.disabled=!buffer||!idle;
      cancel.disabled=mode==='saving';
      q('#source').textContent=playing?'PLAY　/　试听':recording?'REC　/　录制中':buffer?'TAKE　/　录音片段':'MIC　/　麦克风';
      notice(message);
      if(idle)elapsed(buffer?.duration||0);
    }
    function tick(start){
      if(closed)return;
      elapsed((performance.now()-start)/1000);
      if(meter){
        meter.getFloatTimeDomainData(samples);
        let peak=0;
        for(const v of samples)peak=Math.max(peak,Math.abs(v));
        const bar=q('i');
        bar.style.width=Math.min(100,Math.sqrt(peak)*100)+'%';
        bar.style.background=peak>.98?'#ff8c77':'#85d5ff';
      }
      frame=requestAnimationFrame(()=>tick(start));
    }
    function monitor(node){
      meter=context.createAnalyser();meter.fftSize=1024;
      samples=new Float32Array(meter.fftSize);
      node.connect(meter);
      tick(performance.now());
    }
    function finish(){
      setState('decoding','正在处理录音…');
      release();
    }
    async function record(){
      if(state==='recording'){finish();return}
      if(state!=='idle')return;
      setState('request','等待麦克风授权…');
      try{
        context ||= window.engine.context;
        context.resume().catch(()=>{});
        const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
        if(closed){stopStream(s);return}
        stream=s;
        const chunks=[];
        const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(m=>MediaRecorder.isTypeSupported(m));
        recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{});
        const current=recorder;
        let failed=false;
        current.ondataavailable=e=>{if(!closed&&e.data.size)chunks.push(e.data)};
        current.onerror=()=>{failed=true;release();if(!closed)setState('idle','录音中断，请检查麦克风后重试。')};
        current.onstop=async()=>{
          if(closed||failed||current!==recorder)return;
          finish();
          try{
            const blob=new Blob(chunks,{type:current.mimeType});
            const audio=await context.decodeAudioData(await blob.arrayBuffer());
            if(closed)return;
            buffer=audio;
            setState('idle','录音已完成。可以试听、重录或加入混音。');
          }catch{
            if(!closed)setState('idle','无法解码录音，请录制稍长的片段或更换浏览器。');
          }
        };
        input=context.createMediaStreamSource(stream);
        monitor(input);
        current.start(1000);
        setState('recording','正在录制，完成后点「停止」。重录成功后将替换上次片段。');
      }catch(e){
        release();
        if(!closed)setState('idle',e.name==='NotAllowedError'?'麦克风权限未开启。请在网站设置中允许使用后重试。':e.name==='NotFoundError'?'未找到麦克风。请连接麦克风后重试。':'无法开始录音，请检查麦克风占用和浏览器设置。');
      }
    }
    button.onclick=record;
    preview.onclick=async()=>{
      if(state==='playing'){release();setState('idle','试听已停止。');return}
      if(state!=='idle'||!buffer)return;
      setState('starting','准备试听…');
      try{
        await context.resume();
        if(closed)return;
        source=context.createBufferSource();source.buffer=buffer;
        source.connect(context.destination);
        source.onended=()=>{release();setState('idle','试听结束。')};
        monitor(source);source.start();
        setState('playing','正在试听当前录音。');
      }catch{release();if(!closed)setState('idle','无法试听，请检查音频输出。')}
    };
    insert.onclick=async()=>{
      if(!buffer||state!=='idle')return;
      setState('saving','正在加入混音…');
      try{await onCommit(buffer,'麦克风 '+new Date().toTimeString().slice(0,8).replaceAll(':','-'));close()}
      catch{if(!closed)setState('idle','未能加入混音，请检查可用内存后重试。')}
    };
    cancel.onclick=close;
    dialog.oncancel=e=>{e.preventDefault();if(state!=='saving')close()};
    dialog.onclose=close;
    window.addEventListener('pagehide',close);
    setState('idle','点「录音」后才会申请麦克风权限。停止后可试听。');
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
      button.disabled=true;
      notice('当前环境不支持录音，请通过 HTTPS 或 localhost 在新版浏览器中打开。');
    }
    document.body.append(dialog);dialog.showModal();
  };
})();
