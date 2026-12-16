const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),pw=require('playwright-core'),assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'..')
function tone(freq=440,secs=2.5){
 const samples=secs*44100, b=Buffer.alloc(44+samples*2);
 b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(44100,24);b.writeUInt32LE(88200,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(b.length-44,40);
 for(let i=0;i<samples;i++)b.writeInt16LE(Math.round(7000*Math.sin(Math.PI*2*i*freq/44100)),44+i*2);
 return {name:'音轨'+freq+'.wav',mimeType:'audio/wav',buffer:b};
}
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.wasm':'application/wasm','.mjs':'application/javascript'};
const app=http.createServer((req,res)=>{
 let file=path.join(dir,decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/music\//,'/'));
 if(file.endsWith(path.sep))file+='index.html';
 if(!file.startsWith(dir+path.sep)||path.relative(dir,file).split(path.sep).some(part=>part.startsWith('.')||part==='node_modules')||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
async function test(fn){
 const browser=await pw.chromium.launch({channel:'msedge',headless:true});
 try{
 await new Promise(ok=>app.listen(0,'127.0.0.1',ok));
 const url='http://127.0.0.1:'+app.address().port+'/music/';
 for(const [width,height] of [[1366,768],[390,844],[844,390],[360,720]]){
 const mobile=width<900;
 const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,locale:'zh-CN',acceptDownloads:true});
 const problems=[];
 page.on('pageerror',e=>{console.error('PAGE ERROR',e);problems.push(e.message)});
 page.on('response',res=>{if(res.status()>=400)console.log('HTTP error',res.url(),res.status())});
 page.on('dialog',dialog=>dialog.accept());
 page.setDefaultTimeout(4500);
 const snapshot=async(label='main')=>{await page.waitForTimeout(300);await page.screenshot({path:path.join(__dirname,width+'-'+label+'.png')});
 const layout=await page.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,text:document.body.innerText.slice(0,110),clips:[...document.querySelectorAll('button')].filter(x=>x.offsetWidth&&x.scrollWidth>x.clientWidth+3).map(x=>x.innerText.slice(0,18))}));
 console.log(label,width,JSON.stringify(layout));
 if(layout.width>layout.viewport+2)problems.push('Page overflow '+layout.width);
 };
 try{
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await fn({page,width,height,snapshot,problems,url,mobile});
 assert.deepEqual(problems,[]);
 console.log('PASS',width);
 } catch(e){console.error('FAIL',width,e);process.exitCode=1;await snapshot('failure')}
 await page.context().close();
 }
 }finally{await browser.close();app.close()}
}
module.exports={tone,test,assert,dir};
if(require.main===module)test(async({snapshot})=>snapshot())


