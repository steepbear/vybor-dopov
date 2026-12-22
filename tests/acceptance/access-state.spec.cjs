// Node 22.13+. Load the real access checks without starting the Deno server.
const {test,expect}=require('@playwright/test');
const source=require('node:fs').readFileSync(require.resolve('../../supabase/functions/school-accounts/index.ts'),'utf8');
const start=source.indexOf('class RequestError');
const end=source.indexOf('async function accountForStudent',start);
if(start<0||end<=start)throw Error('Review access helper boundaries');
const code=require('node:module').stripTypeScriptTypes(source.slice(start,end));

function session(role){
 const local=['student','methodologist'].includes(role);
 const db={
  profiles:{user_id:'u',role,is_active:true,organization_id:local?null:'o',branch_id:local?'b':null},
  organizations:{id:'o',is_active:true},
  branches:{id:'b',is_active:true,organization_id:'o'},
  organization_licenses:{organization_id:'o',starts_on:'2020-01-01',ends_on:'2099-12-31',is_suspended:false}
 };
 const admin={
  auth:{getUser:async()=>({data:{user:{id:'u'}}})},
  from(name){
   const filters=[];
   return {select(){return this},eq(key,value){filters.push([key,value]);return this},
    async maybeSingle(){
     const row=db[name];
     return {data:row&&filters.every(([k,v])=>row[k]===v)?{...row}:null};
    }};
  }
 };
 const roleFor=require('node:vm').runInNewContext(code+'\nroleFor',{admin});
 const request={headers:new Map([['Authorization','Bearer synthetic-fixture']])};
 const check=allowed=>allowed?expect(roleFor(request)).resolves.toMatchObject({role}):expect(roleFor(request)).rejects.toMatchObject({status:403});
 return {db,check,local};
}
for(const role of ['system_admin','organization_admin','methodologist','student']){
 test('account and parent states for '+role,async()=>{
  const {db,check,local}=session(role);
  await check(true);
  for(const [parent,allowed] of [[db.organizations,role==='system_admin'],[db.branches,!local]]){
   parent.is_active=false;
   await check(allowed);
   db.profiles.is_active=false;
   parent.is_active=true;
   await check(false);
   db.profiles.is_active=true;
   await check(true);
  }
 });
 test('license and restoration for '+role,async()=>{
  const {db,check}=session(role);
  const good=db.organization_licenses;
  for(const license of [null,{...good,is_suspended:true},{...good,ends_on:'2020-12-31'},{...good,starts_on:'2099-01-01'}]){
   db.organization_licenses=license;
   await check(role==='system_admin');
   db.organization_licenses=good;
   await check(true);
  }
 });
}
