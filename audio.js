/* Shared signal path for real-time monitoring and offline stems / mixdown. */
(() => {
  'use strict';
  const colors = ['#e1ae66','#77bfaf','#a4b7cd','#cd8569','#b2bd83','#b6a4ca'];
  let context, live, cursor = 0, timer, serial = 0;
  const bands=[60,150,400,1000,2500,6000,12000];
  const flat=()=>Array(bands.length).fill(0);
  const silence=new Float32Array(2048).fill(-160);
  const quiet=Object.freeze([0,0]);
  const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
  const lookahead = rate => Math.floor(.006*rate);
  // Input is pre-attenuated 4:1 so samples above full scale still reach the knee.
  const ceiling = Float32Array.from({length:16385},(_,i)=>{
    const x=(i-8192)/2048;
    return Math.abs(x)<=.8?x:Math.sign(x)*(.8+.18*Math.tanh((Math.abs(x)-.8)/.18));
  });
  const length = t => Math.max(0, Math.min(t.end,t.buffer.duration)-t.trim);
  const duration = tracks => tracks.reduce((s,t)=>Math.max(s,t.start+length(t)),0);
  const active = (t,solo) => !t.mute && (!solo || t.solo);
  // Automation lives in source time. Trim, seek and split do not move the points.
  function automate(gain,points,from,to,at) {
    if(!Array.isArray(points) || !points.length) return;
    const curve=points.filter(p=>Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).sort((a,b)=>a[0]-b[0]);
    if(!curve.length) return;
    let i=0;
    while(i<curve.length && curve[i][0]<=from) i++;
    const left=curve[Math.max(i-1,0)],right=curve[Math.min(i,curve.length-1)];
    const amount=right[0]===left[0]?0:(from-left[0])/(right[0]-left[0]);
    let value=clamp(left[1]+(right[1]-left[1])*amount,0,8);
    gain.setValueAtTime(value,at);
    let cursor=from;
    for(;i<curve.length;i++) {
      const [s,v]=curve[i],target=clamp(v,0,8);
      if(s>to) {
        gain.linearRampToValueAtTime(value+(target-value)*(to-cursor)/(s-cursor),at+to-from);
        break;
      }
      gain.linearRampToValueAtTime(target,at+s-from);
      cursor=s;value=target;
    }
  }
  function mixDuration(tracks) {
    const solo=tracks.some(t=>t.solo);
    return tracks.reduce((s,t)=>active(t,solo)?Math.max(s,t.start+length(t)+(t.delay?2.56:t.reverb?1.6:0)):s,duration(tracks));
  }
  const impulses = new Map();
  function room(c) {
    if (impulses.has(c.sampleRate)) return impulses.get(c.sampleRate);
    const ir = c.createBuffer(2,Math.floor(c.sampleRate*1.6),c.sampleRate);
    let seed = 807;
    for (let k=0;k<2;k++) {
      const d = ir.getChannelData(k);
      for (let i=Math.floor(c.sampleRate*.015);i<d.length;i++) {
        seed = (Math.imul(1664525,seed)+1013904223)>>>0;
        d[i] = (seed/2147483648-1)*Math.pow(1-i/d.length,3);
      }
    }
    impulses.set(c.sampleRate,ir);
    return ir;
  }

  function graph(c,tracks,offset,offline) {
    const nodes=[], channels=[], meters=new Map();
    function node(n) {nodes.push(n);return n;}
    function gain(value=1) {const g=node(c.createGain()); g.gain.value=value;return g;}
    function eq(type,freq) {
      const filter=node(c.createBiquadFilter());
      filter.type=type;filter.frequency.value=freq;return filter;
    }
    function meter(input,key) {
      if (offline) return;
      const split=node(c.createChannelSplitter(2));
      input.connect(split);
      const data=new Float32Array(1024);
      const pair=[0,1].map(k=>{
        const a=node(c.createAnalyser());a.fftSize=data.length;
        split.connect(a,k);return a;
      });
      let last=-1;
      const peaks=[0,0];
      meters.set(key,()=>{
        if(c.currentTime-last>=1/72) {
          last=c.currentTime;
          for(let k=0;k<2;k++) {
            let p=0;
            pair[k].getFloatTimeDomainData(data);
            for(let i=0;i<data.length;i++) p=Math.max(p,Math.abs(data[i]));
            peaks[k]=p;
          }
        }
        return peaks;
      });
    }
    function align() {
      const delay=node(c.createDelay(.02));
      delay.delayTime.value=lookahead(c.sampleRate)/c.sampleRate;
      return delay;
    }
    const sum=gain(),master=gain(),dry=gain(),wet=gain(0);
    const comp=node(c.createDynamicsCompressor());
    comp.threshold.value=-16;comp.knee.value=10;comp.ratio.value=3;
    comp.attack.value=.012;comp.release.value=.18;
    sum.connect(align()).connect(dry).connect(master);
    sum.connect(comp).connect(wet).connect(master);
    const limiter=node(c.createWaveShaper()),limited=gain(0),direct=gain(),output=gain();
    limiter.curve=ceiling;
    master.connect(gain(.25)).connect(limiter).connect(limited).connect(output);
    master.connect(direct).connect(output);
    output.connect(c.destination);meter(output,null);
    let fft,bins,lastSpectrum=-1;
    if(!offline) {
      fft=node(c.createAnalyser());
      fft.fftSize=2*silence.length;
      fft.smoothingTimeConstant=.48;
      bins=silence.slice();
      output.connect(fft);
    }
    function spectrum() {
      if(c.currentTime-lastSpectrum>=1/32) {
        lastSpectrum=c.currentTime;
        fft.getFloatFrequencyData(bins);
        for(let i=0;i<bins.length;i++) if(!(bins[i]>=-160)) bins[i]=-160;
      }
      return bins;
    }
    const hall=node(c.createConvolver());hall.buffer=room(c);hall.connect(sum);
    const echo=node(c.createDelay(1));echo.delayTime.value=.32;
    echo.connect(sum);
    echo.connect(eq('lowpass',4600)).connect(gain(.30)).connect(echo);
    for(const t of tracks) {
      const elapsed=Math.max(0,offset-t.start), span=length(t)-elapsed;
      if (span<=0) continue;
      const source=node(c.createBufferSource());source.buffer=t.buffer;
      const low=eq('lowshelf',180), mid=eq('peaking',1200), high=eq('highshelf',5500);
      const pan=node(c.createStereoPanner()),vol=gain(),rev=gain(),delay=gain();
      const envelope=gain();
      source.connect(envelope).connect(low).connect(mid).connect(high).connect(pan);
      // Parallel compression. Both branches include the same lookahead to keep splits in phase.
      const plain=gain(),squash=gain(0),channelComp=node(c.createDynamicsCompressor());
      channelComp.threshold.value=-22;channelComp.knee.value=8;channelComp.ratio.value=4;
      channelComp.attack.value=.006;channelComp.release.value=.15;
      pan.connect(align()).connect(plain).connect(vol);
      pan.connect(channelComp).connect(squash).connect(vol);
      const ride=gain();
      vol.connect(ride);
      ride.connect(sum);ride.connect(rev).connect(hall);ride.connect(delay).connect(echo);
      meter(ride,t.id);
      channels.push({t,low,mid,high,pan,vol,rev,delay,source,elapsed,span,envelope,plain,squash,ride,
        filters:[],lastFilter:high});
    }
    const values=new Map();
    function update(initial=false) {
      function set(param,val) {
        if(values.get(param)===val) return;
        values.set(param,val);
        if(initial) param.value=val;
        else param.setTargetAtTime(val,c.currentTime,.006);
      }
      const solo=tracks.some(t=>t.solo);
      for (const channel of channels) {
        const {t,low,mid,high,pan,vol,rev,delay,plain,squash,filters}=channel;
        set(low.gain,t.low);set(mid.gain,t.mid);set(high.gain,t.high);
        // Skip flat bands until first use, keeping mobile CPU cost proportional to active EQ.
        for(let i=0;i<bands.length;i++) {
          const db=Number.isFinite(t.eq?.[i])?clamp(t.eq[i],-12,12):0;
          if(!filters[i] && db!==0 && bands[i]<c.sampleRate/2) {
            const f=filters[i]=eq('peaking',bands[i]);
            f.Q.value=1.16;
            channel.lastFilter.disconnect(pan);
            channel.lastFilter.connect(f).connect(pan);
            channel.lastFilter=f;
          }
          if(filters[i]) set(filters[i].gain,db);
        }
        set(pan.pan,clamp(t.pan,-1,1));set(vol.gain,active(t,solo)?t.volume:0);
        set(rev.gain,t.reverb);set(delay.gain,t.delay);
        const ratio=Number.isFinite(t.compress)?clamp(t.compress,0,1):0;
        set(plain.gain,1-ratio);set(squash.gain,.51*ratio);
      }
      set(master.gain,engine.master);
      const threshold=Number.isFinite(engine.threshold)?clamp(engine.threshold,-36,0):-16;
      set(comp.threshold,threshold);
      // Compensate for DynamicsCompressorNode's automatic make-up gain.
      set(dry.gain,engine.compressor?0:1);set(wet.gain,engine.compressor?Math.pow(10,threshold*.0128):0);
      set(direct.gain,engine.limiter?0:1);set(limited.gain,engine.limiter?1:0);
    }
    update(true);
    const origin=c.currentTime+(offline?0:.015);
    for (const {source,t,elapsed,span,envelope,ride} of channels) {
      const at=origin+Math.max(0,t.start-offset);
      const len=elapsed+span;
      const a=clamp(t.fadeIn||0,0,len), b=clamp(t.fadeOut||0,0,len);
      const rise=a+b>len?len*a/(a+b):a;
      const fall=a+b>len?rise:len-b;
      const initial=elapsed<rise?elapsed/rise:elapsed>fall?span/(len-fall):1;
      envelope.gain.setValueAtTime(initial,at);
      if(elapsed<rise) envelope.gain.linearRampToValueAtTime(1,at+rise-elapsed);
      if(b) {
        if(elapsed<fall) envelope.gain.setValueAtTime(1,at+fall-elapsed);
        envelope.gain.linearRampToValueAtTime(0,at+span);
      }
      automate(ride.gain,t.automation,t.trim+elapsed,t.trim+len,at+lookahead(c.sampleRate)/c.sampleRate);
      source.start(at, t.trim+elapsed,span);
    }
    return {
      update, meters, spectrum,
      time:()=>offset+Math.max(0,c.currentTime-origin-2*lookahead(c.sampleRate)/c.sampleRate),
      dispose() {
        for(const {source} of channels) source.stop();
        for(const n of nodes) n.disconnect();
      }
    };
  }
  function stop(at) {
    clearInterval(timer);
    if(live) live.dispose();
    live=null;cursor=at;
  }
  function start(at) {
    stop(at);
    if(at>=engine.duration) return;
    live=graph(engine.context,engine.tracks,at,false);
    timer=setInterval(()=>{if(live && live.time()>=engine.duration) stop(engine.duration);},30);
  }
  // Avoid duplicating the entire floating-point render when encoding a phone download.
  async function bounce(track) {
    const tracks=track?[{...track,mute:false,solo:false}]:engine.tracks;
    if(!duration(tracks)) throw new Error('请先添加音轨');
    const rate=44100,skip=2*lookahead(rate);
    const ctx=new OfflineAudioContext(2,Math.ceil(mixDuration(tracks)*rate)+skip,rate);
    const mix=graph(ctx,tracks,0,true);
    try {return {raw:await ctx.startRendering(),skip};}
    finally{mix.dispose();}
  }
  async function wav(buffer,skip) {
    const L=buffer.getChannelData(0),R=buffer.getChannelData(1);
    const frames=buffer.length-skip, size=frames*4;
    const header=new DataView(new ArrayBuffer(44));
    function label(pos,s) {for(let i=0;i<s.length;i++) header.setUint8(pos+i,s.charCodeAt(i));}
    label(0,'RIFF');header.setUint32(4,size+36,true);label(8,'WAVEfmt ');
    header.setUint32(16,16,true);header.setUint16(20,1,true);header.setUint16(22,2,true);
    header.setUint32(24,buffer.sampleRate,true);header.setUint32(28,buffer.sampleRate*4,true);
    header.setUint16(32,4,true);header.setUint16(34,16,true);label(36,'data');header.setUint32(40,size,true);
    const parts=[header];
    const sample=x=>Math.round(clamp(x,-1,1)*(x<0?32768:32767));
    for(let i=skip;i<buffer.length;i+=524288) {
      const block=new DataView(new ArrayBuffer(Math.min(524288,buffer.length-i)*4));
      for(let j=0;j<block.byteLength;j+=4) {
        const k=i+j/4;
        block.setInt16(j,sample(L[k]),true);block.setInt16(j+2,sample(R[k]),true);
      }
      parts.push(new Blob([block]));
      if(parts.length%4===0) await new Promise(r=>setTimeout(r,0));
    }
    return new Blob(parts,{type:'audio/wav'});
  }
  const engine=window.engine={
    tracks:[], master:1, compressor:false, limiter:false,threshold:-16,
    get context(){return context ||= new AudioContext();},
    get sampleRate(){return context?.sampleRate||44100;},
    get duration(){return mixDuration(this.tracks);},
    get playing(){return !!live;},
    get position(){return Math.min(this.duration,live?live.time():cursor);},
    async decode(file){return this.context.decodeAudioData(await file.arrayBuffer());},
    add(buffer,name) {
      const t={id:Date.now().toString(36)+'-'+(++serial),name,buffer,
        volume:1,pan:0,mute:false,solo:false,low:0,mid:0,high:0,eq:flat(),reverb:0,delay:0,compress:0,
        start:0,trim:0,end:buffer.duration,fadeIn:0,fadeOut:0,automation:[],color:colors[this.tracks.length%colors.length]};
      this.tracks.push(t);
      if(live) this.rebuild();
      return t;
    },
    play() {
      if(!this.duration) return Promise.resolve();
      const ready=this.context.resume();
      if(!live) start(this.position>=this.duration?0:this.position);
      return ready;
    },
    pause(){stop(this.position);},
    seek(seconds) {
      const at=clamp(seconds,0,this.duration);
      if(live) start(at);else cursor=at;
    },
    rebuild(){this.seek(this.position);},
    update(){if(live) live.update();},
    spectrum(){return live?.spectrum()||silence;},
    stereo(track){return live?.meters.get(track?.id??track??null)?.()||quiet;},
    peak(track){const p=this.stereo(track);return Math.max(p[0],p[1]);},
    async exportWav(track) {
      const {raw,skip}=await bounce(track);
      return wav(raw,skip);
    },
    async renderMix(track) {
      const {raw,skip}=await bounce(track);
      const audio=new AudioBuffer({numberOfChannels:2,length:raw.length-skip,sampleRate:raw.sampleRate});
      for(let i=0;i<2;i++) audio.copyToChannel(raw.getChannelData(i).subarray(skip),i);
      return audio;
    }
  };
})();


