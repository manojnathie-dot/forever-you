
(function(){
const ask=document.getElementById('memoryAsk');
const question=document.getElementById('memoryQuestion');
const reply=document.getElementById('demoReply');
let active=null, position=-1, topicContext=null;
let visited=[], firstVisited=[], lastComparison=[], discussed=[];
function noteTopic(key,label,m=null){if(!discussed.some(x=>x.key===key))discussed.push({key,label,m});}
function overview(){return discussed.filter(x=>!x.m||data.includes(x.m)).map(x=>x.label);}
function snapshotTopics(){return discussed.filter(x=>!x.m||data.includes(x.m)).map(x=>({label:x.label,memoryText:x.m?.text||null,key:x.m?null:x.key}));}
function loadTopics(rows){
 if(!Array.isArray(rows))return;
 discussed=[];
 for(const x of rows){if(!x||typeof x.label!=='string')continue;
  if(x.memoryText){const m=data.find(m=>m.type==='moments'&&m.text===x.memoryText);if(m)noteTopic(m,x.label,m);}
  else if(typeof x.key==='string')noteTopic(x.key,x.label);
 }
}
// V7.5.3: recognize recap requests before keyword searches, including "vandaag".
function overviewIntent(q){
 q=norm(q).replace(/[!?.,]+$/g,'').trim();
 if(/\b(?:eerste|laatste|vorige|net|zojuist|verschil|gemeen)\b/.test(q))return false;
 return /^(?:waar (?:hebben|hadden) (?:we|wij) het (?:\w+ )*over (?:gehad)?|wat hebben (?:we|wij) (?:\w+ )*besproken)$/.test(q)
 || (/\b(?:samenvatten|samenvatting|vat .+ samen)\b/.test(q)&&/\b(?:gesprek|gesprekken|besproken|herinneringen|onderwerpen|waar (?:we|wij)|waar (?:we|wij) het|waar (?:we|wij) over)\b/.test(q))
 || /^(?:kun|kan|wil|zou) (?:je|jij) (?:me |mij )?(?:alles |kort |even )?samenvatten waar (?:we|wij) het (?:\w+ )*over hebben gehad$/.test(q);
}
function recap(){
 // The active saved conversation is authoritative, never a previously selected conversation.
 const recorded=window.fy754CurrentTopics?.();
 if(Array.isArray(recorded))loadTopics(recorded);
 const labels=overview();
 if(!labels.length)return 'We hebben nog geen herinneringen of andere onderwerpen besproken.';
 const memories=discussed.filter(x=>x.m&&data.includes(x.m)).map(x=>x.label);
 const other=discussed.filter(x=>!x.m).map(x=>x.label);
 const parts=[];
 if(memories.length)parts.push('We hebben het gehad over '+joinDutch(memories)+'.');
 if(other.length)parts.push('Ook kwamen deze antwoorden aan bod: '+other.map(sentence).join(' '));
 const n=window.fy50Opened?.size||0;
 if(n)parts.push(n===1?'Je hebt ook één bijbehorende video geopend.':'Je hebt ook '+n+' bijbehorende video’s geopend.');
 return parts.join(' ');
}
function noteSource(x,result){
 if(!x||!x.text||!norm(result).includes(norm(x.text.trim())))return;
 const label=x.text.trim().split(/[.!?\n]/)[0].trim();
 noteTopic('source:'+norm(x.text),label);
}
function videoWording(result,x){
 const n=window.fy461Videos?.(x)?.length||0;
 if(n<2)return result;
 return result.replace(/\b(ik heb (?:daar |er |hier )?(?:ook )?|(?:daar|hier) heb ik (?:ook )?|er is (?:ook )?)(?:een|één) (filmpje|video)(?: van)?\b(?! die je niet hebt geopend)/gi,(all,lead,kind)=>lead.replace(/^er is/i,'Er zijn').replace(/^ik heb/i,'Ik heb')+n+' '+(kind.toLowerCase()==='video'?'video’s':'filmpjes')+(/ van$/i.test(all)?' van':''));
}
function memoryEvidence(m,result){
 if(!m)return false;
 const a=norm(result);
 return memoryLines(m).some(line=>line.length>8&&a.includes(norm(line.replace(/[.!?]+$/,''))));
}
function noteMemory(m){if(m)noteTopic(m,(memoryLabel(m)||memoryLines(m)[0]).replace(/[.!?]+$/,''),m);}
function remember(m){if(m){if(!firstVisited.includes(m))firstVisited.push(m);if(visited.at(-1)!==m){visited.push(m);if(visited.length>100)visited.shift();}}}
const personalityKey='fyPersonality26';
const styleField=document.createElement('select');
styleField.id='fyPersonality';
const label=document.createElement('label');
label.textContent='Gespreksstijl (demo)';
label.htmlFor=styleField.id;
for(const [value,name] of [['calm','Rustig'],['cheerful','Vrolijk'],['serious','Serieus']])styleField.add(new Option(name,value));
const studio=document.getElementById('fyStudio');
const save=document.getElementById('fySaveAvatar');
save.before(label,styleField);
try{styleField.value=localStorage.getItem(personalityKey)||'calm';}catch(e){}
if(!styleField.value)styleField.value='calm';
styleField.addEventListener('change',()=>{try{localStorage.setItem(personalityKey,styleField.value);}catch(e){}});
function resetStyle(){styleField.value='calm';try{localStorage.removeItem(personalityKey);}catch(e){}}
document.getElementById('fyResetAvatar').addEventListener('click',resetStyle);
document.querySelector('#settings button').addEventListener('click',resetStyle);
const counts={};
const phrases={
 calm:{positive:['Leuk hè!','Fijn dat je dat zegt!','Wat leuk om te horen.'],thanks:['Graag gedaan.','Geen probleem.'],funny:['Dat klinkt grappig!','Een vrolijke opmerking!'],serious:['Dat klinkt serieus.','Dat is een belangrijk onderwerp.']},
 cheerful:{positive:['Leuk hè!','Ja, leuk hè!','Wat fijn dat je zo reageert!'],thanks:['Graag gedaan!','Met plezier!'],funny:['Haha, wat grappig!','Dat is een leuke opmerking!'],serious:['Dat klinkt serieus.','Dat verdient aandacht.']},
 serious:{positive:['Fijn om te horen.','Dank voor je reactie.','Fijn dat je interesse hebt.'],thanks:['Graag gedaan.','Geen dank.'],funny:['Dat is een grappige opmerking.','Een luchtige reactie.'],serious:['Dat is een serieus onderwerp.','Dat verdient aandacht.']}
};
// V6.2.1: track offered follow-ups and spoken excerpts per conversation.
let pendingOffer=null;
const spoken=new Map(), offered=new Set();
const timelineMarker=/^(?:daarna|vervolgens|toen|daarop|later|uiteindelijk|tot slot|ten slotte|als laatste|aan het einde(?: van de dag)?|aan het eind(?: van de dag)?|na afloop)\b/i;
function memoryLines(m){return (m.text||'').match(/[^.!?\n]+[.!?]?/g)?.map(x=>x.trim()).filter(Boolean)||[];}
// V7.3: conservative surface wording; retain literal evidence when a template does not fit.
function memoryLabel(m){
 const first=memoryLines(m)[0]||'';
 let x=first.match(/^Ik was op vakantie in (.+?)[.!?]?$/i);if(x)return 'mijn vakantie in '+x[1];
 x=first.match(/^Mijn verjaardag vierde ik in (.+?)[.!?]?$/i);if(x)return 'mijn verjaardag in '+x[1];
 x=first.match(/^Ik ging (?:met .+? )?naar (.+?)[.!?]?$/i);if(x)return 'mijn bezoek aan '+x[1];
 return null;
}
function naturalExcerpt(t){return t.replace(/\bIk ging ([^.!?]+)\. Daarna ging ik ([^.!?]+)\./g,'Ik ging $1 en daarna $2.');}
function contextualExcerpt(m,t){
 const label=memoryLabel(m);if(!label)return t;
 const merged=naturalExcerpt(t);
 if(/^Ik ging\b/.test(merged)&&label.startsWith('mijn vakantie'))return 'Tijdens '+label+' ging ik'+merged.slice(7);
 if(/^Ik kreeg\b/.test(merged)&&label.startsWith('mijn verjaardag'))return 'Op '+label+' kreeg ik'+merged.slice(8);
 return merged;
}
// V7.3.4: surface realization only; unknown constructions retain literal evidence.
function sentence(t){return t.charAt(0).toUpperCase()+t.slice(1).replace(/[.!?]+$/,'')+'.';}
function joinDutch(items){return items.length<2?items.join(''):items.slice(0,-1).join(', ')+' en '+items.at(-1);}
function foodObject(line){const x=line.match(/^(?:(?:Daarna|Vervolgens|Toen|Later) )?(?:ging ik|gingen we|ik ging|we gingen) (.+?) eten[.!?]?$/i)||line.match(/^(?:(?:Daarna|Vervolgens|Toen|Later) )?(?:at ik|aten we|aten wij|ik at|we aten|wij aten) (.+?)[.!?]?$/i);return x?x[1]:null;}
function foodClause(m){const lines=memoryLines(m).filter(x=>/\b(?:at|aten|eten|gegeten)\b/i.test(x));const label=memoryLabel(m);if(!lines.length||!label)return null;const objects=lines.map(foodObject);if(!objects.every(Boolean))return null;const plural=lines.map(x=>/\b(?:aten we|aten wij|we aten|wij aten|gingen we|we gingen)\b/i.test(x));if(!plural.every(x=>x===plural[0]))return null;const place=label.startsWith('mijn vakantie in ')?'In '+label.slice('mijn vakantie in '.length):label.startsWith('mijn verjaardag in ')?'Op mijn verjaardag':label.startsWith('mijn bezoek aan ')?'Tijdens '+label:null;if(!place)return null;return place+' '+(plural[0]?'aten we ':'at ik ')+joinDutch(objects);}
function withContext(m,t){
 const label=memoryLabel(m);if(!label)return t;
 const prefix=label.startsWith('mijn vakantie in ')?'In '+label.slice('mijn vakantie in '.length):label.startsWith('mijn verjaardag')?'Op mijn verjaardag':label.startsWith('mijn bezoek aan ')?'Bij '+label.slice('mijn bezoek aan '.length):'Tijdens '+label;
 if(t.toLowerCase().includes(label.toLowerCase())||t.startsWith('Bij '+label+':'))return t;
 const patterns=[[/^Ik ging (.+)$/i,'ging ik '],[/^Ik kreeg (.+)$/i,'kreeg ik '],[/^Daarna aten we (.+)$/i,'aten we daarna '],[/^Daarna ging ik (.+)$/i,'ging ik daarna '],[/^Eerst bekeken we (.+)$/i,'bekeken we eerst '],[/^Vervolgens gingen we (.+)$/i,'gingen we vervolgens '],[/^Aan het einde van de dag kocht ik (.+)$/i,'kocht ik aan het einde van de dag ']];
 for(const [re,verb] of patterns){const hit=t.match(re);if(hit)return sentence(prefix+' '+verb+hit[1]);}
 return t;
}
function compareGroup(group,mode='both'){
 const food=/\b(?:at|aten|eten|gegeten)\b/i, drink=/\b(?:dronk|dronken|drinken|gedronken)\b/i;
 const shared=[];
 for(const [pattern,label] of [[food,'gegeten'],[drink,'gedronken']]){
  const evidence=group.map(m=>memoryLines(m).filter(x=>pattern.test(x)));
  if(evidence.every(x=>x.length)){
   const objects=label==='gegeten'?evidence.flat().map(foodObject):[];
   if(objects.length&&objects.every(Boolean))shared.push('Ik heb bij '+(group.length===2?'beide':'alle '+(['','', 'twee','drie','vier','vijf'][group.length]||group.length))+' gebeurtenissen iets gegeten: '+joinDutch([...new Set(objects)])+'.');
   else shared.push('Bij '+(group.length===2?'beide':'alle '+group.length)+' gebeurtenissen komt '+(label==='gegeten'?'eten':'drinken')+' voor. '+evidence.flat().join(' '));
  }
 }
 const describe=m=>naturalExcerpt(m.text);
 const difference=group.map(describe).join(' ');
 if(mode==='same')return shared.join(' ')||'Ik kan op basis van deze opgeslagen herinneringen geen duidelijke overeenkomst benoemen.';
 if(mode==='different')return group.map(m=>{
  const label=memoryLabel(m), lines=memoryLines(m).slice(1), activity=lines.find(x=>!foodObject(x)), food=foodClause(m);
  if(!label||!activity)return naturalExcerpt(m.text);
  const first=withContext(m,activity);
  const meal=food&&food.match(/\b(at ik|aten we) (.+)$/i);
  return meal?sentence(first.replace(/[.!?]+$/,'')+' en '+(meal[1]==='at ik'?'at ik ':'aten we ')+meal[2]):first;
 }).join(' ');
 return (shared.length?shared.join(' ')+' ':'')+difference;
}
function compareMemories(a,b,mode='both'){return compareGroup([a,b],mode);}
function conversationPrompt(n){
 if(active&&data.includes(active)){
  const lines=memoryLines(active), seen=spoken.get(active)||new Set();
  const options=[[/\b(kreeg|kregen|gekregen)\b/i,'Wil je weten wat ik cadeau kreeg?'],[/\b(ging zwemmen|gezwommen|ging wandelen|gewandeld)\b/i,'Wil je weten wat ik daar deed?'],[/\b(daarna|vervolgens)\b/i,'Wil je weten wat er daarna gebeurde?']];
  for(const [pattern,prompt] of options){const matches=lines.filter(x=>pattern.test(x)&&!seen.has(x));if(matches.length){pendingOffer={memory:active,lines:matches};return prompt;}}
  // Offer a recap at most once, explicitly identifying it as repetition.
  if(!offered.has(active)&&lines.length>1){offered.add(active);pendingOffer={memory:active,lines:lines.slice(1)};return 'Zal ik nog eens vertellen wat er gebeurde?';}
  return '';
 }
 return topicContext?'Wil je nog iets over dit onderwerp weten?':'Over welke herinnering wil je iets weten?';
}
function vary(kind, choices){const style=styleField.value;const options=choices[style]||choices.calm;const key='v65:'+kind+':'+style;const n=counts[key]||0;counts[key]=n+1;return options[n%options.length];}
const empathy={calm:['Dat begrijp ik.','Dat is jammer.','Dat kan ik begrijpen.'],cheerful:['Dat was inderdaad jammer.','Dat was inderdaad jammer.','Dat begrijp ik.'],serious:['Dat begrijp ik.','Dat is begrijpelijk.','Dat is jammer.']};
function empathize(){const lead=vary('empathy',empathy);const tail=vary('empathyTail',{calm:[' Wil je nog iets over deze herinnering weten?',' Neem gerust de tijd.',''],cheerful:[' Wil je nog iets over deze herinnering weten?',' We kunnen ook een andere herinnering bespreken.',''],serious:[' Wil je nog iets over deze herinnering weten?',' We kunnen bij dit onderwerp blijven.','']});return lead+(active||topicContext?tail:' Wil je een herinnering bespreken?');}
function react(kind){const style=phrases[styleField.value]?styleField.value:'calm';const key=style+kind;const options=phrases[style][kind];const n=counts[key]||0;counts[key]=n+1;
return (options[n%options.length]+(['positive','funny'].includes(kind)?' '+conversationPrompt(n):'')).trim();}



const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const stop=new Set('ik je jij de het een was waren is in op te van naar met en wat waar hoe wie wanneer heb heeft ging deed vertel over mij me eens iets jouw jou daarna daar dat dit die toen vervolgens herinnering kreeg krijg gekregen cadeau cadeautje gegeven welk welke favoriete samen oud jaar at aten gegeten voelde gedaan doen gebeurde gebeuren deden gingen jullie wij we er verder ontvang ontving ontvangen'.split(' '));
const words=s=>norm(s).match(/[a-z0-9]+/g)?.filter(w=>w.length>2&&!stop.has(w))||[];
// V8.1: extract explicit attributes from the current, independently selected
// memory. Context selects a story; a matched subject + predicate supplies proof.
// No assumed facts, guesses, or test-data-specific values.
const detailUnknown='Dat zou ik zo even niet weten.';
const detailStop=new Set(('de het een mijn jouw je zijn haar hun onze ons die dat deze dit ik jij jullie we wij er daar toen hier eens nog ook al alweer weet welke welk wat voor van over in op bij tijdens aan met uit naar om en '+
 'had hadden heeft hebben heb hebt was waren is zijn ben bent werd werden at aten eet eten gegeten kreeg kregen krijgen gekregen kocht kochten kopen gekocht ontving ontvangen gaf gaven gekregen zag zagen gezien gebruikte gebruikten gebruikt droeg gedragen vond vonden vinden bezocht bezoeken ging gingen gedaan deed deden gekomen gemaakt gevierd vierde') .split(/\s+/));
const detailTokens=s=>[...new Set((norm(s).match(/[a-z0-9]+/g)||[]).filter(w=>w.length>1&&!detailStop.has(w)))];
const canonicalDetail=w=>({ijsjes:'ijsje',fietsen:'fiets',autos:'auto',auto:"auto",knuffels:'knuffel',taarten:'taart',pannenkoeken:'pannenkoek',speelgoedberen:'speelgoedbeer'}[w]||w);
const detailKeys=s=>detailTokens(s).map(canonicalDetail);
const allDetailKeys=(terms,text)=>{const keys=detailKeys(text);return terms.every(x=>keys.includes(x));};
const colorBase='(?:rood|rode|blauw|blauwe|groen|groene|geel|gele|oranje|paars|paarse|violet|violette|lila|roze|roze|wit|witte|zwart|zwarte|grijs|grijze|bruin|bruine|beige|creme|cremekleurig|cremekleurige|turquoise|cyaan|magenta|indigo|bordeaux|bordeauxrood|bordeauxrode|goud|gouden|zilver|zilveren|oker|okergeel|okergele|mintgroen|mintgroene|petrol|navy|antraciet|kastanjebruin|kastanjebruine)';
const colorWord='(?:(?:licht|donker|fel|pastel|helder)[ -]?)?'+colorBase;
const colorsRE=new RegExp('^'+colorWord+'(?:(?:\\s*,\\s*|\\s+en\\s+|\\s+met\\s+)'+colorWord+')*$');
const leadingColorRE=new RegExp('^(?:(?:een|de|het|mijn|onze|zijn|haar|die|deze)\\s+)?('+colorWord+')\\s+(.+)$');
const uncertaintyRE=/\b(?:niet|geen|nooit|onbekend|onduidelijk|onzeker|misschien|waarschijnlijk|mogelijk|vermoedelijk|wellicht|ongeveer|denk|dacht|geloof|vermoed|herinner|weet|wist|of)\b/;
const detailPrefix=/^(?:(?:en|daarna|vervolgens|toen|later|eerst|uiteindelijk|tot slot|aan het einde van de dag)\s+)+/;
function detailQuestion(q){
 let text=q.replace(/^(?:en )?/,'').replace(/^(?:(?:kun|kan|wil|zou) je (?:me |mij )?(?:even )?(?:kunnen )?(?:vertellen|zeggen)|weet je (?:nog|ook))\s+/,'');
 const a=text.match(/^(?:welke|wat voor(?: een)?) (smaak|kleur)(?:\s+(?:had|hadden|heeft|hebben|was|waren|is|zijn|kreeg|kregen|heeft gekregen))?(?:\s+(.+))?$/)
   ||text.match(/^wat (?:was|is) (?:de|het) (smaak|kleur) van\s+(.+)$/);
 const taste=text.match(/^hoe smaakte(?:n)?(?:\s+(.+))?$/);
 if(!a&&!taste)return null;
 const attribute=a?a[1]:'smaak';
 let body=(a?a[2]:taste[1])||'';
 body=body.replace(/^(?:van)\s+/,'').replace(/\s+(?:ook alweer|ook al weer|nog eens|alweer|precies|alsjeblieft)\s*$/,'');
 // Separate a noun phrase from an event/place qualifier. Relative clauses are
 // searchable at story level, never required in the attribute sentence.
 const boundary=body.search(/\s+(?:die|dat|waarmee|waarvan|in|op|tijdens|bij|voor|aan|uit|naar|van)\s+/);
 const subject=boundary<0?body:body.slice(0,boundary);
 const qualifier=boundary<0?'':body.slice(boundary+1);
 return {attribute,subject:detailKeys(subject),scope:detailKeys(qualifier)};
}
function detailClauses(line){
 // Split only independent clauses, never a list of colours or ingredients.
 return line.replace(/[.!?]+$/,'').split(/\s*;\s*|\s*,\s*(?=(?:de|het|een|mijn|onze|ik|we|wij)\s)|\s+(?:en|maar)\s+(?=(?:de|het|een|mijn|onze|ik|we|wij)\s+(?:[\p{L}-]+\s+){0,4}(?:had|hadden|was|waren|smaakte|smaakten|kreeg|kregen|kocht|kochten|at|aten)\b)/iu).map(x=>x.trim()).filter(Boolean);
}
function cleanDetailValue(s){return s.replace(/^(?:(?:ook|een|de|het)\s+)+/,'').trim();}
function explicitFlavor(s){
 const x=cleanDetailValue(s);
 return !!x&&!uncertaintyRE.test(x)&&!/[?;:]/.test(x)&&! /^(?:smaak|kleur|lekkere?|heerlijke?|vieze?|bijzondere?|goede?|slechte?|normale?|aparte?|sterke?|milde?|onbekende?|anders|iets|niets|veel|weinig|een beetje)(?:\s|$)/.test(x)
 &&x.split(/\s+/).length<=6&&/^[a-z][a-z -]*$/.test(x);
}
function flavorPhrase(s){
 const v=cleanDetailValue(s);
 if(!v||uncertaintyRE.test(v))return null;
 let m=v.match(/^([a-z][a-z-]+)smaak$/);if(m&&explicitFlavor(m[1]))return m[1];
 m=v.match(/^smaak (?:van|naar) (.+)$/);if(m&&explicitFlavor(m[1]))return m[1];
 m=v.match(/^([a-z][a-z -]{0,40})\s+smaak$/);if(m&&explicitFlavor(m[1]))return m[1];
 return null;
}
function colorPhrase(s){
 let v=cleanDetailValue(s).replace(/^kleur\s+/,'').replace(/\s+kleur$/,'');
 return colorsRE.test(v)?v:null;
}
function detailFacts(line,attribute){
 const facts=[];
 for(const rawPart of detailClauses(line)){
  const s=norm(rawPart).replace(detailPrefix,'').trim();
  if(!s||uncertaintyRE.test(s)||/[?]/.test(rawPart))continue;
  const add=(subject,value,descriptionOnly=false)=>{
   const head=subject.split(/\s+(?:die|dat|naast|achter|voor|bij|onder|boven|op|in|van|met|tegen|tussen|waarmee|waarvan)\s+/)[0];
   if(/\b(?:en|of|maar|zag|kreeg|kocht|ging|at|was|had)\b/.test(head))return;
   const keys=detailKeys(head);
   // Pronouns alone are not a sufficiently grounded subject.
   if(keys.length&&value)facts.push({keys,value,excerpt:sentence(rawPart),descriptionOnly});
  };
  let m=s.match(/^(?:de|het) (smaak|kleur) van (.+?) (?:was|waren|is|zijn) (.+)$/);
  if(m&&m[1]===attribute){
   add(m[2],attribute==='kleur'?colorPhrase(m[3]):explicitFlavor(m[3])?cleanDetailValue(m[3]):null,true);
   continue;
  }
  m=s.match(/^(.+?) (?:had|hadden|heeft|hebben) (.+)$/);
  if(m){add(m[1],attribute==='smaak'?flavorPhrase(m[2]):colorPhrase(m[2]),true);}
  if(attribute==='smaak'){
   m=s.match(/^(.+?) smaak(?:te|ten|t) naar (.+)$/);
   if(m)add(m[1],explicitFlavor(m[2])?cleanDetailValue(m[2]):null,true);
   m=s.match(/^(.+?) (?:had|hadden|heeft|hebben) (?:de |een )?smaak (?:van|naar) (.+)$/);
   if(m)add(m[1],explicitFlavor(m[2])?cleanDetailValue(m[2]):null,true);
  }else{
   m=s.match(/^(.+?) (?:was|waren|is|zijn|werd|werden) (.+)$/);
   if(m)add(m[1],colorPhrase(m[2]),true);
  }
  // Also recognize saved attributes embedded in a direct action: "Ik kreeg
  // een rode fiets" or "Ik at een ijsje met ...smaak". Keep the evidence verbatim.
  let action=s.match(/^(?:ik|we|wij) (?:at|aten|eet|eten|kreeg|kregen|kocht|kochten|ontving|ontvingen|zag|zagen|droeg|droegen|had|hadden|heb|hebben)\s+(.+)$/)
   ||s.match(/^(?:at|aten|kreeg|kregen|kocht|kochten|zag|zagen) (?:ik|we|wij)\s+(.+)$/)
   ||s.match(/^(?:ik ging|we gingen|wij gingen|ging ik|gingen we|gingen wij)\s+(.+?)\s+(?:eten|kopen|halen)$/);
  if(action){
   const parts=action[1].split(/\s+(?:en|maar)\s+(?=(?:een|de|het|mijn|onze|zijn|haar)\s+)/);
   for(const phrase of parts){
    if(attribute==='kleur'){
     const c=phrase.match(leadingColorRE);
     // A short noun phrase only: do not attribute an adjective to another
     // object in a longer action or subordinate clause.
     if(c&&/^[a-z][a-z-]*(?:\s+[a-z][a-z-]*){0,2}$/.test(c[2])&&!/\b(?:met|in|op|naar|van|en|die|dat)\b/.test(c[2]))add(c[2],c[1]);
    }else{
     const f=phrase.match(/^(.+?)\s+met\s+(.+)$/);
     if(f)add(f[1],flavorPhrase(f[2]));
    }
   }
  }
 }
 return facts;
}
function attributeDescription(line){
 // A descriptive sentence is not an event in before/after chronology.
 return ['smaak','kleur'].some(attr=>detailFacts(line,attr).some(x=>x.descriptionOnly));
}
function answerDetail(intent,memories,clarified){
 if(!intent.subject.length)return detailUnknown;
 const eligible=memories.filter(m=>allDetailKeys(intent.subject,m.text)&&allDetailKeys(intent.scope,m.text));
 let chosen=null;
 if(clarified&&eligible.includes(clarified))chosen=clarified;
 else if(!intent.scope.length&&eligible.includes(active))chosen=active;
 else if(eligible.length===1)chosen=eligible[0];
 else if(eligible.length>1)return 'Welke herinnering bedoel je precies?';
 if(!chosen)return detailUnknown;
 if(active!==chosen){active=chosen;position=-1;topicContext=null;}
 remember(chosen);
 const hits=memoryLines(chosen).flatMap(line=>detailFacts(line,intent.attribute)).filter(f=>intent.subject.every(k=>f.keys.includes(k)));
 if(!hits.length)return detailUnknown;
 const values=[...new Set(hits.map(f=>norm(f.value).replace(/\s+/g,' ')))];
 if(values.length!==1)return 'Er zijn meerdere details opgeslagen. Kun je je vraag specifieker maken?';
 noteMemory(chosen);
 window.fy46Selected={source:'Levensmomenten'};
 // Leave the timeline position unchanged; the statement is not a new event.
 return hits[0].excerpt;
}

const rules=[
[/\b(kreeg|krijg|gekregen|cadeau\w*|gegeven)\b/, /\b(kreeg|kregen|gekregen|cadeau\w*|gegeven)\b/i],
[/\bmet wie\b/, /\b(samen met|ik was met|ik ging met)\b/i],
[/\bhoe oud\b/, /\b\d+\s+jaar oud\b/i],
[/\b(at|gegeten|eten)\b/, /\b(at|aten|gegeten)\b/i],
[/\b(voelde|gevoel)\b/, /\b(voelde|blij|verdrietig)\b/i],
[/\b(waar|welke plaats|welk land)\b/, /\b(?:in|naar|bij|op)\s+(?:[A-Z][\p{L}-]+|(?:het|de)\s+(?:strand|camping|school|markt|station|luchthaven))\b/u],
[/\b(wat deed|wat deden|wat heb .* gedaan|wat ging .* doen)\b/, /\b(ging|gingen|deed|deden|gezwommen|zwemmen|gespeeld|gewandeld|bezocht)\b/i]
];
function reset(){active=null;position=-1;topicContext=null;pendingMoment=null;}
let pendingClarification=null, pendingMoment=null;
let lastDialogueAnswer="";
function clarificationOptions(){
 const labels=[...new Set(data.filter(m=>m.type==='moments'&&typeof m.text==='string').map(m=>m.text.split(/[.!?\n]/)[0].trim()).filter(Boolean))].slice(0,4);
 return labels.length?' Bijvoorbeeld: '+labels.map(x=>x.replace(/\s*\/\s*/g,', ').trim()).join('. ')+'.':'';
}
function resetSession(){pendingOffer=null;spoken.clear();offered.clear();lastDialogueAnswer="";Object.keys(counts).forEach(k=>delete counts[k]);pendingClarification=null;reset();visited=[];firstVisited=[];lastComparison=[];discussed=[];window.fy461Last=null;window.fy46Selected=null;window.fy50OnlyNew=false;window.fy50Opened?.clear();}
// V5.5: conservative whole-question paraphrases; retain explicit topic words.
function naturalQuestion(raw){
 const corrected=raw.replace(/\b(?:waneer|waner|wanneer)\b/gi,'wanneer');
 const q=norm(corrected.trim()).replace(/[!?.,]+$/g,'').replace(/\s+/g,' ');
 const variants=[
 [/^(?:(?:kun|kan|wil|zou) (?:je|jij) (?:dat|het|je laatste antwoord) (?:nog (?:een keer|eens|maals) |opnieuw )?(?:zeggen|herhalen)(?: kunnen)?|zeg (?:dat|het) nog (?:een keer|eens)|herhaal (?:je laatste antwoord|het laatste antwoord))$/, 'kun je dat herhalen'],
 [/^(?:wat was|welke was) (?:de|onze) (eerste|tweede|derde|laatste|vorige) herinnering (?:waarover (?:we|wij) (?:spraken|praatten|hebben gesproken)|waar (?:we|wij) het over (?:hadden|hebben gehad)|die (?:we|wij) (?:bespraken|hebben besproken))$/, ''],
 [/^(?:en )?(?:wat was (?:je|jouw|het) cadeau(?:tje)?|welk cadeau(?:tje)? (?:heb|had) (?:je|jij) (?:toen )?gekregen|wat (?:heb|had) (?:je|jij) gekregen|wat kreeg (?:je|jij) (?:als cadeau|voor cadeau)|wat (?:ontving|kreeg) (?:je|jij))$/, 'wat kreeg je toen'],
 [/^(?:en )?(?:waar vond (?:dat|het) plaats|op welke locatie was dat|waar ben (?:je|jij) geweest|waar speelde dat zich af)$/, 'waar was dat'],
 [/^(?:en )?(?:wat (?:heb|had) (?:je|jij) gedaan|wat (?:deed|deden) (?:je|jij|jullie) precies|hoe bracht (?:je|jij) daar de tijd door)$/, 'wat deed je daar'],
 [/^(?:en )?(?:welke (?:activiteit(?:en)?|bezigheid|bezigheden) (?:heb|had) (?:je|jij|jullie) (?:(?:daar|toen) )?gedaan|wat voor activiteiten? (?:deed|deden) (?:je|jij|jullie)(?: (?:daar|toen))?|waar hield (?:je|jij) je (?:daar|toen) mee bezig)$/, 'wat deed je daar'],
 [/^(?:en )?(?:wat kwam er daarna|wat volgde daarop|hoe liep dat verder|wat gebeurde er vervolgens)$/, 'wat deed je daarna']
 ];
 // V7.2: bounded polite question wrappers.
 const indirect=q.match(/^(?:kun|kan|wil|zou) (?:je|jij) (?:me |mij )?(?:misschien |nog eens |even )?(?:kunnen )?(?:vertellen|zeggen|uitleggen) (wat|waar|met wie|hoe oud|wanneer|waarom) (.+)$/);
 if(indirect){let tail=indirect[2].replace(/\s+(?:kunnen|alsjeblieft)$/,'');
  tail=tail.replace(/^(je|jij|jullie|we|wij) (deed|deden|kreeg|kregen|at|aten|was|waren)\b/,'$2 $1').replace(/^(je|jij|jullie|we|wij) (.+) (deed|deden|kreeg|kregen|at|aten|was|waren)$/,'$3 $1 $2').replace(/^(je|jij|jullie|we|wij) (.+) (?:hebt|hebben|had|hadden) gedaan$/,'deed $1 $2');
  return indirect[1]+' '+tail;
 }
 const match=variants.find(([re])=>re.test(q));
 if(match&&match[1]==='')return 'wat was de '+q.match(/\b(eerste|tweede|derde|laatste|vorige)\b/)[1]+' herinnering';
 return match?.[1]||corrected;
}
function answer(raw){
 const q=norm(raw.trim()).replace(/[!?.,]+$/g,'').replace(/[,]/g,'').replace(/\s+/g,' ');
 const repeat=naturalQuestion(raw)==='kun je dat herhalen'||/^(kun je dat herhalen|herhaal dat|wat zei je net|zeg dat nog eens)$/.test(q);
 let result;
 if(pendingOffer&&pendingOffer.memory===active&&data.includes(active)&&/^(?:ja(?: graag| vertel maar| natuurlijk| zeker| doe maar| heel graag| alsjeblieft)?|graag|heel graag|vertel maar|doe maar|zeker|natuurlijk|jazeker)$/.test(q)){
  const offer=pendingOffer;pendingOffer=null;window.fy46Selected=null;window.fy50OnlyNew=false;result=offer.lines.join(' ');position=memoryLines(active).indexOf(offer.lines.at(-1));
 }else if(pendingOffer&&/^(?:nee(?: bedankt| liever niet| dank je| dankjewel)?|laat maar|liever niet|hoeft niet)$/.test(q)){pendingOffer=null;result='Prima, we kunnen ook over iets anders praten.';window.fy46Selected=window.fy461Last||null;}
 else {if(!repeat)pendingOffer=null;result=answerOriginal(raw);}
 if(active&&data.includes(active)){const seen=spoken.get(active)||new Set();for(const line of memoryLines(active))if(result.includes(line))seen.add(line);spoken.set(active,seen);}
 const source=window.fy46Selected;
 if(!overviewIntent(q)){
  noteSource(source,result);
  if(memoryEvidence(active,result)){noteMemory(active);if(!source)window.fy46Selected={source:'Levensmomenten'};}
 }
 return videoWording(result,source);
}

function answerOriginal(raw){
const clean=norm(raw.trim()).replace(/[!?.,]+$/g,'').trim();
if(!clean)return 'Typ eerst een vraag.';
const temporalCorrection=clean.match(/^(?:nee[, ]+)?ik bedoel\s+(nadat|na|voordat|voor|toen)\s+(.+)$/);
if(temporalCorrection&&active){pendingMoment=null;return answerCore('wat deed je '+temporalCorrection[1]+' '+temporalCorrection[2]);}
if(pendingMoment){const pending=pendingMoment;pendingMoment=null;if(active===pending.memory&&!/^(wat|waar|wie|hoe|vertel|wanneer|waarom|laat maar)\b/.test(clean)){return answerCore('wat deed je '+pending.direction+' '+clean.replace(/^(?:ik bedoel|nee[, ]+ik bedoel)\s+/,''));}}
if(pendingClarification){
 const pending=pendingClarification;
 if(/^(laat maar|annuleer|vergeet die vraag)$/.test(clean)){pendingClarification=null;return 'Prima. Over welke herinnering wil je iets weten?';}
 const label=clean.replace(/^(?:nee[, ]+ik bedoel|nee[, ]+|ik bedoel|het gaat om|over)\s+/,'').replace(/^(?:mijn|jouw|je|de|het|die|dat)\s+/,'');
 const k=words(label);
 const matches=data.filter(m=>m.type==='moments'&&typeof m.text==='string').map(m=>({m,n:k.filter(w=>words(m.text).includes(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
 const short=k.length>0&&label.split(/\s+/).length<=6&&!/^(wat|waar|hoe|wie|wanneer|waarom|heb|kun|vertel|is|was)\b/.test(label);
 if(short){
  if(!matches.length||matches[0].n===matches[1]?.n)return 'Welke herinnering bedoel je precies? Noem bijvoorbeeld een gebeurtenis of plaats.'+clarificationOptions();
  pendingClarification=null;reset();active=matches[0].m;remember(active);
  return answerCore(pending,active);
 }
 pendingClarification=null;
}
const correction=clean.match(/^(?:nee[, ]+ik bedoel|ik bedoel|nee[, ]+het gaat om)\s+(.+)$/);
if(correction){
 const k=words(correction[1]);
 const matches=data.filter(m=>m.type==='moments'&&typeof m.text==='string').map(m=>({m,n:k.filter(w=>words(m.text).includes(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
 if(matches.length&&matches[0].n!==matches[1]?.n){reset();active=matches[0].m;remember(active);window.fy46Selected=null;window.fy50OnlyNew=false;return active.text;}
 return 'Welke herinnering bedoel je precies?'+clarificationOptions();
}
const result=answerCore(naturalQuestion(raw.replace(/^(oh|o|ah|nou|ja),\s+(?=(?:echt|oke|oké|wat leuk|wat mooi|wat bijzonder|precies)\b)/i,'$1 ')));
if(/^Welke herinnering bedoel je(?: precies)?\?$/.test(result)){pendingClarification=naturalQuestion(raw);return result+clarificationOptions();}
return result;
}
function answerCore(raw,clarified=null){
window.fy46Selected=null;
window.fy50OnlyNew=false;
let q=norm(raw.trim()).replace(/[!?.,]+$/g,'').replace(/\s+/g,' ').trim();
if(!q)return 'Typ eerst een vraag.';
 if(!clarified&&overviewIntent(q)&&! /\buitgebreid\b/.test(q))return recap();
 // V7.4.5: recognize conversation overview intent from topic and discussion cues.
 if(!clarified && /\b(?:onderwerpen|herinneringen|gesprek|gesprekken)\b/.test(q) && /\b(?:besproken|bespraken|gepraat|gesproken|samenvatten|samenvatting)\b/.test(q) && /\b(?:we|wij|ons|onze|samen)\b/.test(q) && /^(?:kun|kan|wil|zou|welke|wat|over welke|geef|vertel|vat)\b/.test(q) && !/\b(?:eerste|laatste|vorige|net|zojuist|uitgebreid|verschil|gemeen)\b/.test(q))q='waar hebben we het over gehad';
 // V7.3.5: normalize equivalent question forms before routing.
 q=q.replace(/^(?:en )?waar (?:was|waren) (?:dat|het) (?:ook al weer|ook alweer|alweer|nog eens)$/,'waar was dat');
 q=q.replace(/^wat (?:heb|hebt|hebben) (je|jij|jullie|we|wij) gegeten\b/,'wat at $1').replace(/^waar hebben (we|wij) het (?:allemaal|precies) over gehad$/,'waar hebben $1 het over gehad');
 q=q.replace(/^(?:kun|kan|wil|zou) (?:je|jij) (?:kort )?samenvatten waar (we|wij) het (?:allemaal |precies )?over hebben gehad$/,'waar hebben $1 het over gehad');
 // V7.4.4: resolve explicit animal chronology through the existing event engine.
 const animalTime=q.match(/^welke dieren zag (?:je|jij|jullie) (nadat|na|voordat|voor) (.+)$/);
 if(animalTime){const event=animalTime[2].replace(/^het eten van /,'').replace(/^(?:je|jij|jullie) (?:de )?/,'').replace(/ (?:had|hadden|hebt) gegeten$/,'');return answerCore('wat deed je '+animalTime[1]+' '+event,clarified);}
 if(/^(?:en )?wat deed je aan het einde van (?:die|de) dag$/.test(q)&&active){const end=memoryLines(active).filter(x=>/^(?:aan het einde|aan het eind|tot slot|als laatste)\b/i.test(x));if(end.length===1){position=memoryLines(active).indexOf(end[0]);return end[0];}}
 // V7.4.3: directional comparison, before independent clause routing.
 if(!clarified){
  const directional=q.match(/^wat (?:deed|at) (?:je|jij) (.+?) wat (?:je|jij) niet (?:deed|at) (.+)$/);
  if(directional){
   const pool=data.filter(m=>m.type==='moments'&&typeof m.text==='string');
   const resolve=term=>{const k=words(term);const ranked=pool.map(m=>({m,n:k.filter(w=>words(memoryLines(m)[0]||'').includes(w)).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n);return ranked.length&&ranked[0].n!==ranked[1]?.n?ranked[0].m:null;};
   const a=resolve(directional[1]),b=resolve(directional[2]);
   if(!a||!b||a===b)return 'Welke twee verschillende herinneringen bedoel je?';
   lastComparison=[a,b];remember(a);remember(b);noteMemory(a);noteMemory(b);active=a;position=-1;topicContext=null;
   const key=line=>{const f=foodObject(line);if(f)return 'eten '+norm(f);return norm(line).replace(/^(?:daarna|vervolgens|toen|eerst|later)\s+/,'').replace(/[.!?]+$/,'');};
   const other=new Set(memoryLines(b).slice(1).map(key));
   const lines=memoryLines(a).slice(1).filter(x=>!other.has(key(x))&&(!/^wat at/.test(q)||foodObject(x)));
   if(!lines.length)return 'Ik kan op basis van de opgeslagen herinneringen geen duidelijk verschil benoemen.';
   return 'Bij '+(memoryLabel(a)||'de eerste herinnering')+' staat: '+lines.join(' ')+' Bij '+(memoryLabel(b)||'de tweede herinnering')+' staat dit niet vermeld.';
  }
 }
 // V7.4.1: route explicit independent clauses before whole-question keyword rules.
 if(!clarified){
  const clauses=q.split(/\s*(?:[;?]|,\s*(?:en\s+)?|\s+(?:en ook|en|maar))\s*(?=(?:wat|waar|met wie|wie|welke|welk|hoe|wanneer|waarom|van welke|heb je|hebt je|is er|zijn er)\b)/).map(x=>x.trim()).filter(Boolean);
  if(clauses.length>1&&clauses.every(x=>/^(?:wat|waar|met wie|wie|welke|welk|hoe|wanneer|waarom|van welke|heb je|hebt je|is er|zijn er)\b/.test(x))){
   const out=[];let previous='';const contexts=[], sources=[]; let videoSource=null,videoOnlyNew=false;
   for(let part of clauses){
    window.fy46Selected=null; window.fy50OnlyNew=false;
    const pool=data.filter(m=>m.type==='moments'&&typeof m.text==='string');
    const k=words(part);const ranked=pool.map(m=>({m,n:k.filter(w=>words(memoryLines(m)[0]||'').includes(w)).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n);
    if(ranked.length&&ranked[0].n!==ranked[1]?.n){if(active!==ranked[0].m){active=ranked[0].m;position=-1;topicContext=null;}}
    let result=null;
    if(/^welke dieren zag (?:je|jij|jullie) (?:nadat|na|voordat|voor)\b/.test(part)){result=answerCore(part);}else if(/^welke dieren\b/.test(part)&&active){
     const lines=memoryLines(active);const animals=lines.map((line,i)=>({line,i})).filter(x=>/\b(?:bekeken|zagen|bezochten|gingen (?:we|wij) naar)\b/i.test(x.line)&&! /\b(dierentuin|park|museum)\b/i.test(x.line));
     const hit=/\b(?:eerste|eerst)\b/.test(part)?animals[0]:/\b(?:daarna|vervolgens)\b/.test(part)?animals.find(x=>x.i>position):animals.length===1?animals[0]:null;
     if(hit){position=hit.i;result=hit.line;}else result='Dat zou ik zo even niet weten.';
    }else if(active&&/^wat (?:at|aten)\b/.test(part)){
     const hits=memoryLines(active).filter(x=>foodObject(x));result=hits.length?hits.join(' '):'Dat zou ik zo even niet weten.';if(hits.length)position=memoryLines(active).indexOf(hits.at(-1));
    }else if(/^(?:welke|wat voor) (?:kleur|smaak)\b/.test(part)){
     result=answerCore(part);
    }else if(active&&/^wat (?:kocht|kochten)\b/.test(part)){
     const hits=memoryLines(active).filter(x=>/\b(?:kocht|kochten|gekocht)\b/i.test(x));result=hits.length===1?hits[0]:'Dat zou ik zo even niet weten.';
    }else result=answerCore(naturalQuestion(part.replace(/^met wie (ging|gingen) (je|jij|jullie|we|wij) daarheen$/,'met wie $1 $2 daar')));
    if(active&&pool.includes(active)){const seen=spoken.get(active)||new Set();for(const line of memoryLines(active))if(result.includes(line))seen.add(line);spoken.set(active,seen);}
    const life=active&&pool.includes(active)&&memoryEvidence(active,result)?active:null;
    if(life){remember(life);noteMemory(life);}
    const label=active&&memoryLabel(active);
    if(life&&label&&/^wat (?:at|aten)\b/.test(part)&&foodClause(active))result=sentence(foodClause(active));
    if(/^welke (?:kleur|smaak)\b/.test(part)&&result==='Dat zou ik zo even niet weten.'){
     const subject=part.match(/^welke (kleur|smaak) had (.+?)(?: die | dat |$)/);if(subject)result='Welke '+subject[1]+' '+subject[2].replace(/\b(?:je|jouw)\b/g,'mijn').replace(/\bspanje\b/g,'Spanje').replace(/\bamsterdam\b/g,'Amsterdam').replace(/\brotterdam\b/g,'Rotterdam')+' had, zou ik zo even niet weten.';
    }
    if(label&&/\b(?:nadat|voordat|na het|voor het)\b/.test(part)&&/^(?:Daarna|Daarvoor)\b/.test(result)){
     const temporal=result.match(/^(Daarna|Daarvoor) (aten we|ging ik|gingen we|kocht ik) (.+)$/);
     if(temporal)result=sentence('Tijdens '+label+' '+temporal[2]+' '+temporal[1].toLowerCase()+' '+temporal[3]);
     else result='Bij '+label+': '+result.charAt(0).toLowerCase()+result.slice(1);
    }
    const selected=window.fy46Selected;
    if(selected){sources.push(selected);if(window.fy461Videos?.(selected)?.length){videoSource=selected;videoOnlyNew=window.fy50OnlyNew;}noteSource(selected,result);}
    result=videoWording(result,selected);
    if(!out.includes(result)){out.push(result);contexts.push(life);}previous=part;
   }
   const mixed=new Set(contexts.filter(Boolean)).size>1;
   window.fy46Selected=videoSource||sources.at(-1)||(contexts.some(Boolean)?{source:'Levensmomenten'}:null);
   window.fy50OnlyNew=videoOnlyNew;
   if(window.fy46Selected)window.fy46Selected={...window.fy46Selected,combinedSources:[...new Set([...contexts.some(Boolean)?['Levensmomenten']:[],...sources.map(x=>x.source)])]};
   return out.map((r,i)=>mixed&&contexts[i]?withContext(contexts[i],r):r).map(r=>/[.!?]$/.test(r)?r:r+'.').join(' ');
  }
 }
 // V7.2: compare two explicitly identified memories using stored facts only.
 if(!clarified){
  if(/^(?:welke van die twee herinneringen bedoelde je|welke twee herinneringen bedoel(?:de)? je)$/.test(q)&&lastComparison.length===2&&lastComparison.every(m=>data.includes(m)))return 'Ik bedoelde beide herinneringen: '+lastComparison.map(m=>memoryLines(m)[0]).join(' ');
  const group=lastComparison.length>=2&&lastComparison.every(m=>data.includes(m))?lastComparison:null;
  const reference=q.match(/^(?:en )?wat (?:hebben|hadden) (?:die|deze|de) (twee|drie|vier|vijf) (?:herinneringen|gebeurtenissen) gemeen$/)||q.match(/^(?:en )?wat (?:is|zijn|was|waren) (?:het verschil|de verschillen|de overeenkomsten?) (?:tussen|van) (?:die|deze|de) (twee|drie|vier|vijf) (?:herinneringen|gebeurtenissen)$/);
  if(reference){const count=['twee','drie','vier','vijf'].indexOf(reference[1])+2;return group&&group.length===count?compareGroup(group,/verschil/.test(q)?'different':'same'):'Welke '+reference[1]+' herinneringen bedoel je?';}
  const ordinal=q.match(/^(?:en )?(?:vertel (?:eens |nog eens )?(?:wat )?meer over|vertel over|wat was) (?:de|die) (eerste|tweede|derde|vierde|vijfde) herinnering$/);
  if(ordinal){const list=group||firstVisited.filter(m=>data.includes(m));const chosen=list[['eerste','tweede','derde','vierde','vijfde'].indexOf(ordinal[1])];if(!chosen)return 'Welke eerdere herinnering bedoel je?';reset();active=chosen;remember(chosen);return chosen.text;}
  const multiFood=q.match(/^wat (?:at|aten) (?:je|jij|jullie|we|wij) (.+)$/);
  if(multiFood){const terms=multiFood[1].split(/,\s*|\s+en\s+/).filter(Boolean);if(terms.length>=2&&terms.length<=5){
   const pool=data.filter(m=>m.type==='moments'&&typeof m.text==='string');const selected=terms.map(term=>{const k=words(term);const ranked=pool.map(m=>({m,n:k.filter(w=>words(m.text).includes(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);return ranked.length&&ranked[0].n!==ranked[1]?.n?ranked[0].m:null;});
   if(selected.every(Boolean)&&new Set(selected).size===selected.length){lastComparison=selected.slice();const out=selected.map(m=>{remember(m);noteMemory(m);const evidence=memoryLines(m).filter(line=>/\b(?:at|aten|eten|gegeten)\b/i.test(line));return (memoryLabel(m)||memoryLines(m)[0]).replace(/^./,c=>c.toUpperCase())+': '+(evidence.join(' ')||'Dat zou ik zo even niet weten.');});active=selected.at(-1);position=-1;topicContext=null;const clauses=selected.map(foodClause);return clauses.every(Boolean)?sentence(joinDutch(clauses.map((x,i)=>i?x.charAt(0).toLowerCase()+x.slice(1):x))):out.join(' ');}
   return 'Kun je de gebeurtenissen of plaatsen iets duidelijker noemen?';
  }}
  // Resolve each explicitly named topic independently, including lists of three or more.
  const listCompare=q.match(/^wat (?:hebben|hadden) (.+?) (?:met elkaar )?gemeen$/)||q.match(/^wat (?:is|zijn) de overeenkomsten? tussen (.+)$/);
  if(listCompare){
   const terms=listCompare[1].split(/,\s*|\s+en\s+/).filter(Boolean);
   if(terms.length>=2){
    const pool=data.filter(m=>m.type==='moments'&&typeof m.text==='string');
    const selected=terms.map(term=>{const k=words(term);const ranked=pool.map(m=>({m,n:k.filter(w=>words(m.text).includes(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);return ranked.length&&ranked[0].n!==ranked[1]?.n?ranked[0].m:null;});
    if(selected.every(Boolean)&&new Set(selected).size===selected.length){lastComparison=selected.slice();selected.forEach(m=>{remember(m);noteMemory(m);});active=selected.at(-1);position=-1;topicContext=null;return compareGroup(selected,'same');}
    return 'Welke herinneringen bedoel je precies? Noem de gebeurtenissen of plaatsen.';
   }
  }
  const same=q.match(/^(?:wat hebben|wat hadden) (.+?) en (.+?) gemeen$/)||q.match(/^(?:wat (?:is|zijn) de overeenkomst(?:en)? tussen) (.+?) en (.+?)$/);
  const different=/^wat (?:is|was) het verschil tussen/.test(q);
  const comparison=same||q.match(/^(?:(?:kun|kan|wil) je (?:de )?)?(?:vergelijk|wat (?:is|was) het verschil tussen) (.+?) (?:met|en) (.+?)(?: vergelijken)?$/)||q.match(/^(?:kun|kan|wil|zou) je (?:me |mij )?(.+?) en (.+?) (?:met elkaar )?(?:kunnen )?vergelijken$/);
  if(comparison){
   const pool=data.filter(m=>m.type==='moments'&&typeof m.text==='string');
   const resolve=term=>{const k=words(term);const ranked=pool.map(m=>({m,n:k.filter(w=>words(m.text).includes(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);return ranked.length&&ranked[0].n!==ranked[1]?.n?ranked[0].m:null;};
   const a=resolve(comparison[1]), b=resolve(comparison[2]);
   if(!a||!b||a===b)return 'Welke twee verschillende herinneringen wil je vergelijken? Noem beide gebeurtenissen of plaatsen.';
   lastComparison=[a,b];remember(a);remember(b);noteMemory(a);noteMemory(b);active=b;position=-1;topicContext=null;
   return compareMemories(a,b,same?'same':different?'different':'both');
  }
 }
// V7.1: explicit multi-part requests and references to discussed memories.
if(!clarified){
 const prior=q.match(/^(?:en )?(.+?)\s+(?:bij|in|over|van|tijdens) (?:de|onze) (eerste|tweede|derde|vorige|laatste) (?:herinnering|gebeurtenis)$/);
 if(prior&&/^(?:wat|waar|met wie|hoe oud)\b/.test(prior[1])){
  const history=firstVisited.filter(m=>data.includes(m));
  const recent=visited.filter(m=>data.includes(m));
  const chosen=prior[2]==='vorige'?recent.filter(m=>m!==active).at(-1):prior[2]==='laatste'?recent.at(-1):history[['eerste','tweede','derde'].indexOf(prior[2])];
  if(!chosen)return 'Welke eerdere herinnering bedoel je?';
  active=chosen;position=-1;topicContext=null;remember(chosen);
  return answerCore(prior[1],chosen);
 }
 const pieces=q.split(/\s*(?:[;?]|,\s*(?:en\s+)?|\s+(?:en ook|en|maar))\s*(?=(?:wat|waar|met wie|hoe oud|wanneer|waarom)\b)/).map(x=>x.trim()).filter(Boolean);
 if(pieces.length>1&&pieces.length<=5&&pieces.every(x=>/^(?:wat|waar|met wie|hoe oud|wanneer|waarom)\b/.test(x))){
  const results=[], contexts=[];
  for(const piece of pieces){
   const result=answerCore(naturalQuestion(piece.replace(/^met wie (ging|gingen) (je|jij|jullie|we|wij) daarheen$/,'met wie $1 $2 daar')));
   results.push(result);contexts.push(active);
   if(/^(?:Welke (?:herinnering|eerdere herinnering)|Welk moment)/.test(result)){if(results.length<pieces.length)results.push('Daarna kunnen we de overige vraag of vragen bespreken.');break;}
  }
  return [...new Set(results.map((r,i)=>contexts[i]&&contexts.some(m=>m&&m!==contexts[i])?contextualExcerpt(contexts[i],r):naturalExcerpt(r)))].join(' ');
 }
}
// V7.4: explicit detail recaps and evidence-backed optional follow-up offers.
if(!clarified){
 const history=firstVisited.filter(m=>data.includes(m));
 if(/^(?:kun je |kan je |wil je )?(?:alle besproken herinneringen (?:kort )?samenvatten|ons gesprek uitgebreid samenvatten|samenvatting van alle besproken herinneringen geven)$/.test(q)){
  return history.length?history.map(m=>naturalExcerpt(m.text)).join(' '):'We hebben nog geen levensmomenten besproken.';
 }
 if(/^(?:wat kan ik nog vragen|welke vraag kan ik nog stellen|heb je nog iets te vertellen|wat kun je nog vertellen)$/.test(q)){
  if(!active||!data.includes(active))return 'Over welke herinnering wil je iets weten?';
  const lines=memoryLines(active), seen=spoken.get(active)||new Set();
  const next=lines.find((line,i)=>i>0&&!seen.has(line));
  if(!next)return 'Wil je een andere opgeslagen herinnering bespreken?';
  pendingOffer={memory:active,lines:[next]};
  return 'Wil je nog een detail uit deze herinnering horen?';
 }
 const priorDetail=q.match(/^(?:en )?(wat|waar|met wie|hoe oud) (.+?) (?:bij|in|over|van|tijdens) (?:de|onze) (vierde|vijfde) (?:herinnering|gebeurtenis)$/);
 if(priorDetail){const chosen=history[priorDetail[3]==='vierde'?3:4];if(!chosen)return 'Welke eerdere herinnering bedoel je?';reset();active=chosen;remember(chosen);return answerCore(priorDetail[1]+' '+priorDetail[2],chosen);}
}
// V5.6: chronological conversation references, restricted to discussed memories.
const valid=visited.filter(m=>data.includes(m));
const unique=[...new Set(valid)];
const first=firstVisited.filter(m=>data.includes(m));
// V5.7: recognize equivalent overview and recent-topic questions.
if(/^(?:waar hadden (?:we|wij) het (?:net|zojuist) over|waar hebben (?:we|wij) het (?:net|zojuist) over gehad|wat hebben (?:we|wij) (?:net|zojuist) besproken)$/.test(q)){
 const recent=active&&valid.includes(active)?active:valid.at(-1);
 return recent?'We hadden het net over deze herinnering. '+recent.text.split(/[.!?\n]/)[0].trim()+'.':'We hebben nog geen levensmomenten besproken.';
}
if(/^(?:welke herinneringen hebben (?:we|wij) besproken|waar hebben (?:we|wij) het over gehad|over welke herinneringen hebben (?:we|wij) gepraat|wat hebben (?:we|wij) besproken|(?:kun|kan|zou) (?:je|jij) ons gesprek (?:kort )?samenvatten(?: kunnen)?|vat ons gesprek (?:kort )?samen|waar hadden (?:we|wij) het over)$/.test(q)){
 return recap();
}
// Resolve specific attribute intent before topic and general keyword retrieval.
const detail=detailQuestion(q);
if(detail){const pool=data.filter(m=>m.type==='moments'&&typeof m.text==='string');if(active&&!pool.includes(active))reset();return answerDetail(detail,pool,clarified);}

// V6.6.2: distinguish explicit favorite-detail questions from story recall.
const favoriteDetail=q.match(/^(?:en )?(?:wat|welk(?:e)?) (?:was|is|waren|zijn) (?:je|jouw) favoriete (restaurant|hotel|strand|gerecht|drankje|winkel|activiteit|plek|kleur|muziek|liedje|film|boek)(?: (.+))?$/);
if(favoriteDetail){
 const [,kind,tail='']=favoriteDetail;
 const memories=data.filter(m=>m.type==='moments'&&typeof m.text==='string');
 const contextual=/^(?:daar|toen|op die vakantie|tijdens die vakantie|op die verjaardag|bij die herinnering)?$/.test(tail);
 const terms=words(tail);
 const ranked=contextual?[]:memories.map(m=>({m,n:terms.filter(w=>words(m.text).includes(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);
 if(ranked.length>1&&ranked[0].n===ranked[1].n)return 'Welke herinnering bedoel je precies?';
 const chosen=contextual?(memories.includes(active)?active:null):ranked[0]?.m;
 if(chosen){
  if(active!==chosen){active=chosen;position=-1;topicContext=null;}
  remember(chosen);
  const evidence=memoryLines(chosen).filter(line=>new RegExp('\\b(?:mijn favoriete '+kind+'|'+kind+' was mijn favoriet)\\b','i').test(line));
  if(evidence.length===1)return evidence[0];
  if(evidence.length>1)return 'Er zijn meerdere antwoorden opgeslagen. Kun je je vraag specifieker maken?';
 }
 return 'Dat zou ik zo even niet weten.';
}
const recall=q.match(/^(?:(?:even )?(?:ga )?terug naar|vertel opnieuw over|vertel nog eens over|vertel nog eens de|wat was) (.+)$/);
if(recall){const term=recall[1];const generic=/^(?:(?:de|onze|mijn|jouw) )?(?:vorige|eerste|tweede|derde|laatste|laatst besproken|eerder besproken) herinnering$/.test(term);let found;
 if(generic){if(term.includes('eerste'))found=first[0];else if(term.includes('tweede'))found=first[1];else if(term.includes('derde'))found=first[2];else if(term.includes('vorige'))found=valid.filter(m=>m!==active).at(-1);else if(term.includes('eerder besproken')){const earlier=unique.filter(m=>m!==active);if(earlier.length===1)found=earlier[0];}else found=valid.at(-1);}
 else {const k=words(term);const matches=unique.map(m=>({m,n:k.filter(w=>words(m.text).includes(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n);if(matches.length&&matches[0].n!==matches[1]?.n)found=matches[0].m;}
 if(found){reset();active=found;remember(found);return found.text;}
 if(generic||/^(?:ga terug naar|terug naar|vertel opnieuw over|vertel nog eens over)/.test(q))return 'Welke eerdere herinnering bedoel je?';
}

const social=[[/^(?:oh |o |ja |nou )?(?:wat (?:(?:heel|ontzettend|erg|enorm|super) )?leuk|dat is (?:heel )?leuk|dat klinkt (?:(?:heel|erg|ontzettend) )?(?:leuk|gezellig|fijn|mooi)|wat gezellig|heel gezellig|wat mooi|dat is mooi|wat fijn|heel leuk|geweldig|fantastisch|super|tof|leuk|mooi|fijn|bijzonder|wat bijzonder)$/, 'positive'],[/^(?:heel erg bedankt|hartelijk bedankt|bedankt|dank je|dankjewel|dank je wel|thanks)$/, 'thanks'],[/^(?:ha(?:ha)+|wat grappig|grappig|dat is grappig|daar moet ik om lachen)$/, 'funny'],[/^(?:dat is serieus|wat ernstig|dat klinkt ernstig)$/, 'serious']];
if(/^(?:ok|oke|oké|ok dan|oke dan|aha|ah oke|oh oke|duidelijk|helemaal duidelijk|ik begrijp het|ik snap het|goed om te weten|interessant|dat begrijp ik|ik snap het nu|ah duidelijk)$/.test(q)){window.fy46Selected=window.fy461Last||null;return vary('ack',{calm:['Prima.','Fijn dat het duidelijk is.','Goed.'],cheerful:['Helemaal goed!','Mooi!','Prima!'],serious:['Duidelijk.','Goed.','Prima.']});}
if(/^(?:kun je dat herhalen|herhaal dat|wat zei je net|zeg dat nog eens)$/.test(q)){window.fy46Selected=window.fy461Last||null;return lastDialogueAnswer||'Er is nog geen eerder antwoord in dit gesprek.';}
// V5.9: varied conversational acknowledgements, preserving topic and source.
const informal=[
 [/^(?:echt waar|echt|serieus|meen je dat|is dat zo|oh echt|o echt|oh echt waar|o echt waar|ah echt|werkelijk|is dat echt zo)$/, 'surprise', ['Ja, dat klopt.','Inderdaad, zo staat het in de herinnering.','Ja, precies.']],
 [/^(?:wat bijzonder|heel bijzonder|dat is bijzonder|dat klinkt bijzonder|wat interessant|heel interessant|dat is interessant|dat klinkt interessant|wat boeiend|heel boeiend)$/, 'interest', ['Zal ik je er nog iets over vertellen?','Vraag gerust verder.','Wat zou je er nog over willen weten?']],
 [/^(?:vertel gerust verder|ga verder)$/, 'continue', []]
];
const informalMatch=informal.find(([re])=>re.test(q));
if(informalMatch){
 const [,kind,options]=informalMatch;
 if(kind==='continue')q='vertel eens wat meer';
 else {
 window.fy46Selected=window.fy461Last||null;
 const hasMemory=active&&data.includes(active);
 if(!hasMemory&&!topicContext&&!window.fy46Selected)return 'Over welke herinnering wil je iets weten?';
 const key='informal:'+kind;const n=counts[key]||0;counts[key]=n+1;
 if(!hasMemory)return kind==='surprise'?'Dat is gebaseerd op het opgeslagen antwoord.':'Wil je meer weten over dit onderwerp?';
 return kind==='interest'?(['Bijzonder hè!','Fijn dat je dat zegt.','Ja, inderdaad.'][n%3]+' '+conversationPrompt(n)).trim():options[n%options.length];
 }
}
// V5.8.1: acknowledge interest without changing the current memory.
if(/^(?:(?:oh|o|nou) )?(?:wat interessant|heel interessant|dat is interessant|dat klinkt interessant|wat boeiend|heel boeiend)$/.test(q)){
 window.fy46Selected=window.fy461Last||null;
 return active&&data.includes(active)?'Zal ik je er nog iets over vertellen?':topicContext?'Wil je nog iets over dit onderwerp weten?':'Over welke herinnering wil je iets weten?';
}
// Expand only the active stored memory; never invent additional details.
if(/^(?:vertel (?:me |mij )?(?:eens )?(?:wat |iets )?meer(?: daarover)?|vertel (?:eens )?verder|vertel daar eens (?:wat )?meer over|kun je (?:me )?(?:wat )?meer vertellen)$/.test(q)&&!topicContext){
 if(!active||!data.includes(active))return 'Over welke herinnering wil je meer weten?';
 const parts=active.text.match(/[^.!?\n]+[.!?]?/g)?.map(x=>x.trim()).filter(Boolean)||[];
 const remaining=parts.slice(Math.max(0,position+1));
 if(!remaining.length)return 'Meer kan ik je daar helaas niet over vertellen.';
 position=parts.length-1;return remaining.join(' ');
}
if(/^(?:(?:oh|o|ah) )?(?:wat jammer|heel jammer|dat is jammer|dat klinkt verdrietig|wat vervelend|dat klinkt vervelend|wat verdrietig)$/.test(q)){
 window.fy46Selected=window.fy461Last||null;
 return empathize();
}
// V6.3.2: bounded recognition of longer declarative reactions.
const statement=q.replace(/^(?:oh|o|ah|nou|ja)[, ]+/, '');
const mixed=/[?;]|\b(?:maar|en)\s+(?:wat|waar|wie|hoe|wanneer|waarom|kun|heb|vertel)\b/i.test(raw);
if(!mixed){
 const sad=/^(?:wat (?:jammer|vervelend|verdrietig)|(?:dat|het) is (?:heel |erg |echt )?(?:jammer|vervelend|verdrietig)|dat klinkt (?:heel |erg |echt )?(?:verdrietig|vervelend))(?:\s+(?:dat|voor|om|zeg)\b.*)?$/.test(statement);
 const positive=/^(?:dat klinkt(?: als)?|dat is|wat)\s+(?:(?:een|heel|hele|erg|echt|ontzettend|enorm|zo|super)\s+)*(?:mooie?|leuke?|gezellige?|fijne?|geweldige?|fantastische?|bijzondere?)(?:\s+(?:vakantie|herinnering|ervaring|dag|tijd|verhaal|moment|verjaardag|gebeurtenis|dat|zeg)\b.*)?$/.test(statement);
 if(sad||positive){window.fy46Selected=window.fy461Last||null;return sad?empathize():react('positive');}
}
// V6.6: explicit personality questions use only the corresponding saved profile field.
const profileQuestions=[['Humor',/^(?:waar moet (?:je|jij) (?:altijd )?om lachen|wat voor humor heb je|van welke humor houd je)$/],['Emoties',/^(?:wat maakt (?:je|jou) gelukkig|waar word je blij van)$/],['Levenslessen',/^(?:welke levensles zou je willen meegeven|welke levensles wil je meegeven)$/],['Karakter',/^(?:hoe reageer je als iets tegenzit|hoe ga je om met tegenslag)$/],['Gewoontes',/^(?:welke uitspraken gebruik je vaak|wat zeg je vaak)$/]];
const profileQuestion=profileQuestions.find(([,re])=>re.test(q));
if(profileQuestion){let profile={};try{profile=JSON.parse(localStorage.getItem('fyTraining27')||'{}')||{};}catch(e){}const name=profileQuestion[0], saved=profile[name];if(typeof saved==='string'&&saved.trim()){window.fy46Selected={source:'Persoonlijkheid',title:name,text:saved.trim()};return saved.trim();}}
if(/^(?:laten we het over iets anders hebben|ander onderwerp|kunnen we over iets anders praten)$/.test(q)){reset();return vary('transition',{calm:['Natuurlijk. Welke herinnering wil je bespreken?','Prima. Over welk onderwerp wil je iets weten?'],cheerful:['Zeker! Welke herinnering zullen we bespreken?','Goed! Waar wil je het nu over hebben?'],serious:['Welk ander onderwerp wil je bespreken?','Prima. Kies een andere herinnering.']});}
const socialMatch=social.find(([re])=>re.test(q));
if(socialMatch){window.fy46Selected=window.fy461Last||null;return react(socialMatch[1]);}
q=q.replace(/^(?:kun je (?:me )?vertellen|zou je (?:me )?kunnen vertellen) (?:over|iets over) /,'vertel over ').replace(/^waar (?:gebeurde|was|vond) (?:dat|het) (?:plaats)?\s*$/,'waar was dat').replace(/^wat (?:heb|heeft) (?:je|jij) (?:toen|daar) gekregen$/,'wat kreeg je daar').replace(/^wat (?:gingen|ging) (?:jullie|je|jij|we) daarna doen$/,'wat deed je daarna');

// V4.9: contextual video availability and viewing requests.
if(/\b(film(?:pje)?s?|filmpjes|video(?:s)?|opname(?:s)?)\b/.test(q)&&/\b(zien|bekijken|afspelen|tonen|laat|toon|open|heb|heeft|is|zijn|bestaat|beschikbaar|andere|nog)\b/.test(q)){
 const subject=q.match(/\b(?:video(?:s)?|film(?:pje)?s?|filmpjes|opname(?:s)?)\s+(?:van|over|bij)\s+(.+)$/);
 let x=window.fy461Last;
 if(subject&&!/^(?:dat|dit|die|deze|het|daarvan)$/.test(subject[1])){
  const keys=words(subject[1]);
  const hits=(window.fy38InterviewTexts||[]).filter(r=>keys.length&&keys.every(k=>words((r.question||'')+' '+(r.text||'')).includes(k)));
  const groups=new Set(hits.map(r=>JSON.stringify([r.topic,r.question])));
  x=groups.size===1?{...hits.find(r=>r.text)||hits[0],source:'Interviewantwoorden'}:null;
  if(!x)return 'Ik kan geen unieke interviewvideo over dat onderwerp vinden.';
 }
 const videos=window.fy461Videos?.(x)||[];
 window.fy46Selected=videos.length?{...x,source:'Interviewantwoorden',combinedSources:['Interviewantwoorden']}:null;
 if(!videos.length)return 'Bij het vorige antwoord is geen beschikbare interviewvideo gevonden.';
 if(/\b(andere|nog een|meer)\b/.test(q)){
 const remaining=videos.filter(row=>!window.fy50Opened?.has(row.id));
 if(!remaining.length)return 'Alle bijbehorende video’s zijn in dit gesprek al geopend. Je kunt ze hieronder opnieuw openen.';
 window.fy50OnlyNew=true;
 return remaining.length===1?'Er is nog één video die je niet hebt geopend. Die kun je hieronder bekijken.':`Er zijn nog ${remaining.length} video’s die je niet hebt geopend. Kies hieronder welke je wilt bekijken.`;
 }
 return videos.length===1?'Ja, er is een bijbehorende video opgeslagen. Je kunt die hieronder bekijken.':`Ja, er zijn ${videos.length} bijbehorende video's opgeslagen. Kies hieronder welke je wilt bekijken.`;
}

// V3.8: retrieve written answers only, never infer from video.
const topics=[
 ['Humor',/\b(humor|lach\w*|grappig\w*|grap\w*|woordspeling\w*)\b/],
 ['Gewoontes',/\b(gewoonte\w*|uitspraken|wat zeg je vaak|wat doe je vaak|dagelijkse routine)\b/],
 ['Familie',/\b(familie|gezin|gezinsleven)\b/],
 ['Emoties',/\b(vrolijk|gelukkig|blij|geluk|blijdschap)\b/],
 ['Levenslessen',/\b(levensles\w*|advies|raad meegeven|wijze raad|levenswijsheid)\b/],
 ['Karakter',/\b(karakter|tegenslag|tegenzit)\b/],
 ['Herinneringen',/\b(jeugdherinnering\w*)\b/]
];
const read=(key)=>{try{return JSON.parse(localStorage.getItem(key)||'{}')||{};}catch(e){return {};}};
const follow=/^(vertel (me |mij )?(eens )?(wat |iets )?(meer|verder)( daarover)?|nog iets|heb je nog (iets|een voorbeeld)|kun je daar meer over vertellen|en verder|wat nog meer|heb je nog meer|vertel daar eens meer over|kun je meer vertellen|kun je daar iets meer over vertellen|vertel me daar meer over|wat bedoel je daarmee|heb je nog een verhaal|nog een voorbeeld|is er nog iets|en wat nog meer)$/.test(q);
// V6.4: explicit preference evidence, before generic keyword retrieval.
const opinion=q.match(/^(?:en )?(?:wat|welk(?:e)?) (?:vond|vind) (?:je|jij) (?:het )?(?:aller)?(?:leukste|mooiste|fijnste|beste|ergste|belangrijkste)(?: (?:aan|van|tijdens|op|bij) (.+))?$/);
const feeling=q.match(/^(?:en )?hoe voelde(?:n)? (?:je|jij) (?:jezelf|je)?\s*(.*)$/);
const hobby=/^(?:wat is (?:je|jouw) favoriete hobby|wat (?:doe|doet) (?:je|jij) graag in (?:je|jouw) vrije tijd|wat zijn (?:je|jouw) hobby.s)$/.test(q);
if(opinion||feeling||hobby){
 const clean=t=>norm(String(t||'')).replace(/[!?.,]+$/g,'').trim();
 const evidence=[];
 const add=(text,source,title='',id=null)=>{if(typeof text==='string'&&text.trim())evidence.push({text:text.trim(),source,title,id});};
 const training=read('fyTraining34');
 const questionMatches=t=>{const v=clean(t);return v===q||(hobby&&/^(?:wat is (?:een|je|jouw|de) favoriete hobby(?: van je personage)?|wat zijn (?:je|jouw) hobby.s)$/.test(v));};
 for(const x of (training.done||[]))if(questionMatches(x.question))add(x.answer,'Opdrachten',x.question);
 for(const x of (window.fy38InterviewTexts||[]))if(questionMatches(x.question))add(x.text,'Interviewantwoorden',x.question,x.id);
 const contextTerm=opinion?.[1]||feeling?.[1]||'';
 const contextual=/^(?:(?:die|deze|dat|dit|de|het|mijn|jouw) )?(?:vakantie|verjaardag|herinnering|moment|dag|gebeurtenis|daar|toen)?$/.test(contextTerm);
 const relevant=active&&data.includes(active)&&contextual&&(!/vakantie|verjaardag/.test(contextTerm)||clean(active.text).includes(contextTerm.includes('vakantie')?'vakantie':'verjaardag'));
 const explicit=opinion?new RegExp('^(?:ik vond|ik vind|het)\\b.*\\b'+(q.match(/(?:leukste|mooiste|fijnste|beste|ergste|belangrijkste)/)||['leukste'])[0]+'\\b|^het (?:leukste|mooiste|fijnste|beste|ergste|belangrijkste) was\\b','i'): /^(?:ik voelde me|ik voelde mij|ik was (?:blij|verdrietig|gelukkig|bang|nerveus|trots|teleurgesteld|opgelucht))\b/i;
 if(!hobby&&relevant)for(const line of memoryLines(active))if(explicit.test(clean(line)))add(line,'Levensmomenten');
 const distinct=[...new Set(evidence.map(x=>clean(x.text)))];
 if(distinct.length>1)return 'Er zijn verschillende antwoorden opgeslagen. Kun je je vraag specifieker maken?';
 if(evidence.length){window.fy46Selected=evidence[0];return evidence[0].text;}
 return hobby?vary('unknownHobby',{calm:['Mijn favoriete hobby is nog niet opgeslagen.','Daarover is nog geen informatie opgeslagen.'],cheerful:['Mijn favoriete hobby is nog niet opgeslagen.','Daar heb ik nog geen opgeslagen antwoord op.'],serious:['Mijn favoriete hobby is nog niet opgeslagen.','Er is geen opgeslagen antwoord over mijn favoriete hobby.']}):feeling?vary('unknownFeeling',{calm:['Hoe ik me toen voelde, staat niet in de opgeslagen herinneringen.','Over mijn gevoel toen is niets opgeslagen.'],cheerful:['Hoe ik me toen voelde, staat niet in de opgeslagen herinneringen.','Daarover is nog niets opgeslagen.'],serious:['Hoe ik me toen voelde, staat niet in de opgeslagen herinneringen.','De opgeslagen herinnering bevat geen informatie over mijn gevoel.']}):vary('unknownOpinion',{calm:['Dat zou ik zo even niet weten.','Dat weet ik zo even niet.'],cheerful:['Dat zou ik zo even niet weten.','Dat weet ik zo even niet.'],serious:['Dat zou ik zo even niet weten.','Dat weet ik zo even niet.']});
}
const topic=topics.find(([name,re])=>re.test(q)) || (follow && topicContext ? topics.find(([name])=>name===topicContext.name) : null);
if(topic && !/^(wat leuk|wat grappig|grappig|haha|hahaha|dat is grappig)$/.test(q)){
 const [name,re]=topic, profile=read('fyTraining27'), training=read('fyTraining34');
 const candidates=[];
 const add=(text,source,title='',id=null)=>{if(typeof text==='string'&&text.trim())candidates.push({text:text.trim(),source,title,id});};
 // Prefer a saved answer to a matching question over an unrelated story.
 for(const x of data.filter(x=>x.type==='moments')){
  const parts=String(x.text||'').split(/\n/);const first=parts[0];
  if(parts.length>1&&re.test(norm(first)))add(parts.slice(1).join('\n'),'Levensmomenten');
 }
 for(const x of (training.done||[]))if(re.test(norm(x.question||'')))add(x.answer,'Opdrachten',x.question);
 add(profile[name],'Persoonlijkheid',name);
 for(const x of [...(window.fy38InterviewTexts||[])].sort((a,b)=>b.id-a.id))if(x.topic===name||re.test(norm(x.question||'')))add(x.text,'Interviewantwoorden',x.question,x.id);
 // Extra stories can be retrieved as literal excerpts when they contain the topic.
 if(!candidates.length)for(const x of (training.extra||[]))if(re.test(norm(x.answer||'')))add(x.answer,'Extra verhalen');
 if(!follow){
 const generic=new Set(['altijd','moet','vind','vindt','grappig','grappige','lachen','lach','humor','hou','houd','houden']);
 const specific=words(q).filter(w=>!generic.has(w));
 const score=x=> (/^(?:van welke humor|van wat voor humor|welke humor|wat voor humor)/.test(q)&&x.source==='Persoonlijkheid'?200:0)+(norm(x.title||'').replace(/[!?.,]+$/g,'').trim()===q?100:0)+specific.filter(w=>words((x.title||'')+' '+x.text).includes(w)).length*10;
 candidates.sort((a,b)=>score(b)-score(a));
 }
 const unique=candidates.filter((x,i,a)=>a.findIndex(y=>norm(y.text)===norm(x.text))===i);
 const previous=topicContext;
 reset();
 if(unique.length){
  const seen=follow&&previous?.name===name?previous.seen:[];
  const next=unique.find(x=>!seen.includes(x.text));
  topicContext={name,seen:next?[...seen,next.text]:seen};
  if(!next)return 'Over dit onderwerp is geen extra antwoord opgeslagen.';
  window.fy46Selected=next;
  if(!follow){
   if(/^waarom\b/.test(q)&&! /\b(?:omdat|doordat|want|de reden|vanwege)\b/i.test(next.text))return next.text+' Waarom precies, zou ik zo even niet weten.';
   return next.text;
  }
  const prefix={calm:'Er is ook dit antwoord opgeslagen: ',cheerful:'Er is nog een verhaal! ',serious:'Een aanvullend opgeslagen antwoord: '}[styleField.value]||'';
  return prefix+next.text;
 }
 return window.fy45Search?.(q,words(q)) || 'Ik kan daar geen passend opgeslagen antwoord bij vinden.';
}

if(/^(wat leuk|leuk|heel leuk|wat mooi|mooi|geweldig|fantastisch|bijzonder|wat bijzonder|super|tof|wat fijn|fijn)$/.test(q))return react('positive');
if(/^(bedankt|dank je|dankjewel|dank je wel|thanks)$/.test(q))return react('thanks');
if(/^(haha|hahaha|wat grappig|grappig|dat is grappig)$/.test(q))return react('funny');
if(/^(dat is serieus|wat ernstig|dat klinkt ernstig)$/.test(q))return react('serious');
if(/^(hallo|hoi|hey|goedemorgen|goedenavond)$/.test(q))return ({calm:'Hallo. Neem gerust de tijd. Over welke herinnering wil je iets weten?',cheerful:'Hoi! Wat leuk! Welke herinnering zullen we bespreken?',serious:'Hallo. Welke opgeslagen herinnering wil je bespreken?'})[styleField.value];
if(/^(vertel verder|vertel meer|en toen|en daarna|wat gebeurde er toen|wat gebeurde er daarna|wat gebeurde daarna|en wat toen|wat kwam daarna)$/.test(q))q='wat deed je daarna';
if(/^(?:en )?(?:wat (?:deed|deden) (?:je|jij|jullie|we|wij) (?:daarna|vervolgens|toen)|wat gebeurde (?:er )?(?:toen|daarna|vervolgens)|hoe ging het verder|hoe ging dat verder)$/.test(q))q='wat deed je daarna';
q=q.replace(/\b(ontving|ontvangen)\b/g,'kreeg').replace(/\b(presentje|geschenk)\b/g,'cadeau').replace(/\b(geconsumeerd|opgegeten)\b/g,'gegeten').replace(/\b(op welke plek|in welke stad|in welk land)\b/g,'waar').replace(/\b(wat heb je daar gedaan|wat heb jij daar gedaan|wat deed jij daar)\b/g,'wat deed je daar');
const birthdayDate=/\b(wanneer|welke datum|op welke dag)\b/.test(q)&&/\b(jarig|verjaardag|geboren)\b/.test(q)&&!/\b(vierde|gevierd|vieren|feest)\b/.test(q);
const celebrationDate=/\b(wanneer|welke datum|op welke dag)\b/.test(q)&&/\b(verjaardag|verjaardagsfeest)\b/.test(q)&&/\b(vierde|gevierd|vieren|feest)\b/.test(q);
const ageQuestion=/^hoe oud\b/.test(q);
const timeQuestion=/^(?:wanneer|op welke (?:dag|datum)|hoe laat|in welk jaar)\b/.test(q);
const reasonQuestion=/^(?:waarom|om welke reden)\b/.test(q);
const personQuestion=/^wie\b/.test(q);
const mannerQuestion=/^hoe\b/.test(q)&&!/^hoe oud\b/.test(q);
q=q.replace(/\bjarig\b/g,'verjaardag');
const memories=data.filter(m=>m.type==='moments'&&typeof m.text==='string');
if(active&&!memories.includes(active))reset();
// V7.1.4: contextual backward steps use the current timeline position.
if(/^(?:en )?(?:daarvoor|wat (?:deed|deden) (?:je|jij|jullie|we|wij) daarvoor|wat gebeurde (?:er )?daarvoor|wat kwam (?:er )?daarvoor)(?: dan)?$/.test(q)){
 if(!active)return 'Welke herinnering bedoel je?';
 const parts=memoryLines(active);
 if(position<0)return 'Welk moment bedoel je precies?';
 if(position===0||position>=parts.length||!timelineMarker.test(parts[position]))return 'Dat weet ik eerlijk gezegd niet meer.';
 position--;
 return parts[position].replace(/^(?:Daarna|Vervolgens|Daarop|Later|Toen)\b/i,'Daarvoor');
}
// V7.0.2: normalize temporal auxiliaries before matching stored events.
const temporalQ=q.replace(/^(wat (?:deed|deden) (?:je|jij|jullie|we|wij)) ((?:in|op|tijdens|bij) .+?) (nadat|na|voordat|voor) (.+)$/,'$1 $3 $4 $2');
const afterEvent=temporalQ.match(/^(?:en )?(?:wat (?:deed|deden) (?:je|jij|jullie|we|wij)|wat (?:ging|gingen) (?:je|jij|jullie|we|wij) doen|wat (?:gebeurde|kwam)(?: er)?|hoe ging (?:het|dat) verder) (nadat|na|voordat|voor|toen) (.+)$/);
if(afterEvent){
 const canonical=w=>{
  const groups=[['krijg','krijgen','kreeg','kregen','gekregen','ontvangen','ontving'],['zwem','zwemt','zwom','zwommen','zwemmen','gezwommen'],['eet','eten','at','aten','gegeten'],['fiets','fietsen'],['ijs','ijsje','ijsjes'],['bekijk','bekijkt','bekijken','bekeek','bekeken','bekeken','bezocht','bezoeken']];
  return groups.find(g=>g.includes(w))?.[0]||w.replace(/(?:en|e)$/,'');
 };
 const temporalAux=new Set(['nadat','voordat','had','hadden','hebt','waren','klaar','hebben','heeft','ben','bent','zijn','geweest','bij','jouw','mijn','ons','onze','hun','uw']);
 const tokens=t=>[...new Set((norm(t).match(/[a-z0-9]+/g)||[]).filter(w=>w.length>1&&!temporalAux.has(w)&&(!stop.has(w)||/^(kreeg|krijg|gekregen|at|aten|gegeten|ontving|ontvangen)$/.test(w))).map(canonical))];
 const direction=/^(voor|voordat)$/.test(afterEvent[1])?-1:1;
 let event=afterEvent[2];
 if(afterEvent[1]==='toen'&&!/\b(klaar|afgelopen|gestopt|afgerond)\b/.test(event)&&!/\buit (?:het water|het zwembad|de zee) (?:kwam|kwamen)\b/.test(event)){if(active)pendingMoment={memory:active,direction:'na'};return 'Welk moment bedoel je precies?';}
 // V7.3.6: identify explicit topic phrases anywhere in the event clause.
 const qualifiers=[...event.matchAll(/\b(?:in|op|tijdens|bij)\s+([^ ]+(?:\s+[^ ]+){0,7})/g)];
 const topicHits=[];
 for(const match of qualifiers){
  const parts=match[1].split(' ');
  for(let n=parts.length;n>=1;n--){
   const phrase=parts.slice(0,n).join(' '), keys=words(phrase);
   if(!keys.length)continue;
   const found=memories.filter(m=>keys.every(w=>words(memoryLines(m)[0]||'').includes(w)));
   if(found.length===1){topicHits.push({m:found[0],start:match.index,end:match.index+match[0].indexOf(match[1])+phrase.length});break;}
  }
 }
 const topicMatches=[...new Set(topicHits.map(x=>x.m))];
 if(topicMatches.length>1)return 'Welke herinnering bedoel je precies?';
 if(topicMatches.length===1){
  for(const hit of topicHits.sort((a,b)=>b.start-a.start))event=event.slice(0,hit.start)+' '+event.slice(hit.end);
  if(active!==topicMatches[0]){active=topicMatches[0];position=-1;topicContext=null;remember(active);}
 }
 event=event.replace(/\buit (?:het water|het zwembad|de zee) (?:kwam|kwamen|gekomen)\b/g,'zwemmen').replace(/\b(?:klaar|afgelopen|gestopt|afgerond)\b/g,'').replace(/\b(?:was|waren|bent|zijn|met|ging|gingen)\b/g,'');
 const giftReference=/\b(?:cadeau(?:tje)?|geschenk|presentje)\b/.test(event);
 const terms=tokens(event);
 const eligible=m=>(topicMatches.length!==1||m===topicMatches[0])&&(!giftReference||/\b(?:verjaardag|cadeau(?:tje)?|geschenk|presentje)\b/i.test(m.text));
 const locate=m=>{if(!eligible(m))return [];const hits=memoryLines(m).map((line,i)=>({line,i})).filter(({line})=>terms.length&&terms.every(t=>tokens(line).includes(t)||(t==='bekijk'&&/\b(?:ging|gingen) (?:we |wij |ik )?naar\b/i.test(line))));const events=hits.filter(x=>!attributeDescription(x.line));return events.length?events:[];};
 // Prefer current context; switch only when another memory uniquely contains the event.
 let matches=active?locate(active):[];
 if(!matches.length){
  const candidates=memories.filter(m=>m!==active).map(m=>({m,hits:locate(m)})).filter(x=>x.hits.length);
  if(candidates.length>1)return 'Welke herinnering bedoel je precies?';
  if(candidates.length===1){active=candidates[0].m;position=-1;topicContext=null;remember(active);matches=candidates[0].hits;}
 }
 if(!active)return 'Welke herinnering bedoel je?';
 const parts=memoryLines(active);
 if(matches.length>1){pendingMoment={memory:active,direction:direction===1?'na':'voor'};return 'Welk moment bedoel je precies?';}
 if(matches.length===1){
  const i=matches[0].i;
  let next=i+1;while(next<parts.length&&attributeDescription(parts[next]))next++;
  let previousIndex=i-1;while(previousIndex>=0&&attributeDescription(parts[previousIndex]))previousIndex--;
  if(direction===1&&next<parts.length&&timelineMarker.test(parts[next])){position=next;return parts[next];}
  if(direction===-1&&previousIndex>=0&&timelineMarker.test(parts[i])){position=previousIndex;const previous=parts[previousIndex];return previous.replace(/^(?:Daarna|Vervolgens|Daarop|Later|Toen)\b/i,'Daarvoor');}
 }
 return 'Dat weet ik eerlijk gezegd niet meer.';
}
// V7.1.2: focused purchase questions within the active memory.
if(active&&/^(?:en )?wat (?:kocht|kochten) (?:je|jij|jullie|we|wij)(?: (?:daar|toen|daarna|vervolgens|uiteindelijk|tot slot|aan het einde van de dag|aan het eind van de dag))?$/.test(q)){
 const parts=memoryLines(active);
 const hits=parts.map((line,i)=>({line,i})).filter(x=>/\b(kocht|kochten|gekocht)\b/i.test(x.line)&&(!/aan het eind/.test(q)||/aan het eind/i.test(x.line)));
 if(hits.length===1){position=hits[0].i;return hits[0].line;}
 return hits.length?'Welke aankoop bedoel je precies?':'Dat zou ik zo even niet weten.';
}
const keys=[...new Set(words(q))];
const contextOnly=/^(?:wat (?:deed|deden|kreeg|krijg|at|aten) (?:je|jij|jullie|we|wij) (?:daar|toen|daarna|vervolgens)|waar (?:was|waren) (?:dat|je|jij|jullie|we|wij)(?: (?:toen|daar))?|met wie (?:was|waren|ging|gingen) (?:je|jij|jullie|we|wij)(?: (?:daar|toen))?|wat heb (?:je|jij) (?:daar|toen) gedaan)$/.test(q);
if((contextOnly||(ageQuestion&&/^hoe oud (?:werd|was) (?:je|jij) (?:toen|daar)$/.test(q)))&&!clarified){if(!active)return 'Welke herinnering bedoel je?';keys.length=0;}
const ranked=clarified&&memories.includes(clarified)?[{m:clarified,score:1}]:memories.map(m=>({m,score:keys.filter(k=>words(m.text).includes(k)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
// V4.5: search additional written sources when no life moment matches.
if(!ranked.length && keys.length){
 const extra=!(timeQuestion||reasonQuestion||personQuestion||mannerQuestion)?window.fy45Search?.(q,keys):null;
 if(extra){reset();return extra;}
}
const rule=rules.find(([p])=>p.test(q));
// V5.3.1: context-only follow-ups must never select a memory by generic words.
const contextual=/^(?:wat (?:deed|deden|kreeg|krijg|gebeurde|at|aten)\b|waar (?:was|waren)\b|met wie\b|hoe (?:voelde|ging)\b|wat heb\b)/.test(q)&&/\b(daar|dat|toen|daarna|vervolgens)\b/.test(q);
if(contextual&&!clarified&&!active&&!keys.length)return 'Welke herinnering bedoel je?';
const next=/\b(daarna|vervolgens)\b/.test(q);
if(ranked.length){
if(ranked[1]?.score===ranked[0].score){
 const tied=ranked.filter(x=>x.score===ranked[0].score);
 const matching=rule?tied.filter(x=>rule[1].test(x.m.text)):[];
 if(matching.length===1){ranked.splice(0,ranked.length,matching[0]);}
 else if(active&&tied.some(x=>x.m===active)&&(!rule||rule[1].test(active.text))){ranked.splice(0,ranked.length,tied.find(x=>x.m===active));}
 else{reset();return 'Welke herinnering bedoel je precies?';}
}
if(active!==ranked[0].m){active=ranked[0].m;position=-1;topicContext=null;}
remember(active);
}else if(!rule&&!next&&!/\b(daar|toen|erover|verder)\b/.test(q)){
return 'Ik kan daar geen passende herinnering bij vinden. Kun je een gebeurtenis of plaats noemen?';
}else if(keys.length){return 'Ik kan daar geen passende herinnering bij vinden. Kun je een gebeurtenis of plaats noemen?';}
if(!active)return 'Welke herinnering bedoel je?';
const lines=active.text.match(/[^.!?\n]+[.!?]?/g)?.map(s=>s.trim()).filter(Boolean)||[];
// V5.7.2: require evidence of the requested information; do not substitute the whole story.
if(birthdayDate){const date=lines.find(s=>/\b\d{1,2}\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)\b/i.test(s)&&/\b(jarig|geboren|verjaardag is|verjaardag valt)\b/i.test(s));return date||'Mijn geboortedatum is niet opgeslagen bij deze herinnering.';}
if(ageQuestion){const age=lines.find(s=>/\b(?:ik (?:was|werd) \d{1,3}(?: jaar(?: oud)?)?|ik ben \d{1,3} jaar oud)\b/i.test(s));return age||'Hoe oud ik toen was, staat niet in deze herinnering.';}
if(celebrationDate){const date=lines.find(s=>/\b\d{1,2}\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)\b/i.test(s)&&/\b(vierde|gevierd)\b/i.test(s)&&/\bverjaardag\b/i.test(s));return date||'De datum waarop ik mijn verjaardag vierde, is niet opgeslagen.';}
if(timeQuestion||reasonQuestion||personQuestion||mannerQuestion){
 const vacation=lines.find(s=>/^ik was op vakantie in [^.!?]+[.!?]?$/i.test(s));
 if(timeQuestion&&/\bvakantie\b/.test(q)&&vacation)return 'Dat weet ik niet meer precies. Ik weet wel dat '+vacation.replace(/^Ik was op vakantie in (.+?)[.!?]?$/i,'ik in $1 op vakantie was.');
 return timeQuestion?'Dat weet ik niet meer precies. Het tijdstip staat niet duidelijk in deze herinnering.':reasonQuestion?'De reden kan ik niet betrouwbaar uit deze herinnering halen.':personQuestion?'Ik kan niet met zekerheid zeggen wie je bedoelt op basis van deze herinnering.':'Dat kan ik niet betrouwbaar uitleggen op basis van deze herinnering.';
}
if(next){const i=lines.findIndex((s,i)=>i>position&&timelineMarker.test(s));if(i<0)return 'Dat weet ik eerlijk gezegd niet meer.';position=i;return lines[i];}
if(rule&&/^(?:wat (?:deed|deden) (?:je|jij|jullie|we|wij)|wat heb (?:je|jij) .* gedaan)\b/.test(q)&&! /\b(daarna|vervolgens|toen|precies)\b/.test(q)&&lines.length>1){
 const start=lines.findIndex((line,i)=>i>0&&/\b(ging|gingen|deed|deden|zwemmen|gezwommen|bekeken|bezocht|gespeeld|gewandeld|aten|gegeten|kochten)\b/i.test(line));
 if(start>0&&/^ik (?:was op vakantie|ging met|vierde)\b/i.test(lines[0])){position=lines.length-1;return lines.slice(start).join(' ');}
}
if(rule){const i=lines.findIndex(s=>rule[1].test(s));if(i<0)return 'Dat weet ik eerlijk gezegd niet meer.';position=i;return lines[i];}
position=-1;return active.text;
}
ask.onclick=()=>{const raw=question.value,q=raw.trim();window.fy754EnsureContext?.();question.value=raw;reply.textContent=answer(raw);if(q)lastDialogueAnswer=reply.textContent;window.fy45Source?.(q,reply.textContent);if(q)window.fy44Record?.(q,reply.textContent);};
window.fy44ResetContext=resetSession;
window.fy754Snapshot=snapshotTopics;
window.fy44RestoreContext=items=>{
 resetSession();
 for(const item of items||[]){
  const q=typeof item==='string'?item:item.q;if(!q)continue;
  const actual=typeof item==='string'?null:String(item.a||'');
  if(overviewIntent(q)){lastDialogueAnswer=actual||'';}
  else {
   const before=discussed.slice();
   try{lastDialogueAnswer=answer(q);window.fy461Last=window.fy46Selected||null;}
   catch(e){lastDialogueAnswer='';window.fy461Last=null;}
   if(actual!==null&&actual!==lastDialogueAnswer){
    discussed=discussed.filter(x=>before.some(y=>y.key===x.key)||(x.m?memoryEvidence(x.m,actual):norm(actual).includes(norm(x.label))));
   }
   if(actual!==null)lastDialogueAnswer=actual;
  }
  if(typeof item!=='string'){
   if(Array.isArray(item.topics))loadTopics(item.topics);
   for(const id of item.openedVideos||[])window.fy50Opened?.add(id);
  }
 }
};
question.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();ask.click();}});
['fyLiveStart','fyLiveStop'].forEach(id=>document.getElementById(id)?.addEventListener('click',()=>{pendingClarification=null;reset();}));
document.querySelector('footer').textContent='Forever You · V2.6.1 · Personality Improvement';
})();
