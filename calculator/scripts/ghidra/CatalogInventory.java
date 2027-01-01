// Inspect catalog record counts in an authorized local update.
// Only measurements are logged. No command text or OS code is exported.
//@category TI
import ghidra.app.script.GhidraScript;
import java.io.*;
import java.nio.*;
import java.util.*;
import java.util.zip.*;
import java.security.MessageDigest;

public class CatalogInventory extends GhidraScript {
    private int references(byte[] body) throws Exception {
        ByteBuffer data=ByteBuffer.wrap(body).order(ByteOrder.LITTLE_ENDIAN);
        int n=data.getInt();
        if (n<1 || n>2048) throw new IOException("Invalid string count");
        data.getInt();
        for (int i=0;i<n;i++) {
            int size=data.getInt();
            if (size<0 || size>8192 || size>data.remaining()) throw new IOException("Invalid string length");
            data.position(data.position()+size);
        }
        if (data.hasRemaining()) throw new IOException("Unknown table tail");
        return n;
    }
    public void run() throws Exception {
        var paths=List.of("ctlg/all","ctlg/math","ctlg/units","ctlg/2dtemplates","ctlg/strings","math/strings");
        Map<String,byte[]> parts=new LinkedHashMap<>();
        for (var name:paths) parts.put("phoenix/"+name.replace("/","/locales/en/")+".res",null);
        try (var pkg=new ZipFile(new File(currentProgram.getExecutablePath()))) {
            for (var member:List.of("resources.zip","embedresources.zip")) {
                var e=pkg.getEntry(member);
                if (e==null || e.getSize()>8*1024*1024) throw new IOException("Missing display resources");
                try (var zip=new ZipInputStream(pkg.getInputStream(e))) {
                    ZipEntry entry;
                    for (int i=0;i<1024 && (entry=zip.getNextEntry())!=null;i++) {
                        monitor.checkCancelled();
                        if (!parts.containsKey(entry.getName())) continue;
                        var content=zip.readNBytes(65537);
                        if (content.length>65536 || parts.put(entry.getName(),content)!=null)
                            throw new IOException("Invalid catalog member");
                    }
                }
            }
        }
        if (parts.containsValue(null)) throw new IOException("Incomplete catalog");
        var checksum=MessageDigest.getInstance("SHA-256");
        var sections=new ArrayList<>(parts.values());
        int labels=references(sections.get(4)), tokens=references(sections.get(5));
        var counts=new LinkedHashMap<String,Integer>();
        for (int i=0;i<4;i++) {
            var tab=ByteBuffer.wrap(sections.get(i)).order(ByteOrder.LITTLE_ENDIAN);
            int n=tab.getInt();
            if (n<=0 || n>1024 || (54+n*12)!=tab.capacity()) throw new IOException("Invalid row count");
            counts.put(paths.get(i),n);
            for (int k=0;k<n;k++) {
                tab.position(54+12*k);
                int token=Short.toUnsignedInt(tab.getShort());
                int name=Short.toUnsignedInt(tab.getShort());
                int syntax=Short.toUnsignedInt(tab.getShort());
                int category=Short.toUnsignedInt(tab.getShort());
                if (token>=tokens || syntax>=labels || (i!=3 && (name>=labels || category>=labels)))
                    throw new IOException("Invalid catalog reference");
            }
        }
        for (var data:sections) checksum.update(data);
        println("Catalog "+currentProgram.getName()+" labels="+labels+" tokens="+tokens+" "+counts+
            " sha256="+HexFormat.of().formatHex(checksum.digest()));
    }
}
