// WebKit may fail to buffer a whole 132 MiB in-memory File at once.
// Read in bounded pieces and return just one transferable ArrayBuffer.
export async function readBinary(blob,progress) {
  const part=8*1024*1024;
  if (blob.size<=part) return blob.arrayBuffer();
  const result=new Uint8Array(blob.size);
  for (let offset=0;offset<blob.size;offset+=part) {
    const bytes=await blob.slice(offset,offset+part).arrayBuffer();
    if (bytes.byteLength!==Math.min(part,blob.size-offset)) throw Error('The selected file could not be read completely.');
    result.set(new Uint8Array(bytes),offset);
    progress?.(Math.round((offset+bytes.byteLength)*100/blob.size));
  }
  return result.buffer;
}
