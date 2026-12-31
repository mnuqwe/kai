// Kai (Kitchen Helper) v4: pure logic, no DOM. v4 adds item status 'kam' (low), dish-done, Didi view filter.
// Kitchen Helper v2: pure logic, no DOM. Tested by test/logic.test.mjs (node --test).
// v1 parts (dishes, plan, today) are unchanged. v2 adds the owner's order list (allow-list with
// fixed quantities), money caps, and order history.
var KHLogic = (function(){
  var MEALS = ['breakfast','lunch','dinner'];
  var MEAL_NAMES = {breakfast:{hi:'नाश्ता',en:'Breakfast'},lunch:{hi:'दोपहर का खाना',en:'Lunch'},dinner:{hi:'रात का खाना',en:'Dinner'}};
  var DAYS = [{hi:'सोमवार',en:'Mon'},{hi:'मंगलवार',en:'Tue'},{hi:'बुधवार',en:'Wed'},{hi:'गुरुवार',en:'Thu'},{hi:'शुक्रवार',en:'Fri'},{hi:'शनिवार',en:'Sat'},{hi:'रविवार',en:'Sun'}];
  var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var RECENT_DAYS = 2; // a dish eaten in the last 2 days is avoided when another can be made
  var UNITS = {
    kg:{hi:'किलो',en:'kg'}, g:{hi:'ग्राम',en:'g'}, L:{hi:'लीटर',en:'L'}, ml:{hi:'मि.ली.',en:'ml'},
    pc:{hi:'पीस',en:'pc'}, dozen:{hi:'दर्जन',en:'dozen'}, pack:{hi:'पैकेट',en:'pack'}, bunch:{hi:'गड्डी',en:'bunch'}
  };
  var STORES = {blinkit:'Blinkit', zepto:'Zepto', instamart:'Instamart'};
  var STORE_IDS = ['blinkit','zepto','instamart'];
  var REASONS = {
    not_allowed:{hi:'मालिक की लिस्ट में नहीं',en:'not on your order list'},
    pending:{hi:'पहले से मँगाया है',en:'already in a pending order'},
    item_week:{hi:'इस हफ़्ते जितना मिलना था, मिल गया',en:'weekly limit for this item reached'},
    order_cap:{hi:'एक ऑर्डर की सीमा पूरी',en:'over the per-order limit'},
    week_cap:{hi:'इस हफ़्ते का पैसा पूरा',en:'over the weekly money limit'}
  };
  var DEFAULT_CAPS = {maxOrder:800, maxWeek:2500};

  function I(id,hi,en,emoji,group){return {id:id,hi:hi,en:en,emoji:emoji,group:group};}
  function D(id,hi,en,emoji,meals,needs){return {id:id,hi:hi,en:en,emoji:emoji,meals:meals,needs:needs};}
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
  function freshState(){ return {empty:{}, low:{}, sent:{}, chosen:{}, skips:{}, done:{}, orders:[], nextOrderNo:1}; }

  function pad2(n){return (n<10?'0':'')+n;}
  function dateKey(d){ return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate()); }
  function keyToUTC(k){ var p=k.split('-'); return Date.UTC(+p[0],+p[1]-1,+p[2]); }
  function addDays(k,n){ var t=new Date(keyToUTC(k)+n*864e5); return t.getUTCFullYear()+'-'+pad2(t.getUTCMonth()+1)+'-'+pad2(t.getUTCDate()); }
  function dayNumber(k){ return Math.round(keyToUTC(k)/864e5); }
  function weekday(k){ return (new Date(keyToUTC(k)).getUTCDay()+6)%7; } // Mon=0
  function prettyDate(k){ var p=k.split('-'); return (+p[2])+' '+MONTHS[+p[1]-1]+' '+p[0]; }

  function byId(list,id){ for(var i=0;i<list.length;i++) if(list[i].id===id) return list[i]; return null; }
  function missingFor(data,state,dish){
    return (dish.needs||[]).filter(function(id){ return state.empty[id] && byId(data.items,id); });
  }
  function canMake(data,state,dish){ return missingFor(data,state,dish).length===0; }

  function recentDishes(state,k,meal){
    var out={};
    for(var i=1;i<=RECENT_DAYS;i++){ var c=state.chosen[addDays(k,-i)]; if(c) MEALS.forEach(function(m){ if(c[m]) out[c[m]]=1; }); }
    var t=state.chosen[k]; if(t) MEALS.forEach(function(m){ if(m!==meal && t[m]) out[t[m]]=1; });
    return out;
  }

  // Ordered candidates: today's planned dish first, then the rest rotated by the day number.
  function candidates(data,k,meal){
    var planned=(data.plan[weekday(k)]||{})[meal];
    var rest=data.dishes.filter(function(d){ return d.meals.indexOf(meal)>=0 && d.id!==planned; });
    var off=rest.length? dayNumber(k)%rest.length : 0;
    rest=rest.slice(off).concat(rest.slice(0,off));
    var p=byId(data.dishes,planned);
    return (p && p.meals.indexOf(meal)>=0 ? [p] : []).concat(rest);
  }

  function pickDish(data,state,k,meal,exclude){
    var c=candidates(data,k,meal).filter(function(d){ return canMake(data,state,d); });
    var tries=[function(d){return !exclude[d.id] && !recentDishes(state,k,meal)[d.id];}, function(d){return !exclude[d.id];}];
    for(var i=0;i<tries.length;i++){ var f=c.filter(tries[i]); if(f.length) return f[0].id; }
    return null;
  }

  function slot(obj,k){ return obj[k]||(obj[k]={}); }
  function toSet(arr){ var s={}; (arr||[]).forEach(function(x){s[x]=1;}); return s; }

  // Returns {dish, plannedMissing:{dish,missing}|null}. Remembers the choice for the day.
  function getSuggestion(data,state,k,meal){
    var day=slot(state.chosen,k), cur=byId(data.dishes,day[meal]);
    if(!(cur && canMake(data,state,cur))){
      var id=pickDish(data,state,k,meal,toSet((state.skips[k]||{})[meal]));
      if(id===null) id=pickDish(data,state,k,meal,{});
      if(id===null) delete day[meal]; else day[meal]=id;
      cur=byId(data.dishes,day[meal]);
    }
    var planned=byId(data.dishes,(data.plan[weekday(k)]||{})[meal]), pm=null;
    if(planned && !canMake(data,state,planned)) pm={dish:planned, missing:missingFor(data,state,planned).map(function(id){return byId(data.items,id);})};
    return {dish:cur, plannedMissing:pm};
  }

  function swapSuggestion(data,state,k,meal){
    var day=slot(state.chosen,k), sk=slot(state.skips,k), cur=day[meal];
    var list=sk[meal]=(sk[meal]||[]);
    if(cur && list.indexOf(cur)<0) list.push(cur);
    var id=pickDish(data,state,k,meal,toSet(list));
    if(id===null){ sk[meal]=cur?[cur]:[]; id=pickDish(data,state,k,meal,toSet(sk[meal])); }
    if(id!==null) day[meal]=id;
    return getSuggestion(data,state,k,meal);
  }

  // Keeps 14 days of dish memory and 90 days of orders (pending orders are always kept).
  function pruneState(state,k){
    var min=addDays(k,-14);
    if(!state.done) state.done={};
    ['chosen','skips','done'].forEach(function(f){ Object.keys(state[f]).forEach(function(d){ if(d<min) delete state[f][d]; }); });
    var omin=addDays(k,-90);
    state.orders=(state.orders||[]).filter(function(o){ return o.status==='pending' || o.k>=omin; });
  }

  function toggleEmpty(state,id,now){
    if(state.empty[id]){ delete state.empty[id]; delete state.sent[id]; return false; }
    state.empty[id]=now||Date.now(); return true;
  }
  function markArrived(state,id){ delete state.empty[id]; delete state.sent[id]; if(state.low) delete state.low[id]; }
  function markAllArrived(state){ state.empty={}; state.low={}; state.sent={}; }
  function markSent(state,now){ Object.keys(state.empty).forEach(function(id){ if(!state.sent[id]) state.sent[id]=now||Date.now(); }); }

  function emptyItems(data,state){ return data.items.filter(function(it){ return state.empty[it.id]; }); }

  // ---------- v4: Khatam / Kam / Hai per item ----------
  // 'khatam' = finished (blocks dishes, goes in the order), 'kam' = running low (goes in the order,
  // dish can still be made), 'hai' = have it. Stored as state.empty / state.low so v3 code keeps working.
  function itemStatus(state,id){ return state.empty[id]?'khatam':(state.low&&state.low[id]?'kam':'hai'); }
  function setStatus(state,id,st,now){
    if(!state.low) state.low={};
    if(st==='khatam'){ delete state.low[id]; if(!state.empty[id]) state.empty[id]=now||Date.now(); }
    else if(st==='kam'){ delete state.empty[id]; delete state.sent[id]; if(!state.low[id]) state.low[id]=now||Date.now(); }
    else { delete state.empty[id]; delete state.low[id]; delete state.sent[id]; }
    return itemStatus(state,id);
  }
  // Items that should go in the next order: finished first, then low.
  function neededItems(data,state){
    var low=state.low||{};
    return emptyItems(data,state).concat(data.items.filter(function(it){ return low[it.id] && !state.empty[it.id]; }));
  }
  // Cloud status map {id:'khatam'|'kam'} <-> local state.
  function statusMap(state){ var m={}; Object.keys(state.empty).forEach(function(id){ m[id]='khatam'; }); Object.keys(state.low||{}).forEach(function(id){ if(!m[id]) m[id]='kam'; }); return m; }
  function applyStatusMap(state,m,now){
    var t=now||Date.now(), e={}, l={};
    Object.keys(m||{}).forEach(function(id){ if(m[id]==='khatam') e[id]=state.empty[id]||t; else if(m[id]==='kam') l[id]=(state.low&&state.low[id])||t; });
    Object.keys(state.sent).forEach(function(id){ if(!e[id]&&!l[id]) delete state.sent[id]; });
    state.empty=e; state.low=l;
  }
  // Only the items the owner switched on (and set up) are shown to Didi in a linked home.
  function didiItems(data){ return data.items.filter(function(it){ return orderOK(it.order); }); }

  // ---------- v4: sections and helper roles ----------
  var ROLES = {cook:{hi:'खाना बनाना',en:'Cook'}, maid:{hi:'सफ़ाई',en:'Maid'}, both:{hi:'दोनों (खाना + सफ़ाई)',en:'Cook + Maid'}};
  function sectionOf(data,it){ var g=byId(data.groups||[],it.group); return (g && g.sec) || 'kitchen'; }
  // What a role may see and change: cook = kitchen (and the menu), maid = every other section, both = all.
  // role null = this phone alone (no owner app): everything, as in v3.
  function roleSees(role,sec){ return !role || role==='both' || (role==='cook' ? sec==='kitchen' : sec!=='kitchen'); }
  function roleMenu(role){ return !role || role==='both' || role==='cook'; }
  function itemsFor(data,role,sec){ return data.items.filter(function(it){ var s=sectionOf(data,it); return roleSees(role,s) && (!sec || s===sec); }); }
  function sectionsFor(data,role){ return (data.sections||[{id:'kitchen',hi:'रसोई',en:'Kitchen'}]).filter(function(x){ return roleSees(role,x.id); }); }
  // The order section a role sends: 'kitchen', a single other section, or 'all' (both / local)
  function orderSec(data,role){ if(role==='cook') return 'kitchen'; if(role==='maid'){ var o=sectionsFor(data,'maid'); return o.length===1?o[0].id:'all'; } return 'all'; }

  // Owner inbox: one shopping list from all open orders, grouped by app, same item counted once.
  // orders: cloud orders [{_id,status,by,lines,...}], who(uid) -> label. Returns {stores:[{store,lines:[...]}], total, orderIds}
  function mergeOrders(orders,who){
    var open=(orders||[]).filter(function(o){ return o.status==='sent'||o.status==='ordered'; }), byItem={}, list=[];
    open.forEach(function(o){
      (o.lines||[]).forEach(function(l){
        var m=byItem[l.id];
        if(!m){ m=byItem[l.id]={id:l.id,hi:l.hi,en:l.en,emoji:l.emoji,qty:l.qty,unit:l.unit,price:l.price,store:l.store,by:[],orders:[],status:o.status}; list.push(m); }
        var name=who?who(o.by):o.by; if(m.by.indexOf(name)<0) m.by.push(name);
        if(m.orders.indexOf(o._id)<0) m.orders.push(o._id);
        if(o.status==='sent') m.status='sent';
      });
    });
    var stores=[]; STORE_IDS.forEach(function(sid){ var ls=list.filter(function(m){ return m.store===sid; }); if(ls.length) stores.push({store:sid, lines:ls}); });
    var other=list.filter(function(m){ return STORE_IDS.indexOf(m.store)<0; }); if(other.length) stores.push({store:'other', lines:other});
    return {stores:stores, total:list.reduce(function(a,m){ return a+(m.price||0); },0), count:list.length, orderIds:open.map(function(o){ return o._id; })};
  }
  // "Bana diya": state.done[dateKey][meal] = dishId
  function markDone(state,k,meal,dishId){ if(!state.done) state.done={}; var d=state.done[k]||(state.done[k]={}); if(dishId) d[meal]=dishId; else delete d[meal]; }
  function isDone(state,k,meal){ return !!(state.done && state.done[k] && state.done[k][meal]); }
  // The meal for the time of day: before 11:00 breakfast, before 16:00 lunch, else dinner.
  function mealNow(date){ var h=date.getHours(); return h<11?'breakfast':(h<16?'lunch':'dinner'); }

  // ---------- Order list (owner's allow-list) ----------

  function isNum(x){ return typeof x==='number' && isFinite(x); }
  // An item can be ordered only when the owner allowed it AND its config is complete and sane.
  function orderOK(o){
    return !!(o && o.allowed===true && isNum(o.qty) && o.qty>0 && UNITS[o.unit] && isNum(o.price) && o.price>0 &&
      (o.maxWeek===null || (isNum(o.maxWeek) && o.maxWeek>=o.qty)) && STORES[o.store]);
  }
  // Cleans one item's order config. Anything broken turns ordering off for that item (never on).
  function normOrder(o,id){
    var base=o && typeof o==='object' ? o : seedOrder(id);
    var r={allowed:base.allowed===true, qty:+base.qty, unit:String(base.unit||''), price:Math.round(+base.price),
      maxWeek:(base.maxWeek===null||base.maxWeek===undefined||base.maxWeek==='')?null:+base.maxWeek, store:STORES[base.store]?base.store:'blinkit'};
    if(r.allowed && !orderOK(r)) r.allowed=false; // judge the owner's config as given, before any repair
    if(!UNITS[r.unit]) r.unit='pc';
    if(!isNum(r.qty) || r.qty<=0) r.qty=1;
    if(!isNum(r.price) || r.price<0) r.price=0;
    if(r.maxWeek!==null && !isNum(r.maxWeek)) r.maxWeek=null;
    if(r.allowed && !orderOK(r)) r.allowed=false;
    return r;
  }
  function cap(n,def){ n=Math.round(+n); return isNum(n) && n>0 ? n : def; }

  function weekStart(k){ return addDays(k,-weekday(k)); }
  function inWeek(o,k){ var s=weekStart(k); return o.k>=s && o.k<=addDays(s,6); }
  function countedOrders(state,k){ return (state.orders||[]).filter(function(o){ return o.status!=='cancelled' && inWeek(o,k); }); }
  function weekSpent(state,k){ return countedOrders(state,k).reduce(function(s,o){ return s+o.total; },0); }
  function weekQty(state,k,id){
    return countedOrders(state,k).reduce(function(s,o){ return s+o.lines.filter(function(l){return l.id===id;}).reduce(function(a,l){return a+l.qty;},0); },0);
  }
  function pendingIds(state){
    var s={}; (state.orders||[]).forEach(function(o){ if(o.status==='pending') o.lines.forEach(function(l){ s[l.id]=1; }); }); return s;
  }

  // Builds the order Didi can send. Only items that are finished AND on the owner's list, in the owner's
  // fixed quantity, within the money limits. Nothing here comes from Didi except which items are finished.
  function buildOrder(data,state,k,only){
    var st=data.settings||{}, maxOrder=cap(st.maxOrder,DEFAULT_CAPS.maxOrder), maxWeek=cap(st.maxWeek,DEFAULT_CAPS.maxWeek);
    var spent=weekSpent(state,k), pend=pendingIds(state), lines=[], skipped=[], notAllowed=[], total=0;
    neededItems(data,state).forEach(function(it){
      if(only && !only(it)) return;
      var o=it.order;
      if(!orderOK(o)){ notAllowed.push({item:it, reason:'not_allowed'}); return; }
      if(pend[it.id]){ skipped.push({item:it, reason:'pending'}); return; }
      if(o.maxWeek!==null && weekQty(state,k,it.id)+o.qty>o.maxWeek+1e-9){ skipped.push({item:it, reason:'item_week'}); return; }
      if(total+o.price>maxOrder){ skipped.push({item:it, reason:'order_cap'}); return; }
      if(spent+total+o.price>maxWeek){ skipped.push({item:it, reason:'week_cap'}); return; }
      total+=o.price;
      lines.push({id:it.id, hi:it.hi, en:it.en, emoji:it.emoji, qty:o.qty, unit:o.unit, price:o.price, store:o.store});
    });
    return {k:k, lines:lines, total:total, skipped:skipped, notAllowed:notAllowed, weekSpent:spent, maxOrder:maxOrder, maxWeek:maxWeek};
  }

  // Saves the order. Always rebuilds from data (never trusts a draft passed around), so quantities
  // and caps cannot be changed on the way. Returns {order, draft} or null when there is nothing to order.
  function placeOrder(data,state,k,now,only){
    var draft=buildOrder(data,state,k,only);
    if(!draft.lines.length) return null;
    if(!state.orders) state.orders=[];
    var no=state.nextOrderNo||1;
    var order={no:no, k:k, ts:now||Date.now(), lines:draft.lines.map(function(l){ var c={}; for(var f in l) c[f]=l[f]; return c; }),
      total:draft.total, status:'pending', doneAt:null};
    state.orders.push(order);
    state.nextOrderNo=no+1;
    order.lines.forEach(function(l){ if(!state.sent[l.id]) state.sent[l.id]=order.ts; });
    return {order:order, draft:draft};
  }
  function findOrder(state,no){ return (state.orders||[]).filter(function(o){ return o.no===no; })[0]||null; }
  // Didi taps "आ गया": the order is delivered and its items are no longer finished.
  function markDelivered(state,no,now){
    var o=findOrder(state,no); if(!o || o.status!=='pending') return false;
    o.status='delivered'; o.doneAt=now||Date.now();
    o.lines.forEach(function(l){ markArrived(state,l.id); });
    return true;
  }
  // Owner only: the order was not bought. It stops counting against the week; items stay finished.
  function cancelOrder(state,no,now){
    var o=findOrder(state,no); if(!o || o.status!=='pending') return false;
    o.status='cancelled'; o.doneAt=now||Date.now();
    o.lines.forEach(function(l){ delete state.sent[l.id]; });
    return true;
  }
  function pendingOrders(state){ return (state.orders||[]).filter(function(o){ return o.status==='pending'; }); }

  function fmtNum(n){ return String(Math.round(n*100)/100); }
  // 0.5 kg -> "½ किलो" (Hindi) / "0.5 kg" (English)
  function fmtQty(qty,unit,lang){
    var u=UNITS[unit]||{hi:unit,en:unit};
    if(lang==='en') return fmtNum(qty)+' '+u.en;
    var whole=Math.floor(qty), frac=Math.round((qty-whole)*100), F={25:'¼',50:'½',75:'¾'}, s;
    if(frac && F[frac]) s=(whole?whole:'')+F[frac]; else s=fmtNum(qty);
    return s+' '+u.hi;
  }
  function rupees(n){ return '₹'+Math.round(n).toLocaleString('en-IN'); }

  // shortcut: store search URLs guessed from each site's web search; check them if a store changes its site.
  function shopLinks(item,first){
    var q=encodeURIComponent(item.en||item.hi);
    var all={
      blinkit:{name:'Blinkit',url:'https://blinkit.com/s/?q='+q},
      zepto:{name:'Zepto',url:'https://www.zepto.com/search?query='+q},
      instamart:{name:'Instamart',url:'https://www.swiggy.com/instamart/search?custom_back=true&query='+q}
    };
    var ids=STORE_IDS.slice();
    if(first && all[first]){ ids.splice(ids.indexOf(first),1); ids.unshift(first); }
    return ids.map(function(id){ return all[id]; });
  }

  function orderMessage(data,order,draft){
    var wd=DAYS[weekday(order.k)], out=[];
    out.push('🛒 *रसोई ऑर्डर #'+order.no+'* / Kitchen order');
    out.push('📅 '+prettyDate(order.k)+' ('+wd.hi+')');
    out.push('');
    order.lines.forEach(function(l,i){
      out.push((i+1)+'. '+l.emoji+' *'+l.hi+'* — '+l.en);
      out.push('   '+fmtQty(l.qty,l.unit,'en')+' · ~'+rupees(l.price)+' · '+STORES[l.store]);
      shopLinks(l,l.store).forEach(function(s){ out.push('   '+s.name+': '+s.url); });
    });
    out.push('');
    out.push('*कुल / Total: ~'+rupees(order.total)+'* ('+order.lines.length+' items)');
    if(draft){
      out.push('This week: '+rupees(draft.weekSpent+order.total)+' of '+rupees(draft.maxWeek)+' · per order max '+rupees(draft.maxOrder));
      if(draft.skipped.length){
        out.push('');
        out.push('⏸ Not ordered (limits):');
        draft.skipped.forEach(function(s){ out.push('• '+s.item.hi+' — '+s.item.en+' ('+REASONS[s.reason].en+')'); });
      }
      if(draft.notAllowed.length){
        out.push('');
        out.push('ℹ️ Also finished, not on your order list:');
        out.push('• '+draft.notAllowed.map(function(s){ return s.item.hi+' ('+s.item.en+')'; }).join(', '));
      }
    }
    out.push('');
    out.push('Pay and order yourself. Didi taps "आ गया" when it arrives.');
    return out.join('\n');
  }

  // Short plain-text order for SMS / share sheet, grouped by shop app. ASCII only so one SMS stays cheap.
  // "Blinkit: Tomato 1 kg, Pyaz 2 kg / Zepto: Doodh 1 L" on separate lines, then total and cap check.
  function groupedMessage(data,order,draft){
    var out=['Kai order #'+order.no+' ('+prettyDate(order.k)+')'];
    STORE_IDS.forEach(function(id){
      var ls=order.lines.filter(function(l){ return l.store===id; });
      if(ls.length) out.push(STORES[id]+': '+ls.map(function(l){ return l.en+' '+fmtQty(l.qty,l.unit,'en'); }).join(', '));
    });
    var line='Total ~Rs '+Math.round(order.total);
    if(draft){
      var wk=draft.weekSpent+order.total, ok=order.total<=draft.maxOrder && wk<=draft.maxWeek;
      line+=' | Week Rs '+Math.round(wk)+'/'+Math.round(draft.maxWeek)+', per order max Rs '+Math.round(draft.maxOrder)+' | '+(ok?'within caps':'OVER CAP');
    }
    out.push(line);
    if(draft && draft.skipped.length) out.push('Not ordered (limits): '+draft.skipped.map(function(s){ return s.item.en; }).join(', '));
    if(draft && draft.notAllowed.length) out.push('Also finished, not on list: '+draft.notAllowed.map(function(s){ return s.item.en; }).join(', '));
    return out.join('\n');
  }

  // Plain list of finished items (v1 message), used when there is nothing on the order list.
  function buildMessage(data,state,k){
    var items=emptyItems(data,state);
    var lines=['🛒 *रसोई का सामान खत्म* / Kitchen items finished','📅 '+prettyDate(k)+' ('+DAYS[weekday(k)].hi+')',''];
    var groups=data.groups.slice(), known=toSet(groups.map(function(g){return g.id;}));
    if(items.some(function(it){return !known[it.group];})) groups.push({id:'__none',hi:'बाकी',en:'Other'});
    groups.forEach(function(g){
      var gi=items.filter(function(it){ return g.id==='__none' ? !known[it.group] : it.group===g.id; });
      if(!gi.length) return;
      lines.push('*'+g.hi+' / '+g.en+'*');
      gi.forEach(function(it){ lines.push('• '+it.hi+' — '+it.en); });
      lines.push('');
    });
    if(!items.length) lines.push('सब कुछ है 👍 / Nothing finished','');
    lines.push('कुल / Total: '+items.length);
    return lines.join('\n');
  }

  function normalizePhone(p){
    var d=String(p||'').replace(/\D/g,'');
    if(d.length===11 && d[0]==='0') d=d.slice(1);
    if(d.length===10) d='91'+d;
    return d;
  }
  // mode 'web' = https://wa.me link (works in Chrome); 'app' = whatsapp:// (for kiosk browsers that
  // load wa.me as a web page instead of opening the WhatsApp app).
  function whatsappUrl(phone,text,mode){
    var n=normalizePhone(phone);
    if(mode==='app') return 'whatsapp://send?'+(n?'phone='+n+'&':'')+'text='+encodeURIComponent(text);
    return 'https://wa.me/'+(n?n:'')+'?text='+encodeURIComponent(text);
  }

  // sms: URI. The body is encoded with %20 (not +) so every SMS app reads it right.
  function smsUrl(phone,text){ var n=normalizePhone(phone); return 'sms:'+(n?'+'+n:'')+'?body='+encodeURIComponent(text); }

  function validateData(d){
    if(!d || typeof d!=='object') throw new Error('No data');
    if(!d.homeId) d.homeId='home-1';
    ['items','dishes','groups','plan'].forEach(function(f){ if(!Array.isArray(d[f])) throw new Error('Missing list: '+f); });
    if(!Array.isArray(d.sections) || !d.sections.length) d.sections=[{id:'kitchen',hi:'रसोई',en:'Kitchen'},{id:'home',hi:'सफ़ाई और घर',en:'Cleaning & home'}];
    if(d.plan.length!==7) throw new Error('Weekly plan needs 7 days');
    var ids={};
    d.items.forEach(function(it){ if(!it||!it.id||!it.hi) throw new Error('Item needs id and hi'); if(ids[it.id]) throw new Error('Duplicate item id: '+it.id); ids[it.id]=1; });
    var dids={};
    d.dishes.forEach(function(x){ if(!x||!x.id||!x.hi||!Array.isArray(x.meals)) throw new Error('Dish needs id, hi, meals'); if(dids[x.id]) throw new Error('Duplicate dish id: '+x.id); dids[x.id]=1; if(!Array.isArray(x.needs)) x.needs=[]; });
    // v4: dosa had the pancake emoji; saved data on phones gets the dosa picture instead
    d.dishes.forEach(function(x){ if(/dosa/i.test(x.id+' '+(x.en||'')) && x.emoji==='🥞') x.emoji='img:dosa'; });
    d.items.forEach(function(x){ if(x.id==='ghol' && x.emoji==='🥞') x.emoji='🥣'; });
    if(!d.settings||typeof d.settings!=='object') d.settings={};
    var def=defaultData().settings;
    Object.keys(def).forEach(function(k){ if(d.settings[k]===undefined) d.settings[k]=def[k]; });
    if(!/^\d{4}$/.test(String(d.settings.pin))) throw new Error('PIN must be 4 digits');
    d.settings.maxOrder=cap(d.settings.maxOrder,DEFAULT_CAPS.maxOrder);
    d.settings.maxWeek=cap(d.settings.maxWeek,DEFAULT_CAPS.maxWeek);
    if(d.settings.waMode!=='app') d.settings.waMode='web';
    // v1 data has no order list: known items get the seed, unknown items stay not allowed.
    d.items.forEach(function(it){ it.order=normOrder(it.order,it.id); });
    d.version=2;
    return d;
  }
  function normState(st){
    st=st&&typeof st==='object'?st:{};
    var f=freshState();
    Object.keys(f).forEach(function(k){ if(st[k]===undefined||st[k]===null||typeof st[k]!==typeof f[k]||Array.isArray(st[k])!==Array.isArray(f[k])) st[k]=f[k]; });
    st.orders=st.orders.filter(function(o){ return o && isNum(o.no) && typeof o.k==='string' && Array.isArray(o.lines) && isNum(o.total); });
    st.orders.forEach(function(o){ if(['pending','delivered','cancelled'].indexOf(o.status)<0) o.status='pending'; });
    var maxNo=st.orders.reduce(function(m,o){ return Math.max(m,o.no); },0);
    if(!isNum(st.nextOrderNo) || st.nextOrderNo<=maxNo) st.nextOrderNo=maxNo+1;
    return st;
  }
  function exportJSON(data,state,now){
    return JSON.stringify({app:'kitchen-helper',format:2,exportedAt:new Date(now||Date.now()).toISOString(),data:data,state:state},null,2);
  }
  function importJSON(text){
    var o; try{ o=JSON.parse(text); }catch(e){ throw new Error('Not valid JSON'); }
    if(!o || o.app!=='kitchen-helper') throw new Error('Not a kitchen-helper backup');
    return {data:validateData(o.data), state:normState(o.state)};
  }

  return {MEALS:MEALS,MEAL_NAMES:MEAL_NAMES,DAYS:DAYS,UNITS:UNITS,STORES:STORES,STORE_IDS:STORE_IDS,REASONS:REASONS,
    defaultData:defaultData,freshState:freshState,seedOrder:seedOrder,dateKey:dateKey,addDays:addDays,weekday:weekday,prettyDate:prettyDate,
    itemStatus:itemStatus,setStatus:setStatus,neededItems:neededItems,statusMap:statusMap,applyStatusMap:applyStatusMap,didiItems:didiItems,
    markDone:markDone,isDone:isDone,mealNow:mealNow,ROLES:ROLES,sectionOf:sectionOf,roleSees:roleSees,roleMenu:roleMenu,itemsFor:itemsFor,sectionsFor:sectionsFor,orderSec:orderSec,mergeOrders:mergeOrders,
    byId:byId,missingFor:missingFor,canMake:canMake,candidates:candidates,pickDish:pickDish,getSuggestion:getSuggestion,swapSuggestion:swapSuggestion,
    pruneState:pruneState,toggleEmpty:toggleEmpty,markArrived:markArrived,markAllArrived:markAllArrived,markSent:markSent,emptyItems:emptyItems,
    orderOK:orderOK,normOrder:normOrder,weekStart:weekStart,weekSpent:weekSpent,weekQty:weekQty,pendingIds:pendingIds,
    buildOrder:buildOrder,placeOrder:placeOrder,markDelivered:markDelivered,cancelOrder:cancelOrder,pendingOrders:pendingOrders,findOrder:findOrder,
    fmtQty:fmtQty,rupees:rupees,orderMessage:orderMessage,groupedMessage:groupedMessage,smsUrl:smsUrl,buildMessage:buildMessage,
    normalizePhone:normalizePhone,whatsappUrl:whatsappUrl,shopLinks:shopLinks,validateData:validateData,normState:normState,exportJSON:exportJSON,importJSON:importJSON};
})();
if(typeof module!=='undefined') module.exports=KHLogic;
