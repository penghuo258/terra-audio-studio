const {test,assert}=require('./harness.cjs')
test(async({page:p,snapshot,width})=>{
const tap=s=>p.locator(s).first().click(),go=k=>tap('#hub [data-h="'+k+'"]')
await snapshot('v4');await tap('#scene');await snapshot('settings')
await p.locator('#pic').setInputFiles(require('path').join(require('./harness.cjs').dir,'512.png'))
const photo=()=>p.waitForFunction(()=>document.querySelector('#studio').style.getPropertyValue('--img').includes('blob:'))
await photo();await p.reload();await photo();await tap('#scene');await go('indoor');await p.waitForFunction(()=>!document.querySelector('#studio').style.getPropertyValue('--img'));await go('start')
await tap('#dock [data-h=tasks]');await p.fill('#taskText','副歌混音');await tap('#addTask button');await tap('.task button');await go('toggle');await snapshot('timer');await go('start')
await p.reload();await tap('#watch');await go('toggle');await go('next');await go('tasks');await go('map');await snapshot('map');await go('go3');await p.waitForSelector('#band0');await tap('#eqDone')
await tap('#dock [data-h=home]');await snapshot('home');await go('lang');await go('start')
})

