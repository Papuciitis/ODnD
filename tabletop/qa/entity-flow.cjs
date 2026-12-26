const assert = require('node:assert/strict');

// Two real tabs in one fresh browser context. The builder owns the library,
// the GM owns placement and the room only gets the resulting combat stats.
module.exports = async function entities({create, pageFor, state, panel, point, command, settled, observe}) {
  const room = await create('The wandering bestiary');
  const {page, context} = await pageFor(room);
  const name = 'Wax Sentinel';
  const copies = data => data.scene.tokens.filter(token => token.name === name);
  try {
    await panel(page, 'compendium');
    await page.locator('#compendium-kind').selectOption('entity');
    const card = page.locator('article[data-source-kind=entity]').filter({hasText:name});
    const newTab = context.waitForEvent('page');
    await page.locator('#compendium-builder').click();
    const builder = await newTab;
    observe(builder);
    await builder.locator('#entity-name').fill(name);
    await builder.locator('#entity-hp').fill('37');
    await builder.locator('#entity-ac').fill('16');
    await builder.getByRole('button', {name:'Copy component', exact:true}).click();
    await builder.locator('.entity-component-row').first().waitFor();
    await builder.locator('#entity-save').click();
    await builder.locator('#entity-status').filter({hasText:'Saved ' + name}).waitFor();
    const id = await builder.locator('#entity-saved').inputValue();
    assert(id && new URLSearchParams(new URL(builder.url()).hash.slice(1)).get('entity') === id);
    await builder.reload();
    await builder.locator('.entity-component-row').first().waitFor();
    assert.equal(await builder.locator('#entity-name').inputValue(), name);

    await page.bringToFront();
    await card.locator('summary').click();
    assert((await card.getByRole('link', {name:'Edit entity'}).getAttribute('href')).includes(encodeURIComponent(id)));
    await card.getByRole('button', {name:'Place'}).click();
    const waitCopies = count => page.waitForFunction(({name,count}) =>
      qaMainBoard.view.scene.tokens.filter(token => token.name === name).length === count, {name,count});
    await waitCopies(1);
    // Placement opens the new token's inspector. Return to the guide for the next copy.
    await panel(page, 'compendium');
    const canvas = page.locator('#map-canvas'), rect = await canvas.boundingBox();
    const target = await point(page, 625, 425);
    await card.dragTo(canvas, {targetPosition:{x:target.x - rect.x, y:target.y - rect.y}});
    await waitCopies(2);
    const [first, second] = copies(await state(room));
    assert.deepEqual([second.x, second.y], [625, 425]);
    for (const token of [first, second]) {
      assert.deepEqual([token.hp, token.resources.armorClass.current], [37, 16]);
      assert.equal(token.statblock.sourceId, '');
      assert(!JSON.stringify(token).includes(id));
    }
    const changed = await command(room, room.key, {type:'token.stats', id:first.id, hp:5});
    await settled(page, changed.revision);
    await panel(page, 'compendium');
    await builder.bringToFront();
    await builder.locator('#entity-name').fill('Snow Sentinel');
    await builder.locator('#entity-save').click();
    await builder.locator('#entity-status').filter({hasText:'Saved Snow Sentinel'}).waitFor();
    await page.bringToFront();
    await card.waitFor({state:'detached'});
    await page.locator('article[data-source-kind=entity]').filter({hasText:'Snow Sentinel'}).waitFor();
    assert.deepEqual(copies(await state(room)).map(token => token.hp), [5, 37]);
  } finally {
    await context.close();
  }
};
