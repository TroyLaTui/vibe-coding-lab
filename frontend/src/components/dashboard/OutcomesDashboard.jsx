import { useEffect, useRef, useState } from "react";

import { CURRENCY } from "../../config/currency";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import { getErrorMessage } from "../../services/api";
import { buyStreakFreeze, clearFreezePurchaseId, fetchDashboard, getFreezePurchaseId } from "../../services/dashboardService";
import { Activity, formatNumber, Milestones, Ranking, Stats } from "./OutcomesSections";
import "./outcomes.css";

function FreezeDialog({ data, busy, error, errorRef, onClose, onConfirm }) {
  const { coins, freeze } = data;
  const missing = Math.max(0, freeze.price - coins);
  return <Dialog title="Mua Streak Freeze" busy={busy} onClose={onClose}>
    <form onSubmit={onConfirm}>
      <p>Mỗi lượt giữ chuỗi cho em khi bỏ lỡ một ngày.</p>
      <dl className="price-list">
        <div><dt>Giá</dt><dd>{formatNumber(freeze.price)} {CURRENCY}</dd></div>
        <div><dt>Số dư hiện tại</dt><dd>{formatNumber(coins)} {CURRENCY}</dd></div>
        <div data-total="true"><dt>{missing ? "Còn thiếu" : "Số dư sau khi mua"}</dt><dd>{formatNumber(missing || coins - freeze.price)} {CURRENCY}</dd></div>
      </dl>
      {missing > 0 && <p className="notice">Em chưa đủ {CURRENCY}. Điểm danh và làm bài để tích lũy thêm nhé.</p>}
      {error && <p className="notice notice--error" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
      <div className="dialog-buttons">
        <Button type="button" variant="secondary" autoFocus disabled={busy} onClick={onClose}>Đóng</Button>
        <Button type="submit" disabled={busy || missing > 0}>{busy ? "Đang mua…" : "Xác nhận mua"}</Button>
      </div>
    </form>
  </Dialog>;
}

export default function OutcomesDashboard({ userId, onBalance }) {
  const [buying, setBuying] = useState(false);
  const [data, setData] = useState(null);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState("");
  const action = useRef(false);
  const mounted = useRef(false);
  const errorRef = useRef(null);
  const purchaseId = useRef(null);
  const buyError = useRef(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetchDashboard().then(snapshot => {
      if (!active) return;
      setData(snapshot);
      onBalance(snapshot.coins);
    }).catch(error => {
      if (active) setLoadError(getErrorMessage(error));
    });
    return () => { active = false; };
  }, [retry, onBalance]);

  useEffect(() => {
    if (notice?.id === "freeze") buyError.current?.focus();
    else if (notice?.error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [notice]);

  async function act(id, operation, message) {
    if (action.current) return false;
    action.current = true;
    setPending(id);
    setNotice(null);
    try {
      const { changed, dashboard } = await operation();
      if (!mounted.current) return false;
      setData(dashboard);
      onBalance(dashboard.coins);
      setNotice({ message: changed ? message : "Thao tác này đã được ghi nhận." });
      return true;
    } catch (error) {
      if (mounted.current) setNotice({ message: getErrorMessage(error), error: true, id });
      return false;
    } finally {
      action.current = false;
      if (mounted.current) setPending("");
    }
  }

  function showFreeze() {
    if (!purchaseId.current) purchaseId.current = getFreezePurchaseId(userId);
    setNotice(null);
    setBuying(true);
  }

  async function confirmFreeze(event) {
    event.preventDefault();
    const succeeded = await act("freeze", () => buyStreakFreeze(purchaseId.current), `Đã mua 1 lượt Streak Freeze với ${formatNumber(data.freeze.price)} ${CURRENCY}.`);
    if (!succeeded) return;
    clearFreezePurchaseId(userId, purchaseId.current);
    purchaseId.current = null;
    setBuying(false);
  }

  if (loadError) return <div className="card detail-card" role="alert">
    <p>{loadError}</p>
    <button type="button" className="button secondary mt-2" onClick={() => {
      setLoadError("");
      setRetry(key => key + 1);
    }}>Thử lại</button>
  </div>;

  if (!data) return <p className="card detail-card" role="status">Đang tải tiến độ học tập…</p>;

  return <>
    {notice && notice.id !== "freeze" && <p className="outcomes-notice" role={notice.error ? "alert" : "status"} ref={errorRef}>{notice.message}</p>}
    <Stats data={data} pending={pending} act={act} openFreeze={showFreeze} />
    <div className="dashboard-grid">
      <Activity data={data} />
      <Ranking compact />
    </div>
    <Milestones milestones={data.milestones} pending={pending} act={act} />
    {buying && <FreezeDialog data={data} busy={pending === "freeze"} error={notice?.id === "freeze" ? notice.message : ""} errorRef={buyError}
      onClose={() => setBuying(false)} onConfirm={confirmFreeze} />}
  </>;
}
