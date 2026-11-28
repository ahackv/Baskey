const shops = {
  tesco: {name: 'Tesco', origin: 'https://www.tesco.com', path: /^\/shop\/en-GB\/products\/\d+\/?$/},
  sainsburys: {name: 'Sainsbury’s', origin: 'https://www.sainsburys.co.uk', path: /^\/groceries\/product\/[a-z0-9-]+\/?$/}
};

let tabKey = '';
let connectionDialog;
let run;
let currentDialog;
let refreshDialog = () => {};

function productLink(shop, value) {
  try {
    const url = new URL(value);
    if (url.origin === shops[shop].origin && shops[shop].path.test(url.pathname) &&
        !url.username && !url.password && !url.search && !url.hash) return url.href;
  } catch { /* Unavailable links are explained in the product list. */ }
  return '';
}

function link(text, href) {
  const a = document.createElement('a');
  a.textContent = text;
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

async function api(route, payload) {
  const personal = Boolean(tabKey);
  if (personal && (location.protocol !== 'https:' || !['config','start','status','cancel'].includes(route))) throw Error('Open the HTTPS BasketPilot site to use your H key.');
  const post = personal || Boolean(payload);
  const headers = post ? {'Content-Type':'application/json'} : {};
  if (personal) {
    headers['x-basketpilot-h-key'] = tabKey;
    headers['x-basketpilot-free-credits'] = 'confirmed';
  }
  const response = await fetch('/api/live/' + route, {
    method: post ? 'POST' : 'GET', mode:'same-origin', credentials:'same-origin', redirect:'error', cache:'no-store', headers,
    ...(post ? {body:JSON.stringify(payload || {})} : {})
  });
  let data;
  try { data = await response.json(); }
  catch { throw Error('The H service could not be reached.'); }
  if (!response.ok) throw Error(data.error || 'The H service could not complete this request.');
  return data;
}

async function poll(session) {
  clearTimeout(session.timer);
  if (run !== session || session.phase !== 'running') return;
  try {
    const result = await api('status', {handle: session.handle});
    if (run !== session || session.phase !== 'running') return;
    session.message = String(result.status || 'Checking retailer').replaceAll('_', ' ');
    if (Number.isInteger(result.steps)) session.message += ' · ' + result.steps + ' steps';
    if (result.detail) session.message += '. ' + result.detail;
    session.answer = result.answer;
    if (!result.pending) session.phase = 'done';
    else if (Date.now() > session.until) {
      session.phase = 'interrupted';
      session.message = 'H is still processing this check. Refresh to see its latest status.';
    } else session.timer = setTimeout(() => poll(session), 3000);
  } catch (error) {
    if (run !== session || session.phase !== 'running') return;
    session.phase = 'interrupted';
    session.message = error.message + ' Refresh to reconnect to this check.';
  }
  refreshDialog();
}

async function begin(session) {
  session.phase = 'starting';
  session.message = 'Opening the retailer in H…';
  refreshDialog();
  let result;
  try {
    result = await api('start', session.payload);
    if (!result.handle) throw Error('H did not return a check reference.');
    session.handle = result.handle;
    if (typeof result.view === 'string' && /^https:\/\/platform\.hcompany\.ai\//.test(result.view)) session.view = result.view;
    session.phase = 'running';
    session.message = 'H has opened the check.';
    session.until = Date.now() + 180000;
    session.timer = setTimeout(() => poll(session), 1500);
  } catch (error) {
    session.phase = 'start-failed';
    session.message = error.message;
  }
  refreshDialog();
}

async function cancel(session) {
  clearTimeout(session.timer);
  session.phase = 'stopping';
  session.message = 'Requesting a stop…';
  refreshDialog();
  try {
    await api('cancel', {handle: session.handle});
    session.phase = 'done';
    session.message = 'H stopped the check.';
  } catch (error) {
    session.phase = 'interrupted';
    session.message = 'H could not confirm the stop. ' + error.message;
  }
  refreshDialog();
}

function report(container, answer) {
  if (container.dataset.answer === (answer || '')) return;
  container.dataset.answer = answer || '';
  container.replaceChildren();
  if (!answer) return;
  const title = document.createElement('h3');
  title.textContent = 'What H observed';
  container.append(title);
  let parsed;
  try { parsed = JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, '')); } catch {}
  if (parsed && Array.isArray(parsed.items)) {
    const list = document.createElement('ul');
    const show = value => value == null ? 'Unverified' : typeof value === 'object' ? JSON.stringify(value) : String(value);
    const price = value => typeof value === 'number' ? new Intl.NumberFormat('en-GB', {style:'currency', currency:'GBP'}).format(value) : show(value);
    for (const item of parsed.items.filter(v => v && typeof v === 'object')) {
      const li = document.createElement('li');
      li.textContent = show(item.name) + ' · regular ' + price(item.regular) + ' · member ' + price(item.member) +
        (item.applied == null ? '' : ' · offer applied: ' + show(item.applied)) + (item.evidence ? ' · ' + show(item.evidence) : '');
      list.append(li);
    }
    container.append(list);
    const total = document.createElement('p');
    total.textContent = 'Basket subtotal: ' + price(parsed.cartTotal) + ' · Delivery: ' + price(parsed.delivery);
    container.append(total);
    if (parsed.outcome) {
      const note = document.createElement('p');
      note.textContent = show(parsed.outcome);
      container.append(note);
    }
  } else {
    const text = document.createElement('p');
    text.style.whiteSpace = 'pre-wrap';
    text.textContent = answer;
    container.append(text);
  }
}

export function openHCheck(carts, selectedCardIds = []) {
  if (currentDialog?.open) return;
  const available = carts.filter(cart => Object.hasOwn(shops, cart.id) && cart.lines?.length);
  const selectedCards = new Set(selectedCardIds);
  const dialog = document.createElement('dialog');
  dialog.className = 'shop-dialog';
  dialog.setAttribute('aria-labelledby', 'h-check-title');
  dialog.innerHTML = `
    <h2 id="h-check-title">Check with H</h2>
    <p>H opens the selected shop, checks these packs and reads any prices shown in the draft basket. You review the order at the retailer.</p>
    <form>
      <label>Shop <select name="shop"></select></label>
      <details><summary>Retailer product links</summary><ul data-items></ul></details>
      <label data-profile hidden><input name="connected" type="checkbox"> Use my connected retailer basket and add missing packs</label>
      <p data-access></p><button type="button" class="quiet" data-connect hidden>Connect my H event credits</button>
      <button type="submit" class="primary" disabled>Start retailer check</button>
    </form>
    <div role="status" aria-live="polite" data-status></div><div data-watch></div>
    <div><button type="button" class="quiet" data-retry hidden>Refresh status</button>
    <button type="button" class="quiet" data-stop hidden>Stop check</button></div>
    <section data-report></section>
    <button type="button" class="quiet" data-close>Back to order review</button>`;
  const el = key => dialog.querySelector('[data-' + key + ']');
  const form = dialog.querySelector('form');
  const {shop, connected} = form.elements;
  for (const cart of available) shop.add(new Option(shops[cart.id].name, cart.id));
  if (available.some(c => c.id === run?.payload.shop)) shop.value = run.payload.shop;
  const submit = form.querySelector('[type="submit"]');
  let config, configError = '', items = [];
  const planKey = JSON.stringify(available.map(c => [c.id, c.lines.map(l => [l.url, l.qty])]));
  const signature = planKey + JSON.stringify([...selectedCards].sort());
  if (run && ['done','start-failed'].includes(run.phase) && signature !== run.signature) run = null;
  function updateItems() {
    const cart = available.find(c => c.id === shop.value);
    items = (cart?.lines || []).map(line => ({
      name: line.name || line.label, pack: line.pack || '1 listed pack',
      quantity: line.qty, url: productLink(cart.id, line.url)
    }));
    connected.checked = false;
    el('items').replaceChildren(...items.map(item => {
      const row = document.createElement('li');
      const label = item.quantity + ' × ' + item.name;
      row.append(item.url ? link(label, item.url) : document.createTextNode(label + ' · Product link unavailable'));
      return row;
    }));
  }
  function render() {
    if (currentDialog !== dialog) return;
    const busy = Boolean(run && !['done','start-failed'].includes(run.phase));
    shop.disabled = busy || available.length < 2;
    el('profile').hidden = !config?.connectedShops?.includes(shop.value);
    connected.disabled = busy || el('profile').hidden;
    const ready = config?.configured === true && config?.freeEnabled === true;
    const complete = items.length > 0 && items.length <= 24 && items.every(item =>
      typeof item.name === 'string' && item.name.trim() && item.name.length <= 120 &&
      typeof item.pack === 'string' && item.pack.trim() && item.pack.length <= 80 &&
      item.url && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99);
    submit.disabled = busy || !ready || !complete || Boolean(tabKey);
    el('connect').hidden = busy || (ready && !tabKey) || !config && !configError;
    let access = 'Checking whether free H access is available…';
    if (!available.length) access = 'H can check Tesco and Sainsbury’s. Use the retailer links in your order review for this shop.';
    else if (configError || (config && !ready)) access = 'Free H checks are unavailable here. Open the retailer product links and add the listed quantities yourself.';
    else if (ready && !complete) access = 'This check needs a product link for every pack, up to 24 items and 99 packs per item. Open the available links to shop directly.';
    else if (ready) access = connected.checked
      ? 'H will use your connected account and can add packs to its draft basket. You pay only when you check out yourself.'
      : 'The check uses free event credits and opens a separate draft basket.';
    if (tabKey) access = 'Your personal connection supports read-only shelf checks. Open the connection panel to test Tesco.';
    el('access').textContent = access;
    const status = run ? shops[run.payload.shop].name + ' · ' + run.message : '';
    if (el('status').textContent !== status) el('status').textContent = status;
    el('retry').hidden = run?.phase !== 'interrupted';
    el('stop').hidden = !['running','interrupted'].includes(run?.phase);
    if (run?.view !== el('watch').dataset.url) {
      el('watch').replaceChildren();
      if (run?.view) el('watch').append(link('Watch the H browser', run.view));
      el('watch').dataset.url = run?.view || '';
    }
    report(el('report'), run?.answer);
  }
  shop.onchange = () => { updateItems(); render(); };
  connected.onchange = render;
  form.onsubmit = event => {
    event.preventDefault();
    if (submit.disabled) return;
    const payload = {shop: shop.value, useConnectedBasket: !connected.disabled && connected.checked,
      hasCard: selectedCards.has(shop.value), postcode: '', items};
    const retry = run?.phase === 'start-failed' && run.signature === signature &&
      run.payload.shop === payload.shop && run.payload.useConnectedBasket === payload.useConnectedBasket;
    if (!retry) run = {payload: {...payload, requestId: crypto.randomUUID()}, signature};
    begin(run);
  };
  el('retry').onclick = () => {
    if (run?.phase !== 'interrupted') return;
    run.phase = 'running';
    run.until = Date.now() + 180000;
    render();
    poll(run);
  };
  el('stop').onclick = () => { if (['running','interrupted'].includes(run?.phase)) cancel(run); };
  el('connect').onclick = () => { dialog.close(); openHConnection(); };
  el('close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (currentDialog === dialog) { currentDialog = null; refreshDialog = () => {}; }
    dialog.remove();
  }, {once:true});
  currentDialog = dialog;
  refreshDialog = render;
  updateItems();
  render();
  document.body.append(dialog);
  dialog.showModal();
  api('config').then(result => { config = result; }).catch(error => { configError = error.message; }).finally(render);
}

// Free eligibility comes from the server. Reading it never starts a provider session.
export async function getHAvailability() {
  try {
    const config = await api('config');
    return config.configured === true && config.freeEnabled === true;
  } catch { return false; }
}

function shelfSelection(items, cards) {
  const candidates = Object.keys(shops).map(shop => {
    const urls = new Set(), lines = [];
    for (const item of items) {
      const offer = Array.isArray(item.offers) ? item.offers.find(o => o.store === shop) : item.offers?.[shop];
      const url = productLink(shop, offer?.url);
      const name = offer?.name, pack = offer?.pack || item.pack || '1 listed pack';
      if (!url || urls.has(url) || !name || name.length > 120 || pack.length > 80 || offer.available === false) continue;
      urls.add(url);
      lines.push({name, pack, quantity: item.qty, url, hasOffer: cards.has(shop) && Number.isSafeInteger(offer.member), difference: cards.has(shop) && Number.isSafeInteger(offer.member) ? Math.max(0,offer.regular-offer.member)*item.qty : 0});
    }
    lines.sort((a, b) => b.difference-a.difference || Number(b.hasOffer)-Number(a.hasOffer));
    return {shop, lines:lines.slice(0, 3)};
  });
  // Within a shopper's supported shops, prefer a real member ticket, then wider coverage.
  const memberCount = lines => lines.filter(line => line.hasOffer).length;
  candidates.sort((a,b) => memberCount(b.lines) - memberCount(a.lines) || b.lines.length - a.lines.length);
  return candidates[0];
}

function titleKey(value) {
  return typeof value === 'string' ? value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9.]+/g,' ').trim()
    .replace(/(\d)\s+(?=(?:kg|g|mg|ml|cl|l)\b)/g,'$1') : '';
}

function packKey(value) {
  const pack = titleKey(typeof value === 'string' ? value.replace(/×/g,'x') : '').replace(/\b(\d+(?:\.\d+)?)\s*(kilograms?|gram(?:me)?s?|millilit(?:re|er)s?|lit(?:re|er)s?|litrs?|ltrs?)\b/g,
    (_,n,u) => n + (u.startsWith('kilo') ? 'kg' : u.startsWith('gram') ? 'g' : u.startsWith('milli') ? 'ml' : 'l'));
  const size = pack.match(/^(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)$/);
  if (size) {
    const unit = size[3], scale = unit === 'kg' || unit === 'l' ? 1000 : unit === 'cl' ? 10 : 1;
    return (size[1] || '1') + 'x' + Number(size[2])*scale + (unit === 'kg' || unit === 'g' ? 'g' : 'ml');
  }
  const count = pack.match(/^(?:x\s*|pack of\s+)(\d+)$/) || pack.match(/^(\d+)\s*(?:pack|packs|count|biscuits|eggs|apples|bananas|onions|tea bags|teabags)$/);
  if (count) return 'count:' + count[1];
  return pack;
}

function ticketPence(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const parts = String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!parts) return null;
  const pence = Number(parts[1])*100 + Number((parts[2] || '').padEnd(2,'0'));
  return Number.isSafeInteger(pence) && pence > 0 && pence < 200000 ? pence : null;
}

function quotedTicket(label, pence) {
  if (typeof label !== 'string' || label.length > 220 || pence === null) return false;
  // A multi-buy, prior price, rate per unit or reward does not establish the pack ticket.
  if (/\b(was|save|from|points?|per|expired|unavailable|not|each when|when you|any \d+|for \d+|\d+ for|minimum spend)\b|\/\s*(?:\d|k?g\b|ml\b|l\b)/i.test(label)) return false;
  const prices = [...label.matchAll(/£\s*(\d+(?:\.\d{1,2})?)(?![\d.])|\b(\d+)\s*p\b/gi)];
  return prices.length === 1 && (prices[0][1] ? ticketPence(Number(prices[0][1])) : Number(prices[0][2])) === pence;
}

function shelfEvidence(answer, lines, shop, receivedAt, startedAt) {
  const observations = [];
  let data;
  try { data = JSON.parse(answer.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'')); } catch {}
  if (!Array.isArray(data?.items)) return {observations, evidence:'H returned no itemised evidence for the requested pages.'};
  const time = typeof receivedAt === 'string' ? Date.parse(receivedAt) : NaN;
  const dated = Number.isFinite(time) && time >= startedAt-300000 && time <= Date.now()+300000;
  const scheme = shop === 'tesco' ? /\bClubcard\b/i : /\bNectar\b/i;
  const asGBP = p => new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(p/100);
  const evidence = lines.map(line => {
    const matches = data.items.filter(row => row && row.source === line.url);
    const row = matches.length === 1 ? matches[0] : null;
    const note = typeof row?.evidence === 'string' ? row.evidence.trim().slice(0,260) : '';
    const unverified = () => line.name + ' · Unverified.' + (note ? ' ' + note : '');
    if (!row || !dated || row.status !== 'observed' || titleKey(row.name) !== titleKey(line.name) ||
        !note || /\b(blocked|unverified|mismatch|ambiguous|unavailable|captcha|sold out|out of stock|access denied|cannot verify|could not verify)\b/i.test(note)) return unverified();
    const expected = packKey(line.pack), actual = packKey(row.pack);
    if (expected && expected !== '1 listed pack' && expected !== actual) return unverified();
    const regular = ticketPence(row.regular), member = ticketPence(row.member);
    if (!quotedTicket(row.regularEvidence, regular)) return unverified();
    // A supplied but unsupported member price invalidates this row rather than erasing an existing offer.
    if (row.member !== null && (member === null || member >= regular || !scheme.test(row.memberEvidence) || !quotedTicket(row.memberEvidence,member))) return unverified();
    observations.push({source:line.url, name:line.name, regular, member, at:new Date(time).toISOString()});
    return line.name + ' · regular ' + asGBP(regular) + (member === null ? '' : ' · member ' + asGBP(member)) + '. ' + note;
  }).join('\n');
  return {observations, evidence};
}

// Starts only when called by the shopper. Reports observations independently of the solver.
export function beginShelfCheck(items, selectedCardIds, onUpdate, options = {}) {
  const cards = new Set(selectedCardIds);
  if (cards.has('nectar')) cards.add('sainsburys');
  if (cards.has('clubcard')) cards.add('tesco');
  const selection = shelfSelection(items, cards);
  const shop = selection.shop;
  const lines = options.firstOnly ? selection.lines.slice(0,1) : selection.lines.slice(options.remainingOnly ? 1 : 0);
  const remaining = options.firstOnly ? Math.max(0,selection.lines.length-lines.length) : 0;
  const product = lines.map(line=>line.name).join(', ');
  let handle, timer, stopped = false, terminal = false, stopSent = false;
  let steps = null, view = null;
  const update = (phase, status, evidence = '', observations = []) => onUpdate({phase, shop, status, steps, view, evidence, observations, remaining, product});
  function finish(phase, status, evidence, observations) {
    clearTimeout(timer);
    terminal = true;
    update(phase, status, evidence, observations);
  }
  async function stop() {
    if (terminal || stopSent) return;
    clearTimeout(timer);
    stopped = true;
    if (!handle) return;
    stopSent = true;
    try {
      await api('cancel', {handle});
      finish('stopped', 'H stopped the shelf check.');
    } catch (error) {
      finish('error', 'H could not confirm the stop. ' + error.message);
    }
  }
  async function start() {
    if (!lines.length) return finish('unavailable', 'There are no eligible Tesco or Sainsbury’s product pages in this list.');
    update('starting', 'Checking free access for ' + shops[shop].name + '…');
    const available = options.accessConfirmed === true || await getHAvailability();
    if (stopped) return finish('stopped', 'Shelf check stopped before opening the retailer.');
    if (!available) return finish('unavailable', 'Free H access is unavailable. The shopping comparison is ready to use.');
    let result;
    try {
      result = await api('start', {shop, readOnly:true, useConnectedBasket:false, hasCard:cards.has(shop), postcode:'',
        requestId:crypto.randomUUID(), items:lines.map(({name,pack,quantity,url}) => ({name,pack,quantity,url}))});
      if (!result.handle) throw Error('H did not return a check reference.');
    } catch (error) { return finish('error', error.message); }
    handle = result.handle;
    if (typeof result.view === 'string' && /^https:\/\/platform\.hcompany\.ai\//.test(result.view)) view = result.view;
    if (stopped) return stop();
    update('running', 'H opened ' + shops[shop].name + ' to check ' + lines.length + (lines.length === 1 ? ' pack.' : ' packs.'));
    const startedAt = Date.now();
    const deadline = startedAt + 180000;
    let failures = 0;
    async function check() {
      if (stopped || terminal) return;
      try {
        const status = await api('status', {handle});
        if (stopped || terminal) return;
        failures = 0;
        if (Number.isInteger(status.steps)) steps = status.steps;
        const message = String(status.status || 'Status unavailable').replaceAll('_',' ') + (status.detail ? '. ' + status.detail : '');
        if (!status.pending) {
          if (/fail|error|block|cancel|stopp|timeout|timed.out/i.test(message)) return finish('error', message);
          const {evidence, observations} = shelfEvidence(status.answer, lines, shop, status.receivedAt, startedAt);
          return finish('done', message, evidence, observations);
        }
        update('running', message);
      } catch (error) {
        if (stopped || terminal) return;
        if (++failures >= 3) return finish('error', 'Could not read the H check. ' + error.message);
        update('running', 'Reconnecting to H…');
      }
      if (Date.now() >= deadline) return stop();
      timer = setTimeout(check, 2500);
    }
    timer = setTimeout(check, 1000);
  }
  start();
  return {cancel:stop};
}
export function openHConnection(){
 if(connectionDialog?.open)return;
 const d=document.createElement('dialog');connectionDialog=d;d.className='shop-dialog';d.setAttribute('aria-label','Connect your H account');
 d.innerHTML='<h2>Connect your H event credits</h2><form><p>Use your H key in this tab to read a Tesco product price. Closing the tab clears the key.</p><label>H API key<input type="password" name="key" autocomplete="off" required placeholder="Paste the actual key"></label><label><input type="checkbox" required> Use my free event credits</label><button class="primary">Test on Tesco</button></form><p role="status"></p><button type="button" class="quiet">Close</button>';
 document.body.append(d);d.showModal();const status=d.querySelector('[role=status]'),f=d.querySelector('form');
 d.querySelector('.quiet').onclick=()=>d.close();d.onclose=()=>d.remove();
 f.onsubmit=async e=>{e.preventDefault();const key=f.elements.key.value.trim();if(!/^hk-[A-Za-z0-9_.-]{12,}$/.test(key)){status.textContent='Paste the actual H key only, without a Bearer header.';return;}
 tabKey=key;f.elements.key.value='';f.querySelector('button').disabled=true;status.textContent='Starting a read-only Tesco check…';
 try{const d=await (await fetch('/data/shop-offers.json')).json();const offer=d.offers.find(o=>o.id==='tesco-256174499');if(!offer)throw Error('Example pack unavailable.');window.dispatchEvent(new Event('basketpilot:h-connected'));beginShelfCheck([{label:offer.name,pack:offer.pack,qty:1,offers:{tesco:offer}}],[],s=>{status.textContent=[s.status,s.evidence].filter(Boolean).join(' ');if(['done','error','unavailable','stopped'].includes(s.phase))f.querySelector('button').disabled=false;});}catch{status.textContent='The test could not start. Check the key and try again.';f.querySelector('button').disabled=false;}
 };
}
