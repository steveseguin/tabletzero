(() => {
  const status = document.getElementById('assembly-run-status');
  const list = document.getElementById('assembly-reviewed-runs');
  if (!status || !list) return;
  (async () => {
    try {
      const response = await fetch('./runs/index.json', {cache: 'no-cache'});
      if (!response.ok) throw new Error('Run index unavailable');
      const index = await response.json();
      if (!Array.isArray(index.runs)) throw new Error('Invalid run index');
      const ids = index.runs.map(row => row.run_id);
      if (ids.some(id => typeof id !== 'string' || id.length > 96 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))) throw new Error('Invalid run ID');
      const rows = document.createDocumentFragment();
      for (const id of ids) {
        const item = document.createElement('li');
        const responseLink = document.createElement('a');
        responseLink.href = './runs/' + id + '/response.md';
        responseLink.textContent = id + ' — original response';
        const manifest = document.createElement('a');
        manifest.href = './runs/' + id + '/manifest.json';
        manifest.textContent = id + ' — provenance';
        item.append(responseLink, ' · ', manifest);
        rows.append(item);
      }
      list.replaceChildren(rows);
      list.hidden = !ids.length;
      status.textContent = ids.length === 1 ? '1 reviewed independent run.' : ids.length + ' reviewed independent runs.';
    } catch {
      status.textContent = 'Run status unavailable. See the run index below.';
    }
  })();
})();
