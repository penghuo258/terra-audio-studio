const {test,assert}=require('./harness.cjs')
test(async({page:p,width,snapshot})=>{
p.setDefaultTimeout(15000)
if(width===390){
let values=await p.evaluate(async()=>{
const rate=24000,b=new AudioBuffer({length:rate*2,sampleRate:rate,numberOfChannels:2})
for(let k=0;k<2;k++){let a=b.getChannelData(k);for(let i=0;i<a.length;i++)a[i]=.25*Math.sin(2*Math.PI*440*i/rate)}
let res=[],t={buffer:b,trim:.1,end:1.9}
for(let [speed,shift] of [[.65,0],[1.5,0],[1,-6],[1,6],[1.2,3]]){
let out=await stretchAudio(t,speed,shift),x=out.getChannelData(0),n=0
for(let i=rate*.1;i<x.length-rate*.1;i++)if(x[i]>=0&&x[i-1]<0)n++
let f=n/(out.duration-.2)
res.push([speed,shift,f,out.duration,x.every(Number.isFinite)])
}
let c=new AbortController();c.abort();try{await stretchAudio(t,1,0,()=>{},c.signal)}catch(e){res.push(e.name)}
return res
});console.log(values);assert.equal(values.pop(),'AbortError')
for(let [speed,shift,hz,d,finite] of values){assert(finite);assert(Math.abs(hz-440*2**(shift/12))<5);assert(Math.abs(d-1.8/speed)<.001)}
}
const tap=async s=>{await p.evaluate(()=>document.querySelector('.news-card').classList.remove('visible'));await p.locator(s).first().click()}
await tap('#edit');await tap('#downTrack');assert.equal(await p.evaluate(()=>engine.tracks[1].name),'电钢琴');await tap('#upTrack');await tap('#openShift')
await p.locator('#speed').fill('125');await p.locator('#shift').fill('2')
await tap('#transform');await p.waitForSelector('#writeShift:enabled');await snapshot('stretch')
await tap('#listenShift');await tap('#listenShift');await tap('#writeShift')
assert(await p.evaluate(()=>engine.tracks.length===5&&engine.tracks[0].mute&&Math.abs(engine.tracks[4].buffer.duration-15.36)<.002))
await tap('#undo');assert(await p.evaluate(()=>engine.tracks.length===4&&!engine.tracks[0].mute))
})
