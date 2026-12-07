(function () {
  'use strict';

  function draw(svg, state, selected, onPick) {
    const available = state.phase === 'build' && state.active === 'witches'
      ? state.board.filter(cell => BuildCase.preview(state,cell.id).ok).map(cell => cell.id) : [];
    FrontierBoard.draw(svg, state, {selected, available, onPick, actionLabel:'可建造'});
  }

  globalThis.SliceBoard = Object.freeze({draw});
})();
