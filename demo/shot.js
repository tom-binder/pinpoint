// Demo helper for README screenshots (scripts/screenshots.sh): ?shot=panel | composer puts the overlay into that state.
// Without ?shot the demo behaves normally.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  const ready = () => new Promise((resolve) => {
    const t = setInterval(() => {
      const host = document.querySelector('pinpoint-overlay');
      if (host && host.comments && host.comments.length) { clearInterval(t); resolve(host); }
    }, 50);
  });
  ready().then((host) => {
    if (shot === 'panel') {
      host.selected = host.comments.find((c) => c.status === 'implemented')?.id;
      host.togglePanel(true);
    }
    if (shot === 'composer') {
      const el = document.querySelector('#confirm');
      const r = el.getBoundingClientRect();
      host.setMode(true);
      host.openComposer(el, r.left + r.width / 2, r.top + r.height / 2);
      const ta = host.shadowRoot.querySelector('.composer textarea');
      ta.value = 'D!: Primary action reads like a secondary one here – make it full contrast and show the room name in the label';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.documentElement.dataset.shotReady = '1';
  });
}
