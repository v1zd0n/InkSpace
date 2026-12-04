/** Progressive enhancements for static pages. Their content also works without scripts. */
export function interactionsFor(body: string): string {
  const marks = ['data-countdown-at', 'data-collection-filter', 't-scene--parallax'];
  if (!marks.some((mark) => body.includes(mark))) return '';
  return `<script>
  (() => {
    // The layers of a scene lean a little after the mouse; not on touch, not with less motion.
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    if (matchMedia('(hover: hover) and (pointer: fine)').matches)
      for (const scene of document.querySelectorAll('.t-scene--parallax')) {
        let frame = 0;
        const lean = (x, y) => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            scene.style.setProperty('--scene-x', still.matches ? '0' : x.toFixed(3));
            scene.style.setProperty('--scene-y', still.matches ? '0' : y.toFixed(3));
          });
        };
        scene.classList.add('t-scene--follow');
        scene.addEventListener('pointermove', (event) => {
          const box = scene.getBoundingClientRect();
          lean((event.clientX - box.left) / box.width - 0.5, (event.clientY - box.top) / box.height - 0.5);
        });
        scene.addEventListener('pointerleave', () => lean(0, 0));
      }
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
