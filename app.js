(function () {
  'use strict';

  var pills = document.querySelectorAll('.filter-pill');
  var cards = document.querySelectorAll('.work-card');

  function applyFilter(filter) {
    cards.forEach(function (card) {
      var cat = card.getAttribute('data-category');
      var show = filter === 'all' || cat === filter;
      card.classList.toggle('is-hidden', !show);
    });
    pills.forEach(function (pill) {
      var active = pill.getAttribute('data-filter') === filter;
      pill.classList.toggle('is-active', active);
      pill.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  pills.forEach(function (pill) {
    pill.addEventListener('click', function () {
      applyFilter(pill.getAttribute('data-filter') || 'all');
    });
  });
}());
