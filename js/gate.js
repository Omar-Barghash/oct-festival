// The 22 Dec festival is kept as a separate, passcode-locked version (Omar, 27 Dec 2026). First script on each of its pages:
// a browser that hasn't unlocked it goes to gate.html. This hides the pages from visitors; it is not encryption (the repo is public).
(function () {
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]gate/.test(location.search)) return;   // tests
  var ok = null; try { ok = localStorage.getItem('oct22_open'); } catch (e) {}
  if (ok === '1') return;
  var root = document.currentScript.src.replace(/js\/gate\.js.*$/, '');
  document.documentElement.style.display = 'none';
  location.replace(root + 'gate.html?to=' + encodeURIComponent(location.href.slice(root.length)));
})();
