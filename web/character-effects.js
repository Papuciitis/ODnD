"use strict";

(() => {
  function restDice(character, classProgressions, timedEffects, minimum) {
    const {build, restDice: saved} = character;
    if (!build?.enabled) {
      return {maximum: saved.max, breakdown: [{label: 'Manual maximum', amount: saved.max}], pools: []};
    }

    const health = build.health;
    const manual = health.restMode === 'manual';
    const base = manual ? health.baseRestDice : character.level;
    const adjustments = timedEffects
      .filter(({effect}) => effect.restDice)
      .map(({effect, label, classId}) => ({label, amount: effect.restDice, classId}));
    if (health.restAdjustment) adjustments.push({label: 'Table adjustment', amount: health.restAdjustment});

    const breakdown = [{label: manual ? 'Manual base' : 'Character level', amount: base}, ...adjustments];
    const total = breakdown.reduce((sum, item) => sum + item.amount, 0);
    const maximum = Math.max(minimum, total);
    if (maximum > total) breakdown.push({label: 'Minimum rest dice', amount: maximum - total});

    if (manual) {
      return {maximum, breakdown, pools: [{id: 'manual', label: 'Manual rest dice', die: saved.die, max: maximum}]};
    }

    const pools = classProgressions.map(owner => ({
      id: 'class:' + owner.id,
      classId: owner.id,
      label: owner.cls.name,
      die: owner.cls.hitDie || saved.die,
      max: owner.level
    }));
    if (pools.length) {
      const poolFor = classId => pools.find(pool => pool.classId === classId) || pools[0];
      for (const {classId, amount} of adjustments.filter(item => item.amount > 0)) {
        poolFor(classId).max += amount;
      }
      for (const {classId, amount} of adjustments.filter(item => item.amount < 0)) {
        const first = poolFor(classId);
        let remaining = -amount;
        for (const pool of [first, ...pools.filter(pool => pool !== first)]) {
          const removed = Math.min(pool.max, remaining);
          pool.max -= removed;
          remaining -= removed;
          if (!remaining) break;
        }
      }
      pools[0].max += maximum - pools.reduce((sum, pool) => sum + pool.max, 0);
    }
    return {maximum, breakdown, pools};
  }

  globalThis.CharacterEffects = Object.freeze({restDice});
})();
