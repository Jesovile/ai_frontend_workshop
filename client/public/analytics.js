// "Third-party analytics": loaded synchronously in <head>, blocks parsing and first paint.
(function () {
  var start = Date.now();
  while (Date.now() - start < 1500) {}
  window.__analyticsReady = true;
})();
