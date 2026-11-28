// These functions run inside the selected product tab through chrome.scripting.
export function addOnePack(offer,expectedName){
 const normal=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
 const heading=document.querySelector('h1');
 if(normal(heading?.textContent)!==normal(expectedName))throw Error('The open tab shows a different product.');
 const selector=offer.store==='tesco'?'button[data-auto="quantity-controls-add-button"]':'button[data-testid="gw-add-to-basket"]';
 const expected=normal(offer.store==='tesco'?'add 1 '+expectedName:'Add '+expectedName+' to basket');
 const candidates=[...document.querySelectorAll(selector)].filter(b=>!b.disabled&&b.getClientRects().length>0&&normal(b.getAttribute('aria-label'))===expected);
 if(candidates.length!==1)throw Error('There is no single add-one control for this pack. Check the shop tab.');
 candidates[0].scrollIntoView({block:'center'});candidates[0].click();
 return {clicked:true};
}
export function readDraftStatus(name){
 const text=document.body.innerText||'';
 if(/sign.?in|login/i.test(location.pathname)||/log in to (?:shop|add)|sign in to (?:shop|add)/i.test(text))return 'The retailer needs you to sign in. Basket change unconfirmed.';
 const qty=document.querySelector('[data-auto="quantity-controls-input"],[data-testid="gw-quantity-input"]');
 const scope=qty?.closest('form,[data-product-name]');
 if(qty&&scope&&Number(qty.value)>0&&scope.textContent.toLowerCase().includes(name.toLowerCase()))return 'The product page shows '+qty.value+' pack(s) in the basket.';
 const alerts=[...document.querySelectorAll('[role="alert"],[role="status"]')].map(e=>e.innerText||'').join(' ');
 if(alerts.toLowerCase().includes(name.toLowerCase())&&/added to (?:your |the )?(?:basket|trolley|cart)/i.test(alerts))return 'The retailer confirmed this pack was added.';
 return null;
}
