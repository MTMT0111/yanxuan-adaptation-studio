(() => {
  const key = 'story-diagnosis.appearance';
  const system = matchMedia('(prefers-color-scheme: dark)');
  let preference = 'auto';
  const normalize = value => ['dark', 'light', 'system'].includes(value) ? value : 'auto';
  try { preference = normalize(localStorage.getItem(key)); } catch {}

  function syncField(field) {
    if (!field) return;
    field.value = preference === 'auto' && !field.querySelector('option[value="auto"]')
      ? 'system' : preference;
  }

  function apply() {
    document.documentElement.dataset.themePreference = preference;
    document.documentElement.dataset.theme = ['dark', 'light'].includes(preference)
      ? preference : (system.matches ? 'dark' : 'light');
    syncField(document.getElementById('appearance'));
    document.dispatchEvent(new Event('desk:appearance'));
  }
  apply();
  system.addEventListener('change', () => {
    if (preference === 'system' || preference === 'auto') apply();
  });
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    preference = normalize(event.newValue);
    apply();
  });
  document.addEventListener('DOMContentLoaded', () => {
    const field = document.getElementById('appearance');
    syncField(field);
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
      toggle.checked = running;
    }
    toggle.addEventListener('change', () => {
      override = toggle.checked ? 'on' : 'off';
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
    const settings = document.getElementById('display-settings');
    document.addEventListener('click', event => {
      if (!settings.contains(event.target)) settings.open = false;
    });
    settings.addEventListener('keydown', event => {
      if (settings.open && event.key === 'Escape') {
        settings.open = false;
        settings.querySelector('summary').focus();
      }
    });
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
