/* SCNet via @audio/neural-separate and ONNX Runtime Web. See sep-licenses.txt */
(()=>{
  let loading
  async function source(){
    if(window.terraSepWorker)return window.terraSepWorker
    return loading ||= new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='sep-a.js'
      script.onload=()=>{script.remove();const second=document.createElement('script');second.src='sep-b.js';second.onload=()=>{second.remove();resolve(window.terraSepWorker)};second.onerror=()=>{second.remove();script.onerror()};document.head.append(second)}
      script.onerror=()=>{script.remove();loading=null;reject(Error('无法加载本地 SCNet 模型，请检查网络或部署文件。'))}
      document.head.append(script)
    })
  }
  function cancelError(){return new DOMException('已取消','AbortError')}
  function check(signal){if(signal?.aborted)throw cancelError()}
  // At >8.8s SCNet's internal 11s window adds reflected borders and extra
  // passes. Use smaller overlapping requests for one inference per message.
  window.separate=async (buffer,progress=()=>{},signal,{offset=0,duration=Infinity}={})=>{
    check(signal)
    const rate=buffer.sampleRate,first=Math.round(offset*rate)
    const length=Math.min(buffer.length-first,Math.round(duration*rate))
    if(!Number.isFinite(offset)||offset<0||!Number.isSafeInteger(length)||length<=0)
      throw new RangeError('请选择有效的音频片段。')
    const limit=Math.floor(8.5*rate),overlap=Math.round(1*rate)
    const count=Math.max(1,Math.ceil((length-overlap)/(limit-overlap)))
    const boundary=i=>Math.round(i*(length-overlap)/count)
    progress(.01)
    let cancelLoad
    const code=await (signal?Promise.race([
      source(),new Promise((_,reject)=>{
        cancelLoad=()=>reject(cancelError())
        signal.addEventListener('abort',cancelLoad,{once:true})
        if(signal.aborted)cancelLoad()
      })
    ]).finally(()=>signal.removeEventListener('abort',cancelLoad)):source())
    check(signal)
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{
      const worker=new Worker(url)
      let abort
      try{
        return await new Promise((resolve,reject)=>{
          const result={}
          let part=0
          abort=()=>reject(cancelError())
          signal?.addEventListener('abort',abort,{once:true})
          worker.onerror=e=>reject(Error(e.message||'分轨进程已中断。请尝试更短的音频。'))
          worker.onmessageerror=()=>reject(Error('无法读取分轨结果。'))
          function send(){
            check(signal)
            const start=boundary(part),size=boundary(part+1)+overlap-start
            const samples=Array.from({length:Math.min(2,buffer.numberOfChannels)},(_,i)=>{
              const c=new Float32Array(size)
              buffer.copyFromChannel(c,i,first+start)
              return c
            })
            worker.postMessage({samples,rate},samples.map(c=>c.buffer))
          }
          worker.onmessage=({data})=>{
            try{
              check(signal)
              if(data.error){console.error(data.stack);return reject(Error(data.error))}
              if(data.progress!=null){progress(.02+.97*(part+data.progress)/count);return}
              const start=boundary(part),size=boundary(part+1)+overlap-start
              for(const id of ['vocals','drums','bass','other']){
                const channels=data.stems[id]
                const out=result[id] ||= new AudioBuffer({numberOfChannels:channels.length,length,sampleRate:rate})
                channels.forEach((c,i)=>{
                  if(Math.abs(c.length-size)>1)throw Error('分轨长度不正确。')
                  // Raised-cosine complementary weights sum to one so identical
                  // estimates retain their original gain throughout the join.
                  if(part){
                    const prev=out.getChannelData(i)
                    for(let j=0;j<overlap;j++){
                      const w=.5-.5*Math.cos(Math.PI*j/(overlap-1))
                      c[j]=prev[start+j]*(1-w)+c[j]*w
                    }
                  }
                  out.copyToChannel(c.subarray(0,size),i,start)
                })
              }
              if(++part<count){progress(.02+.97*part/count);send()}
              else{progress(1);resolve(result)}
            }catch(e){reject(e)}
          }
          send()
        })
      }finally{worker.terminate();signal?.removeEventListener('abort',abort)}
    }finally{URL.revokeObjectURL(url)}
  }
})()
