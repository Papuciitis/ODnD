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
  const directory=await fsp.mkdtemp(path.join(output,'dialog-dismiss-'));
  let browser,app,page;
  let releaseCatalog=()=>{},releaseSave=()=>{};
  const errors=[],mutations=[],results=[],issues=[];
  try {
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const response=await fetch(app.url+'/api/rooms',{
      method:'POST',body:JSON.stringify({name:'Dialog dismissal QA',ownerName:'DM'})});
    assert.equal(response.status,201);
    const created=await response.json(),service=app.services.get(created.view.id);
    const roomFile=path.join(directory,created.view.id,'room.json');
    const options={headless:true};
    if(!fs.existsSync(chromium.executablePath())) {
      options.executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file=>fs.existsSync(file));
      if(!options.executablePath)throw new Error('Install a Playwright browser with npx playwright install chromium.');
    }
    browser=await chromium.launch(options);
    const context=await browser.newContext({viewport:{width:1440,height:1000}});
    await context.addInitScript(record=>localStorage.setItem('vara.tabletop.sessions.v1',JSON.stringify([record])),{
      id:created.view.id,key:created.key,server:app.url,name:created.view.name,role:'dm'});
    page=await context.newPage();
    const catalogGate=new Promise(resolve=>{releaseCatalog=resolve;});
    const catalogRequest=page.waitForRequest(request=>new URL(request.url()).pathname==='/data/catalog-manifest.json');
    catalogRequest.catch(()=>{});
    await page.route('**/data/catalog-manifest.json',async route=>{await catalogGate;await route.continue();});
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{
      const url=new URL(request.url());
      if(url.pathname.startsWith('/api/rooms/') && !['GET','HEAD'].includes(request.method()))
        mutations.push({method:request.method(),path:url.pathname.replace(created.view.id,'room'),type:request.postDataJSON()?.type});
    });
    let navigation=0;
    async function enterOwnRoom(){
      await page.goto(`${app.url}/tabletop/?dialogQA=${++navigation}#room=${created.view.id}`);
      await page.locator('#game-status').filter({hasText:'Local preview connected'}).waitFor();
      await page.locator('#save-status').filter({hasText:'All changes saved'}).waitFor();
    }
    async function keyboardFocus(id,backwards=false){
      for(let attempts=0;attempts<150;attempts++) {
        if(await page.evaluate(()=>document.activeElement?.id)===id)return;
        await page.keyboard.press(backwards?'Shift+Tab':'Tab');
      }
      throw new Error('Keyboard navigation did not reach '+id+'.');
    }
    await enterOwnRoom();
    await page.locator('#data-tab-compendium').click();await catalogRequest;
    assert.equal(await page.evaluate(()=>typeof globalThis.PopupDismissal?.bind),'function',
      'The canonical dismissal helper must be available before catalog responses resolve.');
    // Lazy reference loading must not reopen an abandoned tool after leaving.
    await page.locator('#token-dock').getByRole('button',{name:'Actions',exact:true}).click();
    await page.getByRole('menuitem',{name:'Automatic effects',exact:true}).click();
    await page.locator('#game-settings').click();await page.locator('#leave-game').click();
    await page.locator('#lobby').waitFor({state:'visible'});
    releaseCatalog();
    await page.evaluate(()=>import(new URL('sources.mjs',location.href).href).then(module=>module.loadReferences()));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
    assert.equal(await page.locator('#automatic-effect-dialog').evaluate(node=>node.open),false,
      'An effect tool abandoned during catalog loading must not open over the lobby.');
    assert.deepEqual(errors,[],'An abandoned tool must not read a cleared room after its references load.');
    await enterOwnRoom();
    // Keep the entire exit keyboard driven: an outside pointerdown would hide
    // the body-mounted menu before Back and conceal the lifecycle regression.
    await page.locator('#token-dock').getByRole('button',{name:'Actions',exact:true}).click();
    await keyboardFocus('game-settings',true);await page.keyboard.press('Enter');
    await page.locator('#settings-dialog').waitFor({state:'visible'});
    await keyboardFocus('leave-game');await page.keyboard.press('Enter');
    await page.locator('#lobby').waitFor({state:'visible'});
    if(await page.locator('#token-context-menu').isVisible())issues.push('The old token action menu remains visible after keyboard Back to tables.');
    await enterOwnRoom();
    await page.evaluate(()=>document.fonts.ready);
    const persistedBefore=await fsp.readFile(roomFile,'utf8');
    const definitions=[
      {id:'invite-dialog',trigger:'invite-open',close:'Close invitation'},
      {id:'add-dialog',trigger:'add-token',close:'Close new token',field:'new-token-name'},
      {id:'settings-dialog',trigger:'game-settings',close:'Close game settings',field:'rename-game'},
      {id:'adjust-hp-dialog',factory:'TokenTools',menu:'Adjust HP',close:'Close',field:'hp-adjust-amount',value:'7',focus:'map-canvas'},
      {id:'movement-grants-dialog',factory:'AdventureTools',menu:'Travel & height',triggerAfterMenu:'movement-grants',close:'Close',field:'grant-source',extraField:'grant-fly',extraValue:'60',focus:'movement-grants'},
      {id:'automatic-effect-dialog',factory:'AdventureTools',menu:'Automatic effects',close:'Close',field:'effect-name',focus:'map-canvas'}
    ];
    async function open(definition,mobile) {
      if(mobile && definition.id==='add-dialog') {
        if(!await page.locator('body').evaluate(body=>body.classList.contains('campaign-open')))
          await page.locator('#mobile-campaign').click();
        await page.locator('#campaign-tab-table').click();
      } else if(mobile && await page.locator('body').evaluate(body=>body.classList.contains('campaign-open'))) {
        await page.getByRole('button',{name:'Close campaign',exact:true}).click();
      }
      if(definition.menu) {
        await page.locator('#token-dock').getByRole('button',{name:'Actions',exact:true}).click();
        await page.getByRole('menuitem',{name:definition.menu,exact:true}).click();
        if(definition.triggerAfterMenu)await page.locator('#'+definition.triggerAfterMenu).click();
      } else await page.locator('#'+definition.trigger).click();
      const dialog=page.locator('#'+definition.id);
      await dialog.waitFor({state:'visible'});
      const bounds=await dialog.evaluate(node=>{
        const rect=node.getBoundingClientRect();return {left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,
          width:innerWidth,height:innerHeight,horizontalOverflow:node.scrollWidth-node.clientWidth,
          pageOverflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert(bounds.left>=-1 && bounds.top>=-1 && bounds.right<=bounds.width+1 && bounds.bottom<=bounds.height+1,
        `${definition.id} must fit the ${mobile?'mobile':'desktop'} viewport: ${JSON.stringify(bounds)}`);
      assert(bounds.horizontalOverflow<=1 && bounds.pageOverflow<=1,`${definition.id} must not overflow horizontally.`);
      if(definition.field)await page.locator('#'+definition.field).fill(definition.value || 'Unsaved '+definition.id+' '+(mobile?'mobile':'desktop'));
      if(definition.extraField)await page.locator('#'+definition.extraField).fill(definition.extraValue);
      return dialog;
    }
    async function checkFocus(definition,method,mobile) {
      const expected=definition.focus || definition.trigger;
      await page.waitForFunction(id=>{
        const node=document.getElementById(id),box=node?.getBoundingClientRect();
        return document.activeElement===node && node?.isConnected && box?.width>0 && box?.height>0 && getComputedStyle(node).visibility!=='hidden';
      },expected,{timeout:1000}).catch(()=>{});
      const current=await page.evaluate(()=>{
        const node=document.activeElement,box=node?.getBoundingClientRect();return {id:node?.id,tag:node?.tagName,
          visible:!!node?.isConnected && box?.width>0 && box?.height>0 && getComputedStyle(node).visibility!=='hidden'};
      });
      if(current.id!==expected || !current.visible)issues.push(`${definition.id} ${mobile?'mobile':'desktop'} ${method}: expected visible focus on ${expected}, got ${JSON.stringify(current)}.`);
    }
    async function outsidePoint(dialog) {
      await dialog.locator('h2').scrollIntoViewIfNeeded();
      const rect=await dialog.boundingBox(),viewport=page.viewportSize();
      const heading=await dialog.locator('h2').boundingBox();
      const point={x:Math.min(viewport.width-2,rect.x+rect.width+6),y:heading.y+heading.height/2};
      assert(point.x>rect.x+rect.width,'The test needs a real point on the dialog backdrop.');
      return point;
    }
    for(const viewport of [{width:1440,height:1000},{width:390,height:844}]) {
      const mobile=viewport.width<700;await page.setViewportSize(viewport);
      for(const definition of definitions) {
        let dialog=await open(definition,mobile);
        await dialog.locator('h2').click();
        assert(await dialog.evaluate(node=>node.open),`${definition.id}: clicking its contents must keep it open.`);
        const panel=await dialog.boundingBox();await page.mouse.click(panel.x+8,panel.y+12);
        assert(await dialog.evaluate(node=>node.open),`${definition.id}: clicking inside panel padding must keep it open.`);
        await page.evaluate(()=>getSelection().removeAllRanges());
        const heading=await dialog.locator('h2').evaluate(node=>{
          const range=document.createRange(),text=node.firstChild;range.setStart(text,0);range.setEnd(text,Math.min(text.length,8));
          const rect=range.getBoundingClientRect();return {x:rect.x,y:rect.y,width:rect.width,height:rect.height};
        }),outside=await outsidePoint(dialog);
        await page.mouse.move(heading.x+2,heading.y+heading.height/2);await page.mouse.down();
        await page.mouse.move(heading.x+heading.width-2,heading.y+heading.height/2,{steps:8});
        assert((await page.evaluate(()=>getSelection().toString())).length>0,'The drag must select real dialog text before leaving the dialog.');
        await page.mouse.move(outside.x,outside.y,{steps:10});await page.mouse.up();
        assert(await dialog.evaluate(node=>node.open),`${definition.id}: a selection starting inside and ending outside must keep it open.`);
        await page.evaluate(()=>getSelection().removeAllRanges());
        await dialog.getByRole('button',{name:definition.close,exact:true}).click();
        await dialog.waitFor({state:'hidden'});
        await checkFocus(definition,'Close',mobile);
        dialog=await open(definition,mobile);
        await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
        await checkFocus(definition,'Escape',mobile);
        dialog=await open(definition,mobile);
        const backdrop=await outsidePoint(dialog);await page.mouse.click(backdrop.x,backdrop.y);
        await dialog.waitFor({state:'hidden',timeout:3000});
        await checkFocus(definition,'backdrop',mobile);
        await service.run(async()=>{});
        assert.deepEqual(mutations,[],'Dismissing unsaved forms or tool adjustments must send no campaign commands.');
        assert.equal(await fsp.readFile(roomFile,'utf8'),persistedBefore,'Dialog dismissal must not write campaign data.');
        results.push({dialog:definition.id,factory:definition.factory || 'static',viewport:viewport.width,insideClick:true,paddingClick:true,selectionDrag:true,closeButton:true,escape:true,backdrop:true,noOverflow:true});
      }
    }
    assert.deepEqual(errors,[]);
    // This separate case explicitly submits one new token. Its response is
    // delayed until after Back; cancellation-only cases above remain read-only.
    await page.setViewportSize({width:1440,height:1000});
    const beforeSave=await service.read(),saveGate=new Promise(resolve=>{releaseSave=resolve;});
    let responseHeldResolve;const responseHeld=new Promise(resolve=>{responseHeldResolve=resolve;});
    const endpoint=`${app.url}/api/rooms/${created.view.id}/command`;
    await page.route(endpoint,async route=>{
      if(route.request().postDataJSON().type!=='token.add')return route.continue();
      const response=await route.fetch();responseHeldResolve();await saveGate;await route.fulfill({response});
    });
    await page.locator('#add-token').click();await page.locator('#new-token-name').fill('Delayed saved token');
    const completed=page.waitForResponse(response=>response.url()===endpoint);
    await page.getByRole('button',{name:'Place token',exact:true}).click();
    let timer;
    try {await Promise.race([responseHeld,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('The saved-token response was not held.')),10000);})]);}
    finally {clearTimeout(timer);}
    await page.keyboard.press('Escape');await page.locator('#add-dialog').waitFor({state:'hidden'});
    await page.locator('#game-settings').click();await page.locator('#leave-game').click();
    await page.locator('#lobby').waitFor({state:'visible'});releaseSave();await completed;
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert(await page.locator('#lobby').isVisible(),'A delayed Add success must leave the user on the lobby.');
    assert(await page.locator('#game').isHidden());
    const afterSave=await service.read();
    assert.equal(afterSave.scene.tokens.length,beforeSave.scene.tokens.length+1);
    assert(afterSave.scene.tokens.some(token=>token.name==='Delayed saved token'));
    assert.equal(mutations.length,1);assert.equal(mutations[0].type,'token.add');
    const result={dialogs:results,startupHelperBeforeCatalog:true,abandonedLazyToolCancelled:true,keyboardExitMenuCleared:!issues.some(issue=>issue.includes('old token action menu')),
      cancelledFormCommands:0,cancelledCampaignUnchanged:true,delayedSaveCommands:1,delayedSaveStayedInLobby:true,pageErrors:errors,issues};
    await fsp.writeFile(path.join(output,'dialog-dismiss-results.json'),JSON.stringify(result,null,2));
    assert.deepEqual(issues,[],'Dialog and menu lifecycle checks failed.');assert.deepEqual(errors,[]);
    console.log(JSON.stringify(result));
  } catch(error) {
    if(page)await page.screenshot({path:path.join(output,'dialog-dismiss-failure.png')}).catch(()=>{});
    throw error;
  } finally {
    releaseCatalog();
    releaseSave();
    if(browser)await browser.close();if(app)await app.close();
    assert(path.resolve(directory).startsWith(path.resolve(output)+path.sep));
    await fsp.rm(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
