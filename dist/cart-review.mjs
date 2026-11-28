// These actions are passed to chrome.scripting.executeScript. Each is self-contained.
export function findBasketHref(offer){
  const origin={tesco:'https://www.tesco.com',sainsburys:'https://www.sainsburys.co.uk'}[offer?.store];
  if(!origin||location.origin!==origin)return null;
  const paths=offer.store==='tesco'?/^\/shop\/en-GB\/(?:trolley|basket)\/?$/:/^\/(?:gol-ui|groceries)\/(?:trolley|basket)\/?$/;
  const targets=new Set();
  for(const a of document.querySelectorAll('a[href]')){
    if(!a.getClientRects().length||getComputedStyle(a).visibility!=='visible')continue;
    const label=[a.getAttribute('aria-label'),a.innerText,a.title].filter(Boolean).join(' ');
    if(!/\b(basket|trolley)\b/i.test(label))continue;
    let u;try{u=new URL(a.getAttribute('href'),location.href);}catch{continue;}
    if(u.origin!==origin||u.username||u.password||u.search||u.hash||!paths.test(u.pathname))continue;
    targets.add(u.href);
  }
  return targets.size===1?[...targets][0]:null;
}

export function readCartLine(offer,expected,practice=false){
  const normal=s=>String(s??'').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d)\.(?=\d)/g,'$1~').replace(/[^a-z0-9~]/g,'');
  const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility==='visible';
  const text=e=>e?.innerText?.replace(/\s+/g,' ').trim()||'';
  const inside=(el,selector)=>[...el.querySelectorAll(selector)].filter(visible);
  if(!Number.isSafeInteger(expected?.quantity)||expected.quantity<1||!Number.isSafeInteger(expected.unitPence)||expected.unitPence<0)throw Error('The expected quantity or pack price is missing.');
  const origin={tesco:'https://www.tesco.com',sainsburys:'https://www.sainsburys.co.uk'}[offer?.store];
  if(!origin)throw Error('The shop is unknown.');
  const cartPath=offer.store==='tesco'?/^\/shop\/en-GB\/(?:trolley|basket)\/?$/:/^\/(?:gol-ui|groceries)\/(?:trolley|basket)\/?$/;
  if(!practice&&(location.origin!==origin||!cartPath.test(location.pathname)))throw Error('Open the retailer basket to verify the pack.');
  const root=practice?inside(document,'[data-basket-summary]')[0]:document.querySelector('main')||document.body;
  if(!visible(root)||!inside(root,'h1,h2,[role="heading"]').some(h=>/^(?:(?:review|view) )?(?:(?:your|my|shopping|the) )?(?:shopping )?(?:basket|trolley)(?:\s*\(\d+[^)]*\))?$/i.test(text(h))))throw Error('A visible basket heading could not be confirmed.');
  const wanted=normal(offer.name);if(!wanted)throw Error('No product name supplied.');
  const names=inside(root,'a[href],[data-product-name],h2,h3,h4,[role="heading"]').filter(el=>normal(text(el))===wanted);
  const selector='[data-basket-line],[data-testid="basket-item"],[data-testid="trolley-item"],[data-auto="basket-item"],[data-auto="trolley-item"],li,[role="listitem"],tr,article';
  const matches=new Set();
  for(const name of names){
    const row=name.closest(selector);
    if(!row||!root.contains(row)||!visible(row))continue;
    if(!practice){
      const links=inside(row,'a[href]').filter(a=>normal(text(a))===wanted);
      if(name.matches('a[href]')&&!links.includes(name))links.push(name);
      let expectedUrl;try{expectedUrl=new URL(offer.url);}catch{continue;}
      if(links.some(link=>{
        try{const linkUrl=new URL(link.getAttribute('href'),location.href);return linkUrl.origin!==origin||linkUrl.pathname.replace(/\/$/,'')!==expectedUrl.pathname.replace(/\/$/,'');}catch{return true;}
      }))continue;
    }
    matches.add(row);
  }
  if(matches.size!==1)throw Error('The exact pack was missing or appeared on several visible basket lines.');
  const row=[...matches][0],quantitySignals=new Set(),priceSignals=new Set();
  const values=(el,selector)=>inside(el,selector).map(node=>node.matches('input,select')?String(node.value):text(node));
  for(const v of values(row,'[data-line-quantity],[data-auto="quantity-controls-input"],[data-testid="gw-quantity-input"],input[aria-label*="quantity" i],select[aria-label*="quantity" i]')){
    const m=v.match(/^(?:(?:qty|quantity)\s*[:×]?\s*)?(\d{1,3})$/i);if(m)quantitySignals.add(Number(m[1]));
  }
  if(!quantitySignals.size){
    for(const m of text(row).matchAll(/\b(?:qty|quantity)\s*[:×]?\s*(\d{1,3})\b/gi))quantitySignals.add(Number(m[1]));
  }
  const toPence=s=>{const m=s.match(/^(?:line total\s*:?\s*|item total\s*:?\s*)?£\s*(\d+(?:,\d{3})*)(?:\.(\d{2}))?$/i);return m?Number(m[1].replaceAll(',',''))*100+Number(m[2]||0):null;};
  for(const v of values(row,'[data-line-total],[data-testid="basket-line-total"],[data-auto="basket-line-total"],[data-testid="trolley-line-total"],[data-auto="trolley-line-total"]')){
    const n=toPence(v);if(n!==null)priceSignals.add(n);
  }
  if(!priceSignals.size){
    for(const m of text(row).matchAll(/\b(?:line|item) total\s*:?\s*(£\s*\d+(?:,\d{3})*(?:\.\d{2})?)(?![\d.])/gi)){
      const n=toPence(m[1]);if(n!==null)priceSignals.add(n);
    }
  }
  if(quantitySignals.size!==1||priceSignals.size!==1)throw Error('The basket did not show one unambiguous line quantity and line total for this pack.');
  const quantity=[...quantitySignals][0],totalPence=[...priceSignals][0];
  const programme=offer.store==='tesco'?'Clubcard':'Nectar';
  const loyalty=inside(row,'[data-loyalty-label],[data-testid*="loyalty"],[data-auto*="loyalty"],[data-testid*="promotion"],[data-auto*="promotion"],small,span');
  const claim=new RegExp('^(?:'+programme+'(?: price| discount| savings)? applied|applied '+programme+'(?: price| discount| savings)?)$','i');
  const memberLabel=loyalty.map(text).find(v=>v.length<56&&claim.test(v))||null;
  const quantityMatches=quantity===expected.quantity;
  const priceMatches=totalPence===quantity*expected.unitPence;
  return {quantity,totalPence,unitPence:quantity>0&&totalPence%quantity===0?totalPence/quantity:null,quantityMatches,priceMatches,memberLabel,verified:quantityMatches&&priceMatches&&(!expected.member||Boolean(memberLabel))};
}
