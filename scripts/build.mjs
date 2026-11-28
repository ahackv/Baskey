import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
const root=new URL('../dist/',import.meta.url);
const files={};
const types={'.zip':'application/zip','.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
async function collect(dir,prefix=''){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    if(entry.name.startsWith('.')||entry.name==='server')continue;
    const key=prefix+'/'+entry.name,url=new URL(encodeURIComponent(entry.name)+(entry.isDirectory()?'/':''),dir);
    if(entry.isDirectory()){await collect(url,key);continue;}
    const type=types[extname(entry.name)];if(!type)continue;
    const content=await readFile(url);
    files[key]=[type,content.toString(['application/zip','image/webp'].includes(type)?'base64':'utf8')];
  }
}
await collect(root);
const api=(await readFile(new URL('../server/live.mjs',import.meta.url),'utf8')).replace('export async function liveRoute','async function liveRoute');
const retailer=(await readFile(new URL('../server/retailer.mjs',import.meta.url),'utf8')).replaceAll('export function ','function ').replaceAll('export async function ','async function ');
const staticSource=`
const files=JSON.parse(${JSON.stringify(JSON.stringify(files))});
export default {async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/api/retailer-price')return retailerRoute(request,files['/data/uk-observations.json']);
  if(url.pathname.startsWith('/api/live/'))return liveRoute(request,env);
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method unavailable',{status:405});
  const file=files[url.pathname==='/'?'/index.html':url.pathname];
  if(!Array.isArray(file))return new Response('Page not found',{status:404});
  const [type,data]=file;
  const body=['application/zip','image/webp'].includes(type)?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):data;
  return new Response(request.method==='HEAD'?null:body,{headers:{'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','cache-control':'no-cache'}});
}};
`;
await mkdir(new URL('server/',root),{recursive:true});await mkdir(new URL('.openai/',root),{recursive:true});
await writeFile(new URL('server/index.js',root),api+'\n'+retailer+'\n'+staticSource);
await writeFile(new URL('.openai/hosting.json',root),await readFile(new URL('../.openai/hosting.json',import.meta.url)));
console.log('Built worker with '+Object.keys(files).length+' files.');
