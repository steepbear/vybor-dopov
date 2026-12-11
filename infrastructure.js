// Infrastructure boundary: current provider is Supabase.
// Keep provider imports and connection settings here, not in UI modules.
// Compatibility facade deliberately retains current query builder contracts.
// A future backend adapter must implement these operations with equivalent
// authorization, filtering, transactions and error semantics.
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';

const defaultAuth={persistSession:true,autoRefreshToken:true};
export function createInfrastructure({detectSessionInUrl=true}={}){
 const sdk=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{...defaultAuth,detectSessionInUrl}});
 return {
  auth:{
   getUser: (...args)=>sdk.auth.getUser(...args),
   setSession: (...args)=>sdk.auth.setSession(...args),
   signInWithPassword: (...args)=>sdk.auth.signInWithPassword(...args),
   signOut: (...args)=>sdk.auth.signOut(...args),
  },
  from: (...args)=>sdk.from(...args),
  rpc: (...args)=>sdk.rpc(...args),
  functions:{invoke:(...args)=>sdk.functions.invoke(...args)}
 };
}
