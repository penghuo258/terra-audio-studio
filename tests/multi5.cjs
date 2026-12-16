const {test,assert,tone}=require('./harness.cjs')
test(async({page:p,width,snapshot})=>{
if(width!==390)return
p.setDefaultTimeout(30000)
await p.click('#scene');await p.click('#hub [data-h=japan]');await p.waitForFunction(()=>document.documentElement.lang==='ja')
await snapshot('japanese')
await p.locator('#audioInput').setInputFiles([tone(440,1.6),tone(330,1.6)])
await p.waitForFunction(()=>engine.tracks.length===2)
await p.evaluate(()=>document.querySelector('.news-card').classList.remove('visible'))
await p.tap('#batch');await p.locator('#batchScore button').first().tap()
await p.waitForFunction(()=>engine.tracks.every(t=>t.score?.length))
await snapshot('multi5')
let dl=p.waitForEvent('download');await p.locator('#batchScore button').nth(1).tap();let f=await dl
console.log(f.suggestedFilename(),await p.evaluate(()=>engine.tracks.map(t=>t.score[0].midi)))
await p.locator('#batchScore button').last().tap();await p.tap('#notes');await snapshot('jpnotes')
})
