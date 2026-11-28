import {money} from './planning.mjs';
export function showPractice(offer,hasCard){
 if(!offer)return;
 const dialog=document.createElement('dialog');dialog.className='practice-dialog';dialog.setAttribute('aria-labelledby','practice-title');
 dialog.innerHTML='<div class="dialog-head"><h2 id="practice-title">Practice browser run</h2><button type="button" class="close" aria-label="Close practice">×</button></div><div class="dialogbody"><p class="meta">Watch the browser use a practice shop with the observed Tesco prices. It checks the final basket before handing it back.</p><iframe title="Interactive practice shop" src="/practice.html"></iframe><label class="practicedrift"><input type="checkbox"> Test a £1 price rise at checkout</label><button type="button" class="primary" data-run disabled>Run browser check</button><ol class="practice-log" aria-live="polite"></ol></div>';
 document.body.append(dialog);dialog.showModal();
 const close=dialog.querySelector('.close'),run=dialog.querySelector('[data-run]'),log=dialog.querySelector('ol'),frame=dialog.querySelector('iframe'),drift=dialog.querySelector('input');
 close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 const api=()=>frame.contentWindow.basketPilotPractice;
 const setup=()=>api().setProduct(offer,drift.checked?100:0);
 frame.addEventListener('load',()=>{if(api()){setup();run.disabled=false;}},{once:true});
 const addLog=text=>{const line=document.createElement('li');line.textContent=text;log.append(line);};
 const pause=async()=>{await new Promise(resolve=>setTimeout(resolve,260));if(!dialog.open)throw Error('Run closed.');};
 run.onclick=async()=>{
   run.disabled=true;drift.disabled=true;log.replaceChildren();
   try{
     setup();addLog('Opened '+offer.name+'.');await pause();
     const selected=api().applyCard(hasCard);
     const expected=selected&&offer.member!=null?Math.min(offer.regular,offer.member):offer.regular;
     addLog((selected?'Selected Clubcard. ':'Used the regular ticket. ')+'Expected '+money(expected)+'.');await pause();
     api().add();addLog('Clicked the exact product’s add-one control.');await pause();
     const receipt=api().openBasket(expected,selected&&offer.member!=null&&offer.member<offer.regular);addLog('Opened the basket and read '+receipt.quantity+' pack at '+money(receipt.totalPence)+'.');
     if(!receipt.verified){addLog('Stopped. The checkout differs from the quote. No order placed.');log.className='practice-log changed';}
     else {addLog('Verified the exact pack, quantity and price ticket. Ready for shopper review.');log.className='practice-log verified';}
   }catch(e){if(dialog.open)addLog(e.message);}
   finally{run.disabled=false;drift.disabled=false;}
 };
}
