// The primary entry uses the original record names so older installations
// open in place without copying their flash or changing encryption context.
export const primary='main';
export const fields=['kit','rom','flash','snapshot','recovery'];
export const systemId=id=>id===primary||typeof id==='string'&&/^[a-f0-9]{24}$/.test(id);
export function newSystemId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
}
export function systemKey(id,name) {
  if (!systemId(id)||!fields.includes(name)) throw Error('Unknown saved calculator.');
  return id===primary?name:'systems:'+id+':'+name;
}
export function systemData(id,files) {
  return Object.fromEntries(Object.entries(files).map(([name,value])=>[systemKey(id,name),value]));
}
export function nameSystem(name) {
  name=String(name??'').trim();
  if (name.length>32||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name))
    throw Error('Use up to 32 plain characters for the calculator name.');
  return name;
}
export function systemInfo(kit={}) {
  const {product,size,date,backup,previous}=kit;
  if (!Number.isInteger(product)||!Number.isInteger(size)||size<=0) throw Error('Invalid saved calculator metadata.');
  const name=nameSystem(kit.name);
  const version=typeof kit.version==='string'&&/^\d{1,4}(?:\.\d{1,6}){2,3}$/.test(kit.version)?kit.version:'';
  return {product,size,date,name,version,ndless:kit.ndless===true,
    ...(Number.isFinite(backup)?{backup,previous}:{}),
    ...(kit.sent?{sent:String(kit.sent).slice(0,24)}:{})};
}
export const startupValue=(value,kits)=>['last','builtin','ask'].includes(value)||kits.has(value)?value:'last';
export async function loadSystems(storage) {
  const [ids,slot,option]=await Promise.all([storage.systemIds(),storage.get('slot'),storage.get('startup')]);
  const kits=new Map();
  for (const id of [primary,...ids]) {
    if (!systemId(id)) continue;
    const raw=await storage.get(systemKey(id,'kit'));
    if (raw) kits.set(id,systemInfo(raw));
  }
  return {kits,slot:kits.has(slot)?slot:kits.keys().next().value??primary,startup:startupValue(option,kits)};
}
