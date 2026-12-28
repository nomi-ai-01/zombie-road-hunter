'use strict';
const SH = window.SH = {};
SH.CONFIG = {
  TITLE: 'Sky Hunter Rally',
  GD_GAME_ID: '',          // GameDistribution se mili Game ID yahan paste karein. Khali = ads band.
  SAVE_KEY: 'shr_save_v3',
  LEVELS: 30,
  ROAD_LIMIT: 4.3,
  // online leaderboard (Supabase). Publishable key public hoti hai; table par seedhi access band hai.
  SUPABASE_URL: 'https://ugnveqpcikinxwfsizro.supabase.co',
  SUPABASE_KEY: 'sb_publishable_qrSOA72__p1pP_WV19fMJQ__TvzH2Y0',
};

// props: [model, height in metres, weight]
// backdrop: [model, x, height, z]
SH.AREAS = [
  { id:'desert', name:'Desert', sky:['#3f7fd0','#a9d3f2','#f4c58a'], fog:0xf0c089, ground:0xd9a866, music:'m_desert',
    birds:['bird_eagle','bird_goose','bird_gull'],
    near:[['n_cactus_tall',3.2,6],['n_cactus_short',1.6,5],['n_rock_largeA',1.2,3],['n_stone_tallC',2.6,2],['x_rocks',1.2,2],['s_tent',2,1],['n_campfire_stones',.6,1],['a_Town_Sign',6,1],['a_Pipes',.9,1],['x_trafficlight',6,1],['a_Wheels_Stack',1.3,1]],
    far:[['deadtrees',7,3],['t_dead',7,3],['c_tower',13,2],['n_rock_tallA',7,3],['n_rock_tallC',9,3],['n_cliff_block_rock',6,2],['a_Water_Tower',11,1],['a_Container_Red',2.8,1],['n_tree_palm',6,2],['n_tree_palmDetailedTall',7,2],['n_new_palm',7,3]],
    tint:{ leaf:0x4f9444, stone:0xb98250 },
    backdrop:[['n_rock_tallC',-42,30,-108],['n_rock_tallA',-20,17,-116],['mountain',34,30,-118],['n_rock_tallC',55,22,-98],['n_rock_tallC',-60,20,-82],['n_rock_tallA',62,26,-70]] },
  { id:'jungle', name:'Jungle', sky:['#1f6f8f','#7fc4c0','#cfe8b8'], fog:0xb7d9ae, ground:0x3f7f38, music:'m_jungle',
    birds:['bird_eagle','bird_goose','bird_gull','z_wasp'],
    near:[['n_plant_bushLarge',1.5,5],['n_plant_bushDetailed',1.3,5],['n_grass_large',.9,6],['n_flower_redA',.8,3],['n_mushroom_red',.8,2],['n_log_large',1,2],['n_rock_largeB',1.4,2],['s_fence',1.1,1],['n_log_stack',1.2,1]],
    far:[['n_tree_palmDetailedTall',8,4],['n_tree_palmDetailedShort',5.5,3],['n_tree_tall',8,3],['n_tree_oak',7,2],['n_tree_default',6,2],['jungletrees',8,4],['t_birch',8,4],['t_green',7,2],['t_oak',8,3],['maple1',8,3],['maple2',7,3],['pines',8,2],['n_new_detailed',8,4],['n_new_fat',7,3],['n_new_oak',8,3],['n_new_palm',7,3]],
    tint:{ leaf:0x2f9a4a, stone:null },
    backdrop:[['mountain',-40,32,-116],['mountain',36,38,-120],['mountain',-66,26,-78],['mountain',66,24,-80],['mountain',2,18,-132]] },
  { id:'snow', name:'Snow', sky:['#4a6b9c','#a8c0dc','#e8eef6'], fog:0xdbe6f2, ground:0xeef3fa, music:'m_snow',
    birds:['bird_gull','bird_goose'],
    near:[['sn_bush',1.3,8],['n_stone_largeA',1.3,3],['n_log_large',1,1],['s_fence',1.1,2],['s_tent',2,1],['n_campfire_stones',.6,1],['a_Street_Light',4.5,2],['g_rocks',1.2,2],['a_Container_Green',2.8,1],['sn_bare',4,3]],
    far:[['sn_tree',9,8],['sn_dead',7,3],['sn_wide',6,3],['sn_bare',7,2],['pines',9,1],['n_tree_pineTallA',8,1],['n_tree_pineRoundC',6,1],['n_tree_pineDefaultB',7,1],['g_pine',7,2]],
    tint:{ leaf:0xb9d8d2, stone:0xbfccdd },
    backdrop:[['ice_mountain',-42,34,-112],['ice_mountain',4,24,-134],['ice_mountain',42,40,-116],['ice_mountain',-66,28,-76],['ice_mountain',66,26,-78],['cabin',-24,11,-92]] }
];

// front: model ka aage wala rukh (radians se ghuma kar -z karna)
SH.CARS = [
  { id:'car_wrangler', name:'Trail Boss',   price:0,    yaw:Math.PI,    lives:3, handling:11,   bonus:0,   dmg:0 },
  { id:'car_stylized', name:'Sun Runner', price:250,  yaw:Math.PI/2,  lives:3, handling:13,   bonus:.05, dmg:0 },
  { id:'car_adventure',name:'Adventurer', price:600,  yaw:Math.PI,    lives:4, handling:11.5, bonus:.1,  dmg:0 },
  { id:'car_offroad', seat:[-.33, 1.05, .25],  name:'Rally Beast',price:1000, yaw:Math.PI,    lives:4, handling:13,   bonus:.15, dmg:0 },
  { id:'car_soviet', seat:[-.35, .95, .2],   name:'Old Soldier',price:1500, yaw:-Math.PI/2, lives:5, handling:11,   bonus:.15, dmg:.15 },
  { id:'car_renegade', name:'Night Fox',   price:2100, yaw:Math.PI,    lives:4, handling:14.5, bonus:.25, dmg:.15 },
  { id:'car_willys', seat:[-.35, .95, .25],   name:'War Horse',  price:2800, yaw:Math.PI/2,  lives:5, handling:13.5, bonus:.35, dmg:.3 }
];
// naye 3D cars (Kenney Car Kit, CC0): garage mein bhi, traffic mein bhi
for (const [id, name, price, lives, handling, bonus, dmg] of [['taxi','City Taxi',800,3,13,.2,0],['sedan_sports','Sports Sedan',1300,3,15,.2,0],['suv_luxury','Luxury SUV',1900,5,12,.2,.1],['police','Police Cruiser',2400,4,14.5,.3,.2],['van','Cargo Van',2600,6,10.5,.3,.1],['ambulance','Ambulance',3000,6,11,.35,.1],['firetruck','Fire Truck',3600,7,10,.4,.4],['race','Formula Racer',4200,3,17,.6,.3]])
  SH.CARS.push({ id:'kc_' + id, name, price, yaw:Math.PI, lives, handling, bonus, dmg });
SH.CARS.push(
  { id:'kc_sedan', name:'City Sedan', price:0, yaw:Math.PI, lives:3, handling:11, bonus:0, dmg:0 },
  { id:'kc_suv', name:'Trail SUV', price:250, yaw:Math.PI, lives:3, handling:13, bonus:0.05, dmg:0 },
  { id:'kc_truck', name:'Pickup Truck', price:600, yaw:Math.PI, lives:4, handling:11.5, bonus:0.1, dmg:0 },
  { id:'kc_hatchback_sports', name:'Hot Hatch', price:1000, yaw:Math.PI, lives:4, handling:13, bonus:0.15, dmg:0 },
  { id:'kc_truck_flat', name:'Flatbed Hauler', price:1500, yaw:Math.PI, lives:5, handling:11, bonus:0.15, dmg:0.15 },
  { id:'kc_race_future', name:'Future Racer', price:2100, yaw:Math.PI, lives:4, handling:14.5, bonus:0.25, dmg:0.15 },
  { id:'kc_delivery', name:'Heavy Delivery', price:2800, yaw:Math.PI, lives:5, handling:13.5, bonus:0.35, dmg:0.3 });
SH.CARS.push(
  { id:'kc_tractor', name:'Farm Tractor', price:900, yaw:Math.PI, lives:5, handling:9.5, bonus:.2, dmg:0 },
  { id:'kc_tractor_police', name:'Police Tractor', price:1700, yaw:Math.PI, lives:6, handling:10, bonus:.2, dmg:.15 },
  { id:'kc_tractor_shovel', name:'Dozer', price:3200, yaw:Math.PI, lives:8, handling:9.5, bonus:.3, dmg:.4 },
  { id:'kc_garbage_truck', name:'Garbage Truck', price:3400, yaw:Math.PI, lives:8, handling:9.5, bonus:.4, dmg:.3 });
SH.CARS.push(
  { id:'kc_tank1', name:'Green Tank', price:4200, yaw:-Math.PI/2, len:4, tracks:true, lives:9, handling:8.5, bonus:.3, dmg:.6 },
  { id:'kc_tank2', name:'Desert Tank', price:5200, yaw:-Math.PI/2, len:4, tracks:true, lives:10, handling:8.5, bonus:.35, dmg:.75 },
  { id:'kc_tank3', name:'Old Sherman', price:6200, yaw:-Math.PI/2, len:3.9, tracks:true, lives:10, handling:9, bonus:.45, dmg:.85 },
  { id:'kc_tank4', name:'Mega Cannon', price:8000, yaw:-Math.PI/2, len:4.1, tracks:true, lives:11, handling:8, bonus:.5, dmg:1.1 });
SH.ROADS = [['safar','Journey','New areas as you drive'], ['tooti','Broken road','Potholes and rubble'], ['pakki','Highway','Smooth asphalt'], ['mitti','Dirt track','Sand, mud and snow'], ['ghati','Canyon','Towering cliffs'], ['pul','Wooden bridge','Over the water'], ['patthar','Castle road','Cobblestones']];
// pakki tarmeem: coins se, har aik ke 3 darje
SH.UPGRADES = [
  { id:'armor',  name:'Armor',      info:'+1 life per level',                 price:[600, 1200, 2400] },
  { id:'ram',    name:'Ram Bumper', info:'Smash 1 car per level, no damage',  price:[500, 1000, 2000] },
  { id:'grip',   name:'Steering',   info:'Sharper turns per level',           price:[300, 600, 1200] },
  { id:'magnet', name:'Coin Magnet',info:'Pulls in nearby coins',             price:[400, 800, 1600] } ];
// har level ka apna mission
SH.objective = (n, short) => {
  const k = (n - 1) % 4, reward = short ? 60 + n * 5 : 100 + n * 10;
  let [type, goal, text] = [['kills', 80 + n * 6, 'Destroy {n} enemies'], ['birds', 15 + n, 'Shoot down {n} birds'], ['coins', 20 + n, 'Collect {n} road coins'], ['combo', 8 + (n >> 2), 'Reach a x{n} combo']][k];
  if (short && type !== 'combo') goal = Math.ceil(goal * .4);
  return { type, n:goal, reward, text:text.replace('{n}', goal), short:['Enemies', 'Birds', 'Coins', 'Combo'][k] };
};
SH.PAINTS = [['Original',0xffffff,0],['Ruby',0xff5a4a,200],['Emerald',0x55e07a,200],['Ocean',0x5aa8ff,200],['Gold',0xffc83a,500],['Shadow',0x555566,500],['Candy',0xff77d0,350]];
SH.SKINS = [['Original',0xffffff,0,0],['Gold',0xffc022,0x553300,600],['Neon',0x33ffcc,0x006655,450],['Lava',0xff4422,0x661100,450],['Ice',0x99ddff,0x113355,450],['Carbon',0x333344,0,300]];
// darya wale level ki sawari (garage ki gaari ki jagah)
SH.BOAT = { id:'v_boat', boat:true, len:4.6, yaw:-Math.PI/2, seat:[0, .62, .25], gunAt:[.55, -1.25] };
// shots: ek dafa mein kitni goliyan, splash: dhamake ka dayra, heat: har fire par garmi
SH.GUNS = [
  { model:'gun1',       name:'Pop Blaster',     dmg:1.0, rate:.22,  cost:0,    heat:.082, ammo:'dart',    mode:'single', len:1.25, info:'Simple and steady' },
  { model:'gun2',       name:'Twin Shot',       dmg:.85, rate:.22,  cost:200,  heat:.082, ammo:'dart',    mode:'twin',   len:1.35, info:'Two darts at once' },
  { model:'gun_spread', name:'Spread Gun',      dmg:1.1, rate:.30,  cost:450,  heat:.11,  ammo:'plasma',  mode:'spread', len:1.25, info:'Hits three targets' },
  { model:'gun_rapid',  name:'Rapid Gun',       dmg:.9,  rate:.09,  cost:800,  heat:.033, ammo:'dart',    mode:'single', len:1.6,  info:'Very fast fire' },
  { model:'gun_sniper', name:'Sniper',          dmg:6,   rate:.55,  cost:1100, heat:.19,  ammo:'missile', mode:'single', len:2.1,  info:'Huge damage, slow' },
  { model:'gun_rocket', name:'Rocket Launcher', dmg:5,   rate:.60,  cost:1700, heat:.21,  ammo:'bomb',    mode:'single', len:1.6,  info:'Explodes on a group', splash:4.5 },
  { model:'gun5',       name:'Mega Cannon',     dmg:4,   rate:.26,  cost:2600, heat:.095, ammo:'plasma',  mode:'single', len:1.7,  info:'Heavy plasma blast', splash:2.5 },
  { model:'kb_b',       name:'Sun Blaster',     dmg:1.15, rate:.22,  cost:350,    heat:.082, ammo:'dart',    mode:'single', len:1.25, info:'Simple and steady' },
  { model:'kb_d',       name:'Violet Twin',       dmg:0.98, rate:.22,  cost:600,  heat:.082, ammo:'dart',    mode:'twin',   len:1.35, info:'Two darts at once' },
  { model:'kb_e', name:'Amber Spread',      dmg:1.26, rate:.30,  cost:900,  heat:.11,  ammo:'plasma',  mode:'spread', len:1.25, info:'Hits three targets' },
  { model:'kb_g',  name:'Hornet',       dmg:1.03,  rate:.09,  cost:1400,  heat:.033, ammo:'dart',    mode:'single', len:1.6,  info:'Very fast fire' },
  { model:'kb_j', name:'Long Shot',          dmg:6.9,   rate:.55,  cost:1900, heat:.19,  ammo:'missile', mode:'single', len:2.1,  info:'Huge damage, slow' },
  { model:'kb_p', name:'Jade Launcher', dmg:5.75,   rate:.60,  cost:2500, heat:.21,  ammo:'bomb',    mode:'single', len:1.6,  info:'Explodes on a group', splash:4.5 },
  { model:'kb_r',       name:'Titan',     dmg:4.6,   rate:.26,  cost:3400, heat:.095, ammo:'plasma',  mode:'single', len:1.7,  info:'Heavy plasma blast', splash:2.5 }
];
SH.AMMO = {
  dart:    { model:'bullet',      size:.55, stand:true, speed:85, color:'255,170,40' },
  plasma:  { model:'gun_plasma',  size:.5,  speed:70, color:'90,220,255' },
  bomb:    { model:'gun_bomb',    size:.55, speed:52, color:'255,90,30' },
  missile: { model:'gun_missile', size:1.1, speed:95, color:'255,230,120' }
};
// gaari ke parts: har gaari par lagte hain
SH.PARTS = [
  { id:'racing',  slot:'tyre',    name:'Racing Tyres', price:350, model:'k_whl_racing', info:'Faster steering (+2)' },
  { id:'truck',   slot:'tyre',    name:'Truck Tyres',  price:600, model:'k_whl_truck',  info:'+1 life' },
  { id:'bumper',  slot:'bumper',  name:'Steel Bumper', price:450, model:'k_bumper',     info:'Blocks the first hit of every run' },
  { id:'spoiler', slot:'spoiler', name:'Spoiler',      price:500, model:'k_spoiler',    info:'+15% coins' }
];
SH.POWERS = [ {name:'Shield',price:60}, {name:'Rocket',price:90}, {name:'Repair',price:70}, {name:'Nitro',price:80} ];

SH.MISSIONS = [
  { id:'fly',   text:'Shoot down {n} flyers',            n:80, reward:80 },
  { id:'ground',text:'Stop {n} ground enemies',          n:30, reward:80 },
  { id:'level', text:'Clear {n} levels',                 n:2,  reward:120 },
  { id:'box',   text:'Collect {n} green boxes',          n:2,  reward:90 },
  { id:'power', text:'Use {n} power-ups',                n:3,  reward:70 },
  { id:'boss',  text:'Defeat {n} boss',                n:1,  reward:100 },
  { id:'endless',text:'Score {n} points in endless mode',n:1000,reward:150 }
];

SH.level = function (n) {
  const area = Math.floor((n - 1) / 10) % 3;
  // har 6th level darya par kashti se
  const river = n % 10 === 6;
  const c = {
    n, area, river,
    goal: 30 + n * 2,
    len: 430,   // sarak ki lambai (second): phir boss, kul ~8 minute
    speed: 16 + n * .3,
    flyEvery: Math.max(.8, 1.75 - n * .032) * (river ? .75 : 1),
    groundEvery: n < 2 || river ? 0 : Math.max(3.2, 6.2 - n * .11),
    rockEvery: Math.max(2.1, 3.4 - n * .06),
    carEvery: Math.max(4.5, 8.5 - n * .2),
    wallEvery: n < 3 || river ? 0 : Math.max(4, 9 - n * .16),
    ghosts: n >= 3, ostriches: n >= 2, zombies: n >= 4,
    enemyHp: 1 + Math.floor((n - 1) / 8) * .45
  };
  // level 3 aur 23 (mushroom boss ke saath) thora aasan
  if (n === 3 || n === 23) { c.flyEvery *= 1.2; c.groundEvery *= 1.25; c.rockEvery *= 1.35; c.carEvery *= 1.3; c.wallEvery *= 1.35; }
  return c;
};

SH.boss = function (n) {
  const b = SH.bossBase(n), d = SH.DINO[n];
  return d ? Object.assign(b, { kind:'brute', ground:true }, d) : b;
};
SH.bossBase = function (n) {
  const area = Math.floor((n - 1) / 10) % 3;
  const hp = (28 + n * 4) * (n === 3 || n === 23 ? .85 : 1);
  if (n % 10 === 0) return { kind:'brute', model:'golem', name:['Desert','Jungle','Frost'][area] + ' Golem King', h:6.2, hp:hp*1.35, ground:true };
  if (n % 10 === 5) return { kind:'brute', model:n > 10 ? 'brute_skel' : 'brute', name:'Big Brute', h:5.6, hp:hp*1.15, ground:true };
  return [
    { kind:'bird',   model:SH.AREAS[area].birds[0], name:'Giant War Bird', h:4.6, hp, ground:false },
    { kind:'ghost',  model:'ghost',   name:'Phantom King', h:4.4, hp, ground:false },
    { kind:'ostrich',model:'ostrich', name:'Mad Ostrich',  h:6,   hp, ground:true },
    { kind:'heli',   model:'heli',    name:'Bomber Chopper', h:3.2, hp, ground:false }
  ][(n - 1) % 4];
};
// har area ke apne janwar: hamla karne wale (run), sarak kinare wale (side)
SH.BEASTS = [
  { run:['z_bull','z_donkey','z_horse','z_snake','z_spider','z_rat'],   side:['z_horse','z_donkey','z_alpaca','z_shiba'] },
  { run:['z_stag','z_deer','z_raptor','z_stego','z_snake','z_frog'],    side:['z_cow','z_deer','z_fox','z_apato','z_para'] },
  { run:['z_wolf','z_husky','z_stag'],                                  side:['z_alpaca','z_husky','z_stag','z_shiba'] }
];
SH.FISH = ['z_shark','z_dolphin','z_whale'];
// khaas boss: dinosaur
SH.DINO = { 15:{ model:'z_triceratops', name:'Triceratops', h:4 }, 20:{ model:'z_trex', name:'T-Rex King', h:5.6 }, 25:{ model:'orc', name:'Ogre King' } };

SH.SHORT_LEN = 150;
// level ke beech 3 mein se 1 taqat
SH.PERKS = [
  { id:'double', name:'Double Bullets', info:'Extra shots on both sides', icon:'rocket' },
  { id:'fire',   name:'Fire Bullets',   info:'+70% damage with a blast',  icon:'explosion' },
  { id:'magnet', name:'Super Magnet',   info:'Pulls in every coin',       icon:'coin' },
  { id:'heart',  name:'Extra Heart',    info:'+1 maximum life',           icon:'heart' },
  { id:'cool',   name:'Ice Cooler',     info:'Gun heats half as fast',    icon:'snowflake' }
];
// rozana challenge
SH.MODS = [
  { id:'swarm',   name:'Bird Storm', info:'Twice as many flyers' },
  { id:'rocks',   name:'Rockslide',  info:'Rocks fall much more often' },
  { id:'night',   name:'Night Run',  info:'Drive in the dark' },
  { id:'nopower', name:'No Powers',  info:'Power buttons are locked' },
  { id:'frail',   name:'Thin Armor', info:'Only 2 lives' },
  { id:'traffic', name:'Rush Hour',  info:'Heavy traffic on the road' }
];
SH.CHALLENGE_REWARD = 300;
// trophies: stat naam, had, inaam
SH.ACH = [
  ['k1','Hunter',        'Destroy 100 enemies',        'kills',   100, 150],
  ['k2','Exterminator',  'Destroy 2000 enemies',       'kills',  2000, 800],
  ['b1','Bird Watcher',  'Shoot down 200 birds',       'birds',   200, 250],
  ['s1','Giant Slayer',  'Defeat your first boss',     'bosses',    1, 100],
  ['s2','Boss Master',   'Defeat 15 bosses',           'bosses',   15, 700],
  ['l1','Road Trip',     'Reach level 6',              'levels',    5, 200],
  ['l2','Long Haul',     'Reach level 16',             'levels',   15, 500],
  ['l3','Legend',        'Clear all 30 levels',        'levels',   30, 2000],
  ['c1','Combo Star',    'Reach a x10 combo',          'combo',    10, 150],
  ['c2','Combo King',    'Reach a x25 combo',          'combo',    25, 500],
  ['n1','Close Call',    '50 near misses',             'near',     50, 300],
  ['d1','Daily Driver',  'Win 5 daily challenges',     'daily',     5, 600],
  ['e1','Survivor',      'Score 2000 in endless',      'endless', 2000, 300],
  ['e2','Unstoppable',   'Score 10000 in endless',     'endless',10000, 1000]
].map(([id, name, info, stat, n, reward]) => ({ id, name, info, stat, n, reward }));
