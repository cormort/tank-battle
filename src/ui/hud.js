// UI 層：HUD（M4）。
//
// 從 index.html 搬過來，依賴改成注入（元素集合／狀態取值器／時效系統／資料表），
// 因此可以在 Node 用假 DOM 驗證「分數、生命、狀態晶片字串」的組法。

/**
 * @param {{els:object, getGame:Function, fx:object, tables:{weapons:object, activeSkills:Array}, config:object}} deps
 */
export function makeHud({ els, getGame, fx, tables, config }) {
  let lastScore = null, lastLives = null, lastEnemies = null;
  let lastLevel = null, lastLevelClass = null, lastPowerHTML = null;

  function update() {
    const game = getGame();
    if (els.score.textContent !== String(game.score) && lastScore !== game.score) {
      els.score.textContent = game.score;
    }
    lastScore = game.score;

    const livesStr = '♥'.repeat(Math.max(0, Math.ceil(game.playerStats.hp)));
    if (lastLives !== livesStr) {
      els.lives.textContent = livesStr;
      lastLives = livesStr;
    }

    const enemiesLeft = game.maxEnemies - game.enemiesSpawned + game.aliveEnemies;
    if (lastEnemies !== enemiesLeft) {
      els.enemies.textContent = enemiesLeft;
      lastEnemies = enemiesLeft;
    }

    const levelStr = game.isVSMode
      ? 'SURVIVAL'
      : game.level + (game.level % config.GAMEPLAY.BOSS_LEVEL_INTERVAL === 0 ? '(BOSS)' : '');
    const levelClass = game.isVSMode ? 'value level vs-alert' : 'value level';
    if (lastLevel !== levelStr) {
      els.level.textContent = levelStr;
      lastLevel = levelStr;
    }
    if (lastLevelClass !== levelClass) {
      els.level.className = levelClass;
      lastLevelClass = levelClass;
    }

    const chips = [];
    const weapon = game.playerStats.weapon || 'NORMAL';
    if (weapon !== 'NORMAL') {
      const wp = tables.weapons[weapon];
      chips.push(`<span class="power-chip" style="border-color:${wp ? wp.color : '#5cd8ff'}">${weapon}</span>`);
    }
    if (game.playerStats.pierce) chips.push(`<span class="power-chip">PIERCE</span>`);
    if (game.playerStats.speedMult > 1) chips.push(`<span class="power-chip">SPEED+</span>`);
    if (game.playerStats.shopFireRateBonus > 0) chips.push(`<span class="power-chip">RAPID+</span>`);
    if (game.playerStats.passives.length > 0) {
      chips.push(`<span class="power-chip" style="background:#330033;border-color:#ff00ff">P${game.playerStats.passives.length}</span>`);
    }
    if (game.playerStats.activeSkill) {
      const skillDef = tables.activeSkills.find((s) => s.id === game.playerStats.activeSkill);
      const maxCd = (skillDef && skillDef.cooldown) || 30;
      const cdPct = Math.floor((fx.left('skill') / maxCd) * 100);
      const keyLabel = skillDef && skillDef.key ? skillDef.key.replace('Key', '') : 'Q';
      chips.push(`<span class="power-chip" style="background:#003300;border-color:#00ff00">[${keyLabel}]${game.playerStats.activeSkill}${cdPct > 0 ? '(' + cdPct + ')' : ''}</span>`);
    }
    if (fx.has('boost')) {
      chips.push(`<span class="power-chip" style="background:#ff0000;border-color:#ff6600">OVERCLOCK</span>`);
    }
    if (fx.has('wall')) {
      const sec = Math.ceil(fx.left('wall') / 60);
      chips.push(`<span class="power-chip" style="background:#444;border-color:#888">🧱${sec}s</span>`);
    }
    if (fx.has('freeze')) {
      const sec = Math.ceil(fx.left('freeze') / 60);
      chips.push(`<span class="power-chip" style="background:#004;border-color:#00ffff">⏱️${sec}s</span>`);
    }
    chips.push(`<span class="power-chip" style="background:#300;border-color:#f88">❤️${game.continues}</span>`);
    const powerHTML = chips.join('');
    if (lastPowerHTML !== powerHTML) {
      els.power.innerHTML = powerHTML;
      lastPowerHTML = powerHTML;
    }
  }

  return { update };
}
