package com.testpro.rustapp;
import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.util.Base64;
import android.webkit.*;
import android.widget.*;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
public final class MainActivity extends Activity {
 static { System.loadLibrary("testpro_rust"); }
 private static native int startServer(String supabase,String key,String worker);
 private static int port=0;
 private WebView web;
 private static final String WORKER="https://shrill-thunder-6fdf.rehnab-rk.workers.dev";
 @Override public void onCreate(Bundle saved) {
  super.onCreate(saved);
  if(port>0){showWeb();return;}
  android.content.SharedPreferences prefs=getSharedPreferences("public_config",MODE_PRIVATE);
  LinearLayout root=new LinearLayout(this);root.setOrientation(1);
  int pad=(int)(20*getResources().getDisplayMetrics().density);root.setPadding(pad,pad,pad,pad);
  TextView title=new TextView(this);title.setText("TestPro Rust");title.setTextSize(28);root.addView(title);
  TextView desc=new TextView(this);desc.setText("Read-only Android preview. Enter the existing Supabase URL and public anon/publishable key. Never enter a service-role key.");root.addView(desc);
  EditText url=new EditText(this);url.setSingleLine();url.setHint("https://project.supabase.co");url.setText(prefs.getString("url",""));root.addView(url);
  EditText key=new EditText(this);key.setSingleLine();key.setHint("Public anon / publishable key");key.setText(prefs.getString("key",""));root.addView(key);
  Button start=new Button(this);start.setText("Open TestPro");root.addView(start);
  TextView status=new TextView(this);root.addView(status);
  ScrollView scroll=new ScrollView(this);scroll.addView(root);setContentView(scroll);
  start.setOnClickListener(v->{
   String u=url.getText().toString().trim(),k=key.getText().toString().trim();Uri parsed=Uri.parse(u);
   if(!"https".equals(parsed.getScheme())||parsed.getHost()==null||parsed.getUserInfo()!=null||parsed.getQuery()!=null||parsed.getFragment()!=null||!(parsed.getPath()==null||parsed.getPath().isEmpty()||parsed.getPath().equals("/"))||!publicKey(k)){status.setText("Enter a valid HTTPS project URL and public key.");return;}
   start.setEnabled(false);status.setText("Starting Rust engine…");
   new Thread(()->{int result=startServer(u,k,WORKER);runOnUiThread(()->{if(result<=0){status.setText("Could not start Rust engine.");start.setEnabled(true);return;}port=result;prefs.edit().putString("url",u).putString("key",k).apply();showWeb();});}).start();
  });
 }
 private static boolean publicKey(String value){
  if(value.startsWith("sb_publishable_"))return value.length()>20;
  try{String[] parts=value.split("\\.");if(parts.length!=3)return false;String claims=new String(Base64.decode(parts[1],Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING),StandardCharsets.UTF_8);return "anon".equals(new JSONObject(claims).optString("role"));}catch(Exception e){return false;}
 }
 private void showWeb(){
  web=new WebView(this);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(false);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setCacheMode(WebSettings.LOAD_NO_CACHE);
  web.setWebViewClient(new WebViewClient(){
   private boolean local(Uri u){return "http".equals(u.getScheme())&&"127.0.0.1".equals(u.getHost())&&u.getPort()==port;}
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return !local(req.getUrl());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){if(local(req.getUrl()))return null;return new WebResourceResponse("text/plain","UTF-8",new java.io.ByteArrayInputStream(new byte[0]));}
  });setContentView(web);web.loadUrl("http://127.0.0.1:"+port+"/");
 }
 @Override protected void onDestroy(){if(web!=null){web.destroy();web=null;}super.onDestroy();}
}