// Kai v6: pure logic, no DOM. Tested by test/*.test.mjs (node --test).
// v6: one tap on an item = "need to order" (state.need); no Khatam/Kam/Hai, no money caps.
// The owner decides what helpers see: items with order.allowed, and the dishes in data.dishes.
// Names carry one field per language (hi, en, ne); nm() picks the chosen language, else whatever was entered.
var KHLogic = (function(){
  var MEALS = ['breakfast','lunch','dinner'];
  var LANGS = ['en','hi','ne']; // add a language here and in i18n.js
  var RECENT_DAYS = 2; // a dish eaten in the last 2 days is avoided when another can be made
  var UNITS = {kg:1, g:1, L:1, ml:1, pc:1, dozen:1, pack:1, bunch:1};
  var STORES = {blinkit:'Blinkit', zepto:'Zepto', instamart:'Instamart'};
  // The caps stay in the home config only because the cloud rules still read them; they are huge on purpose.
  var DEFAULT_CAPS = {maxOrder:100000, maxWeek:1000000};

  function I(id,hi,en,emoji,group){return {id:id,hi:hi,en:en,emoji:emoji,group:group};}
  function D(id,hi,en,emoji,meals,needs){return {id:id,hi:hi,en:en,emoji:emoji,meals:meals,needs:needs,recipe:""};}
  var B=['breakfast'], LD=['lunch','dinner'], L=['lunch'], DN=['dinner'];

  // Seed order list: [allowed, qty, unit, est. price ₹ for that qty, max per week (same unit) or null].
  // Prices are rough Dec 2026 quick-commerce guesses; the owner edits them.
  var SEED = {
    pyaz:[1,1,'kg',40,2], tamatar:[1,1,'kg',40,2], aloo:[1,1,'kg',35,2], adrak:[1,100,'g',20,200],
    lehsun:[1,100,'g',30,200], harimirch:[1,100,'g',10,200], dhaniya:[1,1,'bunch',10,3], nimbu:[1,4,'pc',20,8],
    gobhi:[1,1,'pc',40,2], palak:[1,1,'bunch',30,2], shimla:[1,250,'g',30,500], gajar:[1,500,'g',30,1000],
    matar:[1,500,'g',60,1000],
    doodh:[1,1,'L',68,7], dahi:[1,400,'g',40,1200], paneer:[1,200,'g',90,400], ande:[1,6,'pc',50,12],
    makhan:[0,100,'g',60,null], ghee:[0,500,'ml',330,null],
    atta:[1,5,'kg',260,5], chawal:[1,1,'kg',90,2], besan:[1,500,'g',60,500], sooji:[1,500,'g',40,500],
    poha:[1,500,'g',45,500], bread:[1,1,'pack',45,2], ghol:[1,1,'kg',90,2],
    toor:[1,1,'kg',170,1], moong:[1,500,'g',80,500], masoor:[0,500,'g',70,null], chanadal:[0,500,'g',60,null],
    urad:[0,500,'g',80,null], rajma:[0,500,'g',90,null], chhole:[0,500,'g',80,null],
    namak:[0,1,'kg',30,null], haldi:[0,100,'g',35,null], lalmirch:[0,100,'g',45,null], jeera:[0,100,'g',60,null],
    dhaniyapw:[0,100,'g',35,null], garam:[0,100,'g',80,null], rai:[0,100,'g',25,null],
    tel:[0,1,'L',180,null], chai:[0,250,'g',140,null], cheeni:[0,1,'kg',50,null], sabun:[1,1,'pc',99,2],
    // Cleaning & home supplies (section 'home')
    harpic:[1,500,'ml',110,1000], floor:[1,1,'L',200,1], detergent:[1,1,'kg',130,2], dishliquid:[1,500,'ml',110,1000],
    garbage:[1,1,'pack',100,2], scrub:[1,1,'pack',40,2], phenyl:[0,1,'L',90,null], glass:[0,500,'ml',100,null],
    handwash:[0,1,'pack',100,null], tissue:[0,1,'pack',150,null], broom:[0,1,'pc',150,null], mop:[0,1,'pc',200,null]
  };
  function seedOrder(id){
    var s=SEED[id];
    if(!s) return {allowed:false, qty:1, unit:'pc', price:0, maxWeek:null, store:'blinkit'};
    return {allowed:!!s[0], qty:s[1], unit:s[2], price:s[3], maxWeek:s[4], store:'blinkit'};
  }

  function defaultData(){
    var d = {
      version:2,
      homeId:'home-1', // one config object per home (data only; state is separate), so a sync layer can key on homeId later
      settings:{phone:'',pin:'1234',voice:true,ownerName:'',waMode:'web',maxOrder:DEFAULT_CAPS.maxOrder,maxWeek:DEFAULT_CAPS.maxWeek},
      groups:[
        {id:'sabzi',hi:'सब्ज़ी',en:'Vegetables'},
        {id:'dairy',hi:'दूध, दही, अंडे',en:'Dairy & eggs'},
        {id:'anaj',hi:'आटा, चावल',en:'Flour & grains'},
        {id:'dal',hi:'दाल',en:'Dals & beans'},
        {id:'masala',hi:'मसाले',en:'Spices'},
        {id:'other',hi:'बाकी',en:'Other'},
        {id:'clean',hi:'सफ़ाई का सामान',en:'Cleaning',sec:'home'},
        {id:'house',hi:'घर का सामान',en:'Home supplies',sec:'home'}
      ],
      // v4: sections. Kitchen = cook's things; every other section = maid's things. Owner can add sections.
      sections:[{id:'kitchen',hi:'रसोई',en:'Kitchen'},{id:'home',hi:'सफ़ाई और घर',en:'Cleaning & home'}],
      items:[
        I('pyaz','प्याज़','Onion','🧅','sabzi'), I('tamatar','टमाटर','Tomato','🍅','sabzi'),
        I('aloo','आलू','Potato','🥔','sabzi'), I('adrak','अदरक','Ginger','🫚','sabzi'),
        I('lehsun','लहसुन','Garlic','🧄','sabzi'), I('harimirch','हरी मिर्च','Green chilli','🌶️','sabzi'),
        I('dhaniya','हरा धनिया','Coriander leaves','🌿','sabzi'), I('nimbu','नींबू','Lemon','🍋','sabzi'),
        I('gobhi','गोभी','Cauliflower','🥦','sabzi'), I('palak','पालक','Spinach','🥬','sabzi'),
        I('shimla','शिमला मिर्च','Capsicum','🫑','sabzi'), I('gajar','गाजर','Carrot','🥕','sabzi'),
        I('matar','मटर','Green peas','🫛','sabzi'),
        I('doodh','दूध','Milk','🥛','dairy'), I('dahi','दही','Curd','🥣','dairy'),
        I('paneer','पनीर','Paneer','🧀','dairy'), I('ande','अंडे','Eggs','🥚','dairy'),
        I('makhan','मक्खन','Butter','🧈','dairy'), I('ghee','घी','Ghee','🫙','dairy'),
        I('atta','आटा','Wheat flour','🌾','anaj'), I('chawal','चावल','Rice','🍚','anaj'),
        I('besan','बेसन','Gram flour','🟡','anaj'), I('sooji','सूजी','Semolina','🥄','anaj'),
        I('poha','पोहा','Poha','🍘','anaj'), I('bread','ब्रेड','Bread','🍞','anaj'),
        I('ghol','इडली-डोसा घोल','Idli/dosa batter','🥣','anaj'),
        I('toor','अरहर दाल','Toor dal','🟠','dal'), I('moong','मूंग दाल','Moong dal','🟢','dal'),
        I('masoor','मसूर दाल','Masoor dal','🔴','dal'), I('chanadal','चना दाल','Chana dal','🟤','dal'),
        I('urad','उड़द दाल','Urad dal','⚪','dal'), I('rajma','राजमा','Rajma','🫘','dal'),
        I('chhole','काबुली चना','Chickpeas (chhole)','🫘','dal'),
        I('namak','नमक','Salt','🧂','masala'), I('haldi','हल्दी','Turmeric','🟨','masala'),
        I('lalmirch','लाल मिर्च','Red chilli powder','🌶️','masala'), I('jeera','जीरा','Cumin','🌱','masala'),
        I('dhaniyapw','धनिया पाउडर','Coriander powder','🟫','masala'), I('garam','गरम मसाला','Garam masala','🫙','masala'),
        I('rai','राई','Mustard seeds','⚫','masala'),
        I('tel','तेल','Cooking oil','🛢️','other'), I('chai','चाय पत्ती','Tea leaves','🍵','other'),
        I('cheeni','चीनी','Sugar','🍬','other'),
        I('sabun','बर्तन साबुन','Dish soap bar','🧼','clean'), I('dishliquid','बर्तन धोने का लिक्विड','Dishwash liquid','🫧','clean'),
        I('harpic','हार्पिक','Toilet cleaner (Harpic)','🚽','clean'), I('floor','फ़र्श क्लीनर','Floor cleaner','🧴','clean'),
        I('detergent','कपड़े धोने का पाउडर','Detergent','🧺','clean'), I('scrub','बर्तन का स्क्रब','Scrub pads','🧽','clean'),
        I('phenyl','फिनाइल','Phenyl','🧪','clean'), I('glass','शीशा क्लीनर','Glass cleaner','🪟','clean'),
        I('garbage','कूड़े की थैली','Garbage bags','🗑️','house'), I('handwash','हैंडवॉश','Hand wash','🧼','house'),
        I('tissue','टिशू पेपर','Tissue / toilet roll','🧻','house'), I('broom','झाड़ू','Broom','🧹','house'),
        I('mop','पोछा','Mop','🪣','house')
      ],
      dishes:[
        D('alooparatha','आलू पराठा','Aloo paratha','🫓',B,['atta','aloo']),
        D('paneerparatha','पनीर पराठा','Paneer paratha','🫓',B,['atta','paneer']),
        D('pyazparatha','प्याज़ पराठा','Onion paratha','🫓',B,['atta','pyaz']),
        D('gobhiparatha','गोभी पराठा','Gobhi paratha','🫓',B,['atta','gobhi']),
        D('dosa','डोसा','Dosa','img:dosa',B,['ghol']),
        D('masaladosa','मसाला डोसा','Masala dosa','img:dosa',B,['ghol','aloo','pyaz']),
        D('idli','इडली सांभर','Idli sambar','⚪',B,['ghol','toor']),
        D('poha','पोहा','Poha','🍘',B,['poha','pyaz']),
        D('upma','उपमा','Upma','🥣',B,['sooji']),
        D('chilla','बेसन चीला','Besan chilla','🥞',B,['besan']),
        D('omelette','ऑमलेट','Omelette','🍳',B,['ande','pyaz']),
        D('bhurji','अंडा भुर्जी','Egg bhurji','🍳',B.concat(DN),['ande','pyaz','tamatar']),
        D('breadomelette','ब्रेड ऑमलेट','Bread omelette','🥪',B,['ande','bread']),
        D('aloopuri','आलू पूरी','Aloo puri','🥔',B,['atta','aloo','tel']),
        D('dalchawal','दाल चावल','Dal rice','🍛',LD,['toor','chawal']),
        D('rajmachawal','राजमा चावल','Rajma rice','🍛',L,['rajma','chawal']),
        D('chhole','छोले रोटी / चावल','Chhole with roti or rice','🫘',L,['chhole','pyaz','tamatar']),
        D('kadhi','कढ़ी चावल','Kadhi rice','🍛',L,['besan','dahi','chawal']),
        D('aloogobhi','आलू गोभी + रोटी','Aloo gobhi with roti','🥦',LD,['aloo','gobhi','atta']),
        D('palakpaneer','पालक पनीर + रोटी','Palak paneer with roti','🥬',LD,['palak','paneer','atta']),
        D('matarpaneer','मटर पनीर + रोटी','Matar paneer with roti','🧀',LD,['matar','paneer','atta']),
        D('aloomatar','आलू मटर + रोटी','Aloo matar with roti','🥔',LD,['aloo','matar','atta']),
        D('jeerarice','जीरा राइस + दाल','Jeera rice with dal','🍚',L,['chawal','jeera','toor']),
        D('khichdi','खिचड़ी','Khichdi','🥣',DN,['moong','chawal']),
        D('daltadka','दाल तड़का + रोटी','Dal tadka with roti','🍲',DN,['toor','atta']),
        D('moongdal','मूंग दाल + रोटी','Moong dal with roti','🍲',DN,['moong','atta']),
        D('masoordal','मसूर दाल + रोटी','Masoor dal with roti','🍲',DN,['masoor','atta']),
        D('chanadal','चना दाल + रोटी','Chana dal with roti','🍲',LD,['chanadal','atta']),
        D('eggcurry','अंडा करी + चावल','Egg curry with rice','🥚',LD,['ande','pyaz','tamatar','chawal']),
        D('paneerbhurji','पनीर भुर्जी + रोटी','Paneer bhurji with roti','🧀',DN,['paneer','pyaz','tamatar','atta']),
        D('shimlaaloo','शिमला मिर्च आलू + रोटी','Capsicum aloo with roti','🫑',LD,['shimla','aloo','atta']),
        D('pulao','वेज पुलाव + रायता','Veg pulao with raita','🍚',LD,['chawal','matar','gajar','dahi'])
      ],
      // plan[0]=Monday ... plan[6]=Sunday
      plan:[
        {breakfast:'alooparatha',lunch:'dalchawal',dinner:'aloogobhi'},
        {breakfast:'poha',lunch:'rajmachawal',dinner:'moongdal'},
        {breakfast:'omelette',lunch:'kadhi',dinner:'palakpaneer'},
        {breakfast:'dosa',lunch:'aloomatar',dinner:'khichdi'},
        {breakfast:'pyazparatha',lunch:'chanadal',dinner:'eggcurry'},
        {breakfast:'upma',lunch:'pulao',dinner:'daltadka'},
        {breakfast:'paneerparatha',lunch:'chhole',dinner:'paneerbhurji'}
      ]
    };
    d.items.forEach(function(it){ it.order=seedOrder(it.id); });
    return d;
  }

  // ---------- Nepali names for the built-in catalog (Hindi and English are in the data above) ----------
  var NE = {
    pyaz:'प्याज', tamatar:'गोलभेडा', aloo:'आलु', adrak:'अदुवा', lehsun:'लसुन', harimirch:'हरियो खुर्सानी', dhaniya:'हरियो धनिया', nimbu:'कागती',
    gobhi:'काउली', palak:'पालुङ्गो', shimla:'भेडे खुर्सानी', gajar:'गाजर', matar:'केराउ', doodh:'दूध', dahi:'दही', paneer:'पनिर', ande:'अण्डा',
    makhan:'मक्खन', ghee:'घिउ', atta:'आटा', chawal:'चामल', besan:'बेसन', sooji:'सुजी', poha:'चिउरा', bread:'पाउरोटी', ghol:'इडली-डोसाको पिठो',
    toor:'रहर दाल', moong:'मुङ दाल', masoor:'मसुरो दाल', chanadal:'चना दाल', urad:'मास दाल', rajma:'राजमा', chhole:'काबुली चना',
    namak:'नुन', haldi:'बेसार', lalmirch:'खुर्सानीको धुलो', jeera:'जिरा', dhaniyapw:'धनियाँको धुलो', garam:'गरम मसला', rai:'तोरी',
    tel:'तेल', chai:'चिया पत्ती', cheeni:'चिनी', sabun:'भाँडा धुने साबुन', dishliquid:'भाँडा धुने लिक्विड', harpic:'हार्पिक (शौचालय)',
    floor:'भुइँ सफा गर्ने', detergent:'लुगा धुने पाउडर', scrub:'भाँडा माझ्ने स्क्रब', phenyl:'फिनाइल', glass:'सिसा सफा गर्ने',
    garbage:'फोहोरको झोला', handwash:'ह्यान्डवास', tissue:'टिस्यु पेपर', broom:'कुचो', mop:'पोछा',
    // dishes (ids do not clash with items except 'poha', 'chanadal', 'chhole': a dish and an item may share a name)
    d_alooparatha:'आलु पराठा', d_paneerparatha:'पनिर पराठा', d_pyazparatha:'प्याज पराठा', d_gobhiparatha:'काउली पराठा', d_dosa:'डोसा',
    d_masaladosa:'मसाला डोसा', d_idli:'इडली साम्बार', d_poha:'चिउरा', d_upma:'उपमा', d_chilla:'बेसनको चिल्ला', d_omelette:'अम्लेट',
    d_bhurji:'अण्डा भुर्जी', d_breadomelette:'पाउरोटी अम्लेट', d_aloopuri:'आलु पुरी', d_dalchawal:'दालभात', d_rajmachawal:'राजमा भात',
    d_chhole:'छोले, रोटी वा भात', d_kadhi:'कढी भात', d_aloogobhi:'आलु काउली र रोटी', d_palakpaneer:'पालुङ्गो पनिर र रोटी',
    d_matarpaneer:'केराउ पनिर र रोटी', d_aloomatar:'आलु केराउ र रोटी', d_jeerarice:'जिरा भात र दाल', d_khichdi:'खिचडी',
    d_daltadka:'दाल तड्का र रोटी', d_moongdal:'मुङ दाल र रोटी', d_masoordal:'मसुरो दाल र रोटी', d_chanadal:'चना दाल र रोटी',
    d_eggcurry:'अण्डा करी र भात', d_paneerbhurji:'पनिर भुर्जी र रोटी', d_shimlaaloo:'भेडे खुर्सानी आलु र रोटी', d_pulao:'भेज पुलाउ र रायता',
    g_sabzi:'तरकारी', g_dairy:'दूध, दही, अण्डा', g_anaj:'आटा, चामल', g_dal:'दाल', g_masala:'मसला', g_other:'अन्य', g_clean:'सफाइको सामान', g_house:'घरको सामान',
    s_kitchen:'भान्सा', s_home:'सफाइ र घर'
  };
  function addNe(d){
    d.items.forEach(function(x){ if(NE[x.id]) x.ne=NE[x.id]; });
    d.dishes.forEach(function(x){ if(NE['d_'+x.id]) x.ne=NE['d_'+x.id]; });
    d.groups.forEach(function(x){ if(NE['g_'+x.id]) x.ne=NE['g_'+x.id]; });
    d.sections.forEach(function(x){ if(NE['s_'+x.id]) x.ne=NE['s_'+x.id]; });
    return d;
  }
  var baseDefault=defaultData;
  defaultData=function(){ return addNe(baseDefault()); };

  // The name to show: the chosen language, else English, Hindi, Nepali: whatever the owner entered.
  function nm(o,lang){
    if(!o) return '';
    var order=[lang,'en','hi','ne'];
    for(var i=0;i<order.length;i++){ var v=o[order[i]]; if(typeof v==='string' && v.trim()) return v.trim(); }
    return '';
  }

  function freshState(){ return {need:{}, chosen:{}}; }
  function pad2(n){return (n<10?'0':'')+n;}
  function dateKey(d){ return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate()); }
  function keyToUTC(k){ var p=k.split('-'); return Date.UTC(+p[0],+p[1]-1,+p[2]); }
  function addDays(k,n){ var t=new Date(keyToUTC(k)+n*864e5); return t.getUTCFullYear()+'-'+pad2(t.getUTCMonth()+1)+'-'+pad2(t.getUTCDate()); }
  function dayNumber(k){ return Math.round(keyToUTC(k)/864e5); }
  function weekday(k){ return (new Date(keyToUTC(k)).getUTCDay()+6)%7; } // Mon=0
  function byId(list,id){ for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i]; return null; }

  // ---------- Today: which dish to show ----------
  // Marking an item "need to order" does not stop a dish: the cook may mark milk long before it is gone.
  function recentDishes(state,k,meal){
    var out={};
    for(var i=1;i<=RECENT_DAYS;i++){ var c=state.chosen[addDays(k,-i)]; if(c) MEALS.forEach(function(m){ if(c[m]) out[c[m]]=1; }); }
    var t=state.chosen[k]; if(t) MEALS.forEach(function(m){ if(m!==meal && t[m]) out[t[m]]=1; });
    return out;
  }
  // Only dishes the owner put on this meal. Today's planned dish first, then the rest rotated by the day number.
  function candidates(data,k,meal){
    var planned=(data.plan[weekday(k)]||{})[meal];
    var rest=data.dishes.filter(function(d){ return d.meals.indexOf(meal)>=0 && d.id!==planned; });
    var off=rest.length? dayNumber(k)%rest.length : 0;
    rest=rest.slice(off).concat(rest.slice(0,off));
    var p=byId(data.dishes,planned);
    return (p && p.meals.indexOf(meal)>=0 ? [p] : []).concat(rest);
  }
  function pickDish(data,state,k,meal){
    var c=candidates(data,k,meal), recent=recentDishes(state,k,meal);
    var fresh=c.filter(function(d){ return !recent[d.id]; });
    return (fresh[0]||c[0]||{}).id||null;
  }
  // Returns the dish for the day and meal (remembered for the day), or null when the owner picked none.
  function dishFor(data,state,k,meal){
    var day=state.chosen[k]||(state.chosen[k]={}), cur=byId(data.dishes,day[meal]);
    if(!(cur && cur.meals.indexOf(meal)>=0)){
      var id=pickDish(data,state,k,meal);
      if(id===null){ delete day[meal]; cur=null; } else { day[meal]=id; cur=byId(data.dishes,id); }
    }
    return cur;
  }
  function pruneState(state,k){
    var min=addDays(k,-14);
    Object.keys(state.chosen).forEach(function(d){ if(d<min) delete state.chosen[d]; });
  }

  // ---------- Items: ONE tap = need to order, tap again = undo ----------
  function toggleNeed(state,id,now){
    if(state.need[id]){ delete state.need[id]; return false; }
    state.need[id]=now||Date.now(); return true;
  }
  // Items the owner lets helpers see (owner's list), in catalog order.
  function visibleItems(data){ return data.items.filter(function(it){ return orderOK(it.order); }); }
  function needItems(data,state){ return visibleItems(data).filter(function(it){ return state.need[it.id]; }); }
  // Cloud item status map {id:'khatam'} <-> state.need. The cloud keeps its old word for "marked".
  function statusMap(state){ var m={}; Object.keys(state.need).forEach(function(id){ m[id]='khatam'; }); return m; }
  function applyStatusMap(state,m,now){
    var t=now||Date.now(), n={};
    Object.keys(m||{}).forEach(function(id){ if(m[id]==='khatam'||m[id]==='kam') n[id]=state.need[id]||t; });
    state.need=n;
  }

  // ---------- sections and helper roles ----------
  var ROLES = ['cook','maid','both'];
  function sectionOf(data,it){ var g=byId(data.groups||[],it.group); return (g && g.sec) || 'kitchen'; }
  // cook = kitchen (and the menu), maid = every other section, both = all.
  function roleSees(role,sec){ return role==='both' || (role==='cook' ? sec==='kitchen' : sec!=='kitchen'); }
  function roleMenu(role){ return role==='both' || role==='cook'; }
  function sectionsFor(data,role){ return (data.sections||[]).filter(function(x){ return roleSees(role,x.id); }); }
  // The section a helper's order is filed under: her only section, or 'all'.
  function orderSec(data,role){ if(role==='cook') return 'kitchen'; if(role==='maid'){ var o=sectionsFor(data,'maid'); return o.length===1?o[0].id:'all'; } return 'all'; }
  function shownItems(data,role,sec){
    return visibleItems(data).filter(function(it){ var s=sectionOf(data,it); return roleSees(role,s) && (sec==='kitchen'? s==='kitchen' : s!=='kitchen'); });
  }

  // Owner inbox: one shopping list from all open orders, same item once, with who asked.
  // orders: cloud orders [{_id,status,by,lines}], who(uid) -> label. Returns {lines, count, orderIds, hasSent}
  function mergeOrders(orders,who){
    var open=(orders||[]).filter(function(o){ return o.status==='sent'||o.status==='ordered'; }), byItem={}, list=[];
    open.forEach(function(o){
      (o.lines||[]).forEach(function(l){
        var m=byItem[l.id];
        if(!m){ m=byItem[l.id]={id:l.id,hi:l.hi,en:l.en,ne:l.ne,emoji:l.emoji,qty:l.qty,unit:l.unit,price:l.price,store:l.store,by:[],orders:[],status:o.status}; list.push(m); }
        var name=who?who(o.by):o.by; if(m.by.indexOf(name)<0) m.by.push(name);
        if(m.orders.indexOf(o._id)<0) m.orders.push(o._id);
        if(o.status==='sent') m.status='sent';
      });
    });
    return {lines:list, count:list.length, orderIds:open.map(function(o){ return o._id; }), hasSent:open.some(function(o){ return o.status==='sent'; })};
  }
  // Items already in an open order (sent or ordered): they show "on the way" and are not sent twice.
  function onTheWay(orders){
    var s={}; (orders||[]).forEach(function(o){ if(o.status==='sent'||o.status==='ordered') (o.lines||[]).forEach(function(l){ s[l.id]=1; }); }); return s;
  }

  // Recipe link (set by the owner per dish): only http(s) URLs. Returns the cleaned URL, or '' when not valid.
  // Rejects javascript:, intent:, file:, data: and anything with spaces or no host. Max 300 characters.
  function cleanRecipeLink(v){
    if(typeof v!=='string') return '';
    v=v.trim();
    if(!v || v.length>300 || /\s/.test(v)) return '';
    var m=/^(https?):\/\/([^\/?#\s]+)([\/?#]\S*)?$/i.exec(v);
    if(!m) return '';
    var host=m[2].replace(/^[^@]*@/,'');
    if(!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/i.test(host) || host.indexOf('.')<0) return '';
    return m[1].toLowerCase()+'://'+m[2]+(m[3]||'');
  }
  // The meal for the time of day: before 11:00 breakfast, before 16:00 lunch, else dinner.
  function mealNow(date){ var h=date.getHours(); return h<11?'breakfast':(h<16?'lunch':'dinner'); }

  // ---------- Owner's item list ----------
  function isNum(x){ return typeof x==='number' && isFinite(x); }
  // An item is shown to helpers only when the owner allowed it AND its config is complete and sane.
  function orderOK(o){
    return !!(o && o.allowed===true && isNum(o.qty) && o.qty>0 && UNITS[o.unit] && isNum(o.price) && o.price>0 && STORES[o.store]); // no weekly limits any more: only the owner's amount counts
  }
  // Cleans one item's order config. Anything broken turns the item off (never on).
  function normOrder(o,id){
    var base=o && typeof o==='object' ? o : seedOrder(id);
    var r={allowed:base.allowed===true, qty:+base.qty, unit:String(base.unit||''), price:Math.round(+base.price),
      maxWeek:(base.maxWeek===null||base.maxWeek===undefined||base.maxWeek==='')?null:+base.maxWeek, store:STORES[base.store]?base.store:'blinkit'};
    if(r.allowed && !orderOK(r)) r.allowed=false;
    if(!UNITS[r.unit]) r.unit='pc';
    if(!isNum(r.qty) || r.qty<=0) r.qty=1;
    if(!isNum(r.price) || r.price<0) r.price=0;
    if(r.maxWeek!==null && !isNum(r.maxWeek)) r.maxWeek=null;
    if(r.allowed && !orderOK(r)) r.allowed=false;
    return r;
  }
  // Switching an item on or off. A newly switched-on item that has no valid config gets the seed one.
  function setAllowed(item,on){
    var o=normOrder(item.order,item.id);
    if(on){ o.allowed=true; if(!orderOK(o)){ var s=seedOrder(item.id); s.allowed=true; o=s.price>0&&s.qty>0?s:{allowed:true,qty:1,unit:'pc',price:1,maxWeek:null,store:'blinkit'}; } }
    else o.allowed=false;
    item.order=o; return orderOK(o)===on;
  }

  // Builds the order Didi can send: the marked items the owner shows her, not already on the way,
  // in the owner's fixed quantity. Nothing in it comes from the helper except which items are marked.
  function buildOrder(data,state,onWay){
    var lines=[], total=0;
    needItems(data,state).forEach(function(it){
      if(onWay && onWay[it.id]) return;
      var o=it.order; total+=o.price;
      lines.push({id:it.id, hi:it.hi||'', en:it.en||'', ne:it.ne||'', emoji:it.emoji||'', qty:o.qty, unit:o.unit, price:o.price, store:o.store});
    });
    return {lines:lines, total:total};
  }

  function fmtNum(n){ return String(Math.round(n*100)/100); }
  function normalizePhone(p){
    var d=String(p||'').replace(/\D/g,'');
    if(d.length===11 && d[0]==='0') d=d.slice(1);
    if(d.length===10) d='91'+d;
    return d;
  }
  function whatsappUrl(phone,text){ var n=normalizePhone(phone); return 'https://wa.me/'+(n?n:'')+'?text='+encodeURIComponent(text); }


  // ---------- home without the cloud: the owner's choices travel inside a link ----------
  function b64(str){ var u=unescape(encodeURIComponent(str)); var b=(typeof btoa==='function')?btoa(u):Buffer.from(u,'binary').toString('base64'); return b.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
  function unb64(s){ s=String(s).replace(/-/g,'+').replace(/_/g,'/'); while(s.length%4) s+='='; var u=(typeof atob==='function')?atob(s):Buffer.from(s,'base64').toString('binary'); return decodeURIComponent(escape(u)); }
  var MCODE={breakfast:'b',lunch:'l',dinner:'d'};
  // Packs name, house, WhatsApp number, helper role, allowed items with their quantity, and dishes. Short on purpose.
  function packHome(owner,config,role){
    var d=validateData({version:3,homeId:'x',items:JSON.parse(JSON.stringify(config.items)),dishes:JSON.parse(JSON.stringify(config.dishes)),groups:config.groups,sections:config.sections,plan:config.plan,settings:{}});
    var cat={}; baseDefault().dishes.forEach(function(x){ cat[x.id]=1; });
    var o={v:1,n:owner.name||'',h:owner.house||'',p:owner.phone||'',r:role||'both',
      i:d.items.filter(function(it){ return orderOK(it.order); }).map(function(it){ return [it.id,it.order.qty]; }),
      d:d.dishes.filter(function(x){ return cat[x.id] && x.meals.length; }).map(function(x){ return [x.id,x.meals.map(function(m){ return MCODE[m]; }).join(''),x.recipe||'']; }),
      c:d.dishes.filter(function(x){ return !cat[x.id] && x.meals.length; }).map(function(x){ return {i:x.id,hi:x.hi||'',en:x.en||'',ne:x.ne||'',m:x.meals.map(function(m){ return MCODE[m]; }).join(''),r:x.recipe||'',e:x.emoji||''}; })};
    return b64(JSON.stringify(o));
  }
  // Reads a packed home back. Every field is checked: this text comes from a link anyone can edit.
  function unpackHome(str){
    var o; try{ o=JSON.parse(unb64(str)); }catch(e){ throw new Error('Bad link'); }
    if(!o || o.v!==1) throw new Error('Bad link');
    var str60=function(x){ return typeof x==='string'?x.slice(0,60):''; };
    var def=baseDefault(), meals=function(c){ return String(c||'').split('').map(function(ch){ return {b:'breakfast',l:'lunch',d:'dinner'}[ch]; }).filter(Boolean); };
    var allow={}; (Array.isArray(o.i)?o.i:[]).slice(0,300).forEach(function(p){ if(Array.isArray(p) && isNum(p[1]) && p[1]>0 && p[1]<=1000) allow[p[0]]=p[1]; });
    def.items.forEach(function(it){ var q=allow[it.id]; if(q){ it.order.allowed=true; it.order.qty=q; it.order.maxWeek=null; } else it.order.allowed=false; });
    var dishes=[]; (Array.isArray(o.d)?o.d:[]).slice(0,200).forEach(function(p){ var x=byId(def.dishes,p[0]); if(x){ x.meals=meals(p[1]); x.recipe=cleanRecipeLink(p[2]); if(x.meals.length) dishes.push(x); } });
    (Array.isArray(o.c)?o.c:[]).slice(0,100).forEach(function(c){ if(c && /^c_[a-z0-9]{1,12}$/.test(c.i) && (str60(c.hi)||str60(c.en)||str60(c.ne))) dishes.push({id:c.i,hi:str60(c.hi),en:str60(c.en),ne:str60(c.ne),emoji:str60(c.e)||'🍽️',meals:meals(c.m),needs:[],custom:true,recipe:cleanRecipeLink(c.r)}); });
    var role=ROLES.indexOf(o.r)>=0?o.r:'both';
    return {ownerName:str60(o.n),houseNo:str60(o.h),ownerPhone:String(o.p||'').replace(/[^\d+]/g,'').slice(0,16),role:role,
      config:{items:def.items,dishes:dishes,groups:def.groups,sections:def.sections,plan:def.plan,settings:{}}};
  }
  // The list as text for WhatsApp / share. lang decides every word; names fall back as nm() does.
  function orderText(lines,lang,title,unitName){
    return title+'\n'+lines.map(function(l){ return '- '+nm(l,lang)+': '+fmtNum(l.qty)+' '+unitName(l.unit); }).join('\n');
  }

  function validateData(d){
    if(!d || typeof d!=='object') throw new Error('No data');
    if(!d.homeId) d.homeId='home-1';
    ['items','dishes','groups','plan'].forEach(function(f){ if(!Array.isArray(d[f])) throw new Error('Missing list: '+f); });
    if(!Array.isArray(d.sections) || !d.sections.length) d.sections=baseDefault().sections;
    if(d.plan.length!==7) throw new Error('Weekly plan needs 7 days');
    var ids={};
    d.items.forEach(function(it){ if(!it||!it.id||!nm(it,'en')) throw new Error('Item needs an id and a name'); if(ids[it.id]) throw new Error('Duplicate item id: '+it.id); ids[it.id]=1; });
    var dids={};
    d.dishes.forEach(function(x){ if(!x||!x.id||!nm(x,'en')||!Array.isArray(x.meals)) throw new Error('Dish needs an id, a name and meals'); if(dids[x.id]) throw new Error('Duplicate dish id: '+x.id); dids[x.id]=1; x.recipe=cleanRecipeLink(x.recipe); });
    if(!d.settings||typeof d.settings!=='object') d.settings={};
    d.settings.maxOrder=DEFAULT_CAPS.maxOrder; d.settings.maxWeek=DEFAULT_CAPS.maxWeek;
    d.items.forEach(function(it){ it.order=normOrder(it.order,it.id); });
    d.version=3;
    return d;
  }
  function normState(st){
    st=st&&typeof st==='object'?st:{};
    var f=freshState();
    Object.keys(f).forEach(function(k){ if(st[k]===undefined||st[k]===null||typeof st[k]!==typeof f[k]||Array.isArray(st[k])!==Array.isArray(f[k])) st[k]=f[k]; });
    return st;
  }

  return {MEALS:MEALS,LANGS:LANGS,UNITS:UNITS,STORES:STORES,ROLES:ROLES,NE:NE,
    defaultData:defaultData,freshState:freshState,seedOrder:seedOrder,dateKey:dateKey,addDays:addDays,weekday:weekday,
    nm:nm,byId:byId,candidates:candidates,dishFor:dishFor,pruneState:pruneState,
    toggleNeed:toggleNeed,visibleItems:visibleItems,needItems:needItems,statusMap:statusMap,applyStatusMap:applyStatusMap,
    sectionOf:sectionOf,roleSees:roleSees,roleMenu:roleMenu,sectionsFor:sectionsFor,orderSec:orderSec,shownItems:shownItems,
    mergeOrders:mergeOrders,onTheWay:onTheWay,cleanRecipeLink:cleanRecipeLink,mealNow:mealNow,
    orderOK:orderOK,normOrder:normOrder,setAllowed:setAllowed,buildOrder:buildOrder,fmtNum:fmtNum,
    normalizePhone:normalizePhone,whatsappUrl:whatsappUrl,packHome:packHome,unpackHome:unpackHome,orderText:orderText,validateData:validateData,normState:normState};
})();
if(typeof module!=='undefined') module.exports=KHLogic;
