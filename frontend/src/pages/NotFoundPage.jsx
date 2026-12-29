import { Link } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";

export default function NotFoundPage() {
  const { user } = useAuth();
  const destination = user ? "/home" : "/login";

  return (
    <div className="min-h-screen relative flex items-center justify-center px-4 py-10">
      <div className="arena-bg" aria-hidden />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center">
        
        <p className="mt-4 font-sans text-sm text-accent">Lỗi 404</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-ink">
          Không tìm thấy trang
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Trang này không tồn tại hoặc đã được chuyển sang nơi khác.
        </p>
        <Link
          to={destination}
          className="academy-button academy-button--primary mt-7 inline-flex items-center justify-center px-6 py-3 font-bold"
        >
          {user ? "Về trang chủ" : "Về đăng nhập"}
        </Link>
      </div>
    </div>
  );
}
