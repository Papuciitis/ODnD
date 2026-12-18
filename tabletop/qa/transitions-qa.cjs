const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
let chromium;
try {({chromium}=require('playwright'));}
catch {({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

(async()=>{
  const {createLocalServer}=await import('../server/local.mjs');
  const {socketServer}=await import('../../tests/helpers/tabletop-runtime.mjs');
  const root=path.resolve(__dirname,'../..'),output=path.join(root,'.qa');await fsp.mkdir(output,{recursive:true});
  const directory=await fsp.mkdtemp(path.join(output,'transitions-')),issues=[],errors=[],releases=[];
  let browser,app;
  try {
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const options={headless:true};
    if(!fs.existsSync(chromium.executablePath()))options.executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file=>fs.existsSync(file));
    browser=await chromium.launch(options);
    async function create(name) {
      const response=await fetch(app.url+'/api/rooms',{method:'POST',body:JSON.stringify({name,ownerName:'DM'})});
      assert.equal(response.status,201);return response.json();
    }
    const record=room=>({id:room.view.id,key:room.key,server:app.url,name:room.view.name,role:'dm'});
    async function routeModules(page) {
      // Expose only this fresh QA page's board for map ownership assertions.
      // Product code and the on-disk build are unchanged.
      await page.route('**/tabletop/app.mjs',async route=>{
        const code=process.env.ODND_TABLETOP_QA_SOURCE==='1'?fs.readFileSync(path.join(root,'tabletop/web/app.mjs'),'utf8'):await (await route.fetch()).text();
        await route.fulfill({contentType:'text/javascript',body:code.replace('const board=new MapBoard(','const board=globalThis.qaMainBoard=new MapBoard(')});
      });
      if(process.env.ODND_TABLETOP_QA_SOURCE==='1')for(const name of ['client.mjs','saved-table-preview.mjs','board.mjs'])
        await page.route('**/tabletop/'+name,route=>route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'tabletop/web',name),'utf8')}));
    }
    async function pageFor(rooms,active=null) {
      const context=await browser.newContext({viewport:{width:1440,height:1000}});
      await context.addInitScript(records=>localStorage.setItem('vara.tabletop.sessions.v1',JSON.stringify(records)),rooms.map(record));
      const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
      await routeModules(page);
      await page.goto(app.url+'/tabletop/'+(active?'#room='+active.view.id:''));
      if(active)await ready(page);else await page.locator('#create-game:enabled').waitFor();
      return {page,context};
    }
    async function ready(page){await page.locator('#game-status').filter({hasText:'Local preview connected'}).waitFor();}
    async function leave(page){await page.locator('#game-settings').click();await page.locator('#leave-game').click();await page.locator('#lobby').waitFor({state:'visible'});}
    async function openSaved(page,room){
      const row=page.locator('.saved-table-row').filter({has:page.locator('.saved-table strong',{hasText:room.view.name})});
      await row.locator('.saved-table').click();await row.locator('.saved-preview-status').waitFor({state:'hidden'});
      await row.getByRole('button',{name:'Open table',exact:true}).click();await ready(page);
    }
    async function hold(page,pattern,accept) {
      const gate=deferred(),started=deferred(),finished=deferred();let count=0;
      releases.push(()=>gate.resolve());
      await page.route(pattern,async route=>{
        if(!accept(route.request()))return route.continue();
        count++;const response=await route.fetch();started.resolve();await gate.promise;
        await route.fulfill({response});finished.resolve();
      });
      return {started:started.promise,release:()=>gate.resolve(),finished:finished.promise,count:()=>count};
    }
    const frames=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    // A normal second click during a slow Add acknowledgement must not create a second token.
    {
      const room=await create('Duplicate Add'),{page,context}=await pageFor([room],room);
      const wait=await hold(page,'**/api/rooms/*/command',request=>request.postDataJSON().type==='token.add');
      await page.locator('#add-token').click();await page.locator('#new-token-name').fill('Single intended token');
      const submit=page.getByRole('button',{name:'Place token',exact:true});await submit.click();await wait.started;
      if(await submit.isEnabled())await submit.click();
      wait.release();await wait.finished;await page.locator('#save-status').filter({hasText:'All changes saved'}).waitFor();
      const actual=(await app.services.get(room.view.id).read()).scene.tokens.filter(token=>token.name==='Single intended token').length;
      if(actual!==1)issues.push(`One Add action created ${actual} tokens while its first acknowledgement was pending.`);
      await context.close();
    }
    // An old command must not make a newly opened, idle table appear unsaved.
    {
      const a=await create('Old pending table'),b=await create('New idle table'),{page,context}=await pageFor([a,b],a);
      const wait=await hold(page,'**/api/rooms/*/command',request=>request.postDataJSON().type==='token.add');
      await page.locator('#add-token').click();await page.getByRole('button',{name:'Place token',exact:true}).click();await wait.started;
      await page.keyboard.press('Escape');await leave(page);await openSaved(page,b);
      const status=await page.locator('#save-status').innerText();
      if(status!=='All changes saved')issues.push(`An idle replacement table shows '${status}' for a command belonging to the old table.`);
      wait.release();await wait.finished;await frames(page);
      assert.equal(await page.locator('#session-title').innerText(),b.view.name);
      await context.close();
    }
    // Export completion belongs to its initiating room, including a late error.
    for(const outcome of ['success','failure']) {
      const a=await create('Abandoned export '+outcome),b=await create('Export replacement '+outcome),{page,context}=await pageFor([a,b],a);
      const gate=deferred(),started=deferred(),finished=deferred();let downloads=0;
      releases.push(()=>gate.resolve());page.on('download',()=>downloads++);
      await page.evaluate(()=>{
        globalThis.qaBackupDownloadClicks=0;globalThis.qaExportSettled=false;
        const button=document.getElementById('export-campaign'),exportHandler=button.onclick;
        button.onclick=async function(event){try{return await exportHandler.call(this,event);}finally{globalThis.qaExportSettled=true;}};
        document.addEventListener('click',event=>{if(event.target instanceof HTMLAnchorElement && event.target.download.endsWith('-campaign.json'))globalThis.qaBackupDownloadClicks++;},true);
      });
      await page.route(`**/api/rooms/${a.view.id}/backup`,async route=>{
        const response=await route.fetch();assert.equal(response.status(),200);started.resolve();await gate.promise;
        if(outcome==='success')await route.fulfill({response});
        else await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Abandoned backup request failed.'})});
        finished.resolve();
      });
      await page.locator('#game-settings').click();await page.locator('#export-campaign').click();await started.promise;
      await page.locator('#leave-game').click();await page.locator('#lobby').waitFor({state:'visible'});await openSaved(page,b);
      gate.resolve();await finished.promise;await page.waitForFunction(()=>globalThis.qaExportSettled);await frames(page);
      if(downloads || await page.evaluate(()=>globalThis.qaBackupDownloadClicks))issues.push(`An abandoned export ${outcome} started a download in its replacement table.`);
      const toast=await page.locator('#toast').innerText();
      if(await page.locator('#toast').isVisible() && /Campaign backup download started|Abandoned backup request failed/.test(toast))issues.push(`An abandoned export ${outcome} notified its replacement table: ${toast}`);
      assert.equal(await page.locator('#session-title').innerText(),b.view.name);
      await context.close();
    }
    for(const action of ['create','join']) {
      const chosen=await create('Chosen after '+action),destination=action==='join'?await create('Abandoned join'):null;
      const {page,context}=await pageFor([chosen]);
      const wait=await hold(page,action==='create'?'**/api/rooms':'**/api/rooms/*/join',request=>request.method()==='POST');
      await page.locator('#nickname').fill('QA player');
      if(action==='create'){await page.locator('#new-game-name').fill('Abandoned create');await page.locator('#create-game').click();}
      else {await page.locator('#join-tab').click();await page.locator('#join-code').fill(app.url+'/tabletop/#room='+destination.view.id);await page.locator('#join-game').click();}
      await wait.started;await openSaved(page,chosen);wait.release();await wait.finished;await frames(page);
      const title=await page.locator('#session-title').innerText();
      if(title!==chosen.view.name)issues.push(`A late ${action} response replaced '${chosen.view.name}' with '${title}'.`);
      await context.close();
    }
    // A startup invitation lookup is an entry intent too: a newer explicit
    // choice must win while its original saved-room response is still pending.
    {
      const old=await create('Old startup invitation'),context=await browser.newContext({viewport:{width:1440,height:1000}});
      await context.addInitScript(saved=>localStorage.setItem('vara.tabletop.sessions.v1',JSON.stringify([saved])),record(old));
      const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
      await routeModules(page);
      const wait=await hold(page,`**/api/rooms/${old.view.id}/view`,()=>true);
      await page.goto(app.url+'/tabletop/?startup=transition#room='+old.view.id);await wait.started;
      await page.locator('#create-tab').click();await page.locator('#nickname').fill('QA DM');await page.locator('#new-game-name').fill('Explicit startup replacement');
      await page.locator('#create-game').click();await ready(page);wait.release();await wait.finished;await frames(page);
      const title=await page.locator('#session-title').innerText();
      if(title!=='Explicit startup replacement')issues.push(`A late startup invitation replaced the explicit new table with '${title}'.`);
      await context.close();
    }
    // The persistent board must drop its previous room image before either
    // returning to the lobby or drawing a scene whose new asset is still loading.
    {
      const a=await create('Previous scene image'),b=await create('Held replacement scene'),{page,context}=await pageFor([a,b],a);
      await page.waitForFunction(()=>globalThis.qaMainBoard.image?.complete);
      const dataUrl=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=120;return canvas.toDataURL('image/png');});
      const response=await fetch(app.url+`/api/rooms/${b.view.id}/map`,{method:'POST',headers:{Authorization:'Bearer '+b.key},body:JSON.stringify({dataUrl,width:120,height:120})});
      assert.equal(response.status,200);const uploaded=await response.json();
      await leave(page);
      if(!await page.evaluate(()=>globalThis.qaMainBoard.image===null))issues.push('The board retained the previous scene image after Back.');
      const row=page.locator('.saved-table-row').filter({has:page.locator('.saved-table strong',{hasText:b.view.name})});
      await row.locator('.saved-table').click();await row.locator('.saved-preview-status').waitFor({state:'hidden'});
      const wait=await hold(page,`**/api/rooms/${b.view.id}/assets/${uploaded.scene.mapAsset}`,()=>true);
      await row.getByRole('button',{name:'Open table',exact:true}).click();await wait.started;await ready(page);
      if(!await page.evaluate(()=>globalThis.qaMainBoard.image===null))issues.push('A replacement scene drew with the previous room image while its own asset was pending.');
      wait.release();await wait.finished;await page.waitForFunction(()=>globalThis.qaMainBoard.image?.complete);
      await context.close();
    }
    // Discrete movement intent must wait for acknowledged positions, rather than
    // sending the same stale destination three times during a slow first move.
    {
      const room=await create('Queued keyboard movement'),{page,context}=await pageFor([room],room);
      const token=room.view.scene.tokens.find(token=>token.kind==='hero'),step=room.view.scene.gridSize;
      await page.locator(`#tokens-list [data-token-id="${token.id}"]`).click();
      const gate=deferred(),started=deferred(),completed=deferred(),moves=[];let replies=0;
      releases.push(()=>gate.resolve());
      await page.route('**/api/rooms/*/command',async route=>{
        const command=route.request().postDataJSON();if(command.type!=='token.move')return route.continue();
        moves.push(command);if(moves.length===1){started.resolve();await gate.promise;}await route.continue();
      });
      page.on('response',async response=>{if(response.url().endsWith('/command') && response.request().postDataJSON()?.type==='token.move'){
        await response.finished();if(++replies===3)completed.resolve();
      }});
      await page.locator('#map-canvas').focus();await page.keyboard.press('ArrowRight');await started.promise;
      await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');gate.resolve();
      let timeout;
      try{await Promise.race([completed.promise,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Three discrete keyboard moves did not complete.')),10000);})]);}
      finally{clearTimeout(timeout);}
      await frames(page);
      const position=count=>({x:token.x+count*step,y:token.y,z:token.mobility.z});
      assert.equal(moves.length,3);
      moves.forEach((move,i)=>{
        assert.equal(move.id,token.id);
        assert.deepEqual(move.expectedStart,position(i));
        assert.deepEqual(move.points,[position(i),position(i+1)],'Each ArrowRight must start at the last accepted destination.');
      });
      const result=await fetch(app.url+'/api/rooms/'+room.view.id+'/view',{headers:{Authorization:'Bearer '+room.key}});
      assert.equal(result.status,200);
      const saved=(await result.json()).scene.tokens.find(row=>row.id===token.id);
      assert.deepEqual({x:saved.x,y:saved.y,z:saved.mobility.z},position(3));
      await context.close();
    }
    // Image decoding is asynchronous too: navigation abandons preparation before any upload is sent.
    {
      const a=await create('Old map preparation'),b=await create('New map table'),{page,context}=await pageFor([a,b],a);
      const image=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=120;return canvas.toDataURL('image/png');});
      await page.evaluate(()=>{
        const original=createImageBitmap;let release;const gate=new Promise(resolve=>release=resolve);
        globalThis.qaReleaseBitmap=release;globalThis.qaBitmapStarted=false;globalThis.qaBitmapCompleted=false;
        globalThis.createImageBitmap=async(...args)=>{globalThis.qaBitmapStarted=true;await gate;const image=await original(...args);globalThis.qaBitmapCompleted=true;return image;};
      });
      let uploads=0;page.on('request',request=>{if(request.method()==='POST' && request.url().endsWith('/map'))uploads++;});
      await page.locator('#map-upload').setInputFiles({name:'prepared-map.png',mimeType:'image/png',buffer:Buffer.from(image.split(',')[1],'base64')});
      await page.waitForFunction(()=>globalThis.qaBitmapStarted);await leave(page);await openSaved(page,b);
      await page.evaluate(()=>globalThis.qaReleaseBitmap());
      await page.waitForFunction(()=>globalThis.qaBitmapCompleted);
      await page.waitForFunction(()=>document.querySelector('#map-upload').value==='');await frames(page);
      if(uploads)issues.push('An image prepared for an abandoned session was uploaded after opening another table.');
      if((await page.locator('#toast').innerText()).includes('Map uploaded'))issues.push('The replacement table showed a success notification for an abandoned map upload.');
      await context.close();
    }
    const result={issues,pageErrors:errors};await fsp.writeFile(path.join(output,'transitions-results.json'),JSON.stringify(result,null,2));
    console.log(JSON.stringify(result));assert.deepEqual(issues,[]);assert.deepEqual(errors,[]);
  } catch(error) {
    if(browser)for(const context of browser.contexts())for(const page of context.pages())if(!page.isClosed())await page.screenshot({path:path.join(output,'transitions-failure.png'),fullPage:true}).catch(()=>{});
    throw error;
  } finally {
    for(const release of releases)release();if(browser)await browser.close();if(app)await app.close();
    assert(path.resolve(directory).startsWith(path.resolve(output)+path.sep));await fsp.rm(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
