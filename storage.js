/* TERRA01 = 8-byte signature + little-endian JSON length + UTF8 metadata
   + non-interleaved float32 PCM per distinct AudioBuffer, in order. */
(() => {
  'use strict';
  const utf=new TextEncoder(), reader=new TextDecoder(), magic='TERRA01\n';
  const ids=new WeakMap(), slot='session', block=1048576;
  const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('');
  const assert=ok=>{ if(!ok) throw Error('工程格式不正确或音频数据不完整'); };
  function pack(snap) {
    const audio=new Map();
    const tracks=snap.tracks.map(({buffer,...settings})=>{
      if(!ids.has(buffer)) ids.set(buffer,uid());
      const ref=ids.get(buffer);
      audio.set(ref,buffer);
      return {...settings,ref};
    });
    const media=Array.from(audio,([ref,b])=>({ref,channels:b.numberOfChannels,rate:b.sampleRate,length:b.length}));
    const meta={...snap,tracks,media};
    return {meta,audio};
  }
  // AudioBuffers are immutable once inserted into a project. Split clips share one recording.
  function pcm(b) {
    const chunks=[];
    for(let k=0;k<b.numberOfChannels;k++) {
      const data=b.getChannelData(k);
      for(let i=0;i<data.length;i+=block) chunks.push(new Blob([data.subarray(i,i+block)]));
    }
    return new Blob(chunks);
  }
  const bytes=m=>m.channels*m.length*4;
  function validate(meta) {
    assert(meta && Array.isArray(meta.tracks) && Array.isArray(meta.media));
    assert(meta.tracks.length<=10000 && meta.media.length<=meta.tracks.length);
    const refs=new Set();
    for(const m of meta.media) {
      assert(/^[0-9a-f]{32}$/.test(m.ref) && !refs.has(m.ref));
      refs.add(m.ref);
      assert(Number.isInteger(m.channels) && m.channels>=1 && m.channels<=32);
      assert(Number.isInteger(m.length) && m.length>=1 && m.length<=2147483647);
      assert(Number.isFinite(m.rate) && m.rate>=8000 && m.rate<=192000);
    }
    assert(typeof meta.name==='string' && Number.isFinite(meta.master) && meta.master>=0 && meta.master<=10);
    assert(meta.ix==null || (Number.isSafeInteger(meta.ix) && meta.ix>=0));
    for(const t of meta.tracks) {
      if(t.automation!=null)assert(Array.isArray(t.automation)&&t.automation.length<=10000&&t.automation.every((p,i,a)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[1]>=0&&p[1]<=2&&(!i||a[i-1][0]<p[0])));
      assert(refs.has(t.ref) && typeof t.name==='string' && /^#[0-9a-f]{6}$/i.test(t.color));
      for(const key of ['volume','pan','low','mid','high','reverb','delay','start','trim','end']) assert(Number.isFinite(t[key]));
      assert(t.start>=0 && t.start<=86400 && t.trim>=0 && t.end>=t.trim && t.end<=86400);
      assert(t.volume>=0 && t.volume<=10 && Math.abs(t.pan)<=1);
      if(t._fx!=null) assert(typeof t._fx==='object' && Object.keys(t._fx).every(k=>['low','mid','high','reverb','delay','compress','eq'].includes(k)));
      for(const fx of t._fx?[t,t._fx]:[t]) {
        assert(fx.eq==null||Array.isArray(fx.eq)&&fx.eq.length===7&&fx.eq.every(v=>Number.isFinite(v)&&Math.abs(v)<=12));
        assert(fx.compress==null||Number.isFinite(fx.compress)&&fx.compress>=0&&fx.compress<=1);
      for(const key of ['low','mid','high']) assert(Number.isFinite(fx[key]) && Math.abs(fx[key])<=40);
        for(const key of ['reverb','delay']) assert(Number.isFinite(fx[key]) && fx[key]>=0 && fx[key]<=1);
      }
      for(const key of ['fadeIn','fadeOut']) assert(t[key]==null || Number.isFinite(t[key]));
    }
  }
  async function unpack(meta,files) {
    validate(meta);
    const buffers=new Map();
    for(const m of meta.media) {
      const file=files.get(m.ref);
      assert(file?.size===bytes(m));
      const b=new AudioBuffer({length:m.length,sampleRate:m.rate,numberOfChannels:m.channels});
      for(let k=0;k<m.channels;k++) {
        for(let i=0;i<m.length;i+=block) {
          const from=(k*m.length+i)*4;
          const part=file.slice(from,from+Math.min(block,m.length-i)*4);
          b.copyToChannel(new Float32Array(await part.arrayBuffer()),k,i);
        }
      }
      buffers.set(m.ref,b);
    }
    const {media,tracks,...rest}=meta;
    return {...rest,tracks:tracks.map(({ref,...t})=>{
      const buffer=buffers.get(ref);
      assert(t.end<=buffer.duration+.001);
      return {...t,buffer,id:'t'+uid()};
    })};
  }
  let connection;
  function db() {
    return connection ||= new Promise((resolve,reject)=>{
      const request=indexedDB.open('TERMINAL_EARTH_audio',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('mix');
      request.onerror=()=>{connection=null;reject(request.error);};
      request.onsuccess=()=>{
        const database=request.result;
        database.onversionchange=()=>{database.close();connection=null;};
        resolve(database);
      };
    });
  }
  async function run(mode,operation) {
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('mix',mode);
      const store=tx.objectStore('mix');
      let result;
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error||Error('本地存储操作中断'));
      const request=store.get(slot);
      request.onsuccess=()=>{
        try {result=operation(store,request.result);}
        catch(error) {tx.abort();reject(error);}
      };
    });
  }
  window.storeMix={
    async save(snap) {
      const {meta,audio}=pack(snap);
      validate(meta);
      await run('readwrite',(s,old)=>{
        const existing=new Set(old?.media.map(m=>m.ref));
        for(const ref of existing) if(!audio.has(ref)) s.delete(ref);
        for(const [ref,b] of audio) if(!existing.has(ref)) s.put(pcm(b),ref);
        s.put(meta,slot);
      });
    },
    async load() {
      const files=new Map();
      const meta=await run('readonly',(s,m)=>{
        for(const item of m?.media||[]) {
          const q=s.get(item.ref);
          q.onsuccess=()=>files.set(item.ref,q.result);
        }
        return m;
      });
      if(!meta) return null;
      const snap=await unpack(meta,files);
      snap.tracks.forEach((t,i)=>ids.set(t.buffer,meta.tracks[i].ref));
      return snap;
    },
    usage:()=>run('readonly',(_,m)=>m?m.media.reduce((n,item)=>n+bytes(item),utf.encode(JSON.stringify(m)).length):0),
    clear:()=>run('readwrite',(s,m)=>{for(const item of m?.media||[])s.delete(item.ref);s.delete(slot);}),
    async listVersions(){
      const out=[];
      await run('readonly',s=>{const q=s.getAll(IDBKeyRange.bound('ver:','ver;'));q.onsuccess=()=>out.push(...q.result)});
      return out.sort((a,b)=>b.date-a.date);
    },
    async archive(snap){
      const blob=await this.export(snap,false),id=uid();
      await run('readwrite',s=>{
        s.put(blob,'file:'+id);
        s.put({id,name:snap.name,date:Date.now(),size:blob.size,count:snap.tracks.length},'ver:'+id);
      });
    },
    async getVersion(id){
      let blob;
      await run('readonly',s=>{const q=s.get('file:'+id);q.onsuccess=()=>blob=q.result});
      if(!blob)throw Error('未找到该版本，请刷新后重试');
      return blob;
    },
    deleteVersion:id=>run('readwrite',s=>{s.delete('file:'+id);s.delete('ver:'+id)}),
    async export(snap,download=true) {
      const {meta,audio}=pack(snap);
      validate(meta);
      const json=utf.encode(JSON.stringify(meta));
      const header=new DataView(new ArrayBuffer(4));header.setUint32(0,json.length,true);
      const file=new Blob([magic,header,json,...Array.from(audio.values(),pcm)],{type:'application/octet-stream'});
      if(!download)return file;
      const a=document.createElement('a');
      const url=URL.createObjectURL(file);a.href=url;
      a.download=(snap.name||'泰拉工程').replace(/[\\/:*?"<>|]/g,'_')+'.terra';
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      return file;
    },
    async import(file) {
      assert(file.size>=12);
      const header=await file.slice(0,12).arrayBuffer();
      assert(reader.decode(header.slice(0,8))===magic);
      const size=new DataView(header).getUint32(8,true);
      let pos=12+size;
      assert(size<=33554432 && pos<=file.size);
      const meta=JSON.parse(await file.slice(12,pos).text());
      validate(meta);
      const files=new Map();
      for(const item of meta.media) {
        files.set(item.ref,file.slice(pos,pos+bytes(item)));pos+=bytes(item);
      }
      assert(file.size===pos);
      return unpack(meta,files);
    }
  };
})();
