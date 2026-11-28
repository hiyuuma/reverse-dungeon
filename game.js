(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.ReverseDungeon = api;
    window.addEventListener('DOMContentLoaded', function () {
      if (api.mount) api.mount(window.document);
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WIDTH = 8;
  const HEIGHT = 6;

  function createEmptyGrid() {
    return Array.from({ length: HEIGHT }, function () {
      return Array.from({ length: WIDTH }, function () { return null; });
    });
  }

  return {
    WIDTH,
    HEIGHT,
    createEmptyGrid,
    mount: null
  };
});
