export {sampleProject,sampleExploreData} from '@nodepath/mock-data';
export const DAY=86400000;
export const CHAINS={'stellar':'Stellar','1':'Ethereum','8453':'Base','42161':'Arbitrum','137':'Polygon'};
export function isStellarChain(chainId){return String(chainId)==='stellar';}
export function address(v,chainId='1'){
 if(isStellarChain(chainId)){
  const s=(v||'').trim().toUpperCase();
  if(!/^[CG][A-Z2-7]{55}$/.test(s))throw Error('Use a valid 56-character Stellar address (C… or G…).');
  return s;
 }
 if(!/^0x[0-9a-fA-F]{40}$/.test(v||''))throw Error('Use a valid 42-character EVM address.');
 return v.toLowerCase();
}
export function txHash(v,chainId='1'){
 const s=(v||'').trim();
 if(isStellarChain(chainId)){
  if(!/^(?:0x)?[0-9a-fA-F]{64}$/.test(s))throw Error('Invalid transaction hash.');
  return s.replace(/^0x/i,'').toLowerCase();
 }
 if(!/^0x[0-9a-fA-F]{64}$/.test(s))throw Error('Invalid transaction hash.');
 return s.toLowerCase();
}
export function filterProjectsByAge(projects,range='all'){
 if(range==='all')return projects;
 const bounds={'under-1-year':[0,365],'1-to-3-years':[365,1095],'3-plus-years':[1095,Infinity]}[range];
 if(!bounds)return[];
 return projects.filter(project=>Number.isFinite(project.ageDays)&&project.ageDays>=bounds[0]&&project.ageDays<bounds[1]);
}
export function projectInput(name,chainId,contract){if(!name.trim()||name.trim().length>80)throw Error('Use a project name of 1–80 characters.');if(!Object.hasOwn(CHAINS,chainId))throw Error('Choose a supported chain.');return{name:name.trim(),chainId:String(chainId),contract:address(contract,chainId)};}
export function parseCSV(text){if(text.length>1000000)throw Error('Use a CSV smaller than 1 MB.');const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(quoted)quoted=false;else if(cell==='')quoted=true;else throw Error('Malformed quoting.');}else if(!quoted&&c===','){row.push(cell);cell='';}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}else cell+=c;}if(quoted)throw Error('Unclosed CSV quote.');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;}
export function importCSV(text,p){const rows=parseCSV(text.replace(/^\uFEFF/,''));const header='chain_id,contract_address,wallet_address,transaction_hash,timestamp';if(!rows.length||rows[0].map(x=>x.trim()).join(',')!==header)throw Error('Required headers: '+header);if(rows.length<2)throw Error('CSV has no transaction rows.');if(rows.length>5001)throw Error('Import at most 5,000 rows at a time.');const seen=new Map();for(let i=1;i<rows.length;i++){try{if(rows[i].length!==5)throw Error('Expected 5 columns.');const [chain,contract,wallet,hash,date]=rows[i].map(x=>x.trim());if(chain!==p.chainId||address(contract,p.chainId)!==p.contract)throw Error('Chain and contract must match the project.');const normalizedHash=txHash(hash,p.chainId);if(!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error('Use an ISO timestamp with timezone.');const timestamp=Date.parse(date);if(timestamp<0||timestamp>Date.now())throw Error('Use a transaction date from 1970 through today.');const e={wallet:address(wallet,p.chainId),hash:normalizedHash,timestamp},key=e.wallet+':'+e.hash;if(seen.has(key)&&seen.get(key).timestamp!==timestamp)throw Error('Duplicate transaction has conflicting timestamps.');seen.set(key,e);}catch(e){throw Error('Row '+(i+1)+': '+e.message);}}return [...seen.values()].sort((a,b)=>a.timestamp-b.timestamp);}
export function mergeEvents(existing,incoming){const map=new Map(existing.map(e=>[e.wallet+':'+e.hash,e]));for(const e of incoming){const key=e.wallet+':'+e.hash;if(map.has(key)&&map.get(key).timestamp!==e.timestamp)throw Error('An existing transaction has a conflicting timestamp.');map.set(key,e);}return [...map.values()].sort((a,b)=>a.timestamp-b.timestamp);}
export function windowFor(events,days){const last=events.length?Math.max(...events.map(e=>e.timestamp)):Date.now();const end=Math.floor(last/DAY)*DAY+DAY;return{end,start:end-days*DAY};}
export function walletRows(events,start=-Infinity,end=Infinity){const map=new Map();for(const e of events){if(!map.has(e.wallet))map.set(e.wallet,{wallet:e.wallet,first:e.timestamp,last:e.timestamp,transactions:0});const w=map.get(e.wallet);w.first=Math.min(w.first,e.timestamp);w.last=Math.max(w.last,e.timestamp);if(e.timestamp>=start&&e.timestamp<end)w.transactions++;}return [...map.values()].filter(w=>w.transactions).map(w=>({...w,segment:w.first>=start?'New':'Returning'})).sort((a,b)=>b.transactions-a.transactions||a.wallet.localeCompare(b.wallet));}
export function summary(events,days){
 const{start,end}=windowFor(events,days),rows=walletRows(events,start,end);
 const buckets=Array.from({length:days},()=>new Set()),newBuckets=Array.from({length:days},()=>new Set()),returningBuckets=Array.from({length:days},()=>new Set()),firstSeen=new Map();
 for(const event of events){const first=firstSeen.get(event.wallet);if(first===undefined||event.timestamp<first)firstSeen.set(event.wallet,event.timestamp);}
 for(const event of events){
  const index=Math.floor((event.timestamp-start)/DAY);
  if(index<0||index>=days)continue;
  buckets[index].add(event.wallet);
  const first=firstSeen.get(event.wallet),dayStart=start+index*DAY;
  (first>=dayStart&&first<dayStart+DAY?newBuckets[index]:returningBuckets[index]).add(event.wallet);
 }
 return{start,end,active:rows.length,newWallets:rows.filter(w=>w.segment==='New').length,returning:rows.filter(w=>w.segment==='Returning').length,transactions:rows.reduce((n,w)=>n+w.transactions,0),previous:walletRows(events,start-days*DAY,start).length,series:buckets.map(b=>b.size),newSeries:newBuckets.map(b=>b.size),returningSeries:returningBuckets.map(b=>b.size)};
}
export function cohorts(events){
 if(!events.length)return[];
 const end=windowFor(events,1).end,groups=new Map(),activity=new Map();
 for(const event of events){if(!activity.has(event.wallet))activity.set(event.wallet,[]);activity.get(event.wallet).push(event.timestamp);}
 for(const wallet of walletRows(events)){const start=Math.floor(wallet.first/(7*DAY))*7*DAY;if(!groups.has(start))groups.set(start,[]);groups.get(start).push(wallet);}
 return [...groups.entries()].sort((a,b)=>b[0]-a[0]).map(([start,members])=>{
  const retainedCounts=[members.length,...[1,2,3,4].map(week=>{
   if(members.some(wallet=>wallet.first+(week+1)*7*DAY>end))return null;
   return members.filter(wallet=>activity.get(wallet.wallet).some(timestamp=>timestamp>=wallet.first+week*7*DAY&&timestamp<wallet.first+(week+1)*7*DAY)).length;
  })];
  return{label:new Date(start).toISOString().slice(0,10),wallets:members.length,members:members.map(wallet=>wallet.wallet),retainedCounts,retention:retainedCounts.map(count=>count===null?null:Math.round(100*count/members.length))};
 });
}
export const csvCell=v=>'"'+String(v).replaceAll('"','""')+'"';
export function validateBackup(text){const data=JSON.parse(text);if(data.version!==1||!Array.isArray(data.projects)||data.projects.length>30)throw Error('Invalid workspace backup.');const ids=new Set();for(const p of data.projects){Object.assign(p,projectInput(p.name,p.chainId,p.contract));if(typeof p.id!=='string'||ids.has(p.id)||!['sample','csv','empty','backend'].includes(p.source)||!Array.isArray(p.events)||p.events.length>20000)throw Error('Invalid project data.');ids.add(p.id);for(const e of p.events){e.wallet=address(e.wallet,p.chainId);e.hash=txHash(e.hash,p.chainId);if(!Number.isFinite(e.timestamp)||e.timestamp<0||e.timestamp>Date.now())throw Error('Invalid transaction data.');}p.events=mergeEvents([],p.events);}if(data.activeId!==null&&!ids.has(data.activeId))throw Error('Invalid active project.');return{projects:data.projects,activeId:data.activeId};}
