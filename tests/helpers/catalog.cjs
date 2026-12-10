'use strict';
const assets = require('./compiled-assets.cjs');
module.exports = function builtCatalog() {
  return assets.fixture().catalog;
};
module.exports.live = () => assets.live().catalog;
