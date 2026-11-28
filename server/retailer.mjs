const priceValue=v=>{
 const text=String(v??'').trim();
 return /^\d+(?:\.\d{1,2})?$/.test(text)&&Number(text)>0&&Number(text)<2000?Math.round(Number(text)*100):null;
};
const unescapeHtml=t=>t.replace(/&amp;/g,'&').replace(/&pound;|&#163;/gi,'£').replace(/&#x27;|&#39;|&apos;/g,"'").replace(/&quot;/g,'"');
const plain=t=>unescapeHtml(t.replace(/<!--[^]*?-->|<[^>]+>/g,' ').replace(/\s+/g,' ').trim());
function ukDate(s){const m=s?.match(/^(\d\d)\/(\d\d)\/(\d{4})$/);return m?m[3]+'-'+m[2]+'-'+m[1]:null;}
function attr(tag,key){
 const m=tag.match(new RegExp('\\b'+key+'=["\']([^"\']*)["\']','i'));
 return m?unescapeHtml(m[1]):'';
}
function productEntity(html,sku){
 for(const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([^]*?)<\/script>/gi)){
   let nodes;
   try{const doc=JSON.parse(match[1]);nodes=Array.isArray(doc)?doc:doc['@graph']||[doc];}catch{continue;}
   const entity=nodes.find(n=>n?.['@type']==='Product'&&String(n.sku)===String(sku));
   if(entity)return entity;
 }
 throw Error('The page did not confirm the requested product ID.');
}
export function readRetailPage(html,offer,now=new Date()){
 const entity=productEntity(html,offer.product);
 if(!entity.name||typeof entity.offers!=='object'||entity.offers.priceCurrency!=='GBP')throw Error('No GBP product offer was confirmed.');
 const comparable=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
 const barcode=String(entity.gtin13??entity.gtin14??'').replace(/^0+/,'');
 const known=offer.barcodes.map(x=>x.replace(/^0+/,''));
 if(barcode&&known.length&&!known.includes(barcode))throw Error('The pack barcode has changed.');
 if((!barcode||!known.length)&&comparable(entity.name)!==comparable(offer.name))throw Error('The product name or pack has changed.');
 const raw=html.replace(/<script\b[^>]*>[^]*?<\/script>|<style\b[^>]*>[^]*?<\/style>/gi,'');
 const start=raw.search(/<h1\b/i);if(start===-1)throw Error('The retailer did not show a product title.');
 const section=raw.slice(start,start+70000).split(offer.store==='tesco'?/<h2\b/i:/data-testid="review-item"|data-testid="gw-product-card/i)[0];
 let regular=null,member=null,ends=null;
 const advertised=priceValue(entity.offers.price);
 if(offer.store==='tesco'){
   const tags=raw.match(/<meta\b[^>]+>/gi)||[];
   const meta=tags.find(t=>attr(t,'name')==='description')||'';
   const desc=attr(meta,'content'),visible=plain(section),tagged=/Clubcard Price/i.test(visible);
   regular=priceValue(desc.match(/Regular price\s*£([\d.]+)/i)?.[1]?.replace(/\.$/,''))??priceValue(section.match(/class="[^"]*online-components-product-tile-price__text[^"]*"[^>]*>\s*£([\d.]+)/i)?.[1]);
   const promo=visible.match(/£(\d+(?:\.\d{1,2})?)\s+(?:[\w %-]{0,45}?)Clubcard Price/i);
   member=tagged?priceValue(promo?.[1]):null;
   ends=ukDate(visible.match(/until\s+(\d\d\/\d\d\/\d{4})/i)?.[1]);
   if(tagged&&member==null)throw Error('The retailer showed a Clubcard offer without an unambiguous pack price.');
 }else{
   const priceBlock=key=>{const block=section.match(new RegExp('data-testid="'+key+'"[^>]*>\\s*<span[^>]*>\\s*£([\\d.]+)','i'));return priceValue(block?.[1]);};
   const tagged=/data-colour="nectar"/i.test(section)&&section.includes('gw-product-contextual-price');
   regular=priceBlock('gw-product-retail-price');
   if(tagged){member=priceBlock('gw-product-contextual-price');if(member==null)throw Error('The Nectar pack price could not be read.');}
   const date=plain(raw.slice(Math.max(0,start-80000),start+16000)).match(/Nectar price available[^.]{0,100}?until\s+(?:\w+,\s*)?(\d{1,2} [A-Za-z]{3,9} \d{4})/i);
   if(date&&Number.isFinite(Date.parse(date[1]+' UTC')))ends=new Date(date[1]+' UTC').toISOString().slice(0,10);
 }
 if(regular===null||advertised===null||![regular,member].includes(advertised))throw Error('The visible price and structured retailer offer could not be reconciled.');
 const available=entity.offers.availability;
 if(!/\/(?:InStock|OutOfStock|SoldOut|Discontinued)$/.test(available||''))throw Error('The store did not confirm availability.');
 return {id:offer.id,store:offer.store,name:entity.name,regular,member,ends,available:/\/InStock$/.test(available),url:offer.url,at:now.toISOString(),retailerChecked:true};
}
export async function retailerRoute(request,file){
 if(request.method!=='GET')return Response.json({error:'GET required.'},{status:405});
 const id=new URL(request.url).searchParams.get('id');
 const offer=JSON.parse(file[1]).offers.find(o=>o.id===id);
 if(!offer)return Response.json({error:'This product is outside the checked catalogue.'},{status:404});
 try{
   const options={redirect:'manual',headers:{accept:'text/html'},signal:AbortSignal.timeout(11000)};
   let r=await fetch(offer.url,options);
   if([301,302,303,307,308].includes(r.status)){
     const location=r.headers.get('location');
     const next=location&&new URL(location,offer.url);
     if(!next||next.origin!==new URL(offer.url).origin||next.username||next.password)throw Error('The shop sent the check away from its product page.');
     r=await fetch(next,options);
   }
   if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('The shop did not return a public product page. You can open the pack at the retailer.');
   const reader=r.body.getReader(),decoder=new TextDecoder();let bytes=0,html='';
   try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>5000000){await reader.cancel();throw Error('The retailer page is too large to verify.');}html+=decoder.decode(value,{stream:true});}}finally{reader.releaseLock();}
   const evidence=readRetailPage(html+decoder.decode(),offer);
   return Response.json(evidence,{headers:{'cache-control':'no-store'}});
 }catch(e){return Response.json({error:e.name==='TimeoutError'?'The retailer took too long to respond.':e.message},{status:502,headers:{'cache-control':'no-store'}});}
}
