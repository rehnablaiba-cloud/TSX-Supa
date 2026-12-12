package com.testpro.rustapp;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.webkit.JavaScriptReplyProxy;
import org.json.JSONObject;
import java.io.*;
import java.util.Collections;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

public final class MainActivity extends Activity {
 private static final String HOST="tsx-supa.vercel.app";
 private static final String ORIGIN="https://"+HOST;
 private static final int PICK=41,SAVE=42,MAX=32*1024*1024;
 static { System.loadLibrary("testpro_rust"); }
 private static native String validateExport(String name,byte[] bytes);
 private WebView web;
 private ValueCallback<Uri[]> fileCallback;
 private final ExecutorService io=Executors.newSingleThreadExecutor();
 private byte[] pendingBytes;
 private String pendingMime,pendingHash;
 private JavaScriptReplyProxy pendingReply;
 private boolean exportBusy=false;
 @Override public void onCreate(Bundle saved){
  super.onCreate(saved);
  getWindow().setStatusBarColor(Color.rgb(17,24,39));
  getWindow().setNavigationBarColor(Color.rgb(17,24,39));
  FrameLayout root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(17,24,39));
  if(Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   root.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return WindowInsets.CONSUMED;
   });
  }
  web=new WebView(this);root.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(root);root.requestApplyInsets();
  WebViewAssetLoader loader=new WebViewAssetLoader.Builder().setDomain(HOST)
   .addPathHandler("/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);
  s.setJavaScriptCanOpenWindowsAutomatically(false);
  if(Build.VERSION.SDK_INT>=26)s.setSafeBrowsingEnabled(true);
  CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();if(local(u))return false;
    if(r.isForMainFrame()&&"https".equals(u.getScheme())&&r.hasGesture()){
     new AlertDialog.Builder(MainActivity.this).setMessage("Open this link in your browser?").setNegativeButton("Cancel",null).setPositiveButton("Open",(d,w)->{try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}}).show();
    }
    return true;
   }
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();if(!local(u))return null;
    String p=u.getPath();if(p==null||p.equals("/"))u=Uri.parse(ORIGIN+"/index.html");
    WebResourceResponse res=loader.shouldInterceptRequest(u);
    if(res!=null&&res.getData()!=null)return res;
    return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
   }
   @Override public void onReceivedSslError(WebView v,SslErrorHandler h,android.net.http.SslError e){h.cancel();}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=cb;
    try{startActivityForResult(params.createIntent(),PICK);return true;}catch(Exception e){fileCallback=null;cb.onReceiveValue(null);return true;}
   }
  });
  if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
   WebViewCompat.addWebMessageListener(web,"TestProNative",Collections.singleton(ORIGIN),(v,message,origin,main,reply)->{
    if(!main||!local(origin))return;
    try{
     String raw=message.getData();if(raw==null||raw.length()>MAX*4/3+8192)throw new Exception("Export too large");
     JSONObject obj=new JSONObject(raw);if(!"save".equals(obj.optString("type")))throw new Exception("Unknown request");
     if(exportBusy){reply(reply,false,"Another export is in progress");return;}
     exportBusy=true;
     String name=obj.getString("name"),data=obj.getString("data");
     io.execute(()->prepareExport(name,data,reply));
    }catch(Exception e){reply(reply,false,"Invalid export request");}
   });
  }else{Toast.makeText(this,"Update Android System WebView to enable native export.",Toast.LENGTH_LONG).show();}
  web.loadUrl(ORIGIN+"/");
 }
 private static boolean local(Uri u){return "https".equals(u.getScheme())&&HOST.equalsIgnoreCase(u.getHost())&&(u.getPort()==-1||u.getPort()==443);}
 private void prepareExport(String name,String data,JavaScriptReplyProxy reply){
  try{
   byte[] bytes=Base64.decode(data,Base64.DEFAULT);
   if(bytes.length>MAX)throw new Exception("too large");
   String validated=validateExport(name,bytes);if(validated==null)throw new Exception("invalid format");
   JSONObject meta=new JSONObject(validated);String safe=meta.getString("name"),hash=meta.getString("sha256");
   runOnUiThread(()->{
    pendingBytes=bytes;pendingHash=hash;pendingReply=reply;pendingMime=mime(safe);
    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(pendingMime).putExtra(Intent.EXTRA_TITLE,safe);
    try{startActivityForResult(intent,SAVE);}catch(Exception e){clearExport();reply(reply,false,"No document picker available");}
   });
  }catch(Exception e){runOnUiThread(()->{exportBusy=false;reply(reply,false,"Report is invalid or exceeds 32 MB");});}
 }
 private static String mime(String f){
  if(f.endsWith(".pdf"))return "application/pdf";
  if(f.endsWith(".docx"))return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if(f.endsWith(".doc"))return "application/msword";
  if(f.endsWith(".xlsx"))return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if(f.endsWith(".csv"))return "text/csv";if(f.endsWith(".json"))return "application/json";if(f.endsWith(".zip"))return "application/zip";return "text/plain";
 }
 private void clearExport(){pendingBytes=null;pendingReply=null;pendingMime=null;pendingHash=null;exportBusy=false;}
 private static void reply(JavaScriptReplyProxy r,boolean ok,String message){if(r==null)return;try{r.postMessage(new JSONObject().put("ok",ok).put("message",message).toString());}catch(Exception ignored){}}
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==PICK){if(fileCallback!=null){fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));fileCallback=null;}return;}
  if(request!=SAVE)return;
  JavaScriptReplyProxy r=pendingReply;byte[] bytes=pendingBytes;String type=pendingMime,hash=pendingHash;
  if(result!=RESULT_OK||data==null||data.getData()==null||bytes==null){clearExport();reply(r,false,"Save cancelled");return;}
  Uri uri=data.getData();
  io.execute(()->{
   boolean ok=false;try(OutputStream out=getContentResolver().openOutputStream(uri,"w")){if(out==null)throw new IOException();out.write(bytes);out.flush();ok=true;}catch(Exception ignored){}
   final boolean saved=ok;runOnUiThread(()->{clearExport();reply(r,saved,saved?"Report saved. SHA-256: "+hash:"Unable to save report");if(saved)new AlertDialog.Builder(this).setTitle("Report saved").setMessage("SHA-256\n"+hash).setNegativeButton("Done",null).setPositiveButton("Share",(d,w)->{try{Intent send=new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);send.setClipData(android.content.ClipData.newRawUri("TestPro report",uri));startActivity(Intent.createChooser(send,"Share report"));}catch(Exception e){Toast.makeText(this,"No sharing app available",Toast.LENGTH_SHORT).show();}}).show();});
  });
 }
 @Override public void onBackPressed(){if(web!=null)web.evaluateJavascript("window.dispatchEvent(new Event('testpro-native-back'))",null);}
 @Override protected void onDestroy(){if(fileCallback!=null)fileCallback.onReceiveValue(null);if(web!=null){web.destroy();web=null;}io.shutdown();super.onDestroy();}
}