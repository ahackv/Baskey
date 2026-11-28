import {memberPrice, validBarcode} from './observations.mjs';
import {solve, verify} from './planning.mjs';

// Each substitution group is reviewed for variety, product type and pack size.
// The pack and the actual retailer title are returned with every comparison.
const groups = [
  ['bread','Hovis soft white bread','800 g, medium sliced','256174499 3067161 -','bread|white bread|sliced white bread|white sliced bread|hovis|hovis bread|hovis white bread|hovis 800g|hovis soft white 800g|hovis medium white|loaf of bread|white loaf'],
  ['milk','Semi-skimmed milk','4 pints','254656543 357937 -','milk|semi skimmed milk|semi skimmed milk 4 pints|milk 4 pints|4 pints milk|4 pints of milk'],
  ['eggs','Large free-range eggs','6 eggs','- 6334094 166779','eggs|egg|free range eggs|large eggs|large free range eggs|6 eggs|6 large eggs|6 free range eggs|half a dozen eggs'],
  ['pasta','Fusilli pasta','1 kg','254878499 1226270 -','pasta|fusilli|fusilli pasta|pasta 1kg'],
  ['rice','Basmati rice','1 kg','254877477 344890 -','rice|basmati|basmati rice|rice 1kg'],
  ['butter','Salted butter','250 g','290920510 1304 3580294','butter|salted butter|british salted butter 250g|block butter|salted block butter|butter 250g'],
  ['cheese','Mature cheddar','400 g','302676607 7178868 -','cheese|cheddar|cheddar cheese|mature cheese|mature cheddar cheese|cheese 400g'],
  ['bananas','Bananas','5 bananas','266419328 7430790 -','bananas|banana|5 bananas|5 pack bananas'],
  ['coffee','Nescafé Azera Americano','90 g, instant coffee','311262415 7620344 -','coffee|instant coffee|azera|nescafe azera|azera americano|nescafe azera americano instant coffee|azera 90g|coffee 90g'],
  ['cereal','Weetabix Original','48 biscuits','254853004 2060835 -','cereal|weetabix|weetabix 48|weetabix 48 pack|weetabix original cereal|weetabix cereal|wheat biscuits 48'],
  ['onions','Brown onions','1 kg','255736044 2448 2110666','onions|brown onions|onion|onions 1kg'],
  ['potatoes','Maris Piper potatoes','2 kg','302290700 1308228 9100620','potatoes|maris piper|potato|potatoes 2kg'],
  ['chicken','Chicken breast fillets','1 kg','323658459 7870766 4778498','chicken|chicken breast|chicken breasts|chicken breast fillets|british chicken breast fillets|chicken 1kg'],
  ['olive-oil','Extra virgin olive oil','1 litre','254516076 415668 6722813','extra virgin olive oil|extra virgin olive oil 1l|evoo'],
  ['sugar','Granulated sugar','1 kg','252528422 7713272 -','sugar|white sugar|granulated sugar|sugar 1kg'],
  ['tomatoes','Baby plum tomatoes','300 g','314119392 - 9041479','tomato|tomatoes|baby plum tomatoes|tomatoes 300g'],
  ['apples','Royal Gala apples','6 apples','- 323628 5648295','apples|apple|gala apples|royal gala apples|6 apples'],
  ['unsalted-butter','Unsalted butter','250 g','290921181 1117011 3580296','unsalted butter|british unsalted butter 250g|unsalted butter 250g'],
  ['large-eggs-12','Large free-range eggs','12 eggs','- 6468897 166781','12 eggs|a dozen eggs|dozen eggs|12 large eggs|12 free range eggs|12 large free range eggs|dozen large eggs'],
  ['medium-eggs-12','Medium free-range eggs','12 eggs','- 6468901 1058519','medium eggs|12 medium eggs|medium free range eggs|12 medium free range eggs'],
  ['rigatoni','Rigatoni pasta','500 g','277016811 416764 -','rigatoni|rigatoni pasta|rigatoni 500g|pasta 500g'],
  ['penne','Penne pasta','500 g','297844111 - -','penne|penne pasta|penne 500g'],
  ['fusilli-500','Fusilli pasta','500 g','- - 21759','fusilli 500g|fusilli pasta 500g'],
  ['spaghetti','Spaghetti','500 g','- - 12943','spaghetti|spaghetti 500g'],
  ['gold-coffee','Gold instant coffee','200 g','257705936 1398410 -','gold instant coffee|instant coffee 200g|coffee 200g'],
  ['orange-juice','Smooth orange juice','1 litre','300473499 1192926 -','juice|orange juice|smooth orange juice|orange juice 1l'],
  ['whole-milk','Whole milk','4 pints','254656399 - -','whole milk|full fat milk|whole milk 4 pints'],
  ['semi-milk-2','Semi-skimmed milk','2 pints','- - 538241','2 pints of milk|milk 2 pints|semi skimmed milk 2 pints'],
  ['whole-milk-2','Whole milk','2 pints','- - 538239','2 pints of whole milk|whole milk 2 pints'],
  ['skim-milk-2','Skimmed milk','2 pints','- - 538240','skimmed milk|skim milk|skimmed milk 2 pints'],
  ['bananas-6','Bananas','6 bananas','285157326 - 9084493','6 bananas|6 pack bananas'],
  ['onions-3','Brown onions','3 onions','281426090 131544 5737702','3 onions|3 brown onions'],
  ['plain-oil','Olive oil','1 litre','254918424 - 6722819','olive oil|olive oil 1l'],
  ['napolina','Napolina extra virgin olive oil','1 litre','255592838 - -','napolina olive oil|napolina extra virgin olive oil|napolina extra virgin olive oil 1l'],
  ['beans','Baked beans in tomato sauce','400 g','- 1002553 -','beans|baked beans|baked beans 400g'],
];
const shopIds=['tesco','sainsburys','asda'];
const catalog = groups.map(([id,label,pack,products,aliases])=>({
  id,label,pack,aliases:aliases.split('|'),products:products.split(' ').map((sku,i)=>shopIds[i]+'-'+sku)
}));
export const staples = catalog.slice(0,17).map(({id,label,pack})=>({id,label,pack}));

function normal(value){
  return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[’']/g,'').replace(/(\d)\s*(?:litres?|liters?|ltrs?)\b/g,'$1l')
    .replace(/(\d)\s*(?:kilograms?|kilos?)\b/g,'$1kg').replace(/(\d)\s*grams?\b/g,'$1g')
    .replace(/(\d)\s+(?=kg\b|g\b|ml\b|l\b)/g,'$1').replace(/(\d(?:kg|g|ml|l))\s+of\s+/g,'$1 ')
    .replace(/[^a-z0-9.]+/g,' ').trim();
}
function wordKey(text){return normal(text).split(' ').filter(Boolean).sort().join(' ');}
const aliasMap = new Map();
for(const g of catalog)for(const alias of [g.id,g.label,...g.aliases]){
  const key=wordKey(alias);
  if(!aliasMap.has(key))aliasMap.set(key,g);
}
function offerMap(rows){return Object.fromEntries(rows.map(o=>[o.store,o]));}
function fromGroup(group,data){
  const selected=data.offers.filter(o=>group.products.includes(o.id));
  return {id:group.id,label:group.label,pack:group.pack,offers:offerMap(selected)};
}
function exactProduct(text,data){
  const search=wordKey(text),words=search.split(' ');
  if(!search)return null;
  const byCode=validBarcode(text);
  const candidates=data.offers.filter(o=>{
    if(byCode)return o.barcodes.includes(text);
    const title=wordKey(o.name),tokens=wordKey(o.name+' '+o.brand+' '+o.pack).split(' ');
    return title===search||words.every(w=>tokens.includes(w));
  });
  if(!candidates.length)return null;
  let seed=candidates[0];
  if(!byCode){
    const exact=candidates.filter(o=>wordKey(o.name)===search||wordKey(o.brand+' '+o.name)===search);
    if(exact.length)seed=exact[0];
    const compared=exact.length?exact:candidates;
    if(compared.some(o=>o.id!==seed.id&&!o.barcodes.some(b=>validBarcode(b)&&seed.barcodes.includes(b))))return null;
  }
  const matches=data.offers.filter(o=>o.id===seed.id||o.barcodes.some(b=>validBarcode(b)&&seed.barcodes.includes(b)));
  const safe=matches.filter(o=>matches.filter(v=>v.store===o.store).length===1);
  const identical=catalog.find(g=>{
    const curated=data.offers.filter(o=>g.products.includes(o.id));
    return curated.length===safe.length&&curated.every(o=>safe.some(s=>s.id===o.id));
  });
  if(identical)return fromGroup(identical,data);
  return {id:'exact-'+(seed.barcodes.find(validBarcode)||seed.id),label:seed.name,pack:seed.pack||'1 listed pack',offers:offerMap(safe)};
}
function identify(text,data){
  const g=aliasMap.get(wordKey(text));
  return g?fromGroup(g,data):exactProduct(text,data);
}
function parseRequest(line,data){
  const clean=line.trim().replace(/^[•*-]\s+/,'');
  // Retailer titles may contain their own count (e.g. “Free Range Eggs Medium x12”).
  if(data.offers.some(o=>wordKey(o.name)===wordKey(clean))){
    const exact=identify(clean,data);
    if(exact)return {...exact,qty:1};
  }
  let name=clean,qty=1;
  const prefixMultiplier=clean.match(/^(\d+)\s*(?:[x×]\s*|(?:packs?|packets?|jars?|bottles?|loaves|boxes?|cans?|cartons?)\s+(?:of\s+)?)(.+)$/i);
  const suffixMultiplier=clean.match(/^(.+?)\s*[x×]\s*(\d+)$/i);
  if(prefixMultiplier){qty=Number(prefixMultiplier[1]);name=prefixMultiplier[2];}
  else if(suffixMultiplier){qty=Number(suffixMultiplier[2]);name=suffixMultiplier[1];}
  else {
    const prefix=clean.match(/^(\d+)\s+(.+)$/);
    // A count or dimension inside a pack description belongs to the product itself.
    if(prefix&&!/^(?:pints?|kg|g|l|ml|eggs?|bananas?|apples?|onions?|large eggs|medium eggs|free.range eggs)\b/i.test(prefix[2])){
      qty=Number(prefix[1]);name=prefix[2];
    }
  }
  if(!Number.isSafeInteger(qty)||qty<1||qty>99)return null;
  const counted=normal(name).match(/^(\d+) (eggs?|bananas?|apples?|onions?)$/);
  if(counted&&!aliasMap.has(wordKey(name)))return null;
  const item=identify(name,data);
  return item?{...item,qty}:null;
}
export function resolveList(checkedIds,typed,offersData){
  const items=[],unmatched=[];
  function add(request,raw){
    const existing=request&&items.find(i=>i.id===request.id);
    if(!request||(existing&&existing.qty+request.qty>99)||(!existing&&items.length>=24)){
      unmatched.push(raw);return;
    }
    if(existing)existing.qty+=request.qty;
    else items.push(request);
  }
  for(const id of new Set(checkedIds||[])){
    const g=catalog.find(g=>g.id===id);
    add(g?{...fromGroup(g,offersData),qty:1}:null,String(id));
  }
  const text=String(typed||'').trim();
  // Split list commas but retain punctuation inside a retailer title, even in a mixed list.
  const commaTitles=offersData.offers.filter(o=>o.name.includes(',')).map(o=>normal(o.name));
  for(const row of text.split(/\r?\n|;/)){
    const pieces=row.split(',').map(s=>s.trim()).filter(Boolean);
    for(let i=0;i<pieces.length;i++){
      let part=pieces[i];
      for(let j=Math.min(i+3,pieces.length-1);j>i;j--){
        const phrase=pieces.slice(i,j+1).join(', ');
        const title=normal(phrase.replace(/^\d+\s*[x×]\s*/i,'').replace(/\s+[x×]\s*\d+$/i,''));
        if(commaTitles.includes(title)){part=phrase;i=j;break;}
      }
      add(parseRequest(part,offersData),part);
    }
  }
  // An unresolved request is a genuine uncovered line, so the solver cannot return a partial bill.
  for(const [index,label] of unmatched.entries())items.push({id:'unmatched-'+index,label,pack:'',qty:1,unmatched:true,offers:{}});
  return {items,unmatched};
}

export function quoteList(items,selectedCardIds,offersData,overrides={}){
  const day=new Date().toISOString().slice(0,10);
  const cardIds=new Set(selectedCardIds||[]);
  if(cardIds.has('nectar'))cardIds.add('sainsburys');
  if(cardIds.has('clubcard'))cardIds.add('tesco');
  const terms=offersData.stores.filter(s=>shopIds.includes(s.id));
  const stores=terms.map(s=>{
    const rules={...s,...overrides?.[s.id]};
    if(!['fee','minimum','threshold','surcharge'].every(k=>Number.isSafeInteger(rules[k])&&rules[k]>=0)){
      throw Error('Delivery prices and thresholds must be non-negative whole pence.');
    }
    return {...s,offers:{},standardFee:rules.fee,flexFee:rules.fee,minimumSpend:rules.minimum,
      lowSpendThreshold:rules.threshold,lowSpendFee:rules.surcharge,passThreshold:0};
  });
  const checks=items.map(item=>{
    const offers=[];
    for(const s of stores){
      const o=item.offers[s.id];
      if(!o?.available||o.variableWeight||!Number.isSafeInteger(o.regular)||o.regular<=0)continue;
      const member=memberPrice(o,day),memberApplied=member!==null&&cardIds.has(s.id);
      const price=memberApplied?member:o.regular;
      s.offers[item.id]={price:o.regular,member,pack:1};
      offers.push({id:o.id,product:o.product,store:s.id,storeName:s.name,name:o.name,price,regular:o.regular,memberApplied,member,url:o.url,at:o.at,pack:o.pack,barcodes:o.barcodes});
    }
    const lowestPrice=Math.min(...offers.map(o=>o.price));
    return {id:item.id,label:item.label,pack:item.pack,qty:item.qty,offers,lowest:offers.filter(o=>o.price===lowestPrice).map(o=>o.storeName)};
  });
  const scenario={stores,catalog:items.map(i=>[i.id,i.label,i.pack,'bag']),defaults:{cards:[...cardIds],passes:[],threshold:0,maxStores:stores.length,flex:false}};
  const valid=items.length>0&&new Set(items.map(i=>i.id)).size===items.length&&items.every((item,i)=>Number.isSafeInteger(item.qty)&&item.qty>=1&&item.qty<=99&&checks[i].offers.length);
  const list=Object.fromEntries(items.map(i=>[i.id,i.qty]));
  const report=valid?solve(scenario,list,scenario.defaults):null;
  const verified=report&&verify(scenario,report,report.best);
  const byId=new Map(checks.map(c=>[c.id,c]));
  const carts=verified?.map(c=>({
    id:c.store,name:c.name,subtotal:c.subtotal,fee:c.fee,total:c.total,
    lines:c.lines.map(line=>{
      const check=byId.get(line.id),offer=check.offers.find(o=>o.store===c.store);
      return {label:check.label,name:offer.name,pack:check.pack,qty:line.quantity,price:line.unitPrice,amount:line.amount,url:offer.url,memberApplied:offer.memberApplied};
    })
  }));
  const best=carts?{total:report.best.total,goods:report.best.goods,delivery:carts.reduce((sum,c)=>sum+c.fee,0),carts}:null;
  const singles=stores.map((s,index)=>{
    const options=checks.map(c=>c.offers.find(o=>o.store===s.id));
    const missing=checks.filter((_,i)=>!options[i]).map(c=>c.label);
    const subtotal=items.length&&!missing.length?checks.reduce((sum,c,i)=>sum+c.qty*options[i].price,0):null;
    const plan=report?.singles[index],receipt=plan&&verify(scenario,report,plan);
    const total=receipt?plan.total:null;
    const reason=missing.length?'Missing '+missing.join(', '):subtotal!==null&&subtotal<s.minimumSpend?'Below the delivery minimum':null;
    return {id:s.id,name:s.name,total,subtotal,minimum:s.minimumSpend,missing,reason};
  });
  return {stores:terms.map(({id,name,feeNote,url})=>({id,name,feeNote,url})),checks,best,singles,limited:report?.searchLimited??false,tested:report?.tested??0};
}
