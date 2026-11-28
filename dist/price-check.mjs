import {showPractice} from './practice-run.mjs';
import {money,verify} from './planning.mjs';
import {observationsUrl,publisher,realShops,snapshotOf,reference,breakfast,realQuote,memberPrice} from './observations.mjs';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='basketpilot.observed.v1';
let snapshot,items=[],slots=null,checked='',message='',updating=false;
let direct={},activity=null,browserAvailable=false,canReviewCart=false,activeCards=[];
const channel='basketpilot.request';
function browserRequest(action,offer,timeout){
 return new Promise((resolve,reject)=>{
   const token=crypto.randomUUID();
   const done=()=>{clearTimeout(timer);window.removeEventListener('message',onMessage);};
   const onMessage=event=>{
     if(event.source!==window||event.origin!==location.origin||event.data?.channel!=='basketpilot.response'||event.data.token!==token)return;
     done();if(event.data.error)reject(Error(event.data.error));else resolve(event.data);
   };
   const timer=setTimeout(()=>{done();reject(Error('The browser helper did not respond.'));},timeout);
   window.addEventListener('message',onMessage);window.postMessage({channel,token,action,offer},location.origin);
 });
}
function currentSnapshot(){
 if(!snapshot)return snapshot;
 const day=today();
 return {...snapshot,offers:snapshot.offers.map(offer=>{
   const checked=direct[offer.id];
   if(!checked||checked.at?.slice(0,10)!==day||checked.at<offer.at||!sameProduct(offer,checked))return offer;
   return {...offer,regular:checked.regular,member:checked.member,ends:checked.ends,available:checked.available,at:checked.at,retailerChecked:true};
 })};
}
function sameProduct(offer,fresh){
 return fresh?.id===offer.id&&fresh.store===offer.store&&fresh.url===offer.url&&Number.isSafeInteger(fresh.regular)&&fresh.regular>0&&(fresh.member==null||Number.isSafeInteger(fresh.member)&&fresh.member>0)&&typeof fresh.available==='boolean'&&Number.isFinite(Date.parse(fresh.at));
}

const today=()=>new Date().toISOString().slice(0,10);
function save(){try{localStorage.setItem(KEY,JSON.stringify({items,slots,snapshot,checked,direct}));}catch{/* The current check still works on devices with full storage. */}}
export async function loadObserved(){
 try{
   const seed=await (await fetch('/data/uk-observations.json')).json();
   let old;try{old=JSON.parse(localStorage.getItem(KEY));}catch{}
   snapshot=old?.snapshot?.offers?.length&&old.snapshot.date>=seed.date?old.snapshot:seed;
   items=Array.isArray(old?.items)?old.items.filter(i=>i?.id&&typeof i.name==='string'&&Array.isArray(i.barcodes)&&Number.isInteger(i.qty)&&i.qty>=1&&i.qty<=99).slice(0,24):breakfast(snapshot);
   slots=old?.slots&&realShops.every(s=>['fee','minimum'].every(k=>Number.isSafeInteger(old.slots[s.id]?.[k])&&old.slots[s.id][k]>=0))?old.slots:null;
   checked=old?.checked||'';direct=old?.direct||{};
   browserRequest('hello',null,450).then(r=>{browserAvailable=!!r.ready;canReviewCart=!!r.cartReview;}).catch(()=>{});
 }catch{message='The saved observations could not be loaded. Refresh the prices to try the publisher.';}
}
const dateLabel=date=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
export function observedItems(shop){
 if(!snapshot)return [];
 const matches=realQuote(currentSnapshot(),items,[]).matches,index=realShops.findIndex(s=>s.id===shop);
 return items.map((i,k)=>({name:i.name,pack:i.pack||'1 listed pack',quantity:i.qty,url:matches[k][index]?.url}));
}
function compareRows(result,kind){
 const {report:r}=result;
 const options=[...r.singles.map((p,i)=>[realShops[i].name+' only',p]),['Split across both',r.split]];
 return `<div class="observed-comparison">${options.map(([label,p])=>`<div class="line"><span>${label}</span><strong>${p?money(p.total):'Unavailable'}</strong></div>`).join('')}</div>
 ${!r.best?`<p class="meta">A complete ${kind} total needs an available offer for every pack${kind==='delivery'?' and baskets that meet each shop minimum':''}.</p>`:''}`;
}
function selectionTable(matches,selected){
 const day=today();
 return items.map((item,i)=>{
   const prices=matches[i].map((row,k)=>{
     if(!row)return `<td aria-label="${realShops[k].name}">—</td>`;
     const member=memberPrice(row,day),applied=member!==null&&selected.includes(row.store);
     return `<td><a href="${esc(row.url)}" target="_blank" rel="noopener" aria-label="${realShops[k].name}, ${esc(row.name)}, ${row.available?money(applied?member:row.regular):'unavailable'}">${row.available?money(applied?member:row.regular):'Unavailable'}</a>${row.available&&member!==null?`<small>Regular ${money(row.regular)}<br>${realShops[k].id==='tesco'?'Clubcard':'Nectar'} ${money(member)}<br>${applied?'Member price applied':'Regular price applied'}</small>`:''}${row.retailerChecked?`<small>Retailer checked ${esc(row.at.slice(11,16))} UTC</small>`:''}</td>`;
   }).join('');
   return `<tr><th scope="row">${esc(item.name)}${item.qty>1?' × '+item.qty:''}</th>${prices}</tr>`;
 }).join('');
}
function deliveryForm(){
 return `<details class="details real-fees"><summary>${slots?'Edit delivery costs':'Add delivery costs'}</summary>
 <p class="meta">Enter both slot quotes. A £0 minimum means the shop accepts any basket value. Add a small-order charge below if it applies.</p>
 <form id="real-fees"><div class="real-slot-grid">${realShops.map(shop=>`<fieldset><legend>${shop.name}</legend>${[['fee','Slot and fees (£)'],['minimum','Minimum spend (£)']].map(([k,label])=>`<label class="field">${label}<input type="number" name="${shop.id}-${k}" aria-label="${shop.name} ${label}" min="0" max="999" step=".01" placeholder="0.00" value="${slots?(slots[shop.id][k]/100).toFixed(2):''}" required></label>`).join('')}<details class="details"><summary>Small-order charge</summary>${[['threshold','If items cost less than (£)'],['surcharge','Add a charge of (£)']].map(([k,label])=>`<label class="field">${label}<input type="number" name="${shop.id}-${k}" aria-label="${shop.name} ${label}" min="0" max="999" step=".01" placeholder="0.00" value="${slots?.[shop.id]?.[k]?(slots[shop.id][k]/100).toFixed(2):''}"></label>`).join('')}</details></fieldset>`).join('')}</div><div class="toolsrow"><button class="primary">Compare delivered totals</button>${slots?'<button type="button" class="quiet" data-real="clearfees">Clear fees</button>':''}</div></form></details>`;
}
function searchList(query=''){
 if(!snapshot)return '';
 const normal=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const words=normal(query.trim()).split(/\s+/).filter(Boolean);
 if(!words.length)return '<span class="meta">Search by product, brand or barcode.</span>';
 const found=snapshot.offers.filter(v=>v.available&&words.every(w=>normal(v.name+' '+v.barcodes.join(' ')).includes(w)));
 const seen=new Set();
 const results=found.filter(o=>{if(o.barcodes.some(b=>seen.has(b)))return false;o.barcodes.forEach(b=>seen.add(b));return true;}).slice(0,12);
 if(!results.length)return '<span class="meta">No observed match. Try a different name or barcode.</span>';
 return results.map(o=>`<button class="searchhit" data-add-offer="${esc(o.id)}"><span>${esc(o.name)}<small>${realShops.find(s=>s.id===o.store).name} · ${money(o.regular)} per pack</small></span><b aria-hidden="true">+</b></button>`).join('');
}
function editItems(){
 return `<details class="details edit-real"><summary>Edit this shopping list</summary><div class="observed-edit">${items.map(item=>`<div class="control"><span>${esc(item.name)}</span><div class="qtyedit"><button data-real-qty="-1" data-offer-id="${esc(item.id)}" aria-label="Remove one ${esc(item.name)}">−</button><span>${item.qty}</span><button data-real-qty="1" data-offer-id="${esc(item.id)}" aria-label="Add one ${esc(item.name)}" ${item.qty>=99?'disabled':''}>+</button></div></div>`).join('')}
 <label class="field">Find another product<input type="search" id="observation-search" placeholder="e.g. coffee or 5010003000131"></label><div id="observation-hits" aria-live="polite">${searchList()}</div><button class="quiet" data-real="breakfast">Restore breakfast example</button></div></details>`;
}
function clubcardOffers(data,selected){
 const candidates=data.offers.filter(o=>o.store==='tesco'&&o.available&&memberPrice(o,today())!=null);
 const example=candidates.find(o=>o.id==='tesco-255592838')||candidates[0];
 if(!example)return '';
 const inList=items.some(i=>i.id===example.id||i.barcodes.some(b=>example.barcodes.includes(b)));
 return `<div class="clubexample"><strong>${esc(example.name)}</strong><div>Regular ${money(example.regular)} <span>·</span> Clubcard ${money(example.member)}</div><div class="meta">${selected.includes('tesco')?'Clubcard selected':'Tick Tesco Clubcard to use this price'}. Saving ${money(example.regular-example.member)} per pack.</div>
 <div class="toolsrow">${inList?'<span class="meta">On your list</span>':`<button class="quiet" data-add-offer="${esc(example.id)}">Add to my list</button>`}<button class="quiet" data-check-offer="${esc(example.id)}" ${activity?.running?'disabled':''}>Check on Tesco</button></div></div>`;
}
function retailerChecks(){
 const steps=activity?.lines||[];
 return `<section id="retailer-checks" class="card retailer-checks"><div class="sectionhead"><h2>Check retailer prices</h2><button class="quiet" data-real="retailer" ${activity?.running||!items.length?'disabled':''}>${activity?.running?'Checking…':'Check these packs'}</button></div>
 <p class="meta subrow">${browserAvailable?'Your Chrome helper opens the product tabs and reads the displayed prices.':'Read the public product pages again and compare them with the saved prices.'} Up to six product pages per check.</p>
 <div aria-live="polite">${steps.map(line=>`<div class="traceitem"><strong>${esc(line.store)} · ${esc(line.name)}</strong><small>${esc(line.status)}</small>${line.evidence?`<a href="${esc(line.evidence.url)}" target="_blank" rel="noopener">Retailer page</a> · ${esc(line.evidence.at.slice(11,19))} UTC${browserAvailable&&line.evidence.available?`<p>${line.draft?esc(line.draft):`<button class="quiet" data-draft-offer="${esc(line.evidence.id)}">Add one pack to my ${esc(line.store)} basket</button>`}</p>${canReviewCart?`<p>${line.review?esc(line.review):`<button class="quiet" data-review-offer="${esc(line.evidence.id)}">Check this pack in my basket</button>`}</p>`:''}`:''}`:line.failed?`<a href="${esc(line.url)}" target="_blank" rel="noopener">Open pack at ${esc(line.store)}</a>`:''}</div>`).join('')}</div>
 ${activity&&!activity.running&&steps.some(l=>l.evidence)&&!activity.applied?'<button class="primary" data-real="applychecked">Use checked prices</button>':''}
 ${activity?.applied?'<p class="meta">Checked prices applied. Any other lines use the dated snapshot.</p>':''}
 <div class="practice-launch"><button class="quiet" data-real="practice">Watch a practice checkout</button></div>
 <details class="details"><summary>Use a browser to check the shops</summary><p class="meta">H Company can open the shop and prepare an unsubmitted cart when a free account is connected.</p><button class="quiet" data-action="live">Open H browser check</button>
 <p class="meta">For a free desktop Chrome or Edge check, <a href="/assets/basketpilot-browser.zip" download>download the BasketPilot helper</a>, unzip it, and choose <strong>Load unpacked</strong> under Manage extensions → Developer mode. Select the unzipped folder and reload BasketPilot. Read-only checks close their product tabs. Add one pack or check a pack already in your basket. Its tab stays open. A member ticket is confirmed only when the cart shows the matching price and card label.</p></details></section>`;
}
async function fetchPublishedSnapshot(){
 const response=await fetch(observationsUrl,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(9000)});
 if(!response.ok)throw Error('The publisher is unavailable.');
 const next=snapshotOf(await response.json());
 if(snapshot&&next.date<snapshot.date)throw Error('The publisher returned an older observation.');
 return next;
}
async function checkRetailers(one,redraw){
 if(activity?.running||!snapshot)return;
 const chosen=one?[snapshot.offers.find(o=>o.id===one)].filter(Boolean):realQuote(currentSnapshot(),items,[]).matches.flat().filter(Boolean);
 const unique=Array.from(new Map(chosen.map(o=>[o.id,o])).values()).slice(0,6);
 activity={running:true,applied:false,lines:unique.map(o=>({store:realShops.find(s=>s.id===o.store).name,name:o.name,url:o.url,status:'Waiting'}))};
 redraw();document.getElementById('retailer-checks')?.scrollIntoView({block:'start'});
 let publishedRead;
 for(const [i,o] of unique.entries()){
   const line=activity.lines[i];
   line.status=browserAvailable?'Opening product tab in Chrome…':'Requesting the public retailer page…';redraw();
   try{
     let evidence;
     if(browserAvailable)evidence=(await browserRequest('read',o,29000)).result;
     else{
       const res=await fetch('/api/retailer-price?id='+encodeURIComponent(o.id),{cache:'no-store',signal:AbortSignal.timeout(15000)});
       if(!(res.headers.get('content-type')||'').includes('application/json'))throw Error('The retailer-check service did not return a product.');
       const data=await res.json();if(!res.ok)throw Error(data.error||'Retailer unavailable.');evidence=data;
     }
     if(!sameProduct(o,evidence))throw Error('The returned product did not match the request.');
     const card=o.store==='tesco'?'Clubcard':'Nectar';
     line.evidence=evidence;
     line.status=(browserAvailable?'Read product tab. ':'Read retailer page. ')+(evidence.available?'In stock. ':'Unavailable. ')+'Regular '+money(evidence.regular)+(evidence.member!=null?' · '+card+' '+money(evidence.member):' · No member price confirmed')+(evidence.ends?' · Offer ends '+dateLabel(evidence.ends):'')+'.';
   }catch(e){
     line.failed=true;
     line.status='Could not confirm the price on the retailer page. Checking the published observation…';redraw();
     publishedRead??=fetchPublishedSnapshot().catch(()=>null);
     const published=await publishedRead,backup=published?.offers.find(row=>row.id===o.id&&row.url===o.url);
     if(backup){
       const ticket=memberPrice(backup,today()),card=o.store==='tesco'?'Clubcard':'Nectar';
       line.status='Retailer page unverified. Latest publisher observation, '+dateLabel(backup.at.slice(0,10))+' at '+backup.at.slice(11,16)+' UTC: regular '+money(backup.regular)+(ticket!=null?', '+card+' '+money(ticket):'')+'.';
     }else line.status='Retailer and publisher could not confirm a fresh price. Showing the saved observation.';
   }
   redraw();
 }
 activity.running=false;redraw();
}
export function evidencePage(selected,cardChoice){
 activeCards=selected;
 if(!snapshot)return `<section class="subpage"><h1 class="page-title">UK price check</h1><p role="status">${esc(message||'Loading price observations…')}</p><button data-real="refresh" class="primary">Refresh prices</button></section>`;
 const current=currentSnapshot(),shelf=realQuote(current,items,selected),r=shelf.report,delivered=slots?realQuote(current,items,selected,slots):null;
 const primary=delivered||shelf,plan=primary.report.best;
 const difference=r.single&&r.split?r.single.total-r.split.total:0;
 const label=slots?(primary.report.searchLimited?'Lowest delivered estimate found':'Delivered estimate'):(r.searchLimited?'Lowest shelf total found':'Lowest shelf total');
 const assignment=plan?verify(primary.scenario,primary.report,plan):null;
 const storeSummary=assignment?.map(c=>c.name+' '+money(c.total)).join(' + ');
 const stamp=snapshot.offers.reduce((latest,x)=>x.at>latest?x.at:latest,'');
 return `<section class="subpage evidencepage"><h1 class="page-title">UK price check</h1><p class="meta">Tesco and Sainsbury’s · Published shelf prices observed ${dateLabel(snapshot.date)}${stamp?' · '+esc(stamp.slice(11,16))+' UTC':''}</p>
 <section class="card observed-result"><div class="evid-result"><div><strong>${label}</strong><p class="meta">${slots?'Using your slot fees and minimum spends.':'Delivery has still to be added.'}</p></div><span>${plan?money(plan.total):'—'}</span></div>
 ${storeSummary?`<p class="meta">${esc(storeSummary)}</p>`:''}
 ${compareRows(primary,slots?'delivery':'shelf')}
 ${primary.report.searchLimited?'<p class="meta">Large basket. The search tested a limited set of splits. A cheaper combination may exist.</p>':''}
 ${difference>0?`<p class="insight-text">${r.searchLimited?'The lowest split found saves':'Splitting saves'} ${money(difference)} on the groceries. An extra delivery costing more than ${money(difference)} wipes out that saving.</p>`:''}
 ${deliveryForm()}</section>
 <section class="card"><div class="sectionhead"><h2>Your cards for this check</h2><a href="#wallet" class="quiet">All my cards</a></div><div class="quickcards">${realShops.map(shop=>cardChoice(shop.id)).join('')}</div>${clubcardOffers(current,selected)}</section>
 <section class="card"><h2>Prices by pack</h2><p class="meta subrow">Cross-shop matches share a barcode. Each price links to the retailer’s product.</p><div class="real-tablewrap"><table class="real-table"><thead><tr><th>Product</th><th>Tesco</th><th>Sainsbury’s</th></tr></thead><tbody>${selectionTable(shelf.matches,selected)}</tbody></table></div>${editItems()}</section>${retailerChecks()}
 <section class="card evidence-sources"><div class="sectionhead"><h2>Price evidence</h2><button class="quiet" data-real="refresh" ${updating?'disabled':''}>${updating?'Checking…':'Refresh prices'}</button></div><p class="meta">${esc(message||(checked?'Feed last checked '+new Date(checked).toLocaleString('en-GB')+'.':'Using the bundled publisher observation.'))} ${snapshot.offers.length} retailer listings in this snapshot.</p>
 <p class="meta"><a href="${publisher}" target="_blank" rel="noopener">Yappman Data</a> · UK daily basket · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Prices filtered by retailer and converted to pence.</p><button class="quiet" data-action="live">Check these items with H Company</button></section></section>`;
}
export async function refreshObserved(redraw){
 if(updating)return;
 updating=true;message='Checking the published UK observations…';redraw();
 try{
   const next=await fetchPublishedSnapshot();
   const first=!snapshot;snapshot=next;
   if(first)items=breakfast(snapshot);
   checked=new Date().toISOString();message='Publisher checked. Latest observation '+dateLabel(snapshot.date)+'.';save();
 }catch{message=snapshot?'Refresh unavailable. Showing the saved observation from '+dateLabel(snapshot.date)+'.':'The publisher could not be reached. Try again.';}
 finally{updating=false;redraw();}
}
export function evidenceInput(target){
 if(target.id==='observation-search')document.getElementById('observation-hits').innerHTML=searchList(target.value);
}
export async function evidenceClick(button,redraw,notice){
 if(button.dataset.real==='practice'){
   const example=currentSnapshot()?.offers.find(o=>o.id==='tesco-255592838');
   if(example)showPractice({...example,member:memberPrice(example,today())},activeCards.includes('tesco'));
   return;
 }
 if(button.dataset.reviewOffer){
   const line=activity?.lines.find(l=>l.evidence?.id===button.dataset.reviewOffer);
   if(!line||!canReviewCart||line.review)return;
   const base=snapshot.offers.find(o=>o.id===line.evidence.id),offer={...base,...line.evidence};
   const ticket=memberPrice(offer,today()),member=activeCards.includes(offer.store)&&ticket!==null&&ticket<offer.regular;
   const cartExpected={quantity:1,unitPence:member?ticket:offer.regular,member};
   line.review='Opening your retailer basket…';redraw();
   try{
     const {cart}=await browserRequest('review',{...offer,cartExpected},65000);
     if(!cart||!Number.isSafeInteger(cart.totalPence)||!Number.isInteger(cart.quantity))throw Error('The basket line could not be verified.');
     line.review=(cart.verified?'Verified this basket line. ':'Review needed. ')+cart.quantity+' pack(s), line total '+money(cart.totalPence)+'. Expected one at '+money(cartExpected.unitPence)+'.'+(member?(cart.memberLabel?' Member ticket visible.':' Member ticket could not be confirmed.'):'');
   }catch(e){line.review=e.message;}
   redraw();return;
 }
 if(button.dataset.draftOffer){
   const line=activity?.lines.find(l=>l.evidence?.id===button.dataset.draftOffer);
   if(!line||line.draft||!browserAvailable)return;
   const offer=snapshot.offers.find(o=>o.id===line.evidence.id);
   line.draft='Opening the retailer tab…';redraw();
   try{const reply=await browserRequest('draft',{...offer,...line.evidence},35000);line.draft=reply.status||'Inspect the open retailer basket.';}
   catch(e){line.draft=e.message;}
   redraw();return;
 }
 if(button.dataset.checkOffer||button.dataset.real==='retailer'){await checkRetailers(button.dataset.checkOffer,redraw);return;}
 if(button.dataset.real==='applychecked'){if(!activity||activity.running)return;for(const row of activity.lines){if(row.evidence)direct[row.evidence.id]=row.evidence;}activity.applied=true;save();redraw();notice('Basket recalculated from checked prices.');return;}
 if(button.dataset.real==='refresh'){await refreshObserved(redraw);return;}
 if(button.dataset.real==='breakfast'){items=breakfast(snapshot);save();redraw();notice('Breakfast example restored.');return;}
 if(button.dataset.real==='clearfees'){slots=null;save();redraw();return;}
 if(!button.dataset.addOffer&&!button.dataset.realQty)return;
 const o=button.dataset.addOffer&&snapshot.offers.find(v=>v.id===button.dataset.addOffer);
 if(o){
   const existing=items.find(v=>v.id===o.id||v.barcodes.some(b=>o.barcodes.includes(b)));
   if(existing){if(existing.qty<99)existing.qty++;else{notice('Maximum 99 packs per item.');return;}}
   else if(items.length<24)items.push(reference(o));else{notice('Maximum 24 products.');return;}
 }else{
   const i=items.findIndex(v=>v.id===button.dataset.offerId);if(i<0)return;
   items[i].qty=Math.max(0,Math.min(99,items[i].qty+Number(button.dataset.realQty)));
   if(!items[i].qty)items.splice(i,1);
 }
 save();redraw();const edit=document.querySelector('.edit-real');if(edit)edit.open=true;
 const next=button.dataset.addOffer?document.querySelector('#observation-search'):[...document.querySelectorAll('[data-offer-id]')].find(b=>b.dataset.offerId===button.dataset.offerId&&b.dataset.realQty===button.dataset.realQty);
 (next||document.querySelector('.edit-real summary'))?.focus({preventScroll:true});
}
export function evidenceFees(form){
 const fields=new FormData(form),next={};
 for(const shop of realShops){
   const terms={};
   for(const k of ['fee','minimum']){
     const numeric=fields.get(shop.id+'-'+k);
     if(!numeric?.trim()||!Number.isFinite(+numeric)||+numeric<0||+numeric>999)throw Error('Enter a valid fee and minimum for both shops.');
     terms[k]=Math.round(+numeric*100);
   }
   for(const k of ['threshold','surcharge']){
     const value=fields.get(shop.id+'-'+k)||'0';
     if(!Number.isFinite(+value)||+value<0||+value>999)throw Error('Check the small-order charge and threshold.');
     terms[k]=Math.round(+value*100);
   }
   if((terms.threshold>0)!==(terms.surcharge>0))throw Error(shop.name+': enter both the charge and its threshold, or leave both at zero.');
   next[shop.id]=terms;
 }
 slots=next;save();
}
export function observedTotal(selected){
 if(!snapshot)return null;
 return realQuote(currentSnapshot(),items,selected,slots).report.best?.total??null;
}
