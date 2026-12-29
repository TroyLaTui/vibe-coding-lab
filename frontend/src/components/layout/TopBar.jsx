import { Link, useLocation } from "react-router-dom";
import { CURRENCY } from "../../config/currency";
import { useAuth } from "../../hooks/useAuth";
import { useProfile } from "../../hooks/useProfile";
import { useWallet } from "../../hooks/useWallet";
import AcademyIcon from "../ui/AcademyIcon";
import BrandLogo from "../ui/BrandLogo";

const LABELS = [
  ["/home", "Trang chủ"], ["/leaderboard", "Bảng xếp hạng"], ["/tenses", "Học tập"], ["/play", "Học tập"], ["/bosses", "Học tập"],
  ["/assignments", "Bài được giao"], ["/teacher/questions", "Ngân hàng câu hỏi"], ["/teacher/assignments", "Giao bài"], ["/teacher/classes", "Lớp học"],
  ["/shop", "Cửa hàng"], ["/admin/shop", "Cửa hàng"], ["/profile", "Hồ sơ"], ["/war-mode", "Chế độ Chiến"],
];

export default function TopBar({ onMenuToggle, isMenuOpen }) {
  const { user } = useAuth();
  const { publicName } = useProfile();
  const { balance, status, refresh } = useWallet();
  const { pathname } = useLocation();
  if (!user) return null;
  const amount = balance === null ? (status === "error" ? "Thử lại" : "…") : balance.toLocaleString("vi-VN");
  const content = <><AcademyIcon name="coin" /><span><span className="topbar-wallet__label">{CURRENCY}</span><strong>{amount}</strong></span></>;
  return (
    <header className="academy-topbar">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" onClick={onMenuToggle} className="academy-menu-button xl:hidden" aria-label="Mở menu" aria-haspopup="dialog" aria-expanded={isMenuOpen}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <BrandLogo className="hidden h-9 w-9 sm:block xl:hidden" />
        <p className="topbar-page-label">{LABELS.find(([path]) => pathname.startsWith(path))?.[1] ?? "Sun Academy"}</p>
      </div>
      <div className="topbar-account">
        {status === "error"
          ? <button type="button" className="topbar-wallet" onClick={refresh} aria-label={`Chưa tải được số dư ${CURRENCY}. Thử lại`}>{content}</button>
          : <div className="topbar-wallet" aria-busy={status === "loading"} aria-label={balance === null ? `Đang tải số dư ${CURRENCY}` : `Số dư ${amount} ${CURRENCY}`} role="status">{content}</div>}
        <Link to="/profile" className="topbar-user" aria-label={`Hồ sơ của ${publicName}`}>
          <span className="topbar-avatar" aria-hidden="true">{publicName.charAt(0).toUpperCase()}</span>
          <span className="hidden max-w-32 truncate text-sm font-semibold md:block">{publicName}</span>
        </Link>
      </div>
    </header>
  );
}
