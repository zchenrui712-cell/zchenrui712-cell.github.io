(() => {
  const links = [...document.querySelectorAll('a[data-enlarge]')];
  if (!links.length || typeof HTMLDialogElement === 'undefined') return;

  const viewer = document.createElement('dialog');
  viewer.className = 'photo-view';
  viewer.setAttribute('aria-label', 'Photo viewer');
  viewer.innerHTML = `
    <header><span></span><button type="button" autofocus aria-label="Close photo">✕</button></header>
    <img alt="">
    <footer>
      <button type="button" aria-label="Previous photo">←</button>
      <span aria-live="polite"></span>
      <button type="button" aria-label="Next photo">→</button>
    </footer>`;
  document.body.append(viewer);
  const [close, previous, next] = viewer.querySelectorAll('button');
  const image = viewer.querySelector('img');
  if (links.length === 1) {
    previous.hidden = next.hidden = true;
    viewer.querySelector('header span').hidden = true;
    viewer.querySelector('header').style.justifyContent = 'flex-end';
  }
  let current = 0;

  function display(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    image.alt = link.querySelector('img').alt;
    image.src = link.href;
    viewer.querySelector('header span').textContent = (current + 1) + ' / ' + links.length;
    const caption = link.parentElement.querySelector('figcaption');
    viewer.querySelector('footer span').textContent = caption.querySelector('span')?.textContent || caption.innerText.replace(/\s*\n\s*/g, ' · ');
  }
  links.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
      event.preventDefault();
      display(index);
      viewer.showModal();
    });
  });
  close.onclick = () => viewer.close();
  previous.onclick = () => display(current - 1);
  next.onclick = () => display(current + 1);
  viewer.addEventListener('keydown', event => {
    if (links.length === 1) return;
    if (event.key === 'ArrowLeft') previous.click();
    if (event.key === 'ArrowRight') next.click();
  });
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
})();
