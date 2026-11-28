import {createServer} from 'node:http';
import worker from '../dist/server/index.js';

const args=process.argv.slice(2);
const portIndex=args.indexOf('--port');
const port=Number(process.env.PORT||process.env.SITES_PREVIEW_PORT||(portIndex>=0&&args[portIndex+1])||4173);
createServer(async (req,res)=>{
 try{
  const input=req.method==='GET'||req.method==='HEAD'?{}:{body:req,duplex:'half'};
  const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,...input}),{});
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Local preview failed.');}
}).listen(port,'0.0.0.0');
