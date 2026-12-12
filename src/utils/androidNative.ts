// Native report delivery; regular browsers keep their existing download behaviour.
type Bridge = {postMessage:(s:string)=>void;onmessage:((event:{data:string})=>void)|null};
function bridge():Bridge|undefined{return (window as unknown as {TestProNative?:Bridge}).TestProNative;}
export const isNativeAndroid=()=>!!bridge();
let busy=false;
export async function saveNativeReport(blob:Blob,name:string):Promise<void>{
 const b=bridge();if(!b)throw new Error("Native export unavailable");
 if(busy)throw new Error("Another export is in progress");
 if(blob.size>32*1024*1024)throw new Error("Export exceeds 32 MB; split the report.");
 busy=true;
 try{
  const encoded=await new Promise<string>((resolve,reject)=>{const fr=new FileReader();fr.onload=()=>resolve(String(fr.result).split(',')[1]);fr.onerror=()=>reject(new Error('Cannot read report'));fr.readAsDataURL(blob);});
  await new Promise<void>((resolve,reject)=>{b.onmessage=event=>{try{const r=JSON.parse(event.data);if(r.ok)resolve();else reject(new Error(r.message||'Save failed'));}catch(e){reject(e);}};b.postMessage(JSON.stringify({type:'save',name,data:encoded}));});
 }finally{busy=false;b.onmessage=null;}
}
export function nativeExport(blob:Blob,name:string):boolean{
 if(!isNativeAndroid())return false;
 void saveNativeReport(blob,name).catch(e=>{if(e.message!=='Save cancelled')window.alert(e.message);});return true;
}
