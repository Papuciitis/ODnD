// Native spatial acceptance. Run only after the final site build completes:
//   node tabletop/qa/spatial-qa.cjs
// All rooms, access records, characters and screenshots belong to a fresh QA
// directory/context. This never connects to the installed tabletop server.
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
let chromium;
try {({chromium}=require('playwright'));}
catch {({chromium}=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')));}

const root=path.resolve(__dirname,'../..'),output=path.join(root,'.qa','spatial');
const completed=[],pageErrors=[],consoleErrors=[],missingAssets=[],issues=[];
// Every declared family is coded from the controller/component contracts.
// If a later handoff leaves a family unfinished, list it here: pending families
// force failure rather than silently turning a partial run into acceptance.
const pendingFamilies=[];
const clone=value=>JSON.parse(JSON.stringify(value));

(async()=>{
  const {createLocalServer}=await import('../server/local.mjs');
  const {socketServer}=await import('../../tests/helpers/tabletop-runtime.mjs');
  assert(fs.existsSync(path.join(root,'site','tabletop','app.mjs')),'Complete the final site build before running spatial QA.');
  await fsp.mkdir(output,{recursive:true});
  const directory=await fsp.mkdtemp(path.join(output,'storage-'));
  let browser,app;
  try {
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const options={headless:true};
    if(!fs.existsSync(chromium.executablePath())){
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

    async function request(url,{key,method='GET',body}={}){
      const response=await fetch(app.url+url,{method,headers:{...(key?{Authorization:'Bearer '+key}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
      const value=await response.json();assert(response.ok,`${method} ${url}: ${response.status} ${JSON.stringify(value)}`);return value;
    }
    const command=(room,key,body)=>request(`/api/rooms/${room.view.id}/command`,{key,method:'POST',body});
    const state=room=>app.services.get(room.view.id).read();
    const record=(room,key=room.key,role='dm')=>({id:room.view.id,key,server:app.url,name:room.view.name,role});
    async function create(name){
      const room=await request('/api/rooms',{method:'POST',body:{name,ownerName:'Spatial QA DM'}});
      await request(`/api/rooms/${room.view.id}/map`,{key:room.key,method:'POST',body:{dataUrl,width:800,height:600}});
      for(const token of (await state(room)).scene.tokens)await command(room,room.key,{type:'token.delete',id:token.id});
      await command(room,room.key,{type:'scene.grid',showGrid:false});
      await command(room,room.key,{type:'fog.set',enabled:false});
      const key='e'.repeat(64),player=await request(`/api/rooms/${room.view.id}/join`,{method:'POST',body:{key,name:'Spatial QA player'}});
      const token=player.scene.tokens.find(row=>row.ownerId===player.self.id);
      await command(room,room.key,{type:'token.move',id:token.id,x:125,y:325,force:true});
      return {...room,playerKey:key,playerId:player.self.id,tokenId:token.id};
    }
    function observe(page){
      page.on('pageerror',error=>pageErrors.push(error.message));
      page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text());});
      page.on('response',response=>{
        const url=new URL(response.url());
        if(url.origin===app.url && url.pathname.startsWith('/api/') && response.status()>=400){
          console.error('Spatial request failed',response.request().method(),url.pathname.split('/').at(-1),
            response.status(),'after',completed.at(-1) || 'startup');
        }
        if(url.origin===app.url && !url.pathname.startsWith('/api/') && response.status()>=400)missingAssets.push({path:url.pathname,status:response.status()});
      });
    }
    async function exposeBoard(page){
      // The response-only seam is also used by transitions-qa.cjs. It exposes
      // the actual built Board for coordinates and read-only state assertions.
      await page.route('**/tabletop/app.mjs',async route=>{
        const response=await route.fetch(),code=await response.text(),needle='const board=new MapBoard(';
        assert.equal(code.split(needle).length,2,'The built app must expose exactly one main MapBoard construction.');
        await route.fulfill({response,body:code.replace(needle,'const board=globalThis.qaMainBoard=new MapBoard(')});
      });
    }
    async function pageFor(room,key=room.key,role='dm',viewport={width:1440,height:1000}){
      // Seed the table's origin once. A context-wide script also runs in
      // transient blank documents opened by the builder, without a storage origin.
      const saved={name:'vara.tabletop.sessions.v1',value:JSON.stringify([record(room,key,role)])};
      const context=await browser.newContext({viewport,storageState:{cookies:[],origins:[{origin:app.url,localStorage:[saved]}]}});
      const page=await context.newPage();observe(page);await exposeBoard(page);
      await page.goto(app.url+'/tabletop/#room='+room.view.id);
      await page.locator('#game-status').filter({hasText:'Local preview connected'}).waitFor();
      await page.waitForFunction(()=>globalThis.qaMainBoard?.camera && globalThis.qaMainBoard.image?.complete && globalThis.qaMainBoard.visionLayer.current);
      return {page,context};
    }
    async function settled(page,revision){
      await page.waitForFunction(revision=>globalThis.qaMainBoard.view.revision>=revision,revision);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    }
    const motionSettled=page=>page.waitForFunction(()=>globalThis.qaMainBoard.animations.size===0);
    async function point(page,x,y){
      // Changing tools can resize the board. Target a world point only after
      // ResizeObserver has centred the camera in the new rectangle.
      await page.waitForFunction(()=>{
        const board=globalThis.qaMainBoard,rect=board.canvas.getBoundingClientRect();
        return rect.width===board.width && rect.height===board.height;
      });
      return page.locator('#map-canvas').evaluate((canvas,point)=>{
        const {camera}=globalThis.qaMainBoard,rect=canvas.getBoundingClientRect();
        return {x:rect.x+camera.x+point.x*camera.z,y:rect.y+camera.y+point.y*camera.z};
      },{x,y});
    }
    async function clickMap(page,x,y){const at=await point(page,x,y);await page.mouse.click(at.x,at.y);}
    async function contextMap(page,x,y){
      const at=await point(page,x,y);
      await page.locator('#map-canvas').evaluate(canvas=>{
        globalThis.qaNativeContext=null;
        canvas.addEventListener('contextmenu',event=>{
          const camera={...globalThis.qaMainBoard.camera},rect=canvas.getBoundingClientRect();
          globalThis.qaNativeContext={client:{x:event.clientX,y:event.clientY},camera,rect:{x:rect.x,y:rect.y},point:{x:(event.clientX-rect.x-camera.x)/camera.z,y:(event.clientY-rect.y-camera.y)/camera.z}};
        },{once:true,capture:true});
      });
      await page.mouse.click(at.x,at.y,{button:'right'});const observed=await page.evaluate(()=>globalThis.qaNativeContext);
      assert(observed,'The native contextmenu event must reach the canvas.');
      assert(Math.hypot((observed.point.x-x)*observed.camera.z,(observed.point.y-y)*observed.camera.z)<=1,'The delivered native point must remain within one screen pixel of the requested target: '+JSON.stringify({requested:{x,y},observed}));
      console.log(JSON.stringify({spatialNativeContext:{requested:{x,y},observed}}));return observed.point;
    }
    async function drag(page,from,to,{release=true}={}){
      const a=await point(page,from.x,from.y),b=await point(page,to.x,to.y);
      await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:8});if(release)await page.mouse.up();
    }
    async function canvasPixel(page,x,y){
      return page.locator('#map-canvas').evaluate((canvas,point)=>{
        const board=globalThis.qaMainBoard,ratio=canvas.width/canvas.clientWidth;
        return [...canvas.getContext('2d').getImageData(Math.round((board.camera.x+point.x*board.camera.z)*ratio),Math.round((board.camera.y+point.y*board.camera.z)*ratio),1,1).data];
      },{x,y});
    }
    async function visibleTagOverlay(page,id,label,scope='#game'){
      const marker=page.locator(scope+' .map-party-marker[data-tag-id="'+id+'"]');await marker.waitFor({state:'visible'});
      assert.equal(await marker.innerText(),label);
      const layout=await marker.evaluate(node=>{
        const host=node.closest('.map-conditions'),canvas=host?.parentElement.querySelector('canvas'),rect=node.getBoundingClientRect(),hostRect=host?.getBoundingClientRect();
        return {pointerEvents:getComputedStyle(node).pointerEvents,hostPointerEvents:host && getComputedStyle(host).pointerEvents,hostZ:host && Number(getComputedStyle(host).zIndex),canvasZ:canvas && (Number(getComputedStyle(canvas).zIndex) || 0),width:rect.width,height:rect.height,inHost:!!hostRect && rect.right>hostRect.left && rect.left<hostRect.right && rect.bottom>hostRect.top && rect.top<hostRect.bottom};
      });
      assert.equal(layout.pointerEvents,'none');assert.equal(layout.hostPointerEvents,'none');assert(layout.hostZ>layout.canvasZ && layout.width>0 && layout.height>0 && layout.inHost,'A report must remain a visible noninteractive overlay above the mask canvas.');
    }
    async function readableMarkerLabel(control,foregroundProperty='color'){
      const actual=await control.evaluate((node,property)=>{
        const backgrounds=[];let opacity=1;
        for(let ancestor=node;ancestor;ancestor=ancestor.parentElement){const style=getComputedStyle(ancestor);backgrounds.push(style.backgroundColor);opacity*=Number(style.opacity);}
        return {foreground:getComputedStyle(node)[property],backgrounds,opacity};
      },foregroundProperty);
      const rgba=css=>{assert(/^rgba?\(/.test(css),'Expected an actual computed RGB marker color: '+css);const values=css.match(/[\d.]+/g).map(Number);return [...values.slice(0,3),values[3] ?? 1];};
      const over=(top,bottom)=>top.slice(0,3).map((value,index)=>value*top[3]+bottom[index]*(1-top[3]));
      const background=actual.backgrounds.slice().reverse().reduce((result,css)=>over(rgba(css),result),[255,255,255]);
      const foreground=rgba(actual.foreground);foreground[3]*=actual.opacity;const rendered=over(foreground,background);
      const luminance=rgb=>rgb.map(value=>{const channel=value/255;return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;}).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
      const a=luminance(rendered),b=luminance(background),contrast=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      assert(contrast>=4.5,'The party marker '+foregroundProperty+' needs readable foreground/background contrast: '+JSON.stringify({contrast,foreground:rendered,background,actual}));
    }
    const blue=[75,156,187,255];
    const position=(room,id)=>state(room).then(room=>{const token=room.scene.tokens.find(row=>row.id===id);return {x:token.x,y:token.y};});
    async function panel(page,name){
      if(await page.locator('#mobile-tools').isVisible() && !await page.locator('body').evaluate(body=>body.classList.contains('panels-open')))await page.locator('#mobile-tools').click();
      await page.locator('#data-tab-'+name).click();
    }
    async function details(page,selector){if(!await page.locator(selector).evaluate(node=>node.open))await page.locator(selector+' > summary').click();}
    async function closeDrawer(page){if(await page.locator('#drawer-close').isVisible())await page.locator('#drawer-close').click();}
    async function select(page,id){
      // The canvas body is the native selection surface on desktop and mobile.
      const token=await page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.id===id),id);assert(token,'Expected a currently visible selection token.');
      await clickMap(page,token.x,token.y);await page.locator('#selected-name').filter({hasText:token.name}).waitFor();
    }
    async function family(name,run){await run();completed.push(name);console.log('Spatial family passed: '+name);}
    function captureCommands(page){
      const rows=[];page.on('request',request=>{if(request.method()==='POST' && new URL(request.url()).pathname.endsWith('/command'))rows.push(request.postDataJSON());});return rows;
    }

    await family('Custom lobby and shared campaign artwork, banner crop, editable captions and Lexend',()=>
      require('./artwork-flow.cjs')({app,browser,create,pageFor,observe,output,state}));
    await family('GM builds an entity and places independent encounter copies',()=>
      require('./entity-flow.cjs')({create,pageFor,state,panel,point,command,settled,observe}));
    await family('GM atlas, connected room fill, door joins, context traits, cut and undo',()=>
      require('./atlas-flow.cjs')({create,pageFor,state,panel,point,clickMap,drag,output}));

    await family('Overlapping Room strokes, one-step undo and a million-square battlefield',async()=>{
      const room=await create('Field exercise'),{page,context}=await pageFor(room);
      const player=await pageFor(room,room.playerKey,'player');
      await panel(page,'scene');await details(page,'details.wall-controls');
      await page.locator('#wall-mode').selectOption('room');
      await drag(page,{x:200,y:100},{x:500,y:300});
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===4);
      await drag(page,{x:300,y:200},{x:500,y:450});
      await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===6);
      const after=(await state(room)).scene;
      assert.equal(after.walls.length,6);
      assert(!after.walls.some(w=>w.a.y===200 && w.b.y===200),'No interior seam in the overlapped area.');
      await page.screenshot({path:path.join(output,'merged-room.png')});
      await page.getByRole('button',{name:'Undo',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===4);
      await page.locator('#wall-mode').selectOption('');
      await page.getByText('Blank battlefield',{exact:true}).click();
      await page.locator('#battlefield-size').selectOption('1000');
      await page.locator('#map-blank').click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.gridSize===2);
      await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.gridSize===2 && globalThis.qaMainBoard.visionLayer.explored?.canvas.width===1000);
      assert.equal((await state(room)).scene.width,2000);
      assert.equal(await page.locator('#map-dimensions').textContent(),'1000 × 1000 squares');
      const afterId=(await state(room)).scene.explorationId;
      // One revealed square must survive a lighting mask coarser than the grid.
      const one=await command(room,room.key,{type:'fog.paint',reveal:true,cells:[162062]});
      await player.page.waitForFunction(revision=>{
        const board=globalThis.qaMainBoard;
        return board.view.revision===revision && !!board.visionLayer.current;
      },one.revision);
      const sample=await player.page.evaluate(()=>{
        const layer=globalThis.qaMainBoard.visionLayer;
        const output=new OffscreenCanvas(40,20),ctx=output.getContext('2d');
        ctx.fillStyle='white';ctx.fillRect(0,0,40,20);
        layer.draw(ctx,{x:-1240,y:-3240,z:10});
        const known=layer.explored.canvas.getContext('2d').getImageData(62,162,2,1).data;
        return [ctx.getImageData(10,10,1,1).data[0],ctx.getImageData(30,10,1,1).data[0],known[3],known[7]];
      });
      assert.deepEqual(sample,[255,0,255,0],'One clear square, one concealed neighbour in both the current view and terrain memory.');
      const saved=player.page.waitForResponse(r=>r.url().endsWith('/exploration') && r.request().method()==='POST' && r.request().postDataJSON().explorationId===afterId);
      await page.locator('#fog-enabled').uncheck();
      const upload=await saved;
      assert.equal(upload.status(),200);
      const mask=await request('/api/rooms/'+room.view.id+'/exploration',{key:room.playerKey});
      assert.equal(Buffer.from(mask.mask,'base64').length,125000);
      const metrics=await player.page.evaluate(()=>globalThis.qaMainBoard.visionLayer.stats());
      assert.equal(metrics.errors,0);assert(metrics.bytes<=metrics.maxBytes);
      await page.locator('#map-previous').click();
      await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===4);
      await context.close();await player.context.close();
    });

    await family('Desktop native drag preview, Escape cancellation and one committed route',async()=>{
      const room=await create('Spatial drag acceptance'),{page,context}=await pageFor(room,room.playerKey,'player'),sent=captureCommands(page);
      await family('Actual Window default mask scheduler and native queued-frame cancellation',async()=>{
        const lifecycle=await page.evaluate(async()=>{
          const {VisionLayer}=await import('/tabletop/vision-layer.mjs'),{MapBoard}=await import('/tabletop/board.mjs');
          const main=globalThis.qaMainBoard,source=structuredClone(main.view),scope={server:location.origin,room:source.id,actor:source.self.id,generation:'native-control-1'};
          const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240;
          const nextFrame=()=>new Promise(resolve=>globalThis.requestAnimationFrame(resolve));
          let ready=0,board,cancelledCallbackRan=false;
          const layer=new VisionLayer({onReady:()=>ready++});
          try {
            layer.setScope(scope);layer.update(source);layer.update(source);await Promise.resolve();
            const firstBuilds=layer.stats().maskBuilds;
            layer.setScope({...scope,generation:'native-control-2'});layer.update(source);
            layer.setScope({...scope,generation:'native-control-3'});layer.update(source);await Promise.resolve();
            const scopeBuilds=layer.stats().maskBuilds;
            layer.setScope({...scope,generation:'native-control-4'});layer.update(source);layer.destroy();await Promise.resolve();
            const cancelled=globalThis.requestAnimationFrame(()=>{cancelledCallbackRan=true;});globalThis.cancelAnimationFrame(cancelled);
            board=new MapBoard(canvas,{interactive:false});Object.assign(board,{width:320,height:240,dpr:1,camera:{x:0,y:0,z:1}});
            board.setScope(scope);board.setView(source);await Promise.resolve();await nextFrame();
            board.requestDraw();const replacedFrame=board.frame;
            board.setScope({...scope,generation:'native-control-2'});board.setView(source);
            const replacementCancelled=!!replacedFrame && board.frame===null;
            board.requestDraw();const destroyedFrame=board.frame;board.destroy();await Promise.resolve();await nextFrame();
            return {firstBuilds,scopeBuilds,ready,layerBytes:layer.stats().bytes,replacementCancelled,
              destroyCancelled:!!destroyedFrame && board.frame===null,boardBytes:board.visionLayer.stats().bytes,cancelledCallbackRan,
              mainIntact:globalThis.qaMainBoard===main && !main.destroyed && document.querySelector('#game-status').textContent.includes('Local preview connected')};
          }finally{layer.destroy();board?.destroy();canvas.remove();}
        });
        assert.deepEqual(lifecycle,{firstBuilds:1,scopeBuilds:2,ready:2,layerBytes:0,replacementCancelled:true,destroyCancelled:true,boardBytes:0,cancelledCallbackRan:false,mainIntact:true});
      });
      const before=await position(room,room.tokenId),revision=(await state(room)).revision;
      const maskBefore=await page.evaluate(()=>globalThis.qaMainBoard.visionLayer.stats().maskBuilds);
      await drag(page,before,{x:225,y:325},{release:false});
      const draft=await page.evaluate(()=>globalThis.qaMainBoard.getRouteState());
      assert(draft.active && draft.points.length===2 && draft.canSubmit,'Dragging must show an evaluable draft before committing.');
      assert.deepEqual(await position(room,room.tokenId),before,'Pointer movement must not commit a token or reveal from a ghost position.');
      assert.equal((await state(room)).revision,revision);assert.equal(sent.filter(row=>row.type==='token.move').length,0);
      assert.equal(await page.evaluate(()=>globalThis.qaMainBoard.visionLayer.stats().maskBuilds),maskBefore,'A ghost drag must reuse the committed-position mask.');
      await page.screenshot({path:path.join(output,'drag-preview.png')});
      await page.keyboard.press('Escape');await page.mouse.up();
      assert.equal(await page.evaluate(()=>globalThis.qaMainBoard.getRouteState().active),false);
      assert.deepEqual(await position(room,room.tokenId),before);assert.equal(sent.filter(row=>row.type==='token.move').length,0);
      await drag(page,before,{x:225,y:325});
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.ownerId===globalThis.qaMainBoard.view.self.id)?.x===225);
      await motionSettled(page);
      assert.deepEqual(await position(room,room.tokenId),{x:225,y:325});
      const moves=sent.filter(row=>row.type==='token.move');assert.equal(moves.length,1);assert.equal(moves[0].points.length,2);
      assert.deepEqual(moves[0].expectedStart,{x:125,y:325,z:0});
      await context.close();
    });

    await family('Explicit waypoints, native auto detour tiles/corners in darkness, and an impassable edge',async()=>{
      const room=await create('Spatial waypoint acceptance'),{page,context}=await pageFor(room,room.playerKey,'player'),sent=captureCommands(page);
      await select(page,room.tokenId);
      await page.locator('#token-dock').getByRole('button',{name:'Plan route',exact:true}).click();
      await clickMap(page,125,225);await clickMap(page,225,225);
      assert.deepEqual(await position(room,room.tokenId),{x:125,y:325});
      const strip=page.locator('.route-strip');await strip.waitFor({state:'visible'});
      assert(await strip.getByRole('button',{name:'Move',exact:true}).isEnabled());
      await strip.getByRole('button',{name:'Cancel',exact:true}).click();await strip.waitFor({state:'hidden'});
      assert.equal(sent.filter(row=>row.type==='token.move').length,0);
      await page.locator('#token-dock').getByRole('button',{name:'Plan route',exact:true}).click();
      await clickMap(page,125,225);await clickMap(page,225,225);
      await strip.getByRole('button',{name:'Move',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.ownerId===globalThis.qaMainBoard.view.self.id)?.x===225);
      await motionSettled(page);
      const move=sent.filter(row=>row.type==='token.move');assert.equal(move.length,1);
      assert.deepEqual(move[0].points,[{x:125,y:325,z:0},{x:125,y:225,z:0},{x:225,y:225,z:0}]);
      const next=await command(room,room.key,{type:'walls.add',segments:[{a:{x:300,y:150},b:{x:300,y:350}}]});await settled(page,next.revision);
      const dark=await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});await settled(page,dark.revision);
      await drag(page,{x:225,y:225},{x:425,y:225},{release:false});
      const detour=await page.evaluate(()=>globalThis.qaMainBoard.getRouteState());
      assert(detour.canSubmit && detour.points.length>2 && detour.tiles.length>4,'A finite wall must show an actual committable detour and its entered tiles.');
      assert(detour.points.some(point=>point.y<150 || point.y>350),'The chosen corners must go around an endpoint rather than through the wall.');
      assert(detour.tiles.every(tile=>Number.isFinite(tile.x) && Number.isFinite(tile.y) && tile.size===50));
      assert.deepEqual(await position(room,room.tokenId),{x:225,y:225},'Detour tiles are still a draft.');
      const tile=detour.tiles.find(tile=>tile.y<150 || tile.y>=350);assert(tile);
      const rendered=await canvasPixel(page,tile.x+tile.size/2+6,tile.y+tile.size/2+6);
      assert(rendered[1]>40 && rendered[2]>40,'The actual dark canvas must display the turquoise entered-tile overlay.');
      await page.screenshot({path:path.join(output,'auto-detour-tiles-darkness.png')});
      await page.evaluate(id=>{
        globalThis.qaDetourMotion={running:true,points:null,samples:[]};
        const sample=()=>{const probe=globalThis.qaDetourMotion;if(!probe.running)return;
          const board=globalThis.qaMainBoard,animation=board.animations.get(id),token=board.view.scene.tokens.find(row=>row.id===id);
          if(animation && token){probe.points=structuredClone(animation.points);const shown=board.displayToken(token);probe.samples.push({x:shown.x,y:shown.y});}
          requestAnimationFrame(sample);
        };requestAnimationFrame(sample);
      },room.tokenId);
      await page.mouse.up();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.ownerId===globalThis.qaMainBoard.view.self.id)?.x===425);
      await motionSettled(page);
      const animation=await page.evaluate(()=>{globalThis.qaDetourMotion.running=false;return globalThis.qaDetourMotion;});
      const detourCommand=sent.filter(row=>row.type==='token.move').at(-1),committed=(await state(room)).scene.tokens.find(row=>row.id===room.tokenId);
      assert.deepEqual(detourCommand.points,detour.points,'The server receives the exact displayed detour corners.');
      assert.deepEqual(committed.motion.points,detour.points);assert.deepEqual(animation.points,detour.points,'The owning player animates the actual accepted corners even in darkness.');
      assert(animation.samples.length>2,'Native animation frames must be observed, rather than only the final position.');
      const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
      assert(animation.samples.every(sample=>detour.points.slice(1).some((end,index)=>Math.abs(distance(detour.points[index],sample)+distance(sample,end)-distance(detour.points[index],end))<.05)),'Every displayed frame follows a committed leg, never a wall-crossing chord.');
      assert(animation.samples.some(sample=>sample.y<175 || sample.y>325),'Native frames must actually travel around the wall.');
      assert.deepEqual(await position(room,room.tokenId),{x:425,y:225});
      const barrier=await command(room,room.key,{type:'walls.add',segments:[{a:{x:500,y:0},b:{x:500,y:600}}]});await settled(page,barrier.revision);
      const blockedMoves=sent.filter(row=>row.type==='token.move').length;
      await drag(page,{x:425,y:225},{x:625,y:225},{release:false});
      const blocked=await page.evaluate(()=>globalThis.qaMainBoard.getRouteState());assert.equal(blocked.canSubmit,false);assert.match(blocked.label,/wall/i);
      await page.mouse.up();assert.deepEqual(await position(room,room.tokenId),{x:425,y:225});
      assert.equal(sent.filter(row=>row.type==='token.move').length,blockedMoves,'A full impassable edge must not submit or move the token.');
      await context.close();
    });

    await family('Native GM line/room/polyline, locked walls, doorway endpoint edit and delete',async()=>{
      const room=await create('Spatial wall acceptance'),{page,context}=await pageFor(room),sent=captureCommands(page);
      await select(page,room.tokenId);
      await panel(page,'scene');await details(page,'details.wall-controls');
      const controls=page.locator('details.wall-controls');
      await page.locator('#wall-mode').selectOption('line');await drag(page,{x:300,y:100},{x:300,y:300});
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===1);
      let walls=(await state(room)).scene.walls;assert.deepEqual(walls.map(({a,b})=>({a,b})),[{a:{x:300,y:100},b:{x:300,y:300}}]);
      const edge=clone(walls[0]);
      await page.locator('#wall-mode').selectOption('room');await drag(page,{x:450,y:100},{x:650,y:250});
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===5);
      await page.locator('#wall-mode').selectOption('polyline');await clickMap(page,450,400);await clickMap(page,550,450);await clickMap(page,650,400);
      assert.equal((await state(room)).scene.walls.length,5,'Polyline corners remain a preview until Finish.');
      await controls.getByRole('button',{name:'Finish',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===7);
      await page.locator('#wall-mode').selectOption('');
      await drag(page,{x:300,y:100},{x:350,y:100});
      assert.deepEqual((await state(room)).scene.walls.find(row=>row.id===edge.id),edge,'Walls must remain immovable in ordinary select mode.');
      await page.locator('#wall-mode').selectOption('edit');await drag(page,{x:300,y:100},{x:300,y:150});
      await page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.walls.find(row=>row.id===id)?.a.y===150,edge.id);
      assert.deepEqual((await state(room)).scene.walls.find(row=>row.id===edge.id).a,{x:300,y:150},'Endpoint editing must open only the requested doorway gap.');
      await clickMap(page,300,200);await page.locator('#map-canvas').focus();
      let tokenDeleteDialog=false;const dismissUnexpected=dialog=>{tokenDeleteDialog=true;return dialog.dismiss();};page.on('dialog',dismissUnexpected);
      await page.keyboard.press('Delete');
      await page.waitForFunction(id=>!globalThis.qaMainBoard.view.scene.walls.some(row=>row.id===id),edge.id);
      page.off('dialog',dismissUnexpected);assert.equal(tokenDeleteDialog,false,'Legacy wall-edit Delete must not reach token removal confirmation.');
      assert((await state(room)).scene.tokens.some(token=>token.id===room.tokenId));assert(!sent.some(row=>row.type==='token.delete'),'Wall-edit Delete must never submit token deletion.');
      assert.equal((await state(room)).scene.walls.length,6);
      const roomEdge=(await state(room)).scene.walls.find(row=>row.a.x===450 && row.b.x===450 && Math.min(row.a.y,row.b.y)===100 && Math.max(row.a.y,row.b.y)===250);assert(roomEdge);
      await controls.getByRole('button',{name:'Cut door',exact:true}).click();await clickMap(page,450,175);
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.walls.length===7);
      const split=(await state(room)).scene.walls.filter(row=>row.groupId===roomEdge.groupId && row.a.x===450 && row.b.x===450).map(row=>[Math.min(row.a.y,row.b.y),Math.max(row.a.y,row.b.y)]).sort((a,b)=>a[0]-b[0]);
      assert.deepEqual(split,[[100,150],[200,250]],'Cut door removes one real cell from the existing edge without moving its peers.');
      const erase=(await state(room)).scene.walls.find(row=>row.a.y===100 && row.b.y===100 && Math.min(row.a.x,row.b.x)===450);assert(erase);
      await controls.getByRole('button',{name:'Erase wall',exact:true}).click();await clickMap(page,550,100);
      await page.waitForFunction(id=>!globalThis.qaMainBoard.view.scene.walls.some(row=>row.id===id),erase.id);
      assert.equal((await state(room)).scene.walls.length,6);assert((await state(room)).scene.tokens.some(token=>token.id===room.tokenId));
      await controls.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.locator('#wall-mode').inputValue(),'');
      await page.screenshot({path:path.join(output,'wall-tools-desktop.png')});
      const player=await pageFor(room,room.playerKey,'player');
      assert.equal(await player.page.locator('details.wall-controls').isVisible(),false,'Players cannot receive usable GM wall editing controls.');
      await player.context.close();await context.close();
    });

    await family('Native persistent door closes movement, sight and light, then reopens from its map button',async()=>{
      const room=await create('Spatial persistent door');
      await command(room,room.key,{type:'walls.add',segments:[{a:{x:350,y:0},b:{x:350,y:600}}]});
      await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});
      await command(room,room.key,{type:'light.add',x:125,y:325,range:60});
      // The right-side owned observer has ordinary LOS to the sampled terrain
      // and target. With no right-side light/sense, darkness after closing
      // therefore proves light clipping, rather than only left-side LOS loss.
      const observerView=await command(room,room.key,{type:'token.add',token:{name:'Door right-side observer',ownerId:room.playerId,x:625,y:325}});
      const observerId=observerView.scene.tokens.find(token=>token.name==='Door right-side observer').id;
      const targetView=await command(room,room.key,{type:'token.add',token:{name:'Door far-side target',kind:'monster',x:525,y:325}});
      const targetId=targetView.scene.tokens.find(token=>token.name==='Door far-side target').id;
      const dm=await pageFor(room),player=await pageFor(room,room.playerKey,'player'),sent=captureCommands(player.page);
      assert.equal(await player.page.locator('.map-door').count(),0,'Players must not receive GM door controls.');
      assert(!await player.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(token=>token.id===id),targetId));
      await panel(dm.page,'scene');await details(dm.page,'details.wall-controls');
      await dm.page.locator('details.wall-controls').getByRole('button',{name:'Cut door',exact:true}).click();
      await clickMap(dm.page,350,325);
      await dm.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.doors?.length===1 && globalThis.qaMainBoard.view.scene.doors[0].open===true);
      const opened=await state(room),door=clone(opened.scene.doors[0]),remainingWalls=clone(opened.scene.walls);
      assert.deepEqual({a:door.a,b:door.b,open:door.open},{a:{x:350,y:300},b:{x:350,y:350},open:true});
      assert.equal(remainingWalls.length,2,'A persistent door is separate from the two retained ordinary wall edges.');
      await settled(player.page,opened.revision);
      const publicVision=await player.page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision);
      assert.equal(publicVision.observers.length,2);assert.equal(publicVision.senses.length,0);
      assert(await player.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(token=>token.id===id),targetId));
      assert.deepEqual(await canvasPixel(player.page,475,325),blue,'The open doorway must pass the left-side light to the right-side observer.');
      // Keep the native map button active only in ordinary Select mode. Its
      // midpoint is clear of token bodies, labels and the chosen pixel sample.
      await dm.page.locator('#map-canvas').focus();await dm.page.keyboard.press('Escape');
      assert.equal(await dm.page.locator('#wall-mode').inputValue(),'');
      const control=dm.page.locator('.map-door[data-door-id="'+door.id+'"]');await control.waitFor({state:'visible'});
      assert.equal(await control.evaluate(node=>node.tagName),'BUTTON');
      await select(player.page,room.tokenId);
      await drag(player.page,{x:125,y:325},{x:425,y:325},{release:false});
      assert.equal(await player.page.evaluate(()=>globalThis.qaMainBoard.getRouteState().canSubmit),true,'An initially open door must allow a native crossing preview.');
      await player.page.mouse.up();
      await player.page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.tokens.find(token=>token.id===id)?.x===425,room.tokenId);await motionSettled(player.page);
      assert.deepEqual(await position(room,room.tokenId),{x:425,y:325});
      await drag(player.page,{x:425,y:325},{x:125,y:325});
      await player.page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.tokens.find(token=>token.id===id)?.x===125,room.tokenId);await motionSettled(player.page);
      await dm.page.getByRole('button',{name:'Close door',exact:true}).click();
      await dm.page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.doors.find(door=>door.id===id)?.open===false,door.id);
      const closed=await state(room);await settled(player.page,closed.revision);
      assert.deepEqual(closed.scene.walls,remainingWalls,'Closing must retain the ordinary wall pieces and persistent door identity.');
      assert.deepEqual(closed.scene.doors.map(({id,a,b,open})=>({id,a,b,open})),[{...door,open:false}]);
      const closedPlayer=await player.page.evaluate(()=>({ids:globalThis.qaMainBoard.view.scene.tokens.map(token=>token.id),vision:globalThis.qaMainBoard.view.scene.vision}));
      assert(!closedPlayer.ids.includes(targetId),'Closing must remove the unlit far-side target from the connected player projection.');
      assert(closedPlayer.ids.includes(observerId) && closedPlayer.vision.observers.some(observer=>observer.x===625 && observer.y===325),'The right observer must remain, so this is not an absent-observer darkness check.');
      assert.notDeepEqual(await canvasPixel(player.page,475,325),blue,'The closed door must block illumination despite the right observer having clear same-side LOS.');
      assert.equal(await player.page.locator('.map-door').count(),0);
      await dm.page.getByRole('button',{name:'Open door',exact:true}).waitFor();
      await dm.page.screenshot({path:path.join(output,'door-closed-gm.png')});
      const beforeBlocked=await position(room,room.tokenId),moveCount=sent.filter(row=>row.type==='token.move').length;
      await drag(player.page,beforeBlocked,{x:425,y:325},{release:false});
      const blocked=await player.page.evaluate(()=>globalThis.qaMainBoard.getRouteState());assert.equal(blocked.canSubmit,false);assert.match(blocked.label,/wall/i);
      await player.page.mouse.up();assert.deepEqual(await position(room,room.tokenId),beforeBlocked);
      assert.equal(sent.filter(row=>row.type==='token.move').length,moveCount,'A closed full-map barrier cannot submit a route through the door.');
      await dm.page.getByRole('button',{name:'Open door',exact:true}).click();
      await dm.page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.doors.find(door=>door.id===id)?.open===true,door.id);
      const reopened=await state(room);await settled(player.page,reopened.revision);
      assert.deepEqual(reopened.scene.walls,remainingWalls);assert.deepEqual(reopened.scene.doors,[door]);
      assert(await player.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(token=>token.id===id),targetId));
      assert.deepEqual(await canvasPixel(player.page,475,325),blue,'Reopening must restore the real illuminated canvas.');
      await drag(player.page,beforeBlocked,{x:425,y:325},{release:false});
      assert.equal(await player.page.evaluate(()=>globalThis.qaMainBoard.getRouteState().canSubmit),true);
      await player.page.mouse.up();await player.page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.tokens.find(token=>token.id===id)?.x===425,room.tokenId);await motionSettled(player.page);
      assert.deepEqual(await position(room,room.tokenId),{x:425,y:325});
      assert.equal(sent.filter(row=>row.type==='token.move').length,moveCount+1);assert.equal(await player.page.locator('.map-door').count(),0);
      await player.context.close();await dm.context.close();
    });

    await family('Native reversible whole-map terrain reveal keeps individual entity privacy',async()=>{
      const room=await create('Spatial whole map reveal');
      await command(room,room.key,{type:'walls.add',segments:[{a:{x:350,y:0},b:{x:350,y:600}}]});
      await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});
      await command(room,room.key,{type:'fog.set',enabled:true});await command(room,room.key,{type:'fog.all',reveal:false});
      const added=await command(room,room.key,{type:'token.add',token:{name:'Unseen reveal control',x:525,y:225,hp:31,maxHp:31}}),target=added.scene.tokens.at(-1);
      const hidden=await command(room,room.key,{type:'token.add',token:{name:'GM hidden reveal control',x:575,y:425,hidden:true}}),secret=hidden.scene.tokens.at(-1);
      const dm=await pageFor(room),player=await pageFor(room,room.playerKey,'player'),before=await state(room);
      const individual=await player.page.evaluate(()=>({vision:globalThis.qaMainBoard.view.scene.vision,ids:globalThis.qaMainBoard.view.scene.tokens.map(token=>token.id)}));
      await panel(dm.page,'scene');
      assert.notDeepEqual(await canvasPixel(dm.page,625,125),blue);assert.notDeepEqual(await canvasPixel(player.page,625,125),blue);
      await dm.page.locator('#reveal-map').check();
      await dm.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.revealMap===true);await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.revealMap===true);
      await settled(player.page,(await state(room)).revision);
      for(const page of [dm.page,player.page])assert.deepEqual(await canvasPixel(page,625,125),blue,'Whole-map mode shows terrain beyond all masks for the GM and player.');
      const revealed=await player.page.evaluate(()=>globalThis.qaMainBoard.view);
      assert.deepEqual(revealed.scene.vision,individual.vision);assert.deepEqual(revealed.scene.tokens.map(token=>token.id),individual.ids);
      for(const token of [target,secret])assert(!JSON.stringify(revealed).includes(token.id),'Revealed terrain must not disclose unseen or GM-hidden entity identity.');
      assert.deepEqual((await state(room)).scene.fog,before.scene.fog);assert.equal((await state(room)).scene.ambient,'darkness');
      const removed=await command(room,room.key,{type:'token.delete',id:room.tokenId});await settled(player.page,removed.revision);
      assert.equal(await player.page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision.observers.length),0);
      assert.deepEqual(await canvasPixel(player.page,625,125),blue,'An observer is unnecessary for the explicit terrain reveal.');
      await player.page.screenshot({path:path.join(output,'whole-map-reveal-no-observer.png')});
      await dm.page.locator('#reveal-map').uncheck();
      await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.revealMap===false);await settled(dm.page,(await state(room)).revision);await settled(player.page,(await state(room)).revision);
      assert.notDeepEqual(await canvasPixel(dm.page,625,125),blue);assert.notDeepEqual(await canvasPixel(player.page,625,125),blue,'Off restores the stored darkness/fog rather than rewriting it.');
      assert.deepEqual((await state(room)).scene.fog,before.scene.fog);assert.equal((await state(room)).scene.ambient,before.scene.ambient);
      await player.context.close();await dm.context.close();
    });

    await family('Player terrain memory stays dim, private and durable without learning from camera frames or whole-map reveal',async()=>{
      const room=await create('Spatial player exploration memory');
      await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});
      const token=(await state(room)).scene.tokens.find(row=>row.id===room.tokenId);
      await command(room,room.playerKey,{type:'token.update',id:room.tokenId,expectedSpatialProfileRevision:token.spatialProfileRevision,
        spatialProfile:{normalVision:false,automaticSenses:[{kind:'darkvision',range:{mode:'feet',feet:10}}]}});
      const added=await command(room,room.key,{type:'token.add',token:{name:'Formerly seen exploration target',kind:'monster',x:175,y:325}});
      const targetId=added.scene.tokens.find(row=>row.name==='Formerly seen exploration target').id;
      const dm=await pageFor(room),player=await pageFor(room,room.playerKey,'player'),sent=captureCommands(player.page);
      // Above the selected token's nameplate, still inside row five.
      const rememberedPoint={x:125,y:258},unvisitedPoint={x:725,y:125};
      const assertDim=(pixel,message)=>{
        const brightness=pixel.slice(0,3).reduce((sum,value)=>sum+value,0),live=blue.slice(0,3).reduce((sum,value)=>sum+value,0);
        assert(pixel[3]===255 && brightness>0 && brightness<live,message+': '+JSON.stringify(pixel));
      };
      const assertGrayscale=(pixel,message)=>assert(pixel[3]===255 && pixel[0]>0 && pixel[0]<255 && Math.max(...pixel.slice(0,3))-Math.min(...pixel.slice(0,3))<=1,message+': '+JSON.stringify(pixel));
      const explorationPath=`/api/rooms/${room.view.id}/exploration`;
      const uploaded=player.page.waitForResponse(response=>new URL(response.url()).pathname===explorationPath && response.request().method()==='POST' && response.ok());
      const memoryStats=page=>page.evaluate(()=>{const stats=globalThis.qaMainBoard.visionLayer.stats();return {updates:stats.explorationUpdates,saves:stats.explorationSaves,bytes:stats.bytes,maxBytes:stats.maxBytes};});
      const initial=await memoryStats(player.page);
      assert(Number.isSafeInteger(initial.updates) && Number.isSafeInteger(initial.saves),'The actual renderer must expose exploration update/save counters.');
      assert(initial.bytes<=initial.maxBytes,'Exploration payloads stay inside the renderer memory budget.');
      assertGrayscale(await canvasPixel(player.page,rememberedPoint.x,rememberedPoint.y),'Current darkvision-only terrain must render in grayscale');
      assert.deepEqual(await canvasPixel(player.page,unvisitedPoint.x,unvisitedPoint.y),[0,0,0,255]);
      assert(await player.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      await select(player.page,room.tokenId);await drag(player.page,{x:125,y:325},{x:425,y:325});
      await player.page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.id===id)?.x===425,room.tokenId);await motionSettled(player.page);
      assertDim(await canvasPixel(player.page,rememberedPoint.x,rememberedPoint.y),'Previously seen terrain must be dim rather than black or live blue');
      assertDim(await canvasPixel(player.page,275,325),'Approved movement leaves a dim trail between disjoint sight circles');
      assertGrayscale(await canvasPixel(player.page,425,258),'The current finite darkvision still shows live grayscale terrain');
      assert.deepEqual(await canvasPixel(player.page,unvisitedPoint.x,unvisitedPoint.y),[0,0,0,255]);
      assert(!await player.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId),'Terrain memory must not preserve a formerly visible entity.');
      // Wait for the throttled save to finish and counters to remain idle for
      // longer than its 1.5-second interval, instead of racing a pending save.
      await player.page.waitForFunction(()=>{
        const stats=globalThis.qaMainBoard.visionLayer.stats(),key=JSON.stringify([stats.explorationUpdates,stats.explorationSaves]);
        if(globalThis.qaExplorationIdle?.key!==key)globalThis.qaExplorationIdle={key,at:performance.now()};
        return stats.explorationSaves>=1 && performance.now()-globalThis.qaExplorationIdle.at>=1800;
      });
      const upload=await (await uploaded).json();assert.equal(upload.explorationId,(await state(room)).scene.explorationId,'The browser must actually save exploration to the authenticated endpoint.');
      const idle=await memoryStats(player.page),moveCount=sent.filter(row=>row.type==='token.move').length;
      await drag(player.page,{x:325,y:525},{x:300,y:500});
      await player.page.evaluate(async()=>{for(let frame=0;frame<120;frame++){globalThis.qaMainBoard.requestDraw();await new Promise(resolve=>requestAnimationFrame(resolve));}});
      const afterCamera=await memoryStats(player.page);assert.equal(afterCamera.updates,idle.updates);assert.equal(afterCamera.saves,idle.saves);
      assert(afterCamera.bytes<=afterCamera.maxBytes);assert.equal(sent.filter(row=>row.type==='token.move').length,moveCount,'Panning empty terrain only moves the camera.');
      await player.page.reload();await player.page.locator('#game-status').filter({hasText:'Local preview connected'}).waitFor();
      await player.page.waitForFunction(()=>globalThis.qaMainBoard?.visionLayer.current && globalThis.qaMainBoard.image?.complete);
      assertDim(await canvasPixel(player.page,rememberedPoint.x,rememberedPoint.y),'The same player/device must retain remembered terrain after a real browser reload');
      assert.deepEqual(await canvasPixel(player.page,unvisitedPoint.x,unvisitedPoint.y),[0,0,0,255]);
      assert(!await player.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      // Exercise the real copy-button handler without touching the computer's
      // clipboard. The new device receives only that actual private URL.
      await player.page.evaluate(()=>{
        globalThis.qaClipboardDescriptor=Object.getOwnPropertyDescriptor(navigator,'clipboard');globalThis.qaCopiedPlayerLink=null;
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{globalThis.qaCopiedPlayerLink=text;}}});
      });
      await player.page.locator('#game-settings').click();await player.page.locator('#copy-player-link').click();
      await player.page.waitForFunction(()=>typeof globalThis.qaCopiedPlayerLink==='string');
      const privateLink=await player.page.evaluate(()=>{
        const link=globalThis.qaCopiedPlayerLink,descriptor=globalThis.qaClipboardDescriptor;
        if(descriptor)Object.defineProperty(navigator,'clipboard',descriptor);else delete navigator.clipboard;
        delete globalThis.qaClipboardDescriptor;delete globalThis.qaCopiedPlayerLink;return link;
      });
      const access=new URLSearchParams(new URL(privateLink).hash.slice(1));assert.equal(access.get('room'),room.view.id);assert.equal(access.get('server'),app.url);assert.equal(access.get('key'),room.playerKey);
      await player.page.locator('#settings-dialog').getByRole('button',{name:'Close game settings',exact:true}).click();
      const deviceContext=await browser.newContext({viewport:{width:1440,height:1000}});assert.deepEqual((await deviceContext.storageState()).origins,[]);
      const device=await deviceContext.newPage();observe(device);await exposeBoard(device);
      const recovered=device.waitForResponse(response=>new URL(response.url()).pathname===explorationPath && response.request().method()==='GET' && response.ok());
      await device.goto(privateLink);await device.locator('#game-status').filter({hasText:'Local preview connected'}).waitFor();
      const recovery=await (await recovered).json();assert.equal(recovery.explorationId,upload.explorationId);assert(typeof recovery.mask==='string' && recovery.mask.length>0,'An empty second device must recover a nonempty mask from the real endpoint.');
      await device.waitForFunction(({point,actor})=>{
        const board=globalThis.qaMainBoard;if(board?.view?.self.id!==actor || !board.visionLayer.current || !board.image?.complete)return false;
        const ratio=board.canvas.width/board.canvas.clientWidth,pixel=board.ctx.getImageData(Math.round((board.camera.x+point.x*board.camera.z)*ratio),Math.round((board.camera.y+point.y*board.camera.z)*ratio),1,1).data;
        const sum=pixel[0]+pixel[1]+pixel[2];return pixel[3]===255 && sum>0 && sum<418;
      },{point:rememberedPoint,actor:room.playerId});
      assertDim(await canvasPixel(device,rememberedPoint.x,rememberedPoint.y),'The same private link must restore dim terrain on an empty second device');
      assert(!await device.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      await device.screenshot({path:path.join(output,'exploration-recovered-second-device.png')});
      const guestKey='d'.repeat(64),guest=await request(`/api/rooms/${room.view.id}/join`,{method:'POST',body:{key:guestKey,name:'Separate exploration guest'}});
      const guestToken=guest.scene.tokens.find(row=>row.ownerId===guest.self.id);
      await command(room,room.key,{type:'token.move',id:guestToken.id,x:625,y:525,force:true});
      await command(room,guestKey,{type:'token.update',id:guestToken.id,expectedSpatialProfileRevision:guestToken.spatialProfileRevision,
        spatialProfile:{normalVision:false,automaticSenses:[{kind:'darkvision',range:{mode:'feet',feet:10}}]}});
      const separate=await request(explorationPath,{key:guestKey});assert(!separate.mask,'Another guest must not recover this player\'s remembered terrain.');
      const other=await pageFor(room,guestKey,'player');assert.deepEqual(await canvasPixel(other.page,rememberedPoint.x,rememberedPoint.y),[0,0,0,255]);
      assertGrayscale(await canvasPixel(other.page,625,458),'The other guest still has its own assigned short-range observer');
      await command(room,room.key,{type:'fog.set',enabled:true});await command(room,room.key,{type:'fog.all',reveal:true});
      const cell=5*16+2,concealed=await command(room,room.key,{type:'fog.paint',cells:[cell],reveal:false});await settled(player.page,concealed.revision);
      assert.deepEqual(await canvasPixel(player.page,rememberedPoint.x,rememberedPoint.y),[0,0,0,255],'Manual fog must hide even remembered terrain.');
      const revealed=await command(room,room.key,{type:'fog.paint',cells:[cell],reveal:true});await settled(player.page,revealed.revision);
      assertDim(await canvasPixel(player.page,rememberedPoint.x,rememberedPoint.y),'Removing manual concealment restores memory without granting current sight');
      assert(await player.page.evaluate(()=>document.querySelector('.board-caption').getBoundingClientRect().right<=document.querySelector('#board-hint').getBoundingClientRect().left),'The long map name must not overlap the exploration hint.');
      await player.page.screenshot({path:path.join(output,'exploration-memory-player.png')});
      await panel(dm.page,'scene');
      // The new guest schedules its first private upload after joining. Clear
      // only after testing that all three devices saved the previous epoch.
      // Late uploads across a reset are tested separately as required 409s.
      await Promise.all([player.page,device,other.page].map(async participant=>{
        await settled(participant,revealed.revision);
        await participant.waitForFunction(()=>{
          const memory=globalThis.qaMainBoard.visionLayer.explored;
          return memory?.ack?.length>0 && memory.timer==null && !memory.sending;
        });
      }));
      const peerSaved=await request(explorationPath,{key:guestKey});
      assert(peerSaved.mask && peerSaved.explorationId===upload.explorationId);
      const confirmation=dm.page.waitForEvent('dialog'),clearing=dm.page.locator('#clear-exploration').click();
      const dialog=await confirmation;assert.equal(dialog.type(),'confirm');await dialog.accept();await clearing;
      await player.page.waitForFunction(point=>{
        const board=globalThis.qaMainBoard,canvas=board.canvas,ratio=canvas.width/canvas.clientWidth;
        const pixel=canvas.getContext('2d').getImageData(Math.round((board.camera.x+point.x*board.camera.z)*ratio),Math.round((board.camera.y+point.y*board.camera.z)*ratio),1,1).data;
        return pixel[0]===0 && pixel[1]===0 && pixel[2]===0 && pixel[3]===255;
      },rememberedPoint);
      await settled(device,(await state(room)).revision);
      assert.deepEqual(await canvasPixel(device,rememberedPoint.x,rememberedPoint.y),[0,0,0,255],'The GM reset also invalidates the recovered second-device memory.');
      assert.deepEqual(await canvasPixel(player.page,unvisitedPoint.x,unvisitedPoint.y),[0,0,0,255]);
      await dm.page.locator('#reveal-map').check();await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.revealMap===true);await settled(player.page,(await state(room)).revision);
      assert.deepEqual(await canvasPixel(player.page,unvisitedPoint.x,unvisitedPoint.y),blue);
      assert(!await player.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId),'Whole-map reveal still cannot restore an unseen entity.');
      await dm.page.locator('#reveal-map').uncheck();await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.revealMap===false);await settled(player.page,(await state(room)).revision);
      assert.deepEqual(await canvasPixel(player.page,unvisitedPoint.x,unvisitedPoint.y),[0,0,0,255],'Whole-map display must not teach unvisited terrain to exploration memory.');
      assert.deepEqual(await canvasPixel(player.page,rememberedPoint.x,rememberedPoint.y),[0,0,0,255],'The GM clear remains effective after whole-map display.');
      await other.context.close();await deviceContext.close();await player.context.close();await dm.context.close();
    });

    await family('Native GM ambient, precise light controls, map placement/radius/move and Escape',async()=>{
      const room=await create('Spatial scene lighting'),{page,context}=await pageFor(room),sent=captureCommands(page);
      await panel(page,'scene');await details(page,'#scene-light-controls');
      await page.locator('#light-ambient').selectOption('darkness');
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.ambient==='darkness');
      await details(page,'#light-precise');
      const form=page.locator('#add-light-form');
      await form.getByLabel('New light X (px)',{exact:true}).fill('125');await form.getByLabel('New light Y (px)',{exact:true}).fill('325');
      assert.equal(await form.getByLabel('New light range (ft)',{exact:true}).inputValue(),'','A GM light must require an explicit range.');
      await form.getByLabel('New light range (ft)',{exact:true}).fill('20');await form.getByRole('button',{name:'Place light',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.lights.length===1);
      let lights=(await state(room)).scene.lights;assert.deepEqual(lights.map(({x,y,range})=>({x,y,range})),[{x:125,y:325,range:20}]);
      const row=page.locator('.scene-light-form[data-light-id]');
      await details(page,'#light-precise');
      await row.getByLabel('Light 1 range (ft)',{exact:true}).fill('30');await row.getByRole('button',{name:'Update light',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.lights[0]?.range===30);
      await details(page,'#light-precise');
      await row.getByRole('button',{name:'Delete light',exact:true}).click();await page.waitForFunction(()=>!globalThis.qaMainBoard.view.scene.lights.length);
      const beforeMapAdds=sent.filter(command=>command.type==='light.add').length;
      await page.locator('#map-light-tool').click();await clickMap(page,425,175);
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.lights.length===1);
      let first=(await state(room)).scene.lights[0],clickCommand=sent.filter(command=>command.type==='light.add').at(-1);
      assert.equal(sent.filter(command=>command.type==='light.add').length,beforeMapAdds+1);
      assert.equal(first.range,20,'A native map click places the explicit 20ft default light.');
      assert.deepEqual({x:first.x,y:first.y,range:first.range},{x:clickCommand.x,y:clickCommand.y,range:clickCommand.range},'Assert actual sent coordinates rather than invented exact mouse pixels.');
      // Re-enter explicitly so this remains valid whether placement stays armed
      // or returns to Select after each successful command.
      const armed=await page.locator('#map-light-tool').getAttribute('aria-pressed');if(armed!=='true')await page.locator('#map-light-tool').click();
      await drag(page,{x:525,y:425},{x:625,y:425},{release:false});
      assert.equal((await state(room)).scene.lights.length,1,'A radius gesture remains a draft until release.');
      await page.screenshot({path:path.join(output,'light-placement-radius-preview.png')});
      const scale=await page.evaluate(()=>{const board=globalThis.qaMainBoard,s=board.view.scene;return {zoom:board.camera.z,feetPerPixel:s.distancePerSquare/s.gridSize*(s.distanceUnit==='m'?1/.3048:1)};});
      await page.mouse.up();await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.lights.length===2);
      const radiusCommand=sent.filter(command=>command.type==='light.add').at(-1),custom=(await state(room)).scene.lights.find(light=>light.id!==first.id);
      assert(Number.isFinite(radiusCommand.range) && radiusCommand.range>0);
      assert(Math.abs(radiusCommand.range-100*scale.feetPerPixel)<=2/scale.zoom*scale.feetPerPixel+.0001,'Native radius dragging converts its quantized world-pixel distance into feet at the actual grid scale.');
      assert.deepEqual({x:custom.x,y:custom.y,range:custom.range},{x:radiusCommand.x,y:radiusCommand.y,range:radiusCommand.range});
      if(await page.locator('#map-light-tool').getAttribute('aria-pressed')!=='true')await page.locator('#map-light-tool').click();
      await drag(page,{x:first.x,y:first.y},{x:225,y:175});
      await page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.lights.find(light=>light.id===id)?.x<300,first.id);
      const moved=(await state(room)).scene.lights.find(light=>light.id===first.id),moveLight=sent.filter(command=>command.type==='light.update' && command.id===first.id).at(-1);
      assert(moveLight && Number.isFinite(moveLight.x) && Number.isFinite(moveLight.y),'Dragging an existing light pin submits its move.');
      assert.equal(moved.x,moveLight.x);assert.equal(moved.y,moveLight.y);assert.equal(moved.range,20);
      // Selecting one of several pins must open the right light without moving it.
      await clickMap(page,custom.x,custom.y);
      const activeLight=page.locator('.scene-light-form[data-light-id="'+custom.id+'"] input[aria-label*="range"]');
      assert(await activeLight.evaluate(node=>document.activeElement===node && node.isConnected && !node.disabled),'A pin click selects the exact existing light radius field.');
      assert.deepEqual((await state(room)).scene.lights,[moved,custom]);
      const beforeCancel=clone((await state(room)).scene.lights),lightRequests=sent.filter(command=>/^light\./.test(command.type)).length;
      if(await page.locator('#map-light-tool').getAttribute('aria-pressed')!=='true')await page.locator('#map-light-tool').click();
      await drag(page,{x:525,y:525},{x:625,y:525},{release:false});await page.keyboard.press('Escape');await page.mouse.up();
      assert.deepEqual((await state(room)).scene.lights,beforeCancel);assert.equal(sent.filter(command=>/^light\./.test(command.type)).length,lightRequests,'Escape cancels map light placement without a command.');
      await page.screenshot({path:path.join(output,'map-lights-desktop.png')});
      await details(page,'#light-precise');
      for(const light of beforeCancel){
        await details(page,'#light-precise');await page.locator('.scene-light-form[data-light-id="'+light.id+'"]').getByRole('button',{name:'Delete light',exact:true}).click();
        await page.waitForFunction(id=>!globalThis.qaMainBoard.view.scene.lights.some(light=>light.id===id),light.id);
      }
      await page.locator('#light-ambient').selectOption('daylight');await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.ambient==='daylight');
      await context.close();
    });

    await family('Real equipped Torch20 automatically lights, extinguishes and relights before source removal',async()=>{
      const room=await create('Spatial carried inventory'),dark=await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});
      const {page,context}=await pageFor(room,room.playerKey,'player');await settled(page,dark.revision);
      const sheet=await context.newPage();observe(sheet);await sheet.goto(app.url+'/character.html');
      await sheet.locator('[data-path="resources.hp.current"]').waitFor();
      const fixture=await page.evaluate(async()=>{
        const {loadReferences}=await import(new URL('sources.mjs',location.href).href),{catalog}=await loadReferences();
        // The current authored Torch row is selected by its canonical entry ID
        // and typed declaration, then the real character linker derives it.
        const entries=catalog.flatMap(section=>section.entries || []),torch=entries.find(entry=>entry.name==='Torch' && (entry.automation?.vision || entry.details?.automation?.vision || []).some(row=>row.key==='lit' && row.kind==='light' && row.range?.mode==='feet' && row.range.feet===20 && row.activation==='manual' && !row.bands));
        if(!torch?.entryId)throw new Error('The authored inventory Torch20 declaration is absent from the current catalog.');
        const character=globalThis.CharacterState.createCharacter();character.name='Spatial inventory owner';character.inventory=[{id:'spatial-qa-torch',entryId:torch.entryId,name:torch.name,equipped:true,quantity:1}];
        const saved={version:globalThis.CharacterState.version,activeId:character.id,characters:[character]};
        return {characterId:character.id,torchId:torch.entryId,saved};
      });
      // A different same-origin document supplies a genuine storage event to
      // the tabletop, as an edited full character sheet does in normal use.
      await sheet.evaluate(saved=>localStorage.setItem('vara.character-sheets.v1',JSON.stringify(saved)),fixture.saved);
      await panel(page,'token');await page.locator('#sidebar-link-character').click();
      await page.locator('#link-character option').filter({hasText:'Spatial inventory owner'}).waitFor({state:'attached'});
      await page.locator('#link-character').selectOption(fixture.characterId);await page.getByRole('button',{name:'Use this character',exact:true}).click();
      await page.locator('#sheet-link-status').filter({hasText:'Character linked'}).waitFor();
      const dialog=page.locator('#statblock-dialog');if(await dialog.isVisible())await dialog.locator('.dialog-heading').getByRole('button',{name:'Close',exact:true}).click();
      await details(page,'#token-light-controls');
      const extinguish=page.locator('#token-light-controls').getByRole('button',{name:'Extinguish Torch',exact:true});await extinguish.waitFor();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.vision.lights.length===1);
      await extinguish.click();await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.vision.lights.length===0);
      assert.equal((await state(room)).scene.tokens.find(row=>row.id===room.tokenId).spatialProfile.lightSources.length,1,'Extinguishing keeps the equipped Torch capability available.');
      await page.locator('#token-light-controls').getByRole('button',{name:'Light Torch',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.vision.lights.length===1 && globalThis.qaMainBoard.view.scene.tokens.some(token=>token.activeSpatialSources?.length===1));
      const vision=await page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision),light=vision.lights[0];
      assert.equal(light.radius,200,'Torch20 must convert to exactly four 50px/5ft squares.');assert.equal(light.bands,undefined,'Torch must not invent a 40ft or bright/dim band.');
      for(const key of ['sourceId','sourceName','binding','activationId','tokenId','ownerId'])assert.equal(light[key],undefined,'Public illumination must not expose '+key+'.');
      assert.deepEqual(Object.keys(light).sort(),['id','x','y','radius'].sort());
      await closeDrawer(page);await page.locator('#zoom-fit').click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.visionLayer.current?.canvas);
      assert.deepEqual(await canvasPixel(page,225,225),blue,'The lit region inside the Torch radius must remain visible.');
      assert.notDeepEqual(await canvasPixel(page,425,225),blue,'Torch20 must not illuminate an invented outer40ft band.');
      const masks=await page.evaluate(()=>globalThis.qaMainBoard.visionLayer.stats().maskBuilds);
      await drag(page,{x:125,y:325},{x:175,y:325},{release:false});
      assert.equal(await page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision.lights[0].x),125,'A carried light must remain at its committed carrier position during ghost dragging.');
      assert.equal(await page.evaluate(()=>globalThis.qaMainBoard.visionLayer.stats().maskBuilds),masks);
      await page.mouse.up();await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.vision.lights[0]?.x===175);await motionSettled(page);
      assert.deepEqual(await position(room,room.tokenId),{x:175,y:325},'The carried light follows the acknowledged carrier movement.');
      await sheet.evaluate(()=>{const saved=JSON.parse(localStorage.getItem('vara.character-sheets.v1'));saved.characters[0].inventory[0].equipped=false;localStorage.setItem('vara.character-sheets.v1',JSON.stringify(saved));});
      await page.waitForFunction(()=>!globalThis.qaMainBoard.view.scene.vision.lights.length && !globalThis.qaMainBoard.view.scene.tokens.find(row=>row.ownerId===globalThis.qaMainBoard.view.self.id).activeSpatialSources.length);
      assert.equal((await state(room)).scene.tokens.find(row=>row.id===room.tokenId).spatialProfile.lightSources.length,0,'The real follow-up source pull must remove the unequipped inventory capability.');
      await page.screenshot({path:path.join(output,'torch-source-removed.png')});await context.close();
    });

    await family('Native GM sense grants show player sonar terrain and aura outlines without revealing unseen creatures',async()=>{
      const room=await create('Spatial sonar and aura');await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});
      const added=await command(room,room.key,{type:'token.add',token:{name:'Aura-only distant creature',kind:'monster',x:425,y:325}});
      const targetId=added.scene.tokens.find(row=>row.name==='Aura-only distant creature').id;
      const dm=await pageFor(room),player=await pageFor(room,room.playerKey,'player');
      await panel(dm.page,'scene');await dm.page.locator('#remember-terrain').uncheck();
      await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.rememberTerrain===false);
      await select(dm.page,room.tokenId);await details(dm.page,'#token-light-controls');await details(dm.page,'#sense-settings');
      for(const [kind,feet] of [['echosight',20],['aurasight',40]]){
        await details(dm.page,'#token-light-controls');await details(dm.page,'#sense-settings');
        await dm.page.locator('#grant-sense').selectOption(kind);await dm.page.locator('#grant-feet').fill(String(feet));
        await dm.page.locator('#sense-settings').getByRole('button',{name:'Add sense',exact:true}).click();
        await dm.page.waitForFunction(({id,kind,feet})=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.id===id)?.grantedSenses?.[kind]===feet,{id:room.tokenId,kind,feet});
      }
      assert.deepEqual((await state(room)).scene.tokens.find(row=>row.id===room.tokenId).grantedSenses,{echosight:20,aurasight:40});
      assert(await dm.page.locator('#token-light-controls').evaluate(node=>node.open));assert(await dm.page.locator('#sense-settings').evaluate(node=>node.open));
      await dm.page.screenshot({path:path.join(output,'gm-sense-grants.png')});
      await select(dm.page,targetId);await details(dm.page,'#token-light-controls');await details(dm.page,'#sense-settings');
      await dm.page.locator('#trait-aura').check();
      await dm.page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.id===id)?.senseTraits?.aura===true,targetId);
      await settled(player.page,(await state(room)).revision);await player.page.locator('#zoom-fit').click();
      const perception=await player.page.evaluate(()=>({ids:globalThis.qaMainBoard.view.scene.tokens.map(row=>row.id),outlines:globalThis.qaMainBoard.view.scene.perception?.outlines || [],vision:globalThis.qaMainBoard.view.scene.vision}));
      assert(!perception.ids.includes(targetId),'An aura-only report must not create a full creature token.');
      assert(perception.vision.senses.some(row=>row.mode==='sonar' && row.radius===200),'The recipient DTO must retain the sonar visual mode and exact 20ft radius.');
      const outline=perception.outlines.find(row=>row.x===425 && row.y===325 && row.kind==='aurasight');assert(outline);
      assert.deepEqual(Object.keys(outline).sort(),['kind','radius','x','y'],'Auras carry only static circle geometry and kind.');
      assert.deepEqual(await dm.page.evaluate(()=>globalThis.qaMainBoard.view.scene.perception?.outlines || []),[],'GM overview does not need player-only perception proxies.');
      const sonar=await canvasPixel(player.page,275,258);assert(sonar[3]===255 && sonar[1]>sonar[0] && sonar[2]>sonar[0]);
      assert.notDeepEqual(sonar,blue,'Sonar-only terrain must use its muted teal presentation rather than ordinary map colour.');
      assert.deepEqual(await canvasPixel(player.page,425,325),[0,0,0,255],'Aura sight leaves terrain and the creature body black at the reported centre.');
      for(const size of [1,2,3,6,.5,1]){
        const next=await command(room,room.key,{type:'token.update',id:targetId,size});
        await settled(player.page,next.revision);
        const ring=await player.page.evaluate(expectedSize=>{
          const board=globalThis.qaMainBoard,ratio=board.canvas.width/board.canvas.clientWidth;
          const {x,y}=board.view.scene.perception.outlines.find(row=>row.kind==='aurasight');
          const radius=board.view.scene.gridSize*.35*expectedSize*board.camera.z+4;
          return [-1,1].map(side=>[-1,0,1].map(offset=>[...board.ctx.getImageData(
            Math.round((board.camera.x+x*board.camera.z+side*radius+offset)*ratio),
            Math.round((board.camera.y+y*board.camera.z)*ratio),1,1).data]));
        },size);
        assert(ring.every(side=>side.some(pixel=>pixel[0]>pixel[1]+10 && pixel[2]>pixel[0]+10 && pixel[0]>40)),'Both sides of the '+size+' square aura must be violet.');
      }
      const restored=await command(room,room.key,{type:'token.move',id:targetId,x:425,y:325,force:true});
      await settled(player.page,restored.revision);
      assert.match(await player.page.locator('#perception-key').innerText(),/Sonar/);assert.match(await player.page.locator('#perception-key').innerText(),/Aura/);
      assert(await player.page.evaluate(()=>{
        const key=document.querySelector('#perception-key').getBoundingClientRect();
        return ['.measure-options','.zoom-tools','#board-hint'].every(selector=>{
          const box=document.querySelector(selector).getBoundingClientRect();
          return !box.width || box.right<=key.left || box.left>=key.right || box.bottom<=key.top || box.top>=key.bottom;
        });
      }),'The sight legend stays clear of the ruler, zoom and map hint.');
      await player.page.screenshot({path:path.join(output,'sonar-aura-player.png')});
      const hidden=await command(room,room.key,{type:'token.update',id:targetId,hidden:true});await settled(player.page,hidden.revision);
      assert.equal(await player.page.evaluate(()=>globalThis.qaMainBoard.view.scene.perception?.outlines.length || 0),0,'The GM hidden flag must suppress the aura report.');
      const unhidden=await command(room,room.key,{type:'token.update',id:targetId,hidden:false});await settled(player.page,unhidden.revision);
      assert(await player.page.evaluate(()=>globalThis.qaMainBoard.view.scene.perception?.outlines.some(row=>row.x===425 && row.y===325)));
      const wall=await command(room,room.key,{type:'walls.add',segments:[{a:{x:250,y:0},b:{x:250,y:600}}]});await settled(player.page,wall.revision);
      assert.equal(await player.page.evaluate(()=>globalThis.qaMainBoard.view.scene.perception?.outlines.length || 0),0,'Opaque walls must suppress the aura report.');
      assert.deepEqual(await canvasPixel(player.page,275,258),[0,0,0,255],'Opaque walls also clip sonar terrain; memory is disabled for this control.');
      assert.deepEqual(await canvasPixel(player.page,444,325),[0,0,0,255],'A removed aura proxy must not leave a stale ring painted across the wall.');
      await player.context.close();await dm.context.close();
    });

    await family('Current canonical monster darkvision source link and native unlink revocation',async()=>{
      const room=await create('Spatial linked sense removal');await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});
      const {page,context}=await pageFor(room,room.playerKey,'player');
      const source=await page.evaluate(async()=>{
        const {loadReferences}=await import(new URL('sources.mjs',location.href).href),{monsterSpatialProfile}=await import(new URL('spatial-sources.mjs',location.href).href),{monsterId,monsterHP}=await import(new URL('resources.mjs',location.href).href);
        const {monsters}=await loadReferences();
        for(const entry of monsters){
          const profile=monsterSpatialProfile(entry),sense=profile.automaticSenses.find(row=>row.kind==='darkvision' && row.range.feet>0);
          if(profile.normalVision && sense && monsterHP(entry.details?.hp))return {id:monsterId(entry),name:entry.name,range:sense.range.feet};
        }
        throw new Error('No current canonical monster has a finite ordinary darkvision source and usable encounter HP.');
      });
      await panel(page,'token');await page.locator('#sidebar-link-monster').click();
      await page.waitForFunction(id=>[...document.querySelector('#link-monster').options].some(option=>option.value===id),source.id);
      await page.locator('#link-monster').selectOption(source.id);await page.getByRole('button',{name:'Use this monster',exact:true}).click();
      await page.locator('#sheet-link-status').filter({hasText:'Monster linked'}).waitFor();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.vision.senses.length>0);
      assert((await page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision.senses)).some(row=>row.radius===source.range*10));
      await page.locator('.source-controls > summary').click();await page.getByRole('button',{name:'Unlink source',exact:true}).click();
      await page.waitForFunction(()=>!globalThis.qaMainBoard.view.scene.vision.senses.length);
      const token=(await state(room)).scene.tokens.find(row=>row.id===room.tokenId);
      assert.equal(token.spatialProfile.automaticSenses.length,0);assert.deepEqual(token.activeSpatialSources,[]);
      assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('vara.tabletop.links.v1') || '{}')).length),0);
      await context.close();
    });

    await family('Finite/unknown sense range entry, activation, clear and ownership revocation',async()=>{
      const room=await create('Spatial explicit source range');
      const module=await import('../web/spatial-sources.mjs');
      const profile=module.monsterSpatialProfile({details:{senses:'perfect darkvision; truesight unlimited'}});
      assert(profile.unresolved.some(row=>row.kind==='darkvision' && row.activationId),'The actual monster adapter must expose a known unresolved modality.');
      const initial=await state(room),token=initial.scene.tokens.find(row=>row.id===room.tokenId);
      await command(room,room.playerKey,{type:'token.update',id:room.tokenId,spatialProfile:profile,expectedSpatialProfileRevision:token.spatialProfileRevision});
      await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});
      const {page,context}=await pageFor(room,room.playerKey,'player');await panel(page,'token');await details(page,'#token-light-controls');
      // Locate the exact adapter-provided label rather than a guessed rule name.
      const source=profile.unresolved.find(row=>row.kind==='darkvision' && row.activationId),form=page.locator('.spatial-range-form').filter({has:page.getByLabel('Range for '+source.label+' (ft)',{exact:true})});
      await form.waitFor();assert.equal(await form.getByRole('spinbutton').inputValue(),'');
      await form.getByRole('spinbutton').fill('30');await form.getByRole('button',{name:'Set range',exact:true}).click();
      await page.waitForFunction(id=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.ownerId===globalThis.qaMainBoard.view.self.id)?.spatialRangeOverrides[id]===30,source.activationId);
      assert((await page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision.senses)).some(row=>row.radius===300));
      await form.getByRole('button',{name:'Clear range',exact:true}).click();
      await page.waitForFunction(id=>!Object.hasOwn(globalThis.qaMainBoard.view.scene.tokens.find(row=>row.ownerId===globalThis.qaMainBoard.view.self.id).spatialRangeOverrides,id),source.activationId);
      assert.equal(await form.getByRole('spinbutton').inputValue(),'','Clearing an agreed range must restore unresolved state.');
      const current=(await state(room)).scene.tokens.find(row=>row.id===room.tokenId),finite={...profile,unresolved:[],activatableSenses:[{id:'qa-manual-sense',activationId:'qa-manual-sense',kind:'truesight',range:{mode:'feet',feet:30},operation:'grant',activation:'manual',sourceName:'QA finite manual sense',sourceType:'feature',revealsTerrain:true}]};
      const changed=await command(room,room.playerKey,{type:'token.update',id:room.tokenId,spatialProfile:finite,expectedSpatialProfileRevision:current.spatialProfileRevision});await settled(page,changed.revision);
      await page.locator('#token-light-controls').getByRole('button',{name:'Activate QA finite manual sense',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.vision.senses.length===1);
      await page.locator('#token-light-controls').getByRole('button',{name:'Deactivate QA finite manual sense',exact:true}).click();
      await page.waitForFunction(()=>!globalThis.qaMainBoard.view.scene.vision.senses.length);
      const revoked=await command(room,room.key,{type:'token.update',id:room.tokenId,ownerId:null});await settled(page,revoked.revision);
      const publicToken=await page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.id===id),room.tokenId);
      assert(!publicToken || publicToken.canEditStats===false);assert.equal(await page.getByRole('button',{name:'Activate QA finite manual sense',exact:true}).count(),0);
      assert.equal(await page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision.observers.length),0);
      assert.match(await page.locator('#board-hint').innerText(),/token.*control|control.*token|ask the GM.*assign.*token/i,'A player without an observer needs an actionable, nonprivate hint.');
      await page.waitForFunction(()=>globalThis.qaMainBoard.visionLayer.current?.canvas);assert.deepEqual(await canvasPixel(page,225,275),[0,0,0,255],'No observer must remain restrictive even when a prior token profile existed.');
      await context.close();
    });

    await family('Opaque room/player entity filtering and saved preview remains read-only',async()=>{
      const room=await create('Spatial opaque preview');
      await command(room,room.key,{type:'walls.add',segments:[{a:{x:350,y:200},b:{x:550,y:200}},{a:{x:550,y:200},b:{x:550,y:400}},{a:{x:550,y:400},b:{x:350,y:400}},{a:{x:350,y:400},b:{x:350,y:200}}]});
      const hiddenView=await command(room,room.key,{type:'token.add',token:{name:'Room concealed occupant',kind:'monster',x:425,y:325}});
      const hiddenId=hiddenView.scene.tokens.find(row=>row.name==='Room concealed occupant').id;
      const {page,context}=await pageFor(room,room.playerKey,'player');await page.locator('#zoom-fit').click();
      assert.equal(await page.locator('#tokens-list [data-token-id="'+hiddenId+'"]').count(),0);
      assert.notDeepEqual(await canvasPixel(page,475,275),blue,'Opaque room walls must conceal ordinary terrain behind them.');
      assert.deepEqual(await canvasPixel(page,225,275),blue,'Ordinary daylight outside the room remains visible to its own observer.');
      await page.locator('#game-settings').click();await page.locator('#leave-game').click();await page.locator('#lobby').waitFor({state:'visible'});
      const requests=[];let sockets=0;page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api/'))requests.push({method:request.method(),path:new URL(request.url()).pathname});});page.on('websocket',()=>sockets++);
      const before=await state(room),row=page.locator('.saved-table-row').filter({has:page.locator('.saved-table strong',{hasText:room.view.name})});
      await row.locator('.saved-table').click();await row.locator('.saved-preview-canvas').waitFor({state:'visible'});await row.locator('.saved-preview-status').waitFor({state:'hidden'});
      const label=await row.locator('.saved-preview-canvas').getAttribute('aria-label');assert(!label.includes('Room concealed occupant'));assert(!JSON.stringify(await request(`/api/rooms/${room.view.id}/view`,{key:room.playerKey})).includes(hiddenId));
      const canvas=row.locator('.saved-preview-canvas'),box=await canvas.boundingBox();
      await page.mouse.move(box.x+box.width*.3,box.y+box.height*.4);await page.mouse.down();await page.mouse.move(box.x+box.width*.6,box.y+box.height*.6);await page.mouse.up();await page.mouse.wheel(0,-120);await page.keyboard.press('ArrowRight');
      assert.deepEqual(await state(room),before,'Saved spatial previews must not mutate tokens, walls, sources or campaign state.');assert(requests.every(row=>row.method==='GET'));assert.equal(sockets,0);
      await context.close();
    });

    await family('Static shared party reports/pings, camera-only jump, current-point authority and author controls',async()=>{
      const room=await create('Spatial static party reports');
      const bKey='f'.repeat(64),bView=await request(`/api/rooms/${room.view.id}/join`,{method:'POST',body:{key:bKey,name:'Spatial QA teammate'}}),bToken=bView.scene.tokens.find(row=>row.ownerId===bView.self.id);
      await command(room,room.key,{type:'token.move',id:room.tokenId,x:425,y:325,force:true});
      await command(room,room.key,{type:'token.move',id:bToken.id,x:125,y:325,force:true});
      await command(room,room.key,{type:'walls.add',segments:[{a:{x:300,y:0},b:{x:300,y:600}}]});
      const added=await command(room,room.key,{type:'token.add',token:{name:'Reported moving creature',kind:'monster',x:525,y:325}}),targetId=added.scene.tokens.find(row=>row.name==='Reported moving creature').id;
      const a=await pageFor(room,room.playerKey,'player'),b=await pageFor(room,bKey,'player'),dm=await pageFor(room),sentA=captureCommands(a.page),sentB=captureCommands(b.page);
      await a.page.locator('#zoom-fit').click();await b.page.locator('#zoom-fit').click();
      assert(await a.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      assert(!await b.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      assert.notDeepEqual(await canvasPixel(b.page,525,325),blue,'The teammate has no terrain vision of the reported point.');
      const counts=async page=>page.evaluate(()=>{const {geometryBuilds,maskBuilds}=globalThis.qaMainBoard.visionLayer.stats();return {geometryBuilds,maskBuilds};});
      const aBefore=await counts(a.page),bBefore=await counts(b.page);
      const reportedPoint=await contextMap(a.page,525,325);await a.page.getByRole('menuitem',{name:'Mark for party',exact:true}).click();
      await a.page.locator('#party-marker-kind').selectOption('creature');await a.page.locator('#party-marker-label').fill('Guard last seen');await a.page.locator('#party-marker-save').click();
      await a.page.locator('#party-marker-dialog').waitFor({state:'hidden'});
      await b.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.tags?.length===1);
      let tag=(await state(room)).scene.tags[0];assert.equal(tag.authorId,room.playerId);assert.equal(tag.kind,'creature');assert.equal(tag.label,'Guard last seen');
      assert.deepEqual({x:tag.x,y:tag.y},reportedPoint,'The durable report must preserve the actual delivered native context point exactly.');
      assert.deepEqual(Object.keys(tag).sort(),['id','authorId','x','y','kind','label'].sort(),'A shared report must carry no token/trap/source binding.');
      const row=(page,id=tag.id)=>page.locator('.party-marker-row[data-marker-id="'+id+'"]');
      await row(a.page).waitFor();await row(b.page).waitFor();await row(dm.page).waitFor();assert.equal(await row(b.page).locator('.party-marker-edit,.party-marker-remove').count(),0,'Another author receives no edit/delete controls.');
      await readableMarkerLabel(row(b.page).locator('.party-marker-jump'));
      assert.equal(await row(a.page).locator('.party-marker-edit,.party-marker-remove').count(),2);assert.equal(await row(dm.page).locator('.party-marker-edit,.party-marker-remove').count(),2);
      await visibleTagOverlay(b.page,tag.id,'Guard last seen');
      assert(!JSON.stringify(await b.page.evaluate(()=>globalThis.qaMainBoard.view)).includes(targetId),'A static report must not expose the concealed target ID indirectly.');
      // Shift-click is the existing native quick-ping gesture. Its location is
      // shared awareness only, not a transfer of A's wall-clipped vision to B.
      const pingPoint=await point(a.page,525,275);await a.page.keyboard.down('Shift');await a.page.mouse.click(pingPoint.x,pingPoint.y);await a.page.keyboard.up('Shift');
      await b.page.locator('.map-ping-marker').waitFor();
      assert.equal(await b.page.evaluate(()=>globalThis.qaMainBoard.view.scene.pings.length),1);
      assert.deepEqual(await counts(a.page),aBefore,'Tag/ping updates must reuse A’s unchanged mask and geometry.');assert.deepEqual(await counts(b.page),bBefore,'Tag/ping updates must reuse B’s unchanged mask and geometry.');
      const snapshot=await state(room),selectedBefore=await b.page.evaluate(()=>globalThis.qaMainBoard.selected),bCommands=sentB.length;
      await row(b.page).locator('.party-marker-jump').click();
      assert.equal(sentB.length,bCommands);assert.deepEqual(await state(room),snapshot,'Jump to a party marker must move the camera only.');assert.equal(await b.page.evaluate(()=>globalThis.qaMainBoard.selected),selectedBefore);
      const centered=await b.page.evaluate(()=>{const board=globalThis.qaMainBoard;return {x:(board.width/2-board.camera.x)/board.camera.z,y:(board.height/2-board.camera.y)/board.camera.z};});
      assert(Math.abs(centered.x-tag.x)<.001 && Math.abs(centered.y-tag.y)<.001);
      const dark=await command(room,room.key,{type:'scene.ambient',ambient:'darkness'});await settled(b.page,dark.revision);await row(b.page).waitFor();
      assert.notDeepEqual(await canvasPixel(b.page,475,275),blue);assert(!await b.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      await visibleTagOverlay(b.page,tag.id,'Guard last seen');
      await b.page.screenshot({path:path.join(output,'party-report-through-darkness.png')});
      const day=await command(room,room.key,{type:'scene.ambient',ambient:'daylight'});await settled(a.page,day.revision);await settled(b.page,day.revision);
      const moved=await command(room,room.key,{type:'token.move',id:targetId,x:625,y:325,force:true});await settled(b.page,moved.revision);
      const afterMove=(await state(room)).scene.tags[0];assert.deepEqual(afterMove,tag,'Moving the reported creature must never move its static report.');
      assert(!await b.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      // A marker on an owned token cannot steal its native drag hit target.
      const own=await command(room,room.playerKey,{type:'tag.add',x:425,y:325,kind:'interest',label:'Token overlap marker'});await settled(a.page,own.revision);
      await drag(a.page,{x:425,y:325},{x:475,y:325});await a.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.tokens.find(row=>row.ownerId===globalThis.qaMainBoard.view.self.id)?.x===475);await motionSettled(a.page);
      assert(sentA.some(command=>command.type==='token.move' && command.id===room.tokenId),'A marker overlap must preserve token-body drag priority.');
      const overlap=(await state(room)).scene.tags.find(row=>row.label==='Token overlap marker');assert(Math.abs(overlap.x-425)<.00001);
      // Move the author away so the original reported point is no longer in
      // its own sight. Label-only edit and removal retain author authority.
      const outOfSight=await command(room,room.key,{type:'token.move',id:room.tokenId,x:125,y:425,force:true});await settled(a.page,outOfSight.revision);
      assert(!await a.page.evaluate(id=>globalThis.qaMainBoard.view.scene.tokens.some(row=>row.id===id),targetId));
      await row(a.page).locator('.party-marker-edit').click();await a.page.locator('#party-marker-label').fill('Guard reported earlier');await a.page.locator('#party-marker-save').click();await a.page.locator('#party-marker-dialog').waitFor({state:'hidden'});
      assert.equal((await state(room)).scene.tags.find(row=>row.id===tag.id).label,'Guard reported earlier');
      // A selected authored report can move to a newly visible point through
      // the explicit context action. An unseen destination is rejected by the
      // actual server without changing the saved marker.
      await row(a.page).locator('.party-marker-jump').click();await a.page.locator('#zoom-fit').click();
      const movedReportPoint=await contextMap(a.page,225,425);await a.page.getByRole('menuitem',{name:'Move selected marker here',exact:true}).click();await a.page.locator('#party-marker-save').click();await a.page.locator('#party-marker-dialog').waitFor({state:'hidden'});
      tag=(await state(room)).scene.tags.find(row=>row.id===tag.id);assert.deepEqual({x:tag.x,y:tag.y},movedReportPoint);
      // Exercise rejection through the real HTTP service outside the browser;
      // its expected403 is distinct from unexpected browser console errors.
      const unseen=await fetch(app.url+`/api/rooms/${room.view.id}/command`,{method:'POST',headers:{Authorization:'Bearer '+room.playerKey,'Content-Type':'application/json'},body:JSON.stringify({type:'tag.update',id:tag.id,x:525,y:325,kind:tag.kind,label:tag.label})});
      assert.equal(unseen.status,403);assert.deepEqual((await state(room)).scene.tags.find(row=>row.id===tag.id),tag,'An unseen movement destination must fail unchanged.');
      const foreignBefore=await state(room),foreign=await fetch(app.url+`/api/rooms/${room.view.id}/command`,{method:'POST',headers:{Authorization:'Bearer '+bKey,'Content-Type':'application/json'},body:JSON.stringify({type:'tag.update',id:tag.id,label:'Foreign edit'})});
      assert.equal(foreign.status,403);assert.deepEqual(await state(room),foreignBefore,'A forged nonauthor edit must fail unchanged.');
      await row(a.page,overlap.id).locator('.party-marker-remove').click();await a.page.waitForFunction(id=>!globalThis.qaMainBoard.view.scene.tags.some(row=>row.id===id),overlap.id);
      await row(dm.page).locator('.party-marker-edit').click();await dm.page.locator('#party-marker-kind').selectOption('danger');await dm.page.locator('#party-marker-save').click();await dm.page.locator('#party-marker-dialog').waitFor({state:'hidden'});
      assert.equal((await state(room)).scene.tags.find(row=>row.id===tag.id).kind,'danger');
      // Manual fog and the lack of an own observer do not erase separately
      // authorized static reports. Neither grants new terrain/entity data.
      await command(room,room.key,{type:'fog.set',enabled:true});await command(room,room.key,{type:'fog.all',reveal:false});
      const revoke=await command(room,room.key,{type:'token.delete',id:bToken.id});await settled(b.page,revoke.revision);await row(b.page).waitFor();assert.equal(await b.page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision.observers.length),0);
      await visibleTagOverlay(b.page,tag.id,'Guard reported earlier');
      const mobile=await pageFor(room,bKey,'player',{width:390,height:844});await mobile.page.locator('#mobile-campaign').click();await mobile.page.locator('#campaign-tab-table').click();await row(mobile.page).waitFor();
      await readableMarkerLabel(row(mobile.page).locator('.party-marker-jump'));
      await row(mobile.page).locator('.party-marker-jump').click();assert.equal(await row(mobile.page).locator('.party-marker-edit,.party-marker-remove').count(),0);
      assert(await mobile.page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth));await mobile.page.screenshot({path:path.join(output,'party-report-no-observer-390.png'),fullPage:true});
      await mobile.page.getByRole('button',{name:'Close campaign',exact:true}).click();await visibleTagOverlay(mobile.page,tag.id,'Guard reported earlier');
      await mobile.page.locator('#game-settings').click();await mobile.page.locator('#leave-game').click();await mobile.page.locator('#lobby').waitFor({state:'visible'});
      const previewBefore=await state(room),previewRequests=[];let previewSockets=0;
      mobile.page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/api/'))previewRequests.push(request.method());});mobile.page.on('websocket',()=>previewSockets++);
      const saved=mobile.page.locator('.saved-table-row').filter({has:mobile.page.locator('.saved-table strong',{hasText:room.view.name})});await saved.locator('.saved-table').click();
      await saved.locator('.saved-preview-canvas').waitFor({state:'visible'});await saved.locator('.saved-preview-status').waitFor({state:'hidden'});
      await visibleTagOverlay(mobile.page,tag.id,'Guard reported earlier','.saved-table-preview');assert(!String(await saved.locator('.saved-preview-canvas').getAttribute('aria-label')).includes('Reported moving creature'));
      assert(previewRequests.length>0 && previewRequests.every(method=>method==='GET'));assert.equal(previewSockets,0);assert.deepEqual(await state(room),previewBefore,'A static marker in saved preview remains read-only.');
      await family('390px 120-character unbroken party label, usable controls and connected keyboard focus',async()=>{
        const longLabel='X'.repeat(120);await dm.page.setViewportSize({width:390,height:844});
        if(!await dm.page.locator('body').evaluate(body=>body.classList.contains('campaign-open')))await dm.page.locator('#mobile-campaign').click();
        await dm.page.locator('#campaign-tab-table').click();await row(dm.page).locator('.party-marker-edit').click();
        await dm.page.locator('#party-marker-label').fill(longLabel);await dm.page.locator('#party-marker-save').click();await dm.page.locator('#party-marker-dialog').waitFor({state:'hidden'});
        await b.page.waitForFunction(({id,label})=>globalThis.qaMainBoard.view.scene.tags.some(marker=>marker.id===id && marker.label===label),{id:tag.id,label:longLabel});
        const longRow=row(dm.page),jump=longRow.locator('.party-marker-jump'),edit=longRow.locator('.party-marker-edit'),remove=longRow.locator('.party-marker-remove');
        await longRow.scrollIntoViewIfNeeded();
        await readableMarkerLabel(jump);
        assert.equal(await jump.innerText(),longLabel);assert.equal(longLabel.length,120);assert(!/\s/.test(longLabel));
        const fit=await longRow.evaluate(node=>{
          const label=node.querySelector('.party-marker-jump'),rect=node.getBoundingClientRect();
          return {rowFits:node.scrollWidth<=node.clientWidth+1,labelFits:label.scrollWidth<=label.clientWidth+1 && label.scrollHeight<=label.clientHeight+1,inViewport:rect.left>=0 && rect.right<=innerWidth,width:rect.width};
        });
        assert(fit.rowFits && fit.labelFits && fit.inViewport && fit.width>0,'The full unbroken 120-character label must wrap within its 390px marker row without clipping.');
        assert(await dm.page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'A maximum-length unbroken marker label must not cause horizontal page overflow.');
        for(const control of [jump,edit,remove]){
          await control.scrollIntoViewIfNeeded();
          assert(await control.isVisible());assert(await control.isEnabled());
          const rect=await control.boundingBox();assert(rect && rect.width>=44 && rect.height>=44 && rect.x>=0 && rect.x+rect.width<=390 && rect.y>=0 && rect.y+rect.height<=844,'Jump/Edit/Remove need reachable 44px targets beside the long label.');
        }
        const hiddenView=await b.page.evaluate(()=>globalThis.qaMainBoard.view);
        assert(!JSON.stringify(hiddenView).includes(targetId) && !JSON.stringify(hiddenView).includes('Reported moving creature'),'A long shared label must not disclose its unseen target.');
        await dm.page.screenshot({path:path.join(output,'party-report-long-label-390.png'),fullPage:true});
        const focused=control=>control.evaluate(node=>document.activeElement===node && node.isConnected && !node.disabled && node.getClientRects().length>0);
        const focusOutline=async control=>{
          const outline=await control.evaluate(node=>{const style=getComputedStyle(node);return {visible:node.matches(':focus-visible'),style:style.outlineStyle,width:parseFloat(style.outlineWidth)};});
          assert(outline.visible && outline.style!=='none' && outline.width>=2,'Keyboard focus needs a visible current marker-control outline.');await readableMarkerLabel(control,'outlineColor');
        };
        await jump.hover();await readableMarkerLabel(jump);await dm.page.mouse.move(20,20);
        await jump.focus();await readableMarkerLabel(jump);await dm.page.keyboard.press('Enter');assert(await focused(jump),'Jump must retain focus on its current connected control after rerendering.');
        assert.equal(await jump.getAttribute('aria-pressed'),'true');await readableMarkerLabel(jump);await focusOutline(jump);
        await dm.page.keyboard.press('Tab');assert(await focused(edit));await focusOutline(edit);await dm.page.keyboard.press('Enter');
        await dm.page.locator('#party-marker-dialog').waitFor({state:'visible'});assert(await focused(dm.page.locator('#party-marker-label')));assert.equal(await dm.page.locator('#party-marker-label').inputValue(),longLabel);
        await dm.page.keyboard.press('Escape');await dm.page.locator('#party-marker-dialog').waitFor({state:'hidden'});assert(await focused(edit),'Closing the editor must return to the current connected Edit control.');
        await dm.page.keyboard.press('Tab');assert(await focused(remove));await focusOutline(remove);await dm.page.keyboard.press('Enter');await b.page.waitForFunction(()=>!globalThis.qaMainBoard.view.scene.tags.length);await settled(dm.page,(await state(room)).revision);
        assert(await dm.page.evaluate(()=>{const active=document.activeElement;return !!active && active!==document.body && active.isConnected && !active.disabled && active.getClientRects().length>0;}),'Removing the last marker must leave focus on a connected visible fallback.');
      });
      await mobile.context.close();await dm.context.close();await b.context.close();await a.context.close();
    });

    await family('390px light/wall controls and no-observer/Add assignment flow',async()=>{
      const room=await create('Spatial mobile controls'),{page,context}=await pageFor(room,room.key,'dm',{width:390,height:844});
      await panel(page,'scene');await details(page,'details.wall-controls');await page.locator('#wall-mode').selectOption('polyline');
      assert(await page.locator('details.wall-controls').getByRole('button',{name:'Finish',exact:true}).isVisible());
      await page.locator('details.wall-controls').getByRole('button',{name:'Cancel',exact:true}).click();
      await details(page,'#scene-light-controls');await page.locator('#light-ambient').selectOption('darkness');
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.ambient==='darkness');
      await details(page,'#light-precise');
      const form=page.locator('#add-light-form');await form.getByLabel('New light X (px)',{exact:true}).fill('125');await form.getByLabel('New light Y (px)',{exact:true}).fill('325');await form.getByLabel('New light range (ft)',{exact:true}).fill('20');await form.getByRole('button',{name:'Place light',exact:true}).click();
      await page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.lights.length===1);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),'390px spatial controls must not overflow the page.');
      await page.screenshot({path:path.join(output,'spatial-controls-390.png'),fullPage:true});
      const noToken=await command(room,room.key,{type:'token.delete',id:room.tokenId});await settled(page,noToken.revision);
      const player=await pageFor(room,room.playerKey,'player',{width:390,height:844});
      assert.match(await player.page.locator('#board-hint').innerText(),/token.*control|control.*token|ask the GM.*assign.*token/i);
      assert.equal(await player.page.evaluate(()=>globalThis.qaMainBoard.view.scene.vision.observers.length),0);
      await closeDrawer(page);await page.locator('#mobile-campaign').click();await page.locator('#campaign-tab-table').click();
      await page.locator('#campaign-slate #add-token').click();await page.locator('#new-token-name').fill('New mobile observer');await page.getByRole('button',{name:'Place token',exact:true}).click();
      await panel(page,'token');await page.locator('#selected-name').filter({hasText:'New mobile observer'}).waitFor();
      const added=(await state(room)).scene.tokens.find(row=>row.name==='New mobile observer');assert(added);
      // The existing GM assignment form is the supported path; no player-only
      // Add capability or new endpoint is introduced for a no-observer state.
      if(!await page.locator('#token-settings').evaluate(node=>node.open))await page.locator('#token-settings > summary').click();
      await page.locator('#token-owner').selectOption(room.playerId);await page.locator('#token-form').getByRole('button',{name:'Update token',exact:true}).click();
      await player.page.waitForFunction(()=>globalThis.qaMainBoard.view.scene.vision.observers.length===1);
      assert((await player.page.locator('#board-hint').innerText()).length>0);
      await player.context.close();await context.close();
    });

    assert.deepEqual(pageErrors,[],'Native spatial pages must have no page errors.');
    assert.deepEqual(consoleErrors,[],'Native spatial pages must have no console errors.');
    assert.deepEqual(missingAssets,[],'The completed build must publish every requested spatial asset.');
    if(pendingFamilies.length)throw new Error('Spatial QA preparation is incomplete: '+pendingFamilies.join('; '));
  } catch(error) {
    issues.push(error.message);
    if(browser)for(const context of browser.contexts())for(const page of context.pages())if(!page.isClosed()){
      const stamp=Date.now();
      const diagnostic=await page.evaluate(()=>({url:location.href,lobbyError:document.querySelector('#lobby-error')?.textContent,
        toast:document.querySelector('#toast')?.textContent,status:document.querySelector('#game-status')?.textContent,
        board:globalThis.qaMainBoard && {room:qaMainBoard.view?.id,name:qaMainBoard.view?.name,self:qaMainBoard.view?.self,tokens:qaMainBoard.view?.scene.tokens.length,vision:qaMainBoard.visionLayer.stats()}})).catch(error=>({diagnosticError:error.message}));
      console.error(JSON.stringify({spatialFailureDiagnostic:diagnostic}));await fsp.writeFile(path.join(output,'failure-diagnostic-'+stamp+'.json'),JSON.stringify(diagnostic,null,2));
      await page.screenshot({path:path.join(output,'failure-'+stamp+'.png'),fullPage:true}).catch(()=>{});
    }
    throw error;
  } finally {
    const result={completed,pendingFamilies,pageErrors,consoleErrors,missingAssets,issues};
    await fsp.writeFile(path.join(output,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
    if(browser)await browser.close();if(app)await app.close();
    assert(path.resolve(directory).startsWith(path.resolve(output)+path.sep));await fsp.rm(directory,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
