// Read-only package compatibility inventory. Treat the update as data, not executable code.
//@category TI
import ghidra.app.script.GhidraScript;
import java.util.zip.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
public class UpdateInventory extends GhidraScript {
    @Override
    public void run() throws Exception {
        String path = currentProgram.getExecutablePath();
        println("Package "+currentProgram.getName()+" bytes="+currentProgram.getMemory().getSize());
        try (ZipFile zip = new ZipFile(new File(path))) {
            var names = zip.entries();
            long offset = 0;
            int count=0;
            while (names.hasMoreElements()) {
                ZipEntry e = names.nextElement();
                String name = e.getName();
                var addr = currentProgram.getMinAddress().add(offset);
                if (getInt(addr)==0x04034b50) {
                    long body = offset+30+Short.toUnsignedInt(getShort(addr.add(26)))+Short.toUnsignedInt(getShort(addr.add(28)));
                    createLabel(addr,"part_"+name.replaceAll("[^A-Za-z0-9]","_"),true);
                    setPlateComment(addr, "ZIP entry "+name+"; payload begins at file position "+body);
                    offset = body+e.getCompressedSize();
                }
                println("Package member "+name+" bytes="+e.getSize()+" zip-method="+e.getMethod());
                if (name.equals("manifest.txt")) {
                    try (var r = new BufferedReader(new InputStreamReader(zip.getInputStream(e),StandardCharsets.US_ASCII))) {
                        println("Package OS identity "+r.readLine().strip()+" version="+r.readLine().strip()+" base="+r.readLine().strip());
                    }
                }
                if (name.endsWith(".zip")) {
                    int n=0,docs=0,locale=0; boolean boot1=false,flash=false;
                    try(var inner = new ZipInputStream(zip.getInputStream(e))) {
                        ZipEntry part;
                        while ((part = inner.getNextEntry()) != null) {
                            if (++n > 20000) break;
                            String file = part.getName().toLowerCase(Locale.ROOT);
                            if(file.endsWith(".tns")) docs++;
                            if(file.endsWith(".res")) locale++;
                            if(file.endsWith("boot1.img")) boot1=true;
                            if(file.endsWith("flash.img")) flash=true;
                        }
                    }
                    println("Package subarchive "+name+" entries="+n+" documents="+docs+" resources="+locale+" Boot1="+boot1+" flash="+flash);
                }
                count++;
            }
            println("Package summary entries="+count+" Boot1="+(zip.getEntry("boot1.img")!=null)+" flash="+(zip.getEntry("flash.img")!=null));
        }
    }
}
