(function () {
  'use strict';

  const game = window.BuildCase;
  const art = window.TerraArt;
  const storageKey = 'tm.build-leech.v1';
  const names = { witches: '女巫', engineers: '工程师' };
  const terrainNames = {
    forest: '森林', mountains: '山地', plains: '平原', river: '河流',
    swamp: '沼泽', lakes: '湖泊', desert: '沙漠', wasteland: '荒原'
  };
  const view = Object.fromEntries([
    'board', 'players', 'phaseLabel', 'actionTitle', 'actionDetail', 'mainAction',
    'declineAction', 'logList', 'saveStatus', 'restart', 'undo', 'exportSave',
    'importSave', 'saveFile', 'progressLabel'
  ].map(id => [id, document.getElementById(id)]));

  let state = game.initial();
  let selected = null;
  let botTimer = null;
  let revision = 0;
  let protectedSave = false;

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function sprite(id, className) {
    const img = element('img', className);
    img.src = art.url(id);
    img.alt = '';
    return img;
  }

  function status(short, detail = short) {
    view.saveStatus.textContent = short;
    view.saveStatus.title = detail;
  }

  function save() {
    if (protectedSave) {
      status('旧档保留 · 请手动导出', '原存档未通过校验，暂不覆盖。可导出本局；重新开局或导入有效存档后恢复自动保存。');
      return;
    }
    try {
      localStorage.setItem(storageKey, game.encode(state));
      status('本地已保存');
    } catch {
      status('请手动导出', '浏览器未能写入本地存档。关闭页面前可导出 JSON 存档。');
    }
  }

  function restore() {
    let raw;
    try {
      raw = localStorage.getItem(storageKey);
    } catch {
      status('请手动导出', '此浏览器未开放本地存档；导入和导出仍可使用。');
      return;
    }
    if (raw === null) {
      status('新局 · 尚未落子');
      return;
    }
    try {
      state = game.decode(raw);
      status('已恢复本地棋局');
    } catch {
      protectedSave = true;
      save();
    }
  }

  function actor(s) {
    return s.phase === 'done' ? null : s.phase === 'offer' ? s.offer.to : s.active;
  }

  function drawBoard() {
    const previous = view.board.contains(document.activeElement)
      ? document.activeElement.closest('[data-cell]')?.getAttribute('data-cell') : null;
    window.SliceBoard.draw(view.board, state, selected, pick);
    if (previous) view.board.querySelector('[data-cell="' + previous + '"]')?.focus({ preventScroll: true });
  }

  function drawPlayers() {
    const cards = Object.entries(state.players).map(([id, p]) => {
      const card = element('article', 'faction-card ' + id);
      card.dataset.faction = id;
      const header = element('div', 'faction-head');
      const name = element('div');
      const role = id === 'witches' ? '本地玩家' : '固定电脑';
      name.append(element('h4', 'faction-name', names[id]),
        element('small', 'role', role + (actor(state) === id ? ' · 行动中' : '')));
      header.append(sprite('faction-bust-' + id, 'faction-portrait'), name);
      const resources = element('div', 'resources');
      for (const [key, label, icon] of [
        ['coins', '钱币', 'coin-1'], ['workers', '工人', 'worker'],
        ['vp', '分数', id === 'witches' ? 'disc-green' : 'disc-gray']
      ]) {
        const resource = element('span', 'resource');
        resource.dataset.resource = key;
        resource.append(sprite(icon), element('span', '', label), element('b', '', p[key]));
        resources.append(resource);
      }
      const bowls = element('div', 'bowls');
      bowls.append(element('span', '', '魔力碗'));
      p.bowls.forEach((count, i) => {
        const bowl = element('span');
        bowl.title = '第' + ['一', '二', '三'][i] + '碗：' + count;
        bowl.dataset.bowl = String(i + 1);
        bowl.append(sprite('bowl-' + (i + 1)), document.createTextNode(['Ⅰ', 'Ⅱ', 'Ⅲ'][i] + ' · ' + count));
        bowls.append(bowl);
      });
      card.append(header, resources, bowls);
      return card;
    });
    view.players.replaceChildren(...cards);
  }

  function drawAction() {
    const userBuild = state.phase === 'build' && state.active === 'witches';
    const userOffer = state.phase === 'offer' && state.offer.to === 'witches';
    const completed = state.phase === 'done';
    view.declineAction.hidden = !userOffer;
    view.mainAction.disabled = true;
    if (userBuild) {
      const tile = state.board.find(cell => cell.id === selected);
      const quote = tile && game.preview(state, tile.id);
      view.phaseLabel.textContent = '女巫回合 · 建造';
      view.actionTitle.textContent = tile ? tile.id + ' · ' + terrainNames[tile.terrain] : '选择住宅地块';
      view.actionDetail.textContent = !quote ? '选择一块与女巫建筑直接相邻的空森林。\n住宅费用：2 钱币、1 工人。'
        : !quote.ok ? quote.reason
        : '费用：' + quote.coins + ' 钱币、' + quote.workers + ' 工人。\n' +
          (quote.amount ? '工程师可接受 ' + quote.amount + ' 魔力，花费 ' + quote.cost + ' 分。' : '没有邻居获得魔力。');
      view.mainAction.textContent = quote?.ok ? '在 ' + tile.id + ' 建造住宅' : '建造住宅';
      view.mainAction.disabled = !quote?.ok;
    } else if (userOffer) {
      const { amount, cost } = state.offer;
      const lastBuild = state.actions.filter(cmd => cmd.type === 'build').at(-1);
      view.phaseLabel.textContent = '女巫回应 · 邻居魔力';
      view.actionTitle.textContent = '接受 ' + amount + ' 魔力？';
      view.actionDetail.textContent = '工程师在 ' + lastBuild.id + ' 建造了相邻住宅。\n接受全部魔力花费 ' + cost + ' 分；放弃不扣分。';
      view.mainAction.textContent = '接受（付 ' + cost + ' 分）';
      view.mainAction.disabled = false;
      view.declineAction.textContent = '放弃魔力';
    } else if (completed) {
      view.phaseLabel.textContent = '固定局面 · 已结束';
      view.actionTitle.textContent = '练习结束';
      view.actionDetail.textContent = '双方各建造一座住宅，邻居魔力均已结算。\n女巫 ' + state.players.witches.vp +
        ' 分，工程师 ' + state.players.engineers.vp + ' 分。';
      view.mainAction.textContent = '重新开局';
      view.mainAction.disabled = false;
    } else {
      const absorbing = state.phase === 'offer';
      view.phaseLabel.textContent = '工程师回合 · 电脑';
      view.actionTitle.textContent = absorbing ? '工程师回应魔力' : '工程师建造住宅';
      view.actionDetail.textContent = absorbing ? '工程师可选择是否接受相邻建筑提供的魔力。' : '工程师正在选择相邻的空山地。';
      view.mainAction.textContent = '等待电脑行动';
    }
  }

  function render() {
    drawBoard();
    drawPlayers();
    drawAction();
    const count = state.actions.filter(cmd => cmd.type === 'build').length;
    view.progressLabel.textContent = '住宅建造 ' + count + ' / 2';
    view.undo.disabled = !state.actions.length;
    view.logList.replaceChildren(...state.log.map(text => element('li', '', text)));
  }

  function pick(id) {
    if (actor(state) !== 'witches' || state.phase !== 'build') return;
    selected = id;
    drawBoard();
    drawAction();
  }

  function stopBot() {
    clearTimeout(botTimer);
    botTimer = null;
    revision++;
  }

  function scheduleBot() {
    const command = game.computer(state);
    if (!command) return;
    const token = revision;
    botTimer = setTimeout(() => {
      if (token === revision) play(command, 'engineers');
    }, 480);
  }

  function setState(next) {
    stopBot();
    state = next;
    selected = null;
    save();
    render();
    scheduleBot();
  }

  function play(command, who) {
    try {
      const next = game.dispatch(state, command, who);
      setState(next);
    } catch (error) {
      status('行动未执行', error.message);
    }
  }

  function undo() {
    let cursor = game.initial();
    let beforeHuman = null;
    for (const command of state.actions) {
      if (actor(cursor) === 'witches') beforeHuman = cursor;
      cursor = game.dispatch(cursor, command);
    }
    if (beforeHuman) setState(beforeHuman);
  }

  function restart() {
    if ((state.actions.length || protectedSave) &&
        !window.confirm(protectedSave ? '保留的旧存档将被新局替换。重新开局？' : '重新开局并替换本地进度？')) return;
    protectedSave = false;
    setState(game.initial());
  }

  function exportSave() {
    const url = URL.createObjectURL(new Blob([game.encode(state)], { type: 'application/json' }));
    const link = element('a');
    link.href = url;
    link.download = '森林边境-棋局.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function importSave(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    stopBot();
    const token = revision;
    try {
      if (file.size > 8192) throw Error('文件超过存档大小限制。');
      const next = game.decode(await file.text());
      if (token !== revision) return;
      if ((protectedSave || (state.actions.length && game.encode(next) !== game.encode(state))) &&
          !window.confirm('用导入的棋局替换当前本地进度？')) return;
      protectedSave = false;
      setState(next);
    } catch (error) {
      if (token === revision) status('导入失败 · 原局保留', error.message);
    } finally {
      if (token === revision) scheduleBot();
    }
  }

  view.mainAction.addEventListener('click', () => {
    if (state.phase === 'done') restart();
    else if (actor(state) === 'witches' && state.phase === 'offer') play({ type: 'leech', accept: true }, 'witches');
    else if (actor(state) === 'witches' && selected && game.preview(state, selected).ok) play({ type: 'build', id: selected }, 'witches');
  });
  view.declineAction.addEventListener('click', () => {
    if (state.phase === 'offer' && actor(state) === 'witches') play({ type: 'leech', accept: false }, 'witches');
  });
  view.undo.addEventListener('click', undo);
  view.restart.addEventListener('click', restart);
  view.exportSave.addEventListener('click', exportSave);
  view.importSave.addEventListener('click', () => view.saveFile.click());
  view.saveFile.addEventListener('change', importSave);
  document.querySelectorAll('img[data-art]').forEach(img => { img.src = art.url(img.dataset.art); });
  restore();
  render();
  scheduleBot();
})();
