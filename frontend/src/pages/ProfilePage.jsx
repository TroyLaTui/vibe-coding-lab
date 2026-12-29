import { useEffect, useState } from "react";
import Button from "../components/ui/Button";
import StatePanel from "../components/ui/StatePanel";
import { useProfile } from "../hooks/useProfile";
import { getErrorMessage } from "../services/api";

const ROLES = { STUDENT: "Học viên", TEACHER: "Giáo viên", ADMIN: "Quản trị viên" };

export default function ProfilePage() {
  const { profile, error, load, save } = useProfile();
  const [name, setName] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (profile) setName((current) => current ?? profile.displayName); }, [profile]);

  if (error) return <StatePanel kind="error" title="Chưa tải được hồ sơ" onRetry={load}>{getErrorMessage(error)}</StatePanel>;
  if (!profile || name === null) return <StatePanel kind="loading" title="Đang tải hồ sơ…" />;

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const saved = await save(name.trim());
      setName(saved.displayName);
      setMessage({ text: "Đã lưu tên hiển thị." });
    } catch (cause) { setMessage({ error: true, text: cause?.data?.fields?.displayName ?? getErrorMessage(cause) }); } finally { setBusy(false); }
  };
  return (
    <div className="profile-page">
      <header className="page-head"><div><h1>Hồ sơ</h1><p>Tên này hiện trên bảng xếp hạng và trong lớp học.</p></div></header>
      <form className="academy-card profile-card" onSubmit={submit} noValidate>
        <div className="profile-card__who"><span className="topbar-avatar" aria-hidden="true">{profile.publicName.charAt(0).toUpperCase()}</span>
          <div className="min-w-0"><strong>{profile.publicName}</strong><p className="text-sm text-muted">{ROLES[profile.role] ?? "Học viên"}</p></div></div>
        <label htmlFor="display-name">Tên hiển thị</label>
        <input id="display-name" className="academy-input" value={name} maxLength={30} autoComplete="nickname" placeholder={profile.publicName} aria-describedby="display-name-help"
          aria-invalid={Boolean(message?.error)} onChange={(event) => { setName(event.target.value); setMessage(null); }} />
        <p id="display-name-help" className="text-sm text-muted">Tối đa 30 ký tự. Để trống, hệ thống dùng tên ẩn danh. Email không hiện với người khác.</p>
        {message && <p role={message.error ? "alert" : "status"} className={`text-sm ${message.error ? "text-error" : "text-success"}`}>{message.text}</p>}
        <Button type="submit" disabled={busy || name.trim() === profile.displayName}>{busy ? "Đang lưu…" : "Lưu tên"}</Button>
        <p className="profile-card__email"><span className="text-sm text-muted">Email đăng nhập (chỉ em thấy)</span><br />{profile.email}</p>
      </form>
    </div>
  );
}
