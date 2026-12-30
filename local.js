import http from 'node:http';
import {readFile} from 'node:fs/promises';
import handler from './api/generate.js';
try{process.loadEnvFile(new URL('.env',import.meta.url))}catch{console.log('No .env file found: starting in demo mode.')}
process.env.LOCAL='1';
const files={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript']};
const port=process.env.PORT||3000;
http.createServer(async(req,res)=>{
 if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||''))return res.writeHead(403).end();
 const path=req.url.split('?')[0];
 res.status=c=>(res.statusCode=c,res);res.json=d=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(d))};
 if(path==='/api/generate'){
  try{let body='';for await(const c of req){body+=c;if(body.length>8e6)return res.status(413).json({error:'Request too large'})}
   if(req.method==='POST'){if(!req.headers['content-type']?.startsWith('application/json'))return res.status(415).end();req.body=JSON.parse(body)}
   return await handler(req,res)}catch(e){return res.status(400).json({error:e.message})}}
 const f=files[path];if(!f)return res.status(404).end('Not found');
 res.setHeader('Content-Type',f[1]+'; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(await readFile(new URL(f[0],import.meta.url)));
}).listen(port,'127.0.0.1',()=>console.log(`ComicForge AI: http://localhost:${port}`));
