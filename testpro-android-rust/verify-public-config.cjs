// Refuse to embed any privileged key in the APK. Never print key values.
const fs=require('fs');
const text=fs.readFileSync('.env','utf8');
const env={};for(const l of text.split(/\r?\n/)){const m=l.match(/^\s*([\w]+)\s*=\s*(.*?)\s*$/);if(m)env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');}
const k=env.VITE_SUPABASE_ANON_KEY||'';
const u=new URL(env.VITE_SUPABASE_URL||'');
if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Invalid Supabase project URL');
let publicKey=k.startsWith('sb_publishable_');
if(!publicKey){try{publicKey=JSON.parse(Buffer.from(k.split('.')[1],'base64url')).role==='anon';}catch{}}
if(!publicKey)throw Error('APK requires a public Supabase anon/publishable key');
for(const name of Object.keys(env))if(name.startsWith('VITE_')&&!['VITE_SUPABASE_ANON_KEY','VITE_SUPABASE_URL'].includes(name))throw Error('Unexpected exposed environment variable: '+name);
console.log('Public configuration verified.');
