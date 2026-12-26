const html = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const size = (n) => n < 1000 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1e3)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(1)} MB` : `${(n / 1e9).toFixed(2)} GB`;

/** The page the phone sees. Everything is inline, it loads nothing from the internet. */
export const page = (files) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>handover</title>
<style>
  :root { color-scheme: light; --ink: #101014; --paper: #f4f1ea; --accent: #3d6bff; }
  * { box-sizing: border-box; }
  body { margin: 0 auto; max-width: 34rem; padding: 1.5rem 1.25rem 3rem; background: var(--paper); color: var(--ink); font: 1.0625rem/1.45 system-ui, sans-serif; }
  h1 { margin: 0 0 1.5rem; font-size: 2.25rem; line-height: 1; letter-spacing: -.04em; font-weight: 850; }
  h2 { margin: 2rem 0 .75rem; font-size: 1.125rem; }
  label { display: block; padding: 2.5rem 1rem; background: var(--accent); color: #fff; font-weight: 750; font-size: 1.375rem; text-align: center; border-radius: 1rem; cursor: pointer; }
  label:focus-within { outline: 3px solid var(--ink); outline-offset: 3px; }
  input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border-top: 2px solid var(--ink); }
  li > * { display: flex; justify-content: space-between; gap: 1rem; padding: .9rem 0; color: inherit; overflow-wrap: anywhere; }
  li span:last-child { flex: none; font-variant-numeric: tabular-nums; }
  #sent:not(:empty) { margin-top: 1rem; }
  progress { display: block; width: 100%; height: .5rem; padding: 0; margin: 0 0 .75rem; accent-color: var(--accent); }
</style>
<h1>handover</h1>
<label>Send files to the computer<input type="file" multiple></label>
<ul id="sent" aria-live="polite"></ul>
${files.length ? `<h2>Files for you</h2><ul>${files.map((f, i) => `<li><a href="get/${i}" download><span>${html(f.name)}</span><span>${size(f.size)}</span></a></li>`).join('')}</ul>` : ''}
<script>
  const list = document.querySelector('#sent');
  const send = (file) => new Promise((done) => {
    const item = document.createElement('li'), row = document.createElement('p'), name = document.createElement('span'), state = document.createElement('span'), bar = document.createElement('progress');
    row.style.margin = 0; name.textContent = file.name; state.textContent = '0 %'; bar.max = 1; bar.value = 0; bar.setAttribute('aria-label', file.name);
    row.append(name, state); item.append(row, bar); list.append(item);
    const x = new XMLHttpRequest();
    x.upload.onprogress = (e) => { bar.value = e.loaded / (e.total || 1); state.textContent = Math.floor(bar.value * 100) + ' %'; };
    x.onloadend = () => { state.textContent = x.status === 200 ? 'Done' : 'Failed, try again'; if (x.status === 200) bar.remove(); done(); };
    x.open('PUT', 'put/' + encodeURIComponent(file.name)); x.send(file);
  });
  document.querySelector('input').onchange = async (e) => { const files = [...e.target.files]; e.target.value = ''; for (const f of files) await send(f); };
</script>
</html>`;
