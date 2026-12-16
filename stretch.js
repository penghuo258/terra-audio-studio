/* Time/pitch editing. Match overlapping source grains in source time, then
   resample the continuous grain stream. All channels share the same splice. */
(() => {
  'use strict';
  async function processAudio({input,rate,tempo,pitch},notify,check) {
    const n=input[0].length;
    const count=Math.max(1,Math.round(n/tempo));
    const output=input.map(()=>new Float32Array(count));
    const hop=Math.max(1,Math.min(Math.round(rate*.028),Math.floor(n/4)));
    const search=Math.min(Math.round(rate*.013),Math.floor(hop*.49));
    const rise=Float32Array.from({length:hop},(_,i)=>.5-.5*Math.cos(Math.PI*i/hop));
    const stride=Math.max(1,Math.round(rate/11025));
    const probe=Math.max(1,Math.round(hop/96));
    const ratio=tempo/pitch;
    const total=Math.max(1,Math.ceil(count*pitch));
    const radius=10, taps=2*radius, phases=512;
    const kernels=new Float32Array(taps*phases);
    if(pitch!==1) {
      const cutoff=Math.min(1,1/pitch);
      for(let p=0;p<phases;p++) {
        let norm=0;
        for(let i=0;i<taps;i++) {
          const x=i-radius+1-p/phases;
          const sinc=x===0?cutoff:Math.sin(Math.PI*cutoff*x)/(Math.PI*x);
          const w=.5+.5*Math.cos(Math.PI*x/radius);
          norm+=kernels[p*taps+i]=w*sinc;
        }
        for(let i=0;i<taps;i++) kernels[p*taps+i]/=norm;
      }
    }
    // A short rolling history suffices for sinc interpolation across grain boundaries.
    const history=input.map(()=>new Float32Array(hop+2*taps));
    function bestPosition(tail,goal) {
      if(!search || tail+hop>n) return goal;
      let wave=input[0],energy=0;
      for(const a of input) {
        let e=0;
        for(let i=0;i<hop;i+=probe) e+=a[tail+i]**2;
        if(e>energy) {energy=e;wave=a;}
      }
      if(energy<1e-12) return goal;
      const lo=Math.max(0,goal-search),hi=Math.min(n-hop,goal+search);
      let best=goal,score=-Infinity;
      function match(k,step) {
        let cross=0,sq=0;
        for(let j=0;j<hop;j+=step) {
          const a=wave[tail+j],b=wave[k+j];
          cross+=a*b;sq+=a*a+b*b;
        }
        const value=2*cross/(sq+1e-16)-.055*((k-goal)/search)**2;
        if(value>score) {score=value;best=k;}
      }
      match(goal,probe);
      for(let k=lo;k<=hi;k+=stride) match(k,probe);
      const center=best;
      score=-Infinity;
      for(let k=Math.max(lo,center-stride);k<=Math.min(hi,center+stride);k++) match(k,Math.max(1,stride>>1));
      return best;
    }
    let tail=0,outAt=0,last=performance.now();
    for(let start=0;start<total;start+=hop) {
      const size=Math.min(hop,total-start);
      const goal=Math.min(n-size,Math.round(start*ratio));
      const pos=start===0 || Math.abs(ratio-1)<1e-10?goal:bestPosition(tail,Math.min(goal,n-hop));
      const final=start+size===total;
      const stop=final?count:Math.min(count,Math.max(0,Math.ceil((start+size-radius)/pitch)));
      for(let ch=0;ch<input.length;ch++) {
        const a=input[ch],y=output[ch],buf=history[ch];
        if(start) buf.copyWithin(0,hop,hop+taps);
        else buf.fill(a[0],0,taps);
        for(let i=0;i<size;i++) {
          const v=a[Math.min(n-1,pos+i)];
          const old=tail+i<n?a[tail+i]:v;
          buf[taps+i]=start?old+(v-old)*rise[i]:v;
        }
        if(pitch===1) y.set(buf.subarray(taps,taps+size),start);
        else {
          if(final) buf.fill(buf[taps+size-1],taps+size);
          for(let j=outAt;j<stop;j++) {
            const at=j*pitch,base=Math.floor(at);
            const kernel=Math.floor((at-base)*phases)*taps;
            const index=taps+base-start-radius+1;
            let v=0;
            for(let k=0;k<taps;k++) v+=buf[index+k]*kernels[kernel+k];
            y[j]=v;
          }
        }
      }
      tail=pos+hop;outAt=stop;
      if(performance.now()-last>(check?14:65)) {
        notify((start+size)/total);
        if(check) {await new Promise(done=>setTimeout(done,0));check();}
        last=performance.now();
      }
    }
    return output;
  }
  function thread() {
    self.onmessage=async ({data})=>{
      try {
        const output=await processAudio(data,p=>self.postMessage({p}));
        self.postMessage({output},output.map(a=>a.buffer));
      } catch(e) { self.postMessage({error:e.message}); }
    };
  }
  window.stretchAudio=async (track,tempoRatio,semitones,progress=()=>{},signal)=>{
    const aborted=()=>new DOMException('操作已取消','AbortError');
    function check(){if(signal?.aborted) throw aborted();}
    check();
    if(!Number.isFinite(tempoRatio)||tempoRatio<.65||tempoRatio>1.5||!Number.isFinite(semitones)||Math.abs(semitones)>6)
      throw new RangeError('速度范围 65% 至 150%，移调范围 ±6 半音');
    const b=track.buffer,rate=b.sampleRate;
    const from=Math.max(0,Math.round((track.trim??0)*rate));
    const to=Math.min(b.length,Math.round((track.end??b.duration)*rate));
    if(!(to>from)) throw new RangeError('音频片段为空');
    progress(0);check();
    const input=Array.from({length:b.numberOfChannels},(_,ch)=>{
      const a=new Float32Array(to-from);
      b.copyFromChannel(a,ch,from);
      return a;
    });
    const job={input,rate,tempo:tempoRatio,pitch:2**(semitones/12)};
    let worker,url,output;
    try {
      url=URL.createObjectURL(new Blob([processAudio.toString(),'\n(',thread.toString(),')()'],{type:'text/javascript'}));
      worker=new Worker(url);
    } catch {} finally {if(url) URL.revokeObjectURL(url);}
    if(!worker) output=await processAudio(job,progress,check);
    else {
      let cancel;
      try {
        output=await new Promise((resolve,reject)=>{
          cancel=()=>reject(aborted());
          signal?.addEventListener('abort',cancel,{once:true});
          worker.onmessage=({data})=>{
            if(data.error) reject(new Error(data.error));
            else if(data.output) resolve(data.output);
            else try {progress(data.p);} catch(e){reject(e);}
          };
          worker.onerror=event=>reject(new Error(event.message||'变速工作线程无法运行'));
          worker.postMessage(job,input.map(a=>a.buffer));
        });
      } finally {worker.terminate();signal?.removeEventListener('abort',cancel);}
    }
    check();
    const result=new AudioBuffer({length:output[0].length,sampleRate:rate,numberOfChannels:output.length});
    output.forEach((a,i)=>result.copyToChannel(a,i));
    progress(1);
    return result;
  };
})();
