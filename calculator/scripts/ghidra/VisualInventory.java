// Report local CX II package display structure. Never run the installer or export resources.
//@category TI
import ghidra.app.script.GhidraScript;
import java.io.*;
import java.util.zip.*;
import java.util.*;
import java.util.regex.*;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

public class VisualInventory extends GhidraScript {
    private void report(String name,byte[] data) throws Exception {
        String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        String source=currentProgram.getName()+" "+name;
        println("Artwork "+source+" length="+data.length+" sha256="+hash);
        if (name.endsWith(".svg")) {
            String text=new String(data,StandardCharsets.UTF_8);
            Matcher keys=Pattern.compile("id=\"(KEY-[^\"]+)\"").matcher(text);
            Set<String> unique=new HashSet<>();
            while (keys.find()) unique.add(keys.group(1));
            println("Keypad "+source+" namedRegions="+unique.size()+" activeScreen="+text.contains("id=\"Display_Active_Area_Rectangle\""));
            return;
        }
        ByteBuffer b=ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
        int count=b.getInt(), payload=b.getInt(), origin=8+4*count;
        if(count<1 || count>1024 || payload<0 || origin+payload!=data.length) throw new IOException("Invalid directory size");
        Map<String,Integer> sizes=new TreeMap<>();
        for(int i=0;i<count;i++){
            int off=origin+b.getInt(8+4*i);
            int end=i==count-1?data.length:origin+b.getInt(12+4*i);
            if(off<origin || off>end-20 || end>data.length) throw new IOException("Invalid offset");
            int w=b.getInt(off), h=b.getInt(off+4);
            if(w<=0 || h<=0 || w>1024 || h>1024 || b.getInt(off+12)!=w*2 || b.getInt(off+16)!=0x10010) throw new IOException("Unsupported pixel format");
            int padding=end-off-20-w*h*3;
            if(padding<0 || padding>3) throw new IOException("Unexpected record length");
            sizes.merge(w+"x"+h,1,Integer::sum);
        }
        println("Icon table "+source+" count="+count+" shapes="+sizes);
    }
    public void run() throws Exception {
        try(ZipFile pkg=new ZipFile(new File(currentProgram.getExecutablePath()))){
            for (String member:List.of("resources.zip","embedresources.zip")) {
                ZipEntry e=pkg.getEntry(member);
                if(e==null || e.getSize()>8*1024*1024) continue;
                int count=0;
                try(ZipInputStream zip=new ZipInputStream(pkg.getInputStream(e))){
                    ZipEntry inner;
                    while((inner=zip.getNextEntry())!=null && ++count<=1024) {
                        monitor.checkCancelled();
                        String name=inner.getName();
                        if (name.equals("phoenix/syst/skins/skin04.svg") || name.equals("phoenix/syst/locales/en/iconsColor.res")) {
                            byte[] data=zip.readNBytes(1024*1024+1);
                            if (data.length>1024*1024) throw new IOException("Excess resource size");
                            report(name,data);
                            break;
                        }
                    }
                }
            }
        }
    }
}
