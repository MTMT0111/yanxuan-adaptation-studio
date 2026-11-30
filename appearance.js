(() => {
  const key = 'story-diagnosis.appearance';
  const system = matchMedia('(prefers-color-scheme: dark)');
  let preference = 'system';
  const normalize = value => ['dark', 'light'].includes(value) ? value : 'system';
  try { preference = normalize(localStorage.getItem(key)); } catch {}

  function apply() {
    document.documentElement.dataset.theme = preference === 'system'
      ? (system.matches ? 'dark' : 'light') : preference;
    const field = document.getElementById('appearance');
    if (field) field.value = preference;
    document.dispatchEvent(new Event('desk:appearance'));
  }
  apply();
  system.addEventListener('change', () => { if (preference === 'system') apply(); });
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    preference = normalize(event.newValue);
    apply();
  });
  document.addEventListener('DOMContentLoaded', () => {
    const field = document.getElementById('appearance');
    field.value = preference;
    field.addEventListener('change', () => {
      preference = normalize(field.value);
      try { localStorage.setItem(key, preference); } catch {}
      apply();
    });
    const motionKey = 'story-diagnosis.ambient-motion';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const toggle = document.getElementById('ambient-motion');
    let override;
    try { override = localStorage.getItem(motionKey); } catch {}
    function setMotion() {
      const running = override ? override === 'on' : !reduced.matches;
      document.documentElement.dataset.ambientMotion = running ? 'on' : 'off';
      toggle.setAttribute('aria-pressed', String(running));
      toggle.title = running ? '暂停背景动效' : '播放背景动效';
      toggle.querySelector('use').setAttribute('href', '/vendor/review-tools.svg#' + (running ? 'Pause' : 'Play'));
    }
    toggle.addEventListener('click', () => {
      override = document.documentElement.dataset.ambientMotion === 'on' ? 'off' : 'on';
      try { localStorage.setItem(motionKey, override); } catch {}
      setMotion();
    });
    reduced.addEventListener('change', setMotion);
    window.addEventListener('storage', event => {
      if (event.key !== motionKey && event.key !== null) return;
      override = event.newValue;
      setMotion();
    });
    setMotion();
  });
  document.addEventListener('desk:view', event => {
    const current = document.getElementById('desk-location');
    if (!current) return;
    const hash = location.hash;
    if (event.detail === 'case-library') {
      current.textContent = document.querySelector('#case-library .library-nav [aria-current]')?.textContent || '改编案例库';
      return;
    }
    const link = [...document.querySelectorAll('#resources a')].find(a => a.hash === hash);
    current.textContent = link?.querySelector('span')?.textContent
      || document.getElementById(event.detail)?.getAttribute('aria-label') || '';
  });
})();
