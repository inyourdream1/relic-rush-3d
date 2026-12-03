import React from 'react';
import { ARMOR_CATALOG, BASE_MAX_HEARTS, getMaxHeartsForArmor } from '../game/storage';
import { ArmorId, PlayerProfile } from '../game/types';
import { ArmorIcon, HeartIcon, PurpleDiamondIcon } from './GameIcons';

interface ArmorShopModalProps {
  profile: PlayerProfile;
  onBuyOrEquip: (armorId: ArmorId) => void;
  onClose: () => void;
}

export function ArmorShopModal({ profile, onBuyOrEquip, onClose }: ArmorShopModalProps) {
  const currentMaxHearts = getMaxHeartsForArmor(profile.equippedArmor);

  return (
    <div
      data-testid="armor-shop-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(6, 10, 20, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Explorer Armor Shop"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-600/80 p-4 sm:p-6 shadow-[inset_0_1px_0_rgba(148,163,184,0.2),0_24px_60px_rgba(2,6,23,0.92)] max-h-[92dvh] overflow-y-auto"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.98)' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-700/80">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl border border-[#22d3ee]/60 flex items-center justify-center text-[#67e8f9]"
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.92)' }}
            >
              <ArmorIcon className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-50">
                Explorer Armor Forge
              </h2>
              <p className="text-xs text-slate-400">
                Spend Purple Diamonds (+1) &amp; Crimson Rubies (+5) to upgrade Max HP &amp; 3D Jacket
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              data-testid="shop-wallet-balance"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-400/55 text-sm font-bold text-purple-100 tabular-nums"
              style={{ backgroundColor: 'rgba(30, 27, 75, 0.88)' }}
            >
              <PurpleDiamondIcon className="w-4.5 h-4.5" />
              <span>{profile.walletDiamonds}</span>
            </div>

            <button
              type="button"
              data-testid="close-armor-shop"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-600/80 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#22d3ee] hover:text-[#67e8f9] cursor-pointer"
              style={{ backgroundColor: 'rgba(30, 41, 59, 0.92)' }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Active Max Hearts Summary */}
        <div className="flex items-center justify-between gap-3 my-4 px-3.5 py-2.5 rounded-xl border border-slate-700/80" style={{ backgroundColor: 'rgba(30, 41, 59, 0.65)' }}>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Active Endurance ({currentMaxHearts} Max Hearts)
          </span>
          <div className="flex items-center gap-1">
            {Array.from({ length: currentMaxHearts }, (_, idx) => (
              <HeartIcon key={idx} filled className="w-4.5 h-4.5" />
            ))}
          </div>
        </div>

        {/* Armor Tier Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ARMOR_CATALOG.map((armor) => {
            const owned = profile.ownedArmors.includes(armor.id);
            const equipped = profile.equippedArmor === armor.id;
            const canAfford = profile.walletDiamonds >= armor.cost;
            const totalHearts = BASE_MAX_HEARTS + armor.bonusHearts;

            return (
              <div
                key={armor.id}
                data-testid={`armor-card-${armor.id}`}
                className="rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all"
                style={{
                  backgroundColor: equipped ? 'rgba(22, 42, 66, 0.96)' : 'rgba(15, 23, 42, 0.94)',
                  borderColor: equipped ? '#22d3ee' : owned ? 'rgba(100, 116, 139, 0.7)' : 'rgba(51, 65, 85, 0.75)',
                  boxShadow: equipped
                    ? 'inset 0 1px 0 rgba(103,232,249,0.25), 0 0 22px rgba(34,211,238,0.16)'
                    : 'inset 0 1px 0 rgba(148,163,184,0.08)',
                }}
              >
                <div className="flex items-start gap-3">
                  {/* Visual 3D Jacket Color Swatch */}
                  <div
                    className="w-12 h-12 rounded-xl shrink-0 border-2 flex items-center justify-center relative overflow-hidden"
                    style={{
                      backgroundColor: armor.swatchHex,
                      borderColor: armor.trimHex,
                      boxShadow: armor.emissiveIntensity > 0.3 ? `0 0 14px ${armor.swatchHex}88` : 'none',
                    }}
                  >
                    <div
                      className="w-3.5 h-10 rounded-sm opacity-90"
                      style={{ backgroundColor: armor.trimHex }}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-slate-50 truncate">
                        {armor.name}
                      </h3>
                      <span className="text-xs font-bold text-[#fda4af] shrink-0 tabular-nums">
                        {armor.bonusHearts > 0 ? `+${armor.bonusHearts} HP` : `${totalHearts} HP`}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 leading-snug">{armor.description}</p>
                    <div className="flex items-center gap-1 mt-1.5 text-[11px] font-semibold text-slate-300 tabular-nums">
                      <HeartIcon filled className="w-3.5 h-3.5" />
                      <span>{totalHearts} Hearts Total</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  {owned ? (
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#67e8f9]">
                      {equipped ? 'Equipped' : 'Owned'}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-bold text-purple-200 tabular-nums">
                      <PurpleDiamondIcon className="w-4 h-4" />
                      {armor.cost} Diamonds
                    </span>
                  )}

                  <button
                    type="button"
                    data-testid={`armor-action-${armor.id}`}
                    disabled={equipped || (!owned && !canAfford)}
                    onClick={() => onBuyOrEquip(armor.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                      equipped
                        ? 'bg-slate-800 text-[#67e8f9] border border-[#22d3ee]/60 cursor-default'
                        : owned
                          ? 'bg-slate-700 hover:bg-slate-600 text-slate-100 border border-slate-500 cursor-pointer'
                          : canAfford
                            ? 'bg-[#22d3ee] hover:bg-[#38e8ff] text-[#062033] border border-[#a5f3fc] cursor-pointer shadow-[0_4px_14px_rgba(34,211,238,0.26)]'
                            : 'bg-slate-800/80 text-slate-500 border border-slate-700 cursor-not-allowed'
                    }`}
                  >
                    {equipped ? 'Equipped' : owned ? 'Equip' : `Unlock · ${armor.cost}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
