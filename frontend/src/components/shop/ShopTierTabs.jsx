import { useId } from "react";
import { tiers, tierLabels } from "./shopModel";
import { focusClass } from "./ShopUi";

export default function ShopTierTabs({ selected, onSelect, children }) {
  const id = useId();
  function pickWithKeyboard(event, index) {
    const last = tiers.length - 1;
    const moves = { ArrowRight: (index + 1) % tiers.length, ArrowLeft: (index + last) % tiers.length, Home: 0, End: last };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    const tier = tiers[moves[event.key]];
    onSelect(tier);
    document.getElementById(`${id}-${tier}`).focus();
  }

  return <section className="space-y-4">
    <div className="grid w-full max-w-xl grid-cols-4 gap-1 rounded-xl border border-line bg-surface p-1" role="tablist" aria-label="Mức quà">
      {tiers.map((tier, index) => <button key={tier} id={`${id}-${tier}`} type="button" role="tab"
        aria-selected={selected === tier} aria-controls={`${id}-panel-${tier}`} tabIndex={selected === tier ? 0 : -1}
        onClick={() => onSelect(tier)} onKeyDown={event => pickWithKeyboard(event, index)}
        className={`min-h-11 min-w-0 rounded-lg px-1 text-sm font-bold ${focusClass} ${selected === tier ? "bg-training text-white" : "text-muted hover:bg-training-soft hover:text-ink"}`}>
        {tierLabels[tier]}
      </button>)}
    </div>
    {tiers.map(tier => <div role="tabpanel" key={tier} id={`${id}-panel-${tier}`}
      aria-labelledby={`${id}-${tier}`} hidden={tier !== selected} tabIndex={0} className={`space-y-4 rounded-lg ${focusClass}`}>
      {tier === selected && children}
    </div>)}
  </section>;
}
