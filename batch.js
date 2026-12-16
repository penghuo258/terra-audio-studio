(() => {
  'use strict';
  window.batchScore = function() {
    if(document.getElementById('batchScore')) return;
    let ja=false;
    try{ja=localStorage.terraJa==='1'}catch{}
    const tr=(zh,jp)=>ja?jp:zh;
    const all=engine.tracks,solo=all.some(t=>t.solo);
    const tracks=all.filter(t=>!t.mute && (!solo||t.solo) && t.volume>0 && t.buffer && t.end>t.trim);
    const d=document.createElement('dialog');d.id='batchScore';
    d.style.cssText='width:min(92vw,490px);max-height:88dvh;overflow:auto;background:#081829f7;color:#e8f5ff;border:1px solid #8ac4df77;padding:22px;border-radius:12px;line-height:1.65';
    d.innerHTML='<small>BASIC PITCH　/　MULTITRACK</small><h2></h2><p></p><section style="max-height:27dvh;overflow:auto"></section><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" style="width:20px;height:20px"></label><progress max="1" value="0" style="width:100%;accent-color:#99e4fc"></progress><div role="status"></div><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><button class="primary"></button><button></button><button></button></div>';
    const q=s=>d.querySelector(s),status=q('[role=status]'),bar=q('progress'),overwrite=q('input');
    const [run,save,close]=d.querySelectorAll('button');
    q('h2').textContent=tr('多轨 AI 扒谱','マルチトラック採譜');
    q('p').textContent=tr('按顺序识别可听音轨的剪辑范围。单乐器效果更好。MIDI 保留各轨起点。','再生対象の各クリップを順に解析します。単一楽器に適しています。MIDI は各トラックの開始位置を保持します。');
    q('label').append(tr('重新识别并替换已有音符','既存のノートも再解析して置換'));
    const rows=tracks.map(t=>{
      const r=document.createElement('div');r.style.cssText='overflow-wrap:anywhere;border-bottom:1px solid #74b6ce33;padding:6px 0';
      q('section').append(r);return r;
    });
    const show=(i,s)=>rows[i].textContent=(i+1)+'　'+tracks[i].name+'　·　'+s;
    const count=(t,i)=>show(i,t.score?.length?t.score.length+tr(' 音符',' 音'):tr('待识别','未解析'));
    const eligible=t=>overwrite.checked||!t.score?.length;
    let busy=false,stop=false;
    function refresh() {
      run.disabled=busy||!tracks.some(eligible);
      save.disabled=busy||!tracks.some(t=>t.score?.length);
      overwrite.disabled=busy;
      close.textContent=busy?tr('取消','中止'):tr('关闭','閉じる');
    }
    tracks.forEach(count);overwrite.onchange=refresh;
    if(!tracks.length)status.textContent=tr('请先导入音频并取消静音。','音声を読み込み、ミュートを解除してください。');
    run.textContent=tr('开始识别','解析開始');save.textContent=tr('导出多轨 MIDI','マルチ MIDI 保存');
    close.onclick=()=>{if(busy){stop=true;status.textContent=tr('正在取消…','中止中…')}else d.close()};
    d.oncancel=e=>{if(busy){e.preventDefault();close.click()}};
    d.onclose=()=>d.remove();
    run.onclick=async()=>{
      const jobs=tracks.map((t,i)=>({t,i})).filter(x=>eligible(x.t));
      const staged=[];
      busy=true;stop=false;refresh();bar.value=0;
      engine.pause();
      status.textContent=tr('正在载入本机模型…','モデルを読み込み中…');
      try{
        await window.loadNoteLib('pitch');
        for(let j=0;j<jobs.length&&!stop;j++){
          const {t,i}=jobs[j],len=t.end-t.trim;
          status.textContent=(j+1)+' / '+jobs.length+'　'+t.name;
          try{
            const ctx=new OfflineAudioContext(1,Math.ceil(len*22050),22050);
            const src=ctx.createBufferSource();src.buffer=t.buffer;src.connect(ctx.destination);src.start(0,t.trim,len);
            const b=await ctx.startRendering();
            if(stop)break;
            const notes=await window.terraPredict(b.getChannelData(0),p=>{
              if(stop)return false;
              bar.value=(j+p)/jobs.length;show(i,Math.round(p*100)+'%');return true;
            });
            if(stop)break;
            const good=notes.filter(n=>Number.isInteger(n.midi)&&n.midi>=0&&n.midi<128&&n.time>=0&&n.time<len&&n.duration>0&&Number.isFinite(n.velocity))
              .map(n=>({...n,duration:Math.min(n.duration,len-n.time)}));
            if(good.length){staged.push({t,notes:good});show(i,good.length+tr(' 音符',' 音'))}
            else show(i,tr('未检测到音符，保留原谱','ノートなし・変更なし'));
          }catch{show(i,tr('未完成，保留原谱','失敗・変更なし'))}
          bar.value=(j+1)/jobs.length;
          await new Promise(r=>setTimeout(r,0));
        }
        if(!stop){
          for(const {t,notes} of staged)t.score=notes;
          if(staged.length)window.dispatchEvent(new Event('scorechange'));
          status.textContent=tr('已更新 ','更新済み ')+staged.length+' / '+jobs.length+tr(' 轨',' トラック');
        }
      }catch{status.textContent=tr('模型载入失败，请重试。','モデルを読み込めません。')}
      finally{
        if(stop){bar.value=0;tracks.forEach(count);status.textContent=tr('已取消，原谱未改动。','中止しました。元のノートは変更されていません。')}
        busy=false;refresh();
      }
    };
    save.onclick=async()=>{
      try{
        await window.loadNoteLib('midi');
        const file=new window.TerraMidi();let channel=0;
        for(const t of tracks)if(t.score?.length){
          const part=file.addTrack();part.name=t.name;
          part.channel=channel<9?channel:channel+1;channel=(channel+1)%15;
          for(const n of t.score)part.addNote({midi:n.midi,velocity:n.velocity,duration:n.duration,time:n.time+(t.start||0)});
        }
        const a=document.createElement('a');a.download='Terra-Multitrack.mid';
        a.href=URL.createObjectURL(new Blob([file.toArray()],{type:'audio/midi'}));
        d.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      }catch{status.textContent=tr('MIDI 导出失败','MIDI 保存失敗')}
    };
    refresh();document.body.append(d);d.showModal();
  };
})();
