import { Link } from "react-router-dom";
import BrandLogo from "../ui/BrandLogo";

/** The quiet frame around a lesson's loading, error and result screens: no menu, one way back. */
export default function FocusShell({ backTo, backLabel, children }) {
  return (
    <div className="focus-page">
      <header className="focus-page__head"><Link to="/home" aria-label="Về trang chủ"><BrandLogo className="h-9 w-9" /></Link><Link to={backTo}>{backLabel}</Link></header>
      <main className="focus-page__body">{children}</main>
    </div>
  );
}
