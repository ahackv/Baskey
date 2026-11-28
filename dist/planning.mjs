import {products, retailers, money} from './engine.mjs';
export {money};
export const challengeProducts = [
  ['nappies','Size 5 nappies','1 bulk pack','baby'],
  ['laundry','Laundry capsules','1 family pack','bubbles'],
  ['penne','Penne pasta','500 g','wheat'],
  ['milk','Semi-skimmed milk','2 litres','milk'],
  ['eggs','Free-range eggs','6 eggs','egg'],
  ['bread','Wholemeal bread','1 loaf','bread'],
  ['coffee','Ground coffee','250 g','coffee'],
  ['tomatoes','Chopped tomatoes','400 g tin','tomato']
];
const extraIcons={milk:'milk',eggs:'egg',pasta:'wheat',bread:'bread',rice:'wheat',butter:'milk',coffee:'coffee',oats:'wheat',tomatoes:'tomato',beans:'can'};
const challengePrices=[[5120,4920,6300],[3400,null,2500],[120,null,100],[175,null,155],[180,null,155],[125,null,100],[395,310,375],[95,null,80]];
const market=(id,name,card,side)=>({
  id,name,card,standardFee:side?200:750,flexFee:side?200:750,minimumSpend:side?2500:0,passThreshold:side?2500:5000,
  offers:Object.fromEntries(challengeProducts.map(([item],i)=>[item,{price:challengePrices[i][side?2:0],member:side?null:challengePrices[i][1],pack:1}]))
});
export const challenge={id:'challenge',title:'The pasta switch',catalog:challengeProducts,stores:[market('a','Market A','A Member Card',0),market('b','Market B','B Member Card',1)],defaultList:{nappies:1,laundry:1,penne:1},defaults:{cards:['a'],passes:['a'],flex:false,maxStores:2,threshold:0}};
export function weekly(feed){
  return {id:'weekly',title:'Weekly groceries',catalog:products.map(([id,name,unit])=>[id,name,unit,extraIcons[id]||'can']),stores:feed.stores.map(s=>({...s,...retailers.find(r=>r.id===s.id)})),defaultList:Object.fromEntries(products.slice(0,6).map(([id])=>[id,1])),defaults:{cards:[],passes:[],flex:true,maxStores:2,threshold:0}};
}
export function cleanPrefs(scenario,old={}){
  const ids=scenario.stores.map(s=>s.id);
  const unique=(arr)=>[...new Set(Array.isArray(arr)?arr.filter(id=>ids.includes(id)):[])];
  const base={...scenario.defaults,...old};
  return {cards:unique(base.cards),passes:unique(base.passes),flex:!!base.flex,maxStores:Math.max(1,Math.min(ids.length,Math.floor(Number(base.maxStores)||2))),threshold:Math.max(0,Math.min(99900,Math.round(Number(base.threshold)||0)))};
}
export function getRows(scenario,list){
  return scenario.catalog.filter(([id])=>Number.isInteger(list[id])&&list[id]>0&&list[id]<=99).map(([id,name,unit,icon])=>({id,name,unit,icon,qty:list[id]}));
}
function option(store,row,prefs){
  const offer=store.offers[row.id];
  if(!offer)return null;
  const price=prefs.cards.includes(store.id)&&offer.member!=null?Math.min(offer.member,offer.price):offer.price;
  const packs=Math.ceil(row.qty/(offer.pack||1));
  return {id:row.id,packs,amount:packs*price,unitPrice:price};
}
export function readCart(store,rows,prefs){
  let subtotal=0;
  const lines=[];
  for(const row of rows){
    const o=option(store,row,prefs);
    if(!o)return {error:'Item unavailable'};
    subtotal+=o.amount;lines.push({...o,name:row.name,unit:row.unit,quantity:row.qty});
  }
  if(subtotal<store.minimumSpend)return {error:'Below minimum spend'};
  const pass=prefs.passes.includes(store.id)&&subtotal>=store.passThreshold;
  const slotFee=pass?0:prefs.flex?Math.min(store.flexFee,store.standardFee):store.standardFee;
  const fee=slotFee+(subtotal<(store.lowSpendThreshold??0)?(store.lowSpendFee??0):0);
  return {store:store.id,name:store.name,lines,subtotal,fee,total:subtotal+fee,pass};
}
const EXACT_LIMIT=60000;
const bitCount=mask=>{let n=0;for(;mask;mask&=mask-1)n++;return n;};
function assignmentCount(rows,available,maxStores,whole){
  let counts=new Map([[0,1]]);
  for(let i=0;i<rows.length;i++){
    const next=new Map(),q=rows[i].qty,mask=available[i];
    for(let sub=mask;sub;sub=(sub-1)&mask){
      const n=bitCount(sub);
      if(n>maxStores||n>q||(whole&&n!==1))continue;
      // Positive allocations to n retailers: choose n−1 boundaries among q−1.
      let ways=1;for(let j=1;j<n;j++)ways=ways*(q-j)/j;
      for(const [used,count] of counts){
        const combined=used|sub;
        if(bitCount(combined)>maxStores)continue;
        next.set(combined,Math.min(EXACT_LIMIT+1,(next.get(combined)||0)+count*ways));
      }
    }
    counts=next;
  }
  return rows.length?[...counts.values()].reduce((a,b)=>a+b,0):0;
}
export function solve(scenario,list,rawPrefs){
  const prefs=cleanPrefs(scenario,rawPrefs),rows=getRows(scenario,list),stores=scenario.stores;
  const costs=rows.map(row=>stores.map(s=>{
    if(!s.offers[row.id])return null;
    return Array.from({length:row.qty+1},(_,q)=>q?option(s,{...row,qty:q},prefs).amount:0);
  }));
  const available=costs.map(opts=>opts.reduce((mask,o,k)=>o?mask|1<<k:mask,0));
  const wholeLinesOnly=rows.some(r=>r.qty>1)&&assignmentCount(rows,available,prefs.maxStores,false)>EXACT_LIMIT;
  const searchLimited=assignmentCount(rows,available,prefs.maxStores,true)>EXACT_LIMIT;
  const anyLimited=wholeLinesOnly||searchLimited;
  const singles=stores.map(()=>null);
  const full=rows.map((r,i)=>stores.map((_,k)=>costs[i][k]?[{store:k,quantity:r.qty,amount:costs[i][k][r.qty]}]:null));
  const greedyIndices=full.map(opts=>opts.reduce((best,a,k)=>a&&(best<0||a[0].amount<opts[best][0].amount)?k:best,-1));
  const totals=stores.map(()=>0),current=[];
  let single=null,split=null,cheapest=null,greedy=null,tested=0,eligible=0;
  const better=(a,b)=>!b||a.total<b.total||a.total===b.total&&(a.used<b.used||a.used===b.used&&a.divided<b.divided);
  function assess(mask,isGreedy){
    tested++;
    const used=bitCount(mask),fees=stores.map(()=>0);
    let total=0,goods=0,deficit=0;
    for(let k=0;k<stores.length;k++){
      if(!(mask&(1<<k)))continue;
      const s=stores[k],sub=totals[k];
      deficit+=Math.max(0,s.minimumSpend-sub);
      const slotFee=prefs.passes.includes(s.id)&&sub>=s.passThreshold?0:prefs.flex?Math.min(s.flexFee,s.standardFee):s.standardFee;
      fees[k]=slotFee+(sub<(s.lowSpendThreshold??0)?(s.lowSpendFee??0):0);
      total+=sub+fees[k];goods+=sub;
    }
    if(deficit)return {deficit,total};
    eligible++;
    const divided=current.reduce((n,parts)=>n+Number(parts.length>1),0);
    const candidate={total,used,divided};
    if(used>1&&!isGreedy&&!better(candidate,split))return {deficit,total};
    const allocations=current.map(parts=>parts.map(({store,quantity})=>({store,quantity})));
    const assignment=allocations.map(parts=>parts.reduce((a,b)=>a.quantity>=b.quantity?a:b).store);
    const plan={...candidate,goods,fees,parts:[...totals],allocations,assignment};
    if(used===1){
      singles[assignment[0]]=plan;
      if(better(plan,single))single=plan;
    }else if(better(plan,split))split=plan;
    if(better(plan,cheapest))cheapest=plan;
    if(isGreedy)greedy=plan;
    return {deficit,total};
  }
  if(rows.length&&available.every(Boolean)&&!searchLimited){
    const choices=rows.map((row,i)=>{
      const options=full[i].filter(Boolean);
      if(wholeLinesOnly||row.qty===1||prefs.maxStores===1)return options;
      const valid=options.map(a=>a[0].store),parts=[];
      function allocate(index,left){
        if(!left){
          if(parts.length>1)options.push(parts.slice());
          return;
        }
        if(index>=valid.length||parts.length>=prefs.maxStores)return;
        const k=valid[index];
        allocate(index+1,left);
        const first=index===valid.length-1?left:1;
        for(let q=first;q<=left;q++){
          parts.push({store:k,quantity:q,amount:costs[i][k][q]});
          allocate(index+1,left-q);
          parts.pop();
        }
      }
      allocate(0,row.qty);
      return options;
    });
    // A late store-only item can invalidate millions of otherwise valid prefixes.
    // Keep only partial shop sets that can cover every unprocessed line.
    const masks=Array.from({length:1<<stores.length},(_,m)=>m);
    const allowedMasks=masks.filter(m=>bitCount(m)<=prefs.maxStores);
    const mayFinish=rows.map((_,i)=>masks.map(mask=>allowedMasks.some(m=>
      (m&mask)===mask&&available.slice(i).every(options=>(m&options)!==0))));
    function visit(i,mask,isGreedy){
      if(i<rows.length&&!mayFinish[i][mask])return;
      if(i===rows.length){assess(mask,isGreedy);return;}
      for(const parts of choices[i]){
        let combined=mask;
        for(const a of parts)combined|=1<<a.store;
        if(bitCount(combined)>prefs.maxStores)continue;
        current[i]=parts;
        for(const a of parts)totals[a.store]+=a.amount;
        visit(i+1,combined,isGreedy&&parts.length===1&&parts[0].store===greedyIndices[i]);
        for(const a of parts)totals[a.store]-=a.amount;
      }
    }
    if(assignmentCount(rows,available,prefs.maxStores,wholeLinesOnly)>0)visit(0,0,true);
  }else if(rows.length&&available.every(Boolean)){
    // Large baskets: retain all single-shop baselines and improve seeded allocations
    // within every allowed shop subset. Report the limitation in the result.
    const seen=new Map();
    function score(indices){
      const key=indices.join(',');
      if(seen.has(key))return seen.get(key);
      totals.fill(0);let mask=0;
      for(let i=0;i<rows.length;i++){
        const k=indices[i],parts=full[i][k];
        current[i]=parts;totals[k]+=parts[0].amount;mask|=1<<k;
      }
      const result=assess(mask,indices.every((k,i)=>k===greedyIndices[i]));
      seen.set(key,result);
      return result;
    }
    for(let subset=1;subset<(1<<stores.length);subset++){
      if(bitCount(subset)>prefs.maxStores||available.some(m=>!(m&subset)))continue;
      const allowed=stores.map((_,k)=>k).filter(k=>subset&(1<<k));
      const lowest=full.map(opts=>allowed.reduce((best,k)=>opts[k]&&(best<0||opts[k][0].amount<opts[best][0].amount)?k:best,-1));
      const seeds=[lowest,...allowed.map(k=>lowest.map((v,i)=>full[i][k]?k:v))];
      for(const seed of seeds){
        let chosen=seed.slice(),quality=score(chosen);
        for(let step=0;step<Math.min(rows.length,8);step++){
          let newBest=chosen;
          for(let i=0;i<rows.length;i++)for(const k of allowed){
            if(k===chosen[i]||!full[i][k])continue;
            const next=chosen.slice();next[i]=k;
            const q=score(next);
            if(q.deficit<quality.deficit||q.deficit===quality.deficit&&q.total<quality.total){newBest=next;quality=q;}
          }
          if(newBest===chosen)break;
          chosen=newBest;
        }
      }
    }
  }
  const best=single&&split&&single.total-split.total<prefs.threshold?single:cheapest;
  return {rows,prefs,singles,single,split,cheapest,best,greedy,tested,eligible,wholeLinesOnly,searchLimited:anyLimited};
}
export function verify(scenario,report,plan){
  if(!plan||!Array.isArray(plan.assignment)||plan.assignment.length!==report.rows.length)return null;
  const allocations=plan.allocations??report.rows.map((r,i)=>[{store:plan.assignment[i],quantity:r.qty}]);
  if(!Array.isArray(allocations)||allocations.length!==report.rows.length)return null;
  const perStore=scenario.stores.map(()=>[]);
  for(let i=0;i<report.rows.length;i++){
    const row=report.rows[i],parts=allocations[i];
    if(!Array.isArray(parts)||!parts.length)return null;
    let covered=0;
    const seen=new Set();
    for(const part of parts){
      if(!part||!Number.isInteger(part.store)||!perStore[part.store]||seen.has(part.store)||!Number.isInteger(part.quantity)||part.quantity<1)return null;
      seen.add(part.store);covered+=part.quantity;perStore[part.store].push({...row,qty:part.quantity});
    }
    if(covered!==row.qty||!seen.has(plan.assignment[i]))return null;
  }
  if(!Array.isArray(plan.parts)||!Array.isArray(plan.fees)||plan.parts.length!==perStore.length||plan.fees.length!==perStore.length)return null;
  const carts=[];
  for(const [k,rows] of perStore.entries()){
    if(!rows.length){if(plan.parts[k]!==0||plan.fees[k]!==0)return null;continue;}
    const cart=readCart(scenario.stores[k],rows,report.prefs);
    if(cart.error||cart.subtotal!==plan.parts[k]||cart.fee!==plan.fees[k])return null;
    carts.push(cart);
  }
  if(carts.length!==plan.used||carts.length>report.prefs.maxStores)return null;
  if(carts.reduce((sum,c)=>sum+c.subtotal,0)!==plan.goods)return null;
  return carts.reduce((a,c)=>a+c.total,0)===plan.total?carts:null;
}
const groceryNames = {
  nappies: ['nappy','nappies','diaper','diapers','size 5 nappies'],
  laundry: ['laundry','laundry capsule','laundry pods','washing capsules','detergent'],
  penne: ['pasta','penne','penne pasta'],
  pasta: ['pasta','penne','penne pasta'],
  eggs: ['egg','eggs','free range egg'],
  milk: ['milk','semi skimmed milk'],
  bread: ['bread','wholemeal loaf'],
  beans: ['beans','baked beans'],
  tomatoes: ['tomato','tomatoes','tinned tomatoes','chopped tomato'],
  rice: ['rice','long grain rice'],
  coffee: ['coffee','ground coffee'],
  butter: ['butter'],
  oats: ['oats','porridge']
};
const smallNumbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
function groceryText(value){
  return value.normalize('NFKC').toLowerCase().trim()
    .replace(/half (?:a )?dozen/g,'6').replace(/(?:a |one )?dozen/g,'12')
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,word=>smallNumbers[word])
    .replace(/(\d+)[-‐‑–]pack\b/g,'$1 count').replace(/[-‐‑–]/g,' ').replace(/\s+/g,' ').trim();
}
function physicalQuantity(value){
  const match=value.match(/^(\d+(?:\.\d+)?)\s*(kg|kilograms?|kilos?|g|grams?|grammes?|ml|millilit(?:re|er)s?|l|lit(?:re|er)s?)\b(?:\s+(?:bags?|packs?|bottles?|tins?|cans?|cartons?))?$/);
  if(!match)return null;
  const unit=match[2];
  const weight=/^(kg|kilo|g)/.test(unit);
  const scale=/^(kg|kilo|l)/.test(unit)?1000:1;
  return {kind:weight?'mass':'volume',amount:Number(match[1])*scale};
}
function itemPacks(id,packLabel,descriptor,explicitPacks){
  if(!descriptor)return explicitPacks;
  const unit=groceryText(packLabel);
  const measured=physicalQuantity(descriptor);
  if(measured){
    const pack=physicalQuantity(unit);
    return pack?.kind===measured.kind?explicitPacks*measured.amount/pack.amount:NaN;
  }
  const count=descriptor.match(/^(\d+)\s*(count|eggs?|loaves|loaf|packs?|bags?|cartons?|bottles?|tins?|cans?|family packs?|bulk packs?)?$/);
  if(!count)return NaN;
  const amount=Number(count[1]),form=count[2]||'';
  if(id==='eggs'&&['','egg','eggs','count'].includes(form))return explicitPacks*amount/Number(unit.split(' ')[0]);
  if(['nappies','laundry'].includes(id)&&(!form||form==='count'))return NaN; // Count per bulk pack is unspecified.
  if(form==='count'||form==='egg'||form==='eggs')return NaN;
  if((form==='loaves'||form==='loaf')&&id!=='bread')return NaN;
  if(/^(tin|can)/.test(form)&&!['tomatoes','beans'].includes(id))return NaN;
  return explicitPacks*amount;
}
export function parseList(scenario,text){
  const adds={},missing=[];
  const names=scenario.catalog.flatMap(([id,name,unit])=>
    [...new Set([id,name,...(groceryNames[id]||[])].map(groceryText))].map(alias=>({id,unit,alias}))
  ).sort((a,b)=>b.alias.length-a.alias.length);
  for(const line of text.split(/[\n,;]|\s+and\s+/i).map(s=>s.trim()).filter(Boolean)){
    let value=groceryText(line.replace(/^[-•]\s+/,'')),multiplier=1;
    const prefix=value.match(/^(\d+)\s*[x×]\s*(.+)$/);
    const suffix=value.match(/^(.+?)\s*[x×]\s*(\d+)$/);
    if(prefix){multiplier=Number(prefix[1]);value=prefix[2].trim();}
    else if(suffix){multiplier=Number(suffix[2]);value=suffix[1].trim();}
    const item=names.find(({alias})=>value===alias||value.startsWith(alias+' ')||value.endsWith(' '+alias));
    if(!item){missing.push(line);continue;}
    const tail=value===item.alias?'':value.startsWith(item.alias+' ')?value.slice(item.alias.length).trim():value.slice(0,-item.alias.length).trim();
    const descriptor=tail.replace(/^of\s+|\s+of$/g,'').trim();
    const qty=itemPacks(item.id,item.unit,descriptor,multiplier);
    if(!Number.isSafeInteger(qty)||qty<1){missing.push(line+' — sold in '+item.unit+' packs');continue;}
    if(qty+(adds[item.id]||0)>99){missing.push(line+' — maximum 99 packs per product');continue;}
    adds[item.id]=(adds[item.id]||0)+qty;
  }
  return {adds,missing};
}
