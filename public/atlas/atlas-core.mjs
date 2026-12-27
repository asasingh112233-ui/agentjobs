// Conservative geographic normalization of listing-provided location text.
// No IP data, no company headquarters inference, and exactly one bucket per job.
const normalize=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').replace(/\./g,'').replace(/\s+/g,' ').trim();
const aliases=new Map(), cities=new Map();
export const markets={};
function market(code,name,lon,lat,synonyms='',towns=''){
 markets[code]={code,name,lon,lat};
 [name,...synonyms.split('|')].filter(Boolean).forEach(a=>aliases.set(normalize(a),code));
 towns.split('|').filter(Boolean).forEach(a=>cities.set(normalize(a),code));
}
market('US','United States',-99,39,'us|usa|u s|united states of america|california|new york state|washington state|massachusetts|virginia|maryland|arizona|colorado|illinois|texas|new jersey|connecticut|delaware|florida|oregon|pennsylvania|north carolina|south carolina|utah','san francisco|san francisco bay area|new york city|new york|nyc|chicago|seattle|washington dc|washington, dc|washington d c|menlo park|palo alto|mountain view|austin|bellevue|denver|honolulu|cambridge, ma|dallas|pittsburgh|tysons|boston|sunnyvale|mclean|philadelphia|atlanta|los angeles|phoenix|cottonwood heights|san diego|nashville|houston|princeton|raleigh|miami|charlotte|foster city|san mateo|farmington hills|plymouth, us|roseville, us|laurel, md|norfolk, va|kitsap, wa|fayetteville, nc|basking ridge|frisco');
market('CA','Canada',-106,57,'can|canada|british columbia|ontario|quebec|alberta|manitoba','toronto|montreal|vancouver|longueuil');
market('GB','United Kingdom',-2,54,'uk|great britain|britain|england|scotland|wales|northern ireland','london');
market('IE','Ireland',-8,53,'ireland','dublin|cork');
market('IN','India',79,22,'india','gurugram|bengaluru|bangalore|mumbai|delhi|new delhi|hyderabad|pune|chennai|hassan|coimbatore|kolkata|noida|gurgaon');
market('DE','Germany',10,51,'germany|deutschland','berlin|munich|cologne|frankfurt|hamburg|stuttgart|schweinfurt|puchheim|abstatt|lohr am main|ludwigsburg');
market('FR','France',2,47,'france','paris|bois-colombes|lyon');
market('ES','Spain',-4,40,'spain','barcelona|madrid');
market('PT','Portugal',-8,40,'portugal','aveiro|lisboa|lisbon|ovar|braga');
market('NL','Netherlands',5,52,'the netherlands|holland','amsterdam|tilburg');
market('SE','Sweden',16,61,'sweden','stockholm|tranas');
market('CH','Switzerland',8,47,'switzerland','zurich');
market('PL','Poland',19,52,'poland','warsaw|warszawa|lodz');
market('RO','Romania',25,46,'romania','bucuresti|bucharest|timisoara|iasi|cluj-napoca');
market('RS','Serbia',21,44,'serbia','belgrade|beograd|simanovci');
market('HU','Hungary',19,47,'hungary','budapest|hatvan');
market('DK','Denmark',10,56,'denmark','aarhus|copenhagen');
market('NO','Norway',9,62,'norway','oslo');
market('FI','Finland',26,63,'finland','espoo|helsinki');
market('GR','Greece',23,39,'greece','athens');
market('IT','Italy',13,42,'italy','milan|milano|rome');
market('BE','Belgium',4,51,'belgium','brussels');
market('LU','Luxembourg',6,50,'luxembourg','luxembourg');
market('LT','Lithuania',24,55,'lithuania','vilnius');
market('EE','Estonia',26,59,'estonia','tallinn');
market('SI','Slovenia',15,46,'slovenia','ljubljana');
market('BG','Bulgaria',25,43,'bulgaria','sofia');
market('IL','Israel',35,32,'israel','tel aviv');
market('TR','Türkiye',35,39,'turkey|turkiye','bursa|istanbul');
market('AE','United Arab Emirates',54,24,'uae|united arab emirates','dubai|abu dhabi|abudhabi');
market('QA','Qatar',51,25,'qatar','doha');
market('SA','Saudi Arabia',45,24,'saudi arabia','riyadh');
market('MA','Morocco',-7,32,'morocco','casablanca');
market('ZA','South Africa',25,-29,'south africa','capetown|cape town|johannesburg');
market('SG','Singapore',104,1,'singapore','singapore');
market('JP','Japan',138,36,'japan','tokyo|yokohama|minato-ku');
market('KR','South Korea',128,37,'south korea|korea, republic of|republic of korea','seoul|gunpo-si');
market('CN','China',104,35,'china','beijing|shanghai|shenzhen|suzhou');
market('HK','Hong Kong',114,22,'hong kong','hong kong');
market('TW','Taiwan',121,24,'taiwan','taipei|taoyuan');
market('MY','Malaysia',102,4,'malaysia','kuala lumpur|batu kawan|bayan lepas');
market('VN','Vietnam',106,16,'vietnam|viet nam','ho chi minh city|ho chi minh|thanh pho ho chi minh');
market('TH','Thailand',101,15,'thailand','pluak daeng district|hemaraj eastern seaboard industrial estate');
market('PH','Philippines',122,13,'philippines','muntinlupa|manila');
market('ID','Indonesia',118,-3,'indonesia','jakarta');
market('AU','Australia',134,-25,'australia|queensland','sydney|melbourne|canberra');
market('NZ','New Zealand',173,-42,'new zealand','auckland|wellington');
market('BR','Brazil',-52,-13,'brazil|brasil','sao paulo|campinas|betim');
market('MX','Mexico',-102,23,'mexico','mexico city|celaya|colonia galeras|juarez|san luis potosi');
market('CR','Costa Rica',-84,10,'costa rica','heredia');
market('CO','Colombia',-74,5,'colombia','bogota');
market('KZ','Kazakhstan',68,48,'kazakhstan','astana|almaty');
// Ambiguous short state names and ISO codes alone are never inferred.
// A lowercase ISO suffix is accepted for this board's documented "city, cc" data spelling,
// or an uppercase suffix only when a recognized city matches the code.
const regionRe=/^(?:europe|emea|apac|north america|south america|asia|latin america|eu|global|worldwide|anywhere|distributed|east coast|west coast|north america \(pst\))$/i;
const strip=v=>normalize(v).replace(/^(?:hybrid|onsite|on-site|in-office)\s*-\s*/, '').replace(/\s*\((?:bitstamp|dnu)\)\s*$/,'').trim();
const splitRe=/\s*(?:;|\||•|\/|\bor\b)\s*/i;
export const otherNames={remote:'Remote roles',multiple:'Multiple / regional locations',unknown:'Location not mapped'};
export function classify(job){
 const mode=normalize(job?.workMode);
 if(mode==='remote')return 'remote';
 const raw=String(job?.location??'').trim(), loc=strip(raw);
 if(!loc||/^(n\/?a|none|not specified|hybrid|in-office|onsite|on-site|remote|distributed|unknown|tbd|\-)$/.test(loc))return 'unknown';
 if(splitRe.test(loc)||regionRe.test(loc))return 'multiple';
 // Explicit remote-friendly descriptions not assignable to single pinned geography.
 if(/\b(?:remote|distributed)\b/.test(loc))return 'multiple';
 if(aliases.has(loc))return aliases.get(loc);
 if(cities.has(loc))return cities.get(loc);
 // Some source boards list the US state before the city.
 const dash=loc.match(/^([a-z]{2})\s*-\s*(.+)$/);
 if(dash&&cities.get(dash[2])==='US'&&/^(?:ca|wa|ut|ny|tx|il|ma|co|va|dc|fl|nc|pa)$/.test(dash[1]))return 'US';
 const bits=raw.split(',').map(s=>s.trim()).filter(Boolean);
 const normalized=bits.map(strip);
 if(bits.length<2)return 'unknown';
 const cityHits=normalized.map(b=>cities.get(b)).filter(Boolean);
 const distinctCities=normalized.filter(b=>cities.has(b));
 // A comma-separated list of different city names is multi-location even if same market.
 if(new Set(distinctCities).size>1)return 'multiple';
 const evidence=new Set([...cityHits]);
 for(const b of normalized)if(aliases.has(b))evidence.add(aliases.get(b));
 const suffix=normalized.at(-1), originalSuffix=bits.at(-1), iso=suffix.toUpperCase();
 // Lowercase ISO suffix from ATS data e.g. Bengaluru, in / Bois-Colombes, fr.
 // Do not treat CA / IN etc as country code if a known city points elsewhere.
 if(markets[iso] && /^[a-z]{2}$/.test(originalSuffix) && !evidence.size)evidence.add(iso);
 if(evidence.size===1)return [...evidence][0];
 if(evidence.size>1)return 'multiple';
 return 'unknown';
}
export function groupBoard(payload){
 const jobs=Array.isArray(payload)?payload:payload?.jobs;
 if(!Array.isArray(jobs))throw new Error('Board JSON does not contain a jobs array');
 const groups=new Map(Object.keys(otherNames).map(key=>[key,[]]));
 const seen=new Set();
 for(const job of jobs){
  if(!job||typeof job.id!=='string'||!job.id.trim()||seen.has(job.id))continue;
  seen.add(job.id);
  const key=classify(job);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(job);
 }
 const date=(payload?.lastVerifiedAt||payload?.updatedAt||'').slice?.(0,10)||'';
 const mapped=[...groups].filter(([k,v])=>markets[k]&&v.length).sort((a,b)=>b[1].length-a[1].length||markets[a[0]].name.localeCompare(markets[b[0]].name));
 return {groups,mapped,uniqueCount:seen.size,recordCount:jobs.length,date,mappedCount:mapped.reduce((a,[,v])=>a+v.length,0)};
}
