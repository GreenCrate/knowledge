// Progressive enhancements only; every page works without JavaScript.
(() => {
  // Sidebar filter
  const input = document.getElementById('nav-filter');
  if (input) {
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      document.querySelectorAll('.nav-group[data-section]').forEach((group) => {
        let shown = 0;
        group.querySelectorAll('.nav-link[data-filter]').forEach((a) => {
          const hit = !q || a.dataset.filter.includes(q);
          a.hidden = !hit;
          if (hit) shown++;
        });
        group.hidden = q && shown === 0;
        if (q && shown) group.open = true;
      });
    });
  }

  // Remember collapsed sidebar groups
  const KEY = 'wiki:closed-groups';
  const closed = new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
  document.querySelectorAll('.nav-group[data-section]').forEach((g) => {
    const current = g.querySelector('.is-current');
    if (closed.has(g.dataset.section) && !current) g.open = false;
    g.addEventListener('toggle', () => {
      g.open ? closed.delete(g.dataset.section) : closed.add(g.dataset.section);
      localStorage.setItem(KEY, JSON.stringify([...closed]));
    });
  });
  // Keep the current page visible in the sidebar without scrolling the page itself.
  const sidebar = document.getElementById('sidebar');
  const cur = sidebar?.querySelector('.nav-link.is-current');
  if (cur && cur.offsetTop > sidebar.clientHeight * 0.7) sidebar.scrollTop = cur.offsetTop - sidebar.clientHeight / 2;

  // Mobile menu
  const toggle = document.querySelector('.menu-toggle');
  toggle?.addEventListener('click', () => {
    const open = document.body.classList.toggle('nav-open');
    toggle.setAttribute('aria-expanded', String(open));
  });

  // Copy wiki-link chips
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.classList.add('copied');
        setTimeout(() => btn.classList.remove('copied'), 1400);
      } catch { /* clipboard unavailable */ }
    });
  });
})();
