import {loadObserved,observedItems,evidencePage,evidenceInput,evidenceClick,evidenceFees,observedTotal} from './price-check.mjs';
import {allCards,loadWallet,activeShopCards,chooseCard,addCard} from './wallet.mjs';
import {challenge,weekly,cleanPrefs,getRows,solve,verify,parseList,money} from './planning.mjs';
import {validateFeed} from './engine.mjs';
import {icon as localIcon} from './icons.mjs';
const $=s=>document.querySelector(s),root=$('#planner'),dialog=$('#dialog'),KEY='basketpilot.workspace.v2';
const garden={receipt:'file-document',list:'check-list-square',sliders:'slider',wallet:'credit-card',shield:'check-circle',cart:'shopping-cart'};
const icon=name=>garden[name]?`<span class="garden" aria-hidden="true" style="--icon:url('/assets/garden/${garden[name]}-stroke.svg')"></span>`:localIcon(name);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const initial=validateFeed(await (await fetch('/data/example.json')).json());
const legacy=read('basketpilot.demo.v1')||{};
let feed=initial;
try{if(legacy.feed)feed=validateFeed(legacy.feed)}catch{}
const scenarios={challenge,weekly:weekly(feed)};
const old=read(KEY)||{};
let state={mode:scenarios[old.mode]?old.mode:'weekly',basket:old.basket||{},history:Array.isArray(old.history)?old.history:[],postcode:old.postcode||''};
for(const [id,s] of Object.entries(scenarios)){
  const prior=state.basket[id]||((id==='weekly'&&legacy.ready)?{list:legacy.list,prefs:legacy}:{});
  state.basket[id]={list:{...(prior.list||s.defaultList)},prefs:cleanPrefs(s,prior.prefs),custom:Array.isArray(prior.custom)?prior.custom:[]};
}
const olderCards=Array.isArray(legacy.cards)?legacy.cards:[];
const basketCards=old.basket?.weekly?.prefs?.cards;
const migratedCards=Array.isArray(basketCards)?[...basketCards,...olderCards.filter(id=>!scenarios.weekly.stores.some(shop=>shop.id===id))]:olderCards;
state.wallet=loadWallet(old.wallet,migratedCards);
state.basket.weekly.prefs.cards=activeShopCards(state.wallet);
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{notice('Device storage is full. This session still works.')}};
const current=()=>state.basket[state.mode];
function scenario(id=state.mode){
 const base=scenarios[id],custom=state.basket[id].custom;
 if(!custom.length)return base;
 return {...base,catalog:[...base.catalog,...custom.map(c=>[c.id,c.name,c.unit||'1 requested pack','bag'])],stores:base.stores.map(s=>({...s,offers:{...s.offers,...Object.fromEntries(custom.filter(c=>Number.isInteger(c.prices?.[s.id])).map(c=>[c.id,{price:c.prices[s.id],member:null,pack:1}]))}}))};
}
let page='planner',mode='',draft=null,review=null,pasteError='',live=null,timer,noticeTimer,config={configured:false},lastFocus;
const data=()=>{const s=scenario();return {s,r:solve(s,current().list,current().prefs)}};
const sourceLabel=()=>state.mode==='weekly'&&feed!==initial?'Imported prices':'Demo prices';
const textStatus=msg=>{const el=$('#toast');el.textContent=msg;clearTimeout(noticeTimer);if(msg)noticeTimer=setTimeout(()=>el.textContent='',3200)};
function notice(msg){textStatus(msg)}
const btn=(label,action,cls='quiet')=>`<button type="button" class="${cls}" data-action="${action}">${label}</button>`;
const chartRow=(name,total,max,win=false)=>`<div class="chartrow ${win?'winning':''}"><span>${esc(name)}</span><div class="barbg" aria-hidden="true"><div class="barfill" style="width:${total==null?0:Math.min(100,100*total/Math.max(max,1))}%"></div></div><strong>${total==null?'Unavailable':money(total)}</strong></div>`;
function intro(){return `<section class="introband"><div class="introcopy"><h1>Your basket <em>planner.</em></h1><p>Find the best way to buy your list, with loyalty prices and delivery included.</p></div><img class="heroart" src="/assets/basket-hero.webp" alt="" width="1080" height="720"></section>`;}
function feature(r,s){
 if(!r.best)return '';
 const plan=r.best;
 if(r.greedy&&r.greedy.total>plan.total&&plan.goods>r.greedy.goods){
   const changed=r.rows.filter((_,i)=>r.greedy.assignment[i]!==plan.assignment[i]);
   const tag=changed.length===1?'Move the '+changed[0].name.toLowerCase():'Change the split';
   return `<div class="insight">${icon('change')}<div><strong>${esc(tag)} to cut delivery</strong><span>Choosing the cheapest shelf prices costs ${money(r.greedy.total)} delivered. Spending ${money(plan.goods-r.greedy.goods)} more on groceries cuts delivery by ${money((r.greedy.total-r.greedy.goods)-(plan.total-plan.goods))}, saving ${money(r.greedy.total-plan.total)} overall.</span></div></div>`;
 }
 if(r.split&&r.single&&r.split.total<r.single.total&&plan===r.single)return `<div class="insight">${icon('truck')}<div><strong>One delivery wins on your preference</strong><span>A split saves ${money(r.single.total-r.split.total)}. Your minimum saving is ${money(r.prefs.threshold)}.</span></div></div>`;
 if(state.mode==='challenge'&&!r.prefs.cards.includes('a')&&r.rows.some(l=>l.id==='nappies')&&r.prefs.passes.includes('a')&&plan.parts[0]>=5000){
 return `<div class="insight">${icon('truck')}<div><strong>Market A qualifies for free delivery</strong><span>Its ${money(plan.parts[0])} basket clears the demo pass’s £50 threshold.</span></div></div>`;}
 return '';
}
function listCard(s,r){
 const storeLabel=(id)=>s.stores.find(x=>x.id===id)?.name??'';
 const assigned=r.best?verify(s,r,r.best):null;
 return `<section class="card basketcard" id="work"><div class="sectionhead"><div class="cardtitle">${icon('list')}<h2>Shopping list</h2></div>${btn(icon('edit')+' Edit','edit')}</div><div class="meta subrow">${esc(s.title)} · ${r.rows.length} ${r.rows.length===1?'item':'items'}</div><div class="product-list">${r.rows.map((l,i)=>{
   const shop=assigned?.filter(c=>c.lines.some(v=>v.id===l.id)).map(c=>storeLabel(c.store)).join(' + ');
   return `<div class="product"><span class="prod-icon tone${i%4}">${icon(l.icon)}</span><div class="itemlabel"><strong>${esc(l.name)}</strong><small>${esc(l.unit)}${shop?' · '+esc(shop):''}</small></div><span class="qtyplain">× ${l.qty}</span></div>`
 }).join('')||'<p class="empty">Type an item below or load a demo list to get started.</p>'}</div><form id="quick" class="entry">${icon('plus')}<input id="quick-text" aria-label="Add any grocery item" placeholder="Type an item, e.g. 6 eggs" maxlength="400"><button aria-label="Add typed item" title="Add item">${icon('check')}</button></form><div class="toolsrow">${btn('Paste a shopping list','paste') }${btn('Load demo list','demo')}</div></section>`;
}
function missingRows(s,r){return r.rows.filter(row=>!s.stores.some(st=>st.offers[row.id]));}
function priceCard(s,r){
 const best=r.best;
 if(!best){const missing=missingRows(s,r);
 return `<section class="card pricecard" id="recommendation" tabindex="-1"><div class="kicker">${icon('cart')} Delivered total</div><h2 style="margin:16px 0">${!r.rows.length?'Your basket is empty':missing.length?'Prices needed':r.searchLimited?'No complete quote found':'No complete basket'}</h2><p class="summary">${!r.rows.length?'Add a grocery item to compare your shop.':missing.length?'Add a pack price for '+missing.map(x=>esc(x.name)).join(', ')+'.':r.searchLimited?'Try fewer items or allow another shop. The limited search found no complete quote.':'The items or shop minimums prevent a complete order under these settings.'}</p>${btn(!r.rows.length?'Add items':missing.length?'Add missing prices':'Change preferences',!r.rows.length?'paste':missing.length?'quotes':'prefs','primary')}</section>`;}
 const saved=r.single?r.single.total-best.total:0;
 return `<section class="card pricecard" id="recommendation" tabindex="-1" aria-label="Recommended plan"><div class="kicker">${icon('cart')} ${r.searchLimited?'Lowest delivered total found':'Recommended delivered total'}</div><div class="price">${money(best.total)}</div><p class="summary">${best.used===1?'One delivery':'Split delivery'} · ${best.used} ${best.used===1?'shop':'shops'} · ${esc(sourceLabel().toLowerCase())}</p>${r.single?'<div class="baseline-line"><span>Best single shop</span><strong>'+money(r.single.total)+'</strong></div>':''}<div class="saving">${icon('tag')} ${saved>0?`You save ${money(saved)}`:r.single?'Best single-shop price':'Complete across multiple shops'}</div><hr>${best.parts.map((v,i)=>best.assignment.includes(i)||best.allocations?.some(a=>a.some(x=>x.store===i))?`<div class="line"><span>${esc(s.stores[i].name)}</span><span class="cost">${money(v+best.fees[i])}</span></div>`:'').join('')}${btn(icon('receipt')+' Review basket','review','primary')}</section>`;
}
function comparison(s,r){
 const items=s.stores.map((shop,i)=>[shop.name+' only',r.singles[i]?.total]);
 if(r.split)items.push([r.searchLimited?'Lowest split found':'Best split',r.split.total]);
 const max=Math.max(1,...items.map(x=>x[1]||0));
 return `<section class="card comparecard"><div class="cardtitle">${icon('chart')}<h2>Price comparison</h2></div><p class="meta subrow">Same items and quantities, with delivery.</p><div class="chart">${items.map(([n,t])=>chartRow(n,t,max,t!=null&&t===r.best?.total)).join('')}</div>${feature(r,s)}<details class="details"><summary>How the prices were worked out</summary><p class="meta">${r.tested.toLocaleString('en-GB')} assignments checked · ${r.eligible.toLocaleString('en-GB')} eligible. ${r.searchLimited?'A bounded search was used. A cheaper combination may exist. ':''}${r.wholeLinesOnly?'For this larger basket each product stays at one shop. ':''}Amounts use integer pence. Equal totals favour fewer shops.${r.greedy?' Buying each line at its lowest shelf price gives '+money(r.greedy.total)+' delivered.':''}</p></details><a href="#prices" class="evidence-link">Compare observed UK shelf prices →</a></section>`;
}
function toggle(label,field,id,on){return `<label class="control checkboxline"><span>${esc(label)}</span><input class="toggle" type="checkbox" data-pref="${field}" value="${esc(id)}" ${on?'checked':''}></label>`;}
function cardChoice(card,compact=false){
 const on=state.wallet.selected.includes(card.id);
 return `<label class="cardchoice ${compact?'compact':''}"><span class="cardbrand ${card.tone}" aria-hidden="true">${esc(card.initials)}</span><span class="cardname">${esc(card.name)}</span><input type="checkbox" aria-label="${esc(card.name)}" data-loyalty="${esc(card.id)}" ${on?'checked':''}></label>`;
}
function preferences(s,r){
 const cards=allCards(state.wallet);
 return `<section class="card prefcard"><div class="sectionhead"><div class="cardtitle">${icon('wallet')}<h2>My loyalty cards</h2></div><a class="quiet" href="#wallet">Choose all cards</a></div>
 <p class="meta subrow">${state.mode==='weekly'?'Tick the cards you have. Your total updates as you choose.':'Saved for your UK supermarket basket. The pasta demo uses its own card.'}</p>
 <div class="quickcards">${cards.filter(c=>c.priced).map(c=>cardChoice(c,true)).join('')}</div>
 <div class="prefline"><span>${r.prefs.maxStores} shops maximum</span>${btn('Delivery preferences','prefs')}</div>
 ${state.mode==='challenge'?toggle('Market A demo member card','cards','a',r.prefs.cards.includes('a')):''}</section>`;
}
function walletPage(){
 const w=state.wallet,weeklyState=state.basket.weekly;
 const s=scenario('weekly'),r=solve(s,weeklyState.list,weeklyState.prefs);
 const noCards=r.best?solve(s,weeklyState.list,{...weeklyState.prefs,cards:[]}).best:null;
 const saving=noCards&&r.best?noCards.total-r.best.total:0;
 const cards=allCards(w);
 return `<section class="subpage walletpage"><h1 class="page-title">My loyalty cards</h1><p class="meta">Tick every card you have. Your choices are saved on this device.</p>
 <section class="card"><div class="sectionhead"><h2>Supermarket cards</h2><strong class="cardcount">${w.selected.length} selected</strong></div>
 ${cards.filter(c=>c.priced).map(c=>cardChoice(c)).join('')}
 <div class="wallet-totals"><span>UK basket with your cards</span><strong>${r.best?money(r.best.total):'Prices needed'}</strong></div>
 ${noCards?`<p class="meta">Without cards ${money(noCards.total)} delivered.${saving>0?' Your cards save '+money(saving)+'.':saving<0?' Delivery thresholds make this basket '+money(-saving)+' dearer with cards.':''} ${feed===initial?'Demo prices.':'Imported prices.'}</p>`:''}
 <div class="walletreturn"><a href="#prices">Check actual shelf prices with my cards</a> · ${btn('View demo basket','ukbasket','quiet')}</div></section>
 <section class="card"><h2>Other cards you hold</h2><p class="meta subrow">Saved in your wallet. These shops currently have no basket pricing.</p>
 ${cards.filter(c=>!c.priced).map(c=>cardChoice(c)).join('')}
 <form id="new-card" class="entry"><input id="other-card" aria-label="Other loyalty card name" placeholder="Another card name" maxlength="60" required><button aria-label="Save loyalty card">${icon('plus')}</button></form></section>
 ${freeCardQuote(s,r)}
 <details class="card"><summary>Delivery passes and membership details</summary>${s.stores.map(st=>toggle(st.name+' delivery pass','passes',st.id,weeklyState.prefs.passes.includes(st.id))+(st.join?`<a class="meta" href="${esc(st.join)}" rel="noopener" target="_blank">${esc(st.card)} membership details</a>`:'')).join('')}</details></section>`;
}
function freeCardQuote(s,r){
 if(!r.best)return '';
 const candidates=s.stores.filter(shop=>['tesco','sainsburys'].includes(shop.id)&&!r.prefs.cards.includes(shop.id));
 if(!candidates.length)return '';
 const trial=solve(s,state.basket.weekly.list,{...r.prefs,cards:[...r.prefs.cards,...candidates.map(shop=>shop.id)]});
 if(!trial.best)return '';
 const saving=r.best.total-trial.best.total;
 return `<section class="card"><h2>Would a free card help?</h2><p class="meta subrow">With ${candidates.map(shop=>esc(shop.card)).join(' and ')}, this basket comes to <strong>${money(trial.best.total)}</strong> delivered. ${saving>0?'That saves '+money(saving)+' against your current plan.':'Your current plan is already as cheap or cheaper.'} Based on ${feed===initial?'demo prices':'imported prices'}. Only enable a card once you have it.</p></section>`;
}
function render(){
 const {s,r}=data();const hash=location.hash.slice(1);
 if(['home','list','results','receipt'].includes(hash)){location.replace('/classic.html#'+hash);return}
 page=['wallet','receipts','prices'].includes(hash)?hash:'planner';
 if(page==='prices')root.innerHTML=evidencePage(state.wallet.selected,id=>cardChoice(allCards(state.wallet).find(c=>c.id===id),true));
 if(page==='planner')root.innerHTML=intro()+`<div class="workspace"><div class="column decision-column">${priceCard(s,r)}${comparison(s,r)}</div><div class="column list-column">${listCard(s,r)}${preferences(s,r)}</div></div>`;
 if(page==='wallet')root.innerHTML=walletPage();
 if(page==='receipts')root.innerHTML=`<section class="subpage"><h1 class="page-title">Your receipts</h1><p class="meta">Demo orders saved on this device.</p><div class="card">${state.history.length?state.history.map((x,i)=>`<button class="historyrow between" data-history="${i}"><span><strong>${esc(x.title)}</strong><br><small>${esc(new Date(x.at).toLocaleString('en-GB'))} · ${x.carts.length} orders</small></span><strong>${money(x.total)}</strong></button>`).join(''):'<h2>No demo orders yet</h2><p class="meta subrow">Review a basket and confirm a demo order to keep its receipt.</p>'}</div>${legacy.last?'<p><a href="/classic.html#receipt">Open your earlier demo receipt</a></p>':''}${btn('Back to planner','planner','primary')}</section>`;
 document.querySelectorAll('[data-nav]').forEach(b=>{b.classList.toggle('active',b.dataset.nav===page);if(b.dataset.nav===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 document.querySelector('.skip').textContent=page==='planner'?'Skip to result':'Skip to '+(page==='wallet'?'loyalty cards':page==='prices'?'price check':'receipts');
 document.title=({planner:'Basket planner',wallet:'My loyalty cards',receipts:'Your receipts',prices:'UK price check'}[page])+' · BasketPilot';
}
function openModal(name,title,content){
 mode=name;
 if(!dialog.open){lastFocus=document.activeElement;dialog.showModal();}
 $('#dialog-inner').innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2><button class="close" data-action="close" aria-label="Close dialog">${icon('x')}</button></div><div class="dialogbody">${content}</div>`;
 if(name==='paste')$('#paste-input')?.focus();else if(name==='edit')$('#dialog-title').setAttribute('tabindex','-1');
}
function closeModal(){mode='';if(dialog.open)dialog.close();}
dialog.addEventListener('close',()=>{mode='';if(lastFocus?.isConnected)lastFocus.focus();else document.querySelector('[data-action="edit"]')?.focus({preventScroll:true})});
function editModal(){const {s,r}=data();openModal('edit','Edit shopping list',`<div>${r.rows.map(row=>`<div class="control"><div><strong>${esc(row.name)}</strong><div class="meta">${esc(row.unit)}</div></div><div class="qtyedit"><button data-delta="-1" data-item="${row.id}" aria-label="Remove one ${esc(row.name)}">−</button><span>${row.qty}</span><button data-delta="1" data-item="${row.id}" aria-label="Add one ${esc(row.name)}" ${row.qty>=99?'disabled':''}>+</button></div></div>`).join('')||'<p class="meta">Your list is empty.</p>'}</div><div class="dialog-actions">${btn('Paste items','paste') }${btn('Done','close','primary')}</div>`)}
function pasteModal(){openModal('paste','Paste your shopping list',`<p class="modal-note">One item per line, or separate items with commas. Unpriced items stay on your list.</p><form id="paste-form" class="dialog-form"><label class="field">Shopping list<textarea id="paste-input" maxlength="3000" placeholder="500g pasta&#10;6 eggs&#10;2 litres of milk&#10;avocados"></textarea></label><div class="example-action">${btn('Fill with an example','exampletext')}</div><label class="field">Apply to basket<select id="paste-mode"><option value="append">Add to current list</option><option value="replace">Replace current list</option></select></label><div class="paste-preview" id="preview-paste" aria-live="polite"></div><div class="dialog-actions"><button class="primary">Apply list</button></div></form>`)}
function exampleText(){
 const sample=state.mode==='challenge'?['Size 5 nappies','Laundry capsules','500g pasta']:['6 eggs','2 litres of milk','1kg pasta','Wholemeal bread','400g chopped tomatoes','Atlas ground coffee'];
 const input=$('#paste-input');
 input.value=sample.join('\n');
 $('#paste-mode').value='replace';
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.focus();
}
function demoModal(){openModal('demo','Load a demo list',`<p class="modal-note">Choose a starting basket. This replaces the items and preferences in that demo.</p><form id="demo-form" class="dialog-form"><label class="field">Demo shopping list<select id="demo-id"><option value="challenge">The pasta switch · 3 items, 2 markets</option><option value="weekly">Weekly groceries · 6 items, 3 supermarkets</option><option value="blank">Blank list · start typing</option></select></label><div class="dialog-actions"><button class="primary">Load list</button></div></form>`)}
function prefsModal(){const {s,r}=data();openModal('prefs','Shopping preferences',`<form id="prefs-form" class="dialog-form"><label class="field">Maximum shops<select id="shop-cap">${s.stores.map((_,i)=>`<option value="${i+1}" ${r.prefs.maxStores===i+1?'selected':''}>${i+1} ${i===0?'shop':'shops'}</option>`).join('')}</select></label><label class="field">Only split if I save at least (£)<input id="threshold" type="number" min="0" max="999" step=".01" value="${r.prefs.threshold/100}" required></label>${state.mode==='challenge'?'<section><strong>Demo membership</strong>'+toggle('Market A demo member card','cards','a',r.prefs.cards.includes('a'))+'</section>':''}<section><strong>Delivery</strong>${s.stores.map(st=>toggle(st.name+' delivery pass','passes',st.id,r.prefs.passes.includes(st.id))).join('')}${toggle('Allow flexible delivery','flex','flex',r.prefs.flex)}</section><div class="dialog-actions"><button class="primary">Apply preferences</button></div></form>`)}
function parseAny(text){const {adds,missing}=parseList(scenario(),text);
 const custom=[],errors=[];
 for(const line of missing){if(line.includes(' — ')||line.length>120){errors.push(line);continue}custom.push(line);}
 return {adds,custom,errors};
}
function mergeText(text,replace=false){
 const {adds,custom,errors}=parseAny(text);
 if(errors.length)throw Error(errors.join(' · '));
 if(!Object.keys(adds).length&&!custom.length)throw Error('Type at least one grocery item.');
 const target=current(),list=replace?{}:{...target.list},added=[...target.custom];
 for(const [id,q] of Object.entries(adds)){if((list[id]||0)+q>99)throw Error('Maximum 99 packs per product.');list[id]=(list[id]||0)+q;}
 for(const raw of custom){
 const m=raw.match(/^(\d{1,3})\s*[x×]\s*(.+)$/i);const qty=m?Number(m[1]):1,name=(m?m[2]:raw).trim();
 if(!name||qty<1||qty>99)throw Error('Enter 1–99 packs per product.');
 let item=added.find(x=>x.name.toLowerCase()===name.toLowerCase());
 if(!item){item={id:'custom-'+crypto.randomUUID(),name,unit:'1 requested pack',prices:{}};added.push(item);}
 if((list[item.id]||0)+qty>99)throw Error('Maximum 99 packs per product.');list[item.id]=(list[item.id]||0)+qty;
 }
 if(Object.values(list).filter(x=>x>0).length>24)throw Error('Use up to 24 different items per demo list.');
 target.list=list;target.custom=added;save();render();
 return custom.length?`${custom.length} unpriced ${custom.length===1?'item is':'items are'} on the list.`:'Shopping list updated.';
}
function quotesModal(){const s=scenario(),items=current().custom.filter(x=>current().list[x.id]>0);openModal('quotes','Add pack prices',`<p class="modal-note">Enter observed or test prices in pounds for the exact requested pack. Leave a shop blank if it has no offer. The remaining catalogue and fees keep their demo or imported source.</p><form id="quotes-form" class="dialog-form">${items.map(x=>`<section class="receipt-block"><h3>${esc(x.name)}</h3>${s.stores.map(st=>`<label class="control">${esc(st.name)} £<input class="number" aria-label="${esc(st.name)} price for ${esc(x.name)}" data-quote="${x.id}" data-shop="${st.id}" type="number" min=".01" step=".01" max="999.99" value="${Number.isInteger(x.prices[st.id])?(x.prices[st.id]/100).toFixed(2):''}"></label>`).join('')}</section>`).join('')}<div class="dialog-actions"><button class="primary">Save prices</button></div></form>`)}
function renderCarts(carts){return carts.map(c=>`<div class="receipt-block"><div class="between"><h3>${esc(c.name)}</h3><strong>${money(c.total)}</strong></div>${c.lines.map(l=>`<div class="line"><span>${l.packs} × ${esc(l.name)}</span><span>${money(l.amount)}</span></div>`).join('')}<div class="line"><span>Delivery${c.pass?' · pass applied':''}</span><span>${money(c.fee)}</span></div>${c.ref?`<p class="mono">Demo order ${esc(c.ref)}</p>`:''}</div>`).join('');}
function reviewModal(){const {s,r}=data(),plan=r.best,carts=verify(s,r,plan);if(!carts){notice('A complete basket is needed.');return;}
 review={rev:JSON.stringify(current()),mode:state.mode,total:plan.total,carts,baseline:r.single?.total,title:s.title,source:sourceLabel()};
 openModal('review','Review your basket',`<p class="modal-note">${icon('shield')} Cart quantities, fees and subtotals have been recalculated. Confirming creates a demo receipt on this device.</p>${renderCarts(carts)}<div class="line"><strong>Delivered total</strong><strong>${money(plan.total)}</strong></div><div class="line"><span>Charged today</span><strong>£0.00</strong></div><div class="dialog-actions">${btn('Confirm demo order','confirm','primary')}</div>`);}
function confirmed(idx){const v=state.history[idx];if(!v)return;openModal('receipt','Demo order receipt',`<p class="received">${icon('shield')} Confirmed · no payment taken</p>${renderCarts(v.carts)}<div class="line"><strong>Delivered total</strong><strong>${money(v.total)}</strong></div><p class="meta">${esc(v.source)} · ${esc(new Date(v.at).toLocaleString('en-GB'))}${v.baseline!=null?' · Saved '+money(v.baseline-v.total)+' vs. best single shop':''}</p><div class="dialog-actions">${btn('Done','close','primary')}</div>`)}
function sources(){openModal('sources','Prices and connections',`<strong>${esc(sourceLabel())}</strong><p class="meta">${state.mode==='challenge'?'The pasta switch uses two fictional shops and fixed test prices.':'The weekly basket uses dated illustrative or imported retailer prices.'} Any pack prices you enter are used only on this device.</p><hr class="separator"><h3>H Company retailer check</h3><p class="meta">${config.configured?'A live browser agent can read a public retailer page and prepare a draft basket if the shop allows it.':'The H browser needs a connected free account. The demo uses its bundled catalogue and charges £0.'}</p>${btn('Open retailer check','live')}<hr class="separator"><div class="quietgroup"><a href="/classic.html#home">Price-feed import and earlier lists</a>${current().custom.length?btn('Manage my pack prices','quotes'):''}</div><p class="modal-note">Interface icons from <a href="/assets/garden/ATTRIBUTION.txt" target="_blank" rel="noopener">Zendesk Garden</a>, an open-source design system.</p>`)}
function liveModal(){openModal('live','Live retailer check',`<p class="meta">Check the current list at one shop. If you choose a connected basket, H can add missing packs and read the applied price. You review the basket before paying.</p><div class="agentstatus" id="live-state" aria-live="polite"></div><form id="live-form" class="dialog-form"><label class="field">Retailer<select id="retailer"><option value="tesco">Tesco</option><option value="sainsburys">Sainsbury’s</option>${config.connectedShops?.length?`<optgroup label="Your connected baskets">${config.connectedShops.filter(s=>s==='tesco'||s==='sainsburys').map(s=>`<option value="${s}:connected">${s==='tesco'?'Tesco':'Sainsbury’s'} · use my basket</option>`).join('')}</optgroup>`:''}</select></label><label class="field">Delivery postcode (optional)<input id="postal" maxlength="9" autocomplete="postal-code" value="${esc(state.postcode)}"></label><div class="dialog-actions"><button class="primary" ${!config.configured||!config.freeEnabled||live?.pending?'disabled':''}>Check retailer with H</button></div></form>${live?.pending&&live?.handle?btn('Stop H check','stoplive'):''}`);liveStatus();}
function liveStatus(){const out=$('#live-state');if(!out)return;
 if(!live){out.textContent=!config.configured?'Connection needed: the site owner can configure HAI_API_KEY.':!config.freeEnabled?'Free event credit mode is off. The owner must confirm a no-charge H allocation before enabling live runs.':'Ready · event credit mode enabled.';return;}
 out.innerHTML=`<strong>${esc(live.status)}</strong>${live.steps!=null?' · '+Number(live.steps)+' steps':''}${live.view?`<p><a href="${esc(live.view)}" target="_blank" rel="noopener">Watch the H browser</a></p>`:''}${live.answer?`<p style="white-space:pre-wrap">${esc(live.answer)}</p>`:''}`;
}
function walletChanged(message,focusId){
 state.basket.weekly.prefs.cards=activeShopCards(state.wallet);
 save();render();
 const weekly=state.basket.weekly,r=solve(scenario('weekly'),weekly.list,weekly.prefs);
 const observed=page==='prices'?observedTotal(state.wallet.selected):null;
 notice(message+(page==='prices'?(observed!=null?' Price check total '+money(observed)+'.':''):(r.best?' UK demo basket '+money(r.best.total)+' delivered.':'')));
 if(focusId)root.querySelector('[data-loyalty="'+focusId+'"]')?.focus({preventScroll:true});
}
function setPref(target){
 const editingWallet=page==='wallet';
 const box=target.closest('details');
 const forPreference=()=>editingWallet?{s:scenario('weekly'),r:solve(scenario('weekly'),state.basket.weekly.list,state.basket.weekly.prefs)}:data();
 const before=forPreference().r.best;
 const p=(editingWallet?state.basket.weekly:current()).prefs,field=target.dataset.pref;
 if(field==='flex')p.flex=target.checked;else{p[field]=p[field].filter(x=>x!==target.value);if(target.checked)p[field].push(target.value);}
 save();render();
 if(editingWallet&&box?.open){const details=root.querySelector('.walletpage details');if(details)details.open=true;}
 const {s,r}=forPreference();
 let update='Basket recalculated.';
 if(r.best){
   const changed=before?r.rows.findIndex((row,i)=>before.assignment[i]!==r.best.assignment[i]):-1;
   const move=(changed>=0 && r.best.allocations[changed].length===1)?r.rows[changed].name+' moves to '+s.stores[r.best.assignment[changed]].name+'. ':'';
   update=move+'Delivered total '+money(r.best.total)+'.';
 }
 notice(update);document.querySelector(`#planner [data-pref="${field}"][value="${target.value}"]`)?.focus({preventScroll:true});
}
async function runLive(){
 const [shop,basketMode]=$('#retailer').value.split(':');
 const lines=page==='prices'?observedItems(shop).map(i=>({name:i.name,unit:i.pack,qty:i.quantity,url:i.url})):getRows(scenario(),current().list);if(!lines.length)throw Error('Add an item before starting a check.');
 const postcode=$('#postal').value.trim();state.postcode=postcode;save();
 live={pending:true,status:'Starting browser'};liveModal();
 try{
 const response=await fetch('/api/live/start',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({shop,postcode,useConnectedBasket:basketMode==='connected',hasCard:state.wallet.selected.includes(shop),requestId:crypto.randomUUID(),items:lines.map(l=>({name:l.name,pack:l.unit,quantity:l.qty,url:l.url}))})});const result=await response.json();if(!response.ok)throw Error(result.error||'Unable to start the browser.');
 live={pending:true,status:'Session started',view:result.view,handle:result.handle};if(mode==='live')liveModal();
 const started=Date.now();
 const session=live;
 async function poll(){if(!session.pending||live!==session)return;try{const resp=await fetch('/api/live/status',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({handle:result.handle})});const val=await resp.json();if(!resp.ok)throw Error(val.error||'Unable to read the session.');if(!session.pending||live!==session)return;Object.assign(live,val);liveStatus();if(!val.pending||Date.now()-started>220000){live.pending=false;if(val.pending)live.status='Polling ended. Open the H browser for the result.';if(mode==='live')liveModal();return;}timer=setTimeout(poll,3000);}catch(e){live.pending=false;live.status=e.message;if(mode==='live')liveModal();}}
 timer=setTimeout(poll,2000);
 }catch(e){live={pending:false,status:e.message};if(mode==='live')liveModal();}
}
function switchPage(p){closeModal();if(location.hash==='#'+p)render();else location.hash=p;}
async function stopLive(){
 if(!live?.handle||!live.pending)return;
 const session=live;
 try{
   const res=await fetch('/api/live/cancel',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({handle:session.handle})});
   if(!res.ok)throw Error('Could not confirm that H stopped. Check the H browser.');
   clearTimeout(timer);session.pending=false;session.status='Stopped';if(mode==='live')liveModal();
 }catch(e){notice(e.message);}
}
const actions={stoplive:stopLive,ukbasket:()=>{state.mode='weekly';save();switchPage('planner');render();},close:closeModal,planner:()=>switchPage('planner'),edit:editModal,prefs:prefsModal,exampletext:exampleText,paste:pasteModal,demo:demoModal,review:reviewModal,quotes:quotesModal,sources,live:liveModal,confirm:()=>{
 if(!review||review.mode!==state.mode||review.rev!==JSON.stringify(current())){review=null;closeModal();notice('Your basket changed. Review the new total.');return;}
 const {s,r}=data(),checked=verify(s,r,r.best);
 if(!checked||r.best.total!==review.total||JSON.stringify(checked)!==JSON.stringify(review.carts)){closeModal();notice('The quote changed. Please review it again.');return;}
 const receipt={...review,at:new Date().toISOString(),carts:checked.map(c=>({...c,ref:crypto.randomUUID().slice(0,8).toUpperCase()}))};delete receipt.rev;
 state.history.unshift(receipt);state.history=state.history.slice(0,30);review=null;save();render();confirmed(0);
}};
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;
 if(b.dataset.real||b.dataset.addOffer||b.dataset.realQty||b.dataset.checkOffer||b.dataset.draftOffer){evidenceClick(b,()=>{if(page==='prices')render();},notice);return}
 if(b.dataset.nav){switchPage(b.dataset.nav);return}
 if(b.dataset.history!==undefined){confirmed(+b.dataset.history);return}
 if(b.dataset.delta){const id=b.dataset.item,qty=Math.max(0,Math.min(99,(current().list[id]||0)+Number(b.dataset.delta)));current().list[id]=qty;save();render();editModal();(dialog.querySelector(`[data-item="${id}"][data-delta="${b.dataset.delta}"]`)||dialog.querySelector('[data-action="close"]'))?.focus();return;}
 const act=b.dataset.action;if(act&&actions[act])actions[act]();
});
document.addEventListener('input',ev=>{evidenceInput(ev.target);if(ev.target.id==='paste-input'){const p=parseAny(ev.target.value),n=Object.keys(p.adds).length;$('#preview-paste').textContent=ev.target.value.trim()?`${n} recognised · ${p.custom.length} need a price${p.errors.length?' · '+p.errors.join(', '):''}`:'';}});
document.addEventListener('change',ev=>{
 if(ev.target.dataset.loyalty){
   const id=ev.target.dataset.loyalty;
   chooseCard(state.wallet,id,ev.target.checked);
   walletChanged(allCards(state.wallet).find(c=>c.id===id).name+(ev.target.checked?' selected.':' removed.'),id);
   return;
 }
 if(ev.target.dataset.pref&&mode!=='prefs')setPref(ev.target);});
document.addEventListener('submit',async ev=>{
 ev.preventDefault();
 try{
 const f=ev.target;
 if(f.id==='real-fees'){evidenceFees(f);render();notice('Delivered comparison updated.');return;}
 if(f.id==='new-card'){addCard(state.wallet,$('#other-card').value);walletChanged('Card saved.');$('#other-card')?.focus();}
 if(f.id==='quick'){const msg=mergeText($('#quick-text').value);notice(msg);$('#quick-text')?.focus({preventScroll:true})}
 if(f.id==='paste-form'){const msg=mergeText($('#paste-input').value,$('#paste-mode').value==='replace');closeModal();notice(msg)}
 if(f.id==='demo-form'){const id=$('#demo-id').value,key=id==='blank'?state.mode:id;state.mode=key;const s=scenarios[key];state.basket[key]={list:id==='blank'?{}:{...s.defaultList},prefs:key==='weekly'?{...cleanPrefs(s),cards:activeShopCards(state.wallet),passes:[...state.basket.weekly.prefs.passes]}:cleanPrefs(s),custom:[]};closeModal();save();switchPage('planner');render();notice(id==='blank'?'Blank list ready.':'Demo list loaded.')}
 if(f.id==='prefs-form'){const p=current().prefs;for(const k of state.mode==='challenge'?['cards','passes']:['passes'])p[k]=[...f.querySelectorAll(`[data-pref="${k}"]:checked`)].map(t=>t.value);
 p.flex=f.querySelector('[data-pref="flex"]').checked;p.threshold=Math.round(Number($('#threshold').value)*100);p.maxStores=Number($('#shop-cap').value);save();closeModal();render();notice('Preferences applied.')}
 if(f.id==='quotes-form'){for(const t of f.querySelectorAll('[data-quote]')){const c=current().custom.find(v=>v.id===t.dataset.quote);if(!c)continue;if(t.value==='')delete c.prices[t.dataset.shop];else c.prices[t.dataset.shop]=Math.round(t.valueAsNumber*100);}save();closeModal();render();notice('Prices saved. Basket recalculated.')}
 if(f.id==='live-form')await runLive();
 }catch(e){if(dialog.open){let err=dialog.querySelector('[data-error]');if(!err){err=document.createElement('p');err.dataset.error='1';err.className='error';err.setAttribute('role','alert');dialog.querySelector('.dialogbody').append(err)}err.textContent=e.message}else notice(e.message)}
});
for(const e of document.querySelectorAll('[data-icon]'))e.innerHTML=icon(e.dataset.icon);
$('#dialog').addEventListener('click',e=>{if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closeModal()}});
document.querySelector('.skip').addEventListener('click',event=>{
 event.preventDefault();
 const result=document.getElementById('recommendation')||document.querySelector('main h1');
 if(result){result.setAttribute('tabindex','-1');result.focus();}
});
window.addEventListener('hashchange',()=>{closeModal();render();if(location.hash!=='#work')window.scrollTo(0,0)});
render();
loadObserved().then(()=>{if(page==='prices')render()});
fetch('/api/live/config').then(res=>res.json()).then(val=>{config=val;if(mode==='live')liveModal()}).catch(()=>{});

