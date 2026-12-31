// Public catalogue metadata only, checked against original package manifests.
// https://tiplanet.org/forum/archives_list.php?cat=OS+Nspire
// The fingerprints support local matching. Only the guest authenticates an OS.
const releases = [
  ['tct2','6.4.0.74',5085820,14491334,'35d6723f52f0c3d62d2835ceb86dfbd3118780b09722f87513560cab800f2dfc'],
  ['tct2','6.3.0.119',4825502,14480697,'fc9427f3944629dbb0b30a7fb22079d639538b7435d552292cc1643ac1e71796'],
  ['tct2','6.2.0.333',4028648,14478750,'4f2680632301fb0dc514261ed7756b9421d770bd70d9954cdf1949fc6dcff3b4'],
  ['tct2','6.0.3.374',3238788,14427484,'35a65f60b47df375be70d31cff24ce6a59f22b4c7dbed6d07be5c01f26ca9ff2'],
  ['tct2','5.4.0.259',2859219,14416768,'d50b70c1b6fcb272abb557ba1fcad56ba1804070a2ff49e7d494c3a599f96529'],
  ['tct2','5.4.0.257',2836016,14416760,'d38b987c3b76d951ccef666ca8b7aa811d6672c7fb229259edf075df70df840c'],
  ['tct2','5.3.2.129',2788609,14417252,'c95778d41dfddc71e823bac21f8d9bdc6ca59e953562be330de8f317051af1d6'],
  ['tct2','5.3.0.564',2718793,14413409,'d54500c996481e3c79244f0e5828ebe23f4a0b077e4f79ed4b9873351ec482e5'],
  ['tct2','5.2.0.771',2642413,14383655,'4d295f2e311d5fea7f8a314d84d89123f7a7afe87af5af4c22513b45ebf844cd'],
  ['tct2','5.1.3.73',2550801,13680050,'b9440c2fa83bd464f8e225df49641669de3236e7013d99216fd79202702ee5d2'],
  ['tct2','5.1.0.177',2295722,13666878,'c665f3424a8f04d8c568f1acf6838c91cae0c60f93cd1426321404e09eceb108'],
  ['tct2','5.0.0.1683',2027121,13628024,'46207361b4f87913a7ddfb30d102d30b97d5f54347161e69a620f7ed2e9ebc36'],
  ['tco2','6.4.0.74',5085818,14283403,'4ea892106c884a5dc2e4f6ab8f4cfdfe9477a275c64088570edec6e77d141b9e'],
  ['tco2','6.3.0.119',4825501,14272335,'1605cfb480a242880da2100cdcaa0c33ae3fc919a097681a5063fd45fa14d7f0'],
  ['tco2','6.2.0.333',4028638,14271889,'a9508516c0e82cf5ebba59bd4b34b77437dc1b8e3e1b3005dd4661de0c6559cd'],
  ['tco2','6.0.3.374',3238784,14220771,'f107c62cc4d762350845ba69f26870d34a1c7b9eb13fdc60e1cf3c9b941a80c3'],
  ['tco2','5.4.0.259',2859218,14211967,'66caae625dbbe441199399c49b6b3e54654e2a7f055d5913bc1ff34e2caa59d0'],
  ['tco2','5.4.0.257',2836018,14212303,'34248dca6f2ed5fda7e186001f00dad2fbdace6c07224bd5e8124f57f4cfeb4b'],
  ['tco2','5.3.2.129',2788608,14210464,'813e9204ae0a0399ece5e568c4494aa723fa2b61b68f0d4af144f837ea973439'],
  ['tco2','5.3.0.564',2718792,14209706,'3c719f36c46d24ad44bb70ec3d8f44ab9869c03687903856561888891313a6a7'],
  ['tco2','5.2.0.771',2642414,14180876,'9ad29e4c2ee66115cc0c3cee233593cdc5f0d144557e1a795f480064237b8deb'],
  ['tco2','5.1.3.73',2550794,13475370,'5c672e9c0cdba971bed66c68e8611e91539b1599d791d6c5e955519b96097a82'],
  ['tco2','5.1.0.177',2295720,13460009,'487aecfe3af92dd6399af80ffbbb9122153f2d14380f6f192dd4906eaa80f844'],
  ['tco2','5.0.0.1683',2027124,13425358,'abe0a52779192098325bb4ae050f19a7dff8f10e680990b903a283ba3dffc4a6'],
  ['tco2','5.0.0.1288',2733185,13430725,'0017718c38bbdd741c4cbbd0a93678ee2fa99d04d67299b977da18bc2c32e86c'],
  ['tco2','5.0.0.1006',5072608,13564132,'f4e617066292bffbed48b436a772c16d8752f7cccfd60dd36fc48a667ff93152'],
  ['tcc2','6.4.0.74',5085823,14544630,'7a7fea033432820d204d0daeec73fdbf64dfaed9e1d56bf55d47381e0d0d39a0'],
  ['tcc2','6.3.0.119',4825503,14534018,'9362fc7b8c2036c0ddefd6466c0832521ff92fb1be771fb6a5291c9758b83483'],
  ['tcc2','6.2.0.333',4028651,14532555,'417d6f93cc1cb902f0256eb77550c31050d790e5b25bf7db486808376cd237e3'],
  ['tcc2','6.0.3.374',3238790,14481955,'b2674bc12aec2f5cf4f3df2fd46b6559e8b9b3ffacb4c7870ad93a202b715c50'],
  ['tcc2','5.4.0.259',2859220,14470718,'eff0f2d71d3c2ebc7cc4ebb3968b0126e002a77dce5c2f085e6f7531e526c55b'],
  ['tcc2','5.4.0.257',2836015,14470710,'6f4eb657b6458945e38605b1513eb6a3b3c55a0aa33a98e6c0ce7c14a0b34359'],
  ['tcc2','5.3.2.129',2788610,14470321,'f9f9c9a2917538ea771683c83e0e9a0534354ccb6b4406ab7b151e4579ad8dd7'],
  ['tcc2','5.3.0.564',2718795,14466789,'d0d09deb6e764f17b4a7d211556adbb52a4fed5e3517763e1a6b4b1e449d3cd2'],
  ['tcc2','5.2.0.771',2642412,14438083,'34d5b2ba02df517baff4f4e0bfedd8a51d76b1950a3bd7dcad40ff4bf7fc63f4'],
  ['tcc2','5.1.3.73',2550810,13735495,'9416ad26fcdd1592dcb99f9890c5687aaf9d9fe746fa5194eaa0caa0870624a1'],
  ['tcc2','5.1.0.177',2295723,13720357,'eeb9ca783b02fe94f27abe4234992fec3ea041083dc94890462ad1004b3cf06b'],
  ['tcc2','5.0.0.1683',2027119,13681536,'ceb9093aa0b36187ac1eb0cc1662da3be0f3f43fefa53080442986ca4d2b6c34'],
  ['tcc2','5.0.0.1509',2734914,13681226,'6a6a1429fe2b03ce93d1165dd51ee316cca1bfa419ea20846c1709e05faac749'],
  ['tcc2','5.0.0.1407',5072604,13681890,'8055ae5415bfacd48106ebbd41afdbfda98ba99271d0035f5f711b2715cffe12'],
  ['tcc2','5.0.0.1372',5072607,12025706,'db2a1a9826ec08ff923ed362d006022ef62ad274d086426fe186b4978ebb0d92'],
  ['tcc2','5.0.0.1359',5072606,13681523,'c6ba6e75815e493b4913b3c104c2ffbc09154af4f06a2ab38bdc6f989872ed10'],
  ['tcc2','5.0.0.1288',2733189,13690676,'70d4ee4937d195d10d4dd83e0b2695235b34e3c45fd5b31f234341f66b5f7d60'],
];
export const versionList=releases.map(([ext,version,id,size,sha256])=>({
  ext,version,id,size,sha256,
  info:'https://tiplanet.org/forum/archives_voir.php?id='+id,
}));

// Only a release family match. Does not inspect installed software.
// https://ndless.me/ lists these under CX II / CX II-T.
export const ndlessVersions=['6.4.0.74','6.2.0.333','5.3.0.564','5.2.0.771'];
export const families={tco2:'CX II',tcc2:'CX II CAS',tct2:'CX II-T'};
export const extFor=product=>({28:'tcc2',29:'tco2',30:'tct2'})[product>>4];
export function releaseNumber(s='') {
  return s.replace(/^(\d+)\.(\d)(\d)\.(\d+)$/,'$1.$2.$3.$4');
}
export function versions(ext,compatible=false) {
  return versionList.filter(v=>v.ext===ext&&(!compatible||ndlessVersions.includes(v.version)));
}
export async function matchUpdate(update,expected) {
  const {ext,bytes}=update,version=releaseNumber(update.version);
  if (expected && (expected.ext!==ext || expected.version!==version))
    throw Error('This is '+families[ext]+' '+version+'. Select the '+families[expected.ext]+' '+expected.version+' file.');
  const record=versionList.find(v=>v.version===version&&v.ext===ext);
  if (!record || !globalThis.crypto?.subtle) return {version,record,match:null};
  const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  return {version,record,match:hash===record.sha256};
}
