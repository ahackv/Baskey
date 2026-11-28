import {readCartLine} from './cart-review.mjs';
import {addOnePack} from './browser-actions.mjs';
const $=id=>document.getElementById(id),money=p=>'£'+(p/100).toFixed(2);
let product,quantity=0,change=0;
function receipt(){
 const unit=($('card').checked&&product.member!=null?product.member:product.regular)+change;
 const row=$('receipt');
 row.querySelector('[data-product-name]').textContent=product.name;
 row.querySelector('[data-line-quantity]').textContent=String(quantity);
 row.querySelector('[data-line-total]').textContent=money(unit*quantity);
 row.querySelector('[data-loyalty-label]').textContent=$('card').checked&&product.member!=null?'Clubcard price applied':'';
}
$('add').addEventListener('click',()=>{quantity++;$('status').textContent=product.name+' added to your basket.';receipt();});
$('cart').addEventListener('click',()=>{$('basket').hidden=false;receipt();});
$('card').addEventListener('change',receipt);
export function setProduct(offer,priceChange){
 product=offer;quantity=0;change=priceChange; $('card').checked=false;$('basket').hidden=true;$('status').textContent='';
 $('product').textContent=offer.name;$('tickets').textContent='Regular '+money(offer.regular)+(offer.member!=null?' · Clubcard '+money(offer.member):'');
 $('add').setAttribute('aria-label','add 1 '+offer.name);receipt();
}
export function applyCard(selected){if($('card').checked!==selected)$('card').click();return $('card').checked;}
export function add(){return addOnePack(product,product.name);}
export function openBasket(unitPence,member){$('cart').click();return readCartLine(product,{quantity:1,unitPence,member},true);}
window.basketPilotPractice={setProduct,applyCard,add,openBasket};
