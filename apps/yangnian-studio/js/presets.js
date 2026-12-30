(function (global) {
  'use strict';

  var THEMES = [
    {
      id: 'crimson-gold',
      name: '朱红金羊',
      bgTop: '#C93422',
      bgMid: '#A62014',
      bgBot: '#7B130B',
      cardBg: '#FFF8E8',
      accent: '#F5C654',
      textMain: '#FFF8E6',
      textSub: '#FFE2B3',
      frameStroke: '#F6CF69',
      ink: '#8F1E12',
      swatch: 'linear-gradient(135deg, #DB442E, #8C170D)'
    },
    {
      id: 'cream-cute',
      name: '奶白萌羊',
      bgTop: '#FFFDF7',
      bgMid: '#FAF0DC',
      bgBot: '#F2DFBE',
      cardBg: '#FFFDF9',
      accent: '#D43D29',
      textMain: '#8A2014',
      textSub: '#7B523B',
      frameStroke: '#E3B662',
      ink: '#8A2014',
      swatch: 'linear-gradient(135deg, #FFFBF2, #E9C789)'
    },
    {
      id: 'royal-gold',
      name: '鎏金暴富',
      bgTop: '#E5B24C',
      bgMid: '#C58721',
      bgBot: '#8D580E',
      cardBg: '#FFF9EC',
      accent: '#C42B1D',
      textMain: '#FFFBEB',
      textSub: '#FFF0C2',
      frameStroke: '#FFF1B8',
      ink: '#7A3E08',
      swatch: 'linear-gradient(135deg, #F6CF67, #9E6210)'
    },
    {
      id: 'celadon-tea',
      name: '青瓷雅韵',
      bgTop: '#3E826B',
      bgMid: '#2B6250',
      bgBot: '#1B4437',
      cardBg: '#FAF7EE',
      accent: '#F0C35A',
      textMain: '#FAF7EE',
      textSub: '#D6EFE4',
      frameStroke: '#E8C268',
      ink: '#1F5140',
      swatch: 'linear-gradient(135deg, #4B987E, #1F4A3C)'
    },
    {
      id: 'blush-peach',
      name: '粉桃招福',
      bgTop: '#F8D4CC',
      bgMid: '#F1B9AE',
      bgBot: '#E29486',
      cardBg: '#FFFBF7',
      accent: '#C93524',
      textMain: '#862319',
      textSub: '#9A4338',
      frameStroke: '#FFF4DF',
      ink: '#9A2519',
      swatch: 'linear-gradient(135deg, #FADAD3, #DF8A7B)'
    },
    {
      id: 'ink-lantern',
      name: '暖夜华灯',
      bgTop: '#3B231C',
      bgMid: '#2A1712',
      bgBot: '#1C0E0A',
      cardBg: '#FFF8EB',
      accent: '#F5C44F',
      textMain: '#FFF6DF',
      textSub: '#F2C98A',
      frameStroke: '#E8B752',
      ink: '#8F1E12',
      swatch: 'linear-gradient(135deg, #4B2C22, #1D0F0B)'
    }
  ];

  var STAMPS = [
    '丁未大吉',
    '喜气羊羊',
    '2027暴富',
    '顺遂安康',
    '招财进宝',
    '万事胜意',
    '好事发生',
    '平安喜乐'
  ];

  var QUICK_NAMES = ['林', '陈', '张', '王', '李', '福', '喜', '发', '顺', '安'];

  var BLESSINGS = [
    '丁未羊年大吉，喜气洋洋财运旺！',
    '2027 扬眉吐气，所求皆如愿，所行皆坦途！',
    '三阳开泰迎新春，家人闲坐灯火可亲！',
    '新年有钱有闲有好运，岁岁年年常欢愉！',
    '一愿身体康健，二愿钱包鼓鼓，三愿顺遂无忧！',
    '旧岁千般皆如意，羊年万事更胜意！',
    '烟火向星辰，2027 所愿皆成真！',
    '辞旧迎新吉羊到，暴富暴美没烦恼！'
  ];

  var MODES = {
    avatar: { width: 1080, height: 1080, label: '1:1 招财头像' },
    poster: { width: 1080, height: 1440, label: '3:4 拜年海报' },
    wallpaper: { width: 1080, height: 1920, label: '9:16 开运壁纸' }
  };

  global.YNPreset = {
    THEMES: THEMES,
    STAMPS: STAMPS,
    QUICK_NAMES: QUICK_NAMES,
    BLESSINGS: BLESSINGS,
    MODES: MODES
  };
}(window));
