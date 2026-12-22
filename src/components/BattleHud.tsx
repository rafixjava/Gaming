import React from 'react';
import { Pause, Volume2, VolumeX } from 'lucide-react';
import { FIGHTERS } from '../game/characters';
import type { HudSnapshot } from '../game/types';

interface BattleHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

export const BattleHud: React.FC<BattleHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
}) => {
  const p1Spec = FIGHTERS[hud.p1.id];
  const p2Spec = FIGHTERS[hud.p2.id];
  const p1HpPct = hud.p1.immortal ? 100 : Math.max(0, (hud.p1.hp / hud.p1.maxHp) * 100);
  const p2HpPct = hud.p2.immortal ? 100 : Math.max(0, (hud.p2.hp / hud.p2.maxHp) * 100);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 md:p-6">
      {/* Top Perimeter Health & Timer Strip (No backdrop-filter over canvas) */}
      <div className="flex items-start gap-4 w-full max-w-[1400px] mx-auto">
        {/* P1 Bar */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-1 px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-sm md:text-base font-bold text-white truncate">
                {p1Spec.name}
              </span>
              {hud.p1.id === 'sukuna' && (
                <span className="font-mono text-[11px] font-bold text-red-400 tracking-wider">
                  APEX · RCT
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {[0, 1].map((i) => (
                <span
                  key={i}
                  className={`h-2.5 w-2.5 rounded-sm border ${
                    i < hud.p1.roundsWon
                      ? 'bg-sky-400 border-sky-200'
                      : 'bg-black/60 border-slate-600'
                  }`}
                />
              ))}
              <span className="ml-2 font-mono text-xs text-slate-200 tabular-nums">
                {hud.p1.immortal ? '∞' : hud.p1.hp}
              </span>
            </div>
          </div>

          <div className="h-4 w-full bg-[#090c12]/90 border border-slate-700/90 rounded-sm overflow-hidden">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${p1HpPct}%`,
                background: hud.p1.immortal
                  ? 'linear-gradient(90deg, #991b1b 0%, #dc2626 55%, #f59e0b 100%)'
                  : `linear-gradient(90deg, ${p1Spec.primaryColor}, ${p1Spec.secondaryColor})`,
              }}
            />
          </div>

          {/* Unboxed status line for P1 */}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 px-1 text-[11px] font-mono">
            {hud.p1.id === 'gojo' && (
              <span className="font-semibold">
                {hud.p1.infinityActive ? (
                  <span className="text-sky-300">∞ Infinity</span>
                ) : (
                  <span className="text-red-400 animate-pulse">
                    Infinity OFF{hud.p1.infinityDisabledTimer > 0 ? ` ${hud.p1.infinityDisabledTimer.toFixed(1)}s` : ' · CLASH'}
                  </span>
                )}
                {' · '}
                {hud.p1.redCooldown > 0 ? (
                  <span className="text-slate-400">[T] Red {hud.p1.redCooldown.toFixed(1)}s</span>
                ) : (
                  <span className="text-red-300">[T] Red</span>
                )}
                {' · '}
                {hud.p1.telekinesisActive ? (
                  <span className="text-cyan-200 animate-pulse">[V] SLAM!</span>
                ) : hud.p1.telekinesisCooldown > 0 ? (
                  <span className="text-slate-400">[V] TK {hud.p1.telekinesisCooldown.toFixed(1)}s</span>
                ) : (
                  <span className="text-cyan-300">[V] Telekinesis</span>
                )}
              </span>
            )}
            {hud.p1.id === 'gojo' && hud.p1.unlimitedPurpleCharging && (
              <span className="text-fuchsia-200 font-bold tracking-wider animate-pulse drop-shadow-[0_0_8px_rgba(192,132,252,0.95)]">
                CHARGING HOLLOW PURPLE · VULNERABLE!
              </span>
            )}
            {hud.p1.id === 'gojo' && hud.p1.unlimitedPurpleReady && !hud.p1.unlimitedPurpleCharging && (
              <span className="text-fuchsia-300 font-bold tracking-wider animate-pulse drop-shadow-[0_0_8px_rgba(168,85,247,0.95)]">
                [X] UNLIMITED HOLLOW PURPLE
              </span>
            )}
            {hud.p1.id === 'gojo' && hud.p1.unlimitedPurpleUsed && !hud.p1.unlimitedPurpleCharging && (
              <span className="text-slate-500">Hollow Purple Spent</span>
            )}
            {hud.p1.domainAmpActive && (
              <span className={hud.p1.id === 'sukuna' ? 'text-red-300 font-semibold' : 'text-amber-300 font-semibold'}>
                Domain Amp {hud.p1.domainAmpEfficiency}% · {hud.p1.domainAmpTimer.toFixed(1)}s
              </span>
            )}
            {hud.p1.counterActive && (
              <span className="text-sky-200 font-semibold">
                {hud.p1.counterName} · {hud.p1.counterTimer.toFixed(1)}s
              </span>
            )}
            {hud.p1.mahoragaActive && (
              <span className="text-amber-300 font-semibold">
                Mahoraga {hud.p1.mahoragaHp}/{hud.p1.mahoragaMaxHp}
                {hud.p1.mahoragaAdaptations.length > 0
                  ? ` · ${hud.p1.mahoragaAdaptations.join(', ')}`
                  : ''}
              </span>
            )}
            {hud.p1.mahoragaDestroyed && (hud.p1.id === 'megumi' || hud.p1.id === 'sukuna') && (
              <span className="text-red-400 font-semibold">Mahoraga Destroyed</span>
            )}
            {hud.p1.id === 'sukuna' && !hud.p1.mahoragaActive && !hud.p1.mahoragaDestroyed && (
              <span className={hud.p1.ce >= 45 ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                [Y] Mahoraga (45 CE)
              </span>
            )}
            {hud.p1.agitoActive && (
              <span className="text-yellow-300 font-semibold">
                Agito {hud.p1.agitoHp}/{hud.p1.agitoMaxHp}
              </span>
            )}
            {hud.p1.agitoDestroyed && hud.p1.id === 'sukuna' && (
              <span className="text-red-400 font-semibold">Agito Destroyed</span>
            )}
            {hud.p1.id === 'sukuna' && !hud.p1.agitoActive && !hud.p1.agitoDestroyed && (
              <span className={hud.p1.ce >= 40 ? 'text-yellow-300 font-semibold' : 'text-slate-400'}>
                [V] Agito (40 CE)
              </span>
            )}
            {hud.p1.id === 'sukuna' && (
              <span className={hud.p1.stolenReady ? 'text-rose-300 font-semibold' : 'text-slate-400'}>
                {hud.p1.stolenTechnique
                  ? hud.p1.stolenReady
                    ? `[T] Fire: ${hud.p1.stolenTechnique}`
                    : `[T] ${hud.p1.stolenTechnique} · ${hud.p1.stolenCooldown.toFixed(1)}s`
                  : '[T] Steal Technique Ready'}
              </span>
            )}
            {hud.p1.id === 'sukuna' && hud.p1.worldCutReady && (
              <span className="text-white font-bold tracking-wider animate-pulse drop-shadow-[0_0_8px_rgba(239,68,68,0.95)]">
                [X] WORLD CUTTING SLASH · 5D ONE-SHOT
              </span>
            )}
            {hud.p1.id === 'sukuna' && hud.p1.worldCutUsed && (
              <span className="text-slate-500">World Cut Spent</span>
            )}
            {hud.p1.id === 'sukuna' && (
              <span className={hud.p1.shadowHideActive ? 'text-purple-300 font-bold animate-pulse' : hud.p1.shadowCooldown > 0 ? 'text-slate-400' : 'text-emerald-300 font-semibold'}>
                {hud.p1.shadowHideActive
                  ? `[Z] IN SHADOW ${hud.p1.shadowHideTimer.toFixed(1)}s · IMMUNE · [Z] AMBUSH`
                  : hud.p1.shadowCooldown > 0
                  ? `[Z] Shadow ${hud.p1.shadowCooldown.toFixed(1)}s`
                  : '[Z] Shadow Step (10s)'}
              </span>
            )}
            {hud.p1.id === 'sukuna' && (
              <span className={hud.p1.rabbitCooldown > 0 ? 'text-slate-400' : 'text-slate-200 font-semibold'}>
                {hud.p1.rabbitCooldown > 0
                  ? `[B] Rabbits ${hud.p1.rabbitCooldown.toFixed(1)}s`
                  : '[B] Rabbit Escape'}
              </span>
            )}
            {hud.p1.id === 'yuta' && (
              <>
                <span className={hud.p1.rikaActive ? 'text-purple-200 font-semibold' : hud.p1.rikaDestroyed ? 'text-red-400 font-semibold' : hud.p1.ce >= 35 ? 'text-purple-300 font-semibold' : 'text-slate-400'}>
                  {hud.p1.rikaActive
                    ? `Rika ${hud.p1.rikaHp}/${hud.p1.rikaMaxHp}`
                    : hud.p1.rikaDestroyed
                    ? 'Rika Dispersed'
                    : '[V] Rika (35 CE)'}
                </span>
                <span className={hud.p1.stolenReady ? 'text-fuchsia-300 font-semibold' : 'text-slate-400'}>
                  {hud.p1.stolenTechnique
                    ? hud.p1.stolenReady
                      ? `[T] Copy: ${hud.p1.stolenTechnique}`
                      : `[T] ${hud.p1.stolenTechnique} · ${hud.p1.stolenCooldown.toFixed(1)}s`
                    : '[T] Copy Technique'}
                </span>
                <span className={hud.p1.surpassedGojo ? 'text-white font-bold animate-pulse drop-shadow-[0_0_8px_rgba(192,132,252,0.95)]' : 'text-violet-300 font-semibold'}>
                  {hud.p1.surpassedGojo ? '★ SURPASSED GOJO' : `Potential ${hud.p1.potentialPct}%`}
                </span>
              </>
            )}
            {hud.p1.blackFlashCount > 0 && (
              <span className="text-rose-400 font-bold">BF ×{hud.p1.blackFlashCount}</span>
            )}
            {hud.p1.zoneTimer > 0 && (
              <span className="text-red-300 font-bold animate-pulse">
                ZONE {hud.p1.zoneTimer.toFixed(1)}s
              </span>
            )}
            {hud.p1.rctSurgeTimer > 0 && (
              <span className="text-emerald-300 font-semibold">
                RCT+ {hud.p1.rctSurgeTimer.toFixed(1)}s
              </span>
            )}
            {hud.p1.id === 'modulo_yuji' && (
              <span className="text-red-300 font-semibold">
                [T] Shrine: Dismantle · Apex Tier
              </span>
            )}
            {hud.p1.id === 'sukuna' && hud.p1.fugaReady && (
              <span className="text-amber-300 font-bold tracking-wider animate-pulse drop-shadow-[0_0_8px_rgba(249,115,22,0.95)]">
                [H] FUGA · FURNACE READY
              </span>
            )}
            {hud.p1.activeShadow && !hud.p1.mahoragaActive && (
              <span className="text-emerald-300">Next Shadow: {hud.p1.activeShadow}</span>
            )}
            {hud.p1.comboCount >= 2 && (
              <span className="font-condensed text-base font-bold tracking-wider text-amber-300">
                {hud.p1.comboCount} HIT
              </span>
            )}
          </div>
        </div>

        {/* Center Timer & Round */}
        <div className="flex flex-col items-center justify-center w-24 shrink-0 -mt-0.5">
          <div className="font-condensed text-xs tracking-[0.2em] text-slate-300 uppercase">
            R{hud.round}
          </div>
          <div className="font-mono text-3xl font-bold text-white tabular-nums leading-none drop-shadow">
            {String(hud.timerSec).padStart(2, '0')}
          </div>
          {hud.squadEnemies.length > 0 && (
            <div className="mt-0.5 text-[10px] font-mono tracking-widest text-amber-300 font-semibold">
              1v{hud.squadEnemies.length}
            </div>
          )}
          {hud.activeDomainOwner && (
            <div className="mt-1 text-[10px] font-condensed uppercase tracking-widest text-red-300 whitespace-nowrap">
              {hud.activeDomainOwner === 'clash' ? 'Domain Clash' : hud.activeDomainName}
            </div>
          )}
        </div>

        {/* P2 / Squad Enemy Bars */}
        <div className="flex-1 min-w-0">
          {hud.squadEnemies.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rounded-sm border ${
                        i < hud.p2.roundsWon
                          ? 'bg-red-500 border-red-200'
                          : 'bg-black/60 border-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-mono text-[11px] font-semibold text-red-300 tracking-wider uppercase">
                  Enemy Squad · {hud.squadEnemies.filter((e) => e.alive).length}/{hud.squadEnemies.length} Alive
                </span>
              </div>
              {hud.squadEnemies.map((enemy, idx) => {
                const eSpec = FIGHTERS[enemy.id];
                const pct = Math.max(0, (enemy.hp / enemy.maxHp) * 100);
                return (
                  <div key={`${enemy.id}_${idx}`} className={enemy.alive ? '' : 'opacity-45'}>
                    <div className="flex items-center justify-between px-1 text-[11px] leading-tight mb-0.5">
                      <span className="font-mono text-slate-200 tabular-nums">
                        {enemy.alive ? enemy.hp : 'KO'}
                      </span>
                      <span className="font-display font-bold text-white truncate">
                        {eSpec.name}
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#090c12]/90 border border-slate-700/90 rounded-sm overflow-hidden flex justify-end">
                      <div
                        className="h-full transition-all duration-100"
                        style={{
                          width: `${pct}%`,
                          background: `linear-gradient(270deg, ${eSpec.primaryColor}, ${eSpec.secondaryColor})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-1 px-1">
                <div className="flex items-center gap-1.5">
                  <span className="mr-2 font-mono text-xs text-slate-200 tabular-nums">
                    {hud.p2.hp}
                  </span>
                  {[0, 1].map((i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rounded-sm border ${
                        i < hud.p2.roundsWon
                          ? 'bg-red-500 border-red-200'
                          : 'bg-black/60 border-slate-600'
                      }`}
                    />
                  ))}
                </div>
                <span className="font-display text-sm md:text-base font-bold text-white truncate">
                  {p2Spec.name}
                </span>
              </div>

              <div className="h-4 w-full bg-[#090c12]/90 border border-slate-700/90 rounded-sm overflow-hidden flex justify-end">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${p2HpPct}%`,
                    background: `linear-gradient(270deg, ${p2Spec.primaryColor}, ${p2Spec.secondaryColor})`,
                  }}
                />
              </div>
            </>
          )}

          {/* Unboxed status line for P2 */}
          <div className="mt-1 flex flex-wrap justify-end items-center gap-x-3 gap-y-0.5 px-1 text-[11px] font-mono">
            {hud.p2.comboCount >= 2 && (
              <span className="font-condensed text-base font-bold tracking-wider text-amber-300">
                {hud.p2.comboCount} HIT
              </span>
            )}
            {hud.p2.activeShadow && !hud.p2.mahoragaActive && (
              <span className="text-emerald-300">Next Shadow: {hud.p2.activeShadow}</span>
            )}
            {hud.p2.mahoragaDestroyed && hud.p2.id === 'megumi' && (
              <span className="text-red-400 font-semibold">Mahoraga Destroyed</span>
            )}
            {hud.p2.mahoragaActive && (
              <span className="text-amber-300 font-semibold">
                Mahoraga {hud.p2.mahoragaHp}/{hud.p2.mahoragaMaxHp}
                {hud.p2.mahoragaAdaptations.length > 0
                  ? ` · ${hud.p2.mahoragaAdaptations.join(', ')}`
                  : ''}
              </span>
            )}
            {hud.p2.counterActive && (
              <span className="text-sky-200 font-semibold">
                {hud.p2.counterName} · {hud.p2.counterTimer.toFixed(1)}s
              </span>
            )}
            {hud.p2.domainAmpActive && (
              <span className="text-amber-300 font-semibold">
                Domain Amp {hud.p2.domainAmpEfficiency}% · {hud.p2.domainAmpTimer.toFixed(1)}s
              </span>
            )}
            {hud.p2.id === 'gojo' && (
              <span className="font-semibold">
                {hud.p2.infinityActive ? (
                  <span className="text-sky-300">∞ Infinity</span>
                ) : (
                  <span className="text-red-400 animate-pulse">
                    Infinity OFF{hud.p2.infinityDisabledTimer > 0 ? ` ${hud.p2.infinityDisabledTimer.toFixed(1)}s` : ' · CLASH'}
                  </span>
                )}
                {' · '}
                {hud.p2.redCooldown > 0 ? (
                  <span className="text-slate-400">[N] Red {hud.p2.redCooldown.toFixed(1)}s</span>
                ) : (
                  <span className="text-red-300">[N] Red Ready</span>
                )}
              </span>
            )}
            {hud.p2.id === 'gojo' && hud.p2.unlimitedPurpleCharging && (
              <span className="text-fuchsia-200 font-bold animate-pulse">
                CHARGING HOLLOW PURPLE!
              </span>
            )}
            {hud.p2.id === 'yuta' && hud.p2.rikaActive && (
              <span className="text-purple-200 font-semibold">
                Rika {hud.p2.rikaHp}/{hud.p2.rikaMaxHp}
              </span>
            )}
            {hud.p2.id === 'yuta' && hud.p2.surpassedGojo && (
              <span className="text-white font-bold animate-pulse">★ SURPASSED GOJO</span>
            )}
            {hud.p2.rctSurgeTimer > 0 && (
              <span className="text-emerald-300 font-semibold">
                RCT+ {hud.p2.rctSurgeTimer.toFixed(1)}s
              </span>
            )}
            {hud.p2.zoneTimer > 0 && (
              <span className="text-red-300 font-bold animate-pulse">
                ZONE {hud.p2.zoneTimer.toFixed(1)}s
              </span>
            )}
            {hud.p2.blackFlashCount > 0 && (
              <span className="text-rose-400 font-bold">BF ×{hud.p2.blackFlashCount}</span>
            )}
          </div>
        </div>

        {/* Compact Action Controls */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0 ml-1">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="h-9 w-9 flex items-center justify-center rounded-md bg-[#0b0f17]/85 hover:bg-[#19202f] border border-slate-700/80 text-slate-200 cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="h-9 w-9 flex items-center justify-center rounded-md bg-[#0b0f17]/85 hover:bg-[#19202f] border border-slate-700/80 text-slate-200 cursor-pointer"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center Announcement (Round / Fight / KO) */}
      {hud.announcement && hud.phase !== 'domain_cutin' && hud.phase !== 'domain_collapse' && (
        <div className="flex flex-col items-center justify-center text-center my-auto">
          <div className="font-display text-5xl md:text-7xl font-bold tracking-[0.1em] text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
            {hud.announcement}
          </div>
          {hud.announcementSub && (
            <div className="mt-2 font-condensed text-lg tracking-[0.22em] uppercase text-red-300 drop-shadow">
              {hud.announcementSub}
            </div>
          )}
        </div>
      )}

      {/* Bottom Perimeter Cursed Energy Bars & Flat Key Hints */}
      <div className="flex items-end justify-between gap-6 w-full max-w-[1400px] mx-auto">
        {/* P1 Cursed Energy */}
        <div className="w-[410px] max-w-[46%]">
          <div className="flex items-center justify-between text-[11px] font-mono mb-1">
            <span className="text-slate-300">
              CE {hud.p1.domainReady ? '· DOMAIN READY [R]' : ''}
            </span>
            <span className="text-white tabular-nums">{hud.p1.ce}%</span>
          </div>
          <div className="h-2.5 w-full bg-[#090c12]/90 border border-slate-700/80 rounded-sm overflow-hidden">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${hud.p1.ce}%`,
                backgroundColor: hud.p1.domainReady ? '#f59e0b' : p1Spec.primaryColor,
              }}
            />
          </div>
          <div className="mt-1 text-[10px] font-mono text-slate-400">
            WASD · F/G/H Attack · Q Counter · C Amp · R Domain
            {hud.p1.id === 'sukuna'
              ? ' · T Steal · Y Maho · V Agito · Z Shadow · B Rabbits · X World Cut'
              : hud.p1.id === 'gojo'
              ? ' · T Red · V TK · X Hollow Nuke'
              : hud.p1.id === 'yuta'
              ? ' · T Copy · V Rika'
              : hud.p1.id === 'modulo_yuji'
              ? ' · T Dismantle'
              : ''}{' '}
            · Shift Dash
          </div>
        </div>

        {/* P2 Cursed Energy */}
        <div className="w-[410px] max-w-[46%] text-right">
          <div className="flex items-center justify-between text-[11px] font-mono mb-1">
            <span className="text-white tabular-nums">{hud.p2.ce}%</span>
            <span className="text-slate-300">
              {hud.p2.domainReady ? 'DOMAIN READY [I] · ' : ''}CE
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#090c12]/90 border border-slate-700/80 rounded-sm overflow-hidden flex justify-end">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${hud.p2.ce}%`,
                backgroundColor: hud.p2.domainReady ? '#f59e0b' : p2Spec.primaryColor,
              }}
            />
          </div>
          <div className="mt-1 text-[10px] font-mono text-slate-400">
            Arrows · J/K/L Attack · U Counter · M Amp · I Domain
            {hud.p2.id === 'gojo' ? ' · N Red · , TK' : hud.p2.id === 'yuta' ? ' · N Copy · , Rika' : ''} · / Dash
          </div>
        </div>
      </div>
    </div>
  );
};
