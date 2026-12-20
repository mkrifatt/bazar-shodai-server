'use strict';
const express = require('express');
const {MongoClient} = require('mongodb');
const {randomUUID, randomBytes, createHash} = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const catalog = require('./catalog.json');
const month = 30 * 24 * 60 * 60;
const tokenName = 'bazar_demo';
function session(req, res) {
  const match = (req.get('cookie') || '').match(/(?:^|;\s*)bazar_demo=([a-f0-9]{64})(?:;|$)/);
  const token = match ? match[1] : randomBytes(32).toString('hex');
  if (!match) res.cookie(tokenName, token, {httpOnly:true, sameSite:'strict', secure:process.env.NODE_ENV==='production', maxAge:month*1000, path:'/'});
  return createHash('sha256').update(token).digest('hex');
}
function createApp({products, orders, frontend}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"});
    next();
  });
  app.use(express.json({limit:'4kb'}));
  const api=express.Router();
  const safeOrder=({_id,name,price,createdAt})=>({_id,name,price,createdAt});
  api.use((req,res,next)=>{res.set('Cache-Control','no-store');if(!['GET','HEAD','OPTIONS'].includes(req.method) && req.get('sec-fetch-site') && req.get('sec-fetch-site')!=='same-origin') return res.status(403).json({error:'Not allowed.'});next()});
  api.get('/health',async(req,res)=>{await products.findOne({});res.json({status:'ok'});});
  api.get('/products',async(req,res)=>res.json(await products.find({}).sort({rank:1}).limit(100).toArray()));
  api.get('/products/:id',async(req,res)=>{
    const p = await products.findOne({_id:req.params.id}); return p?res.json(p):res.status(404).json({error:'Product not found.'});
  });
  api.get('/orders',async(req,res)=>{
    const owner=session(req,res);
    res.json((await orders.find({owner}).sort({createdAt:-1}).limit(50).toArray()).map(safeOrder));
  });
  api.post('/orders',async(req,res)=>{
    if (typeof req.body?.productId!=='string' || req.body.productId.length>64) return res.status(400).json({error:'Choose a product.'});
    const owner=session(req,res);
    const product=await products.findOne({_id:req.body.productId});
    if(!product) return res.status(404).json({error:'Product not found.'});
    if(await orders.countDocuments({owner},{limit:50})>=50) return res.status(429).json({error:'Demo order limit reached. Cancel an old order first.'});
    const now=new Date();
    const row={_id:randomUUID(),owner,name:product.name,price:product.price,createdAt:now,expiresAt:new Date(+now+month*1000)};
    await orders.insertOne(row); res.status(201).json(safeOrder(row));
  });
  api.delete('/orders/:id',async(req,res)=>{
    const owner=session(req,res);
    const r=await orders.deleteOne({_id:req.params.id,owner});
    return r.deletedCount?res.json({cancelled:true}):res.status(404).json({error:'Order not found.'});
  });
  api.use((req,res)=>res.status(404).json({error:'Not found.'}));
  app.use('/api',api);
  app.use('/images', express.static(path.join(__dirname,'images')));
  if(frontend){
    app.use(express.static(frontend));
    app.use((req,res,next)=>{if(req.method==='GET' && !path.extname(req.path)) return res.sendFile('index.html',{root:frontend});next()});
  }
  app.use((err,req,res,next)=>{
    if(err.type==='entity.parse.failed'||err.type==='entity.too.large') return res.status(err.status).json({error:'Invalid request.'});
    console.error(err.name);
    res.status(503).json({error:'The store is temporarily unavailable. Try again shortly.'});
  });
  return app;
}
async function main() {
  if(!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  const client=new MongoClient(process.env.MONGODB_URI,{serverSelectionTimeoutMS:15000});
  await client.connect();
  const db=client.db(process.env.MONGODB_DATABASE || 'bazar_shodai_demo');
  const products=db.collection('products'),orders=db.collection('orders');
  await products.bulkWrite(catalog.map(row=>({updateOne:{filter:{_id:row._id},update:{$setOnInsert:row},upsert:true}})));
  await orders.createIndex({owner:1,createdAt:-1});
  await orders.createIndex({expiresAt:1},{expireAfterSeconds:0});
  const frontend=path.resolve(process.env.CLIENT_BUILD_DIR || path.join(__dirname,'storefront-build','build'));
  if (!fs.existsSync(path.join(frontend,'index.html'))) throw new Error('Build the storefront before starting');
  const srv=createApp({products,orders,frontend}).listen(process.env.PORT||5000,'0.0.0.0');
  for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>srv.close(()=>client.close()));
}
if(require.main===module)main().catch(e=>{console.error('Bazar Shodai startup failed:',e.name);process.exitCode=1;});
module.exports={createApp};
