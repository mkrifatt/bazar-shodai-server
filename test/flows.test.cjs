'use strict';
const {createApp}=require('../index');
const test=require('node:test');
const assert=require('node:assert/strict');
const catalog=require('../catalog.json');
function collection(initial=[]){
 const rows=[...initial], matches=(row,filter)=>Object.entries(filter).every(([k,v])=>row[k]===v);
 return {
  async findOne(q){return rows.find(r=>matches(r,q));},
  find(q){let list=rows.filter(r=>matches(r,q));return {sort(obj){const [key,dir]=Object.entries(obj)[0];list.sort((a,b)=>a[key]>b[key]?dir:-dir);return this;},limit(n){list=list.slice(0,n);return this;},async toArray(){return list;}};},
  async countDocuments(q){return rows.filter(r=>matches(r,q)).length;},
  async insertOne(r){rows.push(r);},
  async deleteOne(q){const i=rows.findIndex(r=>matches(r,q));if(i<0)return {deletedCount:0};rows.splice(i,1);return {deletedCount:1};},
 };
}
if(process.env.BAZAR_LOCAL_PREVIEW==='1'){
 const frontend=process.env.CLIENT_BUILD_DIR;
 createApp({products:collection(catalog),orders:collection(),frontend}).listen(5000,'127.0.0.1',()=>console.log('Local preview running on port 5000 with isolated test storage'));
}
if(process.env.BAZAR_LOCAL_PREVIEW!=='1') test('browse, save, list, and cancel in independent demo sessions',async t=>{
 const app=createApp({products:collection(catalog),orders:collection()});
 const srv=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>srv.close());
 const base='http://127.0.0.1:'+srv.address().port+'/api';
 const get=(p,cookie)=>fetch(base+p,{headers:cookie?{cookie}:{}});
 const products=await (await get('/products')).json();
 assert.equal(products.length,6);
 const p=await (await get('/products/'+products[0]._id)).json();
 assert.equal(p.name,products[0].name);
 const empty=await get('/orders'); const cookie=empty.headers.get('set-cookie').split(';')[0];
 assert.deepEqual(await empty.json(),[]);
 const result=await fetch(base+'/orders',{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({productId:p._id})});
 assert.equal(result.status,201); const placed=await result.json();
 assert.equal(placed.price,p.price);
 assert.deepEqual((await (await get('/orders',cookie)).json()).map(x=>x._id),[placed._id]);
 assert.deepEqual(await (await get('/orders')).json(),[]);
 const del=await fetch(base+'/orders/'+placed._id,{method:'DELETE',headers:{cookie}});
 assert.equal(del.status,200);
 assert.deepEqual(await (await get('/orders',cookie)).json(),[]);
});

test('direct navigation and reload render the same frontend shell',async t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const frontend=fs.mkdtempSync(path.join(os.tmpdir(),'bazar-ui-'));
 fs.writeFileSync(path.join(frontend,'index.html'),'<html>Bazar Shodai</html>');
 const app=createApp({products:collection(catalog),orders:collection(),frontend});
 const srv=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>{srv.close();fs.unlinkSync(path.join(frontend,'index.html'));fs.rmdirSync(frontend);});
 const base='http://127.0.0.1:'+srv.address().port;
 for(const route of ['/','/orders','/shopping/pixel-7a']){
  const result=await fetch(base+route);
  assert.equal(result.status,200);
  assert.match(await result.text(),/Bazar Shodai/);
 }
});
