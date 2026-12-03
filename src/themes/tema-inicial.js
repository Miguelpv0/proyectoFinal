(function () {
  try {
    const tema = localStorage.getItem('traza.theme');
    if (tema) document.documentElement.setAttribute('data-theme', tema);
  } catch { }
})();
