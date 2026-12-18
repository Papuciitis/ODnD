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
  const root=path.resolve(__dirname,'../..'),output=path.join(root,'.qa');
  await fsp.mkdir(output,{recursive:true});
  const directory=await fsp.mkdtemp(path.join(output,'saved-preview-'));
  const releases=[],errors=[];
  let browser,app,page;
  try {
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const options={headless:true};
    if(!fs.existsSync(chromium.executablePath())) {
      options.executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file=>fs.existsSync(file));
      if(!options.executablePath)throw new Error('Install a Playwright browser with npx playwright install chromium.');
    }
    browser=await chromium.launch(options);
    const setup=await browser.newPage();
    const dataUrl=await setup.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=800;canvas.height=600;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#4b9cbb';ctx.fillRect(0,0,800,600);
      return canvas.toDataURL('image/png');
    });
    await setup.close();
    async function create(name) {
      const response=await fetch(app.url+'/api/rooms',{method:'POST',body:JSON.stringify({name,ownerName:'DM'})});
      assert.equal(response.status,201);return response.json();
    }
    const first=await create('Map campaign'),second=await create('Second campaign');
    const guestKey='e'.repeat(64),service=app.services.get(first.view.id);
    const guest=await service.join(guestKey,'Scout');
    const scout=guest.scene.tokens.find(token=>token.ownerId===guest.self.id);
    for(const token of (await service.read()).scene.tokens)if(token.id!==scout.id)await service.command(first.key,{type:'token.delete',id:token.id});
    await service.uploadMap(first.key,{dataUrl,width:800,height:600});
    await service.command(first.key,{type:'scene.grid',showGrid:false});
    await service.command(first.key,{type:'fog.paint',cells:Array.from({length:191},(_,index)=>index),reveal:true});
    await service.command(first.key,{type:'token.update',id:scout.id,name:'Scout marker',color:'#d23b30'});
    await service.command(first.key,{type:'token.move',id:scout.id,x:125,y:125,force:true});
    await service.command(first.key,{type:'token.add',token:{name:'Hidden sentinel',kind:'monster',x:325,y:125,hidden:true}});
    await service.command(first.key,{type:'trap.save',trap:{name:'Secret needle trap',shape:'circle',x:675,y:125,size:2.5,unit:'ft',width:5,coneAngle:60,angle:0,hidden:true,revealOnTrigger:false,action:{type:'message',text:'Secret trap effect'}}});
    await service.command(first.key,{type:'combat.set',id:scout.id,value:25});
    await service.command(first.key,{type:'combat.start'});
    const record=(room,key=room.key,role='dm')=>({id:room.view.id,key,server:app.url,name:room.view.name,role});
    const offline={...record(second),server:'https://offline.example.test',name:'Unavailable campaign'};
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    await context.addInitScript(records=>localStorage.setItem('vara.tabletop.sessions.v1',JSON.stringify(records)),[record(first),record(second),offline]);
    page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
    const requests=[],sockets=[];
    page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api/'))requests.push({method:request.method(),url:request.url()});});
    page.on('websocket',socket=>sockets.push(socket.url()));
    await page.route('https://offline.example.test/**',route=>route.abort('failed'));
    await page.goto(app.url+'/tabletop/');
    const row=(target,name)=>target.locator('.saved-table-row').filter({has:target.locator('.saved-table strong',{hasText:name})});
    const a=row(page,'Map campaign'),b=row(page,'Second campaign'),unavailable=row(page,'Unavailable campaign');
    const ready=async current=>{
      await current.locator('.saved-preview-canvas').waitFor({state:'visible'});
      await current.locator('.saved-preview-status').waitFor({state:'hidden'});
      await current.locator('.saved-preview-canvas').evaluate(canvas=>new Promise(resolve=>requestAnimationFrame(()=>resolve(canvas.width))));
    };
    const lobby=async target=>{
      assert(await target.locator('#lobby').isVisible());assert(await target.locator('#game').isHidden());
      assert.equal(new URL(target.url()).hash,'','A preview must not change the active room URL.');
    };
    const noOverflow=async target=>assert(await target.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'The saved preview must not overflow the viewport.');
    // Sample the fitted map at scene coordinates; all fixture cells are uniform
    // blue except the opaque player fog and the placed tokens/trap.
    const pixel=async(current,x,y)=>current.locator('.saved-preview-canvas').evaluate((canvas,point)=>{
      const rect=canvas.getBoundingClientRect(),width=rect.width,height=rect.height;
      const zoom=Math.min((width-24)/800,(height-24)/600),ratio=canvas.width/width;
      const px=((width-800*zoom)/2+point.x*zoom)*ratio,py=((height-600*zoom)/2+point.y*zoom)*ratio;
      return [...canvas.getContext('2d').getImageData(Math.round(px),Math.round(py),1,1).data];
    },{x,y});
    const blue=[75,156,187,255];
    const baseline=await service.read();
    await a.locator('.saved-table').focus();await page.keyboard.press('Enter');await ready(a);
    assert.equal(await a.locator('.saved-table').getAttribute('aria-expanded'),'true');
    await lobby(page);assert.equal(sockets.length,0);
    assert.deepEqual(await pixel(a,725,25),blue,'The preview must paint the uploaded image, not the sample map.');
    assert.notDeepEqual(await pixel(a,125,125),blue,'The saved token must be drawn at its current position.');
    assert((await a.locator('.saved-preview-canvas').getAttribute('aria-label')).includes('Scout marker'));
    assert((await a.locator('.saved-preview-caption').innerText()).includes('Map campaign'));
    assert((await a.locator('.saved-preview-caption').innerText()).includes('Round 1 · Scout marker’s turn'),'The preview must identify the saved round and current creature.');
    const canvas=await a.locator('.saved-preview-canvas').boundingBox();
    await page.mouse.move(canvas.x+canvas.width*.4,canvas.y+canvas.height*.4);await page.mouse.down();
    await page.mouse.move(canvas.x+canvas.width*.65,canvas.y+canvas.height*.6);await page.mouse.up();
    await page.mouse.wheel(0,-150);await page.keyboard.press('ArrowRight');
    assert.deepEqual(await service.read(),baseline,'Preview gestures and keyboard input must not edit the campaign.');
    assert(requests.every(request=>request.method==='GET'),'Scene previews must use read-only requests.');
    await noOverflow(page);await page.screenshot({path:path.join(output,'tabletop-saved-preview.png')});
    await a.locator('.saved-table').click();
    assert(await a.locator('.saved-table-preview').isHidden());
    await service.command(first.key,{type:'token.move',id:scout.id,x:225,y:125,force:true});
    await a.locator('.saved-table').click();await ready(a);
    assert.deepEqual(await pixel(a,125,125),blue,'Reopening must clear the old saved token position.');
    assert.notDeepEqual(await pixel(a,225,125),blue,'Reopening must fetch and draw the latest server position.');

    // Hold a real response, switch the selected row, and then release it. A late
    // response must never reopen or replace the newly selected preview.
    async function holdFirstView() {
      const started=deferred(),release=deferred(),finished=deferred();releases.push(release.resolve);
      const pattern=`**/api/rooms/${first.view.id}/view`;
      const handler=async route=>{
        try {const response=await route.fetch();started.resolve();await release.promise;await route.fulfill({response});}
        finally {finished.resolve();}
      };
      await page.route(pattern,handler);return {started,release,finished,pattern,handler};
    }
    await a.locator('.saved-table').click();
    const stale=await holdFirstView();await a.locator('.saved-table').click();await stale.started.promise;
    await b.locator('.saved-table').click();await ready(b);stale.release.resolve();await stale.finished.promise;
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
    assert(await a.locator('.saved-table-preview').isHidden());
    assert.equal(await b.locator('.saved-preview-caption strong').innerText(),'Second campaign');
    await page.unroute(stale.pattern,stale.handler);await lobby(page);assert.equal(sockets.length,0);

    // Open table has its own asynchronous health/view requests. Changing the
    // selected table while those requests are pending must cancel that entry.
    await a.locator('.saved-table').click();await ready(a);
    const delayedOpen=await holdFirstView();await a.getByRole('button',{name:'Open table',exact:true}).click();
    await delayedOpen.started.promise;await b.locator('.saved-table').click();await ready(b);
    delayedOpen.release.resolve();await delayedOpen.finished.promise;
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
    await lobby(page);assert.equal(sockets.length,0,'A stale Open table request must not connect the previously selected room.');
    assert.equal(await b.locator('.saved-table').getAttribute('aria-expanded'),'true');
    await page.unroute(delayedOpen.pattern,delayedOpen.handler);

    await unavailable.locator('.saved-table').click();
    await unavailable.locator('.saved-preview-status').filter({hasText:'Preview unavailable.'}).waitFor();
    await lobby(page);
    const retry=unavailable.getByRole('button',{name:'Open table',exact:true});
    assert(await retry.isEnabled());assert(await unavailable.locator('.saved-table-remove').isEnabled());
    for(let attempt=0;attempt<2;attempt++) {
      await retry.click();await page.locator('#lobby-error').filter({hasText:'Could not reach the game server'}).waitFor();
      await page.waitForFunction(()=>!document.querySelector('.saved-table-preview:not([hidden]) .button').disabled);
      await lobby(page);
    }
    page.once('dialog',dialog=>dialog.accept());await unavailable.locator('.saved-table-remove').click();
    await unavailable.waitFor({state:'hidden'});assert.equal(sockets.length,0);
    assert.equal((await (await fetch(`${app.url}/api/rooms/${second.view.id}/view`,{headers:{Authorization:`Bearer ${second.key}`}})).json()).name,'Second campaign','Removing an unavailable save must preserve the real room.');

    // A player's preview uses their saved credentials and the server's filtered
    // scene. Verify both private names and the rasterized concealed map cell.
    const playerContext=await browser.newContext({viewport:{width:390,height:844}});
    await playerContext.addInitScript(record=>localStorage.setItem('vara.tabletop.sessions.v1',JSON.stringify([record])),record(first,guestKey,'player'));
    const player=await playerContext.newPage();player.on('pageerror',error=>errors.push(error.message));
    let playerSockets=0;player.on('websocket',()=>playerSockets++);
    const responses=[];player.on('response',response=>{if(response.url().endsWith(`/api/rooms/${first.view.id}/view`))responses.push(response);});
    await player.goto(app.url+'/tabletop/');const playerRow=row(player,'Map campaign');
    await playerRow.locator('.saved-table').focus();await player.keyboard.press('Space');await ready(playerRow);
    await lobby(player);assert.equal(playerSockets,0);await noOverflow(player);
    const playerLabel=await playerRow.locator('.saved-preview-canvas').getAttribute('aria-label');
    assert(playerLabel.includes('Scout marker'));assert(!playerLabel.includes('Hidden sentinel'));
    assert((await playerRow.locator('.saved-preview-caption').innerText()).includes('Round 1 · Scout marker’s turn'));
    assert(!(await playerRow.innerText()).includes('Secret needle trap'));
    assert.equal(responses.length,1);
    const publicView=await responses[0].json();
    assert(!JSON.stringify(publicView).includes('Hidden sentinel'));
    assert(!JSON.stringify(publicView).includes('Secret needle trap'));
    assert.deepEqual(await pixel(playerRow,775,575),[0,0,0,255],'Player previews must paint unrevealed cells with the opaque individual-vision mask.');
    assert.deepEqual(await pixel(playerRow,725,25),blue,'Revealed player map cells must retain the uploaded image.');
    await player.screenshot({path:path.join(output,'tabletop-saved-preview-mobile.png'),fullPage:true});
    await playerContext.close();

    // Explicit entry, after preview selection, reconnects only the chosen room.
    await b.locator('.saved-table').click();await ready(b);
    await b.getByRole('button',{name:'Open table',exact:true}).click();
    await page.locator('#game-status').filter({hasText:'Local preview connected'}).waitFor();
    assert(await page.locator('#lobby').isHidden());
    assert.equal(await page.locator('#session-title').innerText(),'Second campaign');
    assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('room'),second.view.id);
    assert.equal(sockets.length,1);assert(sockets[0].includes(`/api/rooms/${second.view.id}/socket`));
    assert.deepEqual(errors,[]);
  } catch(error) {
    if(page && !page.isClosed())await page.screenshot({path:path.join(output,'tabletop-saved-preview-failure.png'),fullPage:true}).catch(()=>{});
    throw error;
  } finally {
    for(const release of releases)release();
    if(browser)await browser.close();if(app)await app.close();
    assert(path.resolve(directory).startsWith(path.resolve(output)+path.sep));
    await fsp.rm(directory,{recursive:true,force:true});
  }
  console.log('Saved preview browser QA passed: uploaded map, latest positions and current turn, read-only lobby, player privacy/fog, desktop/mobile, stale preview/Open races, offline retry/removal and explicit room entry.');
})().catch(error=>{console.error(error);process.exitCode=1;});
