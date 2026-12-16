const {test,assert}=require('./harness.cjs');
test(async({page:p,mobile,width,snapshot})=>{
 p.setDefaultTimeout(8500);
 const $=s=>p.locator(s).first();
 const tap=async(s,o)=>{
   if(await $('.news-card.visible').count()&&!(await $('dialog[open]').count()))await $('.news-card.visible').click({timeout:750}).catch(()=>{});
   await (mobile?$(s).tap(o):$(s).click(o))
 };
 const eq=()=>p.evaluate(()=>engine.tracks[0].eq);
 const master=()=>p.evaluate(()=>engine.master);
 const vols=()=>p.evaluate(()=>engine.tracks.map(t=>t.volume));
 const reload=async()=>{await p.waitForFunction(()=>document.querySelector('#state').textContent.includes('已自动'));await p.reload();await p.waitForFunction(()=>document.querySelector('.news-headline').textContent.includes('恢复'))};
 const play=()=>p.waitForFunction(()=>engine.playing&&engine.peak()>.0001);
 const flat=[0,0,0,0,0,0,0],clear=[-3,-1,-1.5,1,2,1,.5];
 await snapshot('v3');await tap('#equalize');
 assert.equal(await p.locator('#lab input').count(),7);
 await tap('#band0',{position:{x:12,y:22}});
 assert((await eq())[0]>1);
 await tap('#clarity');assert.deepEqual(await eq(),clear);
 await tap('#eqPlay');await play();await tap('#isolate');assert(await p.evaluate(()=>engine.tracks[0].solo));
 await snapshot('eq-live');
 const fft=await p.evaluate(()=>Math.max(...engine.spectrum()));console.log('Spectrum peak',fft);assert(Number.isFinite(fft)&&fft>-100);
 await tap('#isolate');await tap('#compare');assert(await $('#band0').isDisabled());assert.equal(+await $('#band0').inputValue(),0);
 await tap('#compare');assert.equal(+await $('#band0').inputValue(),-3);
 await tap('#flat');assert.deepEqual(await eq(),flat);await tap('#bass');assert.equal((await eq())[0],3);
 await tap('#soft');assert.equal((await eq())[6],-3);await tap('#clarity');await tap('#eqPlay');await tap('#eqDone');
 await reload();assert.deepEqual(await eq(),clear);
 await tap('.head .m');const initial=await vols();
 await tap('#balance');await tap('#measureStems');await $('#tryGain').waitFor();
 assert.equal(await p.locator('.results .result').count(),3);
 await snapshot('lufs');await tap('#tryGain');await play();assert.deepEqual(await vols(),initial);
 await tap('#tryGain');await tap('#hear');await tap('#applyGain');
 const proposed=await vols();console.log('Proposed',proposed);assert.notDeepEqual(proposed,initial);assert.equal(proposed[0],initial[0]);
 await tap('#undo');assert.deepEqual(await vols(),initial);await tap('#redo');assert.deepEqual(await vols(),proposed);
 await tap('#balance');await tap('#measureMaster');await $('#target').waitFor({timeout:30000});
 const readings=await p.locator('.readings b').allTextContents();console.log('master',readings);assert(readings.every(s=>Number.isFinite(+s)));
 const old=await master();await $('#target').selectOption('-23');
 await snapshot('mix-master');
 if(await $('#hearMaster').count()){await tap('#hearMaster');await play();await tap('#hearMaster');await tap('#pauseMaster')}
 await tap('#applyMaster');const value=await master();assert.notEqual(value,old);
 await tap('#undo');assert.equal(await master(),old);await tap('#redo');assert.equal(await master(),value);
 await tap('#play');await play();await tap('#play');
 await reload();assert.equal(await master(),value);assert.deepEqual(await vols(),proposed);assert.deepEqual(await eq(),clear);
});

