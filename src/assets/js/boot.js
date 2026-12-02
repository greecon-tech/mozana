/* Runs before first paint: marks JS support and restores accessibility preferences. */
(function () {
  var d = document.documentElement;
  d.classList.add('js');
  try {
    var p = JSON.parse(localStorage.getItem('mozana-a11y') || '{}');
    var scale = [1, 1.15, 1.3][p.size] || 1;
    d.style.setProperty('--text-scale', scale);
    if (p.contrast) d.setAttribute('data-contrast', 'high');
    if (p.motion) d.setAttribute('data-motion', 'reduce');
  } catch (e) { /* storage unavailable: defaults apply */ }
})();
