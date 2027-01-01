// Opening an index from Finder has no HTTP origin for module imports.
// Load the portable bundle only for that case. No local files are uploaded.
function failedToStart() {
  const display = document.getElementById('display');
  display.innerHTML = '<div class="startup fault"><span>Calculator files could not load.</span><a href="https://jujharaujla.github.io/firebird-calculator/">Open the hosted calculator</a></div>';
}
if (location.protocol==='file:') {
  const script=document.createElement('script');
  script.src='./runtime/file.js';
  script.onerror=failedToStart;
  document.head.append(script);
} else {
  const font=document.createElement('link');
  font.rel='stylesheet';
  font.href='./font.css';
  document.head.append(font);
  import('./app.js').catch(failedToStart);
}
