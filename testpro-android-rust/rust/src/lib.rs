use axum::{extract::{Path,Query,State},http::{HeaderMap,StatusCode},response::{Html,IntoResponse,Response},routing::{get,post},Json,Router};
use reqwest::Client;
use serde::Deserialize;
use serde_json::{json,Value};
use std::{collections::HashMap,time::Duration};
use uuid::Uuid;
#[derive(Clone)]struct App{http:Client,supabase:String,key:String,worker:String}
#[derive(Debug)]struct Error(StatusCode,&'static str);
impl IntoResponse for Error{fn into_response(self)->Response{(self.0,Json(json!({"error":self.1}))).into_response()}}
type Result<T>=std::result::Result<T,Error>;
fn token(h:&HeaderMap)->Result<&str>{h.get("authorization").and_then(|v|v.to_str().ok()).and_then(|v|v.strip_prefix("Bearer ")).filter(|v|!v.is_empty()).ok_or(Error(StatusCode::UNAUTHORIZED,"Sign in required"))}
impl App{
 async fn decode(&self,req:reqwest::RequestBuilder)->Result<Value>{
 let res=req.send().await.map_err(|_|Error(StatusCode::BAD_GATEWAY,"Upstream unavailable"))?;
 if !res.status().is_success(){return Err(match res.status().as_u16(){401=>Error(StatusCode::UNAUTHORIZED,"Invalid login or expired session"),403=>Error(StatusCode::FORBIDDEN,"Permission denied"),404=>Error(StatusCode::NOT_FOUND,"Resource missing"),_=>Error(StatusCode::BAD_GATEWAY,"Upstream rejected request")});}
 res.json().await.map_err(|_|Error(StatusCode::BAD_GATEWAY,"Invalid upstream JSON"))
 }
 async fn table(&self,jwt:&str,name:&str,q:&[(&str,&str)])->Result<Value>{self.decode(self.http.get(format!("{}/rest/v1/{name}",self.supabase)).header("apikey",&self.key).bearer_auth(jwt).query(q)).await}
 async fn rpc(&self,jwt:&str,name:&str,body:Value)->Result<Value>{self.decode(self.http.post(format!("{}/rest/v1/rpc/{name}",self.supabase)).header("apikey",&self.key).bearer_auth(jwt).json(&body)).await}
 async fn r2(&self,jwt:&str,key:&str)->Result<Value>{self.decode(self.http.post(&self.worker).bearer_auth(jwt).json(&json!({"type":"read","key":key}))).await}
}
fn array(v:&Value)->Result<&Vec<Value>>{v.as_array().ok_or(Error(StatusCode::BAD_GATEWAY,"Expected array from upstream"))}
fn id(v:&Value,key:&str)->Result<String>{v.get(key).and_then(Value::as_str).map(str::to_owned).ok_or(Error(StatusCode::BAD_GATEWAY,"Missing identifier"))}
fn count(v:&Value)->u64{v.as_u64().or_else(||v.as_str()?.parse().ok()).unwrap_or(0)}
fn test_ref(v:&Value)->&Value{if let Some(a)=v.as_array(){a.first().unwrap_or(&Value::Null)}else{v}}
#[derive(Deserialize)]struct Login{email:String,password:String}
async fn login(State(a):State<App>,Json(p):Json<Login>)->Result<Json<Value>>{
 let v=a.decode(a.http.post(format!("{}/auth/v1/token?grant_type=password",a.supabase)).header("apikey",&a.key).json(&json!({"email":p.email,"password":p.password}))).await?;
 Ok(Json(json!({"access_token":v["access_token"],"expires_in":v["expires_in"]})))
}
async fn dashboard(State(a):State<App>,h:HeaderMap)->Result<Json<Value>>{
 let jwt=token(&h)?;let (modules,counts)=tokio::try_join!(a.r2(jwt,"modules/all.json"),a.table(jwt,"dashboard_counts",&[("select","*")]))?;
 let mut ix=HashMap::new();for c in array(&counts)?{ix.insert(id(c,"module_name")?,c);}
 let rows:Vec<Value>=array(&modules)?.iter().map(|m|{let c=ix.get(m["name"].as_str().unwrap_or_default()).copied().unwrap_or(&Value::Null);json!({"name":m["name"],"test_count":count(&c["test_count"]),"pass":count(&c["pass_count"]),"fail":count(&c["fail_count"]),"pending":count(&c["pending_count"])})}).collect();Ok(Json(json!(rows)))
}
const SELECT:&str="id,tests_name,is_visible,test:tests!module_tests_tests_name_fkey(serial_no,name)";
async fn module(State(a):State<App>,h:HeaderMap,Path(name):Path<String>)->Result<Json<Value>>{
 let jwt=token(&h)?;let f=format!("eq.{name}");let q=[("select",SELECT),("module_name",f.as_str())];
 let (tests,counts)=tokio::try_join!(a.table(jwt,"module_tests",&q),a.rpc(jwt,"get_module_counts",json!({"p_module_name":name})))?;
 let mut rows=vec![];for t in array(&tests)?{let test=test_ref(&t["test"]);let serial=test["serial_no"].as_str().unwrap_or_default();let c=array(&counts)?.iter().find(|c|c["tests_serial_no"].as_str()==Some(serial)).unwrap_or(&Value::Null);rows.push(json!({"id":t["id"],"tests_name":t["tests_name"],"is_visible":t["is_visible"].as_bool().unwrap_or(true),"test":test,"pass":count(&c["pass_count"]),"fail":count(&c["fail_count"]),"pending":count(&c["pending_count"])}));}
 Ok(Json(json!(rows)))
}
async fn execution(State(a):State<App>,h:HeaderMap,Path((name,test_id)):Path<(String,Uuid)>)->Result<Json<Value>>{
 let jwt=token(&h)?;let f=format!("eq.{test_id}");let mf=format!("eq.{name}");
 let rows=a.table(jwt,"module_tests",&[("select",SELECT),("id",&f),("module_name",&mf)]).await?;
 let mt=array(&rows)?.first().ok_or(Error(StatusCode::NOT_FOUND,"Test missing"))?;
 if mt["is_visible"].as_bool()==Some(false){return Err(Error(StatusCode::FORBIDDEN,"Test hidden"));}
 let serial=id(test_ref(&mt["test"]),"serial_no")?;let sf=format!("eq.{serial}");
 let revs=a.table(jwt,"test_revisions",&[("select","id,revision,tests_serial_no"),("tests_serial_no",&sf),("status","eq.active")]).await?;
 let rs=array(&revs)?;if rs.len()!=1{return Err(Error(StatusCode::CONFLICT,"Expected exactly one active revision"));}
 let rev=&rs[0];let rid=Uuid::parse_str(&id(rev,"id")?).map_err(|_|Error(StatusCode::BAD_GATEWAY,"Invalid revision ID"))?;
 let ok=format!("step_orders/{rid}.json");let sk=format!("test_steps/{rid}.json");
 let (order,steps)=tokio::try_join!(a.r2(jwt,&ok),a.r2(jwt,&sk))?;
 let results=a.rpc(jwt,"get_step_results",json!({"p_module_name":name,"p_step_ids":order})).await?;
 let mut sm=HashMap::new();let mut rm=HashMap::new();for s in array(&steps)?{sm.insert(id(s,"id")?,s);}for r in array(&results)?{rm.insert(id(r,"test_steps_id")?,r);}
 let mut merged=vec![];let mut missing=0;for k in array(&order)?{let key=k.as_str().ok_or(Error(StatusCode::BAD_GATEWAY,"Invalid step order"))?;match(sm.get(key),rm.get(key)){(Some(s),Some(r))=>merged.push(json!({"step":s,"status":r["status"],"remarks":r["remarks"],"display_name":r["display_name"]})),_=>missing+=1}}
 Ok(Json(json!({"test":test_ref(&mt["test"]),"revision":rev["revision"],"steps":merged,"missing":missing})))
}
#[derive(Deserialize)]struct Page{page:Option<u32>}
async fn audit(State(a):State<App>,h:HeaderMap,Query(p):Query<Page>)->Result<Json<Value>>{let off=p.page.unwrap_or(0).checked_mul(25).ok_or(Error(StatusCode::BAD_REQUEST,"Invalid page"))?.to_string();Ok(Json(a.table(token(&h)?,"audit_log",&[("select","id,event_type,module_name,test_name,display_name,created_at"),("order","created_at.desc"),("limit","25"),("offset",&off)]).await?))}
async fn home()->Html<&'static str>{Html(include_str!("index.html"))}
fn router(a:App)->Router{Router::new().route("/",get(home)).route("/health",get(||async{"ok"})).route("/api/login",post(login)).route("/api/dashboard",get(dashboard)).route("/api/modules/{name}",get(module)).route("/api/modules/{name}/tests/{test_id}",get(execution)).route("/api/audit",get(audit)).with_state(a)}
use jni::{JNIEnv,objects::{JClass,JString},sys::jint};
#[no_mangle]
pub extern "system" fn Java_com_testpro_rustapp_MainActivity_startServer(mut env:JNIEnv,_class:JClass,supabase:JString,key:JString,worker:JString)->jint{
 fn launch(supabase:String,key:String,worker:String)->std::result::Result<i32,Box<dyn std::error::Error>>{
 for v in [&supabase,&worker]{let u=reqwest::Url::parse(v)?;if u.scheme()!="https"||!u.username().is_empty()||u.password().is_some()||u.host_str().is_none(){return Err("HTTPS required".into());}}
 let a=App{http:Client::builder().timeout(Duration::from_secs(60)).redirect(reqwest::redirect::Policy::none()).build()?,supabase:supabase.trim_end_matches('/').to_owned(),key,worker};
 let listener=std::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST,0))?;listener.set_nonblocking(true)?;let port=listener.local_addr()?.port() as i32;
 let runtime=tokio::runtime::Builder::new_multi_thread().enable_all().build()?;
 std::thread::Builder::new().name("testpro-rust".into()).spawn(move||{runtime.block_on(async move{if let Ok(l)=tokio::net::TcpListener::from_std(listener){let _=axum::serve(l,router(a)).await;}});})?;
 Ok(port)
 }
 let values=(||->jni::errors::Result<(String,String,String)>{Ok((env.get_string(&supabase)?.into(),env.get_string(&key)?.into(),env.get_string(&worker)?.into()))})();
 match values{Ok((s,k,w))=>launch(s,k,w).unwrap_or(-1),Err(_)=>-1}
}
 
// Native export integrity: validate supported report formats, sanitize filename,
// return a SHA-256 digest of the exact bytes passed to Android's document picker.
fn safe_report(name: &str, data: &[u8]) -> Option<(String,String)> {
 use sha2::{Digest,Sha256};
 if data.is_empty() || data.len()>32*1024*1024 { return None; }
 let ext=name.rsplit_once('.')?.1.to_ascii_lowercase();
 if !matches!(ext.as_str(),"pdf"|"doc"|"docx"|"csv"|"json"|"zip"|"xlsx"|"txt") { return None; }
 if ext=="pdf" && !data.starts_with(b"%PDF-") { return None; }
 if matches!(ext.as_str(),"docx"|"zip"|"xlsx") && !data.starts_with(b"PK") { return None; }
 let stem=name.rsplit_once('.')?.0;
 let stem:String=stem.chars().take(100).map(|c|if c.is_ascii_alphanumeric()||matches!(c,'_'|'-'|' '){c}else{'_'}).collect();
 let stem=stem.trim();let stem=if stem.is_empty(){"TestPro"}else{stem};
 Some((format!("{stem}.{ext}"),format!("{:x}",Sha256::digest(data))))
}
#[no_mangle]
pub extern "system" fn Java_com_testpro_rustapp_MainActivity_validateExport(mut env:JNIEnv,_class:JClass,name:JString,bytes:jni::objects::JByteArray)->jni::sys::jstring {
 let result=(||->Option<String>{let name:String=env.get_string(&name).ok()?.into();let data=env.convert_byte_array(&bytes).ok()?;let (name,hash)=safe_report(&name,&data)?;Some(json!({"name":name,"sha256":hash}).to_string())})();
 match result.and_then(|s|env.new_string(s).ok()){Some(s)=>s.into_raw(),None=>std::ptr::null_mut()}
}
#[cfg(test)]
mod export_tests {
 use super::*;
 #[test] fn validates_pdf_and_sanitizes(){let (n,h)=safe_report("../bad.pdf",b"%PDF-example").unwrap();assert_eq!(n,"___bad.pdf");assert_eq!(h.len(),64);assert!(safe_report("bad.pdf",b"wrong").is_none());assert!(safe_report("bad.exe",b"wrong").is_none());}
}
