/*
 * Dry clip measurements, sample peak and conservative pre-FX gain suggestions.
 * K filter: ITU-R BS.1770, coefficients generalized using De Man's parameters.
 * Reference https://github.com/csteinmetz1/pyloudnorm/blob/master/pyloudnorm/meter.py
 * Output is an estimate, not an oversampled true peak or post-master meter.
 */
(() => {
  'use strict';
  const ceiling = 10 ** (-3 / 20);
  const absoluteGate = 10 ** ((-70 + .691) / 10);
  const clampVolume = x => Math.max(0, Math.min(2, x));
  function coefficients(rate) {
    const high = 10 ** (3.99984385397 / 20);
    const middle = high ** .499666774155;
    const s = Math.tan(Math.PI * 1681.9744509555319 / rate);
    const p = Math.tan(Math.PI * 38.13547087613982 / rate);
    const u = s / .7071752369554193, v = p / .5003270373253953;
    const a = 1 + u + s*s, b = 1 + v + p*p;
    return [
      (high + middle*u + s*s)/a, 2*(s*s-high)/a, (high-middle*u+s*s)/a,
      2*(s*s-1)/a, (1-u+s*s)/a, 2*(p*p-1)/b, (1-v+p*p)/b
    ];
  }
  function integrated(energies){
    let total=0, n=0;
    for(const x of energies) if(x>=absoluteGate){total+=x; n++}
    if(!n)return -Infinity;
    const gate=Math.max(absoluteGate, total/(10*n));
    total=0; n=0;
    for(const x of energies) if(x>=gate){total+=x; n++}
    return n ? 10*Math.log10(total/n)-.691 : -Infinity;
  }
  function weight(channel,channels) {
    // Web Audio 5.1 order L, R, C, LFE, Ls, Rs. Quad uses L, R, Ls, Rs.
    if(channels>=6 && channel===3)return 0;
    return channel >= (channels===4?2:3) ? 1.41 : 1;
  }
  async function measure(clip,advance) {
    const {t,first,length,rate}=clip;
    const buffer=t.buffer;
    const result={peak:0,lufs:-Infinity,volume:clampVolume(t.volume??1)};
    if(!length)return result;
    const [b0,b1,b2,a1,a2,h1,h2]=coefficients(rate);
    const hop=Math.max(1,Math.round(rate/10));
    // Each 400 ms block is the sum of four consecutive 100 ms bins.
    // For clips shorter than one block use the available samples as a single estimate.
    const energies=new Float64Array(Math.ceil(length/hop));
    for(let ch=0;ch<buffer.numberOfChannels;ch++) {
      const data=buffer.getChannelData(ch), gain=weight(ch,buffer.numberOfChannels);
      let s1=0,s2=0,p1=0,p2=0,peak=0;
      for(let bin=0;bin<energies.length;bin++){
        const from=first+bin*hop, end=Math.min(first+length,from+hop);
        let power=0;
        for(let i=from;i<end;i++){
          const x=Number.isFinite(data[i])?data[i]:0;
          if(Math.abs(x)>peak)peak=Math.abs(x);
          const y=b0*x+s1;
          s1=b1*x-a1*y+s2;
          s2=b2*x-a2*y;
          const z=y+p1;
          p1=p2-2*y-h1*z;
          p2=y-h2*z;
          power+=z*z;
        }
        energies[bin]+=gain*power;
        const pending=advance(end-from);
        if(pending)await pending;
      }
      result.peak=Math.max(result.peak,peak);
    }
    if(length<4*hop)result.lufs=integrated([energies.reduce((a,b)=>a+b,0)/length]);
    else{
      const count=Math.floor(length/hop)-3;
      for(let i=0;i<count;i++)energies[i]=(energies[i]+energies[i+1]+energies[i+2]+energies[i+3])/(4*hop);
      result.lufs=integrated(energies.subarray(0,count));
    }
    return result;
  }
  function gains(clips,results){
    const solo=clips.some(c=>c.t.solo);
    const lanes=[];
    for(const [i,c] of clips.entries()){
      const {t}=c,r=results[i];
      if(t.mute || (solo&&!t.solo) || !r.volume || !Number.isFinite(r.lufs)) continue;
      const start=t.start??0;
      lanes.push({r,start,end:start+c.length/c.rate,overlap:1});
    }
    // Use actual timeline overlap. Sequential split clips need no additional attenuation.
    const edges=[];
    for(const lane of lanes) {
      edges.push([lane.start,1,lane],[lane.end,-1,lane]);
    }
    edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const active=new Set();
    for(const [,sign,lane] of edges){
      if(sign<0){active.delete(lane);continue}
      active.add(lane);
      for(const other of active)other.overlap=Math.max(other.overlap,active.size);
    }
    for(const {r,overlap} of lanes) {
      const target=-18-10*Math.log10(overlap);
      r.volume=clampVolume(Math.min(ceiling/r.peak,10**((target-r.lufs)/20)));
    }
    // Bound the sum of coincident raw sample peaks in each occupied interval.
    let sum=0;
    for(const [,sign,lane] of edges){
      sum+=sign*lane.r.peak*lane.r.volume;
      if(sign<0){active.delete(lane);continue}
      active.add(lane);
      if(sum>ceiling)for(const other of active)other.scale=Math.min(other.scale??1,ceiling/sum);
    }
    for(const lane of lanes)lane.r.volume*=lane.scale??1;
  }
  window.analyzeMix=async function analyzeMix(tracks,progress=()=>{},signal){
    function check(){if(signal?.aborted)throw signal.reason??new DOMException('Cancelled','AbortError')}
    check();
    const clips=tracks.map(t=>{
      const rate=t.buffer.sampleRate;
      const pos=s=>Math.max(0,Math.min(t.buffer.length,Math.round(s*rate)));
      const first=pos(t.trim??0),length=Math.max(0,pos(t.end??t.buffer.duration)-first);
      return {t,rate,first,length};
    });
    const samples=clips.reduce((n,c)=>n+c.length*c.t.buffer.numberOfChannels,0);
    progress?.(0);
    let done=0, now=performance.now();
    function advance(n){
      check();done+=n;
      if(performance.now()-now>=12){
        progress?.(Math.min(.999,done/Math.max(1,samples)));
        return new Promise(ok=>setTimeout(ok,0)).then(()=>{check();now=performance.now()});
      }
    }
    const results=[];
    for(const c of clips){check();results.push(await measure(c,advance))}
    check();gains(clips,results);
    progress?.(1);
    return results;
  };
})();
