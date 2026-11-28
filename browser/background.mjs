import {addOnePack,readDraftStatus} from './browser-actions.mjs';
import {findBasketHref,readCartLine} from './cart-review.mjs';
import {readRetailPage} from './retailer.mjs';
const origin='https://basketpilot.andrew-volovich.chatgpt.site';
function allowed(o){
 if(!o||typeof o.name!=='string'||o.name.length>220||!/^\d{1,16}$/.test(o.product)||o.id!==o.store+'-'+o.product||!Array.isArray(o.barcodes))return false;
 try{
   const u=new URL(o.url);
   if(u.username||u.password||u.search||u.hash)return false;
   if(o.store==='tesco')return u.origin==='https://www.tesco.com'&&u.pathname==='/shop/en-GB/products/'+o.product;
   return o.store==='sainsburys'&&u.origin==='https://www.sainsburys.co.uk'&&/^\/groceries\/product\/[a-z0-9-]+\/?$/.test(u.pathname);
 }catch{return false;}
}
function waitForLoad(id){
 return new Promise((resolve,reject)=>{
   const done=()=>{clearTimeout(timer);chrome.tabs.onUpdated.removeListener(update);chrome.tabs.onRemoved.removeListener(removed);};
   const update=(current,change)=>{if(current===id&&change.status==='complete'){done();resolve();}};
   const removed=current=>{if(current===id){done();reject(Error('The product tab was closed.'));}};
   const timer=setTimeout(()=>{done();reject(Error('The shop tab took too long to load.'));},23000);
   chrome.tabs.onUpdated.addListener(update);chrome.tabs.onRemoved.addListener(removed);
   chrome.tabs.get(id).then(t=>{if(t.status==='complete'){done();resolve();}}).catch(()=>removed(id));
 });
}
async function reviewBasket(tabId,offer,result){
 const expected=offer.cartExpected;
 if(expected?.quantity!==1||typeof expected.member!=='boolean'||!Number.isSafeInteger(expected.unitPence)||expected.unitPence!==(expected.member?result.member:result.regular))throw Error('The price ticket changed. Check this pack again.');
 const [link]=await chrome.scripting.executeScript({target:{tabId},func:findBasketHref,args:[offer]});
 if(!link?.result)throw Error('No clear basket link on this product page. The shop tab is open for you to check.');
 await chrome.tabs.update(tabId,{url:link.result});
 await waitForLoad(tabId);
 const [page]=await chrome.scripting.executeScript({target:{tabId},func:()=>location.href});
 if(new URL(page.result).origin!==new URL(link.result).origin||new URL(page.result).pathname.replace(/\/$/,'')!==new URL(link.result).pathname.replace(/\/$/,''))throw Error('The shop opened a different page. Sign-in or shopper review may be needed.');
 let last='The basket did not expose a readable line for this exact pack.';
 for(let attempt=0;attempt<4;attempt++){
   const [line]=await chrome.scripting.executeScript({target:{tabId},func:readCartLine,args:[offer,expected,false]});
   if(line?.result&&Number.isSafeInteger(line.result.totalPence)&&Number.isInteger(line.result.quantity))return {cart:line.result};
   if(typeof line?.error?.message==='string')last=line.error.message;
   await new Promise(resolve=>setTimeout(resolve,450));
 }
 throw Error(last);
}
async function run(offer,action='read'){
 const draft=action==='draft',review=action==='review';
 if(!allowed(offer))throw Error('Choose a supported product on BasketPilot.');
 const tab=await chrome.tabs.create({url:offer.url,active:draft||review});
 try{
   await waitForLoad(tab.id);
   const [read]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>{
     const title=document.querySelector('h1');
     if(!title)throw Error('The product page is not available. Open the shop to check.');
     title.scrollIntoView({block:'start'});
     const html=document.documentElement.outerHTML;
     if(html.length>5500000)throw Error('This retailer page is too large to check.');
     return {url:location.href,html,title:title.innerText};
   }});
   if(new URL(read.result.url).origin!==new URL(offer.url).origin)throw Error('The retailer redirected to another site.');
   const result=readRetailPage(read.result.html,offer);
   if(review)return await reviewBasket(tab.id,offer,result);
   if(draft){
     if(!result.available||result.regular!==offer.regular||result.member!==offer.member)throw Error('Stock or price changed. Review the product before adding it.');
     await chrome.scripting.executeScript({target:{tabId:tab.id},func:addOnePack,args:[offer,result.name]});
     for(let attempt=0;attempt<5;attempt++){
       await new Promise(resolve=>setTimeout(resolve,850));
       try{const [state]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readDraftStatus,args:[result.name]});if(state.result)return {result,status:state.result};}catch{/* A shop navigation may be in progress. */}
     }
     return {result,status:'The add button was clicked once. Check the open retailer tab to confirm the basket.'};
   }
   return {result,steps:['Opened the retailer in Chrome','Located the product heading','Matched the retailer product ID and pack','Read the shelf and membership prices']};
 }finally{if(!draft&&!review)await chrome.tabs.remove(tab.id).catch(()=>{});}
}
let pending=false;
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 if(sender.id!==chrome.runtime.id||new URL(sender.url).origin!==origin||!['read','draft','review'].includes(message?.action))return false;
 if(pending){respond({error:'A product tab is already being checked.'});return false;}
 pending=true;run(message.offer,message.action).then(respond).catch(e=>respond({error:e.message})).finally(()=>{pending=false;});
 return true;
});
