package me.marukon.plumefoldpdf;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.webkit.WebResourceResponse;
import org.json.*;
import java.io.*;
import java.util.*;

/** Only transient content grants supplied by the system; paths are never exposed to the page. */
final class IncomingFiles {
    private final ContentResolver resolver;
    private final LinkedHashMap<String,Uri> files=new LinkedHashMap<>();
    private final ArrayDeque<List<String>> batches=new ArrayDeque<>();
    IncomingFiles(ContentResolver resolver){this.resolver=resolver;}
    synchronized void accept(Intent intent){
        String action=intent.getAction();
        LinkedHashSet<Uri> picked=new LinkedHashSet<>();
        if(Intent.ACTION_VIEW.equals(action))picked.add(intent.getData());
        else if(Intent.ACTION_SEND.equals(action)||Intent.ACTION_SEND_MULTIPLE.equals(action)){
            ClipData clip=intent.getClipData();
            if(clip!=null)for(int i=0;i<clip.getItemCount();i++)picked.add(clip.getItemAt(i).getUri());
            if(Intent.ACTION_SEND.equals(action)){Uri u=intent.getParcelableExtra(Intent.EXTRA_STREAM);picked.add(u);}
            else {ArrayList<Uri> list=intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);if(list!=null)picked.addAll(list);}
        }
        add(picked);
    }
    private void add(Collection<Uri> uris){
        List<String> batch=new ArrayList<>();for(Uri u:uris){if(u==null||!"content".equals(u.getScheme()))continue;String id=UUID.randomUUID().toString();files.put(id,u);batch.add(id);}
        if(!batch.isEmpty())batches.add(batch);
    }
    synchronized void save(Bundle b){int i=0;for(List<String> batch:batches){ArrayList<Uri> uris=new ArrayList<>();for(String k:batch)uris.add(files.get(k));b.putParcelableArrayList("shared."+i++,uris);}}
    synchronized void restore(Bundle b){for(int i=0;b.containsKey("shared."+i);i++)add(b.<Uri>getParcelableArrayList("shared."+i));}
    synchronized String peek(){
        List<String> group=batches.peek();if(group==null)return "[]";JSONArray result=new JSONArray();
        for(String k:group){Uri u=files.get(k);String mime=null,name=null;
            try{mime=resolver.getType(u);try(Cursor c=resolver.query(u,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())name=c.getString(0);}}catch(RuntimeException ignored){}
            if(name==null||name.isEmpty()){String ext=android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(mime==null?"":mime);name="导入文件"+(ext==null?"":"."+ext);}
            try{result.put(new JSONObject().put("key",k).put("name",name).put("type",mime==null?"application/octet-stream":mime));}catch(JSONException e){throw new IllegalStateException(e);}
        }return result.toString();
    }
    synchronized void finish(String first){List<String> batch=batches.peek();if(batch!=null&&batch.get(0).equals(first)){batches.remove();for(String k:batch)files.remove(k);}}
    WebResourceResponse read(String k) throws IOException {
        Uri u;synchronized(this){u=files.get(k);}if(u==null)throw new FileNotFoundException();
        InputStream in=resolver.openInputStream(u);if(in==null)throw new FileNotFoundException();
        return new WebResourceResponse("application/octet-stream",null,200,"OK",Collections.singletonMap("Cache-Control","no-store"),in);
    }
}