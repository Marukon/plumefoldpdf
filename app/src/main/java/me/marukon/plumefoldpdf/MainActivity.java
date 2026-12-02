package me.marukon.plumefoldpdf;

import android.app.*;
import android.os.*;
import android.content.*;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net", HOME="https://"+HOST+"/index.html";
    private static final int PICK=21, SAVE=22;
    private IncomingFiles inbox;
    private FrameLayout container;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private final Output output=new Output();
    private File staged;
    private String title,mime;
    private boolean pickingFolder; // A system save dialog owns the staged PDF/ZIP until it returns.
    private long lastBackAt;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        inbox=new IncomingFiles(getContentResolver());if(state==null)receive(getIntent());else inbox.restore(state);
        if(Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
        container=new FrameLayout(this);
        web=new WebView(this);
        container.addView(web,new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT));
        container.setOnApplyWindowInsetsListener((v,i)->{
            if(Build.VERSION.SDK_INT>=30){
                android.graphics.Insets a=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(a.left,a.top,a.right,a.bottom);
                return WindowInsets.CONSUMED;
            }
            return i;
        });
        setContentView(container);
        applyTheme();
        WebSettings s=web.getSettings();if(Build.VERSION.SDK_INT>=33)s.setAlgorithmicDarkeningAllowed(false);s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();String p=u.getPath();
                if("https".equals(u.getScheme())&&HOST.equals(u.getHost())&&p!=null&&p.matches("/[A-Za-z0-9_./-]+")&&!p.contains("..")){
                    try{if(p.startsWith("/incoming/"))return inbox.read(p.substring(10));
                        String type=p.endsWith(".svg")?"image/svg+xml":p.endsWith(".js")||p.endsWith(".mjs")?"application/javascript":p.endsWith(".wasm")?"application/wasm":p.endsWith(".css")?"text/css":p.endsWith(".html")?"text/html":"application/octet-stream";
                        return new WebResourceResponse(type,type.startsWith("text")?"UTF-8":null,getAssets().open(p.substring(1)));
                    }catch(IOException|SecurityException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams fp){
                if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"application/pdf","image/*"}).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,fp.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try{startActivityForResult(i,PICK);}catch(ActivityNotFoundException e){chooser=null;cb.onReceiveValue(null);android.widget.Toast.makeText(MainActivity.this,"未找到系统文件选择器。",android.widget.Toast.LENGTH_LONG).show();}
                return true;
            }
        });
        if(state!=null&&state.getString("stage")!=null){staged=new File(getCacheDir(),state.getString("stage"));title=state.getString("name");mime=state.getString("mime");pickingFolder=staged.isFile();}
        web.addJavascriptInterface(output,"FolioFiles");web.loadUrl(HOME);
    }
    @Override protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);inbox.save(b);if(pickingFolder&&staged!=null){b.putString("stage",staged.getName());b.putString("name",title);b.putString("mime",mime);}}
    private boolean night(){return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES;}
    private int workspaceColor(){
        if(Build.VERSION.SDK_INT>=31)return getColor(night()?android.R.color.system_neutral1_900:android.R.color.system_neutral1_10);
        return getColor(R.color.workspace);
    }
    private String hex(int color){return String.format(Locale.ROOT,"#%06X",color&0xFFFFFF);}
    private void applyTheme(){
        int bg=workspaceColor();
        getWindow().setStatusBarColor(bg);getWindow().setNavigationBarColor(bg);
        if(container!=null)container.setBackgroundColor(bg);
        if(web!=null)web.setBackgroundColor(bg);
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController ic=getWindow().getInsetsController();
            if(ic!=null){int mask=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;ic.setSystemBarsAppearance(night()?0:mask,mask);}
        }else{
            View decor=getWindow().getDecorView();int mask=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility((decor.getSystemUiVisibility()&~mask)|(night()?0:mask));
        }
    }
    @Override public void onConfigurationChanged(android.content.res.Configuration c){super.onConfigurationChanged(c);applyTheme();web.evaluateJavascript("window.updatePlumeTheme?.()",null);}
    private void receive(Intent i){try{inbox.accept(i);}catch(RuntimeException e){android.widget.Toast.makeText(this,"无法读取传入文件，请从工作台添加。",android.widget.Toast.LENGTH_LONG).show();}}
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);receive(i);web.evaluateJavascript("window.importSharedFiles?.()",null);}
    public final class Output {
        @JavascriptInterface public boolean isNight(){return night();}
        @JavascriptInterface public String systemPalette(){
            if(Build.VERSION.SDK_INT<31)return "";
            boolean dark=night();
            try{
                JSONObject o=new JSONObject();
                if(dark){
                    o.put("paper",hex(getColor(android.R.color.system_neutral1_900)));
                    o.put("ink",hex(getColor(android.R.color.system_neutral1_100)));
                    o.put("muted",hex(getColor(android.R.color.system_neutral2_200)));
                    o.put("green",hex(getColor(android.R.color.system_accent1_200)));
                    o.put("mint",hex(getColor(android.R.color.system_accent1_700)));
                    o.put("line",hex(getColor(android.R.color.system_neutral2_700)));
                    o.put("rust",hex(getColor(android.R.color.system_accent3_200)));
                    o.put("surface",hex(getColor(android.R.color.system_neutral1_800)));
                    o.put("control",hex(getColor(android.R.color.system_neutral2_800)));
                    o.put("well",hex(getColor(android.R.color.system_neutral2_800)));
                    o.put("on-accent",hex(getColor(android.R.color.system_accent1_800)));
                    o.put("nav-bg",hex(getColor(android.R.color.system_neutral1_900)));
                    o.put("empty-bg",hex(getColor(android.R.color.system_neutral2_800)));
                    o.put("chip-bg",hex(getColor(android.R.color.system_accent1_700)));
                    o.put("chip-ink",hex(getColor(android.R.color.system_accent1_100)));
                    o.put("selection-bg",hex(getColor(android.R.color.system_accent1_700)));
                    o.put("selection-border",hex(getColor(android.R.color.system_accent1_300)));
                    o.put("notice-bg",hex(getColor(android.R.color.system_accent1_100)));
                    o.put("notice-ink",hex(getColor(android.R.color.system_neutral1_900)));
                    o.put("stage-bg",hex(getColor(android.R.color.system_neutral1_900)));
                }else{
                    o.put("paper",hex(getColor(android.R.color.system_neutral1_10)));
                    o.put("ink",hex(getColor(android.R.color.system_neutral1_900)));
                    o.put("muted",hex(getColor(android.R.color.system_neutral2_700)));
                    o.put("green",hex(getColor(android.R.color.system_accent1_600)));
                    o.put("mint",hex(getColor(android.R.color.system_accent1_100)));
                    o.put("line",hex(getColor(android.R.color.system_neutral2_200)));
                    o.put("rust",hex(getColor(android.R.color.system_accent3_600)));
                    o.put("surface",hex(getColor(android.R.color.system_neutral1_0)));
                    o.put("control",hex(getColor(android.R.color.system_neutral1_50)));
                    o.put("well",hex(getColor(android.R.color.system_neutral2_100)));
                    o.put("on-accent",hex(getColor(android.R.color.system_neutral1_0)));
                    o.put("nav-bg",hex(getColor(android.R.color.system_neutral1_10)));
                    o.put("empty-bg",hex(getColor(android.R.color.system_accent1_50)));
                    o.put("chip-bg",hex(getColor(android.R.color.system_accent1_100)));
                    o.put("chip-ink",hex(getColor(android.R.color.system_accent1_800)));
                    o.put("selection-bg",hex(getColor(android.R.color.system_accent1_700)));
                    o.put("selection-border",hex(getColor(android.R.color.system_accent1_700)));
                    o.put("notice-bg",hex(getColor(android.R.color.system_neutral1_800)));
                    o.put("notice-ink",hex(getColor(android.R.color.system_neutral1_50)));
                    o.put("stage-bg",hex(getColor(android.R.color.system_neutral2_100)));
                }
                return o.toString();
            }catch(Exception e){return "";}
        }
        @JavascriptInterface public String sharedFiles(){return inbox.peek();}
        @JavascriptInterface public void finishImport(String first){inbox.finish(first);}
        private OutputStream stream;private long remain;
        @JavascriptInterface public synchronized String begin(String name,String type,long size){
            if(pickingFolder||stream!=null)return "上一个保存任务尚未结束。";
            if(size<=0||(!"application/pdf".equals(type)&&!"application/zip".equals(type)))return "输出无效。";
            try{staged=File.createTempFile("folio-", ".part",getCacheDir());stream=new BufferedOutputStream(new FileOutputStream(staged));remain=size;title=name.replaceAll("[\\\\/\\p{Cntrl}]","_");mime=type;return "";}catch(Exception e){reset();return e.toString();}
        }
        @JavascriptInterface public synchronized String append(String encoded){
            try{if(stream==null||encoded.length()>100000)throw new IOException("输出分块无效");byte[] b=Base64.decode(encoded,Base64.NO_WRAP);if(b.length>remain)throw new IOException("输出长度有误");stream.write(b);remain-=b.length;return "";}catch(Exception e){reset();return e.toString();}
        }
        @JavascriptInterface public synchronized String finish(){
            try{if(stream==null||remain!=0)throw new IOException("输出尚未完整");stream.close();stream=null;pickingFolder=true;
                runOnUiThread(()->{try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,title),SAVE);}catch(Exception e){done(e.toString(),false);}});return "";
            }catch(Exception e){reset();return e.toString();}
        }
        synchronized void reset(){try{if(stream!=null)stream.close();}catch(IOException ignored){}stream=null;if(staged!=null)staged.delete();staged=null;pickingFolder=false;}
    }
    @Override protected void onActivityResult(int req,int code,Intent data){
        super.onActivityResult(req,code,data);
        if(req==PICK){if(chooser==null)return;LinkedHashSet<Uri> uris=new LinkedHashSet<>();
            if(code==RESULT_OK&&data!=null){if(data.getClipData()!=null)for(int i=0;i<data.getClipData().getItemCount();i++)uris.add(data.getClipData().getItemAt(i).getUri());else if(data.getData()!=null)uris.add(data.getData());}
            uris.removeIf(u->u==null||!"content".equals(u.getScheme()));chooser.onReceiveValue(uris.isEmpty()?null:uris.toArray(new Uri[0]));chooser=null;
        }else if(req==SAVE){
            if(code!=RESULT_OK||data==null||data.getData()==null){done("已取消保存",false);return;}
            Uri uri=data.getData();if(!"content".equals(uri.getScheme())||staged==null){done("未收到可写文件，请重新保存。",false);return;}new Thread(()->publish(uri),"folio-export").start();
        }
    }
    private void publish(Uri dst){
        // ACTION_CREATE_DOCUMENT grants the newly created file, not its parent directory.
        boolean empty=false,writing=false;
        try{
            try(Cursor metadata=getContentResolver().query(dst,new String[]{android.provider.OpenableColumns.SIZE},null,null,null)){
                if(metadata!=null&&metadata.moveToFirst()&&!metadata.isNull(0)){long size=metadata.getLong(0);
                    if(size>0){done("目标文件已有内容，请另取文件名。",false);return;}empty=(size==0);}
            }catch(UnsupportedOperationException ignored){}
            try(InputStream in=new FileInputStream(staged);OutputStream out=getContentResolver().openOutputStream(dst,"w")){
                if(out==null)throw new IOException("无法写入所选位置");writing=true;byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);
            }
            String saved=title;try(Cursor c=getContentResolver().query(dst,new String[]{DocumentsContract.Document.COLUMN_DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())saved=c.getString(0);}catch(RuntimeException ignored){}
            final String exportedMime=mime;
            done("已保存："+saved,true);
            runOnUiThread(()->openExported(dst,exportedMime));
        }catch(Exception e){boolean removed=false;if(writing&&empty)try{removed=DocumentsContract.deleteDocument(getContentResolver(),dst);}catch(Exception ignored){}
            done("保存失败："+e.getMessage()+(writing&&!removed?"。请检查并移除不完整的输出。":"。可重新另存。"),false);}
    }
    private void openExported(Uri dst,String type){
        if(dst==null||type==null)return;
        try{
            Intent view=new Intent(Intent.ACTION_VIEW).setDataAndType(dst,type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(view);
        }catch(ActivityNotFoundException ignored){
        }catch(RuntimeException ignored){}
    }
    private void done(String msg,boolean ok){runOnUiThread(()->{output.reset();if(!isDestroyed())web.evaluateJavascript("window.folioSaved?.("+JSONObject.quote(msg)+","+ok+")",null);});}
    @Override public void onBackPressed(){web.evaluateJavascript("window.folioBack?.()===true",s->{
        if("true".equals(s))return;
        long now=SystemClock.uptimeMillis();
        if(now-lastBackAt>2000){
            lastBackAt=now;
            android.widget.Toast.makeText(this,"再按一次返回退出",android.widget.Toast.LENGTH_SHORT).show();
        }else finish();
    });}
    @Override protected void onDestroy(){if(chooser!=null)chooser.onReceiveValue(null);web.removeJavascriptInterface("FolioFiles");web.destroy();super.onDestroy();}
}