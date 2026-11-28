import {cardCatalogue, loadWallet} from './wallet.mjs';
import {staples, resolveList, quoteList} from './shop-quote.mjs';
import {money} from './planning.mjs';
import {icon} from './icons.mjs';
import {openHConnection, openHCheck, getHAvailability, beginShelfCheck} from './shop-handoff.mjs';

const stage=document.getElementById('stage'),progress=document.getElementById('progress');
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const price=value=>money(value);
const mast=['Choose your cards','Your shopping list','Comparing prices','Your shopping plan'];
const cardNames={tesco:['Tesco','Clubcard'],sainsburys:['Sainsbury’s','Nectar'],asda:['Asda','Rewards'],morrisons:['Morrisons','More'],coop:['Co-op','Membership'],lidl:['Lidl','Plus'],waitrose:['Waitrose','myWaitrose'],marks:['M&S','Sparks'],iceland:['Iceland','Bonus Club']};
const shortNames={bread:'Bread',milk:'Milk',eggs:'Eggs',pasta:'Pasta',rice:'Rice',butter:'Butter',cheese:'Cheese',bananas:'Bananas'};
const order=['eggs','milk','bread','pasta','rice','butter','cheese','bananas'];
const read=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
const old=read('basketpilot.workspace.v2')||{};
const wallet=loadWallet(old.wallet,old.basket?.weekly?.prefs?.cards||[]);
const saved=read('basketpilot.guided.cards');
const cards=new Set((Array.isArray(saved)?saved:wallet.selected).filter(id=>cardNames[id]));
const checked=new Set();
let text='',data,run=0,step=0,result,parsed,overrides={},dataLoad;
const session=crypto.randomUUID();
let hAvailable=false,liveCheck,liveControl,appliedMessage='';
function stopCheck(){
 if(liveControl){liveControl.cancel();liveControl=null;}
 liveCheck=null;appliedMessage='';
}
function displayLive(){
 const panel=document.getElementById('live-check');
 if(!panel||!liveCheck)return;
 panel.hidden=false;
 const apply=panel.querySelector('[data-do="apply-h"]');
 const pending=['starting','running'].includes(liveCheck.phase);
 apply.hidden=!(step===3&&!pending&&liveCheck.observations?.length&&!appliedMessage);
 const more=panel.querySelector('[data-do="more-h"]');
 more.hidden=pending||!liveCheck.remaining;
 if(!more.hidden)more.textContent='Check '+plural(liveCheck.remaining,'more pack');
 panel.querySelector('.live-product').textContent=pending&&liveCheck.product?'Checking '+liveCheck.product+'. You can use the basket estimate now.':'';
 panel.querySelector('.live-delta').textContent=appliedMessage;
 panel.querySelector('strong').textContent='H browser check'+(liveCheck.shop?' · '+liveCheck.shop:'');
 panel.querySelector('p').textContent=liveCheck.status+(Number.isInteger(liveCheck.steps)?' · '+plural(liveCheck.steps,'browser step'):'');
 const evidence=panel.querySelector('pre');evidence.hidden=!liveCheck.evidence;evidence.textContent=liveCheck.evidence||'';
 const watch=panel.querySelector('a');watch.hidden=!liveCheck.view;if(liveCheck.view)watch.href=liveCheck.view;
}
function livePanel(){return '<section id="live-check" class="details live-check" aria-live="polite" hidden><strong></strong><p></p><p class="live-product"></p><pre hidden></pre><a target="_blank" rel="noopener noreferrer" hidden>Watch the H browser</a><button type="button" class="quiet" data-do="apply-h" hidden>Use H-checked prices</button><button type="button" class="quiet" data-do="more-h" hidden>Check more packs</button><p class="live-delta"></p></section>';}

const intro=(title,sub)=>'<div class="intro"><h1>'+escape(title)+'</h1><p>'+escape(sub)+'</p></div>';
const button=(id,label,cls='primary',attrs='')=>'<button type="button" class="'+cls+'" data-do="'+id+'" '+attrs+'>'+escape(label)+'</button>';
const link=(url,label)=>'<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+escape(label)+'</a>';
const announce=message=>document.getElementById('announcement').textContent=message;
const plural=(n,s)=>n+' '+s+(n===1?'':'s');
function loadData(){
 if(!dataLoad)dataLoad=fetch('/data/shop-offers.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(v=>{if(!v.stores?.length||!v.offers?.length)throw Error();return data=v;}).catch(()=>{dataLoad=null;return null;});
 return dataLoad;
}
function saveCards(){
 try{
   localStorage.setItem('basketpilot.guided.cards',JSON.stringify([...cards]));
   const previous=read('basketpilot.workspace.v2')||{};
   const current=loadWallet(previous.wallet,previous.basket?.weekly?.prefs?.cards||[]);
   previous.wallet={...current,selected:[...cards,...current.selected.filter(id=>!cardNames[id])]};
   if(previous.basket?.weekly?.prefs)previous.basket.weekly.prefs.cards=[...cards];
   localStorage.setItem('basketpilot.workspace.v2',JSON.stringify(previous));
 }catch{}
}
function activate(next,markup,nav='push'){
 step=next;document.title=mast[next]+' · BasketPilot';document.body.dataset.step=String(next+1);
 progress.setAttribute('aria-label','Step '+(next+1)+' of 4');progress.innerHTML='<span>'+(next+1)+' of 4</span><div class="progress-bars" aria-hidden="true">'+mast.map((_,i)=>'<i class="'+(i<=next?'on':'')+'"></i>').join('')+'</div>';
 stage.innerHTML=markup;window.scrollTo(0,0);const heading=stage.querySelector('h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}
 if(nav!=='none')history[nav==='replace'?'replaceState':'pushState']({session,step:next},'',location.pathname+location.search+(['','#list','#checking','#result'][next]));
}
function cardsPage(nav){
 ++run;stopCheck();
 const labels=Object.keys(cardNames).map(id=>{const full=cardCatalogue.find(c=>c.id===id)?.name||cardNames[id].join(' ');return '<label class="membership" data-card="'+id+'"><input type="checkbox" data-card-id="'+id+'" aria-label="'+escape(full)+'" '+(cards.has(id)?'checked':'')+'><span class="tick" aria-hidden="true">'+icon('check')+'</span><span class="retailer">'+escape(cardNames[id][0])+'</span><span class="program">'+escape(cardNames[id][1])+'</span></label>';}).join('');
 activate(0,'<section class="screen cards-screen">'+intro('Which loyalty cards do you have?','Choose the memberships you already use. You can also continue without a card.')+'<div class="card-grid" role="group" aria-label="Your loyalty cards">'+labels+'</div><div class="step-foot"><span id="card-count" class="count"></span>'+button('list','Continue')+'</div></section>',nav);updateCardCount();
}
function updateCardCount(){stage.querySelector('#card-count').textContent=cards.size?plural(cards.size,'card')+' selected':'No cards selected';stage.querySelector('[data-do="list"]').textContent=cards.size?'Continue with '+plural(cards.size,'card'):'Continue without cards';}
function listPage(nav){
 ++run;stopCheck();
 const tiles=order.map(id=>{const item=staples.find(x=>x.id===id);return '<label class="staple"><input type="checkbox" data-staple="'+id+'" '+(checked.has(id)?'checked':'')+'><span>'+shortNames[id]+' <small>'+escape(item?.pack||'')+'</small></span></label>';}).join('');
 activate(1,'<section class="screen list-screen">'+intro('What’s on your list?','Tick the basics or type your own. Use both if you like.')+'<div class="list-editor"><div class="list-pane"><h2>Everyday items</h2><div class="staple-grid">'+tiles+'</div></div><div class="list-pane"><div class="type-head"><h2><label for="typed-list">Write your list</label></h2>'+button('example','Use example','quiet')+'</div><textarea id="typed-list" maxlength="2200" spellcheck="false" placeholder="e.g. 2 x coffee, bread, butter">'+escape(text)+'</textarea><p class="field-note" id="entry-notes">Separate items with a comma or a new line.</p></div></div><div class="step-foot">'+button('cards','Back','back')+'<span class="count" id="list-count"></span>'+button('compare','Compare my list')+'</div></section>',nav);
 updateList();
}
function updateList(){
 const some=checked.size>0||text.trim().length>0;
 stage.querySelector('[data-do="compare"]').disabled=!some;
 stage.querySelector('[data-do="example"]').hidden=Boolean(text.trim());
 let summary=some?'Ready to compare':'Your list is empty';
 if(data&&some){const r=resolveList([...checked],text,data);summary=r.unmatched.length?plural(r.unmatched.length,'item')+' to check':plural(r.items.reduce((n,i)=>n+i.qty,0),'pack');}
 stage.querySelector('#list-count').textContent=summary;
 if(hAvailable)stage.querySelector('#entry-notes').textContent='Use commas or new lines. H checks one pack first. You can check more from the result.';
}
function traceRow(c,withSources=false){
 const cheapest=c.offers.length?Math.min(...c.offers.map(o=>o.price)):null;
 const sources=withSources&&c.offers.length?'<small class="offer-links">'+c.offers.map(o=>link(o.url,o.storeName+' at '+(o.at?.slice(11,16)||'unknown time')+' UTC')).join(' · ')+'</small>':'';
 return '<li class="trace-line"><div><strong>'+escape(c.label)+'</strong> <small>'+escape(c.offers.length?c.offers.map(o=>o.storeName+' '+price(o.price)+(o.memberApplied?' with card':'')).join(' · '):'No matching priced pack in this catalogue')+'</small>'+sources+'</div><b>'+escape(cheapest!==null?c.lowest.join(' / ')+' '+price(cheapest):'Unpriced')+'</b></li>';
}

async function compare(){
 const token=++run;const previous=step;
 activate(2,'<section class="screen check-screen">'+intro('Checking your list','Comparing published pack prices, then adding each shop’s delivery costs.')+'<p class="count" id="check-status" role="status">Opening the price catalogue…</p><div class="progress-track"><i style="width:0%"></i></div><ul class="trace-list" id="checks"></ul>'+livePanel()+'<div class="step-foot">'+button('edit','Back to my list','back')+'</div></section>',previous===3?'replace':'push');
 try{
   const feed=await loadData();if(token!==run)return;if(!feed)throw Error('The price catalogue could not load. Please try again.');
   parsed=resolveList([...checked],text,feed);if(!parsed.items.length){listPage('replace');return;}
   if(hAvailable){
     stopCheck();
     startPriceCheck(token,false);
   }
   const quote=quoteList(parsed.items,[...cards],feed,overrides);
   stage.querySelector('#checks').innerHTML=quote.checks.map(check=>traceRow(check)).join('');
   stage.querySelector('#check-status').textContent='Compared '+plural(quote.checks.length,'item')+' and delivery fees.';
   stage.querySelector('.progress-track i').style.width='100%';
   if(!document.hidden)await new Promise(resolve=>requestAnimationFrame(resolve));
   if(token!==run)return;
   result=quote;resultsPage('replace');
 }catch(e){if(token===run){stage.querySelector('#check-status').textContent=e.message||'Could not compare the basket.';}}
}
function startPriceCheck(token,remainingOnly){
 const prior=remainingOnly ? liveCheck : null;
 if(prior)appliedMessage='';
 liveControl=beginShelfCheck(parsed.items,[...cards],update=>{
   if(token!==run)return;
   liveCheck=prior ? {...update,observations:[...(prior.observations||[]),...update.observations],evidence:[prior.evidence,update.evidence].filter(Boolean).join('\n')} : update;
   displayLive();
 },{firstOnly:!remainingOnly,remainingOnly,accessConfirmed:true});
}
function applyHPrices(){
 if(step!==3||!liveCheck?.observations?.length||!parsed||appliedMessage)return;
 const updates=new Map(liveCheck.observations.map(o=>[o.source,o]));
 const previous=result.best?.total;
 let count=0;
 const matches=parsed.items.map(item=>{
   const offers={...item.offers};
   for(const [shop,offer] of Object.entries(offers)){
     const o=updates.get(offer.url);
     if(!o||!Number.isSafeInteger(o.regular)||o.regular<=0||!o.at||!Number.isFinite(Date.parse(o.at)))continue;
     if(o.member!==null&&(!Number.isSafeInteger(o.member)||o.member<=0||o.member>=o.regular))continue;
     offers[shop]={...offer,regular:o.regular,member:o.member,ends:null,at:o.at};count++;
   }
   return {...item,offers};
 });
 if(!count)return;
 result=quoteList(matches,[...cards],data,overrides);
 const current=result.best?.total;
 appliedMessage=plural(count,'retailer price')+' checked by H and applied. '+(current==null?'There is no complete basket.':previous==null?'Delivered estimate '+price(current)+'.':current===previous?'The delivered total is still '+price(current)+'.':'Delivered total changed from '+price(previous)+' to '+price(current)+'.');
 resultsPage('none');announce(appliedMessage);
}
function winningExplanation(best){
 if(!best)return '';
 const near=best.carts.map(cart=>{
   const store=data.stores.find(s=>s.id===cart.id);
   const minimum=overrides[cart.id]?.minimum??store.minimum;
   return {cart,minimum,margin:cart.subtotal-minimum};
 }).filter(row=>row.minimum>0&&row.margin>=0&&row.margin<=100).sort((a,b)=>a.margin-b.margin)[0];
 const member=result.checks.flatMap(check=>check.offers.filter(o=>o.memberApplied).map(o=>({offer:o,label:check.label})))
   .filter(({offer,label})=>best.carts.some(c=>c.id===offer.store&&c.lines.some(line=>line.label===label)))
   .sort((a,b)=>(b.offer.regular-b.offer.price)-(a.offer.regular-a.offer.price))[0];
 let detail='';
 if(near)detail+='<p>'+escape(near.cart.name+' accepts delivery from '+price(near.minimum)+'. Your groceries reach '+price(near.cart.subtotal)+(near.margin?' — '+price(near.margin)+' above the minimum.':', exactly at the minimum.'))+'</p>';
 if(member){
   const o=member.offer,card=cardCatalogue.find(c=>c.id===o.store)?.name||'Member price';
   detail+='<p>'+link(o.url,member.label)+' · '+escape(price(o.regular)+' regular, '+price(o.price)+' with '+card+' per pack.')+'</p>';
 }
 return detail?'<div class="decision-note"><strong>Why this shop wins</strong>'+detail+'</div>':'';
}
function receipt(best){
 return best.carts.map(cart=>'<section class="receipt"><div class="receipt-title"><h3>'+escape(cart.name)+'</h3><b>'+price(cart.total)+'</b></div>'+cart.lines.map(l=>'<div class="receipt-line"><div><strong>'+escape(l.label)+'</strong> <small>'+escape(l.qty+' × '+price(l.price)+' · '+l.pack+(l.memberApplied?' · member price':''))+'</small></div><b>'+price(l.amount)+'</b></div>').join('')+'<div class="receipt-line delivery"><span>Estimated delivery and fees</span><b>'+price(cart.fee)+'</b></div></section>').join('');
}
function resultsPage(nav){
 const {best,singles,checks}=result,missing=checks.filter(c=>!c.offers.length);
 const title=best?(result.limited?'Lowest delivered total found':'Cheapest delivered basket'):(missing.length?'Some items need a match':'No complete delivery available');
 const names=best?best.carts.map(c=>c.name).join(' + '):'';
 const baseline=best&&singles.filter(s=>s.total!==null&&s.total>best.total).sort((a,b)=>a.total-b.total)[0];
 const savings=baseline?'Save '+price(baseline.total-best.total)+' versus buying everything at '+baseline.name+'.':'';
 const summary=best?'<div class="summary"><div><h2>'+escape(names)+'</h2><span class="price">'+price(best.total)+'</span><p>'+price(best.goods)+' groceries + '+price(best.delivery)+' estimated delivery and fees.</p>'+(savings?'<p class="saved">'+escape(savings)+'</p>':'')+'</div>'+button('buy','Review & buy')+'</div>':'<div class="summary"><div><h2>'+escape(missing.length?'No full-basket total yet':'No shop combination meets the delivery rules')+'</h2><p>'+escape(missing.length?'Check these items: '+missing.map(c=>c.label).join(', ')+'. No partial basket is counted as complete.':'Try a different pack or edit the delivery assumptions below.')+'</p></div>'+button('edit','Edit my list')+'</div>';
 const compareRows=singles.map(s=>'<div class="compare-row"><span>'+escape(s.name)+' only</span><b>'+escape(s.total!==null?price(s.total):(s.reason?.startsWith('Below')?'Below order minimum':'Missing items'))+'</b></div>').join('');
 activate(3,'<section class="screen result-screen">'+intro(title,'Tesco, Sainsbury’s and Asda · Published prices from '+data.date+'. Final delivery depends on your slot.')+summary+winningExplanation(best)+livePanel()+'<div class="result-grid"><div>'+(best?'<h2>Your items</h2>'+receipt(best):'')+'</div><div class="comparison"><h2>One-shop comparison</h2>'+compareRows+'<details><summary>Delivery assumptions</summary>'+data.stores.map(s=>'<p><strong>'+escape(s.name)+'</strong> '+escape(overrides[s.id]?'Using your entered fees.':s.feeNote)+' '+link(s.url,'Retailer terms')+'</p>').join('')+button('fees','Edit delivery costs','quiet')+'</details></div></div><details class="details check-details"><summary>See the item-by-item price checks</summary><ul class="trace-list">'+checks.map(check=>traceRow(check,true)).join('')+'</ul><p class="field-note">'+escape(plural(result.tested,'allocation')+' evaluated. Shelf prices are per pack. Each shop adds its own delivery charge.')+'</p></details><details class="details"><summary>Prices and sources</summary><p>Selected product listings from '+link(data.publisherUrl,'Yappman Data')+' · '+link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')+'. Product links and exact pack names appear in the buying list.</p><p>'+escape(hAvailable?'H browser checks are enabled for this shop.':'H live checks need a connected free account. The displayed comparison uses the dated catalogue.')+'</p><a href="/workbench.html#prices">Detailed retailer and practice browser checks</a></details><div class="step-foot">'+(best?button('edit','Edit my list','back'):'')+button('cards','Change memberships','quiet')+'</div></section>',nav);displayLive();
}
function openDialog(title,body){
 const d=document.createElement('dialog');d.className='shop-dialog';d.setAttribute('aria-labelledby','shop-title');
 d.innerHTML='<div class="dialog-title"><h2 id="shop-title">'+escape(title)+'</h2>'+button('dismiss','Close','quiet')+'</div>'+body;
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d;
}
function buy(){
 if(!result?.best)return;
 const carts=result.best.carts;
 openDialog('Your buying list','<p>Open the product links, add the quantities shown and check out with each retailer.</p>'+carts.map(c=>'<section class="receipt"><div class="receipt-title"><h3>'+escape(c.name)+'</h3><b>'+price(c.total)+'</b></div>'+c.lines.map(l=>'<div class="receipt-line"><div>'+link(l.url,l.name)+' <small>'+escape(l.qty+' × '+price(l.price)+(l.memberApplied?' · member ticket':''))+'</small></div><b>'+price(l.amount)+'</b></div>').join('')+'</section>').join('')+(carts.some(c=>c.id==='tesco'||c.id==='sainsburys')?button('agent','Check this basket with H','quiet'):''));
}
function fees(){
 const fields=[['fee','Delivery'],['minimum','Minimum spend'],['threshold','Small-order threshold'],['surcharge','Small-order fee']];
 const d=openDialog('Your delivery costs','<p>Enter amounts shown for your chosen slots in pounds. BasketPilot will compare the list again.</p><form id="fees-form">'+data.stores.map(s=>'<fieldset><legend>'+escape(s.name)+'</legend>'+fields.map(([key,label])=>'<label>'+label+' (£)<input type="number" min="0" max="1000" step="0.01" required data-shop="'+s.id+'" data-fee="'+key+'" value="'+((overrides[s.id]?.[key]??s[key])/100).toFixed(2)+'"></label>').join('')+'</fieldset>').join('')+'<button class="primary">Recalculate</button></form>');
 d.querySelector('form').onsubmit=e=>{e.preventDefault();const next={};for(const input of d.querySelectorAll('input'))(next[input.dataset.shop]??={})[input.dataset.fee]=Math.round(input.valueAsNumber*100);overrides=next;d.close();compare();};
}
document.addEventListener('change',e=>{
 if(e.target.matches('[data-card-id]')){const id=e.target.dataset.cardId;e.target.checked?cards.add(id):cards.delete(id);updateCardCount();}
 if(e.target.matches('[data-staple]')){const id=e.target.dataset.staple;e.target.checked?checked.add(id):checked.delete(id);updateList();}
});
document.addEventListener('input',e=>{if(e.target.id==='typed-list'){text=e.target.value;updateList();}});
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-do]');if(!target)return;
 switch(target.dataset.do){
 case 'list':saveCards();listPage('push');break;
 case 'cards':cardsPage('push');break;
 case 'edit':listPage('push');break;
 case 'compare':compare();break;
 case 'example':text='6 x coffee';for(const id of ['bread','milk']){checked.add(id);stage.querySelector('[data-staple="'+id+'"]').checked=true;}stage.querySelector('textarea').value=text;updateList();stage.querySelector('textarea').focus({preventScroll:true});announce('Example list added.');break;
 case 'more-h':if(step===3&&liveCheck?.remaining&&!['starting','running'].includes(liveCheck.phase))startPriceCheck(run,true);break;
 case 'apply-h':applyHPrices();break;
 case 'buy':buy();break;
 case 'dismiss':target.closest('dialog')?.close();break;
 case 'fees':fees();break;
 case 'agent':target.closest('dialog')?.close();openHCheck(result.best.carts,[...cards]);break;
 }
});
window.addEventListener('popstate',e=>{
 const n=e.state?.session===session?e.state.step:0;
 if(n===3&&result)resultsPage('none');else if(n===1||n===2)listPage('none');else cardsPage('none');
});
cardsPage('replace');
loadData().then(()=>{if(step===1)updateList();});

getHAvailability().then(available=>{hAvailable=available;if(step===1)updateList();}).catch(()=>{});

window.addEventListener('basketpilot:h-connected',()=>{getHAvailability().then(available=>{hAvailable=available;if(step===1)updateList();});});
if(new URL(location.href).searchParams.get('connect')==='h')openHConnection();
