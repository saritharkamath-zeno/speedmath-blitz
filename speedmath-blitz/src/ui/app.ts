import { WebAudioSynth } from '../game/audio';
import { NeonBreachEngine, POWERUP_COSTS } from '../game/engine';
import { ArenaRenderer } from '../game/renderer';
import { SECTORS, STARTING_TIERS } from '../game/sectors';
import { applyStartingTier, loadSave, persistSave, resetSave } from '../game/storage';
import { canPurchaseUpgrade, getUpgradeCost, UPGRADES } from '../game/upgrades';
import type {
  HudSnapshot,
  OperationCategory,
  PowerUpType,
  RunSummary,
  SaveData,
  StartingTier,
} from '../types';

type ScreenName = 'none' | 'title' | 'sectors' | 'shop' | 'stats' | 'pause' | 'summary';

const OP_LABELS: Record<OperationCategory, string> = {
  add: 'Addition (+)',
  sub: 'Subtraction (−)',
  mul: 'Multiplication (×)',
  div: 'Division (÷)',
  neg: 'Negative Integers (±)',
  bodmas: '2-Step BODMAS',
};

export class NeonBreachApp {
  private save: SaveData;
  private audio: WebAudioSynth;
  private engine: NeonBreachEngine;
  private renderer: ArenaRenderer;

  private activeScreen: ScreenName = 'title';
  private previousScreen: ScreenName = 'title';
  private lastSummary: RunSummary | null = null;
  private showTouchPad: boolean;
  private bannerTimeout: number | null = null;
  private rafId = 0;
  private lastFrameTime = 0;

  // DOM References
  private canvas: HTMLCanvasElement;
  private hudTop: HTMLElement;
  private hudBottom: HTMLElement;
  private overlayBackdrop: HTMLElement;
  private screens: Record<Exclude<ScreenName, 'none'>, HTMLElement>;

  constructor() {
    this.save = loadSave();
    if (!this.save.tier) {
      applyStartingTier(this.save, 'cadet');
    }
    this.audio = new WebAudioSynth(this.save.muted);

    this.canvas = this.mustEl<HTMLCanvasElement>('arena-canvas');
    this.hudTop = this.mustEl('hud-top');
    this.hudBottom = this.mustEl('hud-bottom');
    this.overlayBackdrop = this.mustEl('overlay-backdrop');

    this.screens = {
      title: this.mustEl('screen-title'),
      sectors: this.mustEl('screen-sectors'),
      shop: this.mustEl('screen-shop'),
      stats: this.mustEl('screen-stats'),
      pause: this.mustEl('screen-pause'),
      summary: this.mustEl('screen-summary'),
    };

    // Show numpad automatically on touch/narrow devices, toggleable on desktop
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      (window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768);
    this.showTouchPad = isCoarsePointer;

    this.renderer = new ArenaRenderer(this.canvas);
    this.engine = new NeonBreachEngine(this.save, this.audio, {
      onHudUpdate: (hud) => this.renderHud(hud),
      onRunEnd: (summary) => this.handleRunEnd(summary),
      onBanner: (title, sub, accent) => this.showBanner(title, sub, accent),
    });

    this.bindEvents();
    this.syncPadVisibility();
    this.renderTitleScreen();
    this.showScreen('title');

    this.renderer.syncSize(this.engine);
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private mustEl<T extends HTMLElement = HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing required element #${id}`);
    return el as T;
  }

  private loop(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const bottomInset = this.hudBottom.classList.contains('hidden') ? 0 : this.hudBottom.offsetHeight;
    this.renderer.syncSize(this.engine, bottomInset);
    if (this.engine.running && !this.engine.paused) {
      this.engine.step(dt);
    }
    this.renderer.render(this.engine, dt);

    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  private showScreen(name: ScreenName): void {
    if (name !== this.activeScreen && this.activeScreen !== 'none') {
      this.previousScreen = this.activeScreen;
    }
    this.activeScreen = name;

    const isPlaying = name === 'none';
    this.overlayBackdrop.classList.toggle('hidden', isPlaying);
    this.hudTop.classList.toggle('hidden', !isPlaying && name !== 'pause');
    this.hudBottom.classList.toggle('hidden', !isPlaying);

    for (const [key, el] of Object.entries(this.screens)) {
      el.classList.toggle('hidden', key !== name);
    }

    if (name === 'title') this.renderTitleScreen();
    if (name === 'sectors') this.renderSectorGrid();
    if (name === 'shop') this.renderShopScreen();
    if (name === 'stats') this.renderStatsScreen();
  }

  private startCampaignSector(sectorId: number): void {
    this.audio.unlock();
    this.showScreen('none');
    this.engine.start('campaign', sectorId);
  }

  private startEndless(): void {
    this.audio.unlock();
    this.showScreen('none');
    this.engine.start('endless', 1);
  }

  private showBanner(title: string, subtitle: string, accent: 'cyan' | 'amber' | 'crimson' = 'cyan'): void {
    const el = this.mustEl('arena-banner');
    this.mustEl('arena-banner-title').textContent = title;
    this.mustEl('arena-banner-sub').textContent = subtitle;
    el.className = `arena-banner ${accent}`;

    if (this.bannerTimeout !== null) {
      window.clearTimeout(this.bannerTimeout);
    }
    this.bannerTimeout = window.setTimeout(() => {
      el.classList.add('hidden');
    }, 2600);
  }

  private syncPadVisibility(): void {
    const pad = this.mustEl('touch-numpad');
    const toggle = this.mustEl('btn-toggle-pad');
    pad.classList.toggle('hidden', !this.showTouchPad);
    toggle.classList.toggle('active', this.showTouchPad);
  }

  private updateMuteLabels(): void {
    const muted = this.audio.isMuted();
    this.mustEl('btn-mute-title').textContent = muted ? 'Sound: OFF' : 'Sound: ON';
    this.mustEl('btn-mute-hud').innerHTML = muted
      ? '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
      : '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  }

  private toggleMute(): void {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.save.muted = next;
    persistSave(this.save);
    this.updateMuteLabels();
  }

  private renderTitleScreen(): void {
    this.mustEl('title-shards-pill').textContent = `${this.save.shards} ◆`;
    this.mustEl('btn-quick-play').textContent = `PLAY SECTOR ${String(this.save.unlockedSector).padStart(2, '0')}`;
    this.updateMuteLabels();

    const grid = this.mustEl('tier-grid');
    grid.innerHTML = '';

    const tiers: StartingTier[] = ['cadet', 'specialist', 'ace'];
    for (const tierKey of tiers) {
      const def = STARTING_TIERS[tierKey];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tier-card${this.save.tier === tierKey ? ' selected' : ''}`;
      btn.innerHTML = `
        <div class="tier-top">
          <span class="tier-name">${def.label}</span>
          <span class="tier-grade">${def.grades}</span>
        </div>
        <div class="tier-summary">${def.summary}</div>
      `;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        applyStartingTier(this.save, tierKey);
        this.renderTitleScreen();
      });
      grid.appendChild(btn);
    }
  }

  private renderSectorGrid(): void {
    this.mustEl('sectors-shards').textContent = `${this.save.shards} ◆ SHARDS`;
    const grid = this.mustEl('sector-grid');
    grid.innerHTML = '';

    for (const sector of SECTORS) {
      const unlocked = sector.id <= this.save.unlockedSector;
      const stars = this.save.sectorStars[sector.id] ?? 0;
      const starStr = unlocked ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'LOCKED';

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sector-card';
      card.disabled = !unlocked;
      card.innerHTML = `
        <div class="sector-card-top">
          <span class="sector-num">SECTOR ${String(sector.id).padStart(2, '0')}</span>
          <span class="sector-stars">${starStr}</span>
        </div>
        <div class="sector-name">${sector.codename}</div>
        <div class="sector-focus">${sector.mathFocus}</div>
      `;
      card.addEventListener('click', () => this.startCampaignSector(sector.id));
      grid.appendChild(card);
    }
  }

  private renderShopScreen(): void {
    this.mustEl('shop-shards').textContent = `${this.save.shards} ◆ SHARDS`;
    const list = this.mustEl('upgrade-list');
    list.innerHTML = '';

    for (const def of UPGRADES) {
      const lvl = this.save.upgrades[def.id] ?? 0;
      const isMax = lvl >= def.maxLevel;
      const cost = getUpgradeCost(def, lvl);
      const { ok } = canPurchaseUpgrade(this.save.shards, this.save.upgrades, def.id);

      const pips = Array.from({ length: def.maxLevel })
        .map((_, idx) => `<span class="rank-pip${idx < lvl ? ' filled' : ''}"></span>`)
        .join('');

      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-title-line">
            <span class="upgrade-name">${def.name}</span>
            <span class="upgrade-effect">${def.effectLabel(lvl)}</span>
          </div>
          <p class="upgrade-desc">${def.description}</p>
          <div class="rank-pips">${pips}</div>
        </div>
        <button class="btn ${isMax ? 'btn-ghost' : ok ? 'btn-amber' : 'btn-secondary'} btn-sm" type="button" ${
          isMax || !ok ? 'disabled' : ''
        }>
          ${isMax ? 'MAXED' : `${cost} ◆`}
        </button>
      `;

      const buyBtn = row.querySelector('button');
      buyBtn?.addEventListener('click', () => {
        const check = canPurchaseUpgrade(this.save.shards, this.save.upgrades, def.id);
        if (!check.ok) return;
        this.save.shards -= check.cost;
        this.save.upgrades[def.id] = lvl + 1;
        persistSave(this.save);
        this.audio.unlock();
        this.audio.playUpgrade();
        this.renderShopScreen();
      });

      list.appendChild(row);
    }
  }

  private renderStatsScreen(): void {
    const hl = this.mustEl('stats-highlights');
    hl.innerHTML = `
      <div class="stat-box">
        <div class="stat-box-label">ENDLESS HIGH SCORE</div>
        <div class="stat-box-value">${this.save.endlessBestScore.toLocaleString()}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">BEST STREAK</div>
        <div class="stat-box-value">${this.save.bestStreak}</div>
      </div>
      <div class="stat-box">
        <div class="stat-box-label">DRONES VAPORIZED</div>
        <div class="stat-box-value">${this.save.totalKills.toLocaleString()}</div>
      </div>
    `;

    const grid = this.mustEl('stats-grid');
    grid.innerHTML = '';

    const categories: OperationCategory[] = ['add', 'sub', 'mul', 'div', 'neg', 'bodmas'];
    for (const cat of categories) {
      const s = this.save.stats[cat];
      const total = s.solved + s.wrong;
      const acc = total > 0 ? Math.round((s.solved / total) * 100) : 0;
      const avgSec = s.solved > 0 ? (s.totalMs / s.solved / 1000).toFixed(1) : '—';

      const card = document.createElement('div');
      card.className = 'op-card';
      card.innerHTML = `
        <div class="op-card-top">
          <span>${OP_LABELS[cat]}</span>
          <span class="op-acc">${total > 0 ? `${acc}%` : '—'}</span>
        </div>
        <div class="op-meta">
          <span>Solved: ${s.solved}</span>
          <span>Avg Speed: ${avgSec === '—' ? '—' : `${avgSec}s`}</span>
        </div>
      `;
      grid.appendChild(card);
    }
  }

  private renderHud(hud: HudSnapshot): void {
    this.mustEl('hud-sector-label').textContent =
      hud.mode === 'campaign'
        ? `SECTOR ${String(hud.sectorId).padStart(2, '0')} · ${hud.sectorName.toUpperCase()}`
        : `ENDLESS · WAVE ${hud.wave}`;
    this.mustEl('hud-progress-label').textContent =
      hud.mode === 'campaign'
        ? hud.bossActive
          ? 'BOSS ENGAGED'
          : `HOSTILES ${hud.progressCurrent} / ${hud.progressTotal}`
        : hud.bossActive
          ? 'DREADNOUGHT BOSS'
          : `STREAK ${hud.streak}`;

    // HP Pips
    const pipsEl = this.mustEl('hud-hp-pips');
    pipsEl.innerHTML = '';
    for (let i = 0; i < hud.maxHp; i++) {
      const pip = document.createElement('span');
      const lost = i >= hud.hp;
      pip.className = `hp-pip${lost ? ' lost' : hud.hp === 1 ? ' critical' : ''}`;
      pipsEl.appendChild(pip);
    }

    const shieldEl = this.mustEl('hud-shield-badge');
    shieldEl.classList.toggle('hidden', hud.shieldCharges <= 0);
    shieldEl.textContent = `SHIELD ×${hud.shieldCharges}`;

    this.mustEl('hud-ppm').textContent = `${hud.ppm} PPM`;
    this.mustEl('hud-score').textContent = hud.score.toLocaleString();
    const multEl = this.mustEl('hud-mult');
    multEl.textContent = `×${hud.multiplier}`;
    multEl.classList.toggle('hot', hud.multiplier >= 4);

    // Energy & Power-ups
    this.mustEl('hud-energy-val').textContent = `${hud.energy}%`;
    this.mustEl('hud-energy-fill').style.width = `${hud.energy}%`;

    const puTypes: Array<{ id: string; type: PowerUpType }> = [
      { id: 'btn-pu-emp', type: 'emp' },
      { id: 'btn-pu-chrono', type: 'chrono' },
      { id: 'btn-pu-shield', type: 'shield' },
    ];
    for (const { id, type } of puTypes) {
      const btn = this.mustEl<HTMLButtonElement>(id);
      const canAfford = hud.energy >= POWERUP_COSTS[type];
      const blockedShield = type === 'shield' && hud.shieldCharges >= 2;
      btn.disabled = !canAfford || blockedShield;
      btn.classList.toggle('ready', canAfford && !blockedShield);
    }

    // Top Wave Progress Bar
    const waveFill = this.mustEl('hud-wave-fill');
    const pct = hud.bossActive
      ? 100
      : hud.mode === 'campaign'
        ? Math.min(100, Math.round((hud.progressCurrent / Math.max(1, hud.progressTotal)) * 100))
        : Math.min(100, (hud.streak % 10) * 10);
    waveFill.style.width = `${pct}%`;
    waveFill.classList.toggle('boss', hud.bossActive);

    // First-kill onboarding micro-hint (disappears once player vaporizes their first drone)
    this.mustEl('first-kill-hint').classList.toggle('hidden', hud.solvedCount > 0);

    // Input Readout
    const readout = this.mustEl('input-readout');
    const valEl = this.mustEl('input-value');
    const statusEl = this.mustEl('input-status');

    if (hud.inputBuffer.length === 0) {
      valEl.textContent = 'TYPE ANSWER';
      valEl.classList.add('placeholder');
    } else {
      valEl.textContent = hud.inputBuffer;
      valEl.classList.remove('placeholder');
    }

    readout.classList.toggle('locked', hud.lockedTargetId !== null);
    readout.classList.toggle('no-match', hud.noMatch);
    statusEl.textContent = hud.noMatch
      ? 'NO MATCH · ⌫'
      : hud.ambiguousPrefix
        ? 'PRESS ENTER'
        : hud.lockedTargetId !== null
          ? 'LOCKED'
          : 'AUTO-FIRE';
  }

  private handleRunEnd(summary: RunSummary): void {
    this.lastSummary = summary;
    const totalAttempts = summary.solved + summary.missed;
    const accuracy = totalAttempts > 0 ? Math.round((summary.solved / totalAttempts) * 100) : 100;
    const avgSec = summary.avgSolveMs > 0 ? `${(summary.avgSolveMs / 1000).toFixed(1)}s` : '—';

    this.mustEl('summary-kicker').textContent =
      summary.mode === 'endless'
        ? summary.isNewBest
          ? 'NEW ENDLESS RECORD'
          : 'ENDLESS RUN COMPLETE'
        : summary.victory
          ? `SECTOR ${String(summary.sectorId).padStart(2, '0')} CLEARED`
          : `SECTOR ${String(summary.sectorId).padStart(2, '0')} BREACHED`;

    this.mustEl('summary-title').textContent =
      summary.mode === 'endless'
        ? `Wave ${summary.waveReached} Reached`
        : summary.victory
          ? 'Mainframe Secured'
          : 'Hull Breached';

    const starsEl = this.mustEl('summary-stars');
    if (summary.mode === 'campaign') {
      starsEl.classList.remove('hidden');
      starsEl.textContent = '★'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);
    } else {
      starsEl.classList.add('hidden');
    }

    const rankEl = this.mustEl('summary-rank');
    rankEl.textContent = `SPEED RANK ${summary.speedRank}`;
    rankEl.className = `summary-rank${
      summary.speedRank === 'S+'
        ? ' rank-gold'
        : summary.speedRank === 'A'
          ? ' rank-emerald'
          : ''
    }`;

    this.mustEl('summary-metrics').innerHTML = `
      <div class="metric-cell">
        <div class="metric-label">SCORE</div>
        <div class="metric-val">${summary.score.toLocaleString()}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">DATA SHARDS</div>
        <div class="metric-val" style="color: var(--amber)">+${summary.shardsEarned} ◆</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">SPEED / BLITZ</div>
        <div class="metric-val" style="color: var(--cyan)">${summary.ppm} PPM · ⚡${summary.blitzCount}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">ACCURACY / AVG</div>
        <div class="metric-val">${accuracy}% · ${avgSec}</div>
      </div>
    `;

    const primaryBtn = this.mustEl('btn-summary-primary');
    if (summary.mode === 'endless') {
      primaryBtn.textContent = 'PLAY ENDLESS AGAIN';
    } else if (summary.victory && summary.sectorId < SECTORS.length) {
      primaryBtn.textContent = `DEPLOY SECTOR ${String(summary.sectorId + 1).padStart(2, '0')}`;
    } else {
      primaryBtn.textContent = 'RETRY SECTOR';
    }

    this.showScreen('summary');
  }

  private bindEvents(): void {
    // Title screen buttons
    this.mustEl('btn-quick-play').addEventListener('click', () => {
      this.startCampaignSector(this.save.unlockedSector);
    });
    this.mustEl('btn-campaign').addEventListener('click', () => {
      this.audio.unlock();
      this.showScreen('sectors');
    });
    this.mustEl('btn-endless').addEventListener('click', () => this.startEndless());
    this.mustEl('btn-open-shop').addEventListener('click', () => this.showScreen('shop'));
    this.mustEl('btn-open-stats').addEventListener('click', () => this.showScreen('stats'));
    this.mustEl('btn-mute-title').addEventListener('click', () => this.toggleMute());

    // Sector screen buttons
    this.mustEl('btn-sectors-back').addEventListener('click', () => this.showScreen('title'));
    this.mustEl('btn-sectors-shop').addEventListener('click', () => this.showScreen('shop'));

    // Shop screen
    this.mustEl('btn-shop-back').addEventListener('click', () => {
      const target =
        this.previousScreen === 'sectors' || this.previousScreen === 'summary'
          ? this.previousScreen
          : 'title';
      this.showScreen(target);
    });

    // Stats screen
    this.mustEl('btn-stats-back').addEventListener('click', () => this.showScreen('title'));
    this.mustEl('btn-reset-save').addEventListener('click', () => {
      this.save = resetSave();
      applyStartingTier(this.save, 'cadet');
      this.engine.setSave(this.save);
      this.renderStatsScreen();
    });

    // HUD buttons
    this.mustEl('btn-mute-hud').addEventListener('click', () => this.toggleMute());
    this.mustEl('btn-pause').addEventListener('click', () => {
      if (!this.engine.running) return;
      this.engine.setPaused(true);
      this.showScreen('pause');
    });
    this.mustEl('btn-toggle-pad').addEventListener('click', () => {
      this.showTouchPad = !this.showTouchPad;
      this.syncPadVisibility();
    });

    // Power-up buttons
    for (const id of ['btn-pu-emp', 'btn-pu-chrono', 'btn-pu-shield']) {
      const btn = this.mustEl(id);
      btn.addEventListener('click', () => {
        const pu = btn.dataset.pu as PowerUpType;
        this.engine.activatePowerUp(pu);
      });
    }

    // Touch Numpad (pointerdown for zero latency on mobile)
    const pad = this.mustEl('touch-numpad');
    pad.addEventListener('pointerdown', (e) => {
      const target = (e.target as HTMLElement).closest('button');
      if (!target) return;
      e.preventDefault();
      if (target.dataset.digit) {
        this.engine.appendDigit(target.dataset.digit);
      } else if (target.dataset.action === 'back') {
        this.engine.backspace();
      } else if (target.dataset.action === 'sign') {
        this.engine.toggleSign();
      } else if (target.dataset.action === 'clear') {
        this.engine.clearInput();
      } else if (target.dataset.action === 'fire') {
        this.engine.submitInput();
      }
    });

    // Pause screen
    this.mustEl('btn-resume').addEventListener('click', () => {
      this.engine.setPaused(false);
      this.showScreen('none');
    });
    this.mustEl('btn-restart').addEventListener('click', () => {
      if (this.engine.mode === 'endless') {
        this.startEndless();
      } else {
        this.startCampaignSector(this.engine.sectorConfig.id);
      }
    });
    this.mustEl('btn-quit').addEventListener('click', () => {
      this.engine.stop();
      this.showScreen('sectors');
    });

    // Summary screen
    this.mustEl('btn-summary-primary').addEventListener('click', () => {
      if (!this.lastSummary) return;
      if (this.lastSummary.mode === 'endless') {
        this.startEndless();
      } else if (this.lastSummary.victory && this.lastSummary.sectorId < SECTORS.length) {
        this.startCampaignSector(this.lastSummary.sectorId + 1);
      } else {
        this.startCampaignSector(this.lastSummary.sectorId);
      }
    });
    this.mustEl('btn-summary-shop').addEventListener('click', () => this.showScreen('shop'));
    this.mustEl('btn-summary-sectors').addEventListener('click', () => this.showScreen('sectors'));

    // Global Keyboard Input
    window.addEventListener('keydown', (e) => {
      if (this.activeScreen === 'pause' && (e.key === 'Escape' || e.key === 'p' || e.key === 'P')) {
        this.engine.setPaused(false);
        this.showScreen('none');
        return;
      }
      if (this.activeScreen !== 'none' || !this.engine.running) return;

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        this.engine.appendDigit(e.key);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        this.engine.toggleSign();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        this.engine.backspace();
      } else if (e.key === 'Delete') {
        e.preventDefault();
        this.engine.clearInput();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.engine.submitInput();
      } else if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        this.engine.activatePowerUp('emp');
      } else if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        this.engine.activatePowerUp('chrono');
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        this.engine.activatePowerUp('shield');
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        this.toggleMute();
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        this.engine.setPaused(true);
        this.showScreen('pause');
      }
    });
  }
}
