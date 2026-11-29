import { useId } from "react";
import Button from "../ui/Button";
import { formatNumber, giftAvailability } from "./shopModel";
import { buttonClass, GiftIcon } from "./ShopUi";

export default function ShopItemCard({ item, coins, remaining, disabled, onRequest }) {
  const id = useId();
  const { affordable, canRequest, progress } = giftAvailability(coins, item.priceCoins, remaining);
  return <article aria-labelledby={id} className="academy-card flex min-w-0 flex-col gap-4 overflow-hidden p-4 sm:p-5">
    <div className="flex items-start gap-3">
      <GiftIcon item={item} />
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id={id} className="break-words font-display text-lg font-bold text-ink">{item.title}</h2>
        <p className="break-words font-bold text-accent">{formatNumber(item.priceCoins)} Đô la Đạt</p>
      </div>
    </div>
    <p className="flex-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">{item.description}</p>
    <div className="space-y-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs font-semibold">
        <span className={affordable ? "text-success" : "text-muted"}>{affordable ? "Đủ Đô la Đạt" : "Chưa đủ Đô la Đạt"}</span>
        <span className="text-muted">{formatNumber(progress)} / {formatNumber(item.priceCoins)}</span>
      </div>
      <progress aria-label={`Tiến độ đổi ${item.title}`} className="block h-2 w-full accent-training" max={item.priceCoins} value={progress} />
    </div>
    <Button type="button" className={buttonClass} disabled={disabled || !canRequest} onClick={() => onRequest(item)}>Xin quà</Button>
  </article>;
}
