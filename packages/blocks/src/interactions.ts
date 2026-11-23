/** Progressive enhancements for static pages. Their content also works without scripts. */
export function interactionsFor(body: string): string {
  if (!body.includes('data-countdown-at') && !body.includes('data-collection-filter')) return '';
  return `<script>
  (() => {
    for (const select of document.querySelectorAll('[data-collection-filter]')) {
      const label = select.closest('label');
      const row = select.closest('.t-columns');
      if (!label || !row) continue;
      const items = Array.from(row.children).filter((item) => item.classList.contains('t-column'));
      select.addEventListener('change', () => {
        const selected = select.value ? new Set(select.value.split(',').map(Number)) : null;
        items.forEach((item, index) => { item.hidden = Boolean(selected && !selected.has(index)); });
      });
      label.hidden = false;
    }
    const clocks = Array.from(document.querySelectorAll('[data-countdown-at]'), (element) => ({
      element,
      starts: Date.parse(element.dateTime),
      original: element.textContent,
      units: element.dataset.countdownUnits.split('|')
    })).filter(({ starts }) => Number.isFinite(starts));
    const update = () => {
      let upcoming = false;
      for (const { element, starts, original, units } of clocks) {
        const difference = starts - Date.now();
        if (difference <= 0) {
          element.textContent = original;
          continue;
        }
        upcoming = true;
        const minutes = Math.ceil(difference / 60000);
        const parts = [Math.floor(minutes / 1440), Math.floor(minutes / 60) % 24, minutes % 60];
        element.textContent = parts.map((part, index) => part + ' ' + units[index]).join(' · ');
      }
      return upcoming;
    };
    if (update()) {
      const timer = setInterval(() => { if (!update()) clearInterval(timer); }, 15000);
    }
  })();
  </script>`;
}
