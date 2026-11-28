import {solve} from './planning.mjs';

export const observationsUrl='https://api.apify.com/v2/datasets/ynAT9NPps2EdjMOJa/items?desc=1&limit=425';
export const publisher='https://data.yappman.com/using-the-data-in-your-app/';
export const realShops=[{id:'tesco',name:'Tesco',card:'Tesco Clubcard',domain:'tesco.com'},{id:'sainsburys',name:'Sainsbury’s',card:'Sainsbury’s Nectar',domain:'sainsburys.co.uk'}];
const pence=n=>typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=2000?Math.round(n*100):null;
function calendarDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function validBarcode(value){
  if(!/^(?:\d{8}|\d{12,14})$/.test(value))return false;
  let sum=0;
  for(let i=value.length-2,odd=true;i>=0;i--,odd=!odd)sum+=Number(value[i])*(odd?3:1);
  return (10-sum%10)%10===Number(value.at(-1));
}
export function snapshotOf(rows){
  if(!Array.isArray(rows))throw Error('The publisher returned an unreadable price file.');
  const dates=rows.filter(r=>realShops.some(s=>s.id===r?.retailer)&&typeof r.scrapedAt==='string'&&calendarDate(r.scrapedAt.slice(0,10))&&r.scrapedAt.includes('T')&&Number.isFinite(Date.parse(r.scrapedAt))).map(r=>r.scrapedAt.slice(0,10));
  const date=dates.sort().at(-1);
  const seen=new Set(),offers=[];
  for(const r of rows){
    const shop=realShops.find(s=>s.id===r?.retailer);
    if(!shop||!date||r.scrapedAt?.slice(0,10)!==date||typeof r.name!=='string'||!r.name.trim()||!r.retailerProductId)continue;
    const id=shop.id+'-'+r.retailerProductId,regular=pence(r.price);
    if(seen.has(id)||regular===null)continue;
    let url;
    try{url=new URL(r.url)}catch{continue}
    if(url.protocol!=='https:'||!(url.hostname===shop.domain||url.hostname==='www.'+shop.domain))continue;
    seen.add(id);
    offers.push({id,store:shop.id,product:String(r.retailerProductId),name:r.name.trim(),barcodes:(Array.isArray(r.ean)?r.ean:[]).map(String).filter(validBarcode),regular,member:pence(r.loyaltyPrice),ends:typeof r.promotionEndsAt==='string'?r.promotionEndsAt.slice(0,10):null,available:r.inStock===true,url:url.href,at:r.scrapedAt,pack:r.packSize||''});
  }
  if(realShops.some(s=>!offers.some(o=>o.store===s.id)))throw Error('The latest release is missing one of the two retailers.');
  return {date,offers};
}
export function reference(offer){return {id:offer.id,name:offer.name,barcodes:offer.barcodes,pack:offer.pack,qty:1};}
export const breakfastIds=['tesco-256174499','tesco-311262415','tesco-254853004'];
export function breakfast(snapshot){return breakfastIds.map(id=>snapshot.offers.find(r=>r.id===id)).filter(Boolean).map(reference);}
function packKey(pack){
  const text=String(pack||'').toLowerCase().replace(/\s+/g,'');
  const weight=text.match(/^(\d+(?:\.\d+)?)(kg|g|ml|l|ltr|litres?)$/);
  if(!weight)return text;
  const [,amount,unit]=weight;
  if(unit==='kg'||unit==='g')return Math.round(Number(amount)*(unit==='kg'?1000:1))+'g';
  return Math.round(Number(amount)*(unit==='ml'?1:1000))+'ml';
}
export function matchingOffers(item,offers){
  const wanted=packKey(item.pack);
  const packOk=offer=>!wanted||!packKey(offer.pack)||packKey(offer.pack)===wanted;
  const linked=offer=>offer.barcodes.some(b=>item.barcodes.includes(b));
  return realShops.map(shop=>{
    const own=offers.find(o=>o.store===shop.id&&o.id===item.id);
    if(own&&packOk(own)){
      if(linked(own))return own;
      if((!own.barcodes.length||!item.barcodes.length)&&own.name===item.name&&packKey(own.pack)===wanted)return own;
    }
    const matches=offers.filter(o=>o.store===shop.id&&linked(o)&&packOk(o));
    return matches.length===1?matches[0]:null;
  });
}
export function memberPrice(o,day){
  if(!o||o.member==null||o.member>=o.regular)return null;
  return (o.ends?calendarDate(o.ends)&&o.ends>=day:o.at.slice(0,10)===day)?o.member:null;
}
export function realQuote(snapshot,items,cards,slots=null,day=new Date().toISOString().slice(0,10)){
  const matches=items.map(item=>matchingOffers(item,snapshot.offers));
  const stores=realShops.map((shop,k)=>{
    const slot=slots?.[shop.id];
    const offers={};
    items.forEach((item,i)=>{
      const row=matches[i][k];
      if(row?.available)offers[item.id]={price:row.regular,member:memberPrice(row,day),pack:1};
    });
    return {...shop,offers,standardFee:slot?.fee??0,flexFee:slot?.fee??0,minimumSpend:slot?.minimum??0,lowSpendThreshold:slot?.threshold??0,lowSpendFee:slot?.surcharge??0,passThreshold:0};
  });
  const scenario={catalog:items.map(v=>[v.id,v.name,v.pack||'1 listed pack','bag']),stores,defaults:{cards,passes:[],maxStores:2,flex:false,threshold:0}};
  const list=Object.fromEntries(items.map(i=>[i.id,i.qty]));
  const report=solve(scenario,list,scenario.defaults);
  return {scenario,report,matches};
}
