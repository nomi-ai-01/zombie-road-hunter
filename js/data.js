'use strict';
const SH = window.SH = {};
SH.CONFIG = {
  TITLE: 'Sky Hunter Rally',
  GD_GAME_ID: '',          // GameDistribution se mili Game ID yahan paste karein. Khali = ads band.
  SAVE_KEY: 'shr_save_v3',
  LEVELS: 30,
  ROAD_LIMIT: 4.3,
  TRIPO_MODELS: true        // troll boss aur police driver (Tripo se bane). false = Brute boss, koi driver nahi.
};

// props: [model, height in metres, weight]
// backdrop: [model, x, height, z]
SH.AREAS = [
  { id:'desert', name:'Desert', sky:['#3f7fd0','#a9d3f2','#f4c58a'], fog:0xf0c089, ground:0xd9a866, music:'m_desert',
    birds:['bird_goose','bird_gull'],
    near:[['n_cactus_tall',3.2,6],['n_cactus_short',1.6,5],['n_rock_largeA',1.2,3],['n_stone_tallC',2.6,2],['x_rocks',1.2,2],['s_tent',2,1],['n_campfire_stones',.6,1],['a_Town_Sign',6,1],['a_Pipes',.9,1],['x_trafficlight',6,1],['a_Wheels_Stack',1.3,1]],
    far:[['deadtrees',7,3],['t_dead',7,3],['c_tower',13,2],['n_rock_tallA',7,3],['n_rock_tallC',9,3],['n_cliff_block_rock',6,2],['a_Water_Tower',11,1],['a_Container_Red',2.8,1],['n_tree_palm',6,2],['n_tree_palmDetailedTall',7,2]],
    tint:{ leaf:0x4f9444, stone:0xb98250 },
    backdrop:[['n_rock_tallC',-42,30,-108],['n_rock_tallA',-20,17,-116],['mountain',34,30,-118],['n_rock_tallC',55,22,-98],['n_rock_tallC',-60,20,-82],['n_rock_tallA',62,26,-70]] },
  { id:'jungle', name:'Jungle', sky:['#1f6f8f','#7fc4c0','#cfe8b8'], fog:0xb7d9ae, ground:0x3f7f38, music:'m_jungle',
    birds:['bird_goose','bird_gull'],
    near:[['n_plant_bushLarge',1.5,5],['n_plant_bushDetailed',1.3,5],['n_grass_large',.9,6],['n_flower_redA',.8,3],['n_mushroom_red',.8,2],['n_log_large',1,2],['n_rock_largeB',1.4,2],['s_fence',1.1,1],['n_log_stack',1.2,1]],
    far:[['n_tree_palmDetailedTall',8,4],['n_tree_palmDetailedShort',5.5,3],['n_tree_tall',8,3],['n_tree_oak',7,2],['n_tree_default',6,2],['jungletrees',8,4],['t_birch',8,4],['t_green',7,2],['t_oak',8,3],['maple1',8,3],['maple2',7,3],['pines',8,2]],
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
  { id:'car_wrangler', name:'Wrangler',   price:0,    yaw:Math.PI,    lives:3, handling:11,   bonus:0,   dmg:0 },
  { id:'car_stylized', name:'Sun Runner', price:250,  yaw:Math.PI/2,  lives:3, handling:13,   bonus:.05, dmg:0 },
  { id:'car_adventure',name:'Adventurer', price:600,  yaw:Math.PI,    lives:4, handling:11.5, bonus:.1,  dmg:0 },
  { id:'car_offroad', seat:[-.33, 1.05, .25],  name:'Rally Beast',price:1000, yaw:Math.PI,    lives:4, handling:13,   bonus:.15, dmg:0 },
  { id:'car_soviet', seat:[-.35, .95, .2],   name:'Old Soldier',price:1500, yaw:-Math.PI/2, lives:5, handling:11,   bonus:.15, dmg:.15 },
  { id:'car_renegade', name:'Renegade',   price:2100, yaw:Math.PI,    lives:4, handling:14.5, bonus:.25, dmg:.15 },
  { id:'car_willys', seat:[-.35, .95, .25],   name:'War Horse',  price:2800, yaw:Math.PI/2,  lives:5, handling:13.5, bonus:.35, dmg:.3 }
];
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
  { model:'gun5',       name:'Mega Cannon',     dmg:4,   rate:.26,  cost:2600, heat:.095, ammo:'plasma',  mode:'single', len:1.7,  info:'Heavy plasma blast', splash:2.5 }
];
SH.AMMO = {
  dart:    { model:'gun_dart',    size:.75, stand:true, speed:85, color:'255,170,40' },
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
  { id:'fly',   text:'Shoot down {n} flyers',            n:25, reward:80 },
  { id:'ground',text:'Stop {n} ground enemies',          n:10, reward:80 },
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
  return {
    n, area, river,
    goal: 30 + n * 2,
    speed: 16 + n * .34,
    flyEvery: Math.max(.8, 1.75 - n * .032) * (river ? .75 : 1),
    groundEvery: n < 2 || river ? 0 : Math.max(2.6, 6.2 - n * .12),
    rockEvery: Math.max(1.7, 3.4 - n * .07),
    carEvery: Math.max(4.5, 8.5 - n * .2),
    wallEvery: n < 3 || river ? 0 : Math.max(4, 9 - n * .16),
    ghosts: n >= 3, ostriches: n >= 2, zombies: n >= 4,
    enemyHp: 1 + Math.floor((n - 1) / 8) * .6
  };
};

SH.boss = function (n) {
  const area = Math.floor((n - 1) / 10) % 3;
  const hp = 28 + n * 4;
  const big = SH.CONFIG.TRIPO_MODELS ? 'troll' : 'brute', title = big === 'troll' ? 'Troll' : 'Brute';
  if (n % 10 === 0) return { kind:big, model:big, name:['Desert','Jungle','Frost'][area] + ' ' + title + ' King', h:6.2, hp:hp*1.35, ground:true };
  if (n % 10 === 5) return { kind:'brute', model:'brute', name:'Big Brute', h:5.6, hp:hp*1.15, ground:true };
  return [
    { kind:'bird',   model:SH.AREAS[area].birds[0], name:'Giant War Bird', h:4.6, hp, ground:false },
    { kind:'ghost',  model:'ghost',   name:'Phantom King', h:4.4, hp, ground:false },
    { kind:'ostrich',model:'ostrich', name:'Mad Ostrich',  h:6,   hp, ground:true },
    { kind:'heli',   model:'heli',    name:'Bomber Chopper', h:3.2, hp, ground:false }
  ][(n - 1) % 4];
};
