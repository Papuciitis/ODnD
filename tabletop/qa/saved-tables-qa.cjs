const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
let chromium;
try {({chromium}=require('playwright'));}
catch {({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}

(async()=>{
  const {createLocalServer}=await import('../server/local.mjs');
  const {socketServer}=await import('../../tests/helpers/tabletop-runtime.mjs');
  const root=path.resolve(__dirname,'../..'),output=path.join(root,'.qa');
  await fsp.mkdir(output,{recursive:true});
  const directory=await fsp.mkdtemp(path.join(output,'saved-tables-'));
  let browser,app;
  try {
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const create=async name=>(await (await fetch(app.url+'/api/rooms',{
      method:'POST',body:JSON.stringify({name,ownerName:'DM'})})).json());
    const doomed=await create('Delete table QA'),survivor=await create('Other saved table');
    const guestKey='a'.repeat(64);
    await fetch(`${app.url}/api/rooms/${survivor.view.id}/join`,{method:'POST',body:JSON.stringify({key:guestKey,name:'Player'})});
    const options={headless:true};
    if(!fs.existsSync(chromium.executablePath())) {
      options.executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file=>fs.existsSync(file));
      if(!options.executablePath)throw new Error('Install a Playwright browser with npx playwright install chromium.');
    }
    browser=await chromium.launch(options);
    const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const records=[
      {id:doomed.view.id,key:doomed.key,server:app.url,name:doomed.view.name,role:'dm'},
      {id:survivor.view.id,key:guestKey,server:app.url,name:survivor.view.name,role:'player'},
      {id:doomed.view.id,key:doomed.key,server:'https://offline.example.test',name:'Old server table',role:'dm'}
    ];
    await page.addInitScript(records=>localStorage.setItem('vara.tabletop.sessions.v1',JSON.stringify(records)),records);
    await page.goto(app.url+'/tabletop/');
    await page.locator('#saved-games .saved-table-row').first().waitFor();
    assert.equal(await page.locator('#saved-games .saved-table-row').count(),3);
    const row=name=>page.locator('.saved-table-row').filter({has:page.locator('.saved-table strong',{hasText:name})});
    assert.equal(await row('Other saved table').locator('.saved-table-delete').count(),0,'Players must not receive a server deletion button.');
    let deleteRequests=0;
    page.on('request',request=>{if(request.method()==='DELETE')deleteRequests++;});
    page.once('dialog',dialog=>{assert(dialog.message().includes('Delete table QA'));return dialog.dismiss();});
    await row('Delete table QA').locator('.saved-table-delete').click();
    assert.equal(deleteRequests,0);assert.equal(await row('Delete table QA').count(),1);
    const campaign=`**/api/rooms/${doomed.view.id}/campaign`;
    await page.route(campaign,route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Test server unavailable'})}));
    page.once('dialog',dialog=>dialog.accept());await row('Delete table QA').locator('.saved-table-delete').click();
    await page.locator('#lobby-error').filter({hasText:'Test server unavailable'}).waitFor();
    assert.equal(await row('Delete table QA').count(),1,'Failed deletion must preserve the saved entry.');
    assert.equal((await (await fetch(`${app.url}/api/rooms/${doomed.view.id}/view`,{headers:{Authorization:`Bearer ${doomed.key}`}})).json()).name,'Delete table QA');
    await page.unroute(campaign);
    await page.screenshot({path:path.join(output,'tabletop-saved-tables.png')});
    page.once('dialog',dialog=>dialog.accept());await row('Delete table QA').locator('.saved-table-delete').click();
    await row('Delete table QA').waitFor({state:'hidden'});
    assert.equal((await fetch(`${app.url}/api/rooms/${doomed.view.id}/view`,{headers:{Authorization:`Bearer ${doomed.key}`}})).status,404);
    assert.equal(await row('Old server table').count(),1,'Records from other servers must remain untouched.');
    const beforeForget=deleteRequests;
    page.once('dialog',dialog=>{assert(dialog.message().includes('table stays on the server'));return dialog.accept();});
    await row('Other saved table').locator('.saved-table-remove').click();await row('Other saved table').waitFor({state:'hidden'});
    assert.equal(deleteRequests,beforeForget,'Removing a player save must not delete the server table.');
    assert.equal((await fetch(`${app.url}/api/rooms/${survivor.view.id}/view`,{headers:{Authorization:`Bearer ${guestKey}`}})).status,200);
    page.once('dialog',dialog=>dialog.accept());await row('Old server table').locator('.saved-table-remove').click();
    await row('Old server table').waitFor({state:'hidden'});
    assert.equal(deleteRequests,beforeForget,'An offline record can be removed without contacting its server.');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('vara.tabletop.sessions.v1'))),[]);
    assert.deepEqual(errors,[]);
    console.log('Saved tables browser QA passed: cancel, server failure, DM deletion, player removal and offline removal.');
  } finally {
    if(browser)await browser.close();if(app)await app.close();
    assert(path.resolve(directory).startsWith(path.resolve(output)+path.sep));
    await fsp.rm(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
