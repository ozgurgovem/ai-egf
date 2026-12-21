(() => {
  const config = document.getElementById('jei-legacy-routes');
  if (!config) return;
  const destinations = JSON.parse(config.textContent);
  const redirectLegacyAnchor = () => {
    let key;
    try { key = decodeURIComponent(location.hash.slice(1)); }
    catch { return; }
    if (!Object.hasOwn(destinations, key)) return;
    const target = destinations[key];
    if (/^\/(tr|en)\/journal\/[a-z0-9-]+\/(?:#[^/]+)?$/.test(target)) location.replace(target);
  };
  redirectLegacyAnchor();
  window.addEventListener('hashchange', redirectLegacyAnchor);
})();
