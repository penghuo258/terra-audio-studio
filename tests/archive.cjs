const {test,assert}=require('./harness.cjs')
test(async({page:p,width,snapshot})=>{
p.setDefaultTimeout(12000)
const tap=async s=>{await p.evaluate(()=>document.querySelector('.news-card').classList.remove('visible'));await p.locator(s).first().click()}
async function open(){await tap('#file');await tap('text=本机工程库 · 保存与恢复');await p.waitForSelector('#archiveSave')}
await open();await p.locator('#saveTitle').fill('夜间人声试听');await tap('#archiveSave')
await p.waitForSelector('.version');await snapshot('library')
await tap('text=返回工作台');await tap('#edit');await tap('#remove');assert.equal(await p.evaluate(()=>engine.tracks.length),3)
await open();await tap('.version button');await tap('text=保存当前版本并打开')
await p.waitForFunction(()=>engine.tracks.length===4);assert.equal(await p.locator('#titleName').innerText(),'夜间人声试听')
await p.waitForTimeout(1200);await p.reload();await p.waitForFunction(()=>document.querySelector('#titleName').innerText==='夜间人声试听')
await open();assert.equal(await p.locator('.version').count(),2);await tap('.version button:last-child');await tap('text=确认删除');await p.waitForSelector('.version');assert.equal(await p.locator('.version').count(),1)
const dl=p.waitForEvent('download');await tap('.version button:nth-child(2)');let file=await dl;assert(file.suggestedFilename().endsWith('.terra'))
})

