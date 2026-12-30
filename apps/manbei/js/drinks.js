(function (global) {
  'use strict';

  var DRINKS = [
    {
      id: 0,
      key: 'matcha',
      name: '宇治抹茶奶盖',
      shortName: '抹茶',
      tag: '清苦回甘',
      note: '手打绵密芝士奶盖配头采宇治抹茶，清香解腻',
      c1: '#73BA80',
      c2: '#428450',
      foam: '#F6F4E8',
      accent: '#E3F5E6',
      pattern: 'leaf'
    },
    {
      id: 1,
      key: 'strawberry',
      name: '鲜莓啵啵牛乳',
      shortName: '鲜莓',
      tag: '果香绵柔',
      note: '现捣红颜草莓果肉融合冰鲜牛乳，酸甜脆啵啵',
      c1: '#F793A5',
      c2: '#DA5269',
      foam: '#FFF0F3',
      accent: '#FFE3E8',
      pattern: 'seeds'
    },
    {
      id: 2,
      key: 'mango',
      name: '金煌杨枝甘露',
      shortName: '芒芒',
      tag: '阳光满杯',
      note: '熟透金煌芒配红柚果粒与西米，一口入夏',
      c1: '#FFD058',
      c2: '#E39214',
      foam: '#FFF8DF',
      accent: '#FFF2C2',
      pattern: 'flecks'
    },
    {
      id: 3,
      key: 'oolong',
      name: '桂花炭焙乌龙',
      shortName: '乌龙',
      tag: '茶韵悠长',
      note: '武夷炭焙乌龙浸出金黄茶汤，撒一把金秋桂花',
      c1: '#E59F62',
      c2: '#B85F24',
      foam: '#FCF1E2',
      accent: '#FBE5CB',
      pattern: 'petals'
    },
    {
      id: 4,
      key: 'taro',
      name: '手捣芋泥波波',
      shortName: '芋泥',
      tag: '香糯顺滑',
      note: '荔浦香芋慢蒸手捣，入口绵密带着淡淡紫薯甜',
      c1: '#C0A4E0',
      c2: '#805AA8',
      foam: '#F7F1FC',
      accent: '#EBDCF9',
      pattern: 'swirl'
    },
    {
      id: 5,
      key: 'blueberry',
      name: '蓝莓气泡冷萃',
      shortName: '蓝莓',
      tag: '微醺气泡',
      note: '冷萃花香茶底注入绵密苏打气泡，清爽提神',
      c1: '#7AA0E5',
      c2: '#3D5FA6',
      foam: '#EEF4FF',
      accent: '#DCE8FF',
      pattern: 'fizz'
    },
    {
      id: 6,
      key: 'peach',
      name: '白桃乌龙冰茶',
      shortName: '白桃',
      tag: '少女心选',
      note: '水蜜桃汁与高山清乌龙轻摇融合，余韵清甜',
      c1: '#FBB49E',
      c2: '#DE6E52',
      foam: '#FFF3EE',
      accent: '#FFE5DC',
      pattern: 'hearts'
    },
    {
      id: 7,
      key: 'caramel',
      name: '黑糖珍珠鲜奶',
      shortName: '黑糖',
      tag: '经典人气',
      note: '古法慢熬冲绳黑糖挂壁，Q弹温热大珍珠',
      c1: '#9C6D4D',
      c2: '#5B361F',
      foam: '#F7EBDC',
      accent: '#E9D2BA',
      pattern: 'boba'
    },
    {
      id: 8,
      key: 'coconut',
      name: '生椰丝绒拿铁',
      shortName: '生椰',
      tag: '浓郁丝滑',
      note: '冷榨厚椰乳遇上现磨浅烘咖啡，丝绒般轻盈',
      c1: '#EFE0C9',
      c2: '#C7AB84',
      foam: '#FFFDF8',
      accent: '#FBF3E6',
      pattern: 'rings'
    },
    {
      id: 9,
      key: 'grape',
      name: '多肉青提冰翠',
      shortName: '青提',
      tag: '脆爽多汁',
      note: '手剥阳光玫瑰青提果肉，配茉莉绿茶冰爽解渴',
      c1: '#B3DC6C',
      c2: '#6A9C28',
      foam: '#F4FBE7',
      accent: '#E6F5CC',
      pattern: 'pulp'
    },
    {
      id: 10,
      key: 'lemon',
      name: '手打香水柠檬',
      shortName: '柠茶',
      tag: '暴打香气',
      note: '广东香水柠檬手锤 20 下，激出满杯青柠清香',
      c1: '#F7E16B',
      c2: '#CFA91B',
      foam: '#FFFCE6',
      accent: '#FFF7C4',
      pattern: 'sparkles'
    },
    {
      id: 11,
      key: 'plum',
      name: '古法桂花酸梅',
      shortName: '酸梅',
      tag: '生津解暑',
      note: '乌梅、山楂、甘草慢火熬煮，琥珀绛红酸甜爽口',
      c1: '#CA6B7C',
      c2: '#892D3F',
      foam: '#FCECEF',
      accent: '#F6D5DC',
      pattern: 'dots'
    }
  ];

  global.MBDrinks = {
    LIST: DRINKS,
    CAPACITY: 4,
    getById: function (id) {
      return DRINKS[id] || DRINKS[0];
    }
  };
}(window));
