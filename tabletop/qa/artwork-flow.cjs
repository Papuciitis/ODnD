const assert=require('node:assert/strict');
const path=require('node:path');

async function lexend(page){
  const report=await page.evaluate(async()=>{
    await document.fonts.ready;
    const different=[...document.querySelectorAll('body *')].filter(el=>
      el.getClientRects().length && (el.matches('button,input,textarea,select,canvas') ||
        [...el.childNodes].some(n=>n.nodeType===3 && n.nodeValue.trim())) &&
      !getComputedStyle(el).fontFamily.toLowerCase().startsWith('lexend'));
    return {loaded:[...document.fonts].some(font=>font.family.includes('Lexend') && font.status==='loaded'),
      different:different.map(el=>[el.tagName,el.id,el.className,getComputedStyle(el).fontFamily]).slice(0,10)};
  });
  assert.equal(report.loaded,true);
  assert.deepEqual(report.different,[]);
}

module.exports=async function artwork({app,browser,create,pageFor,observe,output,state}){
  const context=await browser.newContext({viewport:{width:1360,height:910}});
  const page=await context.newPage();observe(page);
  const title='Beyond the red dunes',kicker='Chapter 2';
  await page.goto(app.url+'/tabletop/');
  await page.locator('#create-game:enabled').waitFor();
  await lexend(page);
  assert(!await page.getByText('Starting map',{exact:true}).count());
  await page.locator('#edit-lobby-art').click();
  await lexend(page);
  const png=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=960;canvas.height=600;
    const ctx=canvas.getContext('2d');
    const sky=ctx.createLinearGradient(0,0,0,600);
    sky.addColorStop(0,'#291c40');sky.addColorStop(.58,'#dc6644');sky.addColorStop(1,'#ffb56f');
    ctx.fillStyle=sky;ctx.fillRect(0,0,960,600);
    ctx.beginPath();ctx.arc(456,258,109,0,Math.PI*2);ctx.fillStyle='#ffdb83';ctx.fill();
    for(const [color,x,y] of [['#933f40',20,415],['#612942',806,468],['#251d34',187,563]]){
      ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y+270,1000,380,0,0,Math.PI*2);ctx.fill();
    }
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.locator('#art-file').setInputFiles({name:'Dunes.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.locator('#art-save:enabled').waitFor();
  await page.locator('#art-kicker').fill(kicker);
  await page.locator('#art-caption').fill(title);
  await page.locator('#art-position').focus();
  await page.keyboard.press('Home');
  for(let n=0;n<4;n++)await page.keyboard.press('PageUp');
  const crop=await page.locator('#art-position').inputValue();
  assert.notEqual(crop,'25');
  await page.locator('#art-save').click();
  await page.reload();
  await page.locator('#create-game:enabled').waitFor();
  await page.waitForFunction(()=>document.querySelector('#banner-art').src.startsWith('data:image/'));
  assert.equal(await page.locator('#lobby-caption').textContent(),title);
  assert.equal(await page.locator('#lobby-kicker').textContent(),kicker);
  const banner=await page.locator('#banner-art').evaluate(async img=>{
    await img.decode();const style=getComputedStyle(img);
    return {same:document.querySelector('#lobby-art').src===img.src,mask:style.maskImage,position:style.objectPosition};
  });
  assert(banner.same);assert.match(banner.mask,/linear-gradient/);assert(banner.position.endsWith(crop+'%'));
  await page.screenshot({path:path.join(output,'custom-lobby.png')});
  await page.locator('#edit-lobby-art').click();
  await page.locator('#art-default').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#lobby-caption').textContent(),title);
  const room=await create('The western pass'),before=await state(room);
  const player=await pageFor(room,room.playerKey,'player');
  await page.locator('#join-tab').click();
  await page.locator('#nickname').fill('Keeper');
  await page.locator('#join-code').fill(app.url+'/tabletop/#room='+room.view.id+'&key='+room.key);
  await page.locator('#join-game').click();
  await page.locator('#game-status').filter({hasText:'Local preview connected'}).waitFor();
  await lexend(page);
  assert.equal(await player.page.locator('#banner-art').getAttribute('src'),'watchfire.svg');
  assert.equal((await state(room)).artwork,undefined);
  await page.locator('#game-settings').click();
  await page.locator('#edit-table-art').click();
  await page.locator('#art-use-local').click();
  await page.locator('#art-save').click();
  await player.page.waitForFunction(()=>document.querySelector('#banner-art').src.startsWith('data:image/'));
  assert.equal(await player.page.locator('#table-caption').textContent(),title);
  assert.equal(await player.page.locator('#edit-table-art').isHidden(),true);
  assert.equal(await player.page.evaluate(()=>qaMainBoard.fontFamily.includes('Lexend')),true);
  assert.equal((await state(room)).scene.mapAsset,before.scene.mapAsset);
  await page.locator('#leave-game').click();
  await page.setViewportSize({width:390,height:844});
  await page.locator('#edit-lobby-art').click();
  await lexend(page);
  assert(await page.locator('#art-editor').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.locator('#art-default').click();
  await page.locator('#art-caption').fill('');
  await page.locator('#art-save').click();
  assert.equal(await page.locator('#lobby-caption').textContent(),'');
  assert.equal(await page.locator('#banner-art').getAttribute('src'),'watchfire.svg');
  assert.equal((await state(room)).artwork.title,title);
  await player.context.close();await context.close();
};
