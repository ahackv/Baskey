export const retailers = [
  { id: 'tesco', name: 'Tesco', card: 'Clubcard', join: 'https://www.tesco.com/account/register/en-GB' },
  { id: 'sainsburys', name: 'Sainsbury’s', card: 'Nectar', join: 'https://www.nectar.com/' },
  { id: 'coop', name: 'Co-op', card: 'Co-op Membership', join: 'https://www.coop.co.uk/membership' }
];
export const products = [
  ['eggs', 'Free-range eggs', '6 eggs'], ['milk', 'Semi-skimmed milk', '2 litres'],
  ['pasta', 'Penne pasta', '1 kg'], ['bread', 'Wholemeal bread', '1 loaf'],
  ['tomatoes', 'Chopped tomatoes', '400 g tin'], ['coffee', 'Atlas ground coffee', '250 g'],
  ['rice','Long-grain rice','1 kg'], ['butter','Salted butter','250 g'],
  ['oats','Porridge oats','1 kg'], ['beans','Baked beans','400 g tin']
];
export const money = value => new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(value/100);
const validPence = n => Number.isSafeInteger(n) && n >= 0 && n <= 100000;
export function validateFeed(raw) {
  if (!raw || raw.version !== 1 || raw.currency !== 'GBP' || !Array.isArray(raw.stores) || raw.stores.length !== 3) throw Error('Use the example format with GBP and all three shops.');
  if (typeof raw.asOf !== 'string' || !Number.isFinite(Date.parse(raw.asOf))) throw Error('Include a valid asOf timestamp.');
  const clean={version:1,currency:'GBP',asOf:raw.asOf,stores:[]};
  for (const r of retailers) {
    const s=raw.stores.find(v=>v?.id===r.id);
    if(!s || !s.offers || typeof s.offers!=='object' || !['standardFee','flexFee','minimumSpend','passThreshold'].every(k=>validPence(s[k]))) throw Error('Check the delivery fields for '+r.name+'. Use whole pence.');
    let offers={};
    for(const [id] of products) {
      const o=s.offers[id];
      if(o==null) continue;
      if(!validPence(o.price) || (o.member!=null && !validPence(o.member)) || (o.pack!=null && (!Number.isInteger(o.pack)||o.pack<1||o.pack>99))) throw Error('Check the offer for '+id+' at '+r.name+'.');
      offers[id]={price:o.price,member:o.member??null,pack:o.pack??1};
    }
    clean.stores.push({id:r.id,standardFee:s.standardFee,flexFee:s.flexFee,minimumSpend:s.minimumSpend,passThreshold:s.passThreshold,offers});
  }
  return clean;
}
export function compare(feed,list,settings) {
  const lines=products.filter(([id])=>list[id]>0).map(([id,name,unit])=>({id,name,unit,quantity:list[id]}));
  if(!lines.length)return {best:null,singles:[null,null,null],lines};
  const options=lines.map(l=>feed.stores.map((s,k)=>{
    const offer=s.offers[l.id];if(!offer)return null;
    const price=settings.cards.includes(s.id)&&offer.member!==null?Math.min(offer.price,offer.member):offer.price;
    const packs=Math.ceil(l.quantity/offer.pack);
    return {store:k,amount:price*packs,packs,pack:offer.pack};
  }));
  const sums=[0,0,0], counts=[0,0,0], choices=[], singles=[null,null,null];
  let best=null;
  function visit(i,used){
    if(i<lines.length) {
      options[i].forEach((o,k)=>{
        if(!o)return;
        const next=used+(counts[k]===0?1:0);if(next>settings.maxStores)return;
        choices[i]=o;counts[k]++;sums[k]+=o.amount;visit(i+1,next);sums[k]-=o.amount;counts[k]--;
      });return;
    }
    const fees=feed.stores.map((s,k)=>counts[k] ? (settings.passes.includes(s.id)&&sums[k]>=s.passThreshold ? 0 : settings.flex ? Math.min(s.flexFee,s.standardFee) : s.standardFee):0);
    if(feed.stores.some((s,k)=>counts[k] && sums[k]<s.minimumSpend))return;
    const total=sums.reduce((a,b)=>a+b,0)+fees.reduce((a,b)=>a+b,0);
    const winner=!best||total<best.total||(total===best.total&&used<best.used);
    if(!winner&&used!==1)return;
    const plan={total,used,fees,subtotals:[...sums],counts:[...counts],choices:[...choices]};
    if(used===1)singles[counts.findIndex(v=>v>0)]=plan;
    if(winner)best=plan;
  }
  visit(0,0);
  return {best,singles,lines};
}
